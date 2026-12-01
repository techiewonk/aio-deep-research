import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { anchors, planMitigation, rankFailures, reconcileReturn } from '../../../skills/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
function returned(names = ['table']) {
  const plan = { jobId: 'fictional-job', imageDigest: hash('fictional image v1'),
    resources: { slots: 1, memoryUnits: 2 }, outputs: names };
  const content = new Map(names.map(name => [name, `${name}\nA,4\n`]));
  const row = { jobId: plan.jobId, status: 'completed', imageDigest: plan.imageDigest,
    resources: { ...plan.resources }, outputDigests: Object.fromEntries([...content].map(([k, v]) => [k, hash(v)])) };
  return { plan, row, content };
}

function terminalBinding() {
  const { plan, row, content } = returned();
  assert.equal(reconcileReturn(plan, [row], content).closure, 'reviewable');
  const wrong = reconcileReturn(plan, [{ ...row, imageDigest: hash('fictional image v2') }], content);
  assert.equal(wrong.closure, 'discrepant');
  assert.deepEqual(wrong.discrepancies, ['image-digest']);
  const missing = reconcileReturn(plan, [{ ...row, outputDigests: {} }], content);
  assert.equal(missing.closure, 'discrepant');
  assert.deepEqual(missing.outputs, [{ name: 'table', present: true, identity: 'missing-or-invalid-digest' }]);
}

const first = (name, fn) => test(`first ${name}`, fn);
first('37d8bc2d original: no teardown evidence or cost receipt', () => {
  const { plan, row, content } = returned();
  const result = reconcileReturn(plan, [row], content);
  assert.equal(result.closure, 'reviewable');
  assert.equal(result.teardown, 'unknown');
  assert.deepEqual(result.cost, { status: 'unresolved', units: null });
  const declared = reconcileReturn(plan, [{ ...row, declaredCostReceipt: { units: 0 },
    teardownEvidence: { status: 'reported-failed', note: 'Synthetic cleanup check failed' } }], content);
  assert.deepEqual(declared.cost, { status: 'declared', units: 0 });
  assert.equal(declared.teardown, 'reported-failed');
});
first('37d8bc2d consolidated: terminal binding', terminalBinding);

first('43792bc6 original: returned content does not verify budget or deployment', () => {
  const { plan, row, content } = returned();
  const result = reconcileReturn(plan, [{ ...row, budgetReview: 'unchecked', deployment: 'declared' }], content);
  assert.equal(result.reportedStatus, 'completed');
  assert.deepEqual(result.outputs, [{ name: 'table', present: true, identity: 'matched' }]);
  assert.equal(result.budgetReview, 'unverified');
  assert.equal(result.deployment, 'not-established');
});
first('43792bc6 consolidated: terminal binding', terminalBinding);

first('658811cb original: both outputs, image and resources bind', () => {
  const { plan, row, content } = returned(['table', 'notes']);
  const result = reconcileReturn(plan, [row], content);
  assert.equal(result.closure, 'reviewable');
  assert.deepEqual(result.outputs.map(output => output.identity), ['matched', 'matched']);
  content.delete('notes');
  assert.deepEqual(reconcileReturn(plan, [row], content).discrepancies, ['output:notes:absent']);
  content.set('notes', 'different text');
  const mismatch = reconcileReturn(plan, [row], content);
  assert.equal(mismatch.closure, 'discrepant');
  assert.deepEqual(mismatch.discrepancies, ['output:notes:mismatch']);
  content.set('notes', 'notes\nA,4\n');
  assert.deepEqual(reconcileReturn(plan, [{ ...row, resources: { ...row.resources, slots: 2 } }], content)
    .discrepancies, ['resources']);
});
first('658811cb consolidated: terminal binding', terminalBinding);

first('7b2f8ea9 original: completed, unknown, absent output and reported failure stay distinct', () => {
  const { plan, row, content } = returned();
  assert.equal(reconcileReturn(plan, [row], content).closure, 'reviewable');
  const unknown = reconcileReturn(plan, [{ ...row, status: 'unknown' }], content);
  assert.equal(unknown.reportedStatus, 'unknown');
  assert.equal(unknown.closure, 'incomplete');
  assert.equal(reconcileReturn(plan, [row], new Map()).closure, 'discrepant');
  assert.equal(reconcileReturn(plan, [{ ...row, status: 'failed' }], content).closure, 'reported-failed');
});
first('7b2f8ea9 consolidated: terminal binding', terminalBinding);

