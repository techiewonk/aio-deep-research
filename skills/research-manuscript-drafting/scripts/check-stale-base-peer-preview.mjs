import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 65_536;
const maxSections = 32;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const hasFields = (row, fields) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === fields.length && fields.every(field => Object.hasOwn(row, field));
const contentFields = ['prose', 'formula'];
const fields = [...contentFields, 'comment'];
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function snapshot(path, pin, label) {
  if (/^[\\/]{2}|^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(path)) throw new Error(`${label}: expected a local path.`);
  if (!lstatSync(path).isFile()) throw new Error(`${label}: expected a regular file, not a link.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size < 1 || stat.size > maxBytes) throw new Error(`${label}: expected a regular file of 1–65536 bytes.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const read = readSync(fd, buffer, size, buffer.length - size, null);
      if (!read) break;
      size += read;
    }
    if (size !== stat.size) throw new Error(`${label}: file changed size during read.`);
    bytes = buffer.subarray(0, size);
    if (sha256(bytes) !== pin) throw new Error(`${label}: SHA-256 pin mismatch.`);
  } finally { closeSync(fd); }

  const text = utf8.decode(bytes);
  const record = JSON.parse(text);
  // Enforce generated JSON, including rejection of duplicate/escaped keys.
  if (text !== `${JSON.stringify(record, null, 2)}\n` || !hasFields(record, ['schemaVersion', 'sections']) ||
      record.schemaVersion !== 1 || !Array.isArray(record.sections) || !record.sections.length ||
      record.sections.length > maxSections) throw new Error(`${label}: invalid generated snapshot.`);
  const ids = new Set();
  for (const row of record.sections) {
    if (!hasFields(row, ['id', ...fields]) || !token(row.id) || ids.has(row.id) ||
        !fields.every(field => typeof row[field] === 'string' && row[field].isWellFormed())) {
      throw new Error(`${label}: invalid section or duplicate section ID.`);
    }
    ids.add(row.id);
  }
  return record.sections;
}

function inspect(args) {
  const [basePath, base, localPath, local, peerPath, peer, formulaOwner] = args;
  const pins = { base, local, peer };
  if (args.length !== 7 || ![basePath, localPath, peerPath].every(Boolean) ||
      !Object.values(pins).every(digest) || !token(formulaOwner)) {
    throw new Error('Usage: check-stale-base-peer-preview.mjs BASE BASE_SHA LOCAL LOCAL_SHA PEER PEER_SHA FORMULA_OWNER');
  }
  const sections = snapshot(basePath, base, 'base');
  const localSections = snapshot(localPath, local, 'local');
  const peerSections = snapshot(peerPath, peer, 'peer');
  if ([localSections, peerSections].some(rows => rows.length !== sections.length ||
      sections.some(({ id }, i) => rows[i].id !== id))) throw new Error('Section IDs and order must match the frozen base.');

  const commentOnly = [];
  const sectionConflicts = [];
  const formulaConflicts = [];
  for (const [i, baseline] of sections.entries()) {
    const localRow = localSections[i];
    const peerRow = peerSections[i];
    const section = baseline.id;
    const localChanges = contentFields.filter(field => localRow[field] !== baseline[field]);
    const peerChanges = contentFields.filter(field => peerRow[field] !== baseline[field]);
    if (!localChanges.length && localRow.comment !== baseline.comment) commentOnly.push({ section, side: 'local' });
    if (!peerChanges.length && peerRow.comment !== baseline.comment) commentOnly.push({ section, side: 'peer' });
    if (localChanges.length && peerChanges.length && contentFields.some(field => localRow[field] !== peerRow[field])) {
      sectionConflicts.push({ section, localChanges, peerChanges, status: 'open' });
    }
    if (localChanges.includes('formula') && peerChanges.includes('formula') && localRow.formula !== peerRow.formula) {
      formulaConflicts.push({ section, owner: formulaOwner, status: 'open' });
    }
  }
  const stale = base !== peer;
  return { schemaVersion: 1, pins, status: sectionConflicts.length ? 'blocked' : 'inspected',
    baseStatus: stale ? 'stale-relative-to-peer' : 'same-bytes-as-peer', commentOnly, sectionConflicts, formulaConflicts,
    buildReceipt: { status: 'withheld', reason: stale ? 'stale-local-base' : 'inspection-is-not-a-build' } };
}

try {
  const report = inspect(process.argv.slice(2));
  process.stdout.write(`${JSON.stringify(report)}\n`);
  if (report.status === 'blocked') process.exitCode = 1;
} catch (error) {
  const message = error.code || error instanceof SyntaxError ? 'Could not read a valid local UTF-8 snapshot.' : error.message;
  process.stdout.write(`${JSON.stringify({ schemaVersion: 1, status: 'blocked', error: message })}\n`);
  process.exitCode = 2;
}
