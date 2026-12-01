import assert from 'node:assert/strict';
import test from 'node:test';
import { constrainedEquation, polynomialFixture, derivativeFixture, seededExport, narrowedProofs, structuralAudit }
  from '../../skills/research-formal-evaluation/scripts/check-constrained-equation-and-derivative-narrowing.mjs';
import { checkAssumptionCounterexampleTrace }
  from '../../skills/research-formal-evaluation/scripts/check-assumption-counterexample-trace.mjs';

test('4707105b constrained equation preserves domain and rejects the squared-only root', () => {
  const { boundary, exact, numeric, tolerance } = constrainedEquation();
  assert.deepEqual(boundary, { x: 1, status: 'outside-domain' });
  assert.deepEqual(exact, [
    { x: 2, lhsNumerator: 1, rhsNumerator: -1, denominator: 1, status: 'extraneous' },
    { x: 5, lhsNumerator: 2, rhsNumerator: 2, denominator: 4, status: 'valid' },
  ]);
  assert.equal(tolerance, 1e-12);
  assert.deepEqual(numeric, [
    { x: 2, residual: 2, withinTolerance: false }, { x: 5, residual: 0, withinTolerance: true },
  ]);
});

test('919f95d8 polynomial gives exact real roots, empty integers and unsupported domains distinctly', () => {
  assert.deepEqual(polynomialFixture('R'), { status: 'solved', solutions: [
    { a: -1, d: 2, exactSubstitution: 0 }, { a: 1, d: 2, exactSubstitution: 0 },
  ] });
  assert.deepEqual(polynomialFixture('Z'), { status: 'empty', solutions: [] });
  assert.deepEqual(polynomialFixture('other'), { status: 'unsupported' });
});

test('c73569fa exact derivative agrees with finite differences and leaves the boundary undefined', () => {
  const { expression, boundary, rows, step, tolerance } = derivativeFixture();
  assert.equal(expression, '-2/(x-1)^2');
  assert.deepEqual(boundary, { x: 1, value: null, derivative: null });
  assert.equal(step, 1e-5);
  assert.equal(tolerance, 1e-8);
  assert.deepEqual(rows.map(({ x, exactDerivative }) => [x, exactDerivative]), [[-1, -0.5], [0, -2], [3, -0.5]]);
  for (const { x, exactDerivative, finiteDifference } of rows) {
    assert.ok(Math.abs(exactDerivative - finiteDifference) <= tolerance, `x=${x}`);
  }
});

test('dd394029 seeded export matches three valid points and does not fill the hole', () => {
  const { seed, k, target, substitutions, exported, originalValues } = seededExport();
  assert.deepEqual([seed, k, target], [7, 4, 7]);
  assert.deepEqual(substitutions, [
    { x: 3, numerator: -7, denominator: -1, status: 'valid' },
    { x: 4, numerator: 0, denominator: 0, status: 'excluded' },
  ]);
  assert.deepEqual(JSON.parse(exported), originalValues);
  assert.deepEqual(originalValues, [{ x: 0, value: 4 }, { x: 3, value: 7 }, { x: 5, value: 9 }, { x: 4, value: null }]);
});

test('8867da9d square monotonicity is narrowed to nonnegative reals', () => {
  const { monotonicity: { originalStatus, witness, coefficients } } = narrowedProofs();
  assert.equal(originalStatus, 'unproved-refuted');
  assert.deepEqual(witness, { a: -2, b: -1, ordered: true, squares: [4, 1] });
  assert.deepEqual(coefficients, [0, 0, 0, 0, 2, 1]); // 2uv + v², u=a>=0, v=b-a>=0.
});

test('960fac6c real self-bound is narrowed with a checked shifted identity', () => {
  const { selfBound: { originalStatus, witness, coefficients } } = narrowedProofs();
  assert.equal(originalStatus, 'unproved-refuted');
  assert.deepEqual(witness, { p: 1, q: 2, scaledLeft: 1, scaledRight: 2 });
  assert.deepEqual(coefficients, [0, 1, 0, 1, 0, 0]); // u + u², u=x-1>=0.
});

test('b4a6da65 original dependency is reopened while the guarded derivation survives', () => {
  const { rows, witness, premise, claims, unrelated } = checkAssumptionCounterexampleTrace();
  assert.deepEqual(witness, { x: -2, A: false, I: false, F: false, U: true });
  assert.equal(premise.after, 'failed');
  assert.deepEqual(claims.map(({ id, after }) => [id, after.status, after.reopenedBy, after.qualified.inputs,
    after.qualified.status]), [
    ['I', 'reopened', ['A'], [0, 1, 2], 'checked-on-guarded-inputs'],
    ['F', 'reopened', ['I'], [0, 1, 2], 'checked-on-guarded-inputs'],
  ]);
  for (const { x, I, F } of rows.filter(row => row.A)) {
    assert.ok(2 * x - x === x && x >= 0 && I);
    assert.ok(2 * x + 1 - x === x + 1 && x + 1 >= 0 && F);
  }
  assert.deepEqual(unrelated.before, unrelated.after);
});

test('16b47d07 order is preserved; equality collision and unresolved operations bar equivalence', () => {
  assert.deepEqual(structuralAudit(), {
    pairsChecked: 9, orderPreserved: true,
    equality: { status: 'not-reflected', witness: [0, 1], images: [0, 0] },
    operations: [
      { source: 'max', status: 'ambiguous', candidates: ['naturalJoin', 'rotatedJoin'],
        distinction: { inputs: [0, 2], targetResults: [2, 0] } },
      { source: 'cyclic successor', status: 'unknown', candidates: [] },
    ],
    equivalence: 'no-verdict',
  });
});
