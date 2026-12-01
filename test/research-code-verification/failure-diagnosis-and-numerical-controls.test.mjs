import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareMaterial, conformance, cutoffReplay, diagnose, replayChecks, retryDecision, thirdHeatMesh,
} from '../../skills/research-code-verification/scripts/check-failure-diagnosis-and-numerical-controls.mjs';
import { fragmentOne } from '../../skills/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.mjs';

const fixture = Object.freeze({ valid: '{"amount":4,"label":"toy"}', malformed: '{"amount":4,' });
const checks = Object.freeze([
  { id: 'amount', field: 'amount', expected: 5 },
  { id: 'label', field: 'label', expected: 'toy' },
]);

test('diagnosis separates direct parse evidence, counterfactual dependency failure, and edit boundary', () => {
  const result = diagnose(fixture);
  assert.equal(result.evidence.baseline.status, 'malformed-input');
  assert.match(result.evidence.baseline.trace, /^SyntaxError:[^\n]+\n\s+at (?:JSON\.)?parse\b/m);
  assert.deepEqual(result.evidence.control.record, { amount: 4, label: 'toy' });
  assert.equal(result.evidence.control.locator, result.evidence.baseline.locator);
  assert.equal(result.evidence.noDependency.status, 'dependency-unavailable');
  assert.equal(result.hypothesis, 'missing-parser-ruled-out-for-fixture');
  assert.match(result.proposedRepair, /validate JSON/);
  assert.equal(result.edit, 'blocked-read-only-fixture');
  assert.equal(fixture.malformed, '{"amount":4,');
  assert.equal(diagnose({ ...fixture, valid: fixture.malformed }).hypothesis, 'open');
});

test('missing fixture and wrong locale block observations; restoring setup reruns the whole affected queue', () => {
  const record = JSON.parse(fixture.valid);
  const scope = { checks, expectedLocale: 'toy-dot' };
  for (const [blocked, reason] of [
    [{ record: null, actualLocale: 'toy-dot' }, 'fixture-present'],
    [{ record, actualLocale: 'toy-comma' }, 'locale-matches'],
  ]) {
    const prior = replayChecks({ ...scope, ...blocked });
    assert.deepEqual(prior.preflight, { 'fixture-present': reason !== 'fixture-present', 'locale-matches': reason !== 'locale-matches' });
    assert.deepEqual(prior.rows, ['amount', 'label'].map(id => ({ id, status: 'blocked-unobserved', blockedBy: [reason], next: 'rerun-after-preflight' })));
    const rerun = replayChecks({ ...scope, record, actualLocale: 'toy-dot' });
    assert.deepEqual(rerun.rows, [
      { id: 'amount', status: 'failed', actual: 4, expected: 5 },
      { id: 'label', status: 'passed', actual: 'toy', expected: 'toy' },
    ]);
    assert.deepEqual(prior.rows.map(row => row.status), ['blocked-unobserved', 'blocked-unobserved']);
  }
});

test('two failed attempts with identical evidence stop edits without erasing attempts', () => {
  const attempts = Object.freeze([
    { id: 'replace-label', status: 'failed', evidenceKey: 'parser:malformed-input' },
    { id: 'change-expected-amount', status: 'failed', evidenceKey: 'parser:malformed-input' },
  ]);
  const control = 'Pass the valid record to the same parser; if it also fails, distinguish parser fault from malformed input before retrying.';
  assert.deepEqual(retryDecision(attempts, control), { attempts, decision: 'stop-changes', next: control });
  assert.equal(retryDecision([attempts[0], { ...attempts[1], evidenceKey: 'new' }], control).decision, 'review-evidence');
});

