import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  assessDelegationHandoff, checkPipelineFixture, planPipelineDelivery,
} from '../../../skills/research-task-contracts/scripts/check-pipeline-slice-and-delegation-gates.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');

// bf29f10bb9d52053e1a93c05bfcd8226e8f8c239c8c41c66f05a8a1918a90bcf
const pipelineCases = [
  { id: 'import-finding', input: 'label,count\nfern,0\nmoss,2', expected: ['fern: zero count'], dependencies: [] },
  { id: 'metric-total', input: [{ label: 'dew', count: 0 }, { label: 'mist', count: 7 }, { label: 'rain', count: 4 }],
    expected: 11, dependencies: ['import-finding'] },
  { id: 'plain-export', input: 13, expected: 'total=13\n', dependencies: ['metric-total'] },
];
const revision = 'r2';
const reviewers = pipelineCases.map(({ id }, i) => ({ sliceId: id, reviewerId: `reader-${i}`, available: true }));
const pipeline = { revision, ownerId: 'pipeline-builder', reviewers };
const fixtureOf = ({ id, input, expected }) => ({ schemaVersion: 1, id: `${id}-known-answer`, input, expected });
const reviewOf = (spec, i) => ({ revision, sliceId: spec.id, reviewerId: reviewers[i].reviewerId,
  fixtureSha256: sha(JSON.stringify(fixtureOf(spec))), receiptId: `review-${i}`, observed: spec.expected, outcome: 'pass' });

test('each delivery slice binds and independently executes its own known-answer fixture', () => {
  const { milestones, deferredOptions } = planPipelineDelivery(pipeline);
  assert.equal(milestones.length, pipelineCases.length);
  for (const [i, spec] of pipelineCases.entries()) {
    const fixture = fixtureOf(spec);
    const fixtureSha256 = sha(JSON.stringify(fixture));
    assert.deepEqual(checkPipelineFixture(spec.id), { fixture, fixtureSha256, observed: spec.expected, outcome: 'pass' });
    assert.deepEqual(milestones[i], { id: spec.id, dependencies: spec.dependencies, fixture, fixtureSha256,
      status: i ? 'deferred' : 'ready-for-local-check', waitingOn: spec.dependencies,
      blockers: i ? ['prerequisite-not-evidenced-in-earlier-slice'] : [], reviewReceiptId: null });
  }
  assert.equal(new Set(milestones.map(({ fixtureSha256 }) => fixtureSha256)).size, 3);
  assert.notEqual(milestones[2].fixture.input, milestones[1].fixture.expected);
  assert.deepEqual(deferredOptions.map(({ id, reconsiderAfter }) => [id, reconsiderAfter]),
    [['dashboard-styling', 'plain-export']]);
  assert.throws(() => checkPipelineFixture('dashboard-styling'), TypeError);
});

test('matched local results do not substitute for an available independent reviewer', () => {
  const [findingReview, metricReview, exportReview] = pipelineCases.map(reviewOf);
  const allReviews = [findingReview, metricReview, exportReview];
  const deferred = planPipelineDelivery({ ...pipeline, reviews: allReviews,
    reviewers: [reviewers[0], { ...reviewers[1], available: false }, reviewers[2]] });
  assert.deepEqual(deferred.milestones.map(({ status, blockers, waitingOn, reviewReceiptId }) =>
    [status, blockers, waitingOn, reviewReceiptId]), [
    ['pass-recorded', [], [], 'review-0'],
    ['deferred', ['reviewer-unavailable'], [], null],
    ['deferred', ['prerequisite-not-evidenced-in-earlier-slice'], ['metric-total'], null],
  ]);
  for (const change of [{ revision: 'r1' }, { fixtureSha256: findingReview.fixtureSha256 },
    { observed: 10 }, { reviewerId: pipeline.ownerId }]) {
    const result = planPipelineDelivery({ ...pipeline, reviews: [findingReview, { ...metricReview, ...change }, exportReview] });
    assert.deepEqual(result.milestones.map(({ status }) => status), ['pass-recorded', 'ready-for-local-check', 'deferred']);
  }
  const restored = planPipelineDelivery({ ...pipeline, reviews: allReviews });
  assert.deepEqual(restored.milestones.map(({ reviewReceiptId }) => reviewReceiptId), ['review-0', 'review-1', 'review-2']);
  assert.equal(restored.deferredOptions[0].id, 'dashboard-styling');
});

// 2e24adcd65da802e2c554e758f8b15bf50a0d85b1d72157c5788efbad168f200 (local record gates only)
const writers = ['cedar', 'clover'].map(name => ({ id: name, owner: `writer-${name}`, branchId: `branch-${name}`,
  baseSha256: sha('unadjusted count: 4\n'), writePaths: ['fixtures/tally.txt'], evidence: `return-${name}`,
  durationMinutes: 2, prerequisites: [] }));
