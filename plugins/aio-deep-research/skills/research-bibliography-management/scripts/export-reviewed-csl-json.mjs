import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const bibtex = fileURLToPath(new URL('./export-reviewed-bibtex.mjs', import.meta.url));
const MiB = 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const keyPattern = /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/;
const year = value => Number.isInteger(value) && value >= 1000 && value <= 9999;
const plain = (value, max = 512) => typeof value === 'string' && value.length > 0 && value.length <= max &&
  value === value.trim() && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const name = value => object(value) && Object.keys(value).length === 2 &&
  own(value, 'family') && own(value, 'given') && plain(value.family, 128) && plain(value.given, 128);
const names = value => Array.isArray(value) && value.length > 0 && value.length <= 64 && value.every(name);
const types = new Map([['article', 'article-journal'], ['misc', 'document']]);
const optional = new Map([['journal', 'container-title'], ['volume', 'volume'], ['number', 'issue'], ['pages', 'page']]);
const rowFields = new Set(['id', 'title', 'year', 'version', 'doi', 'pmid', 'bibtex']);
const limits = 'Local reviewed article/misc CSL-JSON only. No general import, renderer, evidence authentication, or citation support.';

function snapshot(path, limit, label) {
  if (/^[\\/]{2}/.test(path) || !lstatSync(path).isFile()) throw new Error(`Expected a regular local ${label}.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error(`Expected a regular local ${label} up to ${limit / MiB} MiB.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length !== stat.size) throw new Error(`${label} size changed while reading.`);
    return bytes.subarray(0, length);
  } finally { closeSync(fd); }
}

function checkBibtex(path, inputSha256) {
  const result = spawnSync(process.execPath, [bibtex, 'check', path], { timeout: 30000, maxBuffer: 4 * MiB });
  if (result.error || ![0, 1].includes(result.status) || !result.stdout?.length) {
    throw new Error('Exact BibTeX check failed. Run it directly for worklist diagnostics.');
  }
  const receipt = JSON.parse(result.stdout);
  if (receipt?.inputSha256 !== inputSha256) throw new Error('Worklist bytes differ from the exact BibTeX check.');
  const ready = result.status === 0;
  if (receipt.schemaVersion !== 1 || receipt.status !== (ready ? 'declared-export-ready' : 'not-ready') ||
      !Array.isArray(receipt.keyMap) || !Array.isArray(receipt.findings) || ready !== (receipt.findings.length === 0)) {
    throw new Error('Invalid exact BibTeX check receipt.');
  }
  return receipt;
}

function project(row, { citationKey, sourceIds }, findings) {
  const entry = row.bibtex;
  const unrepresentable = field => findings.push({ recordIds: sourceIds, citationKey, field, code: 'csl-json-field-unrepresentable' });
  for (const field of Object.keys(row)) if (!rowFields.has(field)) unrepresentable(field);
  if (!names(entry.authors)) unrepresentable('author');
  const pairs = list => list.map(({ family, given }) => ({ family, given }));
  const item = {
    id: citationKey, type: types.get(entry.type), title: row.title, author: pairs(entry.authors),
    issued: { 'date-parts': [[row.year]] }, version: row.version,
  };
  if (own(entry, 'editors')) item.editor = pairs(entry.editors);
  for (const [source, target] of optional) if (own(entry, source)) item[target] = entry[source];
  if (row.doi != null) {
    // Follow the exact identity check's normalization; do not infer an identifier.
    item.DOI = row.doi.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase();
    if (!plain(item.DOI, 1024)) unrepresentable('doi');
  }
  if (row.pmid != null) item.PMID = row.pmid;
  return item;
}

function issued(value) {
  const parts = value?.['date-parts'];
  return object(value) && Object.keys(value).length === 1 && Array.isArray(parts) && parts.length === 1 &&
    Array.isArray(parts[0]) && parts[0].length === 1 && year(parts[0][0]);
}

const validators = new Map([
  ['id', value => typeof value === 'string' && keyPattern.test(value) && plain(value, 96)],
  ['type', value => value === 'article-journal' || value === 'document'],
  ['title', plain], ['author', names], ['editor', names], ['issued', issued], ['version', value => plain(value, 128)],
  ...[...optional.values()].map(field => [field, plain]),
  ['DOI', value => plain(value, 1024)], ['PMID', value => typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value) && plain(value, 16)],
]);

