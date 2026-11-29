import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const id = value => typeof value === 'string' && /^syn-[a-z0-9-]{1,48}(?![\s\S])/.test(value);
const time = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/Z$/, '.000Z');
const digest = value => typeof value === 'string' && value.length === 64 && !/[^a-f0-9]/.test(value);
const fields = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const bounded = (items, key) => Array.isArray(items) && items.length <= 16 &&
  new Set(items.map(item => item?.[key])).size === items.length;
const grantFields = ['grantId', 'subjectId', 'scopeId', 'grantedBy', 'grantedAt'];
const sameGrant = (a, b) => grantFields.every(key => a[key] === b[key]);
const grant = row => grantFields.slice(0, -1).every(key => id(row[key])) && time(row.grantedAt);
const limits = 'Synthetic declarations only; no live access, identity or authority verification, permission grant, or revocation action.';

function parseExport(bytes, expectedSha, checkedAt) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > 16384 || sha256(bytes) !== expectedSha) return null;
  const text = bytes.toString('utf8');
  let value;
  try {
    value = JSON.parse(text);
    // Compact JSON + LF; reject duplicates, BOM and invalid UTF-8 against the raw bytes.
    if (!Buffer.from(`${JSON.stringify(value)}\n`).equals(bytes)) return null;
  } catch { return null; }
  if (!fields(value, 'version', 'exportId', 'sourceId', 'exportedAt', 'approvals', 'grants') ||
      value.version !== 1 || !id(value.exportId) || !id(value.sourceId) ||
      !time(value.exportedAt) || value.exportedAt > checkedAt ||
      !bounded(value.approvals, 'grantId') || !bounded(value.grants, 'grantId')) return null;

  for (const row of value.approvals) {
    if (!fields(row, ...grantFields, 'approverId', 'approvedAt') || !grant(row) ||
        !id(row.approverId) || !time(row.approvedAt) || row.approvedAt > value.exportedAt) return null;
  }
  for (const row of value.grants) {
    if (!fields(row, ...grantFields, 'revocation') || !grant(row) || row.grantedAt > value.exportedAt) return null;
    if (row.revocation === null) continue;
    const rev = row.revocation;
    if (!fields(rev, 'revokedBy', 'revokedAt', 'review') || !id(rev.revokedBy) ||
        !time(rev.revokedAt) || rev.revokedAt < row.grantedAt || rev.revokedAt > value.exportedAt) return null;
    if (rev.review === null) continue;
    const review = rev.review;
    if (!fields(review, 'reviewerId', 'exportId', 'reviewedAt') || !id(review.reviewerId) || !id(review.exportId) ||
        !time(review.reviewedAt) || review.reviewedAt > checkedAt) return null;
  }
  return value;
}

export function checkHeldAccessReview(earlierBytes, laterBytes, context) {
  const blocked = reason => ({ status: 'blocked', reason, exports: [], revocationEvidence: [], limits });
  if (!fields(context, 'authorizedSourceId', 'approverId', 'reviewerId', 'currentExportId', 'currentNotBefore',
    'checkedAt', 'earlierSha256', 'laterSha256') ||
    ![context.authorizedSourceId, context.approverId, context.reviewerId, context.currentExportId].every(id) ||
    !time(context.currentNotBefore) || !time(context.checkedAt) || context.currentNotBefore > context.checkedAt ||
    !digest(context.earlierSha256) || !digest(context.laterSha256)) return blocked('invalid-context');

  const earlier = parseExport(earlierBytes, context.earlierSha256, context.checkedAt);
  const later = parseExport(laterBytes, context.laterSha256, context.checkedAt);
  if (!earlier || !later) return blocked('invalid-or-unpinned-export');
  const distinctRevisions = earlier.exportId !== later.exportId;
  const earlierRows = new Map(earlier.grants.map(row => [row.grantId, row]));
  const grantsConsistent = later.grants.every(row => !earlierRows.has(row.grantId) || sameGrant(row, earlierRows.get(row.grantId)));
  const fresh = distinctRevisions && grantsConsistent && earlier.exportedAt < context.currentNotBefore &&
    later.exportedAt >= context.currentNotBefore && later.exportId === context.currentExportId &&
    earlier.sourceId === context.authorizedSourceId && later.sourceId === context.authorizedSourceId;

  const revocationEvidence = [];
  function audit(snapshot, freshness, exportSha256) {
    const findings = [];
    for (const row of snapshot.grants) {
      const flag = reason => findings.push({ grantId: row.grantId, reason });
      const approved = snapshot.approvals.some(decision => sameGrant(row, decision) &&
        decision.approverId === context.approverId && decision.approvedAt <= row.grantedAt);
      if (!approved) flag('unapproved-grant');
      if (!row.revocation) continue;
      const { revokedBy, revokedAt, review } = row.revocation;
      if (!review) flag('review-missing');
      else if ([row.subjectId, row.grantedBy, revokedBy].includes(review.reviewerId)) flag('self-review');
      else if (review.reviewerId !== context.reviewerId || review.exportId !== snapshot.exportId ||
          review.reviewedAt < snapshot.exportedAt) flag('review-not-bound-to-export');
      else if (freshness === 'current') {
        // Revocation evidence does not retroactively approve the original grant.
        revocationEvidence.push({ grantId: row.grantId, subjectId: row.subjectId, scopeId: row.scopeId,
          exportId: snapshot.exportId, exportSha256, revokedAt, reviewerId: review.reviewerId, reviewedAt: review.reviewedAt });
      }
    }
    return { exportId: snapshot.exportId, exportedAt: snapshot.exportedAt, exportSha256, freshness, findings };
  }
  return {
    status: fresh ? 'synthetic-review' : 'blocked',
    ...(fresh ? {} : { reason: 'no-current-authorized-export' }),
    exports: [audit(earlier, earlier.exportedAt < context.currentNotBefore ? 'stale' : 'ineligible', context.earlierSha256),
      audit(later, fresh ? 'current' : later.exportedAt < context.currentNotBefore ? 'stale' : 'ineligible', context.laterSha256)],
    revocationEvidence,
    limits,
  };
}
