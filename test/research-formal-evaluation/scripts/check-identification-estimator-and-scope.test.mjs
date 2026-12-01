import assert from 'node:assert/strict';
import test from 'node:test';
import {
  estimatorCase, identificationCase, rotationCase, scopedNegationCase,
} from '../../../skills/research-formal-evaluation/scripts/check-identification-estimator-and-scope.mjs';

// The checkout command in the skill asset also runs the existing exchange/game and toy receipt checks.
test('3a68a09d: same observable records imply an identified set, not a point', () => {
  const r = identificationCase();
  assert.equal(r.estimand, 'Mean binary outcome in the fixed five-record roster');
  assert.equal(r.failedAssumption, 'The missing-record mean equals the observed-record mean');
  assert.equal(r.missingProofStep, 'Replace the missing-record mean in the full mean by the observed mean');
  assert.equal(r.completions.length, 4);
  for (const row of r.completions) {
    assert.deepEqual(row.projected, [1, 0, 1, null, null]);
    assert.equal(row.equalObservedAndMissingMeans, false);
  }
  assert.deepEqual(r.completions.map(row => row.ones), [2, 3, 3, 4]);
  assert.deepEqual(r.compatibleNumerators, [2, 3, 4]);
  assert.deepEqual(r.bound, { lowerNumerator: 2, upperNumerator: 4, denominator: 5 });
  assert.equal(r.status, 'set-identified');
  assert.equal(r.point, null);
});

test('4ea95350: parameter-dependent same-statistic likelihood ratio and open limit variance', () => {
  const r = estimatorCase();
  assert.deepEqual(r.outcomes, [[1, 0], [0, 1]]);
  assert.deepEqual(r.statistic, [1, 1]);
  assert.deepEqual(r.rows, [
    { parameter: [1, 2], likelihoodNumerators: [3, 1], denominator: 8 },
    { parameter: [1, 3], likelihoodNumerators: [8, 2], denominator: 27 },
  ]);
  assert.equal(r.sufficiency, 'refuted-by-likelihood-ratio');
  assert.deepEqual(r.momentPrefixes.map(({ k, truncatedSecondMoment }) => [k, truncatedSecondMoment]),
    [[1, 3], [2, 6], [4, 12], [8, 24]]);
  assert.equal(r.momentEvidence, 'finite prefix checks, not proof of divergence or a limit law');
  assert.equal(r.rootNLimitVariance, 'open: finite-second-moment CLT not applicable');
});

test('192f596f: simulated expectation and derivative agree; flipped derivative fails alone', () => {
  const valid = rotationCase();
  assert.equal(valid.theta, Math.PI / 6);
  assert.equal(valid.tolerance, 1e-12);
  assert.ok(Math.abs(valid.expectation - Math.sqrt(3) / 2) <= valid.tolerance);
  assert.ok(Math.abs(valid.derivative + 1 / 2) <= valid.tolerance);
  assert.equal(valid.accepted, true);
  const flipped = rotationCase(-1);
  assert.equal(flipped.expectation, valid.expectation);
  assert.equal(flipped.derivative, -valid.derivative);
  assert.ok(flipped.errors.expectation <= flipped.tolerance);
  assert.ok(flipped.errors.derivative > flipped.tolerance);
  assert.equal(flipped.accepted, false);
});

test('a208e86e: negate the universal claim and reject witness-only deletion', () => {
  const r = scopedNegationCase();
  assert.equal(r.locator, 'doubling-bound/v1#I');
  assert.equal(r.negation, 'There exists x in D such that 2x < x');
  assert.deepEqual(r.witness, { x: -2, inDomain: true, lhs: -4, rhs: -2 });
  assert.ok(r.witness.lhs < r.witness.rhs);
  assert.deepEqual(r.deleteWitness, { rationale: 'remove only the exhibited witness', remainingFailures: [-1], status: 'rejected' });
  assert.deepEqual(r.guarded, { rule: 'x >= 0', justification: '2x - x = x', inputs: [0, 1, 2], failures: [], status: 'conditional only' });
});
