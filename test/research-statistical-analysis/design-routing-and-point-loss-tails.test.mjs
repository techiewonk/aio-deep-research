import assert from 'node:assert/strict';
import test from 'node:test';
import { checkedPool, routeDesign, logRankInputs, tailStats, compareTailScenarios }
  from '../../skills/research-statistical-analysis/scripts/check-pooling-design-survival-and-tail-acceptance.mjs';
import { metaExports, verifyMetaExports }
  from '../../skills/research-statistical-analysis/scripts/check-study-effect-ledger-and-meta-analysis-exports.mjs';
import { fixtures, survivalReplay, twoStepPHReplay }
  from '../../skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
const target = { baseline: 'standard-tray', outcome: 'completion', measure: 'rate-ratio', followUpDay: 14 };
const studies = [0, .5, 1, 1.5].map((effect, i) => ({ ...target, id: `tray-${i + 1}`, cohort: `class-${i + 1}`,
  effect, variance: .25, scale: 'log-ratio', direction: 'forward', independence: 'declared-independent' }));

// One packet, with separate positive and fail-closed paths for each local statistical contract.
test('study-level acceptance reconciles reference pools, exclusions and stale forest data', () => {
  const incompatibleScale = { ...studies[2], scale: 'raw-points' };
  const incompatibleEndpoint = { ...studies[3], outcome: 'satisfaction' };
  const cases = [
    { rows: [...studies.slice(0, 2), incompatibleScale], k: 2, theta: .25, q: .5, i2: 0,
      excluded: [['tray-3', 'unresolved-or-incompatible-scale']] },
    { rows: [...studies.slice(0, 3), incompatibleEndpoint], k: 3, theta: .5, q: 2, i2: 0,
      excluded: [['tray-4', 'incompatible-estimand']] },
    { rows: studies, k: 4, theta: .75, q: 5, i2: .4, excluded: [] },
  ];
  // Hand reference: all weights are 4. Q is four times the centered sum of squares.
  for (const { rows, k, theta, q, i2, excluded } of cases) {
    const receipt = checkedPool(rows, target);
    assert.equal(receipt.status, 'pooled');
    const { ledger } = receipt;
    assert.equal(ledger.model, 'fixed-effect inverse variance on log ratios; Wald 95%');
    near(ledger.pooled.theta, theta);
    near(ledger.pooled.estimate, Math.exp(theta));
    near(ledger.pooled.low, Math.exp(theta - .98 / Math.sqrt(k)));
    near(ledger.pooled.high, Math.exp(theta + .98 / Math.sqrt(k)));
    near(ledger.pooled.q, q);
    assert.equal(ledger.pooled.df, k - 1);
    near(ledger.pooled.iSquared, i2);
    assert.equal(ledger.smallStudyBias.status, 'not-performed');
    assert.ok(ledger.smallStudyBias.reason);
    assert.deepEqual(ledger.excluded.map(({ id, reason }) => [id, reason]), excluded);
    const exported = metaExports(ledger);
    verifyMetaExports(ledger, exported);
    assert.deepEqual(exported.excluded, ledger.excluded);
    assert.deepEqual(exported.forest.rows.slice(0, -1).map(r => [r.label, r.theta]), rows.slice(0, k).map(r => [r.id, r.effect]));
  }

  const before = checkedPool(studies, target).ledger;
  const old = metaExports(before);
  assert.deepEqual(checkedPool(studies, target).ledger, before);
  const revised = checkedPool(studies.map((r, i) => i === 3 ? { ...r, effect: 1.75 } : r), target).ledger;
  assert.throws(() => verifyMetaExports(revised, old), /Wrong pool revision/);

  const blocked = checkedPool([studies[0], { ...studies[1], cohort: studies[0].cohort },
    { ...studies[2], followUpDay: 21 }, { ...studies[3], variance: undefined }], target);
  assert.deepEqual(blocked, { status: 'blocked', ledger: null, blockers: [
    { id: 'tray-1', field: 'cohort', reason: 'duplicate-cohort' },
    { id: 'tray-2', field: 'cohort', reason: 'duplicate-cohort' },
    { id: 'tray-3', field: 'followUpDay', reason: 'wrong-follow-up' },
    { id: 'tray-4', field: 'variance', reason: 'missing-or-invalid-variance' },
  ] });
});

test('same endpoint routes by unit and dependence and activates only a declared paired fallback', () => {
  const endpoint = 'completion';
  const study = { endpoint, unit: 'study', dependence: 'independent', estimand: 'common-log-ratio' };
  const pairs = { endpoint, unit: 'learner', dependence: 'paired', estimand: 'mean-within-learner-change',
    resamplingUnit: 'learner', completePairs: 4, prespecifiedFallback: 'enumerated learner-pair bootstrap' };
  const event = { endpoint, unit: 'request', dependence: 'independent', estimand: 'time-to-completion',
    origin: 'submission-day', censoringRule: 'right-censor-at-audit-day', censorCode: 0, eventCode: 1 };
  assert.deepEqual([study, pairs, event].map(brief => routeDesign(brief).selected), [
    'fixed-effect inverse-variance pooling', 'seeded learner-pair bootstrap', 'Kaplan–Meier product limit',
  ]);
  assert.equal(routeDesign({ ...event, censoringRule: undefined }).reason, 'missing-or-invalid-time-origin-or-censoring-metadata');
  assert.equal(routeDesign({ ...pairs, dependence: 'independent' }).status, 'blocked');
  assert.equal(routeDesign({ ...pairs, resamplingUnit: 'visit' }).status, 'blocked');
  const routed = routeDesign(pairs);
  assert.equal(routed.rejected.method, 'independent visit-row bootstrap');
  assert.match(routed.rejected.reason, /Splits repeated observations/);
  assert.equal(routed.resamplingUnit, 'learner');
  const fallback = routeDesign(pairs, routed.fallback.trigger);
  assert.equal(fallback.status, 'fallback');
  assert.equal(fallback.selected, pairs.prespecifiedFallback);
  assert.equal(fallback.estimand, routed.estimand);
  assert.equal(fallback.resamplingUnit, routed.resamplingUnit);
  assert.equal(routeDesign(pairs, 'unfavorable-estimate').selected, null);
  assert.equal(routeDesign({ ...pairs, prespecifiedFallback: undefined }, routed.fallback.trigger).selected, null);
  assert.equal(routeDesign({ ...pairs, completePairs: 7 }, routed.fallback.trigger).selected, null);
});

