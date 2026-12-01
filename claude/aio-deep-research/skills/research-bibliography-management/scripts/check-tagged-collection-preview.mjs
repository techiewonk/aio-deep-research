import { createHash } from 'node:crypto';
import { constants, lstatSync, openSync, realpathSync, fstatSync, readSync, closeSync } from 'node:fs';

const maxBytes = 256 * 1024;
const maxCollections = 32;
const maxItems = 512;
const maxTags = 32;
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}(?![\s\S])/.test(value);
const cite = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}(?![\s\S])/.test(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) => object(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const fail = message => { throw new Error(message); };
const local = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readExport(path, pin) {
  if (!local(path) || !lstatSync(path).isFile()) fail('Export must be a regular local file.');
  const resolved = realpathSync.native(path);
  if (!local(resolved)) fail('Export must resolve to a local path.');
  const fd = openSync(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  const bytes = Buffer.alloc(maxBytes + 1);
  let length = 0;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) fail('Export must be a regular file of at most 256 KiB.');
    while (length < bytes.length) {
      const n = readSync(fd, bytes, length, bytes.length - length, null);
      if (!n) break;
      length += n;
    }
    if (length !== stat.size) fail('Export changed size while reading.');
  } finally { closeSync(fd); }
  const input = bytes.subarray(0, length);
  if (createHash('sha256').update(input).digest('hex') !== pin) fail('Export SHA-256 does not match its pin.');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input); }
  catch { fail('Export is not valid UTF-8.'); }
  return parseExport(text);
}

function parseExport(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { fail('Export is not valid JSON.'); }
  // Scan the checked grammar for object keys before accepting JSON.parse's result.
  // Match complete quoted strings so brackets and colons in values are not tokens.
  const stack = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\[^])*?")([ \t\r\n]*:)?|[{}\[\]]/g)) {
    if (token === '{' || token === '[') {
      stack.push(token === '{' ? new Set() : null);
      if (stack.length > 8) fail('Export exceeds the JSON nesting limit.');
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (token.length > key.length) {
      const names = stack.at(-1);
      const name = JSON.parse(key);
      if (names.has(name)) fail('Export contains a duplicate JSON member.');
      names.add(name);
    }
  }
  return data;
}

function uniqueList(value, max, test, getId = entry => entry) {
  return Array.isArray(value) && value.length <= max && value.every(test) &&
    new Set(value.map(getId)).size === value.length;
}

function preview(data, exportSha256, tag, collectionKeys) {
  if (!shape(data, ['schemaVersion', 'collections', 'items']) || data.schemaVersion !== 1 ||
      !uniqueList(data.collections, maxCollections, row => shape(row, ['key']) && id(row.key), row => row.key) ||
      !Array.isArray(data.items) || data.items.length > maxItems) {
    fail('Expected a bounded version 1 tagged export with distinct collection IDs.');
  }
  const declared = new Set(data.collections.map(row => row.key));
  if (!collectionKeys.every(key => declared.has(key))) fail('Filter names an unknown collection.');
  const perCollection = new Map(collectionKeys.map(key => [key, 0]));
  const seenIds = new Set();
  const seenKeys = new Set();
  const works = [];
  const memberships = [];
  const failures = [];
  const selectedFailures = [];
  let selectedMalformed = 0;
  for (const [index, item] of data.items.entries()) {
    const itemKey = object(item) && id(item.key) ? item.key : null;
    if (itemKey !== null) {
      if (seenIds.has(itemKey)) fail('Export contains a repeated item ID.');
      seenIds.add(itemKey);
    }
    const hasCollections = uniqueList(item?.collections, maxCollections, key => id(key) && declared.has(key));
    const hasTags = uniqueList(item?.tags, maxTags, row => shape(row, ['tag']) && id(row.tag), row => row.tag);
    const links = hasCollections ? item.collections.filter(key => perCollection.has(key)) : [];
    const selected = hasCollections && hasTags ? links.length > 0 && item.tags.some(row => row.tag === tag) : null;
    const issues = [];
    if (!shape(item, ['key', 'citationKey', 'collections', 'tags'])) issues.push('invalid-item-fields');
    if (itemKey === null) issues.push('invalid-item-id');
    if (!cite(item?.citationKey)) issues.push('invalid-citation-key');
    if (!hasCollections) issues.push('invalid-collections');
    if (!hasTags) issues.push('invalid-tags');
    if (issues.length) {
      failures.push({ index, itemKey, selected, issues });
      if (selected) {
        selectedMalformed++;
        if (itemKey !== null) selectedFailures.push({ itemKey });
      }
      continue;
    }
    if (!selected) continue;
    const { citationKey } = item;
    const folded = citationKey.toLowerCase();
    if (seenKeys.has(folded)) fail('Selected items have duplicate or case-colliding citation keys.');
    seenKeys.add(folded);
    works.push({ itemKey, citationKey });
    for (const collectionKey of links) {
      memberships.push({ collectionKey, itemKey });
      perCollection.set(collectionKey, perCollection.get(collectionKey) + 1);
    }
  }
  return { schemaVersion: 1, status: failures.length ? 'blocked' : 'passed', exportSha256,
    filter: { tag, collectionKeys },
    counts: { records: data.items.length, valid: data.items.length - failures.length, malformed: failures.length,
      selectedWorks: works.length, selectedMemberships: memberships.length, selectedMalformed,
      perCollection: [...perCollection].map(([collectionKey, selectedWorks]) => ({ collectionKey, selectedWorks })) },
    works, memberships, failures,
    keySnapshot: { schemaVersion: 1, entries: works, failures: selectedFailures } };
}

try {
  const [path, pin, tag, ...collectionKeys] = process.argv.slice(2);
  if (!path || !pin || !/^[a-f0-9]{64}(?![\s\S])/.test(pin) || !id(tag) || !collectionKeys.length ||
      !uniqueList(collectionKeys, maxCollections, id)) {
    fail('Usage: check-tagged-collection-preview.mjs EXPORT EXPORT_SHA256 TAG COLLECTION [COLLECTION ...]');
  }
  const report = preview(readExport(path, pin), pin, tag, collectionKeys);
  console.log(JSON.stringify(report, null, 2));
  if (report.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local export file.' : error.message);
  process.exitCode = 2;
}
