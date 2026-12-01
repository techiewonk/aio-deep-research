import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max &&
  value === value.trim() && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const doi = value => text(value, 512) && /^10\.\d{4,9}\/\S+$/u.test(value) && value === value.toLowerCase();
const version = value => text(value, 128) && value.toLowerCase() !== 'unspecified';
const pdfName = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}\.pdf$/i.test(value) &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(value);
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const KiB = 1024;
const MiB = KiB * KiB;

function snapshot(path, max) {
  if (!lstatSync(path).isFile()) throw new Error('Expected a regular local file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > max) throw new Error('Local file exceeds its size limit or is not regular.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== stat.size) throw new Error('Local file size changed while reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function strictJson(bytes) {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(source);
  // Syntax is already validated; track decoded object keys at each nesting level.
  const parents = [];
  let previous;
  for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{' || token === '[') {
      if (parents.length === 16) throw new Error('JSON nesting exceeds 16 levels.');
      parents.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') parents.pop();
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

function worklist(path, expected) {
  const bytes = snapshot(path, 256 * KiB);
  if (sha(bytes) !== expected) throw new Error('Bibliography revision does not match the decision digest.');
  const input = strictJson(bytes);
  if (input?.schemaVersion !== 1 || !Array.isArray(input.records) || !input.records.length || input.records.length > 16 ||
      input.records.some(row => !id(row?.id) || !doi(row.doi) || !text(row.title, 1024) || !version(row.version))) {
    throw new Error('Expected 1–16 bibliography records with canonical DOI, title and exact version.');
  }
  // The bibliography producer merges or marks unresolved every component
  // linked by a shared DOI or PMID. This handoff rejects both outcomes, so
  // only uniqueness is needed here, on the already pinned snapshot. Title/year
  // suggestions are not identity links. DOI/version are already canonical above.
  const targets = new Map();
  for (const row of input.records) {
    if (targets.has(row.id) || !Number.isInteger(row.year) || row.year < 1000 || row.year > 9999 ||
        (row.pmid != null && (typeof row.pmid !== 'string' || !/^[1-9]\d{0,15}$/.test(row.pmid)))) {
      throw new Error('Local bibliography reconciliation failed.');
    }
    targets.set(row.id, row);
  }
  const dois = new Set();
  const pmids = new Set();
  for (const row of targets.values()) {
    if (dois.has(row.doi) || (row.pmid != null && pmids.has(row.pmid))) {
      throw new Error('Use a reconciled bibliography revision without duplicate or unresolved records.');
    }
    dois.add(row.doi);
    if (row.pmid != null) pmids.add(row.pmid);
  }
  return targets;
}

function attemptsFor(entry, target, directory) {
  const seen = new Set();
  for (const row of entry.candidates) {
    if (!shape(row, ['id', 'file', 'sha256', 'doi', 'title', 'version', 'source', 'accessBasis', 'identityLocator']) ||
        !id(row.id) || seen.has(row.id) || !pdfName(row.file) || !digest(row.sha256) || !doi(row.doi) ||
        !text(row.title, 1024) || !version(row.version) || !text(row.source, 1024) || !text(row.accessBasis, 512) ||
        !text(row.identityLocator, 256)) throw new Error('Invalid held candidate or missing recorded provenance.');
    seen.add(row.id);
  }
  const exact = entry.candidates.filter(row => row.doi === target.doi && row.version === target.version && row.title === target.title);
  const attempts = entry.candidates.map(row => ({ candidateId: row.id, status: !exact.includes(row) ? 'identity-mismatch' :
    exact.length > 1 ? 'ambiguous' : 'unchecked' }));
  if (exact.length !== 1) return { status: 'not-ready', attempts };
  const [candidate] = exact;
  const attempt = attempts.find(row => row.candidateId === candidate.id);
  if (entry.candidates.some(row => row !== candidate && row.sha256 === candidate.sha256)) {
    attempt.status = 'conflicting-identity-for-digest';
    return { status: 'not-ready', attempts };
  }
  const path = join(directory, candidate.file);
  let bytes;
  try { bytes = snapshot(path, 8 * MiB); }
  catch {
    attempt.status = 'pdf-unreadable';
    return { status: 'not-ready', attempts };
  }
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) attempt.status = 'not-pdf';
  else if (sha(bytes) !== candidate.sha256) attempt.status = 'checksum-mismatch';
  else {
    attempt.status = 'checked';
    return { status: 'ready-for-extraction', attempts, pdf: { path, sha256: candidate.sha256,
      source: candidate.source, accessBasis: candidate.accessBasis, identityLocator: candidate.identityLocator } };
  }
  return { status: 'not-ready', attempts };
}

function check(decisions, targets, directory) {
  if (!Array.isArray(decisions.entries) || decisions.entries.length !== targets.size) {
    throw new Error('Provide one decision per bibliography record.');
  }
  const seen = new Set();
  const accepted = new Set();
  return decisions.entries.map(entry => {
    const target = targets.get(entry?.recordId);
    if (!target || seen.has(entry.recordId)) throw new Error('Unknown or duplicate bibliography record ID.');
    seen.add(entry.recordId);
    const identity = { recordId: target.id, doi: target.doi, title: target.title, version: target.version };
    if (entry.status === 'inaccessible' && shape(entry, ['recordId', 'status', 'reason', 'nextAccessOption']) &&
        text(entry.reason, 512) && text(entry.nextAccessOption, 512)) {
      return { ...identity, status: 'inaccessible', reason: entry.reason, nextAccessOption: entry.nextAccessOption };
    }
    if (entry.status !== 'held' || !shape(entry, ['recordId', 'status', 'candidates']) || !Array.isArray(entry.candidates) ||
        !entry.candidates.length || entry.candidates.length > 4) throw new Error('Invalid held or inaccessible decision.');
    const receipt = attemptsFor(entry, target, directory);
    if (receipt.pdf) {
      if (accepted.has(receipt.pdf.sha256)) throw new Error('One PDF revision cannot represent multiple reports in this handoff.');
      accepted.add(receipt.pdf.sha256);
    }
    return { ...identity, ...receipt };
  });
}

try {
  const [bibliography, manifest, ...rest] = process.argv.slice(2);
  if (!bibliography || !manifest || rest.length) throw new Error('Usage: check-held-handoff.mjs BIBLIOGRAPHY DECISIONS');
  const path = resolve(manifest);
  const bytes = snapshot(path, 256 * KiB);
  const decisions = strictJson(bytes);
  if (!shape(decisions, ['schemaVersion', 'kind', 'bibliographySha256', 'entries']) || decisions.schemaVersion !== 1 ||
      decisions.kind !== 'held-paper-handoff' || !digest(decisions.bibliographySha256)) throw new Error('Invalid held-copy decision manifest.');
  const entries = check(decisions, worklist(resolve(bibliography), decisions.bibliographySha256), dirname(path));
  const incomplete = entries.some(entry => entry.status === 'not-ready');
  console.log(JSON.stringify({ schemaVersion: 1, kind: 'held-paper-handoff-receipt', decisionsSha256: sha(bytes),
    bibliographySha256: decisions.bibliographySha256, status: incomplete ? 'not-ready' : 'decisions-checked', entries,
    limits: 'Checks declared DOI, title and version against the bibliography, and the held file header and SHA-256. Does not authenticate the declared PDF identity, permission, correction status, or claim support. Compare extraction sourceSha256 with pdf.sha256 before using text.' }, null, 2));
  if (incomplete) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read local handoff inputs.' : error.message);
  process.exitCode = 1;
}
