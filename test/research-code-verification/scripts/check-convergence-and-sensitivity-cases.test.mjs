import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-code-verification/', import.meta.url);
const checker = new URL('scripts/check-convergence-and-sensitivity-cases.mjs', skill);
const asset = new URL('assets/convergence-and-sensitivity-cases.md', skill);
const checkerSha = '5222417fa93a6c29d3eae5da00a9af8a6ce766bb61eaa554d67eba0a9159b944';
const sha = url => createHash('sha256').update(readFileSync(url)).digest('hex');
const last = run => run.trace.at(-1);
let output;
function receipt() {
  if (!output) {
    assert.equal(sha(checker), checkerSha);
    output = JSON.parse(execFileSync(process.execPath, [fileURLToPath(checker)], {
      encoding: 'utf8', timeout: 5000, maxBuffer: 256 * 1024,
    }));
  }
  return output;
}

function close(actual, expected, slack = 1e-14) {
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} != ${expected} within ${slack}`);
}

function checkDecay() {
  const runs = receipt().decay;
  assert.deepEqual(runs.map(r => [r.tolerance, r.steps]), [[0.1, 4], [1e-4, 128]]);
  return runs.map(run => {
    assert.equal(run.curve.length, run.steps + 1);
    assert.deepEqual(run.curve[0], { t: 0, excited: 0.75, ground: 0.25 });
    const normalization = [];
    const curveErrors = [];
    for (const [i, p] of run.curve.entries()) {
      assert.equal(p.t, i / run.steps);
      assert.ok(p.ground >= 0 && p.excited >= 0);
      const exact = 0.75 * Math.exp(-2 * p.t);
      normalization.push(Math.abs(p.ground + p.excited - 1));
      curveErrors.push(Math.abs(p.excited - exact));
      close(p.ground, 1 - p.excited);
      close(p.excited, 0.75 * (1 - 2 / run.steps) ** i);
    }
    const error = Math.max(...curveErrors);
    assert.ok(Math.max(...normalization) < 1e-14);
    assert.equal(run.maxNormalizationError, Math.max(...normalization));
    assert.equal(run.maxCurveError, error);
    return error;
  });
}

function quadratureErrors() {
  const runs = receipt().quadrature;
  assert.deepEqual(runs.map(r => [r.tolerance, r.panels]), [[0.01, 4], [0.0005, 16]]);
  return runs.map(({ tolerance, panels, estimate }) => {
    const error = Math.abs(1 / 3 - estimate);
    assert.ok(error < tolerance);
    close(error, 1 / (12 * panels ** 2));
    return error;
  });
}

function sensitivityCheck(row, delta) {
  const shift = 2 ** -35;
  const vectorShift = shift / delta;
  assert.deepEqual(row.matrix, [[1, 1], [1, 1 + delta]]);
  assert.deepEqual(row.rhs, [2, 2 + delta]);
  assert.deepEqual(row.perturbedRhs, [2, 2 + delta + shift]);
  assert.deepEqual(row.baseline, [1, 1]);
  assert.deepEqual(row.perturbed, [1 - vectorShift, 1 + vectorShift]);
  const maxResidual = (vector, rhs) => Math.max(...row.matrix.map((coeffs, i) =>
    Math.abs(coeffs.reduce((sum, a, j) => sum + a * vector[j], -rhs[i]))));
  assert.equal(maxResidual(row.baseline, row.rhs), 0);
  assert.equal(maxResidual(row.perturbed, row.perturbedRhs), 0);
  assert.equal(maxResidual(row.perturbed, row.rhs), shift);
  assert.deepEqual([row.baselineResidual, row.perturbedResidual, row.residualOnOriginalRhs], [0, 0, shift]);
  assert.equal(row.conditionInfinity, delta === 1 ? 9 : 4294967300);
  assert.equal(row.solutionShift, vectorShift);
  assert.deepEqual([row.residualBound, row.sensitivityBound], [1e-9, 1e-3]);
  assert.ok(shift < row.residualBound);
  return vectorShift > row.sensitivityBound;
}

test('pins exact checker and bundled asset bytes independently', () => {
  assert.equal(sha(checker), checkerSha);
  assert.equal(sha(asset), 'f00d934496fa1b58fdc270e7a9600a86cef291dfec2f67a50448c4ae37c1f0cf');
});

test('original: normalized loose relaxation still fails its analytic curve bound', () => {
  const [loose, tight] = checkDecay();
  const runs = receipt().decay;
  assert.deepEqual(runs.map(r => r.errorBound), [0.01, 0.01]);
  assert.ok(tight < 0.01 && loose > 0.01);
  assert.deepEqual(runs.map(r => r.status), ['curve-error-bound-exceeded', 'within-bound']);
});

test('original: a tiny step with a high residual is stagnation, not convergence', () => {
  const { known, flat } = receipt().nonlinear;
  assert.equal(known.seed, 1.25);
  assert.equal(flat.seed, 1 + 2 ** -22);
  for (const run of [known, flat]) {
    assert.deepEqual([run.residualTolerance, run.stepTolerance, run.derivativeFloor], [1e-12, 1e-13, 1e-8]);
    assert.equal(run.trace[0].x, run.seed);
    assert.ok(run.trace.length <= 32);
  }
  const good = last(known);
  close(good.x, Math.SQRT2);
  assert.equal(good.residual, Math.abs(good.x ** 2 - 2));
  assert.ok(good.residual <= 1e-12 && good.step <= 1e-13);
  assert.equal(good.warning, null);
  assert.equal(known.status, 'converged');

  const stalled = last(flat);
  assert.equal(stalled.residual, Math.abs((stalled.x - 1) ** 3 + 0.25));
  assert.ok(stalled.residual >= 0.25);
  assert.equal(stalled.slope, 3 * (stalled.x - 1) ** 2);
  assert.ok(stalled.slope < 1e-8);
  assert.equal(stalled.step, 24 * Number.EPSILON);
  assert.ok(stalled.step <= 1e-13);
  assert.equal(stalled.warning, 'near-flat-derivative');
  assert.equal(flat.status, 'stagnated');
});

test('original: stiff integration retains rejected trials and improves against the exact curve', () => {
  const runs = receipt().stiff;
  assert.deepEqual(runs.map(r => r.tolerance), [2e-3, 2e-5]);
  const errors = runs.map((r, i) => {
    assert.equal(r.status, 'completed');
    assert.equal(r.budget, 4096);
    assert.equal(r.minStep, 2 ** -20);
    assert.ok(r.trace.length < r.budget);
    assert.equal(r.trace[0].accepted, false);
    let [t, y, proposedStep, accepted, rejected, maxError] = [0, 2, 0.25, 0, 0, 0];
    const advance = (start, value, h) => (1 - 64 * h) * value + 63 * h * Math.exp(-start);
    const exact = time => Math.exp(-time) + Math.exp(-64 * time);
    for (const step of r.trace) {
      assert.equal(step.t, t);
      assert.equal(step.y, y);
      const h = Math.min(proposedStep, 1 - t);
      assert.equal(step.h, h);
      assert.ok(h >= r.minStep && t + h <= 1);
      const full = advance(t, y, h);
      const half = advance(t + h / 2, advance(t, y, h / 2), h / 2);
      close(step.trial, half, 5e-13);
      close(step.errorEstimate, Math.abs(half - full), 5e-13);
      assert.equal(step.accepted, Math.abs(half - full) <= r.tolerance);
      if (step.accepted) {
        accepted++;
        t += h;
        y = step.trial;
        maxError = Math.max(maxError, Math.abs(y - exact(t)));
        proposedStep = step.errorEstimate < r.tolerance / 4 ? 2 * h : h;
      } else {
        rejected++;
        proposedStep = h / 2;
      }
    }
    assert.deepEqual([accepted, rejected], [[50, 8], [433, 11]][i]);
    assert.equal(t, 1);
    assert.equal(r.t, t);
    assert.equal(r.y, y);
    return { maxError, terminalError: Math.abs(y - exact(t)) };
  });
  assert.ok(errors[1].maxError < errors[0].maxError && errors[1].maxError < 1e-3);
  assert.ok(errors[1].terminalError < errors[0].terminalError && errors[1].terminalError < 2e-5);
});

test('original: two discretizations improve; unstable solve remains separate and unaveraged', () => {
  const [coarse, refined] = quadratureErrors();
  assert.ok(refined < coarse);
  close(coarse / refined, 16, 1e-11);
  const record = receipt();
  // The receipt schema exposes individual cases, not an aggregate estimate.
  assert.deepEqual(Object.keys(record).sort(), ['decay', 'nonlinear', 'quadrature', 'roots', 'sensitivity', 'stiff']);
  assert.deepEqual(Object.keys(record.sensitivity).sort(), ['near', 'well']);
  const unstable = record.sensitivity.near;
  assert.deepEqual(Object.keys(unstable).sort(), [
    'baseline', 'baselineResidual', 'conditionInfinity', 'matrix', 'perturbed', 'perturbedResidual',
    'perturbedRhs', 'residualBound', 'residualOnOriginalRhs', 'rhs', 'sensitivityBound', 'solutionShift', 'status',
  ]);
  assert.equal(unstable.status, 'unstable-do-not-aggregate');
  assert.deepEqual(unstable.baseline, [1, 1]);
  assert.deepEqual(unstable.perturbed, [31 / 32, 33 / 32]);
});

test('original: tighten two known roots, analytic integral and decay; retain bounded nonconvergence', () => {
  const { positive, negative, limited } = receipt().roots;
  for (const [runs, exact, initialBracket] of [[positive, Math.SQRT2, [1, 2]], [negative, -Math.SQRT2, [-2, -1]]]) {
    assert.deepEqual(runs.map(r => r.tolerance), [2 ** -5, 2 ** -13]);
    const errors = runs.map(r => {
      assert.deepEqual([r.trace[0].lo, r.trace[0].hi], initialBracket);
      assert.equal(r.status, 'converged');
      const trial = last(r);
      assert.ok(trial.lo <= exact && exact <= trial.hi);
      assert.equal(trial.width, trial.hi - trial.lo);
      assert.equal(trial.residual, Math.abs(trial.x ** 2 - 2));
      assert.ok(trial.residual <= r.tolerance && trial.width <= r.tolerance);
      return Math.abs(trial.x - exact);
    });
    assert.ok(errors[1] < errors[0] && errors[1] <= 2 ** -14);
  }
  for (const [coarse, tight] of [quadratureErrors(), checkDecay()]) assert.ok(tight < coarse);
  assert.equal(limited.status, 'iteration-budget');
  assert.equal(limited.budget, 3);
  assert.equal(limited.trace.length, limited.budget);
  assert.equal(limited.tolerance, 2 ** -13);
  assert.deepEqual(last(limited), { lo: 1.25, hi: 1.5, x: 1.375, width: 0.25, residual: 7 / 64 });
  assert.ok(last(limited).residual > limited.tolerance && last(limited).width > limited.tolerance);
});

test('consolidated: equal small residuals mask a large perturbation response only near singularity', () => {
  const { well, near } = receipt().sensitivity;
  assert.equal(sensitivityCheck(well, 1), false);
  assert.equal(sensitivityCheck(near, 2 ** -30), true);
  assert.equal(well.status, 'within-bounds');
  assert.equal(near.status, 'unstable-do-not-aggregate');
  assert.equal(well.residualOnOriginalRhs, near.residualOnOriginalRhs);
});
