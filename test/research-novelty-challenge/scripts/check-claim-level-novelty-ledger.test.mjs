import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as legacy from '../../../skills/research-novelty-challenge/scripts/check-claim-level-novelty-ledger.mjs';
import * as canonical from '../../../skills/research-novelty-challenge/scripts/check-claim-level-novelty-ledger.mjs';

const { buildNoveltyLedger } = canonical;

const pin = text => createHash('sha256').update(text).digest('hex');
const asOf = '2025-06-09';

function source(id, publishedOn, passage) {
  return { id, publishedOn, passage, revisionSha256: pin(passage), locator: 'Results, paragraph 2' };
}

const direct = source('queue-study', '2024-04-08',
  'We ordered toy parcels by insertion time, then compared median wait in a deterministic queue simulation.');
const taskOnly = source('adjacent-report', '2024-03-13',
  'We ordered toy parcels by color and evaluated the proportion of identical colors kept together.');
const duplicate = (work, datasetIds, corroborates = null) => ({
  source: work, axes: { task: 'match', mechanism: 'match', evaluation: 'match' },
  basis: 'The passage describes the same ordering task, insertion-order mechanism, and median-wait evaluation.',
  datasetIds, meetsGapCriterion: true, corroborates,
});
const taskMatch = {
  source: taskOnly, axes: { task: 'match', mechanism: 'different', evaluation: 'different' },
  basis: 'The ordering task matches. Color grouping and the adjacency metric do not.',
  datasetIds: ['toy-colors'], meetsGapCriterion: false, corroborates: null,
};

function search(id, from, through, completedOn, exceptions = [], queries = [{ query: 'toy parcel ordering', status: 'completed' }]) {
  return { id, from, through, completedOn, exceptions, queries };
}

function claim(id, text, snapshots) {
  return { id, text, revisionSha256: pin(text), primaryReviewer: 'reviewer-one',
    gapCriterion: 'A study must address the exact task and report the claimed mechanism and evaluation.', snapshots };
}

function review(claim, searchId, reviewedOn) {
  return { claimId: claim.id, claimRevisionSha256: claim.revisionSha256, searchId, reviewedOn, reviewer: 'reviewer-two' };
}

function queueAndShelf() {
  const queue = claim('parcel-queue', 'No study compares median wait under insertion-time ordering of toy parcels.', [{
    search: search('queue-spring', '2024-01-01', '2024-06-30', '2024-07-02', ['Toy Workshop abstracts only.'], [
      { query: 'toy parcel insertion time', status: 'completed' },
      { query: 'toy parcel queue proceedings', status: 'failed', reason: 'Synthetic index unavailable.' },
    ]),
    comparisons: [duplicate(direct, ['queue-v1']), taskMatch], secondReview: null,
  }]);
  queue.snapshots[0].secondReview = review(queue, 'queue-spring', '2024-07-04');
  const shelf = claim('shelf-layout', 'No study measures shelf space under width sorting of toy blocks.', [{
    search: search('shelf-review', '2024-10-01', '2025-05-31', '2025-06-02', ['Toy Shelf Bulletin not indexed before 2025.']),
    comparisons: [], secondReview: null,
  }]);
  return { queue, shelf };
}

test('release and canonical imports expose only the same ledger builder', () => {
  assert.deepEqual(Object.keys(legacy), ['buildNoveltyLedger']);
  assert.deepEqual(Object.keys(canonical), ['buildNoveltyLedger']);
  assert.equal(legacy.buildNoveltyLedger, buildNoveltyLedger);
  const { queue, shelf } = queueAndShelf();
  const input = { asOf, claims: [queue, shelf] };
  assert.deepEqual(legacy.buildNoveltyLedger(input), buildNoveltyLedger(input));
});

test('original: task-only proximity differs from direct duplication and preserves the exact matching passage', () => {
  const { queue } = queueAndShelf();
  const [result] = buildNoveltyLedger({ asOf, claims: [queue] }).claims[0].snapshots;
  assert.deepEqual(result.findings.map(row => [row.source.id, row.proximity]), [
    ['adjacent-report', 'task-only'], ['queue-study', 'direct-duplication'],
  ]);
  assert.deepEqual(result.noveltyVerdict, { status: 'direct-duplication-located', sources: [direct] });
  assert.equal(result.findings[1].source.passage,
    'We ordered toy parcels by insertion time, then compared median wait in a deterministic queue simulation.');
  assert.equal(result.findings[1].source.revisionSha256, pin(result.findings[1].source.passage));
});

test('consolidated: distinguish task-only similarity and direct duplication without judging an unreviewed claim', () => {
  const { queue, shelf } = queueAndShelf();
  shelf.snapshots[0].comparisons.push(duplicate(source('shelf-study', '2025-05-01',
    'We sorted toy blocks by width and measured how much shelf space the sorted blocks occupied.'), ['shelf-v1']));
  shelf.snapshots[0].comparisons[0].basis = 'The report describes the same width sort and shelf space measurement.';
  const [first, second] = buildNoveltyLedger({ asOf, claims: [queue, shelf] }).claims.map(row => row.snapshots[0]);
  assert.deepEqual(first.findings.map(row => row.proximity), ['task-only', 'direct-duplication']);
  assert.equal(first.noveltyVerdict.status, 'direct-duplication-located');
  assert.equal(second.findings[0].proximity, 'direct-duplication');
  assert.deepEqual(second.review, { status: 'unreviewed', record: null });
  assert.equal(second.noveltyVerdict, null);
});

