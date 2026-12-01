import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareStudyPortfolios, compareStudyRobustness,
} from '../../../skills/research-topic-feasibility/scripts/check-owner-fit-portfolio-frontier.mjs';

const portfolio = {
  studies: [
    { id: 'd', cost: 5, scores: [10, 7] },
    { id: 'b', cost: 3, scores: [7, 5] },
    { id: 'c', cost: 4, scores: [16, 2] },
    { id: 'a', cost: 2, scores: [4, 4] },
  ],
  budget: 7,
  prerequisite: { study: 'c', requires: 'a' },
  pessimisticMinimum: 6,
};

const robustness = {
  options: [
    { id: 'surge', scores: [15, 15, 1] },
    { id: 'steady', scores: [9, 9, 6] },
    { id: 'reserve', scores: [7, 7, 10] },
  ],
  futures: ['expansion', 'stable', 'contraction'],
  minimum: 6,
};

const names = rows => rows.map(row => row.ids.join(''));

test('study subsets: exhaustive shared-budget and sequence checks precede the scenario recommendation', () => {
  const before = structuredClone(portfolio);
  const receipt = compareStudyPortfolios(portfolio);
  assert.equal(receipt.authority, 'planning-only');
  assert.deepEqual(receipt.futures, ['optimistic', 'pessimistic']);
  assert.deepEqual(receipt.prerequisite, { study: 'c', requires: 'a' });
  assert.deepEqual(receipt.feasible.map(({ ids, cost, scores }) => [ids.join(''), cost, ...scores]), [
    ['', 0, 0, 0], ['a', 2, 4, 4], ['b', 3, 7, 5], ['ab', 5, 11, 9],
    ['ac', 6, 20, 6], ['d', 5, 10, 7], ['ad', 7, 14, 11],
  ]);
  assert.deepEqual(names(receipt.rejected), ['c', 'bc', 'abc', 'bd', 'abd', 'cd', 'acd', 'bcd', 'abcd']);
  assert.deepEqual(receipt.rejected.find(row => row.ids.join('') === 'bc'), {
    ids: ['b', 'c'], cost: 7, scores: [23, 7], blockers: [{ reason: 'prerequisite-missing', study: 'c', requires: 'a' }],
  });
  assert.deepEqual(receipt.rejected.find(row => row.ids.join('') === 'bd').blockers,
    [{ reason: 'over-budget', cost: 8, budget: 7 }]);
  assert.deepEqual(receipt.rejected.find(row => row.ids.join('') === 'cd').blockers.map(b => b.reason),
    ['over-budget', 'prerequisite-missing']);
  assert.deepEqual(names(receipt.frontier), ['a', 'b', 'ab', 'ac', 'ad']);
  assert.deepEqual(receipt.selected, { ids: ['a', 'c'], cost: 6, scores: [20, 6], order: ['a', 'c'] });
  const after = compareStudyPortfolios({ ...portfolio, pessimisticMinimum: 7 });
  assert.deepEqual(after.selected, { ids: ['a', 'd'], cost: 7, scores: [14, 11], order: ['a', 'd'] });
  assert.deepEqual(after.frontier, receipt.frontier);
  assert.deepEqual(receipt.pivot, { highestFloorKeepingSelection: 6, firstChangedFloor: 7, nextSelection: after.selected });
  assert.equal(compareStudyPortfolios({ ...portfolio, pessimisticMinimum: 12 }).selected, null);
  assert.deepEqual(portfolio, before);
});

test('study subsets: implementation puts the prerequisite before its dependent, even against ID order', () => {
  const receipt = compareStudyPortfolios({ ...portfolio, budget: 9, prerequisite: { study: 'c', requires: 'd' } });
  assert.deepEqual(receipt.feasible.find(row => row.ids.join('') === 'cd').order, ['d', 'c']);
  assert.ok(!receipt.feasible.some(row => row.ids.join('') === 'ac'));
  assert.deepEqual(compareStudyPortfolios({ ...portfolio, budget: 0, pessimisticMinimum: 0 }).selected, null);
});

test('study choice: the mean leader fails a hard minimum; exact regrets and the next floor drive selection', () => {
  const receipt = compareStudyRobustness(robustness);
  assert.equal(receipt.authority, 'planning-only');
  assert.deepEqual(receipt.futures, ['expansion', 'stable', 'contraction']);
  assert.deepEqual(receipt.bestByFuture, [15, 15, 10]);
  assert.deepEqual(receipt.rows, [
    { id: 'surge', scores: [15, 15, 1], mean: 31 / 3, worst: 1, regrets: [0, 0, 9], maxRegret: 9, belowMinimumIn: ['contraction'] },
    { id: 'steady', scores: [9, 9, 6], mean: 8, worst: 6, regrets: [6, 6, 4], maxRegret: 6, belowMinimumIn: [] },
    { id: 'reserve', scores: [7, 7, 10], mean: 8, worst: 7, regrets: [8, 8, 0], maxRegret: 8, belowMinimumIn: [] },
  ]);
  assert.ok(receipt.rows.slice(1).every(row => row.mean < receipt.rows[0].mean));
  assert.equal(receipt.highestMeanBelowMinimum, 'surge');
  assert.deepEqual(receipt.acceptable, ['steady', 'reserve']);
  assert.deepEqual(receipt.frontier, ['steady', 'reserve']);
  assert.equal(receipt.selected, 'steady');
  const after = compareStudyRobustness({ ...robustness, minimum: 7 });
  assert.deepEqual(after.acceptable, ['reserve']);
  assert.deepEqual(after.frontier, ['reserve']);
  assert.deepEqual(after.bestByFuture, [15, 15, 10]);
  assert.equal(after.selected, 'reserve');
  assert.deepEqual(receipt.pivot, { highestFloorKeepingSelection: 6, firstChangedFloor: 7, nextSelection: after.selected });
  const hold = compareStudyRobustness({ ...robustness, minimum: 8 });
  assert.deepEqual(hold.acceptable, []);
  assert.deepEqual(hold.frontier, []);
  assert.equal(hold.selected, null);
  assert.equal(hold.pivot, null);
});

test('bounded declarations reject unresolved or malformed IDs, scores, prerequisites and counts', () => {
  assert.throws(() => compareStudyPortfolios({ ...portfolio, budget: 7.5 }), /shared budget/);
  for (const requires of ['unknown', 'c']) {
    assert.throws(() => compareStudyPortfolios({ ...portfolio, prerequisite: { study: 'c', requires } }), /prerequisite endpoints/);
  }
  const [first, ...rest] = portfolio.studies;
  assert.throws(() => compareStudyPortfolios({ ...portfolio, studies: [rest[0], ...rest] }), /unique option IDs/);
  assert.throws(() => compareStudyPortfolios({ ...portfolio, studies: [{ ...first, cost: NaN }, ...rest] }), /study cost/);
  assert.throws(() => compareStudyRobustness({ ...robustness, futures: ['one', 'two', 'two'] }), /unique future IDs/);
  const [option, ...other] = robustness.options;
  for (const scores of [[1, 2], Array(3), [1, null, 3], [1, 2, Infinity], [1, 2, 1_000_001]]) {
    assert.throws(() => compareStudyRobustness({ ...robustness, options: [{ ...option, scores }, ...other] }), /score/);
  }
});
