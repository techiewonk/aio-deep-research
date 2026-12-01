import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const maxBytes = 256 * 1024;
const maxRows = 64;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && !/[^0-9a-f]/.test(value);
const fail = message => { throw new Error(message); };
const local = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');
const utf8 = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const allowed = (value, keys) => object(value) && Object.keys(value).every(key => keys.includes(key));
const plain = (value, max = 512) => typeof value === 'string' && value.length <= max && Boolean(value) &&
  value === value.trim() && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const keyPattern = /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/;
const versionPrefix = 'Version: ';
const optional = ['journal', 'volume', 'number', 'pages'];
const emittedFields = ['title', 'year', 'version', 'author', 'editor', ...optional, 'doi', 'pmid'];

function readPinned(path, expected) {
  if (!local(path) || !local(resolve(path))) fail('Select a regular local input.');
  const selected = resolve(path);
  const before = lstatSync(selected);
  if (!before.isFile() || before.size > maxBytes) fail('Select a regular input up to 256 KiB.');
  const canonical = realpathSync.native(selected);
  if (!local(canonical)) fail('Select a regular local input.');
  const fd = openSync(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size > maxBytes || opened.dev !== before.dev || opened.ino !== before.ino) {
      fail('Input changed before reading.');
    }
    const bytes = Buffer.alloc(opened.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fstatSync(fd);
    if (size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs) fail('Input changed while reading.');
    const exact = bytes.subarray(0, size);
    if (sha(exact) !== expected) fail('Input does not match its SHA-256 pin.');
    return { canonical, bytes: exact };
  } finally { closeSync(fd); }
}

function checked(script, args, hashKey, expected) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    encoding: 'utf8', timeout: 25000, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
  });
  if (result.error || ![0, 1].includes(result.status) || !result.stdout) fail('Local bibliography check failed.');
  const report = JSON.parse(result.stdout);
  if (report.schemaVersion !== 1 || report[hashKey] !== expected) fail('Local bibliography check did not read the pinned bytes.');
  return report;
}

const escapes = new Map([['\\', '\\textbackslash{}'], ['{', '\\textbraceleft{}'], ['}', '\\textbraceright{}'], ['%', '\\%'], ['#', '\\#'],
  ['&', '\\&'], ['_', '\\_'], ['$', '\\$'], ['^', '\\textasciicircum{}'], ['~', '\\textasciitilde{}']]);
