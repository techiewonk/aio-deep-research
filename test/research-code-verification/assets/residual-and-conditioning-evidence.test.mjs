import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const asset = new URL('../../../skills/research-code-verification/assets/residual-and-conditioning-evidence.md', import.meta.url);
const pins = {
  'sum-fixture': '06eb13458ae3675472cbfd7f4aec1f2d2558216e9e77fc9027524269a099033a',
  'sparse-fixture': '51a6a4e6016f7d140fcefeaff4ea3758d632194fbc092e7569b1200ef2c8927b',
  'rank-fixture': '0761b078fe0202cc5fd11946f8b0a9f5e6058b014e134f66979527a9b4f0f6ae',
};
const evidence = readFileSync(asset);
assert.ok(evidence.length <= 8192, 'bounded asset');
// Latin-1 offers a byte-for-byte view for finding the LF-delimited payloads.
const fixtures = Object.fromEntries(Object.entries(pins).map(([label, expected]) => {
  const blocks = [...evidence.toString('latin1').matchAll(new RegExp(`^\x60{3}${label}\n([^\r\n]+\n)\x60{3}$`, 'gm'))];
  assert.equal(blocks.length, 1, `expected one ${label} block`);
  const bytes = Buffer.from(blocks[0][1], 'latin1');
  assert.ok(bytes.length <= 512 && bytes.subarray(0, -1).every(c => c >= 32 && c <= 126));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, `${label}: changed exact bytes`);
  return [label, JSON.parse(bytes.toString('ascii'))];
}));

const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const scale = (s, a) => a.map(v => s * v);
const dot = (a, b) => a.reduce((acc, v, i) => acc + v * b[i], 0);
const norm = a => Math.hypot(...a);
const close = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const vectorClose = (a, b) => { assert.equal(a.length, b.length); a.forEach((v, i) => close(v, b[i])); };

function sums() {
  return Object.fromEntries(Object.entries(fixtures['sum-fixture']).map(([name, terms]) => {
    const exact = terms.reduce((s, token) => s + BigInt(token), 0n);
    const observed = terms.reduce((s, token) => s + Number(token), 0);
    // Subtract as integers too; convert only the bounded scale and difference.
    const difference = BigInt(observed) - exact;
    const error = Math.abs(Number(difference));
    const tolerance = 8 * Number.EPSILON * Math.max(1, Math.abs(Number(exact)));
    return [name, { observed, exact: exact.toString(), error, tolerance, flagged: error > tolerance }];
  }));
}

test('c5f97741465b original: benign and adjacent binary64 cancellation boundary', t => {
  const records = sums();
  assert.deepEqual(Object.values(records).map(({ observed, exact }) => [observed, exact]), [[3, '3'], [1, '1'], [0, '1']]);
  assert.equal(records.benign.tolerance, 3 * records.atBoundary.tolerance);
  assert.ok(records.belowBoundary.error <= records.belowBoundary.tolerance);
  assert.ok(records.atBoundary.error > records.atBoundary.tolerance);
  t.diagnostic(JSON.stringify(records));
});

test('c5f97741465b consolidated: report the above-tolerance high-precision mismatch only', () => {
  const records = sums();
  assert.deepEqual(Object.keys(records).filter(key => records[key].flagged), ['atBoundary']);
  assert.equal(records.atBoundary.error, 1);
});

function sparseSystem(near) {
  const { entries, controlLast, nearLastDenominator, x, direction } = fixtures['sparse-fixture'];
  const last = near ? 1 / nearLastDenominator : controlLast;
  const coordinates = [...entries, [3, 3, last]];
  const apply = v => {
    const result = [0, 0, 0, 0];
    for (const [i, j, value] of coordinates) result[i] += value * v[j];
    return result;
  };
  const diagonal = coordinates.filter(([i, j]) => i === j).map(([, , value]) => value);
  const b = apply(x);
  const relativeResidual = candidate => norm(sub(apply(candidate), b)) / norm(b);
  // The complete spectrum comes from four explicitly verified eigenpairs.
  const eigenpairs = [[1, [1, -1, 0, 0]], [3, [1, 1, 0, 0]], [4, [0, 0, 1, 0]], [last, direction]];
  for (const [eigenvalue, v] of eigenpairs) assert.deepEqual(apply(v), scale(eigenvalue, v));
  const spectrum = eigenpairs.map(([eigenvalue]) => eigenvalue);
  const condition = Math.max(...spectrum) / Math.min(...spectrum);
  return { apply, diagonal, b, x, direction, condition, relativeResidual };
}

