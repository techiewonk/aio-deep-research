import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditDendrogram, describeTwoGroups, reviewMapJoin,
} from '../../../skills/research-statistical-plots/scripts/check-group-captions-dendrogram-and-map-joins.mjs';

test('two-group caption describes the comparison without a causal or significance inference', () => {
  const record = {
    unit: 'minutes', statistic: 'mean', intervalLabel: '95% confidence interval',
    groups: [
      { id: 'Morning', label: 'Morning group', estimate: 12, low: 9, high: 15 },
      { id: 'Evening', label: 'Evening group', estimate: 14, low: 11, high: 17 },
    ],
  };
  assert.equal(describeTwoGroups(record), [
    'Morning group: 12 minutes (95% confidence interval: 9 to 15 minutes).',
    'Evening group: 14 minutes (95% confidence interval: 11 to 17 minutes).',
    'The plotted mean for Morning group is lower than that for Evening group.',
    'The intervals overlap.',
    'This comparison is descriptive; the figure alone does not establish a causal effect or determine statistical significance.',
  ].join(' '));
  const separated = [record.groups[0], { ...record.groups[1], estimate: 18, low: 16, high: 20 }];
  assert.match(describeTwoGroups({ ...record, groups: separated }), /The intervals do not overlap\. This comparison is descriptive/);
  assert.throws(() => describeTwoGroups({ ...record, unit: '' }), /units/);
});

test('known distances, deterministic dendrogram topology, and labels joined by sample ID', () => {
  const samples = [{ id: 'D', position: 11 }, { id: 'A', position: 0 }, { id: 'C', position: 2 }, { id: 'B', position: 9 }];
  const metadata = [{ id: 'B', label: 'Bay' }, { id: 'D', label: 'Dune' }, { id: 'A', label: 'Arc' }, { id: 'C', label: 'Cove' }];
  const displayed = [metadata[2], metadata[3], metadata[0], metadata[1]];
  const result = auditDendrogram(samples, metadata, displayed);
  assert.equal(result.ok, true);
  assert.deepEqual(result.matrixIds, ['A', 'B', 'C', 'D']);
  assert.deepEqual(result.matrix, [[0, 9, 2, 11], [9, 0, 7, 2], [2, 7, 0, 9], [11, 2, 9, 0]]);
  assert.deepEqual(result.merges, [
    { merge: 0, left: { sample: 'A' }, right: { sample: 'C' }, height: 2 },
    { merge: 1, left: { sample: 'B' }, right: { sample: 'D' }, height: 2 },
    { merge: 2, left: { merge: 0 }, right: { merge: 1 }, height: 7 },
  ]);
  assert.deepEqual(result.leafIds, ['A', 'C', 'B', 'D']);
  assert.deepEqual(result.leaves, displayed);
  assert.deepEqual(auditDendrogram([...samples].reverse(), [...metadata].reverse(), displayed), result);
  const mislabeled = displayed.map(row => row.id === 'C' ? { ...row, label: 'Bay' } : row);
  const failed = auditDendrogram(samples, metadata, mislabeled);
  assert.equal(failed.ok, false);
  assert.equal(failed.orderMatches, true);
  assert.deepEqual(failed.labelMismatches, [{ id: 'C', expected: 'Cove', displayed: 'Bay' }]);
  const reordered = auditDendrogram(samples, metadata, [...displayed].reverse());
  assert.equal(reordered.ok, false);
  assert.equal(reordered.orderMatches, false);
  assert.deepEqual(reordered.labelMismatches, []);
});

const region = (id, x) => ({ id, ring: [[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]] });
const grid = { featureCrs: 'LocalGridA', observationCrs: 'LocalGridA' };

test('two shapes and three observations: preserve unmatched records and reject a matched rate without a denominator', () => {
  const result = reviewMapJoin({
    ...grid, features: [region('North', 0), region('West', 4)],
    observations: [{ id: 'Spare', count: 2, denominator: 10 }, { id: 'North', count: 4 }, { id: 'Extra', count: 1, denominator: 5 }],
  });
  assert.deepEqual(result, {
    compatibleCrs: true, unmatchedFeatures: ['West'], unmatchedObservations: ['Extra', 'Spare'],
    rateIssues: [{ id: 'North', reason: 'missing-denominator' }], normalized: [], ok: false,
  });
});

test('three regions: join normalized rates by ID, retain gaps, and withhold map rows on incompatible CRS', () => {
  const request = {
    ...grid, features: [region('West', 4), region('South', 2), region('North', 0)],
    observations: [{ id: 'South', count: 4, denominator: 8 }, { id: 'Spare', count: 1, denominator: null }, { id: 'North', count: 3, denominator: 12 }],
  };
  const result = reviewMapJoin(request);
  assert.deepEqual(result, {
    compatibleCrs: true, unmatchedFeatures: ['West'], unmatchedObservations: ['Spare'],
    rateIssues: [{ id: 'Spare', reason: 'missing-denominator' }],
    normalized: [{ id: 'North', count: 3, denominator: 12, rate: 0.25 }, { id: 'South', count: 4, denominator: 8, rate: 0.5 }],
    ok: false,
  });
  const repaired = { ...request, observations: request.observations.map(row => row.id === 'Spare' ? { id: 'West', count: 0, denominator: 4 } : row) };
  assert.equal(reviewMapJoin(repaired).ok, true);
  assert.deepEqual(reviewMapJoin({ ...repaired, observationCrs: 'LocalGridB' }), {
    compatibleCrs: false, unmatchedFeatures: [], unmatchedObservations: [], rateIssues: [], normalized: [], ok: false,
  });
  const zero = reviewMapJoin({ ...repaired, observations: repaired.observations.map(row => ({ ...row, denominator: 0 })) });
  assert.equal(zero.ok, false);
  assert.deepEqual(zero.normalized, []);
  assert.deepEqual(zero.rateIssues.map(issue => issue.reason), Array(3).fill('invalid-denominator'));
  assert.throws(() => reviewMapJoin({ ...repaired, features: [region('North', 0), region('North', 2)] }), /duplicate ID/);
});
