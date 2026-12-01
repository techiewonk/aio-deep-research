import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fillLedger, itemCountAudit, responseAudit, measurementAudit, compareCfa, cohortAudit, checkCohortPoints,
  rankAudit, weightedContrasts, heterogeneityAudit, weakNullGrid } from
  '../../skills/research-statistical-analysis/scripts/check-statistical-design-gates-and-estimate-export.mjs';
import { survey, surveyAudit, surveyDesign, tutoring } from '../../skills/research-statistical-analysis/scripts/check-ordination-and-design-based-estimate-replays.mjs';
import { missingDataAudit } from '../../skills/research-statistical-analysis/scripts/check-experiment-decision-anomaly-and-pooling-replay.mjs';
import { readFixture as readDesignAudit, replay as replayDesignAudit } from '../../skills/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.mjs';
import { replayFirst } from '../../skills/research-statistical-analysis/scripts/panel-design-replay.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, `${x} should equal ${y}`);
const intervalNear = (actual, expected) => { assert.equal(actual.length, 2); actual.forEach((x, i) => near(x, expected[i])); };

test('reuse survey inference gate when the stratum key specifically is absent', () => {
  const rows = structuredClone(survey);
  delete rows[0].stratum;
  assert.throws(() => surveyAudit(rows, surveyDesign), /Missing or invalid survey field/);
});

test('tiny and empty donor strata remain distinct without leakage into the reused pooling check', () => {
  const r = fillLedger();
  assert.deepEqual([r.originallyMissing, r.filled, r.residual], [4, 2, 2]);
  assert.deepEqual(r.ledger.filter(r => r.observed === null).map(r => [r.id, r.policy, r.value, r.donorIds]), [
    ['a3', 'within-stratum-training-mean', 3, ['a1', 'a2']], ['b2', 'prespecified-constant', 5, []],
    ['c1', 'not-imputed', null, []], ['c2', 'not-imputed', null, []],
  ]);
  const observed = r.ledger.map(r => [r.id, r.stratum, r.split, r.id === 'a4' ? 300 : r.observed]);
  assert.equal(fillLedger(observed).ledger.find(r => r.id === 'a3').value, 3);
  const pooled = missingDataAudit();
  assert.equal(pooled.varianceAudit, 'omitted-between-imputation-variance');
  assert.equal(pooled.firstDirectionReversal, -12);
  assert.equal(pooled.missingnessMechanism, null);
});

test('count ceilings and the separate order block produce independent findings', () => {
  const r = itemCountAudit();
  assert.deepEqual(r.arms.map(a => [a.mean, a.ceiling, a.first, a.second]), [[1.5, 2, 3, 1], [2.5, 2, 1, 3]]);
  assert.equal(r.difference, 1);
  assert.deepEqual(r.findings, ['ceiling', 'order-imbalance']);
  assert.equal(r.interpretation, 'descriptive only');
  assert.match(r.carryover, /not ruled out/);
  assert.deepEqual(itemCountAudit(undefined, [[0, 'first'], [0, 'second'], [1, 'first'], [1, 'second']]).findings, ['ceiling']);
  assert.deepEqual(itemCountAudit([['c', 0, 1], ['t', 1, 2]]).findings, ['order-imbalance']);
});

test('reconcile mode denominators, reversed item and attrition without removing flagged cases', () => {
  const r = responseAudit();
  assert.deepEqual(r.modes.map(x => Object.values(x)), [
    ['web', 4, 3, 2, 1, 0, 1, 2/3, 1/3, 1, 1/2],
    ['desk', 5, 4, 1, 2, 1, 1, 1/4, 1/2, 0, 0],
  ]);
  assert.deepEqual(r.retained, ['w1', 'w2', 'd1']);
  assert.deepEqual(r.flags, [{ id: 'w1', flag: 'straight-line', action: 'retained' }]);
  near(r.unweighted, 14 / 3);
  near(r.weighted, 30 / 5);
  near(r.item.correlation, -1 / 7);
  assert.deepEqual([r.item.id, r.item.key, r.item.issue], ['item-2', '6 - raw', 'unresolved']);
});

