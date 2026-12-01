import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAssumptionCounterexampleTrace } from '../../skills/research-formal-evaluation/scripts/check-assumption-counterexample-trace.mjs';

const formal = 'F-5c2d675abda8511e';
const trace = checkAssumptionCounterexampleTrace();
const steps = [1, 2, 3, 4, 5, 6].flatMap(i => [2 ** -i, -(2 ** -i)]);

test(`${formal} 33941093: substitution, rearrangement, blocked limit, guarded proof`, () => {
  assert.equal(trace.witness.x, -2);
  const jump = h => Number(h !== 0);
  const affine = h => 2 + 3 * h; // satisfies the weaker theorem's local bound with L=3
  const quotient = (f, h) => (h * f(h) + h * h) / h;
  for (const h of steps) {
    assert.equal(quotient(jump, h), 1 + h);
    assert.ok(Math.abs(quotient(jump, h) - jump(0)) >= 1 / 2);
    assert.equal(Math.abs(quotient(affine, h) - (affine(h) + h)), 0); // ignore signed zero
    assert.ok(Math.abs(quotient(affine, h) - affine(0)) <= 4 * Math.abs(h));
  }
});

function checkNonzeroAndZeroObligation() {
  const residual = (p, y) => p * y - (p + p * p);
  for (const p of steps) {
    const y = 1 + p;
    assert.equal(residual(p, y), 0);
    assert.notEqual(residual(p, y + 1), 0);
    if (Math.abs(p) <= 1 / 16) assert.ok(Math.abs(y - 1) <= 1 / 16);
  }
  assert.ok(Math.abs((1 + 1 / 8) - 1) > 1 / 16);
  // Competing values both satisfy the original equation at zero.
  assert.equal(residual(0, 0), 0);
  assert.equal(residual(0, 1), 0);
}

test(`${formal} 6ce29e8f: nonzero derivation, exact tolerance, unresolved zero`, checkNonzeroAndZeroObligation);

test(`${formal} 75707f85: relax monotonicity and retain dependency branches`, () => {
  for (const { x, A, I, F, U } of trace.rows) {
    const [a, b, c] = [0, x, 2 * x]; // same starting point and recurrence in both models
    assert.equal(A, a <= b && b <= c);
    assert.ok(b - a >= -2 && c - b >= -2);
    assert.equal(I, c >= b);
    assert.equal(F, c + 1 >= b);
    assert.equal(U, (b - a) ** 2 >= 0);
  }
  assert.deepEqual(trace.claims.map(({ after }) => [after.reopenedBy, after.failures]), [
    [['A'], [-2, -1]], [['I'], [-2]],
  ]);
  assert.deepEqual(trace.unrelated.after, trace.unrelated.before);
  checkNonzeroAndZeroObligation();
});

test(`${formal} 781486e7: same fair marginals, changed joint prediction`, () => {
  const laws = [0, 1 / 2].map(r => [1, -1].flatMap(x => [1, -1].map(y => ({
    x, y, weight: (1 + r * x * y) / 4,
  }))));
  assert.deepEqual(laws.map(law => law.map(({ weight }) => weight)), [
    [1 / 4, 1 / 4, 1 / 4, 1 / 4], [3 / 8, 1 / 8, 1 / 8, 3 / 8],
  ]);
  const mass = (law, predicate) => law.filter(predicate).reduce((sum, row) => sum + row.weight, 0);
  for (const law of laws) {
    assert.equal(mass(law, () => true), 1);
    assert.equal(mass(law, ({ x }) => x === 1), 1 / 2);
    assert.equal(mass(law, ({ y }) => y === 1), 1 / 2);
  }
  assert.deepEqual(laws.map(law => mass(law, ({ x, y }) => x === y)), [1 / 2, 3 / 4]);
  checkNonzeroAndZeroObligation();
});

const quantum = 'F-6a472c1cad5115d7';
const reference = [['H', 0], ['X', 1]];
const rewritten = [['H', 0], ['X', 1], ['H', 0], ['H', 0]];
const changed = [['H', 0]];

