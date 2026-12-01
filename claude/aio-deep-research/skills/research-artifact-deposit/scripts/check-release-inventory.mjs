import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const maxEntries = 32;
const maxRecordBytes = 32 * 1024;
const maxFileBytes = 1024 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const token = value => typeof value === 'string' && value.length <= 80 && /^[a-z0-9]/i.test(value) && !/[^a-z0-9._-]/i.test(value);
const fileName = value => token(value) && !value.endsWith('.') &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);
const isDigest = value => typeof value === 'string' && value.length === 64 && !/[^0-9a-f]/.test(value);
const exactFields = (value, fields) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
const worklist = value => Array.isArray(value) && value.length > 0 && value.length <= maxEntries;

function parseInventory(bytes) {
  let text, record;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    record = JSON.parse(text);
  } catch {
    throw new Error('Expected valid UTF-8 JSON.');
  }
  // Syntax is already valid. A string after an object opener or a comma in
  // that object is a key. Consume complete strings to ignore their punctuation.
  const containers = [];
  for (const [part] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],]/gs)) {
    const current = containers.at(-1);
    if (part === '{') containers.push({ keys: new Set(), expectKey: true });
    else if (part === '[') containers.push(null);
    else if (part === '}' || part === ']') containers.pop();
    else if (part === ',' && current) current.expectKey = true;
    else if (part.startsWith('"') && current?.expectKey) {
      const key = JSON.parse(part);
      if (current.keys.has(key)) throw new Error('Duplicate JSON object key.');
      current.keys.add(key);
      current.expectKey = false;
    }
    if (containers.length > 8) throw new Error('Inventory nesting exceeds 8 levels.');
  }
  return record;
}

function readLocalFile(path) {
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n || before.size > maxFileBytes) return null;
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    if (!opened.isFile() || opened.nlink !== 1n || before.dev !== opened.dev || before.ino !== opened.ino ||
        opened.size > maxFileBytes) return null;
    const bytes = Buffer.alloc(Number(opened.size) + 1);
    let length = 0;
    while (length < bytes.length) {
      const n = readSync(fd, bytes, length, bytes.length - length, null);
      if (n === 0) break;
      length += n;
    }
    const after = fstatSync(fd, { bigint: true });
    if (BigInt(length) !== opened.size || after.size !== opened.size || after.mtimeNs !== opened.mtimeNs ||
        after.ctimeNs !== opened.ctimeNs) return null;
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function reconcile(input, root) {
  if (!exactFields(input, ['kind', 'schemaVersion', 'releaseRevision', 'depositStatus', 'inventory', 'requestedPayload']) ||
      input.kind !== 'synthetic-release-inventory' || input.schemaVersion !== 1 || !token(input.releaseRevision) ||
      input.depositStatus !== 'pending' || !worklist(input.inventory) || !worklist(input.requestedPayload)) {
    throw new Error('Expected a version 1 synthetic release inventory with deposit pending and bounded lists.');
  }
  const rows = new Map();
  for (const row of input.inventory) {
    const base = ['name', 'version', 'accessStatus', 'decisionRef'];
    const allowed = row?.accessStatus === 'allowed';
    if (!exactFields(row, [...base, allowed ? 'sha256' : 'reasonCode']) || !fileName(row.name) ||
        !token(row.version) || !token(row.decisionRef) || rows.has(row.name.toLowerCase()) ||
        (allowed ? !isDigest(row.sha256) : !['restricted', 'undecided'].includes(row.accessStatus) || !token(row.reasonCode))) {
      throw new Error('Invalid, duplicate, or incomplete inventory row.');
    }
    rows.set(row.name.toLowerCase(), row);
  }

  const requested = new Set();
  for (const name of input.requestedPayload) {
    if (!fileName(name) || requested.has(name.toLowerCase()) || rows.get(name.toLowerCase())?.name !== name) {
      throw new Error('Each requested filename must identify exactly one declared row with matching spelling.');
    }
    requested.add(name.toLowerCase());
  }

  const verified = [], exclusions = [], issues = [];
  for (const name of input.requestedPayload) {
    const { version, accessStatus, decisionRef, sha256, reasonCode } = rows.get(name.toLowerCase());
    const trace = { name, version, accessStatus, decisionRef };
    if (accessStatus !== 'allowed') {
      exclusions.push({ ...trace, reasonCode });
      continue;
    }
    let bytes;
    try { bytes = readLocalFile(join(root, name)); } catch { /* Record the failure without exposing a host path. */ }
    if (!bytes) issues.push({ ...trace, reason: 'allowed-file-unavailable-or-unsupported' });
    else if (digest(bytes) !== sha256) issues.push({ ...trace, reason: 'allowed-file-digest-mismatch' });
    else verified.push({ ...trace, sha256, size: bytes.length });
  }
  if (!verified.length) issues.push({ reason: 'no-verified-payload-files' });
  return {
    kind: 'synthetic-release-inventory-receipt', schemaVersion: 1, releaseRevision: input.releaseRevision,
    status: issues.length ? 'blocked' : 'local-inventory-verified', depositStatus: 'pending',
    requestedPayload: input.requestedPayload, verified, exclusions, issues,
    limits: 'Synthetic local check only. Verifies requested allowed file bytes, not decision authenticity, access rights, licenses, repository requirements, or workspace completeness. No files copied, uploaded, or published; no permissions changed or identifiers minted.',
  };
}

try {
  const [workspace, ...extra] = process.argv.slice(2);
  if (!workspace || extra.length || process.stdin.isTTY) {
    throw new Error('Pipe a synthetic inventory into check-release-inventory.mjs WORKSPACE.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxRecordBytes) throw new Error('Inventory exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const input = parseInventory(bytes);
  const root = realpathSync(workspace);
  if (!lstatSync(root).isDirectory()) throw new Error('Expected a local workspace directory.');
  const receipt = reconcile(input, root);
  console.log(JSON.stringify({ ...receipt, inputSha256: digest(bytes) }, null, 2));
  if (receipt.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not open the local workspace or read the inventory.' : error.message);
  process.exitCode = 2;
}
