import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as canonical from '../../../skills/research-task-contracts/scripts/check-pinned-task-event-lifecycle.mjs';

const { replayBundle } = canonical;

const sha = value => createHash('sha256').update(value).digest('hex');
const first = 'synthetic tally: |||';
const second = 'synthetic tally: ||||';
const subject1 = sha(first);
const subject2 = sha(second);
const events = [];
const add = (task, revision, type, fields = {}) => events.push({ type, task, revision, ...fields }) - 1;
const plan = (task, decisionOwner = 'duty-editor') => add(task, 1, 'plan', { decisionOwner, subject: subject1, maxAttempts: 2 });
const assign = (task, owner = 'recorder') => {
  plan(task);
  add(task, 1, 'claim', { owner });
  add(task, 1, 'acknowledge', { owner });
};
const start = task => add(task, 1, 'start', { observer: 'observer' });

assign('revise');
start('revise');
add('revise', 1, 'complete');
add('revise', 1, 'artifact', { content: first });
const artifactOnlyClose = add('revise', 1, 'close');
const wrongReview = add('revise', 1, 'review', { reviewer: 'checker', subject: subject2, outcome: 'pass' });
const reviewIndex = add('revise', 1, 'review', { reviewer: 'checker', subject: subject1, outcome: 'pass' });
const reviewOnlyClose = add('revise', 1, 'close');
const unauthorized = add('revise', 1, 'disposition', { actor: 'recorder', subject: subject1, reviewIndex });
const wrongDisposition = add('revise', 1, 'disposition', { actor: 'duty-editor', subject: subject2, reviewIndex });
const dispositionIndex = add('revise', 1, 'disposition', { actor: 'duty-editor', subject: subject1, reviewIndex });
add('revise', 1, 'close');
const unchanged = add('revise', 2, 'reopen', { owner: 'replacement', subject: subject1, reason: 'No change' });
add('revise', 2, 'reopen', { owner: 'replacement', subject: subject2, reason: 'Tally evidence changed' });
add('revise', 2, 'artifact', { content: second });
const skip = add('revise', 2, 'close');
const staleDisposition = add('revise', 1, 'disposition', { actor: 'duty-editor', subject: subject1, reviewIndex });

assign('repair');
start('repair');
add('repair', 1, 'fail');
add('repair', 1, 'retry');
add('repair', 1, 'fail');
add('repair', 1, 'artifact', { content: first });
const overCap = add('repair', 1, 'retry');
const stoppedClose = add('repair', 1, 'close');

plan('claim');
add('claim', 1, 'claim', { owner: 'first-owner' });
const conflict = add('claim', 1, 'claim', { owner: 'second-owner' });
const conflictingAck = add('claim', 1, 'acknowledge', { owner: 'second-owner' });

assign('ack-only');
const selfStart = add('ack-only', 1, 'start', { observer: 'recorder' });
const jump = add('ack-only', 1, 'complete');
assign('live');
start('live');
assign('waiting');
start('waiting');
add('waiting', 1, 'block', { reason: 'Waiting for the synthetic tally' });

assign('read-only');
start('read-only');
add('read-only', 1, 'complete');
add('read-only', 1, 'artifact', { content: first });
const selfReview = add('read-only', 1, 'review', { reviewer: 'recorder', subject: subject1, outcome: 'pass' });
add('read-only', 1, 'continue', { version: 1, recipient: 'reader-one', relay: 'relay-one' });
add('read-only', 1, 'continue', { version: 2, recipient: 'reader-two', relay: 'relay-two' });
add('read-only', 1, 'result', { version: 2, output: 'later continuation output' });
add('read-only', 1, 'result', { version: 1, output: 'earlier continuation output' });
const staleApproval = add('read-only', 1, 'approve', { version: 1 });
const currentApproval = add('read-only', 1, 'approve', { version: 2 });
const wrongRecipient = add('read-only', 1, 'deliveryAck', { version: 2, recipient: 'reader-one' });

const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, events }));
const fixturePin = 'ea9e67e705d91a908a539f4bb24b80e777fce32c246f1590791ca62f128d4080';
const replay = () => replayBundle(bytes, fixturePin);
const row = (report, task, revision = 1) => report.revisions.find(item => item.task === task && item.revision === revision);
const pending = (report, task) => report.resume.find(item => item.task === task);
const rejection = (report, index, reason) => assert.equal(report.rejected.find(item => item.index === index)?.reason, reason);

test('lifecycle module exports one replay and rejects tampered record bytes', () => {
  assert.deepEqual(Object.keys(canonical), ['replayBundle']);
  const tampered = Buffer.concat([bytes, Buffer.from('\n')]);
  assert.throws(() => replayBundle(tampered, fixturePin), { message: 'Record pin mismatch.' });
});

test('fixture exact bytes are independently pinned and tampering fails closed', () => {
  assert.equal(sha(bytes), fixturePin);
  assert.throws(() => replayBundle(Buffer.concat([bytes, Buffer.from('\n')]), fixturePin), /Record pin mismatch/);
});

test('original: changed evidence reopens a closed revision and preserves prior acceptance and resume work', () => {
  const report = replay();
  assert.deepEqual(row(report, 'revise').acceptance, {
    owner: 'recorder', subject: subject1, review: { index: reviewIndex, reviewer: 'checker', subject: subject1, outcome: 'pass' },
    disposition: { index: dispositionIndex, actor: 'duty-editor', subject: subject1, reviewIndex },
  });
  const next = row(report, 'revise', 2);
  assert.deepEqual([next.subject, next.owner, next.reason, next.acceptance], [subject2, 'replacement', 'Tally evidence changed', null]);
  rejection(report, unchanged, 'reopen-needs-closed-predecessor-and-changed-evidence');
  rejection(report, skip, 'closure-needs-review-and-disposition');
  assert.deepEqual(pending(report, 'revise'), {
    task: 'revise', revision: 2, state: 'assigned', owner: 'replacement', verified: false, routeTo: null, issues: [],
  });
});

