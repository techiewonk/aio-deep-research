import { jointReceipt } from './check-joint-sensitivity-envelope-and-experiment-gates.mjs';
import { multiverseLedger } from './check-specification-multiverse-and-reporting-audit.mjs';

const cells = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const nominal = (x, y) => 4 * x + y + 3 * x * y;
const alternate = (x, y) => x + 4 * y + 3 * x * y;

// Exact decision loss on the four-point law, not a main-effect proxy.
function errorMass(events, weights, factor) {
  const groups = new Map();
  cells.forEach((cell, i) => {
    const key = factor === undefined ? 'unmeasured' : cell[factor];
    const mass = groups.get(key) ?? [0, 0];
    mass[Number(events[i])] += weights[i];
    groups.set(key, mass);
  });
  return [...groups.values()].reduce((error, mass) => error + Math.min(...mass), 0);
}

export function decisionMeasurementReceipt(weights) {
  const models = [['nominal', nominal], ['alternate', alternate]];
  const scenarios = models.map(([id, f]) => ({ id, values: cells.map(([x, y]) => f(x, y)) }));
  const joint = jointReceipt(weights, scenarios);
  const estimates = scenarios.map(({ id, values }) => {
    const events = values.map(value => value >= 0);
    const unmeasured = errorMass(events, weights);
    const errorAfter = { x: errorMass(events, weights, 0), y: errorMass(events, weights, 1) };
    const gains = { x: unmeasured - errorAfter.x, y: unmeasured - errorAfter.y };
    return { id, unmeasured, errorAfter, gains,
      rank: gains.x === gains.y ? { x: [1, 2], y: [1, 2] } : gains.x > gains.y ?
        { x: [1, 1], y: [2, 2] } : { x: [2, 2], y: [1, 1] } };
  });
  const factors = ['x', 'y'];
  const rankRange = Object.fromEntries(factors.map(factor => [factor, [
    Math.min(...estimates.map(row => row.rank[factor][0])), Math.max(...estimates.map(row => row.rank[factor][1])),
  ]]));
  const first = factors.find(factor => rankRange[factor][1] === 1);
  return {
    joint,
    local: { center: [0, 0], xSlope: (nominal(1, 0) - nominal(-1, 0)) / 2,
      ySlope: (nominal(0, 1) - nominal(0, -1)) / 2, additivePredictionAt11: nominal(1, 0) + nominal(0, 1) - nominal(0, 0),
      pairedResponseAt11: nominal(1, 1) },
    decision: 'Predict response >= 0, minimizing symmetric 0-1 loss; measurements are exact and equally costly.',
    estimates, rankRange, weightDenominator: joint.design.weightDenominator,
    measurementPriority: { rule: 'Take a unique first choice shared by all scenarios; otherwise measure both.',
      factors: first ? [first] : factors },
    limit: 'Ranks vary over declared models only; gains are model-conditional error-mass reductions, not causal attribution or field performance.',
  };
}

export function auditSearchRoster(plan, runs) {
  const isId = x => typeof x === 'string' && /^[a-z][a-z0-9-]*$/.test(x);
  if (!Array.isArray(plan) || !Array.isArray(runs) || plan.length < 2 || plan.length > 32 ||
      ![...plan].every(row => row && isId(row.id) && typeof row.source === 'string' && row.source.trim() &&
        typeof row.admissible === 'boolean' && typeof row.primary === 'boolean') ||
      ![...runs].every(row => row && isId(row.id)) ||
      new Set(plan.map(row => row.id)).size !== plan.length || new Set(runs.map(row => row.id)).size !== runs.length) {
    throw new TypeError('Invalid or duplicate search roster IDs');
  }
  const eligible = plan.filter(row => row.admissible);
  const primary = plan.filter(row => row.primary);
  const byId = new Map(runs.map(row => [row.id, row]));
  if (primary.length !== 1 || !primary[0].admissible || typeof primary[0].estimand !== 'string' || !primary[0].estimand.trim() ||
      eligible.some(row => row.estimand !== primary[0].estimand) || runs.some(row => !eligible.some(spec => spec.id === row.id))) {
    throw new TypeError('Expected a unique eligible primary and no unregistered runs');
  }
  const primaryRun = byId.get(primary[0].id);
  if (primaryRun?.status !== 'completed' || !['do-not-reject', 'reject'].includes(primaryRun.decision)) {
    throw new TypeError('Expected a separately recorded primary decision');
  }
  const omissions = eligible.filter(row => !byId.has(row.id)).map(row => row.id);
  // Validate present rows using the existing exact-roster checker on the recorded subset.
  // The full declared roster above, not that projection, determines completeness.
  const validated = multiverseLedger(plan.filter(row => !row.admissible || byId.has(row.id)), runs);
  const byValidatedId = new Map(validated.map(row => [row.id, row]));
  const failed = validated.filter(row => row.status === 'failed').map(row => row.id);
  return {
    eligible: eligible.length, recorded: runs.length, omissions, failed,
    paths: plan.map(row => byValidatedId.get(row.id) ?? { id: row.id, role: 'alternative', planSource: row.source, status: 'missing' }),
    auditVerdict: omissions.length || failed.length ? 'withheld' : 'roster-complete-only',
    registeredPrimary: { ...byValidatedId.get(primary[0].id), decision: primaryRun.decision },
    limit: 'A complete supplied roster does not authenticate timing, completeness of the declared universe, or validity.',
  };
}

