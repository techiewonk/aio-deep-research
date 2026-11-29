import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const plan = Object.freeze({ revision: 'interface-plan-r1', arms: Object.freeze(['plain', 'tabbed']),
  allocation: Object.freeze([0.5, 0.5]), primary: 'same-window task completion among assigned sessions',
  threshold: 0.10, designControlRisk: 0.30, designTreatmentRisk: 0.50, alpha: 0.05, power: 0.80,
  monitorDay: 7, analysisDay: 14, guardrail: 'same-window repeat-help risk difference', guardrailLimit: 0.05 });
const z = 1.959963984540054;

export function design() {
  const { designControlRisk: c, designTreatmentRisk: t, threshold } = plan;
  const variance = p => p * (1 - p);
  const nullVariance = variance(c) + variance(c + threshold);
  const alternativeVariance = variance(c) + variance(t);
  const separation = t - (c + threshold);
  const perArm = Math.ceil(((z * Math.sqrt(nullVariance) + 0.8416212335729143 * Math.sqrt(alternativeVariance)) / separation) ** 2);
  return { ...plan, method: 'normal approximation at the benefit boundary; lower end of two-sided 95% interval',
    nullVariance, alternativeVariance, separation, perArm };
}

// Input is a complete aggregate snapshot for a fictional experiment. A guardrail-only
// look must not contain primary counts; no secondary efficacy or rerun route exists here.
export function decision(looks) {
  const spec = design();
  requireThat(Array.isArray(looks) && looks.length > 0, 'At least one look is required.');
  let lastDay = 0;
  let previous = { assigned: [0, 0], repeatHelp: [0, 0] };
  let stopped = false;
  let integrityHold = false;
  const audit = [];
  let primary = null;
  let disposition = 'monitor-only';
  for (const { day, assigned, repeatHelp, completions } of looks) {
    requireThat(!stopped && !integrityHold, 'No later look before review.');
    requireThat((day === spec.monitorDay || day === spec.analysisDay) && day > lastDay, 'Unexpected look day.');
    const final = day === spec.analysisDay;
    requireThat(final || completions === undefined, 'Routine monitoring is guardrail-only.');
    const pair = (values, valid) => Array.isArray(values) && values.length === 2 && [0, 1].every(i => valid(values[i], i));
    requireThat(pair(assigned, (n, i) => Number.isSafeInteger(n) && n >= Math.max(1, previous.assigned[i]) && n <= 10000),
      'Invalid assigned denominators.');
    const counts = events => requireThat(pair(events, (n, i) => Number.isInteger(n) && n >= 0 && n <= assigned[i]),
      'Missing or invalid event count.');
    counts(repeatHelp);
    requireThat(repeatHelp.every((n, i) => n >= previous.repeatHelp[i] && n - previous.repeatHelp[i] <= assigned[i] - previous.assigned[i]),
      'Repeat-help totals do not reconcile with prior look.');
    const [c, t] = assigned;
    const expected = (c + t) / 2;
    const chiSquared = expected < 5 ? null : (c - t) ** 2 / (c + t);
    const allocation = chiSquared === null ? 'not-assessed' : chiSquared > z ** 2 ? 'integrity-concern' : 'no-flag';
    const excessNumerator = repeatHelp[1] * c - repeatHelp[0] * t;
    const guardrailExcess = excessNumerator / (c * t);
    const limitBasisPoints = Math.round(spec.guardrailLimit * 10000);
    const breach = 10000 * excessNumerator >= limitBasisPoints * c * t;
    stopped = breach;
    integrityHold = allocation === 'integrity-concern';
    audit.push({ day, assigned: [...assigned], expected: [expected, expected], chiSquared, allocation,
      repeatHelp: [...repeatHelp], guardrailExcess, breach, use: final ? 'scheduled-final' : 'guardrail-only' });
    if (breach) disposition = 'stop-review';
    else if (integrityHold) disposition = 'integrity-concern';
    else if (final) {
      counts(completions);
      const [pC, pT] = completions.map((n, i) => n / assigned[i]);
      const estimate = pT - pC;
      // The replay uses a Wald interval only in the prespecified large-count regime.
      const ready = assigned.every((n, i) => n >= spec.perArm && Math.min(completions[i], n - completions[i]) >= 10);
      const margin = ready ? z * Math.sqrt(pC * (1 - pC) / c + pT * (1 - pT) / t) : null;
      const interval = ready ? [estimate - margin, estimate + margin] : null;
      primary = { completions: [...completions], assigned: [...assigned], estimate, interval,
        method: ready ? 'unpooled Wald, two-sided 95%' : null, use: ready ? 'efficacy' : 'descriptive-only' };
      disposition = !interval ? 'inconclusive' : interval[1] < spec.threshold ? 'benefit-not-supported' :
        interval[0] > spec.threshold ? 'benefit-supported-review-only' : 'inconclusive';
    }
    lastDay = day;
    previous = { assigned, repeatHelp };
  }
  return { spec, audit, primary, disposition, rerunAuthorized: false };
}

