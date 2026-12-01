import assert from 'node:assert/strict';
import test from 'node:test';
import {
  planMethodsReadiness, reassignStudySession, reopenCorrectedReviews, reviewPortfolioProgress,
  reviewWeeklyCommitments, reviewIndependence, reviewMeetingFollowThrough,
} from '../../../skills/research-supervision-milestones/scripts/check-readiness-review-and-meeting-followthrough.mjs';

const date = n => `2032-04-${String(n).padStart(2, '0')}`;
const sampling = 'sampling-frame design';
const condition = 'Identify out-of-frame units and propose a revised recruitment frame';
const recall = { date: date(2), kind: 'recall', paperId: 'toy-lantern', outcome: 'pass', evidence: 'quiz-r1#recall' };
const failedTransfer = { date: date(4), kind: 'transfer', paperId: 'toy-mosaic', exerciseId: 'frame-a',
  topic: sampling, condition, outcome: 'fail', verified: true, evidence: 'worksheet-r2#frame-excluded' };
const readyInput = { asOf: date(4), paper: { id: 'toy-lantern', evidence: 'toy-lantern-r1#methods' }, topic: sampling,
  dependentModule: 'precision-planning', retrieval: { date: date(2), task: 'Recall the recruitment frame without notes' },
  review: { date: date(3), mistakenInference: 'A random draw makes the recruitment list complete', evidence: 'review-r1#frame-error' },
  transfer: { date: date(4), condition },
  attempts: [recall, failedTransfer], recheck: { date: date(7), paperId: 'toy-compass', exerciseId: 'frame-b' } };

test('methods readiness schedules paper recall, logs a misconception and requires verified transfer on an unseen paper', () => {
  const before = planMethodsReadiness({ ...readyInput, asOf: date(1) });
  assert.deepEqual(before.retrieval, { ...readyInput.retrieval, paperId: 'toy-lantern', evidence: 'toy-lantern-r1#methods', attempt: null });
  assert.deepEqual(before.misconception, { ...readyInput.review, paperId: 'toy-lantern' });
  assert.ok(before.transfer.date > before.misconception.date);
  assert.equal(before.transfer.requiresFreshPaperAndExercise, true);
  assert.equal(before.module.state, 'blocked');
  assert.equal(before.recheckProposal, null);

  const blocked = planMethodsReadiness(readyInput);
  assert.deepEqual(blocked.retrieval.attempt, recall);
  assert.deepEqual(blocked.transfer.attempt, failedTransfer);
  assert.deepEqual(blocked.module, { id: 'precision-planning', state: 'blocked' });
  assert.deepEqual(blocked.recheckProposal, { ...readyInput.recheck, topic: sampling,
    condition: readyInput.transfer.condition, status: 'proposed', triggeredBy: failedTransfer.evidence });

  const pass = { ...failedTransfer, date: date(7), paperId: 'toy-compass', exerciseId: 'frame-b',
    outcome: 'pass', evidence: 'worksheet-r3#frame-verified' };
  const later = { ...readyInput, asOf: date(7), recheck: { date: date(9), paperId: 'toy-sundial', exerciseId: 'frame-c' } };
  for (const impostor of [{ ...pass, verified: false }, { ...pass, paperId: failedTransfer.paperId },
    { ...pass, paperId: readyInput.paper.id }, { ...pass, exerciseId: failedTransfer.exerciseId },
    { ...pass, topic: 'measurement' }, { ...pass, condition: 'Name one sampling method' }]) {
    assert.equal(planMethodsReadiness({ ...later, attempts: [...readyInput.attempts, impostor] }).module.state, 'blocked');
  }
  const verified = planMethodsReadiness({ ...later, attempts: [...readyInput.attempts, pass] });
  assert.equal(verified.module.state, 'ready');
  assert.equal(verified.transfer.state, 'verified-pass');
  assert.equal(verified.transfer.attempt.evidence, pass.evidence);
  assert.equal(verified.recheckProposal, null);
});

test('one of three remaining sessions moves to the weak topic with traceable evidence and a dated next check', () => {
  const sessions = [
    { id: 's1', date: date(5), topic: 'measurement', state: 'planned', flexible: false },
    { id: 's2', date: date(6), topic: 'notation', state: 'planned', flexible: true },
    { id: 's3', date: date(8), topic: 'interpretation', state: 'planned', flexible: true },
  ];
  const asOf = date(4), assessmentDate = date(9);
  const weakDesign = { topic: sampling, evidence: failedTransfer.evidence, date: failedTransfer.date,
    outcome: 'below-target', checkDate: date(7), checkTask: 'Diagnose coverage in a fresh scenario' };
  const plan = reassignStudySession({ asOf, assessmentDate, sessions, weakDesign });
  assert.equal(plan.remainingCount, 3);
  assert.deepEqual(plan.sessions, [sessions[0], { ...sessions[1], topic: sampling }, sessions[2]]);
  assert.deepEqual(plan.change, { session: 's2', from: 'notation', to: sampling, recordedOn: asOf,
    evidence: failedTransfer.evidence, evidenceDate: date(4), nextCheck: { date: date(7), task: weakDesign.checkTask, status: 'proposed' } });
  assert.equal(sessions[1].topic, 'notation');
  assert.throws(() => reassignStudySession({ asOf, assessmentDate, sessions, weakDesign: { ...weakDesign, checkDate: assessmentDate } }), /before assessment/);
});