const tickCount = 20;
const outcomes = 2 * tickCount;

// Signed magnitudes 1..20; under the toy null each of the 40 states is equally likely.
// The tick is the two-sided tail count in twentieths, so tick 1 corresponds to 0.05.
function branchValue(index) {
  const magnitude = index % tickCount + 1;
  return { estimate: index < tickCount ? -magnitude : magnitude, tick: tickCount + 1 - magnitude };
}

function replayPair(rule, states) {
  const values = states.map(branchValue);
  const rejects = value => value.tick <= rule.cutoffTick;
  const firstHit = rejects(values[0]);
  const branches = values.map((value, i) => i === 1 && firstHit ?
    { id: rule.order[i], status: 'not-run-after-stop' } :
    { id: rule.order[i], status: 'run', ...value, rejected: rejects(value) });
  return { branches, stop: firstHit ? 'first-threshold-hit' : 'limits-exhausted',
    fixedPrimary: { ...branches[0] }, searchRejected: firstHit || rejects(values[1]) };
}

export function replayKnownNull({ rule, seed, replicates }) {
  if (!Array.isArray(rule?.order) || rule.order.length !== 2 || !rule.order.includes('first-look') || !rule.order.includes('fallback') ||
      rule.order[0] !== 'first-look' || !Number.isInteger(rule.cutoffTick) || rule.cutoffTick < 1 || rule.cutoffTick > tickCount ||
      !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff || !Number.isInteger(replicates) || replicates < 1 || replicates > 10_000) {
    throw new RangeError('Expected a bounded two-look rule, unsigned nonzero seed and replicate count');
  }
  // xorshift32; rejection avoids unequal bucket sizes in the nonzero state space.
  let state = seed;
  function draw() {
    const fullBuckets = Math.floor(0xffffffff / outcomes) * outcomes;
    do {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
    } while (state > fullBuckets);
    return (state - 1) % outcomes;
  }
  const trials = Array.from({ length: replicates }, () => replayPair(rule, [draw(), draw()]));
  const counts = rows => ({ fixedPrimary: rows.filter(row => row.fixedPrimary.rejected).length,
    selectedSearch: rows.filter(row => row.searchRejected).length, firstStops: rows.filter(row => row.stop === 'first-threshold-hit').length });
  const exact = [];
  for (let a = 0; a < outcomes; a++) for (let b = 0; b < outcomes; b++) exact.push(replayPair(rule, [a, b]));
  const benchmark = counts(exact);
  return { rule: { order: [...rule.order], cutoffTick: rule.cutoffTick }, seed, replicates, trials,
    modeledCounts: counts(trials), selectionAdjustedBenchmark: {
      pairCount: exact.length, ...benchmark, fixedPrimaryRate: benchmark.fixedPrimary / exact.length,
      selectedSearchRate: benchmark.selectedSearch / exact.length,
    }, limit: 'Exact benchmark for this toy independent null and stopping rule only; not a correction for the recorded roster.' };
}