test('measurement misfit holds interpretation without rewriting the identified model', () => {
  const r = measurementAudit();
  for (const loadings of r.loadings) loadings.forEach((v, i) => near(v, [.8, .7, .6][i]));
  assert.deepEqual(r.suspectItems, ['A3']);
  assert.deepEqual(r.flagged.map(x => x[1]), ['B1', 'B2', 'B3']);
  assert.deepEqual([r.structuralEffect, r.indirectEffect, r.interpretation], [null, null, 'held: measurement misfit']);
  assert.equal(r.alternative.status, 'underidentified');
  assert.ok(r.alternative.parameters > r.alternative.moments);
  const noFlag = measurementAudit([['A3', 'B1', .2]]);
  assert.deepEqual(noFlag.flagged, []);
  assert.deepEqual(noFlag.plan, r.plan);
  assert.equal(noFlag.structuralEffect, null);
});

test('toy CFA summaries retain a post-hoc decision separate from a tolerance breach', () => {
  const r = compareCfa();
  assert.deepEqual(r.modification, [{ engine: 'fictional-b', pair: ['A2', 'A3'], timing: 'post-hoc' }]);
  near(r.discrepancy, .14);
  assert.equal(r.tolerance, .05);
  assert.equal(r.beyondTolerance, true);
  assert.equal(r.equivalence, 'not established');
  const same = { specification: r.specification, estimator: 'toy', loading: .6, residuals: [] };
  assert.equal(compareCfa([same, { ...same, engine: 'b', loading: .62 }]).beyondTolerance, false);
  assert.throws(() => compareCfa([same, { ...same, estimator: 'other' }]), /Incomparable/);
});

test('cohort-time intervals and plot data reconcile by supported estimate ID', () => {
  const r = cohortAudit();
  assert.match(r.rule, /never-treated only/);
  assert.deepEqual(r.estimates.map(x => [x.cohort, x.time, x.eventTime, x.baseline, x.comparator, x.point]), [
    ['early', 2, 0, 1, 'never', 4], ['late', 3, 0, 2, 'never', 8], ['late', 4, 1, 2, null, null],
  ]);
  intervalNear(r.estimates[0].interval, [1.4015434727493252, 6.598456527250675]);
  // The held-out hand reference uses sample variances 8/3 and 20/3 and four independent blocks.
  intervalNear(r.estimates[1].interval, [8 - 3.182446305284263 * Math.sqrt(5 / 3), 8 + 3.182446305284263 * Math.sqrt(5 / 3)]);
  assert.equal(r.estimates[2].interval, null);
  assert.match(r.estimates[2].reason, /no complete eligible/);
  assert.deepEqual(r.points.map(p => p.estimateId), ['cohort-v1:early:2', 'cohort-v1:late:3']);
  checkCohortPoints(r.estimates, r.points);
  assert.throws(() => checkCohortPoints(r.estimates, [r.points[0], { ...r.points[1], estimateId: r.estimates[2].id }]), /lineage/);
  assert.throws(() => checkCohortPoints(r.estimates, [r.points[0], { ...r.points[1], interval: [1, 9] }]), /lineage/);
});

test('untreated comparator must be present at baseline and target', () => {
  const r = cohortAudit(undefined, { 1: [0, 0, 0, 0], 3: [0, 0, 0, 0] });
  assert.equal(r.points.length, 0);
  assert.ok(r.estimates.every(row => row.point === null && row.interval === null));
});

