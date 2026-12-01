import assert from 'node:assert/strict';
import test from 'node:test';
import {
  batchVerdicts, cancelAdjacentCX, challengeQueue, chooseFalsifier, conflictReceipt,
  densityReceipt, diffusionPreflight, exact2x2, halfProbabilities, logicalDepth,
  queueReceipt, thresholdVerdict,
} from '../../../skills/research-formal-evaluation/scripts/check-bounded-formal-evaluation.mjs';

const sampling = { id: 'fixed-sampling', origin: 'explicit', consequence: 'necessary', support: 'untested',
  challenge: 'Measure precision and latency under both schedules against the same targets' };
const transport = { id: 'transfer-of-error-bound', origin: 'inferred', consequence: 'necessary', support: 'untested',
  challenge: 'Evaluate the same error bound on a held-out target batch' };
const boundary = { id: 'rounding-boundary', origin: 'explicit', consequence: 'minor', support: 'documented',
  evidence: 'toy-spec/v1#inclusive-cutoff' };

test('separate premise provenance, consequence and support; retain a conditional conflict', () => {
  const minorUnknown = { ...boundary, id: 'unconfirmed-format', support: 'untested' };
  assert.deepEqual(challengeQueue([boundary, minorUnknown, transport, sampling]), [transport, sampling, minorUnknown]);
  assert.equal(transport.origin, 'inferred');
  assert.equal(challengeQueue([boundary, transport])[0].challenge, 'Evaluate the same error bound on a held-out target batch');
  assert.equal(boundary.evidence, 'toy-spec/v1#inclusive-cutoff');
  const fixed = [{ id: 'slow', precision: 96, latency: 13 }, { id: 'fast', precision: 91, latency: 8 }];
  const variable = { id: 'variable', precision: 95, latency: 10 };
  assert.deepEqual(conflictReceipt(sampling, fixed), { premise: 'fixed-sampling', conflict: 'open',
    challenge: sampling.challenge, satisfying: [] });
  assert.equal(conflictReceipt(sampling, [...fixed, variable]).conflict, 'open');
  assert.equal(conflictReceipt({ ...sampling, support: 'contradicted' }, fixed).conflict, 'open');
  assert.deepEqual(conflictReceipt({ ...sampling, support: 'contradicted' }, [...fixed, variable]),
    { premise: 'fixed-sampling', conflict: 'resolved-in-fixture', challenge: sampling.challenge, satisfying: ['variable'] });
  assert.equal(sampling.support, 'untested');
});

test('explain the omitted coordinate sum for two supplied lines; the numbers are only a check', () => {
  const supplied = ['y = A(x + z)', 'y = Ax + Az'];
  const explanation = { transcribed: [...supplied], A: [2, 3], x: [3, 1], z: [3, 1], y: [2, 1],
    step: 'sum_j A_ij (x_j + z_j) = sum_j A_ij x_j + sum_j A_ij z_j', exampleRole: 'check-only' };
  const A = [[1, 2, 3], [-1, 0, 4]], x = [1, 2, 0], z = [0, -1, 3];
  const plus = (u, v) => u.map((n, i) => n + v[i]);
  const mul = (m, v) => m.map(row => row.reduce((sum, n, j) => sum + n * v[j], 0));
  assert.deepEqual(explanation.transcribed, ['y = A(x + z)', 'y = Ax + Az']);
  assert.deepEqual([explanation.A, explanation.x, explanation.z, explanation.y],
    [[A.length, A[0].length], [x.length, 1], [z.length, 1], [mul(A, x).length, 1]]);
  assert.deepEqual(mul(A, plus(x, z)), [12, 11]);
  assert.deepEqual(plus(mul(A, x), mul(A, z)), [12, 11]);
  assert.equal(explanation.exampleRole, 'check-only');
});

