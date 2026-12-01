import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Competition ranks; measure compression by the score spread of a fixed cohort.
export function leaderboard(snapshots, methods) {
  const points = snapshots.map(({ id, protocol, scores }) => {
    const reported = Object.values(scores);
    assert.ok(reported.length && reported.every(Number.isFinite));
    const ranks = Object.fromEntries(methods.map(method => [method, Object.hasOwn(scores, method)
      ? 1 + reported.filter(score => score > scores[method]).length : null]));
    const spread = methods.every(method => ranks[method] !== null)
      ? Math.max(...methods.map(method => scores[method])) - Math.min(...methods.map(method => scores[method]))
      : null;
    return { id, protocol, ranks, spread };
  });
  const transitions = points.slice(1).map((to, i) => {
    const from = points[i];
    return { from: from.id, to: to.id, state: from.protocol !== to.protocol ? 'protocol-change'
      : from.spread === null || to.spread === null ? 'incomplete-cohort'
      : to.spread < from.spread ? 'compression' : 'not-compression' };
  });
  return { points, transitions };
}

const profiles = {
  adapter: { bits: 4, backend: 'toy-adapter' },
  calibrated: { bits: 4, backend: 'toy-calibrated', groupSize: 8 },
  converted: { bits: 4, backend: 'toy-converted' },
};

export function lowBitPair(baseline, candidate, profile, artifacts) {
  assert.deepEqual(candidate.conditions, baseline.conditions, 'conditions mismatch');
  assert.match(baseline.conditions.split, /\S/, 'missing held-out split');
  assert.ok(baseline.conditions.testIds.length > 0, 'empty held-out split');
  assert.ok(baseline.tokenizer && candidate.tokenizer === baseline.tokenizer, 'tokenizer mismatch');
  assert.ok(Object.hasOwn(profiles, profile));
  assert.deepEqual(candidate.config, profiles[profile], 'unsupported quantization configuration');
  assert.equal(baseline.bits, 32, 'expected full-precision reference');
  if (profile === 'adapter') {
    assert.ok(baseline.baseHash && candidate.adapterBaseHash === baseline.baseHash, 'wrong-base adapter');
  }
  if (profile === 'calibrated') {
    assert.ok(candidate.calibrationIds.length > 0, 'missing calibration IDs');
    assert.ok(!candidate.calibrationIds.some(id => baseline.conditions.testIds.includes(id)), 'calibration/test overlap');
  }
  let conversion;
  if (profile === 'converted') {
    const { source, converted, input } = artifacts;
    assert.ok(source.length === converted.length && source.length === input.length && input.length <= 8);
    assert.deepEqual(candidate.receipt, { source: digest(source), converted: digest(converted) }, 'conversion receipt mismatch');
    const dot = weights => weights.reduce((sum, weight, i) => sum + weight * input[i], 0);
    const referenceOutput = dot(source);
    const candidateOutput = dot(converted);
    conversion = { ...candidate.receipt, referenceOutput, candidateOutput, outputDelta: candidateOutput - referenceOutput };
  }
  const metrics = ['quality', 'peakMiB', 'itemsPerSecond'];
  for (const row of [baseline, candidate]) {
    assert.ok(metrics.every(metric => Number.isFinite(row[metric]) && row[metric] >= 0), 'invalid observation');
  }
  const select = row => Object.fromEntries(metrics.map(metric => [metric, row[metric]]));
  return {
    split: baseline.conditions.split,
    reference: select(baseline), candidate: select(candidate),
    delta: Object.fromEntries(metrics.map(metric => [metric, candidate[metric] - baseline[metric]])),
    ...(conversion ? { conversion } : {}),
  };
}

