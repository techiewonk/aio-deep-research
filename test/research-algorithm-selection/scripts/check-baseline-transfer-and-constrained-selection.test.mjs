import assert from 'node:assert/strict';
import test from 'node:test';
import {
  claimBaselines, constrainedComparison, rankExpressions, recommendationChain, scoreTransfer, transferLedger,
} from '../../../skills/research-algorithm-selection/scripts/check-baseline-transfer-and-constrained-selection.mjs';

const protocol = Object.freeze({ split: 'tiles-held-v1', evaluator: 'exact-match-v1', budget: 'toy-cap-v1' });

test('claim-specific baseline screening records incompatible arms and missing required roles', () => {
  const claims = [
    { id: 'quality', kind: 'effectiveness', oracleRelevant: true, protocol },
    { id: 'within-cap', kind: 'feasibility', oracleRelevant: false, protocol },
  ];
  const arms = [
    { id: 'most-common', roles: ['simple'], protocol },
    { id: 'lookup-table', roles: ['strong'], protocol },
    { id: 'no-features', roles: ['control'], protocol },
    { id: 'answer-key-bound', roles: ['oracle'], protocol },
    { id: 'larger-lookup-table', roles: ['strong'], protocol: { ...protocol, budget: 'toy-cap-v2' } },
  ];
  const [quality, feasible] = claimBaselines(claims, arms);
  assert.deepEqual(quality, {
    claimId: 'quality', missing: [], decisions: [
      { id: 'most-common', roles: ['simple'], reason: null },
      { id: 'lookup-table', roles: ['strong'], reason: null },
      { id: 'no-features', roles: ['control'], reason: null },
      { id: 'answer-key-bound', roles: ['oracle'], reason: null },
      { id: 'larger-lookup-table', roles: [], reason: 'incompatible protocol: budget' },
    ],
  });
  assert.equal(feasible.claimId, 'within-cap');
  assert.deepEqual(feasible.decisions.flatMap(row => row.roles), ['simple', 'control']);
  assert.deepEqual(feasible.missing, []);
  assert.deepEqual(claimBaselines([claims[0]], arms.filter(a => a.id !== 'lookup-table'))[0].missing, ['strong']);
});

test('only the matched toy rerun transfers; a higher reported rank supplies no target evidence', () => {
  const references = [
    { id: 'entry-a', version: 'r2', rank: 5, reportLocator: 'mock-result-a r1 Table 2 row 5' },
    { id: 'entry-b', version: 'r1', rank: 1, reportLocator: 'mock-result-b r1 Table 2 row 1' },
    { id: 'ref-c', version: 'r4', reportLocator: 'mock-note-c r1 section 3', exclusion: 'requires labels at prediction time' },
    { id: 'ref-d', version: null, reportLocator: 'mock-note-d r1 section 1' },
  ];
  const target = Object.freeze({ protocol, labels: Object.freeze(['square', 'circle', 'square']) });
  const rerun = scoreTransfer(references[0], target, ['square', 'square', 'square']);
  assert.equal(rerun.correct, 2);
  assert.equal(rerun.total, 3);
  const rows = transferLedger(references, target, [rerun]);
  assert.deepEqual(rows.map(({ id, state, reason }) => [id, state, reason]), [
    ['entry-a', 'verified', 'matched local rerun recorded'],
    ['entry-b', 'reported-only', 'no target rerun recorded'],
    ['ref-c', 'excluded', 'requires labels at prediction time'],
    ['ref-d', 'unknown-version', 'source method version unresolved'],
  ]);
  assert.deepEqual(rows[0].rerun, rerun);
  assert.equal(rows[1].rank, 1);
  assert.equal(rows[1].rerun, null);
  for (const bad of [{ ...rerun, protocol: { ...protocol, split: 'wrong-split' } }, { ...rerun, version: 'r1' }]) {
    assert.equal(transferLedger(references, target, [bad])[0].state, 'reported-only');
  }
  assert.equal(transferLedger(references, { ...target, labels: ['circle', 'circle', 'square'] }, [rerun])[0].state,
    'reported-only');
  assert.throws(() => scoreTransfer(references[0], target, ['square']), /full split/);
});