test('estimator example does not close convergence or limit-variance obligations', () => {
  const receipt = { target: 'theta', estimator: 'sample mean + 1/n',
    obligations: [
      { type: 'convergence-in-probability', status: 'open', needs: 'A justified law of large numbers for the sampling dependence' },
      { type: 'second-moment', status: 'open', needs: 'A finite second moment and conditions giving the centered mean a limiting variance' },
    ], exampleRole: 'check-only' };
  const estimate = xs => xs.reduce((a, b) => a + b, 1) / xs.length;
  assert.equal(estimate([1, -1, 1, -1]), 0.25);
  // Same finite mean at every position under a symmetric common shock, but no concentration around zero.
  for (const n of [4, 16, 64]) {
    assert.ok([-1, 1].every(shock => Math.abs(estimate(Array(n).fill(shock))) > 0.5));
  }
  assert.deepEqual(receipt.obligations.map(o => [o.type, o.status]), [
    ['convergence-in-probability', 'open'], ['second-moment', 'open'],
  ]);
  assert.equal(receipt.exampleRole, 'check-only');
});

test('choose the least-cost decisive falsifier and gate outcomes on boundary and calibration', () => {
  const tests = [
    { id: 'cheap', cost: 1, errorBound: 2, reachesBoundary: true, calibration: true },
    { id: 'decisive', cost: 3, errorBound: 0.5, reachesBoundary: true, calibration: true },
  ];
  assert.deepEqual(chooseFalsifier(tests, 0.5), { chosen: 'decisive', status: 'ready' });
  assert.deepEqual(chooseFalsifier([tests[0], { ...tests[1], calibration: false }], 0.5),
    { chosen: 'decisive', status: 'untestable' });
  const observed = { calibrated: true, reachedBoundary: true, adequate: true, reading: 6, errorBound: 0.5 };
  assert.deepEqual([
    observed, { ...observed, reading: 4.5 }, { ...observed, reachedBoundary: false },
    { ...observed, adequate: false, reading: 4 }, { ...observed, calibrated: false }, { ...observed, reading: 5.5 },
  ].map(r => thresholdVerdict(r, 5)), [
    'refuted', 'not-refuted', 'boundary-not-reached', 'inconclusive', 'untestable', 'inconclusive',
  ]);
});

test('check the toy review queue mapping, reachable invariant and waiting counterexample', () => {
  const edge = (id, from, to) => ({ id, from, to });
  const messages = [edge('submit', 'draft', 'pending'), edge('review', 'pending', 'reviewed'),
    edge('ack', 'reviewed', 'done')];
  const wait = edge('wait', 'reviewed', 'reviewed');
  assert.deepEqual(queueReceipt(messages, [...messages, wait]), {
    reachable: ['done', 'draft', 'pending', 'reviewed'], invariant: true,
    waitingCycle: ['reviewed', 'wait', 'reviewed'], unmatched: [], extra: [], mapping: 'matched',
    implementationEquivalence: 'unproved',
  });
  const omitted = queueReceipt(messages, [...messages.slice(0, 2), wait]);
  assert.deepEqual(omitted.unmatched, ['ack']);
  assert.equal(omitted.mapping, 'rejected');
  assert.equal(omitted.reachable.includes('done'), false);
  const shortcut = queueReceipt(messages, [...messages, wait, edge('skip', 'draft', 'done')]);
  assert.deepEqual(shortcut.extra, ['skip']);
  assert.equal(shortcut.invariant, false);
  assert.equal(shortcut.implementationEquivalence, 'unproved');
});

test('four Boolean queries preserve exact local locators, order and distinct outcomes', () => {
  const queries = [
    { locator: 'toy-queries/v1#7', clauses: ['a', '!b'], budget: 4 },
    { locator: 'toy-queries/v1#2', clauses: ['a', '!a'], budget: 4 },
    { locator: 'toy-queries/v1#9', clauses: ['a', 'b'], budget: 2 },
    { locator: 'toy-queries/v1#1', clauses: ['other'], budget: 4 },
  ];
  assert.deepEqual(batchVerdicts(queries), [
    { locator: 'toy-queries/v1#7', verdict: 'SAT', checked: 3, witness: { a: true, b: false } },
    { locator: 'toy-queries/v1#2', verdict: 'UNSAT', checked: 4, witness: null },
    { locator: 'toy-queries/v1#9', verdict: 'timeout', checked: 2, witness: null },
    { locator: 'toy-queries/v1#1', verdict: 'malformed', checked: 0, witness: null },
  ]);
  assert.equal(batchVerdicts([{ ...queries[2], budget: 4 }])[0].verdict, 'SAT');
});

