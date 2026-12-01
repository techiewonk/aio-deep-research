// Bounded fixtures: fictional inputs, no external data or tool calls.
const nullPlan = Object.freeze({ seed: 202607, replicates: 10_000, look: 40, alpha: 0.05 });

export function replayNull(looks) {
  if (!Array.isArray(looks) || looks.length !== 1 || looks[0] !== nullPlan.look) {
    return { status: 'rejected', reason: 'look-schedule-mismatch', scheduled: [nullPlan.look], attempted: looks };
  }
  const { seed, replicates, alpha } = nullPlan;
  // One uniform null p-value per replicate at the scheduled look. The lattice
  // is 0 .. 2^32-1, and the strict threshold fixes the exact reference rate.
  const range = 2 ** 32;
  const threshold = Math.ceil(alpha * range);
  let state = seed;
  let rejections = 0;
  for (let i = 0; i < replicates; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    if (state < threshold) rejections++;
  }
  const estimate = rejections / replicates;
  return { status: 'simulated', ...nullPlan, looks: [...looks], rejections, estimate,
    exactNullRate: threshold / range, monteCarloSE: Math.sqrt(estimate * (1 - estimate) / replicates) };
}

const zAlpha = 1.959963984540054;
const zPower = 0.8416212335729143;
const meanPlan = Object.freeze({ test: 'two-sided known-SD equal-allocation two-arm z test',
  alpha: 0.05, targetPower: 0.8, sd: 1 });
const count = perArm => ({ perArm, total: 2 * perArm });

function recruit(analyzable, attritionPercent) {
  return count(Math.ceil(analyzable.perArm * 100 / (100 - attritionPercent)));
}

function meanScenario(effect, attritionPercent) {
  const unroundedPerArm = 2 * (meanPlan.sd * (zAlpha + zPower) / effect) ** 2;
  const analyzable = count(Math.ceil(unroundedPerArm));
  return { ...meanPlan, effect, attritionPercent, unroundedPerArm, analyzable,
    recruits: recruit(analyzable, attritionPercent), rounding: 'ceil analyzable then ceil recruits, both per arm' };
}

function minimumDetectableEffect(analyzed) {
  return { analyzed, effect: (zAlpha + zPower) * meanPlan.sd * Math.sqrt(2 / analyzed.perArm) };
}

function clusterScenario(independent, clusterSize, icc) {
  const designEffect = 1 + (clusterSize - 1) * icc;
  const clusters = count(Math.ceil(independent.perArm * designEffect / clusterSize));
  return { icc, clusterSize, designEffect, clusters, analyzable: count(clusters.perArm * clusterSize) };
}

function assumptionGate(design, assumptions) {
  const required = { 'event-driven': 'eventProbability', 'noninferiority': 'margin' }[design];
  const value = assumptions[required];
  const valid = Number.isFinite(value) && value > 0 && (required !== 'eventProbability' || value < 1);
  return { design, status: valid ? 'outside-fixture-scope' : 'blocked',
    missingOrInvalid: valid ? [] : [required], n: null };
}

const frozenTarget = Object.freeze(count(40));

function commonPowerChecks() {
  return {
    attrition: { percent: 20, analyzable: frozenTarget, recruits: recruit(frozenTarget, 20) },
    clustering: [0, 0.05].map(icc => clusterScenario(frozenTarget, 10, icc)),
    blocked: [assumptionGate('event-driven', { margin: 0.2 }),
      assumptionGate('noninferiority', { eventProbability: 0.3 })],
  };
}

export function replayFirst() {
  const power = commonPowerChecks();
  return {
    adaptive: { scheduled: replayNull([40]), extraLook: replayNull([40, 60]) },
    analytic: { original: meanScenario(0.5, 0), consolidated: power },
    sensitivity: { original: [0.5, 0.7].flatMap(effect => [10, 20].map(rate => meanScenario(effect, rate))), consolidated: power },
    mde: { original: { ...power.attrition, planned: minimumDetectableEffect(frozenTarget),
      lower: minimumDetectableEffect(count(32)) }, consolidated: power },
  };
}

const planningDeclaration = Object.freeze({ revision: 'toy-v1', proposer: 'toy-author', effect: 0.5, analyzable: frozenTarget });
const matchingConfirmation = Object.freeze({ revision: 'toy-v1', reviewer: 'toy-reviewer', effect: 0.5, decision: 'confirm' });

export function planningReview(confirmation) {
  const { revision, proposer, effect } = planningDeclaration;
  const independentlyConfirmed = typeof confirmation?.reviewer === 'string' && confirmation.reviewer.trim() !== '' &&
    confirmation.reviewer.trim() !== proposer && confirmation.decision === 'confirm' &&
    confirmation.revision === revision && confirmation.effect === effect;
  return { effectStatus: independentlyConfirmed ? 'confirmed-in-fixture' : 'unconfirmed',
    label: independentlyConfirmed ? 'approved-plan-in-fixture-only' : 'proposed-plan-only',
    experimentalAuthorization: 'not-assessed' };
}