function parseCandidate(bytes) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error('CSL-JSON file is not valid UTF-8.'); }
  let items;
  try { items = JSON.parse(text); }
  catch { throw new Error('Invalid JSON in CSL-JSON file.'); }
  if (!Array.isArray(items) || items.length > 512) throw new Error('Expected an array of at most 512 local CSL-JSON items.');
  // JSON.parse keeps the last spelling of an object key. Reject duplicates,
  // including escaped spellings, before comparing any fields.
  const scopes = [];
  for (const [, token, colon] of text.matchAll(/([{}\[\]]|"(?:\\.|[^"\\])*")([\t\n\r ]*:)?/gs)) {
    if (token === '{' || token === '[') {
      scopes.push(token === '{' ? new Set() : null);
      if (scopes.length > 5) throw new Error('Unsupported CSL-JSON nesting.');
    } else if (token === '}' || token === ']') scopes.pop();
    else if (colon) {
      const key = JSON.parse(token);
      const scope = scopes.at(-1);
      if (scope.has(key)) throw new Error('Duplicate JSON object key.');
      scope.add(key);
    }
  }
  const ids = new Set();
  const result = new Map();
  for (const item of items) {
    if (!object(item) || !validators.get('id')(item.id)) throw new Error('Expected a valid CSL-JSON item ID.');
    const folded = item.id.toLowerCase();
    if (ids.has(folded)) throw new Error('Duplicate CSL-JSON item ID.');
    ids.add(folded);
    for (const [field, value] of Object.entries(item)) {
      if (!validators.has(field)) throw new Error('Unsupported CSL-JSON item field.');
      if (!validators.get(field)(value)) throw new Error(`Malformed or unsupported CSL-JSON value for ${field}.`);
    }
    result.set(item.id, item);
  }
  return result;
}

function compare(expected, actual) {
  const findings = [];
  for (const { id: citationKey, ...item } of expected) {
    const candidate = actual.get(citationKey);
    if (!candidate) {
      findings.push({ citationKey, code: 'csl-json-record-missing' });
      continue;
    }
    for (const [field, before] of Object.entries(item)) {
      if (!own(candidate, field)) findings.push({ citationKey, field, code: 'csl-json-field-missing', before, after: null });
      else if (!isDeepStrictEqual(before, candidate[field])) {
        findings.push({ citationKey, field, code: 'csl-json-field-changed', before, after: candidate[field] });
      }
    }
    for (const [field, after] of Object.entries(candidate)) {
      if (field !== 'id' && !own(item, field)) findings.push({ citationKey, field, code: 'csl-json-field-unexpected', before: null, after });
    }
  }
  const expectedKeys = new Set(expected.map(item => item.id));
  for (const citationKey of actual.keys()) if (!expectedKeys.has(citationKey)) findings.push({ citationKey, code: 'csl-json-record-unexpected' });
  return findings;
}

try {
  const [mode, path, pin, candidatePath, ...extra] = process.argv.slice(2);
  const pinned = /^[a-f0-9]{64}$/.test(pin ?? '');
  if (!path || extra.length || !(mode === 'check' && pin === undefined ||
      mode === 'export' && pinned && candidatePath === undefined || mode === 'round-trip' && pinned && candidatePath)) {
    throw new Error('Usage: export-reviewed-csl-json.mjs check WORKLIST | export WORKLIST REVIEWED_SHA256 | round-trip WORKLIST REVIEWED_SHA256 CSL_JSON');
  }
  const bytes = snapshot(path, MiB, 'worklist');
  const inputSha256 = sha(bytes);
  if (mode !== 'check' && inputSha256 !== pin) throw new Error('Worklist bytes differ from the reviewed SHA-256.');
  const checked = checkBibtex(path, inputSha256);
  const findings = [...checked.findings];
  let items;
  if (!findings.length) {
    // This byte snapshot passed the prerequisite, including its duplicate-key check.
    const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    const byId = new Map(input.records.map(row => [row.id, row]));
    items = checked.keyMap.map(mapping => project(byId.get(mapping.keptId), mapping, findings));
  }
  const ready = findings.length === 0;
  const report = (status, fields = {}) => console.log(JSON.stringify({ schemaVersion: 1, inputSha256, ...fields,
    status, keyMap: checked.keyMap, findings, limits }, null, 2));
  if (mode === 'check') report(ready ? 'declared-export-ready' : 'not-ready');
  else if (!ready) console.error('Bibliography has unresolved findings. Run the CSL-JSON check for diagnostics.');
  else {
    const exported = Buffer.from(`${JSON.stringify(items, null, 2)}\n`, 'utf8');
    if (mode === 'export') process.stdout.write(exported);
    else {
      const candidate = snapshot(candidatePath, 4 * MiB, 'CSL-JSON file');
      const cslJsonSha256 = sha(candidate);
      if (!candidate.equals(exported)) {
        findings.push(...compare(items, parseCandidate(candidate)));
        if (!findings.length) findings.push({ code: 'csl-json-bytes-changed', expectedCslJsonSha256: sha(exported) });
      }
      report(findings.length ? 'round-trip-mismatch' : 'round-trip-preserved', { cslJsonSha256 });
    }
  }
  if (findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read or verify the local worklist or CSL-JSON file.' : error.message);
  process.exitCode = 1;
}
