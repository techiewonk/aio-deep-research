import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-code-verification/', import.meta.url);
const checker = new URL('scripts/check-numerical-reference-and-identification.mjs', skill);
const asset = new URL('assets/numerical-reference-and-identification.md', skill);
const checkerSha = '45e4d5746888dfd8250d35082bd87a6575afbdae15d622b8279504b57820149b';
const sha = url => createHash('sha256').update(readFileSync(url)).digest('hex');
let output;
function receipt() {
  if (!output) {
    assert.equal(sha(checker), checkerSha);
    output = JSON.parse(execFileSync(process.execPath, [fileURLToPath(checker)], {
      encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024,
    }));
  }
  return output;
}
const maxAbs = values => Math.max(...values.map(Math.abs));
const close = (actual, expected, limit) => assert.ok(Math.abs(actual - expected) <= limit,
  `${actual} differs from ${expected} by more than ${limit}`);
const sumBigInt = values => values.reduce((a, b) => a + b, 0n);

// Independently solve the raw normal equations using exact integers, even at large offsets.
function exactFit(x, y, scale) {
  const X = x.map(v => BigInt(v * scale));
  const Y = y.map(v => BigInt(v));
  const n = BigInt(X.length);
  const sx = sumBigInt(X);
  const sy = sumBigInt(Y);
  const det = n * sumBigInt(X.map(v => v * v)) - sx * sx;
  assert.ok(det > 0n);
  const num = n * sumBigInt(X.map((v, i) => v * Y[i])) - sx * sy;
  const shift = (sy - n * Y[0]) * det - num * (sx - n * X[0]);
  const denom = n * det;
  const ss = sumBigInt(X.map((v, i) => (denom * (Y[i] - Y[0]) - shift - n * num * (v - X[0])) ** 2n));
  return [[BigInt(scale) * num, det], [shift, denom], [ss, denom ** 2n]];
}
const estimatorCases = [
  ['tied', [1, 1, 3, 3], [3, 5, 7, 9], 1, [[2n, 1n], [1n, 1n], [4n, 1n]]],
  ['nearly-singular', [16777216, 16777217, 16777218, 16777219].map(v => v / 16777216),
    [5, 5, 7, 11], 16777216, [[33554432n, 1n], [-1n, 1n], [4n, 1n]]],
  ['large-offset', [35184372088832, 35184372088833, 35184372088834, 35184372088835],
    [17592186044419, 17592186044423, 17592186044421, 17592186044429], 1, [[14n, 5n], [-1n, 5n], [84n, 5n]]],
];
function checkEstimatorCases() {
  const rows = receipt().regressions;
  assert.deepEqual(rows.map(r => r.name), estimatorCases.map(c => c[0]));
  for (const [i, [, x, y, scale, pinned]] of estimatorCases.entries()) {
    const row = rows[i];
    assert.deepEqual([row.x, row.y, row.tolerance], [x, y, 1e-8]);
    for (const [j, [num, denom]] of exactFit(x, y, scale).entries()) {
      assert.equal(num * pinned[j][1], pinned[j][0] * denom);
    }
    const expected = pinned.map(([num, denom]) => Number(num) / Number(denom));
    assert.deepEqual(row.reference, expected);
    assert.equal(row.clean.values.length, expected.length);
    const errors = row.clean.values.map((v, j) => Math.abs(v - expected[j]));
    assert.deepEqual(row.clean.errors, errors);
    assert.ok(maxAbs(errors) <= 1e-8);
    assert.equal(row.clean.status, 'within-tolerance');
  }
  const { clean, seeded } = rows[2];
  assert.deepEqual(seeded.values, [clean.values[0] + 0.01, ...clean.values.slice(1)]);
  const errors = seeded.values.map((v, j) => Math.abs(v - [2.8, -0.2, 16.8][j]));
  assert.deepEqual(seeded.errors, errors);
  assert.ok(maxAbs(errors) > 1e-8);
  assert.equal(seeded.status, 'out-of-tolerance');
}

