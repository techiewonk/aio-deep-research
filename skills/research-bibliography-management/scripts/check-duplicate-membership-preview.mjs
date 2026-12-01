import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';

const maxBytes = 32 * 1024;
const pinPattern = /^[0-9a-f]{64}(?![\s\S])/;
const token = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}(?![\s\S])/;
const doiPattern = /^10\.[0-9]{4,9}\/[a-z0-9][a-z0-9._/-]{0,127}(?![\s\S])/;
const kinds = ['preprint', 'accepted-manuscript', 'version-of-record', 'correction'];
const isToken = value => typeof value === 'string' && token.test(value);
const fields = (object, ...keys) => object !== null && typeof object === 'object' && !Array.isArray(object) &&
  Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
const uniqueTokens = rows => Array.isArray(rows) && rows.length <= 64 && rows.every(isToken) && new Set(rows).size === rows.length;
const fail = message => { throw new Error(message); };
const localPath = path => !!path && !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readPinned(path, pin, label) {
  if (!localPath(path) || !lstatSync(path).isFile()) fail(`${label} must be a regular local file.`);
  const resolved = realpathSync.native(path);
  if (!localPath(resolved)) fail(`${label} must resolve to a local path.`);
  const fd = openSync(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    if (!stat.isFile() || size > maxBytes) fail(`${label} must be a regular file of at most 32 KiB.`);
    const buffer = Buffer.alloc(size + 1);
    let count = 0;
    while (count < buffer.length) {
      const n = readSync(fd, buffer, count, buffer.length - count, null);
      if (!n) break;
      count += n;
    }
    if (count !== size) fail(`${label} changed size while reading.`);
    const bytes = buffer.subarray(0, count);
    if (createHash('sha256').update(bytes).digest('hex') !== pin) fail(`${label} SHA-256 does not match its pin.`);
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { fail(`${label} is not valid UTF-8.`); }
  } finally { closeSync(fd); }
}

function parseRecord(text, label) {
  let row;
  try { row = JSON.parse(text); }
  catch { fail(`${label} is not valid JSON.`); }

  // JSON.parse checks grammar but silently keeps the last value for repeated members.
  // After grammar validation a colon identifies a member name. Reject decimal and
  // exponent spellings so rounding cannot turn a non-integer into an exact revision.
  const containers = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
    const [part] = match;
    if (part === '{' || part === '[') {
      containers.push(part === '{' ? new Set() : null);
      if (containers.length > 8) fail(`${label} exceeds the JSON nesting limit.`);
    } else if (part === '}' || part === ']') {
      containers.pop();
    } else if (part.startsWith('"')) {
      let after = match.index + part.length;
      while (/[ \t\r\n]/.test(text[after] ?? '')) after++;
      if (text[after] !== ':') continue;
      const name = JSON.parse(part);
      const members = containers.at(-1);
      if (members.has(name)) fail(`${label} contains a duplicate JSON member.`);
      members.add(name);
    } else if (/[.eE]/.test(part)) {
      fail(`${label} numeric fields must use integer literals.`);
    }
  }

  if (!fields(row, 'schemaVersion', 'libraryKey', 'itemKey', 'identity', 'citationKey', 'exportOutcome', 'collectionKeys', 'attachments') ||
      row.schemaVersion !== 1 || ![row.libraryKey, row.itemKey, row.citationKey].every(isToken) || !uniqueTokens(row.collectionKeys)) {
    fail(`${label} is not a supported version 1 held record.`);
  }
  if (!fields(row.identity, 'doi', 'version')) fail(`${label} must declare DOI and version.`);
  const { doi, version } = row.identity;
  if ((doi !== null && (typeof doi !== 'string' || !doiPattern.test(doi))) ||
      (version !== null && (!fields(version, 'kind', 'revision') || !kinds.includes(version.kind) ||
        !Number.isSafeInteger(version.revision) || version.revision < 1))) {
    fail(`${label} has an unsupported DOI or version.`);
  }
  const exported = row.exportOutcome;
  if (!(fields(exported, 'status', 'citationKey') && exported.status === 'exported' && isToken(exported.citationKey)) &&
      !(fields(exported, 'status') && exported.status === 'failed')) {
    fail(`${label} has an unsupported export outcome.`);
  }
  if (!Array.isArray(row.attachments) || !row.attachments.every(attachment =>
    fields(attachment, 'attachmentKey', 'status') && ['listed', 'missing'].includes(attachment.status)) ||
    !uniqueTokens(row.attachments.map(attachment => attachment.attachmentKey))) {
    fail(`${label} has invalid, repeated, or excessive attachment entries.`);
  }
  return row;
}

function preview(left, right, leftPin, rightPin) {
  if (left.libraryKey === right.libraryKey && left.itemKey === right.itemKey) fail('Expected two distinct held item keys within a library.');
  const conflicts = [];
  const compare = (field, a, b, equal = (x, y) => x === y) => {
    if (a === null || b === null || !equal(a, b)) {
      conflicts.push({ field, reason: a === null || b === null ? 'not-declared' : 'different', left: a, right: b });
    }
  };
  compare('libraryKey', left.libraryKey, right.libraryKey);
  compare('doi', left.identity.doi, right.identity.doi);
  compare('version', left.identity.version, right.identity.version, (a, b) => a.kind === b.kind && a.revision === b.revision);

  const findings = [];
  const links = new Map();
  const inputs = [[left, leftPin], [right, rightPin]].map(([row, sha256]) => {
    const { libraryKey, itemKey, identity, collectionKeys, citationKey, exportOutcome } = row;
    for (const collectionKey of collectionKeys) {
      if (!links.has(collectionKey)) links.set(collectionKey, []);
      links.get(collectionKey).push(itemKey);
    }
    for (const { attachmentKey, status } of row.attachments) {
      if (status === 'missing') findings.push({ code: 'missing-attachment', libraryKey, itemKey, attachmentKey });
    }
    if (exportOutcome.status === 'failed') findings.push({ code: 'failed-export-item', libraryKey, itemKey });
    else if (exportOutcome.citationKey !== citationKey) {
      findings.push({ code: 'stale-citation-key', libraryKey, itemKey, expected: citationKey, observed: exportOutcome.citationKey });
    }
    return { sha256, libraryKey, itemKey, identity, collectionKeys };
  });
  return {
    schemaVersion: 1,
    mode: 'offline-preview-only',
    status: conflicts.length ? 'identity-unresolved' : 'proposal-only',
    inputs,
    proposedWork: conflicts.length ? null : {
      identity: left.identity,
      libraryKey: left.libraryKey,
      collectionLinks: Array.from(links, ([collectionKey, sourceItemKeys]) => ({ collectionKey, sourceItemKeys })),
    },
    conflicts,
    findings,
  };
}

try {
  const [leftPath, leftPin, rightPath, rightPin, ...extra] = process.argv.slice(2);
  if (extra.length || !leftPath || !rightPath || !pinPattern.test(leftPin ?? '') || !pinPattern.test(rightPin ?? '')) {
    fail('Usage: check-duplicate-membership-preview.mjs LEFT.json LEFT_SHA256 RIGHT.json RIGHT_SHA256');
  }
  const left = parseRecord(readPinned(leftPath, leftPin, 'Left record'), 'Left record');
  const right = parseRecord(readPinned(rightPath, rightPin, 'Right record'), 'Right record');
  console.log(JSON.stringify(preview(left, right, leftPin, rightPin), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
