import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, opendirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const roles = ['manuscript', 'supplement', 'declaration'];
const reviewChecker = fileURLToPath(new URL('./check-submission-receipts.mjs', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isName = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}\.txt$/.test(value) &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./.test(value);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const sameMembers = (a, b) => a.length === b.length && b.every(value => a.includes(value));
const limits = 'Local synthetic text package only. Does not establish venue policy, evidence validity, reviewer identity, or owner authorization. Does not submit.';

function snapshot(path, limit, label) {
  requireThat(lstatSync(path).isFile(), `${label}: expected a regular file.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.size <= limit, `${label}: invalid file type or byte size.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const count = readSync(fd, buffer, offset, buffer.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    requireThat(offset === stat.size, `${label}: size changed while reading.`);
    return buffer.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

// This toy exchange accepts only the generated serialization. A duplicate key
// (including an escaped spelling of the same key) necessarily fails round-trip.
function readRecord(bytes, label) {
  const text = utf8.decode(bytes);
  const value = JSON.parse(text);
  requireThat(text === `${JSON.stringify(value, null, 2)}\n`, `${label}: expected generated JSON without duplicate keys.`);
  return value;
}

function verify(args) {
  const [stage, manifestPath, checklistPath, worklistPath, receiptPath, receiptSha256] = args;
  requireThat(args.length === 6 && isDigest(receiptSha256),
    'Usage: check-staged-submission.mjs STAGE MANIFEST CHECKLIST WORKLIST RECEIPT RETAINED_RECEIPT_SHA256');
  const manifestBytes = snapshot(manifestPath, 16_384, 'Manifest');
  const checklistBytes = snapshot(checklistPath, 16_384, 'Checklist');
  const worklistBytes = snapshot(worklistPath, 65_536, 'Review worklist');
  const receiptBytes = snapshot(receiptPath, 65_536, 'Retained receipt');
  requireThat(digest(receiptBytes) === receiptSha256, 'Retained receipt digest mismatch.');

  const manifest = readRecord(manifestBytes, 'Manifest');
  const checklist = readRecord(checklistBytes, 'Checklist');
  requireThat(manifest?.schemaVersion === 1 && manifest.kind === 'submission-figure-manifest' &&
    Array.isArray(manifest.figures) && manifest.figures.length === 0 && Array.isArray(manifest.files) &&
    manifest.files.length === roles.length, 'Expected a text-only candidate with exactly three manifest file rows.');
  requireThat(checklist?.schemaVersion === 1 && checklist.kind === 'venue-submission-checklist' &&
    checklist.venueId === 'fictional-index-notes' && Array.isArray(checklist.rules) && checklist.rules.length === roles.length,
    'Expected the fictional text venue checklist with three rules.');

  const files = new Map();
  const names = new Set();
  for (const row of manifest.files) {
    requireThat(roles.includes(row?.role) && !files.has(row.role) && isName(row.name) && !names.has(row.name) &&
      isDigest(row.sha256), 'Invalid or duplicate manifest role or filename.');
    files.set(row.role, row);
    names.add(row.name);
  }
  const rules = new Map();
  for (const row of checklist.rules) {
    requireThat(files.has(row?.id) && !rules.has(row.id) && row.name === files.get(row.id).name &&
      typeof row.requiredLine === 'string' && row.requiredLine.length <= 240 && row.requiredLine.trim() &&
      !/[\r\n]/.test(row.requiredLine), 'Invalid, duplicate, or unmatched venue checklist rule.');
    rules.set(row.id, row);
  }

  const run = spawnSync(process.execPath, [reviewChecker], { input: worklistBytes, timeout: 10_000, maxBuffer: 65_536 });
  requireThat(!run.error && run.status === 0, 'Review worklist did not pass the existing receipt checker.');
  requireThat(run.stdout.equals(receiptBytes), 'Replayed output differs from the exact retained receipt.');
  const receipt = readRecord(run.stdout, 'Replayed receipt');
  const candidateSha256 = digest(manifestBytes);
  const checklistSha256 = digest(checklistBytes);
  requireThat(receipt.status === 'required-receipts-current' && receipt.inputSha256 === digest(worklistBytes),
    'Expected current receipts for the exact review worklist.');
  requireThat(receipt.candidateSha256 === candidateSha256, 'Review receipt does not bind the current candidate manifest.');
  requireThat(receipt.checklistSha256 === checklistSha256, 'Review receipt does not bind the current venue checklist.');
  requireThat(sameMembers(receipt.checks.map(row => row.id), roles), 'Review receipt does not cover the exact venue rules.');

  requireThat(lstatSync(stage).isDirectory(), 'Stage must be a dedicated, real directory.');
  const directory = opendirSync(stage);
  try {
    const found = new Set();
    for (let entry = directory.readSync(); entry; entry = directory.readSync()) {
      requireThat(entry.isFile() && names.has(entry.name) && !found.has(entry.name), 'Stage contains an unexpected file or non-file entry.');
      found.add(entry.name);
    }
    requireThat(found.size === names.size, 'Stage is missing a manifest file.');
  } finally {
    directory.closeSync();
  }

  const observations = [];
  for (const role of roles) {
    const { name, sha256 } = files.get(role);
    const bytes = snapshot(join(stage, name), 65_536, role);
    requireThat(digest(bytes) === sha256, `${role}: staged bytes differ from the frozen manifest.`);
    requireThat(utf8.decode(bytes).split(/\r?\n/).includes(rules.get(role).requiredLine),
      `${role}: required venue checklist line is absent.`);
    observations.push({ role, name, sha256 });
  }
  return { candidateSha256, checklistSha256, receiptSha256, files: observations };
}

try {
  const verified = verify(process.argv.slice(2));
  console.log(JSON.stringify({ schemaVersion: 1, status: 'checked-pending-owner-authorization', ...verified, limits }, null, 2));
} catch (error) {
  const reason = error instanceof SyntaxError ? 'Invalid JSON record.' :
    error.code ? 'Could not read or decode the local handoff files.' : error.message;
  console.log(JSON.stringify({ schemaVersion: 1, status: 'blocked', reason, limits }, null, 2));
  process.exitCode = 1;
}