test('rank enrichment records actual implementation bytes and the exact tied fixture', () => {
  const r = rankAudit();
  assert.match(r.tiePolicy, /ascending ASCII/);
  assert.deepEqual(r.trace, [['atlas', -1/3], ['box', 1/6], ['card', 2/3], ['desk', 1/3], ['easel', 0]]);
  assert.deepEqual(r.peak, ['card', 2/3]);
  assert.equal(r.inputSha256, sha('{"rows":[["box",9],["atlas",9],["card",5],["desk",3],["easel",2]],"members":["box","card"]}'));
  assert.equal(r.implementationSha256, sha(readFileSync(new URL(
    '../../skills/research-statistical-analysis/scripts/check-statistical-design-gates-and-estimate-export.mjs', import.meta.url))));
  assert.throws(() => rankAudit({ rows: [['x', 1], ['y', 2]], members: ['z'] }), /Invalid rank/);
});

test('equal and sample weighting retain response scale, grid identity and distinct interval references', () => {
  const r = weightedContrasts();
  const ref = { equal: [.4, .0175], sample: [.3, .024375] };
  for (const [mode, row] of Object.entries(r)) {
    assert.deepEqual([row.grid, row.scale], ['layout-margin-r1', 'probability-difference']);
    const [point, variance] = ref[mode];
    near(row.point, point);
    intervalNear(row.interval, [point - 1.96 * Math.sqrt(variance), point + 1.96 * Math.sqrt(variance)]);
  }
  assert.deepEqual([r.equal.weights, r.sample.weights], [[.5, .5], [.75, .25]]);
});

test('unsupported subgroup and leaking fold can coexist without effect or uncertainty export', () => {
  const healthy = heterogeneityAudit(tutoring);
  assert.equal(healthy[0].predictions.length, 5);
  const leaked = tutoring.map(r => r.id === 'r2' ? { ...r, fold: 1 } : r);
  const rows = heterogeneityAudit(leaked);
  assert.deepEqual(rows, [
    { group: 'both', findings: ['fold-leakage'], predictions: [], effect: null, uncertainty: null },
    { group: 'single', findings: ['no-overlap'], predictions: [], effect: null, uncertainty: null },
  ]);
});

test('paired null grid illustrates diffuse weak-IV uncertainty without routine causal inference', () => {
  const candidates = [-20, 0, 2, 4, 20];
  const weak = weakNullGrid({ uptake: [.1, -.1, .1, .1], outcome: [.4, -.4, 0, .4], candidates });
  const strong = weakNullGrid({ uptake: [.4, .6, .4, .6], outcome: [1, 1, .6, 1.4], candidates });
  assert.deepEqual(weak.map(r => r.nullEffect), candidates);
  assert.deepEqual(weak.map(r => r.status), Array(5).fill('not rejected'));
  assert.deepEqual(strong.map(r => r.status), ['rejected', 'rejected', 'not rejected', 'rejected', 'rejected']);
});