// Fixed three-symbol distribution; times are simulated ticks, not measurements.
export function samplingReplay() {
  const target = [0.625, 0.25, 0.125];
  const proposal = [0.25, 0.5, 0.25];
  const seeds = [17, 29, 53];
  const drawsPerSeed = 2048;
  const tolerance = 0.04;
  const residual = target.map((weight, i) => Math.max(0, weight - proposal[i]));
  const residualMass = residual.reduce((a, b) => a + b, 0);
  const greedy = weights => weights.indexOf(Math.max(...weights));
  const ordinaryGreedy = greedy(target);
  const proposedGreedy = greedy(proposal);
  const assistedGreedy = target[proposedGreedy] === Math.max(...target) ? proposedGreedy : greedy(target);
  assert.equal(assistedGreedy, ordinaryGreedy, 'greedy mismatch');
  const rng = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const sample = (weights, uniform) => {
    for (let i = 0; i < weights.length; i++) {
      if (uniform < weights[i]) return i;
      uniform -= weights[i];
    }
    assert.fail('distribution did not cover draw');
  };
  const runs = seeds.map(seed => {
    const draw = rng(seed);
    const ordinary = [0, 0, 0];
    const assisted = [0, 0, 0];
    let accepted = 0;
    for (let i = 0; i < drawsPerSeed; i++) {
      ordinary[sample(target, draw())]++;
      const proposed = sample(proposal, draw());
      const accept = draw() < Math.min(1, target[proposed] / proposal[proposed]);
      const correctionDraw = draw();
      if (accept) accepted++;
      assisted[accept ? proposed : sample(residual, correctionDraw * residualMass)]++;
    }
    for (const counts of [ordinary, assisted]) {
      assert.ok(counts.every((count, i) => Math.abs(count / drawsPerSeed - target[i]) <= tolerance), 'sampled frequencies out of tolerance');
    }
    return { seed, ordinary, assisted, accepted };
  });
  const attempts = seeds.length * drawsPerSeed;
  const accepted = runs.reduce((sum, run) => sum + run.accepted, 0);
  const rejected = attempts - accepted;
  const tickCosts = { direct: 5, propose: 1, verify: 3, correct: 2 };
  return { target, proposal, greedy: { ordinary: ordinaryGreedy, proposal: proposedGreedy, assisted: assistedGreedy },
    drawsPerSeed, tolerance, runs, proposalAcceptance: { accepted, attempts, rate: accepted / attempts },
    latency: { unit: 'simulated ticks per draw', tickCosts, ordinary: tickCosts.direct,
      assisted: tickCosts.propose + tickCosts.verify + tickCosts.correct * rejected / attempts } };
}

export function historicalRates(rows) {
  const unitSeconds = new Map([['s', 1], ['min', 60], ['ms', 0.001]]);
  const normalized = [];
  const excluded = [];
  for (const { id, count, duration, unit } of rows) {
    if (duration == null) {
      excluded.push({ id, reason: 'missing time denominator' });
      continue;
    }
    assert.ok(Number.isFinite(count) && count >= 0 && Number.isFinite(duration) && duration > 0 && unitSeconds.has(unit));
    normalized.push({ id, itemsPerSecond: count / (duration * unitSeconds.get(unit)) });
  }
  return { basis: 'items/s', normalized, excluded, headroom: { status: 'unknown', reason: 'no supported ceiling' } };
}

export function discrepancies(reference, others, threshold) {
  const fields = ['hardware', 'workload', 'split', 'metric', 'unit', 'timingBoundary'];
  const reports = others.map(candidate => {
    const conditionDifferences = fields.filter(field => !reference.conditions[field] || reference.conditions[field] !== candidate.conditions[field]);
    const value = candidate.value - reference.value;
    // Difference of declared bounds, not an inferred confidence interval.
    const interval = [candidate.bounds[0] - reference.bounds[1], candidate.bounds[1] - reference.bounds[0]];
    return { reference: reference.id, candidate: candidate.id, value, interval, conditionDifferences,
      status: conditionDifferences.length ? 'descriptive-confounded'
        : interval[0] > threshold || interval[1] < -threshold ? 'matched-material' : 'materiality-not-established',
      explanation: conditionDifferences.length ? 'condition differences block causal attribution' : 'cause not independently verified' };
  });
  return { unit: reference.conditions.unit, threshold, uncertainty: 'difference range from declared bounds', reports };
}

export function headroom(observed, ceilings) {
  return { observed, unit: 'items/s', gaps: ceilings.map(({ kind, limit, applicability }) => ({ kind, limit, applicability,
    gap: limit - observed })) };
}