const main = { revision: 'tasks-r4', population: 'all eligible', unit: 'seconds', estimate: 2, interval: [1, 3], n: 200 };
const stratum = { revision: 'tasks-r4', population: 'compact display', unit: 'seconds', estimate: -3, interval: [-7, 1], n: 76 };
const roster = { revision: 'roster-r4', population: 'compact display', n: 80 };
const beforeSensor = { revision: 'length-r1', item: 'block-01', quantity: 'length', unit: 'mm', value: 120 };
const afterSensor = { revision: 'length-r2', item: 'block-01', quantity: 'length', unit: 'cm', value: 12 };

export function anomalyReceipt(crosswalk = null) {
  const matches = crosswalk?.from === beforeSensor.revision && crosswalk.to === afterSensor.revision &&
    crosswalk.item === beforeSensor.item && crosswalk.quantity === beforeSensor.quantity &&
    crosswalk.fromUnit === beforeSensor.unit && crosswalk.toUnit === afterSensor.unit && crosswalk.divisor === 10 &&
    crosswalk.reference === 'length-data-dictionary-r2' && beforeSensor.value === crosswalk.divisor * afterSensor.value;
  return [
    { id: 'sign-reversal', expected: 'positive as in main output', main: structuredClone(main), observed: structuredClone(stratum),
      state: 'open', explanations: ['sampling fluctuation', 'subgroup effect modification', 'subgroup coding error'],
      nextCheck: 'Rebuild compact membership from the frozen roster, align the contrast, then estimate the planned interaction with uncertainty.' },
    { id: 'count-mismatch', expected: { ...roster }, observed: { revision: stratum.revision, n: stratum.n }, delta: stratum.n - roster.n,
      state: 'open', explanations: ['outcome-specific exclusion', 'join dropped roster rows'],
      nextCheck: 'Anti-join stable IDs against roster-r4 and classify the four absent rows using the exclusion ledger.' },
    { id: 'unit-revision', expected: { ...beforeSensor }, observed: { ...afterSensor }, state: matches ? 'reconciled' : 'open',
      canonicalUnit: 'mm', canonicalPair: matches ? [beforeSensor.value, crosswalk.divisor * afterSensor.value] : null,
      reference: matches ? crosswalk.reference : null, nextCheck: matches ? null : 'Verify the same item and quantity against the versioned unit dictionary.' },
    { id: 'residual', expected: { revision: 'expectation-r1', unit: 'mm', value: 0, tolerance: [-2, 2] },
      observed: { revision: 'length-r2', item: 'block-02', unit: 'mm', residual: 9 },
      state: 'open', explanations: ['offset drift', 'misindexed reference block'],
      nextCheck: 'Match block-02 to its reference ID and compare same-unit readings against the calibration reference.' },
  ];
}

export function reconciledAnomalies() {
  return anomalyReceipt({ from: 'length-r1', to: 'length-r2', item: 'block-01', quantity: 'length',
    fromUnit: 'mm', toUnit: 'cm', divisor: 10, reference: 'length-data-dictionary-r2' });
}

