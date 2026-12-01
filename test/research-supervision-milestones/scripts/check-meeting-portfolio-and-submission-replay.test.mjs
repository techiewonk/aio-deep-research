import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  replayMeeting, replayPortfolio, replaySubmission,
} from '../../../skills/research-supervision-milestones/scripts/check-meeting-portfolio-and-submission-replay.mjs';

const asset = new URL('../../../skills/research-supervision-milestones/assets/meeting-portfolio-and-submission-replay.md', import.meta.url);
const text = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
const blocks = [...text.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
assert.equal(blocks.length, 1);
const body = blocks[0][1];
assert.equal(Buffer.byteLength(body), 3062);
assert.equal(createHash('sha256').update(body).digest('hex'), '96fa50a6fbeb32e1c9e7a7a5c18362d3617f2b9cced8e4fdd5c5683c36e1cdeb');
const fixture = () => JSON.parse(body);
const meeting = () => replayMeeting(fixture().meeting);
const portfolio = () => replayPortfolio(fixture().portfolio);
const submission = () => replaySubmission(fixture().submission);

function meetingConsolidated() {
  const out = meeting();
  assert.deepEqual(out.snapshots, ['minutes-r1', 'minutes-r2-draft']);
  assert.deepEqual(out.carry.map(a => a.id), ['A-1']);
  assert.deepEqual(out.followUps.map(a => a.id), ['A-3', 'A-4', 'A-5']);
  assert.deepEqual(out.flags.filter(f => f.missing === 'owner'), [
    { id: 'A-5', location: 'minutes-r2-draft#actions-3', missing: 'owner' },
  ]);
  assert.equal(out.minutes, 'provisional');
  assert.equal(out.access, 'provisional');
}

function conflictAndImpact(out) {
  assert.deepEqual(out.conflicts, [{
    weekOf: '2030-05-06', reviewer: 'reviewer-a', capacity: 4, booked: 8, dependencies: ['R-A', 'R-B'],
  }]);
  const [a, b] = out.studies;
  assert.equal(a.review.reviewer, 'reviewer-a');
  assert.deepEqual(b.review, { id: 'R-B', hours: 4, reviewer: 'reviewer-b', previousReviewer: 'reviewer-a', decision: 'D-move-b' });
  assert.deepEqual(a.dissemination, [{ id: 'M-A', revision: 1, date: '2030-05-15', dependsOn: 'R-A' }]);
  assert.deepEqual(b.dissemination, [
    { id: 'M-B', revision: 1, date: '2030-05-15', dependsOn: 'R-B' },
    { id: 'M-B', revision: 2, supersedes: 1, date: '2030-05-17', dependsOn: 'R-B', decision: 'D-move-b' },
  ]);
}

function retireOnlyEvidenced(out) {
  const [a, b] = out.studies;
  assert.deepEqual([a.id, a.status, a.closure, a.nextMilestone], [
    'study-a', 'retired', { decision: 'D-retire-a', evidence: 'result-a-r2#closure' }, null,
  ]);
  assert.deepEqual([b.id, b.status, b.closure, b.nextMilestone], [
    'study-b', 'active', null, { id: 'M-replicate-b', state: 'unresolved', date: '2030-05-13' },
  ]);
}

function portfolioConsolidated() {
  const out = portfolio();
  retireOnlyEvidenced(out);
  conflictAndImpact(out);
}

function submissionBlocked(out) {
  assert.deepEqual(out.milestones.map(m => [m.id, m.latestStart, m.requiredFinish]), [
    ['draft', '2030-05-17', '2030-05-21'],
    ['mandatory-review', '2030-05-21', '2030-05-24'],
  ]);
  assert.equal(out.milestones[0].state, 'complete');
  assert.equal(out.milestones[0].evidence, 'manuscript-r2');
  assert.deepEqual(out.blocks, [{ id: 'mandatory-review', reason: 'slipped', requiredFinish: '2030-05-24', finish: '2030-05-25' }]);
  assert.equal(out.status, 'blocked');
}

test('e3aacf35 original: private brief, missed check, prior decision and assigned follow-up', () => {
  const { brief } = meeting();
  assert.equal(brief.audience, 'private');
  assert.deepEqual(brief.digest, [{ id: 'QC-1', due: '2030-05-06', state: 'missed', evidence: 'qa-log-r1#review' }]);
  assert.deepEqual(brief.priorDecision, { id: 'D-1', state: 'confirmed', text: 'Keep the original comparison in scope.' });
  assert.deepEqual(brief.decisionSought, { id: 'D-2', question: 'Should the comparison wait for the rerun?', state: 'pending' });
  assert.deepEqual(brief.assignedFollowUp, [{ id: 'A-3', owner: 'student', due: '2030-05-10', state: 'open',
    location: 'minutes-r2-draft#actions-1', task: 'Attach the rerun check for the supervisor.' }]);
});
test('e3aacf35 consolidated', meetingConsolidated);

test('17366a96 original: same-week conflict, reallocation and linked dissemination revisions', () => {
  conflictAndImpact(portfolio());
});
test('17366a96 consolidated', portfolioConsolidated);

test('3d4edf98 original: evidence-linked selective retirement and retained replication milestone', () => {
  retireOnlyEvidenced(portfolio());
});
test('3d4edf98 consolidated', portfolioConsolidated);

test('48b847e0 original: fixed date and two dependent milestones, with the slipped review blocking', () => {
  const out = submission();
  assert.equal(out.date, '2030-05-24');
  assert.deepEqual(out.milestones.map(m => [m.id, m.dependsOn, m.days]), [
    ['draft', null, 4], ['mandatory-review', 'draft', 3],
  ]);
  assert.equal(out.milestones[1].mandatory, true);
  submissionBlocked(out);
});
test('48b847e0 consolidated', () => submissionBlocked(submission()));

test('4c37eb40 original: missing due date flagged and prior action retains ID and source', () => {
  const out = meeting();
  assert.ok(out.flags.some(f => f.id === 'A-4' && f.missing === 'due date' && f.location === 'minutes-r2-draft#actions-2'));
  assert.deepEqual(out.carry.map(a => [a.id, a.location, a.state]), [['A-1', 'minutes-r1#actions-1', 'open']]);
});
test('4c37eb40 consolidated', meetingConsolidated);

test('513e9fa4 original: unresolved analysis carried forward and its draft marked at risk', () => {
  const out = meeting();
  assert.deepEqual(out.snapshots, ['minutes-r1', 'minutes-r2-draft']);
  assert.deepEqual(out.carry.map(a => [a.id, a.kind, a.state]), [['A-1', 'analysis', 'open']]);
  assert.deepEqual(out.impacts, [{ milestone: 'draft-r2', state: 'at-risk', blockedBy: 'A-1' }]);
  assert.equal(out.minutes, 'provisional');
});
test('513e9fa4 consolidated', meetingConsolidated);

test('5267eed8 original: methodological and prose dispositions anchored to the draft and next agenda', () => {
  const out = meeting();
  assert.deepEqual(out.feedback, [
    { type: 'methodological', location: 'draft-r2#methods-2', issue: 'Missing sensitivity check',
      supervisorDisposition: 'rerun before revision', action: 'A-1', recordStatus: 'provisional' },
    { type: 'prose', location: 'draft-r2#intro-1', issue: 'Unclear scope sentence',
      supervisorDisposition: 'revise wording', action: 'A-4', recordStatus: 'provisional' },
  ]);
  assert.ok(out.carry.some(a => a.id === 'A-1' && a.state === 'open'));
  assert.deepEqual(out.agenda.filter(a => a.kind === 'carry-over'), [
    { kind: 'carry-over', action: 'A-1', evidence: 'minutes-r1#actions-1' },
  ]);
});
test('5267eed8 consolidated', meetingConsolidated);

test('97f6a1ad original: oversight agenda links versioned protocol and an action without granting approval', () => {
  const out = meeting();
  assert.deepEqual(out.agenda.filter(a => a.kind === 'oversight'), [{ kind: 'oversight',
    question: 'May the local training extract be used for the comparison?', evidence: 'protocol-r3#access',
    action: 'A-5', approval: 'pending' }]);
  assert.ok(out.followUps.some(a => a.id === 'A-5' && a.state === 'open' &&
    a.task === 'Identify who can answer the access question.'));
  assert.equal(out.access, 'provisional');
});
test('97f6a1ad consolidated', meetingConsolidated);

test('counterexample: missing closure evidence and no spare reviewer capacity', () => {
  const input = fixture().portfolio;
  input.projects[0].closure.evidence = null;
  input.capacity['reviewer-b'] = 3;
  const out = replayPortfolio(input);
  assert.equal(out.studies[0].status, 'active');
  assert.equal(out.studies[0].closure, null);
  assert.equal(out.conflicts.length, 1);
  assert.equal(out.studies[1].review.reviewer, 'reviewer-a');
  assert.equal(out.studies[1].dissemination.length, 1);
});

test('counterexample: only timely evidenced review clears the review blocker', () => {
  const input = fixture().submission;
  const review = input.milestones[1];
  review.forecastFinish = '2030-05-24';
  assert.equal(replaySubmission(input).status, 'blocked');
  Object.assign(review, { state: 'complete', evidence: 'review-log-r1', finished: '2030-05-25' });
  assert.equal(replaySubmission(input).status, 'blocked');
  review.finished = '2030-05-24';
  assert.equal(replaySubmission(input).status, 'ready-for-review');
});
