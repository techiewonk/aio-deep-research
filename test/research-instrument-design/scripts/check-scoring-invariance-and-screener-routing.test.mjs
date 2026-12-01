import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  constructReport, continuousReport, invarianceGate, ordinalReport, scoringReport, screenerReport,
} from '../../../skills/research-instrument-design/scripts/check-scoring-invariance-and-screener-routing.mjs';

const score = scoringReport();
const intercepts = continuousReport();
const close = (actual, expected) => {
  assert.equal(typeof actual, 'number');
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
};

test('F-8bfa73443d926e48 568888ee original: scored denominator, unreliable subscale, separate agreement', () => {
  assert.equal(score.denominator.eligible, 7);
  assert.equal(score.scored[0].rawReverse, 5);
  assert.equal(score.scored[0].keyed[1], 1);
  assert.equal(score.scored[6].keyed[2], null);
  assert.equal(score.reliability.n, 6);
  close(score.reliability.cronbachAlpha, -3);
  assert.equal(score.reliability.status, 'unreliable-in-fixture');
  assert.deepEqual(score.qualitativeAgreement, { n: 4, observed: 0.75, expected: 0.5, cohensKappa: 0.5 });
});

test('F-8bfa73443d926e48 86de8651 original: corrected 1–5 scoring and audited exclusion', () => {
  assert.deepEqual(score.scored.map(({ rawReverse, keyed, answered, score }) =>
    [rawReverse, keyed[1], answered, score]), [
    [5, 1, 3, 7 / 3], [4, 2, 3, 8 / 3], [3, 3, 3, 3], [2, 4, 3, 10 / 3],
    [1, 5, 3, 11 / 3], [2, 4, 3, 10 / 3], [4, 2, 2, 2], [null, null, 1, null],
  ]);
  const { scoreSum, ...counts } = score.denominator;
  assert.deepEqual(counts, { presented: 8, eligible: 7, excludedIds: ['p8'] });
  close(scoreSum, 61 / 3);
});

test('F-8bfa73443d926e48 9fd70324 original: poor performance is not low exposure', () => {
  assert.deepEqual(score.adaptive.candidates, [
    { item: 'P', exposed: 5, paired: 5, discrimination: 0, status: 'poor-discrimination' },
    { item: 'R', exposed: 1, paired: 1, discrimination: null, status: 'information-unavailable' },
  ]);
  assert.equal(score.adaptive.scoreUse, 'fixture-description-only; withhold both candidates');
});