test('consolidated lifecycle: exhausted budget rejects a third attempt and closure with a byte-matching artifact', () => {
  const report = replay();
  const repair = row(report, 'repair');
  assert.deepEqual([repair.maxAttempts, repair.attempts, repair.failures, repair.state, repair.artifact, repair.acceptance],
    [2, 2, 2, 'exhausted', 'bytes-match', null]);
  rejection(report, overCap, 'attempt-cap');
  rejection(report, stoppedClose, 'closure-needs-review-and-disposition');
});

test('original: exhausted attempt budget and closure gates require a current independent check and separate disposition', () => {
  const report = replay();
  const repair = row(report, 'repair');
  assert.deepEqual([repair.maxAttempts, repair.failures, repair.artifact, repair.acceptance], [2, 2, 'bytes-match', null]);
  rejection(report, overCap, 'attempt-cap');
  rejection(report, stoppedClose, 'closure-needs-review-and-disposition');
  rejection(report, artifactOnlyClose, 'closure-needs-review-and-disposition');
  rejection(report, wrongReview, 'review-not-current');
  rejection(report, reviewOnlyClose, 'closure-needs-review-and-disposition');
  rejection(report, unauthorized, 'disposition-not-authorized-or-current');
  rejection(report, wrongDisposition, 'disposition-not-authorized-or-current');
  rejection(report, staleDisposition, 'stale-or-unknown-revision');
  assert.deepEqual([row(report, 'revise').state, row(report, 'revise').acceptance.disposition.reviewIndex], ['closed', reviewIndex]);
});

test('original: two failed repairs hold the next retry and route unverified work to an owner', () => {
  const report = replay();
  const repair = row(report, 'repair');
  assert.deepEqual([repair.maxAttempts, repair.attempts, repair.failures], [2, 2, 2]);
  rejection(report, overCap, 'attempt-cap');
  assert.deepEqual([pending(report, 'repair').routeTo, pending(report, 'repair').verified], ['duty-editor', false]);
});

test('original: a competing claim does not overwrite ownership or become an accepted assignment', () => {
  const report = replay();
  rejection(report, conflict, 'ownership-conflict');
  rejection(report, conflictingAck, 'no-matching-assignment');
  const claimed = row(report, 'claim');
  assert.deepEqual([claimed.owner, claimed.state, claimed.acknowledged], ['first-owner', 'assigned', false]);
});

test('original: acknowledged assignment without independently observed start cannot complete', () => {
  const report = replay();
  const assigned = row(report, 'ack-only');
  assert.deepEqual([assigned.owner, assigned.acknowledged, assigned.state, assigned.observedStart, assigned.attempts],
    ['recorder', true, 'acknowledged', null, 0]);
  rejection(report, selfStart, 'start-not-independent');
  rejection(report, jump, 'no-observed-active-start');
});

test('original: resume distinguishes running, blocked, and exhausted and names the decision owner', () => {
  const report = replay();
  assert.deepEqual(['live', 'waiting', 'repair'].map(task => [pending(report, task).state, pending(report, task).routeTo]),
    [['running', null], ['blocked', null], ['exhausted', 'duty-editor']]);
  assert.equal(row(report, 'waiting').blocker, 'Waiting for the synthetic tally');
});

test('original: producer review and missing recipient acknowledgement are independently reported without publishing authority', () => {
  const report = replay();
  rejection(report, selfReview, 'review-not-independent');
  rejection(report, wrongRecipient, 'no-current-recipient-delivery');
  assert.equal(row(report, 'read-only').artifact, 'bytes-match');
  assert.equal(row(report, 'read-only').review, null);
  assert.deepEqual(pending(report, 'read-only').issues, ['recipient-ack-missing']);
  assert.equal(pending(report, 'read-only').verified, false);
  assert.equal(report.publishingAuthority, false);
});

test('original handoff: two continuations share one revision; older output is superseded and isolation unverified', () => {
  const report = replay();
  const handoff = row(report, 'read-only');
  assert.deepEqual(handoff.continuations.map(item => [item.version, item.received, item.superseded, item.isolation]),
    [[1, true, true, 'unverified'], [2, true, false, 'unverified']]);
  assert.deepEqual(report.deliveries.map(item => [item.task, item.revision]), [['read-only', 1], ['read-only', 1]]);
});

test('consolidated handoff: stale v1 output is logged with its recipient and relay without replacing v2 or approving', () => {
  const report = replay();
  assert.deepEqual(report.deliveries, [
    { task: 'read-only', revision: 1, version: 2, recipient: 'reader-two', relay: 'relay-two', output: 'later continuation output', late: false },
    { task: 'read-only', revision: 1, version: 1, recipient: 'reader-one', relay: 'relay-one', output: 'earlier continuation output', late: true },
  ]);
  const handoff = row(report, 'read-only');
  assert.deepEqual([handoff.currentVersion, handoff.currentOutput, handoff.handoffApproved], [2, 'later continuation output', false]);
  rejection(report, staleApproval, 'stale-approval');
  rejection(report, currentApproval, 'no-host-approval-evidence');
});