test('closed-form unitary population and dissipative trace, positivity and convergence controls', () => {
  const step = ([x, y]) => [(x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2];
  const [x, y] = step(step([1, 0]));
  const unitary = densityReceipt({ p0: x * x, p1: y * y, coherence: x * y }, 1);
  assert.equal(unitary.status, 'reference-match');
  const damp = (steps) => {
    let p1 = 1;
    for (let i = 0; i < steps; i++) p1 /= 2;
    return { p0: 1 - p1, p1, coherence: 0 };
  };
  assert.deepEqual(densityReceipt(damp(3), 1 / 8),
    { trace: 1, smallestEigenvalue: 1 / 8, referenceError: 0, status: 'reference-match' });
  assert.equal(densityReceipt(damp(48), 0).status, 'reference-match');
  assert.equal(densityReceipt(damp(3), 0).status, 'nonconverged');
  assert.equal(densityReceipt({ ...damp(3), p0: 1 }, 1 / 8).status, 'unphysical');
  const negative = densityReceipt({ p0: 0.875, p1: 0.125, coherence: 0.5 }, 1 / 8);
  assert.equal(negative.trace, 1);
  assert.ok(negative.smallestEigenvalue < 0);
  assert.equal(negative.status, 'unphysical');
});

test('diffusion preflight distinguishes limits from incomplete inputs', () => {
  const base = { diffusivity: 1, dx: 2 };
  assert.deepEqual([diffusionPreflight({ ...base, dt: 1 }), diffusionPreflight({ ...base, dt: 2 }),
    diffusionPreflight({ ...base, dt: 3 }), diffusionPreflight({ diffusivity: 1, dt: 1 })], [
    { status: 'within-bound', ratio: 0.25 }, { status: 'within-bound', ratio: 0.5 },
    { status: 'above-bound', ratio: 0.75 }, { status: 'incomplete', ratio: null },
  ]);
});

test('exact linear solve is checked by substitution; a singular system does not yield a unique solution', () => {
  const system = [[3n, 0n, 1n], [1n, 2n, 2n]];
  const result = exact2x2(system);
  assert.deepEqual(result, { status: 'unique-exact', exact: { numerators: [2n, 5n], denominator: 6n },
    residualNumerators: [0n, 0n] });
  assert.deepEqual(exact2x2([[1n, 2n, 2n], [2n, 4n, 4n]]), { status: 'singular', exact: null });
  const rounded = [0.333, 0.833];
  const numericResidual = system.map(([a, b, rhs]) => Number(a) * rounded[0] + Number(b) * rounded[1] - Number(rhs));
  assert.ok(numericResidual.every(r => r !== 0 && Math.abs(r) < 0.002));
});

test('two-qubit rewrite preserves exact probabilities in declared bit order, not swapped order', () => {
  const original = ['X1', 'H0', 'CX01', 'CX01'];
  const rewritten = cancelAdjacentCX(original);
  const expectedHalfNumerators = [0, 1, 0, 1]; // 00, 01, 10, 11 with q0 first.
  const after = halfProbabilities(rewritten);
  assert.deepEqual(rewritten, ['X1', 'H0']);
  assert.deepEqual([logicalDepth(original), logicalDepth(rewritten)], [3, 1]);
  assert.deepEqual(halfProbabilities(original), expectedHalfNumerators);
  assert.deepEqual(after, expectedHalfNumerators);
  assert.notDeepEqual([after[0], after[2], after[1], after[3]], expectedHalfNumerators);
});