function checkMethods() {
  const { optimizer, signal, integral } = receipt();
  assert.deepEqual(optimizer.map(r => [r.budget, r.iterations]), [[40, 29], [2, 2]]);
  for (const [i, run] of optimizer.entries()) {
    assert.deepEqual([run.bounds, run.widthTolerance], [[-1, 2], 1e-8]);
    const [lo, hi] = run.bracket;
    assert.ok(-1 <= lo && lo < 0.3 && 0.3 < hi && hi <= 2);
    assert.equal(hi - lo, 3 / 2 ** run.iterations);
    assert.equal(run.estimate, (lo + hi) / 2);
    const locationError = Math.abs(run.estimate - 3 / 10);
    const objectiveError = run.objective - 1;
    close(objectiveError, locationError ** 2, Number.EPSILON);
    if (i === 0) {
      assert.ok(hi - lo <= 1e-8 && locationError <= 5e-9 && objectiveError <= 1e-12);
      assert.equal(run.status, 'converged');
    } else {
      assert.deepEqual([lo, hi], [-1 / 4, 1 / 2]);
      assert.ok(hi - lo > 1e-8 && locationError > 5e-9 && objectiveError > 1e-12);
      assert.equal(run.status, 'nonconverged');
    }
  }
  assert.deepEqual([signal.fs, signal.frequency, signal.nyquist, signal.folded, signal.tolerance], [8, 5, 4, 3, 1e-12]);
  const s = Math.SQRT1_2;
  const cycle = [1, -s, 0, s, -1, s, 0, -s]; // exact cosine values up to rounding sqrt(1/2)
  for (const samples of [signal.observed, signal.comparison]) {
    assert.equal(samples.length, 16);
    samples.forEach((v, i) => close(v, cycle[i % 8], 1e-12));
  }
  assert.equal(signal.maxDifference, maxAbs(signal.observed.map((v, i) => v - signal.comparison[i])));
  assert.ok(signal.maxDifference <= 1e-12);
  assert.equal(signal.status, 'aliasing');

  assert.deepEqual([integral.panels, integral.tolerance], [16, 5e-6]);
  // Exact Simpson bias for this quartic follows by integrating the degree-four term on each pair of panels.
  close(integral.estimate, 2 / 5 + 4 / (15 * 16 ** 4), Number.EPSILON);
  assert.equal(integral.error, Math.abs(integral.estimate - 2 / 5));
  assert.ok(integral.error > 0 && integral.error <= 5e-6);
  assert.equal(integral.status, 'within-tolerance');
}

const matVec = (matrix, vector) => matrix.map(row => row.reduce((s, v, i) => s + v * vector[i], 0));
const subtract = (a, b) => a.map((v, i) => v - b[i]);
function checkKnownMoment() {
  const { target, matrix, known } = receipt().moments;
  assert.deepEqual([target, matrix], [[6, 2], [[1, 1], [1, -1]]]);
  assert.equal(matrix[0][0] * matrix[1][1] - matrix[0][1] * matrix[1][0], -2);
  assert.deepEqual(known.preciseParameters, [4, 2]);
  const residuals = subtract(matVec(matrix, known.preciseParameters), target);
  assert.deepEqual(residuals, [0, 0]); // squared-error objective achieves its unique lower bound of zero
  assert.deepEqual([known.solverSuccess, known.residualTolerance, known.residual, known.status, known.identified],
    [true, 1e-10, 0, 'verified', true]);
}
function checkBadMoment() {
  const { target, matrix, badCandidate, bad } = receipt().moments;
  assert.deepEqual([target, matrix, badCandidate], [[6, 2], [[1, 1], [1, -1]], [4, 3]]);
  const residual = maxAbs(subtract(matVec(matrix, badCandidate), target));
  assert.equal(residual, 1);
  assert.ok(residual > 1e-10);
  assert.deepEqual([bad.solverSuccess, bad.residualTolerance, bad.residual, bad.status, bad.preciseParameters],
    [true, 1e-10, residual, 'residual-failure', null]);
}
function checkRedundantMoment() {
  const { redundantMatrix, redundantTarget, witnesses, redundant } = receipt().moments;
  assert.deepEqual([redundantMatrix, redundantTarget, witnesses],
    [[[1, 1], [2, 2]], [6, 12], [[4, 2], [1, 5]]]);
  assert.deepEqual(matVec(redundantMatrix, subtract(witnesses[0], witnesses[1])), [0, 0]);
  assert.equal(redundant.length, 2);
  for (const [i, row] of redundant.entries()) {
    assert.deepEqual(matVec(redundantMatrix, witnesses[i]), redundantTarget);
    assert.deepEqual([row.solverSuccess, row.residualTolerance, row.residual, row.status, row.identified, row.preciseParameters],
      [true, 1e-10, 0, 'underidentified', false, null]);
  }
}

