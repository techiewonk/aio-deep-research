import { createHash } from 'node:crypto';

const idPattern = /^[a-z][a-z0-9-]{0,63}$/u;
const pinPattern = /^[a-f0-9]{64}$/u;
const isId = value => typeof value === 'string' && idPattern.test(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const keysAre = (row, keys) => row && typeof row === 'object' &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));

function pinBytes(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > 1024 * 1024) {
    throw new TypeError('expected nonempty local bytes (at most 1 MiB per object)');
  }
  return sha(bytes);
}

// This snapshots only editable slide bytes and the optional figure bytes, never render quality.
export function snapshotSlides(slides) {
  if (!Array.isArray(slides) || slides.length < 2 || slides.length > 24) {
    throw new TypeError('expected 2–24 ordered slides');
  }
  const ids = new Set();
  return Array.from(slides, row => {
    if (!keysAre(row, ['id', 'source', 'figure']) || typeof row.id !== 'string' ||
        !idPattern.test(row.id) || ids.has(row.id)) throw new TypeError('invalid or duplicate slide ID');
    ids.add(row.id);
    return { id: row.id, sourceSha256: pinBytes(row.source),
      figureSha256: row.figure === null ? null : pinBytes(row.figure) };
  });
}

function recordedHolds(slides, useRevision, records) {
  if (!Array.isArray(records) || records.length > slides.length) throw new TypeError('invalid figure records');
  const claimed = new Map();
  const byId = new Map(slides.map(row => [row.id, row]));
  for (const row of records) {
    if (!keysAre(row, ['slideId', 'figureSha256', 'useRevision', 'decision']) ||
        !byId.has(row.slideId) || claimed.has(row.slideId) ||
        typeof row.figureSha256 !== 'string' || !pinPattern.test(row.figureSha256) ||
        !['cleared', 'unresolved'].includes(row.decision)) throw new TypeError('invalid or duplicate figure record');
    claimed.set(row.slideId, row);
  }
  return slides.flatMap(({ id, figureSha256 }) => {
    const record = claimed.get(id);
    if (figureSha256 === null) return record ? [{ id, reason: 'unexpected-figure-record' }] : [];
    if (!record) return [{ id, reason: 'figure-record-missing' }];
    if (record.figureSha256 !== figureSha256 || record.useRevision !== useRevision) {
      return [{ id, reason: 'figure-record-stale' }];
    }
    return record.decision === 'unresolved' ? [{ id, reason: 'figure-reuse-unresolved' }] : [];
  });
}

// The caller obtains the expected base from the frozen deck independently of both revisions here.
// Rights decisions are held inputs from a separate review, not conclusions drawn by this function.
export function checkSlideReplacement({ expectedBase, before, after, slideId, useRevision, beforeRecords, afterRecords }) {
  if (typeof useRevision !== 'string' || !idPattern.test(useRevision)) throw new TypeError('invalid use revision');
  const base = snapshotSlides(before);
  const candidate = snapshotSlides(after);
  const samePins = (a, b) => a.id === b.id && a.sourceSha256 === b.sourceSha256 && a.figureSha256 === b.figureSha256;
  if (!Array.isArray(expectedBase) || expectedBase.length !== base.length || base.some((row, i) => {
    const pin = expectedBase[i];
    return !keysAre(pin, ['id', 'sourceSha256', 'figureSha256']) || !samePins(row, pin);
  })) throw new Error('stale base');
  if (candidate.length !== base.length || base.some((row, i) => row.id !== candidate[i].id)) {
    throw new Error('slide order or identity changed');
  }
  const index = base.findIndex(row => row.id === slideId);
  if (index < 0) throw new Error('unknown repair target');
  const beforeHolds = recordedHolds(base, useRevision, beforeRecords);
  if (beforeHolds.length !== 1 || beforeHolds[0].id !== slideId || beforeHolds[0].reason !== 'figure-reuse-unresolved') {
    throw new Error('expected exactly one unresolved reuse request on the repair target');
  }
  const afterHolds = recordedHolds(candidate, useRevision, afterRecords);
  const issues = [];
  const unaffected = [];
  for (const [i, row] of base.entries()) {
    if (i === index) continue;
    if (!samePins(row, candidate[i])) issues.push({ id: row.id, reason: 'unaffected-slide-changed' });
    else unaffected.push(row);
  }
  if (base[index].sourceSha256 === candidate[index].sourceSha256 ||
      base[index].figureSha256 === candidate[index].figureSha256) {
    issues.push({ id: slideId, reason: 'target-not-replaced' });
  }
  issues.push(...afterHolds);
  return { status: issues.length ? 'held' : 'replacement-checks-clear', beforeHolds, issues, unaffected,
    replaced: { before: base[index], after: candidate[index] } };
}

// The proposed order is editorial. An exact text anchor is not a scientific support decision.
export function planCommitteeBrief({ sourceId, sourceBytes, expectedSourceSha256, proposedOrder }) {
  if (!isId(sourceId) || pinBytes(sourceBytes) !== expectedSourceSha256) throw new Error('stale or invalid source');
  if (!Array.isArray(proposedOrder) || proposedOrder.length === 0 || proposedOrder.length > 24) {
    throw new TypeError('expected 1–24 ordered proposals');
  }
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(sourceBytes).split(/\r?\n/u);
  const slides = [], held = [];
  const ids = new Set();
  for (const row of proposedOrder) {
    if (!keysAre(row, ['id', 'statement', 'line']) || !isId(row.id) || ids.has(row.id) ||
        typeof row.statement !== 'string' || !row.statement.trim() || row.statement.length > 500 ||
        /[\x00-\x1f\x7f]/u.test(row.statement)) throw new TypeError('invalid or duplicate proposal');
    ids.add(row.id);
    if (row.line === null) held.push({ id: row.id, reason: 'unresolved-result' });
    else if (!Number.isSafeInteger(row.line) || row.line < 1 || lines[row.line - 1] !== row.statement) {
      held.push({ id: row.id, reason: 'unmatched-source-line' });
    } else {
      slides.push({ id: row.id, statement: row.statement, locator: { sourceId, sha256: expectedSourceSha256, line: row.line } });
    }
  }
  return { kind: 'draft-committee-brief', slides, held };
}
