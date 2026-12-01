import { isDeepStrictEqual } from 'node:util';
import { checkAssumptionCounterexampleTrace } from './check-assumption-counterexample-trace.mjs';

export function firstOrderRecord() {
  // epsilon = k/100; all comparison values below are in ten-thousandths.
  const denominator = 10_000;
  const bound = 100;
  const samples = [-11, -10, -5, 0, 5, 10, 11].map(k => {
    const exact = (100 + k) ** 2;
    const linear = denominator + 200 * k;
    const error = exact - linear;
    return { k, exact, linear, error, inRange: Math.abs(k) <= 10, withinBound: error <= bound };
  });
  return {
    quantity: 'Q(ε) = (1 + ε)²',
    assumption: '|ε| ≤ 1/10 for the approximation and interpretation',
    steps: [
      { status: 'exact', relation: 'Q(ε) = 1 + 2ε + ε²', range: 'all real ε' },
      { status: 'conditional', relation: '0 ≤ ε² ≤ 1/100', range: '|ε| ≤ 1/10' },
      { status: 'approximate', relation: 'Q(ε) ≈ 1 + 2ε; absolute error ≤ 1/100', range: '|ε| ≤ 1/10' },
      { status: 'interpretive', relation: 'Near the baseline Q(0) = 1, the leading change is twice ε, not the exact change.', range: '|ε| ≤ 1/10' },
    ],
    denominator, bound, samples,
  };
}