function perturbation(system) {
  const { apply, b, x, direction, condition, relativeResidual } = system;
  const candidate = add(x, direction);
  const deltaB = apply(direction);
  assert.deepEqual(apply(candidate), add(b, deltaB), 'candidate exactly solves the perturbed system');
  assert.deepEqual(sub(apply(candidate), b), deltaB);
  const residual = relativeResidual(candidate);
  const sensitivity = norm(sub(candidate, x)) / norm(x);
  return { residual, sensitivity, amplification: sensitivity / residual, condition };
}

test('3c765a163120 original: measure residual and RHS sensitivity separately', t => {
  const control = perturbation(sparseSystem(false));
  const near = perturbation(sparseSystem(true));
  assert.equal(control.condition, 8);
  assert.equal(near.condition, 2 ** 32);
  close(control.residual, 8 / Math.sqrt(121));
  close(near.residual / (2 ** -30 / Math.hypot(4, 5, 4, 2 ** -30)), 1);
  close(control.sensitivity, 1 / Math.sqrt(7));
  close(near.sensitivity, control.sensitivity);
  assert.ok(control.amplification < 1 && near.amplification > 1e9);
  t.diagnostic(JSON.stringify({ control, near }));
});

test('3c765a163120, c8834c0648d3, 95a5ee00114a, 21890c585a56 consolidated: reject unsafe sensitivity despite small residual', () => {
  const control = perturbation(sparseSystem(false));
  const near = perturbation(sparseSystem(true));
  assert.ok(control.residual > 0.7 && control.amplification < 1);
  assert.ok(near.residual < 1e-9 && near.sensitivity > 0.37 && near.amplification > 1e9);
});

// Fixed four-update trace, not a general solver API. Stop using the original
// system's true residual, not the recurrence or preconditioned residual.
function cgTrace({ apply, diagonal, b, relativeResidual }, jacobi) {
  const precondition = r => jacobi ? r.map((v, i) => v / diagonal[i]) : r;
  let x = [0, 0, 0, 0];
  let r = b;
  let p = precondition(r);
  let rz = dot(r, p);
  const residuals = [relativeResidual(x)];
  for (let step = 0; step < 4; step++) {
    const ap = apply(p);
    const curvature = dot(p, ap);
    assert.ok(Number.isFinite(curvature) && curvature > 0);
    const alpha = rz / curvature;
    x = add(x, scale(alpha, p));
    const residual = relativeResidual(x);
    residuals.push(residual);
    if (residual <= 1e-12) break;
    r = sub(r, scale(alpha, ap));
    const z = precondition(r);
    const next = dot(r, z);
    p = add(z, scale(next / rz, p));
    rz = next;
  }
  return residuals;
}

test('c8834c0648d3 original: sparse Jacobi control and near-singular refusal', t => {
  const control = sparseSystem(false);
  const scaleByJacobiRoot = v => v.map((value, i) => value / Math.sqrt(control.diagonal[i]));
  const scaledApply = v => scaleByJacobiRoot(control.apply(scaleByJacobiRoot(v)));
  const scaledEigenpairs = [[0.5, [1, -1, 0, 0]], [1.5, [1, 1, 0, 0]], [1, [0, 0, 1, 0]], [1, [0, 0, 0, 1]]];
  for (const [eigenvalue, v] of scaledEigenpairs) vectorClose(scaledApply(v), scale(eigenvalue, v));
  const scaledSpectrum = scaledEigenpairs.map(([eigenvalue]) => eigenvalue);
  const scaledCondition = Math.max(...scaledSpectrum) / Math.min(...scaledSpectrum);
  assert.deepEqual([control.condition, scaledCondition], [8, 3]);
  const plain = cgTrace(control, false);
  const jacobi = cgTrace(control, true);
  assert.deepEqual([plain.length - 1, jacobi.length - 1], [4, 3]);
  for (const trace of [plain, jacobi]) {
    assert.ok(trace.at(-2) > 1e-12 && trace.at(-1) <= 1e-12);
  }
  const near = sparseSystem(true);
  const nearJacobi = cgTrace(near, true);
  assert.ok(nearJacobi.at(-1) <= 1e-12);
  const diagnostic = (residual, { condition }) => ({ residualPass: residual <= 1e-9, conditionPass: condition <= 1e6 });
  const controlGate = diagnostic(jacobi.at(-1), control);
  const nearGate = diagnostic(nearJacobi.at(-1), near);
  const accepted = ({ residualPass, conditionPass }) => residualPass && conditionPass;
  assert.equal(accepted(controlGate), true);
  assert.deepEqual(nearGate, { residualPass: true, conditionPass: false });
  assert.equal(accepted(nearGate), false);
  t.diagnostic(JSON.stringify({ plain, jacobi, nearJacobi, scaledCondition, controlGate, nearGate }));
});