test('one completion-event ledger reproduces tied steps and log-rank inputs and withholds a constant effect', () => {
  const { tied, ph, competing } = fixtures;
  const invalid = { ...tied, rows: [{ ...tied.rows[0], code: '1' }, ...tied.rows.slice(1)] };
  assert.throws(() => survivalReplay(invalid), /Invalid event code/);
  const km = survivalReplay(tied);
  assert.deepEqual(km.riskTable.map(r => [r.time, r.atRisk, r.cause1, r.censored]), [[2, 4, 1, 1], [3, 2, 1, 0], [5, 1, 0, 1]]);
  assert.deepEqual(km.curve.map(r => [r.time, r.survival]), [[2, 3 / 4], [3, 3 / 8], [5, 3 / 8]]);
  const grouped = logRankInputs(ph);
  const warning = twoStepPHReplay(ph, [1, 2]);
  assert.equal(grouped.ledgerSha256, warning.pooled.ledgerSha256);
  assert.deepEqual(grouped.strata.map(s => s.ledgerSha256), warning.strataRisk.map(s => s.ledgerSha256));
  assert.deepEqual(grouped.strata.map(s => s.riskTable.map(r => r.atRisk)), [[6, 3, 2], [6, 5, 2]]);
  assert.deepEqual(grouped.strata.map(s => s.curve.map(r => r.time)), [[1, 2, 3], [1, 2, 3]]);
  [[.5, 1 / 3, 1 / 3], [5 / 6, 1 / 3, 1 / 3]].forEach((ref, i) =>
    grouped.strata[i].curve.forEach((step, j) => near(step.survival, ref[j])));
  assert.deepEqual(grouped.steps.map(r => [r.time, r.atRisk, r.events,
    ...r.strata.map(s => [s.group, s.atRisk, s.observed, s.expected])]), [
    [1, 12, 4, ['A', 6, 3, 2], ['B', 6, 1, 2]],
    [2, 8, 4, ['A', 3, 1, 1.5], ['B', 5, 3, 2.5]],
  ]);
  near(grouped.steps[0].variance, 8 / 11);
  near(grouped.steps[1].variance, 15 / 28);
  assert.match(warning.diagnostic.flag, /nonproportionality warning/);
  assert.match(warning.diagnostic.constantHazardRatio, /unsupported/);

  // If B has no exit at an A event time, B still contributes to that risk set.
  const staggered = { ...ph, rows: ph.rows.map(row => row.group === 'B' && row.exit === 1 ? { ...row, exit: 2 } : row) };
  assert.deepEqual(logRankInputs(staggered).steps[0].strata[1], { group: 'B', atRisk: 6, observed: 0, expected: 1.5 });
  assert.throws(() => survivalReplay(competing, 'naive-km-complement'), /competing events/);
  near(survivalReplay(competing, 'cumulative-incidence').curve.at(-1).incidence[0], 2 / 5);
});

test('tied scenario tails use fractional mass and reject incompatible comparisons', () => {
  const left = { units: 'worksheet-points', horizonDays: 7, alpha: { numerator: 7, denominator: 12 },
    changes: [-4, 2, -8, 0, -2, -4] };
  const right = { ...left, changes: [-4, 2, -10, 0, -2, -4] };
  const result = tailStats(left);
  assert.match(result.convention, /loss = negative point change/);
  assert.deepEqual(result.losses, [-2, 0, 2, 4, 4, 8]);
  assert.equal(result.valueAtRisk, 4);
  near(result.expectedShortfall, (8 + 4 + .5 * 4) / 2.5);
  const comparison = compareTailScenarios(left, { ...right, alpha: { numerator: 14, denominator: 24 } });
  assert.equal(comparison.comparable, true);
  assert.equal(comparison.right.valueAtRisk, 4);
  near(comparison.right.expectedShortfall, 6.4);
  near(comparison.difference.expectedShortfall, .8);
  const incompatible = compareTailScenarios(left, { ...right, horizonDays: 14, units: 'task-points',
    alpha: { numerator: 3, denominator: 4 } });
  assert.equal(incompatible.comparable, false);
  assert.deepEqual(incompatible.changed, ['units', 'horizonDays', 'alpha']);
  assert.equal(incompatible.difference, null);
  assert.throws(() => tailStats({ ...left, alpha: { numerator: 1, denominator: 1 } }), /confidence level/);
});