// Fixed two-qubit real-amplitude enumeration. Store integer numerators and
// a shared squared denominator to avoid floating-point comparisons of sqrt(2).
function enumerate(gates) {
  let amplitudes = [1, 0, 0, 0];
  let denominator = 1;
  for (const [gate, qubit] of gates) {
    const bit = 2 ** qubit;
    if (gate === 'X') amplitudes = amplitudes.map((_, i) => amplitudes[i ^ bit]);
    else if (gate === 'H') {
      amplitudes = amplitudes.map((_, i) => {
        const low = i & ~bit;
        return amplitudes[low] + (i & bit ? -1 : 1) * amplitudes[low | bit];
      });
      denominator *= 2;
    } else assert.fail(`Unexpected toy gate ${gate}`);
  }
  const probabilities = amplitudes.map(a => a * a / denominator);
  assert.equal(probabilities.reduce((a, b) => a + b), 1);
  return {
    comparison: { qubits: 2, input: '00', measurement: 'Z', order: 'q1q0', shots: 8 },
    logicalGates: gates.length,
    probabilities,
  };
}

function sample({ probabilities, comparison }, seed, noise) {
  let state = seed;
  const cdf = probabilities.map((_, i) => probabilities.slice(0, i + 1).reduce((a, b) => a + b));
  const counts = [0, 0, 0, 0];
  for (let shot = 0; shot < comparison.shots; shot++) {
    state = (5 * state + 1) % 16;
    const outcome = cdf.findIndex(mass => state / 16 < mass);
    // Deliberately toy noise: on two PRNG states toggle the displayed q1 bit.
    counts[outcome ^ (noise && state < 2 ? 2 : 0)]++;
  }
  return counts;
}

function hardwareStatus(record) {
  const missing = ['backend', 'calibrationId'].filter(key => !record[key]);
  return { status: 'unverified', missing }; // structural check, not attestation
}

test(`${quantum} 60ecd586: seeded replay, changed circuit and missing hardware metadata`, () => {
  const ideal = enumerate(reference);
  const different = enumerate(changed);
  assert.deepEqual(sample(ideal, 3, false), [0, 0, 4, 4]);
  const noisy = sample(ideal, 3, true);
  assert.deepEqual(noisy, [2, 0, 2, 4]);
  assert.deepEqual(sample(ideal, 3, true), noisy);
  assert.deepEqual(sample(ideal, 4, true), [2, 0, 3, 3]);
  assert.notDeepEqual(different.probabilities, ideal.probabilities);
  assert.deepEqual(sample(different, 3, true), [2, 4, 2, 0]);
  assert.deepEqual(hardwareStatus({ counts: noisy }), { status: 'unverified', missing: ['backend', 'calibrationId'] });
  assert.equal(hardwareStatus({ backend: 'toy', calibrationId: 'declared', counts: noisy }).status, 'unverified');
});

test(`${quantum} c4fec89b: exact rewrite equivalence and resource comparability`, () => {
  const before = enumerate(reference);
  const after = enumerate(rewritten);
  // Independently, H splits 00 into 00 and 01, and X on q1 sends these to 10 and 11.
  const classical = [0, 0, 0, 0];
  for (const branch of [0, 1]) classical[2 + branch] += 1 / 2;
  assert.deepEqual(before.probabilities, classical);
  assert.deepEqual(after.probabilities, classical);
  assert.deepEqual(before.comparison, after.comparison);
  assert.deepEqual([before.logicalGates, after.logicalGates], [2, 4]);
  assert.deepEqual(sample(before, 3, false), [0, 0, 4, 4]);
  assert.deepEqual(sample(after, 3, false), [0, 0, 4, 4]);
  const swapped = { ...after, comparison: { ...after.comparison, order: 'q0q1' },
    probabilities: [0, 2, 1, 3].map(i => after.probabilities[i]) };
  assert.notDeepEqual(swapped.comparison, before.comparison);
  assert.deepEqual(swapped.probabilities, [0, 1 / 2, 0, 1 / 2]);
  assert.notDeepEqual(swapped.probabilities, classical);
});

test(`${quantum} 09bf1683: preserve counterexample and check corrected theorem`, () => {
  const { x } = trace.witness;
  assert.equal(x, -2);
  assert.ok(2 * x + 1 < x);
  for (const { x, I, F } of trace.rows) {
    assert.equal(2 * x - x, x);
    assert.equal(I, x >= 0);
    assert.equal(2 * x + 1 - x, x + 1);
    assert.equal(F, x >= -1);
  }
  checkNonzeroAndZeroObligation();
});

test(`${quantum} 2ad63574: reject a forced interpretation of a nonzero identity`, () => {
  checkNonzeroAndZeroObligation();
  const piecewise = p => p === 0 ? 7 : 1 + p;
  for (const p of [...steps, 0]) assert.equal(p * piecewise(p), p + p * p);
  assert.notEqual(piecewise(0), 1);
});