export function fragmentOne() {
  return {
    below: decision([{ day: 14, assigned: [400, 400], repeatHelp: [10, 11], completions: [120, 112] }]),
    mismatch: decision([{ day: 7, assigned: [70, 30], repeatHelp: [7, 3] }]),
    imprecise: decision([{ day: 14, assigned: [400, 400], repeatHelp: [10, 11], completions: [120, 164] }]),
    breach: decision([{ day: 7, assigned: [100, 100], repeatHelp: [5, 10] }]),
    anomaliesBefore: anomalyReceipt(), anomaliesAfter: reconciledAnomalies(),
  };
}

const scored = { control: [0, 2, 4, null], variant: [2, 4, 6, null] };
const frozenFills = [[2, 6], [4, 6], [6, 6]];
const shiftGrid = [0, -4, -12];
const mean = values => values.reduce((sum, x) => sum + x, 0) / values.length;
const variance = values => {
  const m = mean(values);
  return values.reduce((sum, x) => sum + (x - m) ** 2, 0) / (values.length - 1);
};

function contrast(c, t) {
  return { n: [c.length, t.length], estimate: mean(t) - mean(c),
    variance: variance(c) / c.length + variance(t) / t.length };
}

function pooled(shift) {
  const fits = frozenFills.map(([c, t]) => contrast(scored.control.map(x => x ?? c),
    scored.variant.map(x => x ?? (t + shift))));
  const estimates = fits.map(fit => fit.estimate);
  const within = mean(fits.map(fit => fit.variance));
  const between = variance(estimates);
  const totalVariance = within + (1 + 1 / fits.length) * between;
  return { m: fits.length, fits, estimate: mean(estimates), within, between, totalVariance, se: Math.sqrt(totalVariance) };
}

export function missingDataAudit(reportedVariance = 2) {
  requireThat(Number.isFinite(reportedVariance) && reportedVariance >= 0, 'Reported variance must be a finite nonnegative number.');
  const exactEnough = (a, b) => Math.abs(a - b) < 1e-12;
  const completeCase = contrast(scored.control.filter(x => x !== null), scored.variant.filter(x => x !== null));
  const baseline = pooled(0);
  const sensitivity = shiftGrid.map(shift => ({ shift, ...pooled(shift) }));
  return { revision: 'signed-change-toy-r1', contrast: 'variant-minus-control mean signed change in points',
    completeCase: { ...completeCase, scope: 'observed outcomes' }, baseline: { ...baseline, scope: 'all rows under frozen fills' },
    observed: structuredClone(scored), frozenFills: structuredClone(frozenFills),
    reportedVariance, varianceAudit: exactEnough(reportedVariance, baseline.totalVariance) ? 'matches' :
      exactEnough(reportedVariance, baseline.within) ? 'omitted-between-imputation-variance' : 'unexplained-variance-mismatch',
    sensitivity, firstDirectionReversal: sensitivity.find(row => Math.sign(row.estimate) === -Math.sign(baseline.estimate))?.shift ?? null,
    missingnessMechanism: null };
}

export function fragmentTwo() {
  const monitor = { day: 7, assigned: [100, 100], repeatHelp: [0, 0] };
  return {
    missing: missingDataAudit(),
    pilot: decision([{ day: 14, assigned: [100, 100], repeatHelp: [5, 6], completions: [20, 50] }]),
    pilotBreach: decision([{ day: 14, assigned: [100, 100], repeatHelp: [5, 12], completions: [20, 50] }]),
    plannedImprecise: decision([monitor, { day: 14, assigned: [360, 360], repeatHelp: [9, 10], completions: [108, 147] }]),
    simultaneous: decision([{ day: 7, assigned: [70, 30], repeatHelp: [7, 9] }]),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  requireThat(process.argv.length === 2, 'This checker takes no arguments.');
  console.log(JSON.stringify({ fragmentOne: fragmentOne(), fragmentTwo: fragmentTwo() }, null, 2));
}