test('weak IV withholds routine inference and matches an independent paired-null reference', () => {
  const markdown = readFileSync(new URL(
    '../../skills/research-statistical-analysis/assets/panel-design-replay.md', import.meta.url), 'utf8');
  const { iv, did, rd } = replayFirst(markdown);
  const weak = iv.weak;
  const cases = {
    weak: { uptake: [.1, -.1, .1, .1], outcome: [.4, -.4, 0, .4] },
    comparison: { uptake: [.4, .6, .4, .6], outcome: [1, 1, .6, 1.4] },
  };
  assert.deepEqual(weak.blocks.map(b => b.id), ['b1', 'b2', 'b3', 'b4']);
  for (const [i, block] of weak.blocks.entries()) {
    near(block.uptakeGap, cases.weak.uptake[i]);
    near(block.outcomeGap, cases.weak.outcome[i]);
  }
  // Four blocks give uptake mean = SE = 1/20; outcome mean = 1/10 and SE² = 11/300.
  near(weak.firstStage, 1 / 20);
  near(weak.firstStageSE, 1 / 20);
  near(weak.stageF, 1);
  near(weak.reducedForm, 1 / 10);
  near(weak.reducedFormSE, Math.sqrt(11 / 300));
  near(weak.diagnosticPoint, 2);
  assert.equal(weak.minimumStageF, 10);
  assert.deepEqual(weak.blockers, ['weak-first-stage']);
  assert.deepEqual([weak.routine2SLS, weak.designReview, weak.causalWording], [null, 'held', 'blocked']);

  const input = readDesignAudit();
  const assumptions = { assignment: 'randomized within paired blocks', monotonicity: 'assumed in toy design',
    independentBlocks: true, requiredCovariance: 'paired-block' };
  const exclusion = 'encouragement affects outcome only through uptake (assumed)';
  const candidates = [-20, 0, 1.2, 1.4, 2, 2.6, 2.8, 4, 20];
  for (const [kind, { uptake, outcome }] of Object.entries(cases)) {
    const isWeak = kind === 'weak';
    // These are design premises, not consequences of a strong first stage.
    const { iv: { toy } } = replayDesignAudit({ data: { ...input.data, iv: { ...assumptions, strengthScreen: 10,
      blocks: uptake.map((x, i) => [x, outcome[i]]), cases: { toy: { exclusion, covariances: ['paired-block'] } },
    } } });
    for (const [key, premise] of Object.entries(assumptions)) assert.equal(toy[key], premise);
    assert.equal(toy.exclusion, exclusion);
    assert.deepEqual(toy.covariances, ['paired-block']);
    near(toy.firstStage, isWeak ? 1 / 20 : 1 / 2);
    near(toy.reducedForm, isWeak ? 1 / 10 : 1);
    near(toy.stageF, isWeak ? 1 : 75); // Comparison: SE² = 1/300 and uptake mean = 1/2.
    assert.deepEqual(toy.findings, isWeak ? ['first-stage-screen-not-met'] : []);
    assert.deepEqual([toy.inferentialPoint, toy.uncertainty, toy.causalWording], [null, null, 'blocked']);

    // For four adjusted gaps g, t² = 3(sum g)² / (4 sum g² - (sum g)²).
    // In tenths, weak gaps are [4-b, b-4, -b, 4-b]; comparison gaps are [10-4b, 10-6b, 6-4b, 14-6b].
    const reference = candidates.map(b => {
      const h = 4 - b;
      const t2 = isWeak ? 3 * (h - b) ** 2 / (11 * h ** 2 + 3 * b ** 2 + 2 * h * b)
        : 1200 * (b - 2) ** 2 / (64 + 16 * (b - 2) ** 2);
      return { nullEffect: b, status: t2 <= 3.182446305284263 ** 2 ? 'not rejected' : 'rejected' };
    });
    assert.deepEqual(weakNullGrid({ uptake, outcome, candidates }), reference);
    assert.deepEqual(reference.filter(row => row.status === 'not rejected').map(row => row.nullEffect),
      isWeak ? candidates : [1.4, 2, 2.6]);
  }

  const pretrend = did.placebo.horizons[0];
  const cutoff = rd.manipulated;
  const covariance = replayDesignAudit(input).iv.covariance;
  assert.deepEqual([pretrend.placebo.statistic, pretrend.placebo.tolerance, pretrend.blockers],
    [2, .5, ['failed-pre-period-placebo']]);
  assert.deepEqual([cutoff.main.counts, cutoff.blockers],
    [[2, 3], ['near-cutoff-count-imbalance', 'baseline-covariate-imbalance']]);
  assert.deepEqual([covariance.requiredCovariance, covariance.clusterUnit, covariance.covariances, covariance.findings],
    ['cluster', 'branch', ['iid'], ['unsupported-covariance']]);
  assert.deepEqual([pretrend.designReview, cutoff.designReview, covariance.inferentialPoint, covariance.uncertainty],
    ['held', 'held', null, null]);
  for (const result of [pretrend, cutoff, covariance]) assert.equal(result.causalWording, 'blocked');
});
