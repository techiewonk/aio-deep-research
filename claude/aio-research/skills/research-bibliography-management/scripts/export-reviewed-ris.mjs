import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const bibtex = fileURLToPath(new URL('./export-reviewed-bibtex.mjs', import.meta.url));
const maxBytes = 1024 * 1024;
const maxReceiptBytes = 4 * maxBytes;
const maxRisBytes = 4 * maxBytes;
const nonliteral = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

function snapshot(path, limit, label) {
  if (/^[\\/]{2}/.test(path) || !lstatSync(path).isFile()) throw new Error(`Expected a regular local ${label}.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error(`Expected a regular ${label} up to ${limit / maxBytes} MiB.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = readSync(fd, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length !== stat.size) throw new Error(`${label} size changed while reading.`);
    return buffer.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function parseUniqueJson(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error('Invalid JSON in worklist or check receipt.'); }
  // Syntax is already validated. Consume quoted values whole so their punctuation cannot change the stack.
  const scopes = [];
  for (const [, token, colon] of text.matchAll(/([{}\[\]]|"(?:\\.|[^"\\])*")([\t\n\r ]*:)?/gs)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '[') scopes.push(null);
    else if (token === '}' || token === ']') scopes.pop();
    else if (colon) {
      const key = JSON.parse(token);
      const scope = scopes.at(-1);
      if (scope.has(key)) throw new Error('Duplicate JSON object key.');
      scope.add(key);
    }
  }
  return value;
}

function checkBibtex(path, inputSha256) {
  const result = spawnSync(process.execPath, [bibtex, 'check', path], { timeout: 30000, maxBuffer: maxReceiptBytes });
  if (result.error || ![0, 1].includes(result.status) || !result.stdout?.length) {
    throw new Error('Exact BibTeX check failed. Run it directly for worklist diagnostics.');
  }
  const receipt = parseUniqueJson(result.stdout);
  if (receipt?.inputSha256 !== inputSha256) throw new Error('Worklist bytes differ from the exact BibTeX check.');
  const ready = result.status === 0;
  if (receipt.schemaVersion !== 1 || receipt.status !== (ready ? 'declared-export-ready' : 'not-ready') ||
      !Array.isArray(receipt.keyMap) || !Array.isArray(receipt.findings) || ready !== (receipt.findings.length === 0)) {
    throw new Error('Invalid exact BibTeX check receipt.');
  }
  return receipt;
}

function draft(row, { citationKey, sourceIds }, findings) {
  const entry = row.bibtex;
  const lines = [];
  const unrepresentable = field => findings.push({ recordIds: sourceIds, code: 'ris-field-unrepresentable', field });
  function add(tag, value) {
    // Each RIS value occupies exactly one line.
    if (nonliteral.test(value) || !String(value).isWellFormed()) {
      throw new Error('Unexpected nonliteral RIS value in a checked worklist.');
    }
    lines.push(`${tag}  - ${value}`);
  }
  add('TY', entry.type === 'article' ? 'JOUR' : 'GEN');
  add('ID', citationKey);
  add('TI', row.title);
  function addNames(tag, field, names) {
    for (const { family, given } of names) {
      if (family.includes(',') || given.includes(',')) {
        unrepresentable(field);
        return;
      }
      add(tag, `${family}, ${given}`);
    }
  }
  addNames('AU', 'author', entry.authors);
  if (Object.hasOwn(entry, 'editors')) addNames('ED', 'editor', entry.editors);
  add('PY', row.year);
  add('N1', `Version: ${row.version}`);
  for (const [field, tag] of [['journal', 'JO'], ['volume', 'VL'], ['number', 'IS']]) {
    if (Object.hasOwn(entry, field)) add(tag, entry[field]);
  }
  if (Object.hasOwn(entry, 'pages')) {
    const pages = /^([A-Za-z]*[0-9]+[A-Za-z]*)(?:(--?|–)([A-Za-z]*[0-9]+[A-Za-z]*))?$/u.exec(entry.pages);
    if (!pages || pages[0] !== entry.pages) unrepresentable('pages');
    else {
      const [, start, separator, end] = pages;
      add('SP', start);
      if (end !== undefined) {
        add('EP', end);
        if (separator !== '-') add('N1', `Supplied pages: ${entry.pages}`);
      }
    }
  }
  if (row.doi != null) {
    // The prerequisite validates identifier identity; DO carries the bare DOI, like the BibTeX draft.
    add('DO', row.doi.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase());
  }
  if (row.pmid != null) add('AN', `PMID: ${row.pmid}`);
  add('ER', '');
  return lines.join('\r\n');
}

// Parse only the literal subset emitted by draft(). Structural or unsupported data
// fails before comparison; no tag is skipped or treated as an alias.
const literalTags = new Set(['ID', 'TI', 'AU', 'ED', 'PY', 'JO', 'VL', 'IS', 'SP', 'EP', 'DO', 'AN']);
const nameTags = new Set(['AU', 'ED']);
function parseRis(text) {
  const records = new Map();
  const ids = new Set();
  let fields;
  let lineNo = 0;
  const fail = reason => { throw new Error(`Line ${lineNo}: ${reason}`); };
  for (const line of text.split(/\r?\n/)) {
    lineNo++;
    if (line === '' && !fields) continue;
    const match = /^([A-Z0-9]{2})  - (.*)$/u.exec(line);
    if (!match || match[0] !== line || nonliteral.test(match[2])) fail('Expected a literal RIS tag and value.');
    const [, tag, value] = match;
    if (tag === 'TY') {
      if (fields || !['JOUR', 'GEN'].includes(value)) fail('Expected an opening JOUR or GEN record.');
      fields = new Map([['TY', [value]]]);
    } else if (tag === 'ER') {
      if (!fields || value !== '') fail('Expected an empty ER record terminator.');
      const id = fields.get('ID')?.[0];
      if (!id) fail('Missing RIS record ID.');
      const foldedId = id.toLowerCase();
      if (ids.has(foldedId)) fail('Duplicate RIS record ID.');
      if (records.size >= 512) fail('RIS contains more than 512 records.');
      ids.add(foldedId);
      fields.delete('ID');
      records.set(id, fields);
      fields = undefined;
    } else {
      let field = tag;
      if (tag === 'N1') {
        if (value.startsWith('Version: ') && value.length > 'Version: '.length) field = 'N1:Version';
        else if (value.startsWith('Supplied pages: ') && value.length > 'Supplied pages: '.length) field = 'N1:Supplied pages';
        else fail('Unsupported RIS N1 note.');
      } else if (!literalTags.has(tag)) fail(`Unsupported RIS tag ${tag}.`);
      if (!fields || !value) fail(`Expected a nonempty ${field} field within a record.`);
      if (tag === 'ID' && !/^[A-Za-z][A-Za-z0-9:_-]{0,95}$/.test(value)) fail('Invalid RIS record ID.');
      if (!fields.has(field)) fields.set(field, []);
      else if (!nameTags.has(tag)) fail(`Duplicate RIS field ${field}.`);
      fields.get(field).push(value);
    }
  }
  if (fields) fail('Unterminated RIS record.');
  return records;
}

function compareRis(expected, candidate) {
  const findings = [];
  for (const [citationKey, fields] of expected) {
    const actual = candidate.get(citationKey);
    if (!actual) {
      findings.push({ citationKey, code: 'ris-record-missing' });
      continue;
    }
    for (const [field, before] of fields) {
      const after = actual.get(field);
      if (!after) findings.push({ citationKey, field, code: 'ris-field-missing', before, after: null });
      else if (before.length !== after.length || before.some((value, i) => value !== after[i])) {
        findings.push({ citationKey, field, code: 'ris-field-changed', before, after });
      }
    }
    for (const [field, after] of actual) {
      if (!fields.has(field)) findings.push({ citationKey, field, code: 'ris-field-unexpected', before: null, after });
    }
  }
  for (const citationKey of candidate.keys()) {
    if (!expected.has(citationKey)) findings.push({ citationKey, code: 'ris-record-unexpected' });
  }
  return findings;
}

try {
  const [mode, path, expected, candidatePath, ...extra] = process.argv.slice(2);
  const reviewedDigest = /^[a-f0-9]{64}$/.test(expected ?? '');
  if (!path || extra.length || !(mode === 'check' && expected === undefined ||
      mode === 'export' && reviewedDigest && candidatePath === undefined ||
      mode === 'round-trip' && reviewedDigest && candidatePath)) {
    throw new Error('Usage: export-reviewed-ris.mjs check WORKLIST | export WORKLIST REVIEWED_SHA256 | round-trip WORKLIST REVIEWED_SHA256 RIS');
  }
  const bytes = snapshot(path, maxBytes, 'worklist');
  const inputSha256 = createHash('sha256').update(bytes).digest('hex');
  if (mode !== 'check' && inputSha256 !== expected) throw new Error('Worklist bytes differ from the reviewed SHA-256.');
  const input = parseUniqueJson(bytes);
  const checked = checkBibtex(path, inputSha256);
  const findings = [...checked.findings];
  let records = [];
  if (!findings.length) {
    const byId = new Map(input.records.map(row => [row.id, row]));
    records = checked.keyMap.map(mapping => draft(byId.get(mapping.keptId), mapping, findings));
  }
  const ready = !findings.length;
  if (mode === 'check') {
    console.log(JSON.stringify({ schemaVersion: 1, inputSha256, status: ready ? 'declared-export-ready' : 'not-ready',
      keyMap: checked.keyMap, findings, limits: 'Local article/misc draft only. No import, round trip, evidence authentication, or citation support.' }, null, 2));
  } else if (ready) {
    const exported = `${records.join('\r\n\r\n')}\r\n`;
    if (mode === 'export') process.stdout.write(exported);
    else {
      const candidate = snapshot(candidatePath, maxRisBytes, 'RIS file');
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(candidate); }
      catch { throw new Error('RIS file is not valid UTF-8.'); }
      findings.push(...compareRis(parseRis(exported), parseRis(text)));
      console.log(JSON.stringify({ schemaVersion: 1, inputSha256,
        risSha256: createHash('sha256').update(candidate).digest('hex'),
        status: findings.length ? 'round-trip-mismatch' : 'round-trip-preserved',
        keyMap: checked.keyMap, findings,
        limits: 'Local article/misc RIS fields only. No external import, evidence authentication, or citation support.' }, null, 2));
    }
  } else {
    console.error('Bibliography has unresolved findings. Run the RIS check for diagnostics.');
  }
  if (findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a local worklist or RIS file.' : error.message);
  process.exitCode = 1;
}