const reviewer = { id: 'combined-check', owner: 'review-reader', evidence: 'check-combined-tally' };
const ordered = [writers[0], { ...writers[1], prerequisites: [writers[0].id] }];
const candidateBytes = Buffer.from('adjusted count: 7\n');
const writerReturns = ordered.map(({ id, owner, evidence }, i) => ({ taskId: id, owner, evidence, revision,
  outputSha256: sha(`adjustment-${i}`), observation: 'Recorded synthetic tally edit' }));
const observations = ordered.map(({ id, branchId, baseSha256, writePaths }, i) => ({ taskId: id, revision,
  branchId, baseSha256, changedPaths: writePaths, outputSha256: writerReturns[i].outputSha256,
  observerId: 'branch-reader', receiptId: `branch-receipt-${i}`, observation: 'Inspected example branch record' }));
const reviewReturn = { taskId: reviewer.id, owner: reviewer.owner, evidence: reviewer.evidence, revision,
  verdict: 'accepted', observation: 'Recorded combined tally check', candidateSha256: sha(candidateBytes),
  inputs: writerReturns.map(({ taskId, outputSha256 }) => ({ taskId, outputSha256 })) };
const handoff = { revision, writers: ordered, reviewer, candidateBytes, returns: [...writerReturns, reviewReturn],
  branchObservations: observations };

test('preflight flags concurrent file claims before there is a candidate and never dispatches', () => {
  const conflict = assessDelegationHandoff({ revision, writers, reviewer });
  assert.equal(conflict.waves, null);
  assert.deepEqual(conflict.conflicts, [{ taskIds: ['cedar', 'clover'], writePaths: ['fixtures/tally.txt', 'fixtures/tally.txt'] }]);
  assert.equal(conflict.candidateSha256, null);
  assert.equal(conflict.dispatch, 'not-performed');
  assert.equal(conflict.handoff, 'blocked');
  const serialized = assessDelegationHandoff({ revision, writers: [...ordered].reverse(), reviewer });
  assert.deepEqual(serialized.waves, [['cedar'], ['clover'], ['combined-check']]);
  assert.equal(serialized.synthesis, 'incomplete');
  assert.equal(serialized.dispatch, 'not-performed');
});

test('missing returns and stale, self-observed or out-of-scope branch records block handoff', () => {
  for (const taskId of ['cedar', 'combined-check']) {
    const result = assessDelegationHandoff({ ...handoff, returns: handoff.returns.filter(row => row.taskId !== taskId) });
    assert.equal(result.coverage.find(row => row.taskId === taskId).state, 'unresolved');
    assert.equal(result.synthesis, 'incomplete');
    assert.equal(result.handoff, 'blocked');
    assert.equal(result.dispatch, 'not-performed');
  }
  const missingBranch = assessDelegationHandoff({ ...handoff, branchObservations: observations.slice(1) });
  assert.equal(missingBranch.branchChecks[0].status, 'missing');
  assert.equal(missingBranch.handoff, 'blocked');
  for (const change of [{ revision: 'r1' }, { branchId: ordered[1].branchId }, { baseSha256: sha('different base') },
    { observerId: ordered[1].owner }, { changedPaths: ['fixtures/other.txt'] }, { outputSha256: sha('unrelated bytes') }]) {
    const invalid = assessDelegationHandoff({ ...handoff, branchObservations: [{ ...observations[0], ...change }, observations[1]] });
    assert.equal(invalid.branchChecks[0].status, 'mismatch');
    assert.equal(invalid.synthesis, 'incomplete');
    assert.equal(invalid.handoff, 'blocked');
  }
});

test('only a separate, current review of the combined bytes and branch inputs reaches native verification', () => {
  const ready = assessDelegationHandoff(handoff);
  assert.deepEqual(ready.branchChecks.map(({ status }) => status), ['matches-record', 'matches-record']);
  assert.equal(ready.review, 'matches-record');
  assert.equal(ready.synthesis, 'ready-for-local-review');
  assert.equal(ready.isolation, 'unverified');
  assert.equal(ready.handoff, 'awaiting-native-verification');
  assert.equal(ready.dispatch, 'not-performed');
  for (const change of [{ revision: 'r1' }, { inputs: [reviewReturn.inputs[0]] }, { verdict: 'rejected' }]) {
    const result = assessDelegationHandoff({ ...handoff, returns: [...writerReturns, { ...reviewReturn, ...change }] });
    assert.equal(result.review, 'unresolved');
    assert.equal(result.handoff, 'blocked');
  }
  const revised = assessDelegationHandoff({ ...handoff, candidateBytes: Buffer.from('adjusted count: 8\n') });
  assert.equal(revised.review, 'unresolved');
  assert.equal(revised.synthesis, 'incomplete');
  const owner = writers[0].owner;
  const selfReview = assessDelegationHandoff({ ...handoff, reviewer: { ...reviewer, owner },
    returns: [...writerReturns, { ...reviewReturn, owner }] });
  assert.equal(selfReview.review, 'unresolved');
  assert.equal(selfReview.handoff, 'blocked');
});
