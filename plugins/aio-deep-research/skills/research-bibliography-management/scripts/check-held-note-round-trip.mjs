import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join, parse, resolve, sep } from 'node:path';

const maxBytes = 256 * 1024;
const maxRows = 256;
const fail = message => { throw new Error(message); };
const pinPattern = /^[a-f0-9]{64}$/;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}(?![\s\S])/;
const doiPattern = /^10\.[0-9]{4,9}\/[!-~]+(?![\s\S])/;
const text = (value, limit) => typeof value === 'string' && value.length <= limit && value.trim().length > 0;
const shape = (value, required, optional) => value && typeof value === 'object' && !Array.isArray(value) &&
  required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || key === optional);

function readPinned(path, pin, label) {
  // Reject remote/device syntax and symlink/junction components before opening a local input.
  if (/^[\\/]{2}/.test(path) || path.replace(/^[A-Za-z]:[\\/]/, '').includes(':')) {
    fail(`${label}: expected a local file path.`);
  }
  const absolute = resolve(path);
  const { root } = parse(absolute);
  if (/^[\\/]{2}/.test(root)) fail(`${label}: expected a local file path.`);
  const parts = absolute.slice(root.length).split(sep);
  if (parts.length > 64) fail(`${label}: file path is too deep.`);
  let current = root;
  let before;
  for (const [index, part] of parts.entries()) {
    current = join(current, part);
    before = lstatSync(current);
    if (index === parts.length - 1 ? !before.isFile() : !before.isDirectory()) {
      fail(`${label}: expected a regular local file without symlink components.`);
    }
  }
  const fd = openSync(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size > maxBytes) {
      fail(`${label}: expected a stable regular file of at most 256 KiB.`);
    }
    const buffer = Buffer.alloc(opened.size + 1);
    let used = 0;
    while (used < buffer.length) {
      const count = readSync(fd, buffer, used, buffer.length - used, used);
      if (!count) break;
      used += count;
    }
    if (used !== opened.size) fail(`${label}: file size changed during reading.`);
    const bytes = buffer.subarray(0, used);
    if (createHash('sha256').update(bytes).digest('hex') !== pin) fail(`${label}: SHA-256 mismatch.`);
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { fail(`${label}: invalid UTF-8.`); }
  } finally { closeSync(fd); }
}

function parseWorklist(source, label) {
  let data;
  try { data = JSON.parse(source); }
  catch { fail(`${label}: invalid JSON.`); }

  // With JSON grammar established, a string token followed by ':' is a member name.
  // Decode it before checking uniqueness so escaped spellings cannot hide duplicates.
  const containers = [];
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      const start = index++;
      while (source[index] !== '"') index += source[index] === '\\' ? 2 : 1;
      let end = index + 1;
      while (/[ \t\r\n]/.test(source[end] ?? '')) end++;
      if (source[end] === ':') {
        const name = JSON.parse(source.slice(start, index + 1));
        const names = containers.at(-1);
        if (names.has(name)) fail(`${label}: duplicate JSON member.`);
        names.add(name);
      }
    } else if (char === '{' || char === '[') {
      if (containers.length === 8) fail(`${label}: JSON nesting exceeds the limit.`);
      containers.push(char === '{' ? new Set() : null);
    } else if (char === '}' || char === ']') containers.pop();
  }
  return data;
}

