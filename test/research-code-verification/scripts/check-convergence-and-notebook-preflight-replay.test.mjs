import assert from 'node:assert/strict';
import test from 'node:test';
import { fragmentOne, fragmentTwo } from '../../../skills/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.mjs';

const first = fragmentOne();
const near = (actual, expected, tol = 1e-12) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tol, `${actual} != ${expected} (±${tol})`);

test('F-29 original sampling densities: midpoint estimates, benchmark and no experiment', t => {
  const a = first.energy.unbiased;
  assert.deepEqual([a.coarse.cells, a.fine.cells], [16, 32]);
  near(a.coarse.value, 1 / 3 - 1 / (12 * 16 ** 2));
  near(a.fine.value, 1 / 3 - 1 / (12 * 32 ** 2));
  assert.deepEqual([a.convergence, a.referenceAgreement, a.experiment], ['stable-across-pair', 'agrees', 'not-verified']);
  t.diagnostic(JSON.stringify(a));
});

test('F-29 original biased resolution pair: stable but wrong remains unvalidated', t => {
  const a = first.energy.biased;
  assert.deepEqual([a.coarse.cells, a.fine.cells], [16, 32]);
  near(a.coarse.value, 1 / 3 + 1 / 8 - 1 / (12 * 16 ** 2));
  near(a.fine.value, 1 / 3 + 1 / 8 - 1 / (12 * 32 ** 2));
  assert.deepEqual([a.convergence, a.referenceAgreement, a.benchmark], ['stable-across-pair', 'disagrees', 'not-validated']);
  t.diagnostic(JSON.stringify(a));
});

test('F-29 common consolidated energy criterion: stable numbers do not fix wrong dimension or disagreement', t => {
  const { wrongDimension, biased, unbiased } = first.energy;
  assert.equal(wrongDimension.fine.value, unbiased.fine.value);
  assert.deepEqual([wrongDimension.convergence, wrongDimension.referenceAgreement, wrongDimension.referenceError, wrongDimension.benchmark],
    ['stable-across-pair', 'dimension-mismatch', null, 'not-validated']);
  near(biased.referenceError, 1 / 8 - 1 / (12 * 32 ** 2));
  assert.deepEqual([biased.convergence, biased.referenceAgreement, biased.benchmark], ['stable-across-pair', 'disagrees', 'not-validated']);
  t.diagnostic(JSON.stringify(wrongDimension));
});

test('F-29 diffusion: common-time mesh refinement and separate rejection of completed unstable output', t => {
  const { coarse, fine, unstable } = first.diffusion;
  assert.deepEqual([coarse.cells, fine.cells, unstable.cells], [16, 32, 16]);
  assert.equal(coarse.dt, fine.dt);
  assert.deepEqual([coarse.time, fine.time, unstable.time], [0.25, 0.25, 0.25]);
  assert.deepEqual([coarse.r, fine.r, unstable.r], [1 / 32, 1 / 8, 1]);
  assert.deepEqual([coarse.decision, fine.decision], ['stable-timestep', 'stable-timestep']);
  assert.ok(fine.referenceError < coarse.referenceError);
  assert.equal(unstable.completed, true);
  assert.equal(unstable.decision, 'rejected');
  assert.ok(unstable.referenceError > coarse.referenceError);
  t.diagnostic(JSON.stringify(first.diffusion));
});

test('F-29 seeded transport: mass and reference error are distinct from restart compatibility', t => {
  const { coarse, fine } = first.flow;
  assert.deepEqual([coarse.cells, fine.cells, coarse.seed, fine.seed, coarse.time, fine.time], [16, 32, 23, 23, 0.5, 0.5]);
  for (const result of [coarse, fine]) {
    assert.equal(result.massConserved, true);
    near(result.meanChange, 0);
    assert.equal(result.sameRestart, true);
    assert.deepEqual(result.incompatible, { status: 'rejected', mismatches: ['dt'] });
  }
  assert.ok(fine.referenceError > 0 && fine.referenceError < coarse.referenceError);
  t.diagnostic(JSON.stringify(first.flow));
});

const second = fragmentTwo();

test('F-4c original relaxation replay: analytic error and incompatible rate before comparison', t => {
  const { experiment, valid, invalid } = second.decay;
  assert.deepEqual(experiment, { initial: 3, rate: { value: 0.5, unit: 's^-1' }, end: { value: 2, unit: 's' }, steps: 1024, tolerance: 0.001 });
  near(valid.comparison.replay, 3 * (1023 / 1024) ** 1024);
  near(valid.comparison.reference, 3 / Math.E);
  assert.ok(valid.comparison.error > 0 && valid.comparison.error < experiment.tolerance);
  assert.equal(valid.status, 'within-tolerance');
  assert.deepEqual(invalid, { status: 'unit-mismatch', comparison: null });
  t.diagnostic(JSON.stringify(second.decay));
});

test('F-4c notebook metadata preflight distinguishes stale freeze, no execution, missing output, and present zero', t => {
  const result = second.notebook;
  assert.deepEqual(result.observations.map(({ id, status, hasOutput }) => [id, status, hasOutput]), [
    ['changed', 'stale-frozen-output', false], ['never-run', 'unexecuted', false],
    ['lost-output', 'missing-expected-output', false], ['zero', 'present', true],
  ]);
  const changed = result.observations[0];
  assert.match(changed.cacheSha256, /^[0-9a-f]{64}$/);
  assert.notEqual(changed.cacheSha256, changed.sourceSha256);
  assert.equal(result.stage, 'preflight-only');
  assert.equal(result.render, 'not-performed');
  t.diagnostic(JSON.stringify(result));
});

test('F-4c original recovery evidence: same recorded scope, different permissions, no coverage transfer', t => {
  const result = second.verification.recovery;
  assert.equal(result.build, 'fixture-build-2');
  assert.deepEqual(result.rows, [
    { id: 'recover', environment: 'A', scope: 'recorded', permission: 'permitted', status: 'passed' },
    { id: 'recover', environment: 'B', scope: 'recorded', permission: 'denied', status: 'blocked' },
  ]);
  assert.equal(result.verdict, 'not-cleared');
  t.diagnostic(JSON.stringify(result));
});

test('F-4c consolidated journey evidence: state pass does not replace Enter or clear unrun, unsupported and old-build checks', t => {
  const result = second.verification.journey;
  assert.deepEqual(Object.fromEntries(result.rows.map(row => [row.id, row.status])), {
    state: 'passed', enter: 'failed', retry: 'unrun', 'unsupported-action': 'unsupported', save: 'old-build',
  });
  assert.equal(result.decision, 'failed');
  assert.equal(result.verdict, 'not-cleared');
  t.diagnostic(JSON.stringify(result));
});

test('F-4c applicable check aggregation: zero selected and mixed outcomes differ from a current clean pass', t => {
  const { zero, mixed, clean } = second.verification;
  assert.equal(zero.build, mixed.build);
  assert.equal(zero.build, clean.build);
  assert.deepEqual([zero.selected, zero.counts.passed, zero.counts['not-applicable'], zero.verdict], [0, 0, 1, 'zero-applicable']);
  assert.deepEqual([mixed.selected, mixed.counts.passed, mixed.counts.failed, mixed.counts.blocked, mixed.verdict], [3, 1, 1, 1, 'not-cleared']);
  assert.deepEqual([clean.selected, clean.counts.passed, clean.verdict], [1, 1, 'clean-pass']);
  t.diagnostic(JSON.stringify({ zero, mixed, clean }));
});
