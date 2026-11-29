import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 1024 * 1024;
const maxUses = 4096;
const maxRecords = 512;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const citationKey = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}(?![\s\S])/.test(value);
const sourceId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}(?![\s\S])/.test(value);
const hasFields = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
const fail = (message) => { throw new Error(message); };

function readPinned(path, expected, label) {
  if (/^[\\/]{2}|:\/\//.test(path) || path.replace(/^[A-Za-z]:/, '').includes(':') || !lstatSync(path).isFile()) {
    fail(`${label} must be a regular local file.`);
  }
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) fail(`${label} must be a regular file of at most 1 MiB.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let count = 0;
    while (count < buffer.length) {
      const n = readSync(fd, buffer, count, buffer.length - count, null);
      if (!n) break;
      count += n;
    }
    if (count !== stat.size) fail(`${label} changed size while reading.`);
    const bytes = buffer.subarray(0, count);
    const sha = sha256(bytes);
    if (sha !== expected) fail(`${label} SHA-256 does not match the supplied pin.`);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { fail(`${label} is not valid UTF-8.`); }
    if (text.startsWith('﻿')) fail(`${label} must not have a UTF-8 BOM.`);
    return { text, sha };
  } finally { closeSync(fd); }
}

function parseJson(text, label) {
  let data;
  try { data = JSON.parse(text); }
  catch { fail(`${label} is not valid JSON.`); }
  // With grammar already checked, a string followed by a colon is always a member name.
  const containers = [];
  for (const [token, member] of text.matchAll(/("(?:[^"\\]|\\.)*")[ \t\r\n]*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    if (member) {
      const name = JSON.parse(member);
      const names = containers.at(-1);
      if (names.has(name)) fail(`${label} has a duplicate JSON member.`);
      names.add(name);
    } else if (token === '{' || token === '[') {
      containers.push(token === '{' ? new Set() : null);
      if (containers.length > 8) fail(`${label} exceeds the JSON nesting limit.`);
    } else if (token === '}' || token === ']') containers.pop();
  }
  return data;
}

function checkUsage(format, text) {
  const uses = new Map();
  let count = 0;
  function note(key, position) {
    if (!citationKey(key)) fail(`Invalid citation key at usage position ${position}.`);
    if (++count > maxUses) fail('Too many citation occurrences (maximum 4096).');
    if (!uses.has(key)) uses.set(key, []);
    uses.get(key).push(position);
  }
  if (format === 'manifest') {
    const data = parseJson(text, 'Usage manifest');
    if (!hasFields(data, ['schemaVersion', 'citationKeys']) || data.schemaVersion !== 1 || !Array.isArray(data.citationKeys)) {
      fail('Expected a version 1 usage manifest with a citationKeys array.');
    }
    data.citationKeys.forEach((key, i) => note(key, i + 1));
  } else {
    for (const [i, line] of text.split(/\r?\n/).entries()) {
      if (line.length > 8192) fail(`Recorded AUX line ${i + 1} exceeds 8192 characters.`);
      if (/^[ \t]*(?:\\relax)?[ \t]*(?![\s\S])/.test(line)) continue;
      const match = /^[ \t]*\\citation\{([^{}]*)\}[ \t]*(?![\s\S])/.exec(line);
      if (!match) fail(`Unsupported recorded AUX line ${i + 1}; supply a usage manifest for other syntax.`);
      for (const key of match[1].split(',')) note(key.replace(/^[ \t]+|[ \t]+$/g, ''), i + 1);
    }
    if (!count) fail('Recorded AUX has no citation records; use an explicit empty manifest for zero citations.');
  }
  return uses;
}

function checkReceipt(text) {
  const record = parseJson(text, 'Bibliography receipt');
  const draftPins = ['bibtexSha256', 'risSha256', 'cslJsonSha256'].filter(field => Object.hasOwn(record ?? {}, field));
  if (draftPins.length !== 1 || !hasFields(record, ['schemaVersion', 'inputSha256', 'status', 'keyMap', 'findings', 'limits', draftPins[0]]) ||
      record.schemaVersion !== 1 || record.status !== 'round-trip-preserved' || !digest(record.inputSha256) ||
      !digest(record[draftPins[0]]) || typeof record.limits !== 'string' || !Array.isArray(record.findings) || record.findings.length ||
      !Array.isArray(record.keyMap) || !record.keyMap.length || record.keyMap.length > maxRecords) {
    fail('Expected a successful version 1 bibliography round-trip receipt with a draft pin and no findings.');
  }
  const keyMap = new Map();
  const foldedKeys = new Set();
  const sourceIds = new Set();
  for (const row of record.keyMap) {
    if (!hasFields(row, ['citationKey', 'keptId', 'sourceIds']) || !citationKey(row.citationKey) || !sourceId(row.keptId) ||
        !Array.isArray(row.sourceIds) || !row.sourceIds.length || row.sourceIds[0] !== row.keptId) {
      fail('Invalid bibliography key-map row.');
    }
    const folded = row.citationKey.toLowerCase();
    if (foldedKeys.has(folded)) fail('Duplicate or case-colliding bibliography citation key.');
    foldedKeys.add(folded);
    for (const id of row.sourceIds) {
      if (!sourceId(id) || sourceIds.has(id) || sourceIds.size >= maxRecords) fail('Invalid, duplicate or excessive bibliography source IDs.');
      sourceIds.add(id);
    }
    keyMap.set(row.citationKey, row);
  }
  return { inputSha256: record.inputSha256, draftPin: { [draftPins[0]]: record[draftPins[0]] }, keyMap };
}

try {
  const [format, usagePath, usagePin, receiptPath, receiptPin, ...extra] = process.argv.slice(2);
  if (!['aux', 'manifest'].includes(format) || !usagePath || !receiptPath || !digest(usagePin) || !digest(receiptPin) || extra.length) {
    fail('Usage: citation-key-preflight.mjs aux|manifest USAGE USAGE_SHA256 RECEIPT RECEIPT_SHA256');
  }
  const usage = readPinned(usagePath, usagePin, 'Usage input');
  const receipt = readPinned(receiptPath, receiptPin, 'Bibliography receipt');
  const uses = checkUsage(format, usage.text);
  const { inputSha256, draftPin, keyMap } = checkReceipt(receipt.text);
  const missing = [];
  const matched = [];
  const unused = [];
  for (const [citationKey, positions] of uses) {
    const row = keyMap.get(citationKey);
    if (row) matched.push({ ...row, positions });
    else missing.push({ code: 'missing-citation-record', severity: 'blocking', citationKey, positions });
  }
  for (const [key, row] of keyMap) {
    if (!uses.has(key)) unused.push({ code: 'unused-retained-key', severity: 'informational', ...row });
  }
  console.log(JSON.stringify({
    schemaVersion: 1, status: missing.length ? 'blocked' : 'passed', usageFormat: format, usageSha256: usage.sha,
    bibliographyReceiptSha256: receipt.sha, bibliographyInputSha256: inputSha256, ...draftPin,
    positionKind: format === 'aux' ? 'aux-line' : 'manifest-index', matched, missing, unused,
    claimSupport: 'not-assessed',
    limits: 'Checks exact keys in the supplied snapshots only; no TeX, metadata verification, or claim support.',
  }, null, 2));
  if (missing.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local input file.' : error.message);
  process.exitCode = 2;
}
