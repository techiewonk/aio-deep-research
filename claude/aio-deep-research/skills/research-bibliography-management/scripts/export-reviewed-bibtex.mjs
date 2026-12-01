import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const plain = (value, max = 512) => typeof value === 'string' && Boolean(value.trim()) && value === value.trim() &&
  value.length <= max && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const citationKey = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/.test(value);
const own = (value, key) => Object.hasOwn(value, key);
const allowed = new Set(['key', 'type', 'authors', 'editors', 'journal', 'volume', 'number', 'pages', 'provenance']);
const validNames = names => Array.isArray(names) && names.length > 0 && names.length <= 64 &&
  names.every(name => plain(name?.family, 128) && plain(name.given, 128));
const validEditors = names => validNames(names) && names.every(name => object(name) && Object.keys(name).length === 2);
const escapes = new Map([['\\', '\\textbackslash{}'], ['{', '\\textbraceleft{}'], ['}', '\\textbraceright{}'], ['%', '\\%'], ['#', '\\#'],
  ['&', '\\&'], ['_', '\\_'], ['$', '\\$'], ['^', '\\textasciicircum{}'], ['~', '\\textasciitilde{}']]);
const literal = value => String(value).replace(/[\\{}%#&_$^~]/gu, token => escapes.get(token));
const normalizeDoi = value => value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase();

const MiB = 1024 * 1024;

function read(path, limit = MiB, label = 'bibliography worklist') {
  if (/^[\\/]{2}/.test(path) || !lstatSync(path).isFile()) throw new Error(`Select a regular local ${label}.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error(`Expected a regular local ${label} up to ${limit / MiB} MiB.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size) throw new Error(`${label} size changed while reading.`);
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text, (key, value, context) => {
    if (key === 'year' && typeof value === 'number' && !/^[1-9]\d{3}$/.test(context.source)) throw new Error('Year must be an exact four-digit integer.');
    return value;
  });
  const parents = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') parents.push(new Set());
    else if (token === '[') parents.push(null);
    else if (token === '}' || token === ']') parents.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = parents.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function identities(path, expected) {
  const script = fileURLToPath(new URL('./reconcile-identities.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, path], { encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error('Local identity reconciliation failed.');
  const receipt = JSON.parse(result.stdout);
  if (receipt.inputSha256 !== expected) throw new Error('Worklist changed during identity reconciliation.');
  return receipt;
}

function prepare(worklist, checked) {
  const findings = checked.unresolved.map(row => ({ recordIds: row.recordIds, code: 'identity-unresolved', reasons: row.reasons }));
  const byId = new Map(worklist.records.map(row => [row.id, row]));
  const merged = new Map(checked.merged.map(row => [row.keptId, row.duplicateIds]));
  const duplicates = new Set(checked.merged.flatMap(row => row.duplicateIds));
  const keyGroups = new Map();
  const entries = [];
  const keyMap = [];
  for (const row of worklist.records) {
    if (duplicates.has(row.id)) continue;
    const group = [row.id, ...(merged.get(row.id) ?? [])];
    const entry = row.bibtex;
    const issue = (code, field) => findings.push({ recordIds: group, code, ...(field ? { field } : {}) });
    if (!object(entry)) { issue('entry-metadata-missing'); continue; }
    if (Object.keys(entry).some(key => !allowed.has(key))) issue('unsupported-entry-field');
    if (!citationKey(entry.key)) issue('citation-key-missing-or-invalid');
    else {
      const key = entry.key.toLowerCase();
      const ids = keyGroups.get(key) ?? [];
      ids.push(row.id);
      keyGroups.set(key, ids);
    }
    if (!['article', 'misc'].includes(entry.type)) issue('unsupported-entry-type');
    if (!plain(row.title) || !plain(row.version, 128) || row.version.toLowerCase() === 'unspecified') issue('title-or-version-unverified');
    if (!validNames(entry.authors)) issue('author-metadata-missing-or-invalid');
    if (entry.type === 'article' && !plain(entry.journal)) issue('journal-metadata-missing-or-invalid');
    const fields = ['title', 'year', 'version', 'author', ...['journal', 'volume', 'number', 'pages'].filter(key => own(entry, key))];
    if (own(entry, 'editors')) {
      fields.push('editor');
      if (!validEditors(entry.editors)) issue('invalid-field', 'editor');
    }
    if (row.doi != null) fields.push('doi');
    if (row.pmid != null) fields.push('pmid');
    for (const field of ['journal', 'volume', 'number', 'pages']) {
      if (own(entry, field) && !plain(entry[field])) issue('invalid-field', field);
    }
    for (const field of fields) {
      const evidence = object(entry.provenance) && own(entry.provenance, field) ? entry.provenance[field] : null;
      if (!digest(evidence?.sourceSha256) || !plain(evidence.locator, 256)) issue('field-provenance-missing', field);
    }
    for (const otherId of group.slice(1)) {
      const other = byId.get(otherId);
      if (other.title !== row.title || other.year !== row.year) issue('duplicate-metadata-conflict', 'title/year');
      if (object(other.bibtex) && own(other.bibtex, 'editors')) {
        const before = entry.editors;
        const after = other.bibtex.editors;
        if (!validEditors(before) || !validEditors(after) || before.length !== after.length ||
            after.some(({ family, given }, i) => family !== before[i].family || given !== before[i].given)) {
          issue('duplicate-metadata-conflict', 'editors');
        }
      }
      for (const field of ['type', 'authors', 'journal', 'volume', 'number', 'pages']) {
        if (object(other.bibtex) && own(other.bibtex, field) && own(entry, field) &&
            JSON.stringify(other.bibtex[field]) !== JSON.stringify(entry[field])) issue('duplicate-metadata-conflict', field);
      }
    }
    keyMap.push({ keptId: row.id, citationKey: citationKey(entry.key) ? entry.key : null, sourceIds: group });
    // Only render after all rows pass, so malformed input cannot leak into BibTeX.
    entries.push({ row, entry });
  }
  for (const ids of keyGroups.values()) if (ids.length > 1) findings.push({ recordIds: ids, code: 'citation-key-collision' });
  const canExport = !findings.length;
  return { findings, keyMap, entries, canExport };
}

function render({ row, entry }) {
  const names = list => list.map(({ family, given }) => `{${literal(family)}}, {${literal(given)}}`).join(' and ');
  const field = (key, value) => `  ${key} = {${value}},`;
  const rows = [field('title', `{${literal(row.title)}}`), field('author', names(entry.authors))];
  if (own(entry, 'editors')) rows.push(field('editor', names(entry.editors)));
  rows.push(field('year', row.year), field('note', `Version: ${literal(row.version)}`));
  for (const name of ['journal', 'volume', 'number', 'pages']) if (own(entry, name)) rows.push(field(name, literal(entry[name])));
  if (row.doi != null) rows.push(field('doi', literal(normalizeDoi(row.doi))));
  if (row.pmid != null) rows.push(field('pmid', row.pmid));
  return [`@${entry.type}{${entry.key},`, ...rows, '}'].join('\n');
}

// Recognize only the serializer's literal escapes; do not interpret TeX or
// treat alternative BibTeX spellings as equivalent.
const literalEscapes = new RegExp([...escapes.values()].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gu');
const fields = new Set(['title', 'author', 'editor', 'year', 'note', 'journal', 'volume', 'number', 'pages', 'doi', 'pmid']);
const literalText = /^[^\\{}%#&_$^~]+$/u;
const nameList = /^\{[^{}\\%#&_$^~]+\}, \{[^{}\\%#&_$^~]+\}(?: and \{[^{}\\%#&_$^~]+\}, \{[^{}\\%#&_$^~]+\}){0,63}$/u;
const versionPrefix = 'Version: ';

function parseBibtex(text) {
  const records = new Map();
  const keys = new Set();
  let entry;
  let lineNo = 0;
  const fail = reason => { throw new Error(`Line ${lineNo}: ${reason}`); };
  for (const [raw] of text.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    lineNo++;
    const line = raw.replace(/\r?\n$/, '');
    if (!entry) {
      if (line === '') continue;
      const head = /^@(article|misc)\{([A-Za-z][A-Za-z0-9:_-]{0,95}),$/.exec(line);
      if (!head || head[0] !== line) fail('Expected a local article or misc entry header.');
      const [, type, key] = head;
      const folded = key.toLowerCase();
      if (keys.has(folded)) fail('Duplicate BibTeX citation key.');
      if (records.size >= 512) fail('BibTeX contains more than 512 records.');
      keys.add(folded);
      entry = new Map([['type', type]]);
      records.set(key, entry);
      continue;
    }
    if (line === '}') { entry = undefined; continue; }
    const field = /^  ([a-z]+) = \{(.*)\},$/u.exec(line);
    if (!field || field[0] !== line) fail('Expected a single braced field and trailing comma or an entry terminator.');
    const [, name, value] = field;
    if (!fields.has(name)) fail(`Unsupported BibTeX field ${name}.`);
    const key = name === 'note' ? 'version' : name;
    if (entry.has(key)) fail(`Duplicate BibTeX field ${name}.`);
    const shape = value.replace(literalEscapes, 'X');
    let valid;
    if (name === 'title') {
      // Also recognize a lost protection layer so it can be reported as a changed title.
      valid = literalText.test(shape) || (shape.startsWith('{') && shape.endsWith('}') && literalText.test(shape.slice(1, -1)));
    } else if (name === 'author' || name === 'editor') valid = nameList.test(shape);
    else if (name === 'note') {
      valid = value.startsWith(versionPrefix) && literalText.test(shape.slice(versionPrefix.length));
    } else if (name === 'year') valid = /^[1-9]\d{3}$/.test(value);
    else if (name === 'pmid') valid = /^[1-9]\d{0,15}$/.test(value);
    else valid = literalText.test(shape);
    if (!valid || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) fail(`Malformed or unsupported BibTeX value for ${name}.`);
    entry.set(key, name === 'note' ? value.slice(versionPrefix.length) : value);
  }
  if (entry) fail('Unterminated BibTeX entry.');
  return records;
}

function compareBibtex(expected, candidate) {
  const findings = [];
  for (const [citationKey, entry] of expected) {
    const actual = candidate.get(citationKey);
    if (!actual) {
      findings.push({ citationKey, code: 'bibtex-record-missing' });
      continue;
    }
    for (const [field, before] of entry) {
      const after = actual.get(field);
      if (after === undefined) findings.push({ citationKey, field, code: 'bibtex-field-missing', before });
      else if (before !== after) findings.push({ citationKey, field, code: 'bibtex-field-changed', before, after });
    }
    for (const [field, after] of actual) {
      if (!entry.has(field)) findings.push({ citationKey, field, code: 'bibtex-field-unexpected', after });
    }
  }
  for (const citationKey of candidate.keys()) {
    if (!expected.has(citationKey)) findings.push({ citationKey, code: 'bibtex-record-unexpected' });
  }
  return findings;
}

try {
  const [mode, path, expected, candidatePath, ...extra] = process.argv.slice(2);
  const replay = mode === 'round-trip';
  if (!path || extra.length || !(replay ? digest(expected) && candidatePath :
    ['check', 'export'].includes(mode) && expected === undefined)) {
    throw new Error('Usage: export-reviewed-bibtex.mjs check|export WORKLIST | round-trip WORKLIST REVIEWED_SHA256 BIBTEX');
  }
  const bytes = read(path);
  const inputSha256 = sha(bytes);
  if (replay && inputSha256 !== expected) throw new Error('Worklist bytes differ from the reviewed SHA-256.');
  const input = parse(bytes);
  if (input?.schemaVersion !== 1 || !Array.isArray(input.records) || !input.records.length || input.records.length > 512) {
    throw new Error('Expected a version 1 bibliography worklist with 1–512 records.');
  }
  const checked = identities(path, inputSha256);
  const report = prepare(input, checked);
  if (mode === 'check') console.log(JSON.stringify({ schemaVersion: 1, inputSha256, status: report.canExport ? 'declared-export-ready' : 'not-ready',
    keyMap: report.keyMap, findings: report.findings, limits: 'Checks supplied records only. No metadata lookup, evidence authentication, BibTeX compilation, or citation support.' }, null, 2));
  else if (!report.canExport) console.error('Bibliography has unresolved findings. Run check before exporting or replaying.');
  else {
    const exported = report.entries.map(render).join('\n\n');
    if (!replay) console.log(exported);
    else {
      // Literal escaping can expand a worklist several times over.
      const candidate = read(candidatePath, 20 * MiB, 'BibTeX file');
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(candidate); }
      catch { throw new Error('BibTeX file is not valid UTF-8.'); }
      const findings = compareBibtex(parseBibtex(exported), parseBibtex(text));
      console.log(JSON.stringify({ schemaVersion: 1, inputSha256, bibtexSha256: sha(candidate),
        status: findings.length ? 'round-trip-mismatch' : 'round-trip-preserved', keyMap: report.keyMap, findings,
        limits: 'Only local article/misc export fields. No external import, TeX evaluation, evidence authentication, or citation support.' }, null, 2));
      if (findings.length) process.exitCode = 1;
    }
  }
  if (!report.canExport) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read or verify the local bibliography worklist or BibTeX file.' : error.message);
  process.exitCode = 1;
}