function stationaryChecks(row, [p, q]) {
  const next = matVec([[1 - p, q], [p, 1 - q]], row.distribution);
  const residual = maxAbs(subtract(next, row.distribution));
  const massError = Math.abs(row.distribution.reduce((s, v) => s + v, 0) - 1);
  assert.deepEqual([row.solverSuccess, row.residualTolerance, row.massTolerance], [true, 1e-10, 1e-12]);
  close(row.residual, residual, Number.EPSILON);
  assert.equal(row.massError, massError);
  return [residual, massError];
}
function checkBadEquilibrium() {
  const { rates, badResidual } = receipt().equilibrium;
  assert.deepEqual([rates, badResidual.distribution], [[1 / 4, 1 / 2], [1 / 2, 1 / 2]]);
  assert.deepEqual(stationaryChecks(badResidual, rates), [1 / 8, 0]);
  assert.equal(badResidual.status, 'residual-failure');
}

test('pins executable checker and bundled guide', () => {
  assert.equal(sha(checker), checkerSha);
  assert.equal(sha(asset), '16498a206df8d46f95fae60552ec0226b5ca721d117b66a0ae3ec6e944976a88');
});

test('original estimator: independent exact references for tied, nearly singular and offset data', checkEstimatorCases);
test('consolidated estimator: catches a seeded out-of-tolerance result with those same references', checkEstimatorCases);
test('original methods: bounded optimizer versus analytic minimum, above-Nyquist samples and analytic integral', checkMethods);
test('consolidated methods: distinct nonconvergence and aliasing flags alongside a passing integral', () => {
  const { optimizer, signal, integral } = receipt();
  assert.deepEqual([optimizer[1].status, signal.status, integral.status], ['nonconverged', 'aliasing', 'within-tolerance']);
  checkMethods();
});
test('original moments: unique known optimum and underidentified optimum with parameters withheld', () => {
  checkKnownMoment();
  checkRedundantMoment();
});
test('consolidated moments: reject claimed solver success with large residual and withhold precise parameters', () => {
  checkBadMoment();
  checkRedundantMoment();
});
test('original equilibrium: known stationary solution; independent rejection for residual and mass', () => {
  const { rates, known, badMass } = receipt().equilibrium;
  assert.deepEqual(known.distribution, [2 / 3, 1 / 3]);
  const [residual, massError] = stationaryChecks(known, rates);
  assert.ok(residual <= 1e-10 && massError <= 1e-12);
  assert.equal(known.status, 'verified');
  checkBadEquilibrium();
  assert.deepEqual(badMass.distribution, [1 / 2, 1 / 4]);
  assert.deepEqual(stationaryChecks(badMass, rates), [0, 1 / 4]);
  assert.equal(badMass.status, 'invalid-distribution');
});
test('consolidated equilibrium: false solver success and observationally equivalent rates withheld', () => {
  checkBadEquilibrium();
  const { inverse } = receipt().equilibrium;
  assert.deepEqual(inverse.witnesses, [[1 / 4, 1 / 2], [1 / 8, 1 / 4]]);
  assert.deepEqual(inverse.jacobian, [[2 / 3, -1 / 3], [0, 0]]);
  assert.deepEqual(matVec(inverse.jacobian, [1, 2]), [0, 0]);
  assert.equal(inverse.rank, 1);
  assert.equal(inverse.fits.length, 2);
  for (const [i, row] of inverse.fits.entries()) {
    assert.deepEqual(row.distribution, [2 / 3, 1 / 3]);
    const [residual, massError] = stationaryChecks(row, inverse.witnesses[i]);
    assert.ok(residual <= 1e-10 && massError <= 1e-12);
    assert.equal(row.status, 'verified');
  }
  assert.deepEqual([inverse.status, inverse.preciseParameters], ['underidentified', null]);
});
