import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkHeldAccessReview } from '../../../skills/research-ethics-and-data-governance/scripts/check-held-access-review-freshness.mjs';

const asset = readFileSync(new URL('../../../skills/research-ethics-and-data-governance/assets/held-access-review-freshness.md', import.meta.url), 'utf8');
const fixtures = [...asset.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)].map(([, json]) => Buffer.from(`${json}\n`));
const [earlier, later] = fixtures;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const context = Object.freeze({
  authorizedSourceId: 'syn-register', approverId: 'syn-steward', reviewerId: 'syn-auditor',
  currentExportId: 'syn-export-b', currentNotBefore: '2026-05-02T00:00:00Z', checkedAt: '2026-05-03T00:00:00Z',
  earlierSha256: 'ae98710a71fd5342c2ec81b4a520a38f91234c66ece8413e274360b04d6fe271',
  laterSha256: '44dd4d66ed5155b7e3069badab65d694f3c74b5610ef435d24119a44d4f16cca',
});
const bothDefects = [{ grantId: 'syn-g1', reason: 'unapproved-grant' }, { grantId: 'syn-g2', reason: 'self-review' }];

function laterVariant(edit, overrides = {}) {
  const synthetic = JSON.parse(later);
  edit(synthetic);
  const bytes = Buffer.from(`${JSON.stringify(synthetic)}\n`);
  // A newly pinned synthetic scenario isolates the semantic gate from the byte pin gate.
  return checkHeldAccessReview(earlier, bytes, { ...context, ...overrides, laterSha256: sha(bytes) });
}

function assertBlocked(receipt, reason) {
  assert.equal(receipt.status, 'blocked');
  assert.equal(receipt.reason, reason);
  assert.deepEqual(receipt.revocationEvidence, []);
}

const finding = (receipt, grantId, reason) =>
  receipt.exports[1].findings.some(row => row.grantId === grantId && row.reason === reason);

test('pin both bundled synthetic exports by exact bytes and reject changed bytes', () => {
  assert.equal(fixtures.length, 2);
  assert.deepEqual(fixtures.map(sha), [context.earlierSha256, context.laterSha256]);
  assert.ok(asset.includes(context.earlierSha256) && asset.includes(context.laterSha256));
  assertBlocked(checkHeldAccessReview(earlier, Buffer.concat([later, Buffer.from('\n')]), context), 'invalid-or-unpinned-export');
  assertBlocked(checkHeldAccessReview(later, earlier, context), 'invalid-or-unpinned-export');
});

test('flag unapproved grant and self-review in both exports; record only the current independent receipt', () => {
  const receipt = checkHeldAccessReview(earlier, later, context);
  assert.equal(receipt.status, 'synthetic-review');
  assert.deepEqual(receipt.exports.map(({ exportId, freshness, findings }) => ({ exportId, freshness, findings })), [
    { exportId: 'syn-export-a', freshness: 'stale', findings: bothDefects },
    { exportId: 'syn-export-b', freshness: 'current', findings: bothDefects },
  ]);
  assert.deepEqual(receipt.revocationEvidence, [{
    grantId: 'syn-g3', subjectId: 'syn-subject-3', scopeId: 'syn-held',
    exportId: 'syn-export-b', exportSha256: context.laterSha256,
    revokedAt: '2026-04-30T12:00:00Z', reviewerId: 'syn-auditor', reviewedAt: '2026-05-02T13:00:00Z',
  }]);
  assert.match(receipt.limits, /no live access/);
});

test('never fall back when the later export is stale, not later, unauthorized, unexpected or rewrites a grant', () => {
  for (const edit of [
    row => { row.exportedAt = '2026-05-01T23:59:59Z'; },
    row => { row.exportedAt = '2026-05-01T12:00:00Z'; },
    row => { row.sourceId = 'syn-other'; },
    row => { row.exportId = 'syn-export-unknown'; },
    row => { row.grants[2].subjectId = 'syn-other-subject'; },
  ]) assertBlocked(laterVariant(edit), 'no-current-authorized-export');
  assertBlocked(laterVariant(row => { row.exportId = 'syn-export-a'; }, { currentExportId: 'syn-export-a' }),
    'no-current-authorized-export');
  assertBlocked(laterVariant(row => { row.exportedAt = '2026-05-03T00:00:01Z'; }), 'invalid-or-unpinned-export');
});

test('withhold revocation evidence for omission, active status, missing review or a review bound to stale bytes', () => {
  for (const [edit, reason] of [
    [row => { row.grants.pop(); }, null],
    [row => { row.grants[2].revocation = null; }, null],
    [row => { row.grants[2].revocation.review = null; }, 'review-missing'],
    [row => { row.grants[2].revocation.review.exportId = 'syn-export-a'; }, 'review-not-bound-to-export'],
    [row => { row.grants[2].revocation.review.reviewedAt = '2026-05-02T11:59:59Z'; }, 'review-not-bound-to-export'],
  ]) {
    const receipt = laterVariant(edit);
    assert.equal(receipt.status, 'synthetic-review');
    assert.deepEqual(receipt.revocationEvidence, []);
    if (reason) assert.ok(finding(receipt, 'syn-g3', reason));
  }
});

test('a reviewer must be both declared and distinct from subject, grantor and revoker', () => {
  for (const reviewerId of ['syn-subject-3', 'syn-operator', 'syn-revoker', 'syn-other-reviewer']) {
    const receipt = laterVariant(row => {
      row.grants[2].revocation.revokedBy = 'syn-revoker';
      row.grants[2].revocation.review.reviewerId = reviewerId;
    }, reviewerId === 'syn-other-reviewer' ? {} : { reviewerId });
    assert.deepEqual(receipt.revocationEvidence, []);
    assert.ok(finding(receipt, 'syn-g3', reviewerId === 'syn-other-reviewer' ? 'review-not-bound-to-export' : 'self-review'));
  }
});

test('approval must be scoped, timely and by the declared approver; revocation does not approve a grant', () => {
  for (const edit of [
    decision => { decision.scopeId = 'syn-different'; },
    decision => { decision.approvedAt = '2026-04-10T12:00:01Z'; },
    decision => { decision.approverId = 'syn-other-approver'; },
  ]) {
    const receipt = laterVariant(row => edit(row.approvals[1]));
    assert.ok(finding(receipt, 'syn-g3', 'unapproved-grant'));
    assert.deepEqual(receipt.revocationEvidence.map(row => row.grantId), ['syn-g3']);
  }
});

test('reject malformed or out-of-bounds declarations without recording any revocation', () => {
  for (const edit of [
    row => { row.grants.push(row.grants[0]); },
    row => { row.grants = Array.from({ length: 17 }, (_, i) => ({ ...row.grants[0], grantId: `syn-g-${i}` })); },
    row => { row.grants[0].subjectId = 'not-a-synthetic-id'; },
    row => { row.grants[0].subjectId += '\n'; },
    row => { row.grants[2].revocation.review.reviewedAt = '2026-05-03T00:00:01Z'; },
  ]) assertBlocked(laterVariant(edit), 'invalid-or-unpinned-export');
  const duplicateKey = Buffer.from(later.toString().replace('"version":1', '"version":2,"version":1'));
  const tooLarge = Buffer.alloc(16385, 32);
  for (const bytes of [duplicateKey, tooLarge]) {
    assertBlocked(checkHeldAccessReview(earlier, bytes, { ...context, laterSha256: sha(bytes) }), 'invalid-or-unpinned-export');
  }
  assertBlocked(checkHeldAccessReview(earlier, later, { ...context, currentNotBefore: '2026-02-30T00:00:00Z' }), 'invalid-context');
});
