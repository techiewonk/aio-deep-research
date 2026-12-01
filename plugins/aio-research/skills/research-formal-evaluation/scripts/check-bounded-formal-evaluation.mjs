// Bounded synthetic checks. No external solver or backend is invoked.
export function challengeQueue(premises) {
  return premises.filter(p => p.support === 'untested').sort((a, b) =>
    Number(b.consequence === 'necessary') - Number(a.consequence === 'necessary'));
}

export function conflictReceipt(premise, candidates) {
  const satisfying = candidates.filter(({ precision, latency }) => precision >= 95 && latency <= 10);
  return {
    premise: premise.id,
    conflict: premise.support === 'contradicted' && satisfying.length > 0 ? 'resolved-in-fixture' : 'open',
    challenge: premise.challenge,
    satisfying: satisfying.map(({ id }) => id),
  };
}

export function chooseFalsifier(tests, maxError) {
  const capable = tests.filter(t => t.reachesBoundary && t.errorBound <= maxError);
  const chosen = capable.reduce((best, t) => !best || t.cost < best.cost ? t : best, null);
  return { chosen: chosen?.id ?? null,
    status: !chosen || !chosen.calibration ? 'untestable' : 'ready' };
}

export function thresholdVerdict({ calibrated, reachedBoundary, adequate, reading, errorBound }, limit) {
  if (!calibrated) return 'untestable';
  if (!reachedBoundary) return 'boundary-not-reached';
  if (!adequate || !Number.isFinite(reading) || !Number.isFinite(errorBound) || errorBound < 0) return 'inconclusive';
  if (reading - errorBound > limit) return 'refuted';
  if (reading + errorBound <= limit) return 'not-refuted';
  return 'inconclusive';
}

const sameEdge = (a, b) => a.id === b.id && a.from === b.from && a.to === b.to;
export function queueReceipt(messages, transitions) {
  const reachable = new Set(['draft']);
  for (let grew = true; grew;) {
    grew = false;
    for (const { from, to } of transitions) {
      if (reachable.has(from) && !reachable.has(to)) { reachable.add(to); grew = true; }
    }
  }
  // Check the queue invariant on all reachable transitions. Look only for a reachable waiting self-loop.
  const invariant = transitions.every(({ id, from, to }) => !reachable.has(from) ||
    to !== 'done' || (id === 'ack' && from === 'reviewed'));
  const idle = transitions.find(({ id, from, to }) => id === 'wait' &&
    from === 'reviewed' && from === to && reachable.has(from));
  const unmatched = messages.filter(m => transitions.filter(t => sameEdge(m, t)).length !== 1).map(m => m.id);
  const extra = transitions.filter(t => t.id !== 'wait' && !messages.some(m => sameEdge(m, t))).map(t => t.id);
  return { reachable: [...reachable].sort(), invariant, waitingCycle: idle ? [idle.from, idle.id, idle.to] : null,
    unmatched, extra, mapping: unmatched.length || extra.length ? 'rejected' : 'matched',
    implementationEquivalence: 'unproved' };
}

// Conjunctions over the toy variable set {a,b}. Budgets count candidate assignments, not clock time.
export function batchVerdicts(queries) {
  const literals = new Set(['a', '!a', 'b', '!b']);
  return queries.map(({ locator, clauses, budget }) => {
    const row = (verdict, checked, witness = null) => ({ locator, verdict, checked, witness });
    if (!Array.isArray(clauses) || !Array.from(clauses).every(l => literals.has(l)) ||
        !Number.isInteger(budget) || budget < 0) return row('malformed', 0);
    let checked = 0;
    for (const a of [false, true]) for (const b of [false, true]) {
      if (checked === budget) return row('timeout', checked);
      checked++;
      const values = { a, b };
      if (clauses.every(l => l[0] === '!' ? !values[l[1]] : values[l])) return row('SAT', checked, values);
    }
    return row('UNSAT', checked);
  });
}

export function diffusionPreflight({ diffusivity, dt, dx }) {
  if (![diffusivity, dt, dx].every(x => Number.isFinite(x) && x > 0)) return { status: 'incomplete', ratio: null };
  const ratio = diffusivity * dt / dx ** 2;
  if (!Number.isFinite(ratio)) return { status: 'incomplete', ratio: null };
  return { status: ratio <= 0.5 ? 'within-bound' : 'above-bound', ratio };
}

// Cramer's rule for two equations with integer coefficients. Preserve the common signed denominator.
export function exact2x2([[a, b, r], [c, d, s]]) {
  const denominator = a * d - b * c;
  if (denominator === 0n) return { status: 'singular', exact: null };
  const x = r * d - b * s;
  const y = a * s - r * c;
  const residualNumerators = [a * x + b * y - r * denominator, c * x + d * y - s * denominator];
  return { status: residualNumerators.every(n => n === 0n) ? 'unique-exact' : 'rejected',
    exact: { numerators: [x, y], denominator }, residualNumerators };
}

const tolerance = 1e-12;
export function densityReceipt({ p0, p1, coherence }, reference) {
  if (![p0, p1, coherence, reference].every(Number.isFinite)) return { status: 'incomplete' };
  const trace = p0 + p1;
  const smallestEigenvalue = (trace - Math.hypot(p0 - p1, 2 * coherence)) / 2;
  const referenceError = Math.abs(p1 - reference);
  return { trace, smallestEigenvalue, referenceError,
    status: Math.abs(trace - 1) > tolerance || smallestEigenvalue < -tolerance ? 'unphysical' :
      referenceError > tolerance ? 'nonconverged' : 'reference-match' };
}

// This fixture permits one H0, from |00>, then basis permutations (or permutations before H0).
// All nonzero amplitudes after H0 have magnitude 1/sqrt(2), so counts give exact probabilities in halves.
const permutations = { X1: basis => basis ^ 1, CX01: basis => basis ^ (basis >> 1) };
export function halfProbabilities(gates) {
  let support = [0];
  for (const gate of gates) {
    if (gate === 'H0' && support.length === 1) support = [support[0] & 1, (support[0] & 1) | 2];
    else if (Object.hasOwn(permutations, gate)) support = support.map(permutations[gate]);
    else throw new RangeError('Outside one-H0 fixture');
  }
  if (support.length !== 2) throw new RangeError('Fixture requires one H0');
  return [0, 1, 2, 3].map(basis => Number(support.includes(basis)));
}

export function cancelAdjacentCX(gates) {
  const result = [];
  for (const gate of gates) {
    if (gate === 'CX01' && result.at(-1) === gate) result.pop();
    else result.push(gate);
  }
  return result;
}

export function logicalDepth(gates) {
  const depth = [0, 0];
  for (const gate of gates) {
    if (gate === 'H0') depth[0]++;
    else if (gate === 'X1') depth[1]++;
    else if (gate === 'CX01') depth.fill(1 + Math.max(...depth));
    else throw new RangeError('Outside fixture gate set');
  }
  return Math.max(...depth);
}