const rankTolerance = 1e-12;
const { columns, b: rankB } = fixtures['rank-fixture'];
const combine = x => columns.reduce((out, col, i) => add(out, scale(x[i], col)), [0, 0, 0]);
const nullDirection = [1, -1, 0];

function duplicateQR() {
  // Modified Gram-Schmidt in fixture order; back-substitute on retained columns only.
  const q = [];
  const kept = [];
  const diagonal = columns.map((column, j) => {
    let v = column;
    for (const u of q) v = sub(v, scale(dot(u, v), u));
    const magnitude = norm(v);
    if (magnitude > rankTolerance) { q.push(scale(1 / magnitude, v)); kept.push(j); }
    return magnitude;
  });
  const x = [0, 0, 0];
  for (let i = kept.length - 1; i >= 0; i--) {
    const j = kept[i];
    x[j] = dot(q[i], sub(rankB, combine(x))) / diagonal[j];
  }
  return { rank: kept.length, x, diagonal };
}

function duplicateSVD() {
  // Exact fixture right directions: normalized duplicate sum, third coordinate,
  // and normalized duplicate difference. Form left vectors from A*v/sigma.
  const right = [[1, 1, 0], [0, 0, 1], nullDirection].map(v => scale(1 / norm(v), v));
  const images = right.map(combine);
  const singularValues = images.map(norm);
  const rank = singularValues.filter(s => s > rankTolerance).length;
  let x = [0, 0, 0];
  const left = [];
  for (const [i, sigma] of singularValues.entries()) {
    if (sigma <= rankTolerance) continue;
    const u = scale(1 / sigma, images[i]);
    left.push(u);
    x = add(x, scale(dot(u, rankB) / sigma, right[i]));
  }
  for (const basis of [right, left]) basis.forEach((v, i) => basis.forEach((w, j) => close(dot(v, w), Number(i === j))));
  return { rank, x, singularValues };
}

function leastSquaresProof(x) {
  const fitted = combine(x);
  const residual = sub(fitted, rankB);
  vectorClose(fitted, [5, 1, 4]);
  vectorClose(residual, [-1, 1, 1]);
  close(norm(residual), Math.sqrt(3));
  vectorClose(columns.map(column => dot(column, residual)), [0, 0, 0]);
  return { fitted, residual, residualNorm: norm(residual), normSquared: dot(x, x) };
}

test('95a5ee00114a original: rank-deficient SVD pseudoinverse is minimum norm', t => {
  const svd = duplicateSVD();
  assert.equal(svd.rank, 2);
  vectorClose(svd.singularValues, [2, Math.sqrt(6), 0]);
  vectorClose(svd.x, [1.5, 1.5, 2]);
  assert.deepEqual(combine(nullDirection), [0, 0, 0]);
  const minor = columns[0][0] * columns[2][1] - columns[0][1] * columns[2][0];
  assert.equal(minor, -2); // Exact rank >= 2, and null direction gives rank <= 2.
  close(dot(svd.x, nullDirection), 0); // All minimizers are x + t*nullDirection.
  const proof = leastSquaresProof(svd.x);
  close(proof.normSquared, 8.5);
  t.diagnostic(JSON.stringify({ ...svd, ...proof, minor, nullDirection }));
});

test('21890c585a56 original: QR and SVD agree on fit and rank, not coefficients', t => {
  assert.deepEqual(columns[0], columns[1]);
  assert.deepEqual(combine(nullDirection), [0, 0, 0]);
  const qr = duplicateQR();
  const svd = duplicateSVD();
  assert.deepEqual([qr.rank, svd.rank], [2, 2]);
  vectorClose(qr.diagonal, [Math.sqrt(2), 0, Math.sqrt(6)]);
  vectorClose(qr.x, [3, 0, 2]);
  assert.ok(norm(sub(qr.x, svd.x)) > 2, 'different coefficients demonstrate nonidentifiability');
  vectorClose(sub(qr.x, svd.x), scale(1.5, nullDirection));
  const proof = leastSquaresProof(qr.x);
  const svdProof = leastSquaresProof(svd.x);
  close(proof.normSquared, 13);
  assert.ok(proof.normSquared > svdProof.normSquared);
  t.diagnostic(JSON.stringify({ ...qr, ...proof, nonidentifiable: true }));
});