function indexWorklist(data, label, original) {
  if (!shape(data, ['schemaVersion', 'revisions', 'notes']) || data.schemaVersion !== 1 ||
      !Array.isArray(data.revisions) || !Array.isArray(data.notes) ||
      data.revisions.length > maxRows || data.notes.length > maxRows || (original && !data.notes.length)) {
    fail(`${label}: expected a bounded version 1 note worklist.`);
  }
  const revisions = new Map();
  for (const row of data.revisions) {
    if (!shape(row, ['revisionId', 'doi', 'bibliographicPages']) ||
        typeof row.revisionId !== 'string' || !idPattern.test(row.revisionId) ||
        !text(row.doi, 256) || !doiPattern.test(row.doi) ||
        (row.bibliographicPages !== null && !text(row.bibliographicPages, 128))) {
      fail(`${label}: invalid revision row.`);
    }
    if (revisions.has(row.revisionId)) fail(`${label}: duplicate revision ID.`);
    revisions.set(row.revisionId, row);
  }
  const notes = new Map();
  for (const row of data.notes) {
    if (!shape(row, ['noteId', 'revisionId', 'body'], 'pageLocator') ||
        typeof row.noteId !== 'string' || !idPattern.test(row.noteId) || !revisions.has(row.revisionId) ||
        !text(row.body, 4096) || ((original || row.pageLocator != null) && !text(row.pageLocator, 128))) {
      fail(`${label}: invalid note row or unknown note revision.`);
    }
    if (notes.has(row.noteId)) fail(`${label}: duplicate note ID.`);
    notes.set(row.noteId, row);
  }
  return { revisions, notes };
}

function compare(original, returned) {
  const findings = [];
  for (const [revisionId, expected] of original.revisions) {
    const actual = returned.revisions.get(revisionId);
    if (!actual) findings.push({ code: 'missing-revision', revisionId });
    else {
      if (actual.doi !== expected.doi) findings.push({ code: 'changed-doi', revisionId });
      if (actual.bibliographicPages !== expected.bibliographicPages) findings.push({ code: 'changed-bibliographic-pages', revisionId });
    }
  }
  for (const revisionId of returned.revisions.keys()) {
    if (!original.revisions.has(revisionId)) findings.push({ code: 'unexpected-revision', revisionId });
  }
  for (const [noteId, expected] of original.notes) {
    const actual = returned.notes.get(noteId);
    if (!actual) {
      findings.push({ code: 'missing-note', noteId });
      continue;
    }
    if (actual.revisionId !== expected.revisionId) {
      const expectedDoi = original.revisions.get(expected.revisionId).doi;
      const sameDoiSurvivor = original.revisions.get(actual.revisionId)?.doi === expectedDoi &&
        returned.revisions.get(actual.revisionId).doi === expectedDoi;
      const merged = !returned.revisions.has(expected.revisionId) && sameDoiSurvivor;
      findings.push({ code: merged ? 'merged-revision' : 'reassigned-note', noteId,
        revisionId: expected.revisionId, returnedRevisionId: actual.revisionId });
    }
    if (actual.pageLocator !== expected.pageLocator) {
      findings.push({ code: actual.pageLocator == null ? 'missing-page-locator' : 'changed-page-locator', noteId });
    }
    if (actual.body !== expected.body) findings.push({ code: 'changed-note-body', noteId });
  }
  for (const noteId of returned.notes.keys()) {
    if (!original.notes.has(noteId)) findings.push({ code: 'unexpected-note', noteId });
  }
  return findings;
}

try {
  const [originalPath, originalSha256, returnedPath, returnedSha256, ...extra] = process.argv.slice(2);
  const validPin = pin => pin?.length === 64 && pinPattern.test(pin);
  if (!originalPath || !returnedPath || !validPin(originalSha256) || !validPin(returnedSha256) || extra.length) {
    fail('Usage: check-held-note-round-trip.mjs ORIGINAL ORIGINAL_SHA256 RETURNED RETURNED_SHA256');
  }
  const load = (path, pin, label, original) => indexWorklist(parseWorklist(readPinned(path, pin, label), label), label, original);
  const original = load(originalPath, originalSha256, 'Original worklist', true);
  const returned = load(returnedPath, returnedSha256, 'Returned worklist', false);
  const findings = compare(original, returned);
  console.log(JSON.stringify({ schemaVersion: 1, status: findings.length ? 'blocked' : 'passed',
    originalSha256, returnedSha256, findings }, null, 2));
  if (findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local input file.' : error.message);
  process.exitCode = 2;
}