export function finiteAllocation({ smallFloor, largeFloor }) {
  const small = 20, large = 180, uncorrectedTotal = 100;
  const population = small + large;
  const correctedTotal = Math.ceil(population * uncorrectedTotal / (population + uncorrectedTotal - 1));
  const proportionalSmall = Math.round(correctedTotal * small / population);
  const basis = { population, strata: { small, large }, uncorrectedTotal, correctedTotal,
    proportionalSmall, floors: { small: smallFloor, large: largeFloor } };
  if (![smallFloor, largeFloor].every(n => Number.isSafeInteger(n) && n >= 0)) {
    return { ...basis, status: 'blocked', reason: 'invalid-floor', allocation: null };
  }
  const lower = Math.max(smallFloor, correctedTotal - large);
  const upper = Math.min(small, correctedTotal - largeFloor);
  if (smallFloor > small || largeFloor > large || lower > upper) {
    return { ...basis, status: 'blocked', reason: 'infeasible-subgroup-floor', allocation: null };
  }
  const smallAllocated = Math.max(lower, Math.min(upper, proportionalSmall));
  return { ...basis, status: 'allocated', allocation: { small: smallAllocated, large: correctedTotal - smallAllocated },
    smallFloorControls: smallAllocated > proportionalSmall && smallAllocated === smallFloor };
}

const campus = Object.freeze({
  target: 'all learners at fictional Campus U', omitted: 'part-time learners',
  selection: 'stratified random selection within the full-time roster',
  highNonresponseThreshold: 0.4,
});

function scopeReceipt() {
  const strata = [{ name: 'day', invited: 40, responded: 36 }, { name: 'evening', invited: 30, responded: 12 }]
    .map(({ invited, responded, ...rest }) => ({ ...rest, invited, responded, nonresponseRate: (invited - responded) / invited }));
  const highNonresponse = strata.filter(row => row.nonresponseRate >= campus.highNonresponseThreshold).map(row => row.name);
  return { ...campus, strata, limitations: [
    { reason: 'frame-omission', group: campus.omitted, limit: 'No inference about part-time learners.' },
    ...highNonresponse.map(stratum => ({ reason: 'high-nonresponse', group: stratum,
      limit: 'Do not infer from respondents to all learners in this stratum.' })),
  ], permittedScope: 'descriptive results for responding full-time learners only', generalizesToTarget: false };
}

const diagnostic = Object.freeze({
  id: 'toy-diagnostic-v1',
  claim: 'A matched inventory ledger displays a marker on at least 8 of 10 audited entries at a critical site.',
  observation: 'Count visible markers on the 10 predefined matched entries.',
  counterResult: 'Three or fewer visible markers on those 10 entries at the selected site would count against the claim.',
  score: 'predicted marked entries under claim minus predicted marked entries under rival',
});

function criticalCase() {
  const ranked = [
    { site: 'Fictional Alder', predictedClaim: 9, predictedRival: 4 },
    { site: 'Fictional Birch', predictedClaim: 9, predictedRival: 2 },
    { site: 'Fictional Cedar', predictedClaim: 8, predictedRival: 5 },
  ].map(site => ({ ...site, eligible: true, score: site.predictedClaim - site.predictedRival }))
    .sort((a, b) => b.score - a.score);
  return { diagnostic, eligibility: 'complete matched ledger with the 10 predefined entries', ranked,
    selected: ranked[0].site, counterResult: diagnostic.counterResult, resultObserved: null,
    scope: 'diagnostic case selection only; not statistically representative' };
}

export function replaySecond() {
  const power = commonPowerChecks();
  const frame = scopeReceipt();
  const memo = criticalCase();
  return {
    review: { original: { declaration: planningDeclaration,
      scenarios: [10, 20].map(percent => ({ percent, analyzable: frozenTarget, recruits: recruit(frozenTarget, percent) })),
      unconfirmed: planningReview(), selfReviewed: planningReview({ ...matchingConfirmation, reviewer: planningDeclaration.proposer }),
      confirmation: matchingConfirmation, confirmed: planningReview(matchingConfirmation) }, consolidated: power },
    finite: { original: { feasible: finiteAllocation({ smallFloor: 15, largeFloor: 0 }),
      infeasible: finiteAllocation({ smallFloor: 21, largeFloor: 0 }) }, consolidated: power },
    frame: { original: frame, consolidated: { limitations: frame.limitations, generalizesToTarget: frame.generalizesToTarget } },
    critical: { original: memo, consolidated: { diagnosticId: memo.diagnostic.id, ranked: memo.ranked,
      selected: memo.selected, counterResult: memo.counterResult } },
  };
}