export function toyReceiptTriage() {
  const first = { eq: [[2, 3], [5]] };
  const second = { eq: [[1, 2], [3]] };
  const intended = { and: [first, second] };
  const complete = { kind: 'pair', parts: [{ kind: 'refl' }, { kind: 'refl' }] };
  const transitivelyAdmitted = { kind: 'pair', parts: [{ kind: 'refl' }, { kind: 'ref', name: 'helper' }] };
  const builds = [
    { id: 'clean', outcome: 'synthetic-success', exported: intended, proof: complete },
    { id: 'weakened', outcome: 'synthetic-success', exported: first, proof: { kind: 'refl' } },
    { id: 'transitive', outcome: 'synthetic-success', exported: intended, proof: transitivelyAdmitted,
      helpers: { helper: { kind: 'ref', name: 'inner' }, inner: { kind: 'admit' } } },
    { id: 'timeout', outcome: 'synthetic-timeout', exported: null, proof: null },
    { id: 'placeholder', outcome: 'synthetic-success', exported: intended, proof: { kind: 'admit' } },
    { id: 'wrong-arithmetic', outcome: 'synthetic-success', exported: { eq: [[2, 3], [6]] }, proof: { kind: 'refl' } },
  ];
  return builds.map(({ id, outcome, exported, proof, helpers = {} }) => {
    const inventory = new Set();
    const placeholderPaths = [];
    const sum = xs => xs.reduce((total, x) => total + x, 0);
    // Tiny local checker: conjunction introduction and equality by normalizing literal sums.
    function check(node, goal, path = []) {
      if (node?.kind === 'admit') {
        inventory.add('toy.admitted');
        placeholderPaths.push(path);
        return false;
      }
      if (node?.kind === 'ref' && Object.hasOwn(helpers, node.name) && !path.includes(node.name)) {
        return check(helpers[node.name], goal, [...path, node.name]);
      }
      if (node?.kind === 'pair' && goal.and) {
        return goal.and.map((part, i) => check(node.parts[i], part, path)).every(Boolean);
      }
      return node?.kind === 'refl' && !!goal.eq && sum(goal.eq[0]) === sum(goal.eq[1]);
    }
    const statementMatches = exported ? isDeepStrictEqual(exported, intended) : null;
    const proofChecks = exported ? check(proof, exported) : null;
    const assessment = outcome === 'synthetic-timeout' ? 'unresolved-timeout'
      : inventory.size ? 'prohibited-placeholder'
      : !proofChecks ? 'invalid-local-proof'
      : !statementMatches ? 'statement-mismatch' : 'checked-in-local-model';
    return { id, outcome, intended, exported, statementMatches, proofChecks,
      toyInventory: exported ? [...inventory] : null, placeholderPaths, assessment, formalReceipt: null };
  });
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

const attempts = freeze([
  { id: 'attempt-1', disposition: 'abandoned', entries: [
    { id: 'old-guard', state: 'superseded', claim: 'All x in D are nonnegative' },
    { id: 'old-bound', state: 'abandoned', claim: '2x >= x on D', dependsOn: ['old-guard'] },
  ] },
  { id: 'attempt-2', disposition: 'resumed', entries: [
    { id: 'square', state: 'locally-checkable', claim: 'x² >= 0 on D' },
    { id: 'note', state: 'unaudited', claim: 'The adjusted bound holds on D' },
  ] },
]);

export function proofContinuation() {
  const trace = checkAssumptionCounterexampleTrace();
  // Dependencies precede consumers. The only assumption here is the pinned finite D.
  const eligible = new Set(trace.rows.every(({ U }) => U) ? ['square'] : []);
  const obligations = [
    { id: 'square-step', claim: 'Retain x² >= 0 on D', requires: [], candidates: ['square'] },
    { id: 'repair-guard', claim: 'Resolve the sign premise over admitted D or replace it', requires: [], candidates: ['old-guard'] },
    { id: 'repair-bound', claim: 'Justify an adjusted bound over admitted D', requires: ['repair-guard'], candidates: ['note'] },
  ];
  const checked = new Set();
  const audit = obligations.map(({ requires, candidates, ...goal }) => {
    const unmet = requires.filter(id => !checked.has(id));
    const usable = candidates.filter(id => eligible.has(id));
    const status = !unmet.length && usable.length ? 'checked-on-D' : 'open';
    if (status === 'checked-on-D') checked.add(goal.id);
    return { ...goal, requires, candidates, unmet, usable, status };
  });
  const open = audit.filter(goal => goal.status === 'open');
  const frontier = open.filter(goal => !goal.unmet.length);
  return freeze({
    domain: trace.fixture.domain, attempts, audit,
    checks: {
      square: { status: eligible.has('square') ? 'checked-on-D' : 'failed', rows: trace.rows.map(({ x, U }) => [x, U]) },
      'old-guard': { status: 'superseded', failures: trace.premise.failures },
      note: { status: 'unaudited' },
    },
    handoff: {
      open: open.map(goal => goal.id), smallest: frontier.length === 1 ? frontier[0].id : null,
      next: 'On paper, find and justify a replacement for the sign premise; then revisit the adjusted bound.',
      externalActions: [],
    },
  });
}

export function checkedDerivation() {
  // Dimension vectors are powers of length and time.
  const velocity = [1, -1], acceleration = [1, -2], time = [0, 1];
  const product = (a, b) => a.map((power, i) => power + b[i]);
  const compatible = d => d.every((power, i) => power === velocity[i]);
  const v = (v0, a, t) => v0 + a * t;
  const definitions = [['w', 'parameter'], ['x', 'fixed input'], ['y', 'fixed response'], ['w', 'residual']];
  const conflicts = [...new Set(definitions.filter(([name, role], i) =>
    definitions.slice(0, i).some(([prior, meaning]) => prior === name && meaning !== role)).map(([name]) => name))];
  const h = 1e-4;
  const gradientChecks = [[1, 2, 3], [2, -3, 0], [0.5, 4, 1]].map(([w, x, y]) => {
    const loss = p => (x * p - y) ** 2 / 2;
    const residual = x * w - y;
    const corrected = x * residual;
    const seeded = -corrected;
    const finiteDifference = (loss(w + h) - loss(w - h)) / (2 * h);
    return { w, x, y, seeded, corrected, finiteDifference,
      seededMatches: Math.abs(seeded - finiteDifference) < 1e-8,
      correctedMatches: Math.abs(corrected - finiteDifference) < 1e-8 };
  });
  return {
    motion: {
      assumptions: 'Constant a, with v(0) = v0 and elapsed time t.',
      steps: ['dv/dt = a by definition', 'Integrate the constant a from 0 to t: v(t) − v0 = at'],
      discarded: { sum: 'v0 + a', termDimension: acceleration, compatible: compatible(acceleration) },
      corrected: { sum: 'v0 + at', termDimension: product(acceleration, time), compatible: compatible(product(acceleration, time)) },
      zeroAcceleration: {
        limit: 'lim(a → 0) v(t) = v0 for fixed finite t',
        justification: 'The only a-dependent term, at, tends to zero.',
        expected: 'v0', v0: 3, t: 4, observed: v(3, 0, 4),
      },
    },
    leastSquares: {
      seededDefinitions: definitions, conflicts,
      stableDefinitions: { w: 'parameter', x: 'fixed input', y: 'fixed response', r: 'residual xw − y', J: 'r²/2' },
      steps: ['dr/dw = x with x and y fixed', 'dJ/dr = r', 'By the chain rule, dJ/dw = xr, not −xr'],
      h, tolerance: 1e-8, gradientChecks, evidence: 'numerical consistency check, not proof',
    },
  };
}