test('recommendation anchors resolve to a method and a use, with a narrow primary-source exception', () => {
  const claimId = 'use-grid-vote';
  const papers = [
    { id: 'paper-a', revision: 'a1', role: 'method', year: 2010,
      passages: [{ id: 'p. 4, Algorithm 1', claimId, excerpt: 'The vote counts marked cells in each row.' }] },
    { id: 'paper-b', revision: 'b1', role: 'application', year: 2023,
      passages: [{ id: 'p. 8, Table 2 row 3', claimId, excerpt: 'The grid-vote rule sorted the sample tile cards.' }] },
    { id: 'paper-c', revision: 'c2', role: 'review', year: 2014,
      passages: [{ id: 'p. 2, §2 para. 1', claimId, excerpt: 'Grid voting has been discussed for tile cards.' }] },
  ];
  const anchors = papers.map(p => ({ id: p.id, revision: p.revision, locator: p.passages[0].id }));
  const reason = 'Original definition of the vote rule; the application does not specify it';
  const policy = { asOfYear: 2025, maxAge: 5, primaryException: { ...anchors[0], reason } };
  const result = recommendationChain(claimId, papers, anchors, policy);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.accepted, [
    { ...anchors[0], role: 'method', exception: reason },
    { ...anchors[1], role: 'application', exception: null },
  ]);
  assert.deepEqual(result.rejected, [{ ...anchors[2], role: 'review', reason: 'outside recency window' }]);
  assert.deepEqual(recommendationChain(claimId, papers, anchors, { ...policy, primaryException: null }).missing, ['method']);
  for (const wrong of [{ locator: 'p. 8' }, { revision: 'b2' }]) {
    const bad = [anchors[0], { ...anchors[1], ...wrong }, anchors[2]];
    assert.deepEqual(recommendationChain(claimId, papers, bad, policy).missing, ['application']);
  }
});

test('feasible frontier, tied vectors, objective sacrifices and preference-change reopening use one seeded table', () => {
  const points = [
    { id: 'low-cost', cost: 2, coverage: 3, material: 2 },
    { id: 'high-cover', cost: 4, coverage: 5, material: 4 },
    { id: 'high-cover-twin', cost: 4, coverage: 5, material: 3 },
    { id: 'dominated', cost: 3, coverage: 2, material: 3 },
    { id: 'over-cap', cost: 1, coverage: 8, material: 5 },
  ];
  const low = constrainedComparison(points, 4, {
    profile: 'cost', claimed: points.map(p => p.id), proposedChoice: { id: 'high-cover', profile: 'cost' },
  });
  assert.deepEqual(low.frontier, ['low-cost', 'high-cover', 'high-cover-twin']);
  assert.deepEqual(low.excluded, [{ id: 'over-cap', material: 5, cap: 4 }]);
  assert.deepEqual(low.dominated, [{ id: 'dominated', by: ['low-cost'] }]);
  assert.deepEqual(low.ties, [['high-cover', 'high-cover-twin']]);
  assert.deepEqual(low.rejectedClaims, [{ id: 'dominated', reason: 'dominated' }, { id: 'over-cap', reason: 'infeasible' }]);
  assert.equal(low.reopened, false);
  assert.deepEqual(low.proposal, { id: 'high-cover', accepted: false });
  assert.deepEqual(low.choice, {
    id: 'low-cost', profile: 'cost', scores: { cost: 2, coverage: 3 },
    reason: 'Prioritize cost, then coverage, then stable ID for exact ties', sacrifices: { extraCost: 0, lostCoverage: 2 },
  });
  const high = constrainedComparison(points, 4, { profile: 'coverage', previousProfile: 'cost',
    proposedChoice: { id: 'high-cover', profile: 'coverage' } });
  assert.deepEqual(high.frontier, low.frontier);
  assert.equal(high.reopened, true);
  assert.deepEqual(high.proposal, { id: 'high-cover', accepted: true });
  assert.deepEqual(high.choice, {
    id: 'high-cover', profile: 'coverage', scores: { cost: 4, coverage: 5 },
    reason: 'Prioritize coverage, then cost, then stable ID for exact ties', sacrifices: { extraCost: 2, lostCoverage: 0 },
  });
  assert.throws(() => constrainedComparison(points, 4, { proposedChoice: { id: 'high-cover' } }), /preference/);
  assert.equal(constrainedComparison(points, 1, { profile: 'cost' }).choice, null);
});

test('lowest training error does not survive a frozen upper-range error threshold', () => {
  const data = pairs => pairs.map(([x, y]) => ({ x, y }));
  const training = data([[0, 0], [1, 1], [2, 3]]);
  const held = data([[3, 3], [4, 4]]);
  const pool = [
    { id: 'linear', coeffs: [0, 1] },
    { id: 'quadratic', coeffs: [0, 0.5, 0.5] },
    { id: 'constant', coeffs: [1] },
    { id: 'cubic', coeffs: [0, 1, 0, 1] },
  ];
  const rules = { maxTerms: 3, heldOutMaeMax: 0.5 };
  assert.deepEqual(rankExpressions(pool, training, held, rules), {
    heldOutRange: [3, 4], bestTraining: 'quadratic', selected: 'linear',
    ranked: [
      { id: 'quadratic', complexity: 3, trainingMae: 0, heldOutMae: 4.5, status: 'held-out-fail' },
      { id: 'linear', complexity: 2, trainingMae: 1 / 3, heldOutMae: 0, status: 'eligible' },
      { id: 'constant', complexity: 1, trainingMae: 1, heldOutMae: 2.5, status: 'held-out-fail' },
    ],
    excluded: [{ id: 'cubic', complexity: 4, status: 'over-complexity' }],
  });
  assert.throws(() => rankExpressions(pool, training, data([[2, 2]]), rules), /disjoint/);
  assert.throws(() => rankExpressions([{ id: 'raw', coeffs: 'x ** 2' }], training, held, rules), TypeError);
});
