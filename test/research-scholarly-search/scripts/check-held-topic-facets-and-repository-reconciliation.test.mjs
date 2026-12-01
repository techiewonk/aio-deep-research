import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { reconcileHeldRepository, replayHeldTopicFacets } from '../../../skills/research-scholarly-search/scripts/check-held-topic-facets-and-repository-reconciliation.mjs';

const pack = value => {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const work = {
  id: 'work-01', title: 'Paper kites', doi: '10.0000/fixture-kite', open_access: false,
  authors: [{ id: 'author-01', display_name: 'River Example' }, { id: 'author-02', display_name: 'River Example' }],
  topics: ['Folded paper'],
};
const missing = { id: 'work-02', title: 'Color swatches', doi: null,
  authors: [work.authors[1]], topics: ['Pigments'] };
const page = (number, cursor, nextCursor, rows) => ({ number, cursor, nextCursor, rows });
const facetValue = { branches: [
  { id: 'paper', pages: [page(1, null, 'paper-2', [work]), page(2, 'paper-2', null,
    [{ ...work, topics: ['Folded paper', 'Kites', 'Kites'] }, missing])] },
  { id: 'color', pages: [page(1, null, 'color-2', [{ ...work, topics: ['Pigments'] }])] },
] };

test('original topic criterion: two held pages map native IDs, same-name authors, DOI and missing access; another branch stays partial', () => {
  const [complete, partial] = replayHeldTopicFacets(pack(facetValue)).branches;
  assert.deepEqual([complete.id, complete.state, complete.nextCursor], ['paper', 'complete', null]);
  assert.deepEqual(complete.works, [{ nativeId: 'work-01', title: 'Paper kites', doi: '10.0000/fixture-kite',
    authors: [{ nativeId: 'author-01', displayName: 'River Example' },
      { nativeId: 'author-02', displayName: 'River Example' }], openAccess: false },
    { nativeId: 'work-02', title: 'Color swatches', doi: null,
      authors: [{ nativeId: 'author-02', displayName: 'River Example' }], openAccess: null }]);
  assert.deepEqual([complete.uniqueWorks, complete.topicMemberships], [2, 3]);
  assert.deepEqual(complete.groups.map(({ topic, count }) => [topic, count]),
    [['Folded paper', 1], ['Kites', 1], ['Pigments', 1]]);
  assert.deepEqual([partial.id, partial.state, partial.nextCursor, partial.uniqueWorks, partial.topicMemberships],
    ['color', 'partial', 'color-2', 1, 1]);
  assert.deepEqual(partial.groups, [{ topic: 'Pigments', count: 1, nativeIds: ['work-01'] }]);
});

test('consolidated topic criterion: one work in two buckets remains one work and two memberships', () => {
  const held = { branches: [{ id: 'overlap', pages: [page(1, null, null,
    [{ ...work, topics: ['Folded paper', 'Kites', 'Kites'] }])] }] };
  const { branches: [report] } = replayHeldTopicFacets(pack(held));
  assert.equal(report.uniqueWorks, 1);
  assert.equal(report.topicMemberships, 2);
  assert.deepEqual(report.groups, [
    { topic: 'Folded paper', count: 1, nativeIds: ['work-01'] },
    { topic: 'Kites', count: 1, nativeIds: ['work-01'] },
  ]);
});

test('topic replay rejects wrong pins, broken page chains, and conflicting native work metadata', () => {
  const input = pack(facetValue);
  assert.throws(() => replayHeldTopicFacets({ ...input, sha256: '0'.repeat(64) }), /pin/);
  for (const [cursor, rows, expected] of [
    ['color-2', [work], /cursor chain/], ['paper-2', [{ ...work, title: 'Conflicting title' }], /Conflicting metadata/],
  ]) {
    const branch = facetValue.branches[0];
    assert.throws(() => replayHeldTopicFacets(pack({ branches: [{ ...branch, pages: [branch.pages[0],
      page(2, cursor, null, rows)] }] })), expected);
  }
});

const day1 = '2026-01-01';
const day2 = '2026-01-02';
const metadata = (id, sourceDate) => ({ id, kind: 'metadata', sourceDate, title: `Kite archive: ${id}` });
const first = pack({ source: 'fixture-archive', page: 1, capturedOn: day1,
  parentSha256: null, requestedCursor: null, nextCursor: 'archive-2',
  rows: [metadata('kept', day1), metadata('revoked', day1), metadata('withdrawn', day1)] });
const second = pack({ source: 'fixture-archive', page: 2, capturedOn: day2,
  parentSha256: first.sha256, requestedCursor: 'archive-2', nextCursor: 'archive-3',
  rows: [metadata('kept', day1), metadata('revoked', day2), { id: 'withdrawn', kind: 'deleted', sourceDate: day2 },
    metadata('withdrawn', day1), metadata('denied', day2)] });
const license = (page, id, sourceDate, license = 'CC0-1.0') => ({ page, id, sourceDate, license });
const sidecar = { batchSha256s: [first.sha256, second.sha256], permit: ['CC0-1.0'],
  observations: [license(1, 'kept', day1), license(1, 'revoked', day1), license(1, 'withdrawn', day1),
    license(2, 'kept', day1), license(2, 'revoked', day2, 'NO-GRANT'), license(2, 'withdrawn', day1),
    license(2, 'denied', day2, 'CC-BY-4.0')] };
const licenses = pack(sidecar);
const report = () => reconcileHeldRepository({ first, second, licenses });
const withdrawals = [{ id: 'withdrawn', sourceDate: day2 }];
const licenseChanges = [{ id: 'revoked', from: { sourceDate: day1, license: 'CC0-1.0' },
  to: { sourceDate: day2, license: 'NO-GRANT' } }];
const manifest = [{ id: 'kept', sourceDate: day1, license: 'CC0-1.0', batchSha256: first.sha256 }];

test('original repository export criterion: exact deletions, revisions and retained repeats differ; interruption is nonexhaustive', () => {
  const result = report();
  assert.deepEqual(result.withdrawals, withdrawals);
  assert.deepEqual(result.revisions, [{ id: 'revoked', from: day1, to: day2 }]);
  assert.deepEqual(result.duplicates, [{ id: 'kept', page: 2, sourceDate: day1 }]);
  assert.deepEqual(result.manifest.map(row => row.id), ['kept']);
  assert.equal(result.exhaustive, false);
  assert.equal(result.resume.savedCursor, 'archive-3');
});

test('original license criterion: two held versions emit only permitted metadata; revocation and withdrawal stay distinct', () => {
  const result = report();
  assert.deepEqual(result.licenseChanges, licenseChanges);
  assert.deepEqual(result.withdrawals, withdrawals);
  assert.deepEqual(result.manifest, manifest);
});

test('consolidated repository criterion: the pinned combined replay retains all change types but only one allowlisted manifest row', () => {
  assert.deepEqual(report(), { source: 'fixture-archive', batchSha256s: [first.sha256, second.sha256],
    licenseSha256: licenses.sha256, exhaustive: false, resume: { afterPage: 2, lastBatchSha256: second.sha256,
      savedCursor: 'archive-3', state: 'pending', expiry: null }, withdrawals,
    revisions: [{ id: 'revoked', from: day1, to: day2 }], duplicates: [{ id: 'kept', page: 2, sourceDate: day1 }],
    licenseChanges, manifest });
});

test('repository replay rejects a sidecar for another export, missing observations, and inconsistent duplicate licenses', () => {
  const conflicting = sidecar.observations.map(row => row.id === 'kept' && row.page === 2 ?
    { ...row, license: 'NO-GRANT' } : row);
  for (const [change, expected] of [
    [{ batchSha256s: [second.sha256, first.sha256] }, /batch binding/],
    [{ observations: sidecar.observations.slice(1) }, /Missing license observation/],
    [{ observations: conflicting }, /Conflicting license/],
  ]) {
    assert.throws(() => reconcileHeldRepository({ first, second, licenses: pack({ ...sidecar, ...change }) }), expected);
  }
});