test('an exact source correction reopens only the dependent monthly review out of cycle', () => {
  const dep = { source: 'toy-counter', revision: 'r2', locator: 'methods#frame' };
  const reviews = [
    { id: 'frame', state: 'complete', queue: 'monthly', scheduledDate: date(9), dependencies: [dep] },
    { id: 'rates', state: 'scheduled', queue: 'monthly', scheduledDate: date(23), dependencies: [
      { ...dep, revision: 'r3' }, { ...dep, locator: 'methods#rates' }, { ...dep, source: 'toy-odometer' },
    ] },
  ];
  const correction = { ...dep, date: date(11), evidence: 'toy-counter-erratum-r1#frame' };
  assert.deepEqual(reopenCorrectedReviews({ reviews, correction }), [
    { ...reviews[0], state: 'reopened', queue: 'out-of-cycle', trigger: correction }, reviews[1],
  ]);
});

test('portfolio digest links the verified delta, cutoff metrics and pending owner decision without reviving old work', () => {
  const result = (id, n, verified = true) => ({ id, date: date(n), verified, evidence: `toy-results-r1#${id}` });
  const ev = (n, state, evidence, blocker) => ({ date: date(n), state, evidence, ...(blocker && { blocker }) });
  const oldResult = result('pilot-count', 3), newResult = result('frame-audit', 9);
  const decision = { id: 'access-choice', task: 'catalog', date: date(10), owner: 'fixture custodian',
    question: 'Use a public example instead?', evidence: 'choice-r1#options', state: 'pending' };
  const digest = reviewPortfolioProgress({ previous: { id: 'progress-r1', asOf: date(4), results: [oldResult] },
    current: { id: 'progress-r2', asOf: date(11), results: [oldResult, newResult, result('draft-count', 11, false)],
      decisions: [decision, { ...decision, id: 'old-choice', task: 'old-sheet' }] }, asOf: date(12), histories: [
      { id: 'audit', events: [ev(4, 'active', 'audit-r1#start'), ev(9, 'done', newResult.evidence)] },
      { id: 'catalog', events: [ev(5, 'active', 'catalog-r1#start'), ev(6, 'blocked', 'catalog-r1#hold', 'toy-access'),
        ev(10, 'blocked', 'catalog-r2#hold', 'toy-access'), ev(13, 'done', 'catalog-r3#released')] },
      { id: 'old-sheet', events: [ev(5, 'ready', 'sheet-r1#ready'), ev(7, 'superseded', 'sheet-r2#replacement')] },
      { id: 'open-item', events: [ev(8, 'active', 'open-r1#start')] },
    ] });
  assert.deepEqual(digest.snapshots, ['progress-r1', 'progress-r2']);
  assert.deepEqual(digest.newResults, [newResult]);
  assert.deepEqual(digest.decisions, [decision]);
  assert.deepEqual([digest.throughput, digest.cycleCount, digest.meanCycleDays], [1, 1, 5]);
  assert.deepEqual(digest.completed, [{ id: 'audit', date: date(9), evidence: newResult.evidence, cycleDays: 5 }]);
  assert.deepEqual(digest.current.map(row => row.id), ['catalog', 'open-item']);
  assert.deepEqual(digest.blocked, [{ id: 'catalog', ...ev(10, 'blocked', 'catalog-r2#hold', 'toy-access'), since: date(6), ageDays: 6 }]);
});

test('three commitments over three weeks distinguish inaccessible evidence from blocker recurrence', () => {
  const commitments = ['catalog', 'worksheet', 'notes'].map(id => ({ id }));
  const blocked = r => ({ id: 'catalog', readable: true, state: 'blocked', blocker: 'toy-access', evidence: `week-r${r}#catalog` });
  const row = (id, r, readable = true) => ({ id, readable, state: 'done', evidence: `week-r${r}#${id}` });
  const review = reviewWeeklyCommitments({ commitments, weeks: [
    { week: date(1), checkpoints: [blocked(1), row('worksheet', 1), row('notes', 1)] },
    { week: date(8), checkpoints: null },
    { week: date(15), checkpoints: [blocked(3), row('worksheet', 3, false), row('notes', 3)] },
  ] });
  assert.deepEqual(review.weeks.map(row => row.coverage), ['recorded', 'unknown', 'partial']);
  assert.deepEqual(review.weeks[1].commitments, commitments.map(({ id }) => ({ id, state: 'pending', reason: 'missing' })));
  assert.deepEqual(review.weeks[2].commitments[1], { id: 'worksheet', state: 'pending', reason: 'unreadable', evidence: 'week-r3#worksheet' });
  assert.deepEqual(review.repeatedBlockers, [{ blocker: 'toy-access', observations: [
    { week: date(1), checkpoints: [{ id: 'catalog', evidence: 'week-r1#catalog' }] },
    { week: date(15), checkpoints: [{ id: 'catalog', evidence: 'week-r3#catalog' }] },
  ] }]);
});