test('F-8bfa73443d926e48 bc7d66bc original: freeze rules; same complete rows with and without C', () => {
  assert.deepEqual(score.scoring, { revision: '1.0.0', min: 1, max: 5, minAnswered: 2, reverseItem: 'B',
    items: ['A', 'B', 'C'], method: 'mean-of-answered-keyed-items' });
  assert.ok(Object.isFrozen(score.scoring) && Object.isFrozen(score.scoring.items));
  assert.deepEqual(score.reliability.ids, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  assert.equal(score.scored[6].score, 2);
  assert.equal(score.denominator.eligible, 7);
  close(score.reliability.cronbachAlpha, -3);
  close(score.reliability.withoutC, 1);
  assert.equal(score.reliability.suspect.paired, 6);
  close(score.reliability.suspect.discrimination, -1);
});

function assertScoreAndIntercepts() {
  assert.equal(score.scored[4].keyed[1], 5);
  assert.deepEqual(score.scored.slice(-2).map(({ id, answered, score }) => [id, answered, score]),
    [['p7', 2, 2], ['p8', 1, null]]);
  assert.equal(score.denominator.presented, score.denominator.eligible + score.denominator.excludedIds.length);
  assert.equal(score.denominator.eligible, 7);
  assert.equal(intercepts.withinGroupFit, true);
  assert.equal(intercepts.metric, true);
  assert.equal(intercepts.scalarKey, 'intercepts');
  assert.equal(intercepts.scalar, 'noninvariant');
  assert.deepEqual(intercepts.mismatches, ['B']);
  assert.equal(intercepts.latentMeans, 'blocked');
}

for (const id of ['568888ee', '86de8651', '9fd70324', 'bc7d66bc']) {
  test(`F-8bfa73443d926e48 ${id} consolidated: reconcile scoring and block latent means`, assertScoreAndIntercepts);
}

const screener = screenerReport();
const activityWindow = { startDay: 13, endDay: 20, inclusive: true };
const staleIssue = { field: 'chart.activityScore', window: activityWindow, reason: 'outside-window', observedDay: 12 };

test('F-f8ea55e8fe40ff10 d9035124 original: stale report and missing chart value remain pending', () => {
  assert.equal(screener.status, 'pending');
  assert.deepEqual(screener.threshold, { field: 'chart.activityScore', min: 6, window: activityWindow });
  assert.deepEqual(screener.records[0], { id: 's-stale', branch: 'standard', expected: 'pending', actual: 'pending',
    issues: [staleIssue, { field: 'chart.checklistComplete', reason: 'missing-value' }] });
});

test('F-f8ea55e8fe40ff10 d9035124 consolidated: stale field and unsafe bypass block readiness', () => {
  assert.equal(screener.status, 'pending');
  assert.deepEqual(screener.records[0].issues[0], staleIssue);
  assert.deepEqual(screener.records[1], { id: 's-bypass', branch: 'returning-fast-track',
    expected: 'disqualified', actual: 'eligible', issues: [{ branch: 'returning-fast-track',
      reason: 'admits-disqualified', fields: ['chart.activityScore'] }] });
  assert.deepEqual(screener.records[2], { id: 's-control', branch: 'standard', expected: 'eligible',
    actual: 'eligible', issues: [] });
  const repaired = screenerReport({ fastTrack: false });
  assert.equal(repaired.records[1].actual, 'disqualified');
  assert.deepEqual(repaired.records[1].issues, []);
  assert.equal(repaired.status, 'pending');
});

test('F-f8ea55e8fe40ff10 1584e997 original: fit and scoring checks do not override unequal thresholds', () => {
  const ordinal = ordinalReport();
  assert.equal(score.denominator.eligible, 7);
  assert.equal(score.scored[0].keyed[1], 1);
  assert.equal(score.scored[7].score, null);
  assert.deepEqual(ordinal.diagnostics, [
    { id: 'g1', cfi: 0.98, rmsea: 0.04 }, { id: 'g2', cfi: 0.97, rmsea: 0.05 },
  ]);
  assert.equal(ordinal.withinGroupFit, true);
  assert.equal(ordinal.metric, true);
  assert.equal(ordinal.scalarKey, 'thresholds');
  assert.equal(ordinal.scalar, 'noninvariant');
  assert.deepEqual(ordinal.mismatches, ['B']);
  assert.equal(ordinal.latentMeans, 'blocked');
});

test('F-f8ea55e8fe40ff10 481039ee original: negative discrimination and an unintended construct signal', () => {
  const result = constructReport();
  assert.equal(result.suspect.item, 'C');
  assert.equal(result.suspect.status, 'negative-discrimination');
  close(result.suspect.discrimination, -1);
  const { alternateCorrelation, ...constructEvidence } = result.crossConstruct;
  assert.deepEqual(constructEvidence, { item: 'D', intended: 'pattern', alternate: 'sorting', n: 5,
    intendedCorrelation: 0, status: 'unintended-construct-signal' });
  close(alternateCorrelation, 10 / Math.sqrt(112));
  assert.deepEqual(result.scoreUse, { originalTotal: 'withheld', candidateD: 'withheld',
    retained: 'A and keyed B response descriptions for this fixture only' });
});

test('F-f8ea55e8fe40ff10 52086fd4 original: metric gate retains only loading comparison', () => {
  assert.equal(intercepts.metric, true);
  assert.equal(intercepts.scalar, 'noninvariant');
  assert.equal(intercepts.lowerLevelUse, 'loading-pattern-comparison-only');
  assert.equal(intercepts.latentMeans, 'blocked');
});

for (const id of ['1584e997', '481039ee', '52086fd4']) {
  test(`F-f8ea55e8fe40ff10 ${id} consolidated: reconcile scoring and block latent means`, assertScoreAndIntercepts);
}

test('fixture gate differentiates matching, missing, and unequal scalar evidence', () => {
  const one = { id: 'g1', fit: { cfi: 0.98, rmsea: 0.04 }, loadings: [0.8, 0.7, 0.75], intercepts: [1, 2, 3] };
  const two = { ...one, id: 'g2' };
  assert.equal(invarianceGate('continuous', one, two).latentMeans, 'clears-fixture-gate-only');
  const missing = invarianceGate('continuous', one, { ...two, intercepts: undefined });
  assert.equal(missing.scalar, 'unverified');
  assert.equal(missing.latentMeans, 'blocked');
  const missingLoadings = invarianceGate('continuous', one, { ...two, loadings: [0.8, , 0.75] });
  assert.equal(missingLoadings.metric, false);
  assert.equal(missingLoadings.lowerLevelUse, 'no-cross-group-inference');
  assert.equal(missingLoadings.latentMeans, 'blocked');
  const unavailableFit = invarianceGate('continuous', one, { ...two, fit: undefined });
  assert.equal(unavailableFit.withinGroupFit, false);
  assert.equal(unavailableFit.latentMeans, 'blocked');
});
