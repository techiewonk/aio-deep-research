import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const MAX_ROWS = 512;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/u.test(value);
const key = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/u.test(value);
const version = value => typeof value === 'string' && value.length <= 128 && value === value.trim() &&
  value !== '' && value.toLowerCase() !== 'unspecified' && value.isWellFormed() && !/[\p{C}\p{Zl}\p{Zp}]/u.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, ...fields) => object(value) && Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));
const rows = value => Array.isArray(value) && value.length > 0 && value.length <= MAX_ROWS;
const fail = message => { throw new Error(message); };

function readPinned(path, pin, label) {
  if (!path || !digest(pin)) fail(`Supply a path and lowercase SHA-256 pin for ${label}.`);
  if (/^[\\/]{2}/u.test(path) || path.replace(/^[A-Za-z]:/u, '').includes(':') || !lstatSync(path).isFile()) {
    fail(`${label} must be a regular local file.`);
  }
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 1024 * 1024) fail(`${label} must be a regular file of at most 1 MiB.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    if (offset !== stat.size) fail(`${label} size changed while reading.`);
    const snapshot = bytes.subarray(0, offset);
    if (createHash('sha256').update(snapshot).digest('hex') !== pin) fail(`${label} SHA-256 pin mismatch.`);
    return snapshot;
  } finally { closeSync(fd); }
}

function parseJson(bytes, label) {
  let text, data;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    data = JSON.parse(text);
  } catch { fail(`${label} must be valid UTF-8 JSON without a BOM.`); }
  // In valid JSON, a quoted string followed by a colon is an object member name.
  const scope = [];
  for (const [token, member] of text.matchAll(/("(?:[^"\\]|\\.)*")[ \t\r\n]*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/gu)) {
    if (member) {
      const name = JSON.parse(member);
      const names = scope.at(-1);
      if (names.has(name)) fail(`${label} has a duplicate JSON member.`);
      names.add(name);
    } else if (token === '{' || token === '[') {
      scope.push(token === '{' ? new Set() : null);
      if (scope.length > 8) fail(`${label} exceeds the JSON nesting limit.`);
    } else if (token === '}' || token === ']') scope.pop();
  }
  return data;
}

function routeGroups(ledger) {
  if (!shape(ledger, 'schemaVersion', 'routes') || ledger.schemaVersion !== 1 || !rows(ledger.routes)) {
    fail('Expected a version 1 ledger with 1–512 routes.');
  }
  const ids = new Set();
  const declarations = new Set();
  const groups = new Map();
  for (const route of ledger.routes) {
    if (!shape(route, 'routeId', 'direction', 'seedId', 'seedRevision', 'sourceId', 'citationKey', 'version') ||
        ![route.routeId, route.seedId, route.seedRevision, route.sourceId].every(id) || !key(route.citationKey) ||
        !version(route.version) || !['backward', 'forward'].includes(route.direction) || ids.has(route.routeId)) {
      fail('Invalid route or duplicate route ID.');
    }
    const declaration = JSON.stringify([route.direction, route.seedId, route.seedRevision, route.citationKey, route.version]);
    if (declarations.has(declaration)) fail('Duplicate route declaration; a new ID alone does not make a new route.');
    declarations.add(declaration);
    ids.add(route.routeId);
    const candidate = JSON.stringify([route.citationKey, route.version]);
    if (!groups.has(candidate)) groups.set(candidate, { citationKey: route.citationKey, version: route.version, status: 'held', routes: [] });
    groups.get(candidate).routes.push(route);
  }
  return [...groups.values()];
}

function worklistVersions(worklist) {
  if (worklist?.schemaVersion !== 1 || !rows(worklist.records)) fail('Expected a bounded version 1 bibliography worklist.');
  const versions = new Map();
  for (const row of worklist.records) {
    if (!id(row?.id) || !version(row.version) || versions.has(row.id)) fail('Invalid worklist version or duplicate record ID.');
    versions.set(row.id, row.version);
  }
  return versions;
}

const recordFindings = new Set(['bibtex-record-missing', 'bibtex-record-unexpected']);
const fieldFindings = new Set(['bibtex-field-missing', 'bibtex-field-changed', 'bibtex-field-unexpected']);
const bibtexFields = new Set(['type', 'title', 'author', 'editor', 'year', 'version', 'journal', 'volume', 'number', 'pages', 'doi', 'pmid']);

function receiptEvidence(receipt, worklistPin, bibtexPin, versions) {
  if (!shape(receipt, 'schemaVersion', 'inputSha256', 'bibtexSha256', 'status', 'keyMap', 'findings', 'limits') ||
      receipt.schemaVersion !== 1 || receipt.inputSha256 !== worklistPin || receipt.bibtexSha256 !== bibtexPin ||
      typeof receipt.limits !== 'string' || !rows(receipt.keyMap) || !Array.isArray(receipt.findings) ||
      receipt.findings.length > MAX_ROWS * (2 * bibtexFields.size + 2) ||
      receipt.status !== (receipt.findings.length ? 'round-trip-mismatch' : 'round-trip-preserved')) {
    fail('Expected a version 1 BibTeX round-trip receipt for the pinned worklist and export.');
  }
  const byKey = new Map();
  const folded = new Set();
  const covered = new Set();
  for (const row of receipt.keyMap) {
    if (!shape(row, 'keptId', 'citationKey', 'sourceIds') || !key(row.citationKey) ||
        !rows(row.sourceIds) || row.sourceIds[0] !== row.keptId) fail('Invalid receipt key-map row.');
    const lower = row.citationKey.toLowerCase();
    if (folded.has(lower)) fail('Duplicate or case-colliding receipt citation key.');
    folded.add(lower);
    for (const source of row.sourceIds) {
      if (!versions.has(source) || covered.has(source)) fail('Invalid or duplicate receipt source ID.');
      covered.add(source);
    }
    byKey.set(row.citationKey, row);
  }
  if (covered.size !== versions.size) fail('Receipt key map does not cover the pinned worklist.');
  const findings = receipt.findings.map(entry => {
    const { citationKey, code, field } = entry ?? {};
    if (!key(citationKey) || !(recordFindings.has(code) ? field === undefined : fieldFindings.has(code) && bibtexFields.has(field)) ||
        (byKey.has(citationKey) === (code === 'bibtex-record-unexpected'))) fail('Invalid BibTeX round-trip finding.');
    return field === undefined ? { code, citationKey } : { code, citationKey, field };
  });
  return { byKey, findings };
}

try {
  const args = process.argv.slice(2);
  if (args.length !== 8) {
    fail('Usage: check-held-citation-leads.mjs LEDGER LEDGER_SHA256 WORKLIST WORKLIST_SHA256 BIBTEX BIBTEX_SHA256 RECEIPT RECEIPT_SHA256');
  }
  const [ledger, ledgerSha256, worklist, worklistSha256, bibtex, bibtexSha256, receipt, receiptSha256] = args;
  const candidates = routeGroups(parseJson(readPinned(ledger, ledgerSha256, 'Held ledger'), 'Held ledger'));
  const versions = worklistVersions(parseJson(readPinned(worklist, worklistSha256, 'Worklist'), 'Worklist'));
  readPinned(bibtex, bibtexSha256, 'BibTeX');
  const evidence = parseJson(readPinned(receipt, receiptSha256, 'Round-trip receipt'), 'Round-trip receipt');
  const { byKey, findings } = receiptEvidence(evidence, worklistSha256, bibtexSha256, versions);
  for (const candidate of candidates) {
    const { citationKey } = candidate;
    const entry = byKey.get(citationKey);
    if (!entry) { findings.push({ code: 'held-key-missing', citationKey }); continue; }
    const sources = new Set(entry.sourceIds);
    for (const { routeId, sourceId } of candidate.routes) {
      if (!sources.has(sourceId)) findings.push({ code: 'held-source-not-linked', citationKey, routeId });
      else if (versions.get(sourceId) !== candidate.version || versions.get(entry.keptId) !== candidate.version) {
        findings.push({ code: 'held-version-mismatch', citationKey, routeId });
      }
    }
  }
  console.log(JSON.stringify({
    schemaVersion: 1, status: findings.length ? 'blocked' : 'complete',
    ledgerSha256, worklistSha256, bibtexSha256, receiptSha256,
    candidates, findings, claimSupport: 'not-assessed',
    limits: 'Local handoff completeness only. All leads remain held; no search, evidence authentication, or assessment of scientific support.',
  }, null, 2));
  if (findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local input file.' : error.message);
  process.exitCode = 2;
}