const second = (name, fn) => test(`second ${name}`, fn);
function effects() {
  return [
    { id: 'format', detail: 'Headers rendered off-center.', impact: 'display', detection: 'obvious', reviewerScore: 9 },
    { id: 'loss', detail: 'Row A is missing after export.', impact: 'lost', detection: 'silent', reviewerScore: 1,
      causalEvidence: ['The pre-export fixture contains A.'], hypothesis: 'An export filter dropped A.' },
  ];
}
function mitigation(affectedRows = ['A', 'B', 'C']) {
  return { affectedRows, budget: 2, controls: [
    { id: 'manual', cost: 2, covers: ['A', 'B'], retest: { id: 'check-manual', owner: 'fixture-reviewer',
      check: 'Compare covered rows with the input table.' } },
    { id: 'automated', cost: 3, covers: ['A', 'B', 'C'], retest: { id: 'check-auto', owner: 'fixture-reviewer',
      check: 'Compare all rows with the input table.' } },
  ] };
}
function failureRanking() {
  const failedPlan = { ...mitigation(['A']), retests: [{ id: 'check-manual', controlId: 'manual',
    status: 'failed', evidence: 'A is still missing.' }] };
  const ranked = rankFailures(effects(), new Map([['loss', failedPlan]]));
  assert.deepEqual(ranked.map(({ observation, score }) => [observation.id, score]), [['loss', 9], ['format', 1]]);
  assert.ok(Object.isFrozen(anchors) && Object.isFrozen(anchors.impact) && Object.isFrozen(anchors.detection));
  assert.deepEqual(ranked[0].cause.hypothesis, { status: 'hypothesized', description: 'An export filter dropped A.' });
  assert.equal(ranked[0].mitigation.retestStatus, 'failed');
  assert.equal(ranked[0].mitigation.residualRows.length, 0);
  assert.equal(ranked[0].disposition, 'open');
  assert.equal(ranked[1].mitigation, null);
}

second('289133ad original: choose one affordable control, assign retest and retain residual rows', () => {
  const plan = mitigation();
  const result = planMitigation(plan);
  assert.equal(result.selected, 'manual');
  assert.deepEqual(result.excludedOverBudget, ['automated']);
  assert.match(result.justification, /Covers 2\/3 rows at 2\/2 units/);
  assert.deepEqual(result.retest, plan.controls[0].retest);
  assert.equal(result.retestStatus, 'unverified');
  assert.deepEqual(result.residualRows, ['C']);
  const passed = { id: 'check-manual', controlId: 'manual', status: 'passed', evidence: 'A and B agree.' };
  assert.equal(planMitigation({ ...plan, retests: [passed] }).disposition, 'open');
  assert.equal(planMitigation({ ...plan, affectedRows: ['A', 'B'], retests: [passed] }).disposition, 'closed');
});
second('289133ad consolidated: frozen-anchor ranking and failed retest', failureRanking);

second('890cddab original: grade effects and keep evidence apart from hypotheses after failure', () => {
  const [loss, format] = rankFailures(effects(), new Map([['loss', { ...mitigation(['A']), retests: [
    { id: 'check-manual', controlId: 'manual', status: 'failed', evidence: 'A still missing after the comparison.' },
  ] }]]));
  assert.ok(loss.score > format.score);
  assert.deepEqual(loss.cause.evidence, ['The pre-export fixture contains A.']);
  assert.equal(loss.cause.hypothesis.status, 'hypothesized');
  assert.deepEqual(format.cause, { evidence: [], hypothesis: null });
  assert.equal(loss.mitigation.retestStatus, 'failed');
  assert.equal(loss.disposition, 'open');
});
second('890cddab consolidated: frozen-anchor ranking and failed retest', failureRanking);

second('e32773aa original: preserve inconsistent reviewer observations without merging causes', () => {
  const original = effects();
  const ranked = rankFailures(original);
  assert.deepEqual(ranked.map(row => row.observation), [original[1], original[0]]);
  assert.deepEqual(ranked.map(row => row.score), [9, 1]);
  assert.deepEqual(ranked.map(row => row.observation.reviewerScore), [1, 9]);
  assert.equal(ranked[1].cause.hypothesis, null);
  assert.deepEqual(ranked[1].cause.evidence, []);
});
second('e32773aa consolidated: frozen-anchor ranking and failed retest', failureRanking);

second('140b852c original: preserve both snapshots and do not close missing-output job', () => {
  const { plan, row, content } = returned(['table', 'notes']);
  const snapshots = [{ ...row, status: 'running', outputDigests: {} }, row];
  content.delete('notes');
  const result = reconcileReturn(plan, snapshots, content);
  assert.deepEqual(result.observations, snapshots);
  assert.notEqual(result.observations[0], snapshots[0]);
  assert.equal(result.reportedStatus, 'completed');
  assert.equal(result.closure, 'discrepant');
  assert.deepEqual(result.discrepancies, ['output:notes:absent']);
});
second('140b852c consolidated: terminal binding', terminalBinding);