test('a prompted success does not clear an unaided failure; only the specified verified replay can clear it', () => {
  const task = { id: 'toy-tile-recount', criterion: 'Recreate the count and match all four category totals' };
  const attempt = (n, prompts, outcome) => ({ taskId: task.id, criterion: task.criterion, date: date(n), prompts,
    outcome, evidence: `tile-log-r1#attempt-${n}`, verified: true });
  const guided = attempt(3, 2, 'pass'), unaided = attempt(4, 0, 'fail');
  const input = { asOf: date(4), task, attempts: [guided, unaided], retestDate: date(8) };
  const held = reviewIndependence(input);
  assert.deepEqual(held, { mode: 'guided', guided, unaided, retest: { date: date(8), taskId: task.id, criterion: task.criterion,
    prompts: 0, requiredOutcome: 'pass', requiresVerification: true, status: 'proposed', triggeredBy: unaided.evidence } });
  const pass = attempt(8, 0, 'pass');
  for (const record of [{ ...pass, verified: false }, { ...pass, criterion: 'recreate the grand total only' }, { ...pass, prompts: 1 }]) {
    assert.equal(reviewIndependence({ ...input, asOf: date(8), retestDate: date(9), attempts: [...input.attempts, record] }).mode, 'guided');
  }
  assert.deepEqual(reviewIndependence({ ...input, asOf: date(8), attempts: [...input.attempts, pass] }), {
    mode: 'independent', guided, unaided: pass, retest: null,
  });
});

test('meeting packet records changed terms provisionally and keeps discussed but unfinished prior work on the agenda', () => {
  const oldTerms = { terms: 'Review the outline monthly', evidence: 'toy-minutes-r1#agreement' };
  const newTerms = { terms: 'Review the outline every two weeks', evidence: 'toy-minutes-r2#agreement' };
  const unfinished = { id: 'check-counts', state: 'open', owner: 'fixture analyst', due: date(7), location: 'toy-minutes-r1#counts' };
  const closed = { id: 'label-sheets', state: 'closed', location: 'toy-minutes-r1#labels' };
  const ownerless = { id: 'access-question', state: 'open', due: date(14), location: 'toy-minutes-r2#access' };
  const access = { question: 'May we reuse the fictional worksheets?', action: ownerless.id, evidence: ownerless.location };
  const previous = { id: 'toy-minutes-r1', date: date(2), confirmed: true, decision: { id: 'prior-review' },
    actions: [unfinished, closed], reviewAgreement: oldTerms };
  const current = { id: 'toy-minutes-r2', date: date(9), confirmed: false, reviewAgreement: newTerms,
    actions: [{ ...unfinished, state: 'closed', location: 'toy-minutes-r2#discussion' }, ownerless],
    qualityCheck: { evidence: 'toy-minutes-r2#counts' }, decisionSought: { id: 'next-review' }, feedback: [], access };
  const result = reviewMeetingFollowThrough({ previous, current });
  assert.deepEqual(result.agreementChange, { previous: oldTerms, proposed: newTerms, recordedOn: date(9), state: 'provisional' });
  assert.deepEqual(result.effectiveAgreement, oldTerms);
  assert.deepEqual(result.carry, [unfinished]);
  assert.deepEqual(result.followUps, [ownerless]);
  assert.deepEqual(result.flags, [{ id: ownerless.id, location: ownerless.location, missing: 'owner' }]);
  assert.deepEqual(result.agenda, [{ kind: 'carry-over', action: unfinished.id, evidence: unfinished.location },
    { kind: 'oversight', ...access, approval: 'pending' }]);
  assert.deepEqual([result.minutes, result.access], ['provisional', 'provisional']);

  const confirmed = { ...current, confirmed: true };
  assert.deepEqual(reviewMeetingFollowThrough({ previous, current: confirmed }).carry, [unfinished]);
  confirmed.actions = [{ ...current.actions[0], completionEvidence: 'toy-counts-r2#complete' }, ownerless];
  const reconciled = reviewMeetingFollowThrough({ previous, current: confirmed });
  assert.deepEqual(reconciled.carry, []);
  assert.deepEqual(reconciled.effectiveAgreement, newTerms);
  assert.equal(reconciled.agreementChange.state, 'confirmed');
  assert.equal(reconciled.access, 'provisional');
});