test('conformance distinguishes absence, blocked observations, contradictions and contractless hunks', () => {
  const requirements = [
    { id: 'style', locator: 'toy-protocol:style', expected: 'lowercase' },
    { id: 'summary', locator: 'toy-protocol:summary', expected: true },
    { id: 'extract', locator: 'toy-protocol:extract', expected: 10 },
    { id: 'default', locator: 'toy-protocol:default', expected: 'strict' },
    { id: 'estimate', locator: 'toy-protocol:estimate', expected: 'median' },
    { id: 'include', locator: 'toy-protocol:include-zero', expected: true },
  ];
  const observations = [
    { requirement: 'style', kind: 'observed', actual: 'lowercase', locator: 'toy-checks:style' },
    { requirement: 'summary', kind: 'absent', locator: 'toy-scan:summary', reason: 'no implementation found in fixture' },
    { requirement: 'extract', kind: 'blocked', locator: 'toy-checks:extract', reason: 'input unavailable' },
    { requirement: 'default', kind: 'observed', actual: 'loose', locator: 'toy-run:default' },
    { requirement: 'estimate', kind: 'observed', actual: 'median', locator: 'toy-diff:estimator' },
    { requirement: 'include', kind: 'observed', actual: false, locator: 'toy-run:filter-zero' },
    { id: 'promised-comparator', kind: 'promise', locator: 'toy-note:comparator' },
    { id: 'config-hunk', locator: 'toy-diff:config' },
    { id: 'parser-fallback', locator: 'toy-run:parser-fallback' },
  ];
  const rows = conformance(requirements, observations);
  assert.deepEqual(rows, [
    ...['enforced', 'unimplemented', 'blocked', 'contradicted', 'enforced', 'contradicted'].map((status, i) => ({
      id: requirements[i].id, status, requirementLocator: requirements[i].locator,
      observationLocator: observations[i].locator, detail: observations[i].reason ?? null,
    })),
    { id: 'promised-comparator', status: 'uncited-promise', requirementLocator: null, observationLocator: null, promiseLocator: 'toy-note:comparator' },
    ...observations.slice(7).map(({ id, locator }) => ({ id, status: 'undocumented', requirementLocator: null, observationLocator: locator })),
  ]);
});

test('third heat mesh extends the existing common-time replay, keeping the completed unstable run separate', () => {
  const { coarse, fine, unstable } = fragmentOne().diffusion;
  const meshes = [thirdHeatMesh(), coarse, fine];
  assert.deepEqual(meshes.map(run => run.cells), [8, 16, 32]);
  for (const run of meshes) {
    assert.equal(run.completed, true);
    assert.equal(run.dt, fine.dt);
    assert.equal(run.time, fine.time);
    assert.ok(run.r <= 0.5);
    assert.ok(Number.isFinite(run.referenceError) && run.referenceError > 0);
  }
  assert.ok(meshes[0].referenceError > coarse.referenceError && coarse.referenceError > fine.referenceError);
  assert.equal(unstable.cells, coarse.cells);
  assert.equal(unstable.time, coarse.time);
  assert.ok(unstable.r > 0.5);
  assert.equal(unstable.completed, true);
  assert.equal(unstable.decision, 'rejected');
});

test('synthetic cutoff separates mesh residual from solver event timing and rejects overshoot', () => {
  const results = [cutoffReplay(1, 'interpolate'), cutoffReplay(0.5, 'interpolate'), cutoffReplay(0.5, 'sample')];
  assert.deepEqual(results.map(r => [r.step, r.solver, r.terminated, r.eventTime, r.terminationCorrect, r.referenceResidual]), [
    [1, 'interpolate', true, 1.25, true, 0.1875],
    [0.5, 'interpolate', true, 1.25, true, 0.0625],
    [0.5, 'sample', true, 1.5, false, 0.6875],
  ]);
});

test('toy materials evidence converts compatible units and does not turn stable but wrong into validation', () => {
  const material = { coarse: { value: 1.2, unit: 'cm' }, fine: { value: 12, unit: 'mm' }, reference: { value: 1.2, unit: 'cm' }, solverStatus: 'completed' };
  const outcomes = [
    compareMaterial(material),
    compareMaterial({ ...material, reference: { value: 10, unit: 'mm' } }),
    compareMaterial({ ...material, reference: { value: 12, unit: 's' } }),
    compareMaterial({ ...material, solverStatus: 'failed' }),
    compareMaterial({ ...material, reference: null }),
    compareMaterial({ ...material, solverStatus: 'failed', reference: null }),
  ];
  assert.deepEqual(outcomes.map(r => [r.solverStatus, r.convergence, r.agreement, r.referenceErrorMm, r.decision]), [
    ['completed', 'stable-across-pair', 'agrees', 0, 'within-fixture-bounds'],
    ['completed', 'stable-across-pair', 'disagrees', 2, 'not-validated'],
    ['completed', 'stable-across-pair', 'dimension-mismatch', null, 'not-validated'],
    ['failed', 'not-assessed', 'not-assessed', null, 'not-validated'],
    ['completed', 'stable-across-pair', 'missing-reference', null, 'not-validated'],
    ['failed', 'not-assessed', 'missing-reference', null, 'not-validated'],
  ]);
});