test('original: an adjacent report and one unreplicated direct result do not close a gap; failed search remains separate', () => {
  const { queue } = queueAndShelf();
  const result = buildNoveltyLedger({ asOf, claims: [queue] });
  const [snapshot] = result.claims[0].snapshots;
  assert.deepEqual(snapshot.findings.map(row => [row.proximity, row.meetsGapCriterion, row.corroborates]), [
    ['task-only', false, null], ['direct-duplication', true, null],
  ]);
  assert.deepEqual(snapshot.gap, { status: 'not-closed' });
  assert.deepEqual(result.rejectionRegister, []);
  assert.equal(snapshot.coverage.status, 'limited');
  assert.deepEqual(snapshot.coverage.queries[1], {
    query: 'toy parcel queue proceedings', status: 'failed', reason: 'Synthetic index unavailable.',
  });
});

test('original: shared datasets do not replicate; a dated independent update rejects only the other gap', () => {
  const { queue, shelf } = queueAndShelf();
  const reused = source('queue-reanalysis', '2024-05-05', 'We reran the insertion-time analysis on the original toy parcel dataset.');
  queue.snapshots[0].comparisons.push(duplicate(reused, ['queue-v1'], direct.id));
  const firstShelf = source('shelf-first', '2024-11-01', 'We sorted toy blocks by width and measured shelf space for block set A.');
  const replication = source('shelf-update', '2025-05-21', 'We repeated the width sort and shelf-space measurement on newly sampled block set B.');
  const shelfCheck = work => ({ ...duplicate(work, [work.id]), basis: 'Width sorting and shelf space match.' });
  shelf.snapshots.unshift({
    search: search('shelf-initial', '2024-10-01', '2024-12-31', '2025-01-04'), comparisons: [shelfCheck(firstShelf)], secondReview: null,
  });
  shelf.snapshots[1].comparisons = [{ ...shelfCheck(replication), corroborates: firstShelf.id }, shelfCheck(firstShelf)];

  const result = buildNoveltyLedger({ asOf, claims: [queue, shelf] });
  const [queueResult, shelfResult] = result.claims;
  assert.deepEqual(queueResult.snapshots[0].dependencies, [{ sourceIds: [direct.id, reused.id], sharedDatasetIds: ['queue-v1'] }]);
  assert.equal(queueResult.snapshots[0].gap.status, 'not-closed');
  assert.deepEqual(shelfResult.snapshots.map(snapshot => [snapshot.coverage.completedOn, snapshot.gap.status]), [
    ['2025-01-04', 'not-closed'], ['2025-06-02', 'rejected'],
  ]);
  assert.deepEqual(result.rejectionRegister, [{
    claimId: 'shelf-layout', claimRevisionSha256: shelf.revisionSha256, searchId: 'shelf-review',
    status: 'rejected', closingSource: replication, corroboratedSource: firstShelf, recordedOn: '2025-06-02',
  }]);

  shelf.snapshots[1].comparisons[0].datasetIds = [];
  assert.deepEqual(buildNoveltyLedger({ asOf, claims: [queue, shelf] }).rejectionRegister, []);
});

test('original: preserve claim-specific dated coverage and mark an outdated second review stale', () => {
  const { queue, shelf } = queueAndShelf();
  shelf.snapshots[0].secondReview = review(shelf, 'shelf-previous', '2025-01-18');
  const [first, second] = buildNoveltyLedger({ asOf, claims: [queue, shelf] }).claims.map(row => row.snapshots[0]);
  assert.deepEqual([first, second].map(({ coverage: { from, through, completedOn, exceptions } }) =>
    [from, through, completedOn, exceptions]), [
    ['2024-01-01', '2024-06-30', '2024-07-02', ['Toy Workshop abstracts only.']],
    ['2024-10-01', '2025-05-31', '2025-06-02', ['Toy Shelf Bulletin not indexed before 2025.']],
  ]);
  assert.equal(first.review.status, 'current');
  assert.deepEqual(second.review, { status: 'stale', record: shelf.snapshots[0].secondReview });
  assert.equal(second.noveltyVerdict, null);

  for (const patch of [{ searchId: 'shelf-review' }, { reviewedOn: '2025-06-04' },
    { searchId: 'shelf-review', reviewedOn: '2025-06-04', claimRevisionSha256: pin('superseded scope') }]) {
    const input = structuredClone(shelf);
    Object.assign(input.snapshots[0].secondReview, patch);
    assert.equal(buildNoveltyLedger({ asOf, claims: [input] }).claims[0].snapshots[0].review.status, 'stale');
  }
});

test('guards against amended passages, cross-claim reviews and corroboration without the named source', () => {
  const { queue, shelf } = queueAndShelf();
  const changedPassage = structuredClone(queue);
  changedPassage.snapshots[0].comparisons[0].source.passage += ' Amended.';
  assert.throws(() => buildNoveltyLedger({ asOf, claims: [changedPassage] }), /passage pin/u);
  shelf.snapshots[0].secondReview = queue.snapshots[0].secondReview;
  assert.throws(() => buildNoveltyLedger({ asOf, claims: [shelf] }), /independent review/u);
  queue.snapshots[0].comparisons[0].corroborates = 'unlocated-study';
  assert.throws(() => buildNoveltyLedger({ asOf, claims: [queue] }), /earlier source/u);
});
