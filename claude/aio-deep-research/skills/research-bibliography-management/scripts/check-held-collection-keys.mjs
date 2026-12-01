import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';

const maxBytes = 1024 * 1024;
const maxCollections = 128;
const maxItems = 512;
const maxMemberships = 4096;
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}(?![\s\S])/.test(value);
const key = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}(?![\s\S])/.test(value);
const fields = (value, names) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
const fail = message => { throw new Error(message); };
const localPath = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readPinned(path, pin, label) {
  if (!localPath(path) || !lstatSync(path).isFile()) fail(`${label} must be a regular local file.`);
  const resolved = realpathSync.native(path);
  if (!localPath(resolved)) fail(`${label} must resolve to a local path.`);
  const fd = openSync(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) fail(`${label} must be a regular file of at most 1 MiB.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    if (count !== stat.size) fail(`${label} changed size while reading.`);
    const input = bytes.subarray(0, count);
    if (createHash('sha256').update(input).digest('hex') !== pin) fail(`${label} SHA-256 does not match its pin.`);
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input); }
    catch { fail(`${label} is not valid UTF-8.`); }
  } finally { closeSync(fd); }
}

function parseSnapshot(text, label) {
  let data;
  try { data = JSON.parse(text); }
  catch { fail(`${label} is not valid JSON.`); }

  // Once the grammar is checked, any quoted token followed by a colon is an object member.
  const stack = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      const start = i++;
      while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
      let next = i + 1;
      while (' \t\r\n'.includes(text[next] ?? ':')) next++;
      if (text[next] === ':') {
        const member = JSON.parse(text.slice(start, i + 1));
        const names = stack.at(-1);
        if (names.has(member)) fail(`${label} contains a duplicate JSON member.`);
        names.add(member);
      }
    } else if (char === '{' || char === '[') {
      stack.push(char === '{' ? new Set() : null);
      if (stack.length > 8) fail(`${label} exceeds the JSON nesting limit.`);
    } else if (char === '}' || char === ']') stack.pop();
  }
  return data;
}

function reserveKey(seen, citationKey, label) {
  const folded = citationKey.toLowerCase();
  if (seen.has(folded)) fail(`${label} has a duplicate or case-colliding citation key.`);
  seen.add(folded);
}

function selectedItems(data) {
  if (!fields(data, ['schemaVersion', 'collections']) || data.schemaVersion !== 1 ||
      !Array.isArray(data.collections) || data.collections.length > maxCollections) {
    fail('Expected a bounded version 1 selected-item snapshot.');
  }
  const works = new Map();
  const memberships = [];
  const collections = new Set();
  const keys = new Set();
  for (const collection of data.collections) {
    if (!fields(collection, ['collectionKey', 'items']) || !id(collection.collectionKey) ||
        collections.has(collection.collectionKey) || !Array.isArray(collection.items)) {
      fail('Invalid or duplicate selected collection.');
    }
    collections.add(collection.collectionKey);
    const members = new Set();
    for (const row of collection.items) {
      if (!fields(row, ['itemKey', 'citationKey']) || !id(row.itemKey) || !key(row.citationKey) ||
          members.has(row.itemKey) || memberships.length === maxMemberships) {
        fail('Invalid, duplicate, or excessive selected membership.');
      }
      const existing = works.get(row.itemKey);
      if (existing) {
        if (existing.citationKey !== row.citationKey) fail('Conflicting selected citation keys for one item.');
      } else {
        if (works.size === maxItems) fail('Too many selected items.');
        reserveKey(keys, row.citationKey, 'Selected snapshot');
        works.set(row.itemKey, row);
      }
      members.add(row.itemKey);
      memberships.push({ collectionKey: collection.collectionKey, itemKey: row.itemKey });
    }
  }
  return { works, memberships };
}

function exportOutcomes(data) {
  if (!fields(data, ['schemaVersion', 'entries', 'failures']) || data.schemaVersion !== 1 ||
      !Array.isArray(data.entries) || !Array.isArray(data.failures) || data.entries.length + data.failures.length > maxItems) {
    fail('Expected a bounded version 1 export snapshot.');
  }
  const outcomes = new Map();
  const keys = new Set();
  for (const row of data.entries) {
    if (!fields(row, ['itemKey', 'citationKey']) || !id(row.itemKey) || !key(row.citationKey) || outcomes.has(row.itemKey)) {
      fail('Invalid or duplicate export entry.');
    }
    reserveKey(keys, row.citationKey, 'Export snapshot');
    outcomes.set(row.itemKey, row.citationKey);
  }
  for (const row of data.failures) {
    if (!fields(row, ['itemKey']) || !id(row.itemKey) || outcomes.has(row.itemKey)) {
      fail('Invalid or duplicate export failure, or item both exported and failed.');
    }
    outcomes.set(row.itemKey, null);
  }
  return outcomes;
}

try {
  const [selectedPath, selectedSha256, exportPath, exportSha256, ...extra] = process.argv.slice(2);
  if (!selectedPath || !exportPath || !digest(selectedSha256) || !digest(exportSha256) || extra.length) {
    fail('Usage: check-held-collection-keys.mjs SELECTED SELECTED_SHA256 EXPORT EXPORT_SHA256');
  }
  const selection = readPinned(selectedPath, selectedSha256, 'Selected-item snapshot');
  const exported = readPinned(exportPath, exportSha256, 'Export snapshot');
  const { works, memberships } = selectedItems(parseSnapshot(selection, 'Selected-item snapshot'));
  const outcomes = exportOutcomes(parseSnapshot(exported, 'Export snapshot'));
  const matched = [];
  const findings = [];
  for (const { itemKey, citationKey } of works.values()) {
    const exportedKey = outcomes.get(itemKey);
    if (exportedKey === citationKey) matched.push({ itemKey, citationKey });
    else if (exportedKey === undefined) findings.push({ code: 'omitted-item', itemKey, expectedKey: citationKey });
    else if (exportedKey === null) findings.push({ code: 'failed-item', itemKey, expectedKey: citationKey });
    else findings.push({ code: 'stale-export-key', itemKey, expectedKey: citationKey, exportedKey });
  }
  for (const [itemKey, exportedKey] of outcomes) {
    if (!works.has(itemKey)) findings.push({ code: exportedKey === null ? 'unselected-failure' : 'unselected-export-item', itemKey, exportedKey });
  }
  console.log(JSON.stringify({ schemaVersion: 1, status: findings.length ? 'blocked' : 'passed', selectedSha256, exportSha256,
    works: [...works.values()], memberships, matched, findings }, null, 2));
  if (findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local input file.' : error.message);
  process.exitCode = 2;
}
