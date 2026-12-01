import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finiteAllocation, planningReview, replayFirst, replayNull, replaySecond }
  from '../../../skills/research-sample-justification/scripts/check-sample-size-replay-and-allocation-fixtures.mjs';

const first = replayFirst();
const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`);

function checkConsolidatedPower({ attrition, clustering, blocked }) {
  assert.deepEqual(attrition, { percent: 20, analyzable: { perArm: 40, total: 80 }, recruits: { perArm: 50, total: 100 } });
  assert.deepEqual(clustering, [
    { icc: 0, clusterSize: 10, designEffect: 1, clusters: { perArm: 4, total: 8 }, analyzable: { perArm: 40, total: 80 } },
    { icc: 0.05, clusterSize: 10, designEffect: 1.45, clusters: { perArm: 6, total: 12 }, analyzable: { perArm: 60, total: 120 } },
  ]);
  assert.deepEqual(blocked, [
    { design: 'event-driven', status: 'blocked', missingOrInvalid: ['eventProbability'], n: null },
    { design: 'noninferiority', status: 'blocked', missingOrInvalid: ['margin'], n: null },
  ]);
}

test('first fragment: replay the one-look null with MC uncertainty, reject additional looks', () => {
  const { scheduled, extraLook } = first.adaptive;
  assert.deepEqual(scheduled, replayFirst().adaptive.scheduled);
  assert.deepEqual([scheduled.seed, scheduled.replicates, scheduled.looks, scheduled.alpha], [202607, 10000, [40], 0.05]);
  let referenceState = 202607n;
  let referenceCount = 0;
  for (let i = 0; i < 10000; i++) {
    referenceState = (1664525n * referenceState + 1013904223n) % 4294967296n;
    if (20n * referenceState < 4294967296n) referenceCount++;
  }
  assert.equal(scheduled.status, 'simulated');
  assert.equal(scheduled.rejections, referenceCount);
  assert.equal(scheduled.estimate, referenceCount / 10000);
  close(scheduled.exactNullRate, 0.05, 1e-9);
  close(scheduled.monteCarloSE, Math.sqrt(referenceCount * (10000 - referenceCount) / 10000 ** 3), 1e-15);
  assert.deepEqual(extraLook, { status: 'rejected', reason: 'look-schedule-mismatch', scheduled: [40], attempted: [40, 60] });
  for (const invalid of [[], [60], [40, 40]]) assert.equal(replayNull(invalid).status, 'rejected');
});

test('first fragment: reconcile the analytic two-arm mean result with a numeric reference and check shared scenarios', () => {
  const { original: row, consolidated } = first.analytic;
  assert.equal(row.test, 'two-sided known-SD equal-allocation two-arm z test');
  assert.deepEqual([row.alpha, row.effect, row.sd, row.targetPower], [0.05, 0.5, 1, 0.8]);
  // Reference with quantiles rounded independently to six decimal places.
  close(row.unroundedPerArm, 2 * (2.801585 / 0.5) ** 2, 0.00002);
  assert.deepEqual(row.analyzable, { perArm: 63, total: 126 });
  assert.deepEqual(row.recruits, row.analyzable);
  checkConsolidatedPower(consolidated);
});

test('first fragment: cross two effects and two attrition rates with per-arm ceilings and check shared scenarios', () => {
  const { original: rows, consolidated } = first.sensitivity;
  assert.deepEqual(rows.map(row => [row.effect, row.attritionPercent, row.analyzable, row.recruits]), [
    [0.5, 10, { perArm: 63, total: 126 }, { perArm: 70, total: 140 }],
    [0.5, 20, { perArm: 63, total: 126 }, { perArm: 79, total: 158 }],
    [0.7, 10, { perArm: 33, total: 66 }, { perArm: 37, total: 74 }],
    [0.7, 20, { perArm: 33, total: 66 }, { perArm: 42, total: 84 }],
  ]);
  for (const row of rows) {
    assert.equal(row.test, 'two-sided known-SD equal-allocation two-arm z test');
    assert.equal(row.rounding, 'ceil analyzable then ceil recruits, both per arm');
  }
  checkConsolidatedPower(consolidated);
});

test('first fragment: MDE uses analyzed rather than enrolled units and shared scenarios hold', () => {
  const { original, consolidated } = first.mde;
  assert.deepEqual([original.analyzable.total, original.percent, original.recruits.total], [80, 20, 100]);
  assert.deepEqual(original.planned.analyzed, { perArm: 40, total: 80 });
  assert.deepEqual(original.lower.analyzed, { perArm: 32, total: 64 });
  close(original.planned.effect, 0.626453);
  close(original.lower.effect, 0.700396);
  assert.ok(original.lower.effect > original.planned.effect);
  checkConsolidatedPower(consolidated);
});

const second = replaySecond();

test('second fragment: frozen target survives two attrition scenarios and reviewer gate fails closed', () => {
  const { original, consolidated } = second.review;
  assert.deepEqual(original.scenarios.map(row => [row.percent, row.analyzable, row.recruits]), [
    [10, { perArm: 40, total: 80 }, { perArm: 45, total: 90 }],
    [20, { perArm: 40, total: 80 }, { perArm: 50, total: 100 }],
  ]);
  assert.ok(Object.isFrozen(original.declaration) && Object.isFrozen(original.declaration.analyzable));
  for (const scenario of original.scenarios) assert.equal(scenario.analyzable, original.declaration.analyzable);
  const proposed = { effectStatus: 'unconfirmed', label: 'proposed-plan-only', experimentalAuthorization: 'not-assessed' };
  assert.deepEqual(original.unconfirmed, proposed);
  assert.deepEqual(original.selfReviewed, proposed);
  for (const change of [{ revision: 'toy-v0' }, { effect: 0.7 }, { decision: 'deny' }, { reviewer: ' ' }]) {
    assert.deepEqual(planningReview({ ...original.confirmation, ...change }), proposed);
  }
  assert.notEqual(original.confirmation.reviewer, original.declaration.proposer);
  assert.deepEqual(original.confirmed, { effectStatus: 'confirmed-in-fixture', label: 'approved-plan-in-fixture-only', experimentalAuthorization: 'not-assessed' });
  checkConsolidatedPower(consolidated);
});

test('second fragment: finite-population correction and binding floor; impossible allocation blocked', () => {
  const { original: { feasible, infeasible }, consolidated } = second.finite;
  assert.deepEqual([feasible.population, feasible.uncorrectedTotal, feasible.correctedTotal], [200, 100, 67]);
  assert.deepEqual([feasible.proportionalSmall, feasible.floors.small, feasible.smallFloorControls], [7, 15, true]);
  assert.equal(feasible.status, 'allocated');
  assert.deepEqual(feasible.allocation, { small: 15, large: 52 });
  assert.deepEqual(finiteAllocation({ smallFloor: 0, largeFloor: 0 }).allocation, { small: 7, large: 60 });
  for (const blocked of [infeasible, finiteAllocation({ smallFloor: 15, largeFloor: 53 })]) {
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.reason, 'infeasible-subgroup-floor');
    assert.equal(blocked.allocation, null);
  }
  checkConsolidatedPower(consolidated);
});

test('second fragment: omitted group and high nonresponse each limit campus inference', () => {
  const { original, consolidated } = second.frame;
  assert.equal(original.target, 'all learners at fictional Campus U');
  assert.equal(original.omitted, 'part-time learners');
  assert.equal(original.selection, 'stratified random selection within the full-time roster');
  assert.equal(original.highNonresponseThreshold, 0.4);
  assert.deepEqual(original.strata, [
    { name: 'day', invited: 40, responded: 36, nonresponseRate: 0.1 },
    { name: 'evening', invited: 30, responded: 12, nonresponseRate: 0.6 },
  ]);
  assert.equal(original.permittedScope, 'descriptive results for responding full-time learners only');
  assert.equal(original.generalizesToTarget, false);
  assert.deepEqual(consolidated, { generalizesToTarget: false, limitations: [
    { reason: 'frame-omission', group: 'part-time learners', limit: 'No inference about part-time learners.' },
    { reason: 'high-nonresponse', group: 'evening', limit: 'Do not infer from respondents to all learners in this stratum.' },
  ] });
});

test('second fragment: rank eligible fictional sites by predeclared observation and name a counter-result', () => {
  const { original, consolidated } = second.critical;
  assert.match(original.diagnostic.claim, /at least 8 of 10/);
  assert.equal(original.diagnostic.observation, 'Count visible markers on the 10 predefined matched entries.');
  assert.equal(original.eligibility, 'complete matched ledger with the 10 predefined entries');
  assert.equal(original.diagnostic.score, 'predicted marked entries under claim minus predicted marked entries under rival');
  assert.deepEqual(original.ranked.map(row => [row.site, row.eligible, row.score]), [
    ['Fictional Birch', true, 7], ['Fictional Alder', true, 5], ['Fictional Cedar', true, 3],
  ]);
  assert.equal(original.selected, 'Fictional Birch');
  assert.equal(original.resultObserved, null);
  assert.equal(original.scope, 'diagnostic case selection only; not statistically representative');
  assert.deepEqual(consolidated, { diagnosticId: 'toy-diagnostic-v1', ranked: original.ranked, selected: 'Fictional Birch',
    counterResult: 'Three or fewer visible markers on those 10 entries at the selected site would count against the claim.' });
});