const unescape = new Map([...escapes].map(([literal, serialized]) => [serialized, literal]));
const decodeLiteral = value => value.replace(/\\(?:text(?:backslash|braceleft|braceright|asciicircum|asciitilde)\{\}|[%#&_$])/gu, token => unescape.get(token));
const literal = value => value.replace(/[\\{}%#&_$^~]/gu, token => escapes.get(token));
function doi(value) {
  const normalized = value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase();
  if (!/^10\.\d{4,9}\/[^\s\p{Cc}\p{Cf}]+$/u.test(normalized)) fail('Invalid DOI in pinned input.');
  return normalized;
}

// The pinned repair receipt already guarantees entry boundaries, literal field syntax, and unique keys.
function existingEntries(text, expectedCount) {
  const rows = [];
  let row;
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith('@')) {
      const [, type, key] = /^@(article|misc)\{([^,]+),$/.exec(line);
      row = { key, fields: { type } };
      rows.push(row);
    } else if (line !== '}') {
      const [, field, raw] = /^  ([a-z]+) = \{(.*)\},$/u.exec(line);
      if (field === 'doi') row.doi = doi(decodeLiteral(raw));
      else if (field === 'pmid') row.pmid = raw;
      else if (field === 'note') row.fields.version = raw.slice(versionPrefix.length);
      else row.fields[field] = raw;
    }
  }
  if (rows.length !== expectedCount) fail('Entry scan did not match the pinned diagnostic.');
  for (const { fields } of rows) {
    if (!['title', 'author', 'year', 'version', ...(fields.type === 'article' ? ['journal'] : [])].every(field =>
      plain(decodeLiteral(fields[field] ?? ''), maxBytes))) fail('Original entry lacks supported reviewed metadata.');
  }
  return rows;
}

function renderNames(list) {
  if (!Array.isArray(list) || list.length < 1 || list.length > 64 || list.some(name =>
    !allowed(name, ['family', 'given']) || !plain(name.family, 128) || !plain(name.given, 128))) fail('Invalid reviewed name list.');
  return list.map(({ family, given }) => `{${literal(family)}}, {${literal(given)}}`).join(' and ');
}

function incomingEntries(input) {
  if (!allowed(input, ['schemaVersion', 'records']) || input.schemaVersion !== 1 || !Array.isArray(input.records) ||
    input.records.length < 1 || input.records.length > maxRows) fail('Expected 1–64 version 1 reviewed incoming records.');
  // Validate every row, including rows the existing exporter would merge away before inspecting field provenance.
  return input.records.map(record => {
    if (!allowed(record, ['id', 'title', 'year', 'version', 'doi', 'pmid', 'bibtex'])) fail('Unsupported incoming record.');
    const { bibtex: b } = record;
    if (!allowed(b, ['key', 'type', 'authors', 'editors', 'provenance', ...optional]) || !plain(b.key, 96) ||
      !keyPattern.test(b.key) || !['article', 'misc'].includes(b.type) || !plain(record.title) ||
      !plain(record.version, 128) || /^(?:unspecified|unknown)$/i.test(record.version) ||
      (b.type === 'article' && !Object.hasOwn(b, 'journal'))) fail('Invalid reviewed entry metadata.');
    const fields = { type: b.type, title: `{${literal(record.title)}}`, year: String(record.year),
      version: literal(record.version), author: renderNames(b.authors) };
    if (Object.hasOwn(b, 'editors')) fields.editor = renderNames(b.editors);
    for (const field of optional) if (Object.hasOwn(b, field)) {
      if (!plain(b[field])) fail('Invalid reviewed publication field.');
      fields[field] = literal(b[field]);
    }
    const ids = {};
    for (const field of ['doi', 'pmid']) if (Object.hasOwn(record, field)) {
      if (!plain(record[field])) fail('Invalid reviewed identifier.');
      ids[field] = field === 'doi' ? doi(record.doi) : record.pmid;
    }
    if (!allowed(b.provenance, [...emittedFields, 'id', 'key', 'type'])) fail('Invalid incoming field provenance.');
    for (const field of new Set([...Object.keys(fields).filter(key => key !== 'type'), ...Object.keys(ids), ...Object.keys(b.provenance)])) {
      const ref = Object.hasOwn(b.provenance, field) ? b.provenance[field] : null;
      if (!allowed(ref, ['sourceSha256', 'locator']) || !digest(ref.sourceSha256) || !plain(ref.locator, 256)) {
        fail(`Missing or invalid reviewed field provenance: ${field}.`);
      }
    }
    return { key: b.key, fields, ...ids, record };
  });
}

function preview(existing, incoming) {
  const reserved = new Set([...existing, ...incoming].map(row => row.key.toLowerCase()));
  const occupied = new Set(existing.map(row => row.key.toLowerCase()));
  const decisions = new Map();
  const rows = [...existing, ...incoming];
  const seen = new Set();
  function propose(row) {
    let citationKey = row.key;
    if (occupied.has(citationKey.toLowerCase())) {
      let n = 2;
      do {
        const suffix = `-${n++}`;
        citationKey = row.key.slice(0, 96 - suffix.length) + suffix;
      } while (reserved.has(citationKey.toLowerCase()) || occupied.has(citationKey.toLowerCase()));
    }
    occupied.add(citationKey.toLowerCase());
    decisions.set(row, { action: 'propose-append', citationKey, record: row.record });
    return citationKey;
  }
  for (const seed of rows) {
    if (seen.has(seed)) continue;
    seen.add(seed);
    const component = [seed];
    for (const row of component) for (const candidate of rows) {
      if (!seen.has(candidate) && ((row.doi && row.doi === candidate.doi) || (row.pmid && row.pmid === candidate.pmid))) {
        seen.add(candidate);
        component.push(candidate);
      }
    }
    const originals = component.filter(row => !row.record);
    const pending = incoming.filter(row => component.includes(row));
    if (!pending.length) continue;
    const retained = originals[0] ?? pending[0];
    const values = field => new Set(component.map(row => row[field]).filter(Boolean));
    const reasons = [];
    if (new Set(component.map(row => row.fields.version)).size > 1) reasons.push('different-version');
    if (values('doi').size > 1 || values('pmid').size > 1) reasons.push('conflicting-identifier');
    if (originals.length > 1) reasons.push('multiple-originals');
    if (component.length > 1 && (!retained.doi || component.some(row => row.doi !== retained.doi))) reasons.push('no-shared-exact-doi');
    if (component.length > 1 && /^(?:unspecified|unknown)$/i.test(decodeLiteral(retained.fields.version))) reasons.push('unverified-version');
    if (component.length > 1 && pending.some(row =>
      (row.pmid && row.pmid !== retained.pmid) || Object.entries(row.fields).some(([field, value]) => field !== 'version' && retained.fields[field] !== value))) {
      reasons.push('incoming-fields-not-preserved');
    }
    if (reasons.length) {
      for (const row of pending) decisions.set(row, { action: 'unresolved', reasons, existingKeys: originals.map(item => item.key),
        incomingIds: pending.map(item => item.record.id), record: row.record });
      continue;
    }
    const citationKey = retained.record ? propose(retained) : retained.key;
    for (const row of pending) if (row !== retained) {
      decisions.set(row, { action: 'skip-exact-duplicate', citationKey, ...(retained.record ? { retainedIncomingId: retained.record.id } : {}),
        normalizedDoi: row.doi, record: row.record });
    }
  }
  const ordered = incoming.map(row => decisions.get(row));
  const proposals = ordered.filter(row => row.action === 'propose-append');
  const keys = [...existing.map(row => row.key), ...proposals.map(row => row.citationKey)];
  if (keys.some(key => !keyPattern.test(key)) || new Set(keys.map(key => key.toLowerCase())).size !== keys.length) {
    fail('Preview would contain a citation-key collision.');
  }
  return { decisions: ordered, combinedKeys: keys };
}

try {
  const [bibPath, bibPin, jsonPath, jsonPin, ...extra] = process.argv.slice(2);
  if (!bibPath || !digest(bibPin) || !jsonPath || !digest(jsonPin) || extra.length) {
    fail('Usage: check-bibliography-append-preview.mjs EXISTING.bib BIB_SHA256 INCOMING.json INCOMING_SHA256');
  }
  const bib = readPinned(bibPath, bibPin);
  const json = readPinned(jsonPath, jsonPin);
  const diagnostic = checked('./check-bibtex-repair.mjs', [bib.canonical], 'bibtexSha256', bibPin);
  if (diagnostic.status !== 'no-findings' || diagnostic.scanComplete !== true) fail('Existing bibliography failed the local literal BibTeX check.');
  const existing = existingEntries(utf8(bib.bytes), diagnostic.entryCount);
  const incoming = incomingEntries(JSON.parse(utf8(json.bytes)));
  const reviewed = checked('./export-reviewed-bibtex.mjs', ['check', json.canonical], 'inputSha256', jsonPin);
  // This preview, not the standalone exporter, owns collisions and identity dispositions across the two inputs.
  if (!['declared-export-ready', 'not-ready'].includes(reviewed.status) || reviewed.findings.some(({ code }) => ![
    'citation-key-collision', 'identity-unresolved', 'duplicate-metadata-conflict',
  ].includes(code))) fail('Incoming worklist failed the local reviewed metadata check.');
  const plan = preview(existing, incoming);
  for (const [path, pin, original] of [[bibPath, bibPin, bib], [jsonPath, jsonPin, json]]) {
    if (!readPinned(path, pin).bytes.equals(original.bytes)) fail('Original input bytes changed during preview.');
  }
  const unresolved = plan.decisions.some(row => row.action === 'unresolved');
  console.log(JSON.stringify({ schemaVersion: 1, status: unresolved ? 'preview-with-unresolved' : 'preview-ready',
    existingSha256: bibPin, incomingSha256: jsonPin, originalsByteIdentical: true, keyCollisions: 0, ...plan }, null, 2));
  if (unresolved) process.exitCode = 1;
} catch (error) {
  console.error(error.code || error instanceof SyntaxError ? 'Could not process the pinned local bibliography inputs.' : error.message);
  process.exitCode = 2;
}
