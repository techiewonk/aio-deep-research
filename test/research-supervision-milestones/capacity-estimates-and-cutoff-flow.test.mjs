import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { estimateBatchWork, planCapacity, replanCapacity, reviewFlow } from '../../skills/research-supervision-milestones/scripts/check-capacity-estimates-and-cutoff-flow.mjs';
import { planWindow } from '../../skills/research-supervision-milestones/scripts/check-access-and-review-capacity-replan.mjs';
import { replayMeeting } from '../../skills/research-supervision-milestones/scripts/check-meeting-portfolio-and-submission-replay.mjs';
import { replayMilestoneBundle } from '../../skills/research-supervision-milestones/scripts/replay-pinned-milestone-review.mjs';
import { replayBlockedTransfer } from '../../skills/research-supervision-milestones/scripts/check-blocked-transfer-decision-brief.mjs';

// Open acceptance gaps (criterion SHA-256 prefixes):
// 67f169ed: no runnable paper-based retrieval, misconception log and fresh-paper check.
// c996b9bf: no evidence-driven reassignment of a dated three-session study plan.
// d350bfe5: no executable transfer-pass gate or dated recheck despite successful recall.
// 3e3acec0: no source-revision/locator-driven out-of-cycle queue; access delays are not corrections.
// 1849e036: flow snapshots do not produce a verified-result delta or named pending decision digest.
// 8c413258: no weekly recurrence/coverage ledger that retains unreadable checkpoints as pending.
// 1e04b0cf: no assistance mode gate or precise unaided retest proposal after failure.
// 0da6fc73: meeting replay carries actions but does not version changed review agreements.

test('two extraction batches calibrate active minutes separately from approval and novel work', () => {
  const basis = 'extraction-r1#accepted-row-active-time';
  const approval = { id: 'approval-1', owner: 'review-lead', status: 'pending', waitMinutes: 120 };
  const input = { basis, approval, remainingUnits: 8, batches: [
    { id: 'batch-a', evidence: 'batch-a-r1#timer', basis, units: 6, activeMinutes: 24 },
    { id: 'batch-b', evidence: 'batch-b-r2#timer', basis, units: 10, activeMinutes: 60 },
  ] };
  const forecast = estimateBatchWork(input);
  assert.equal(forecast.basis, basis);
  assert.equal(forecast.remainingUnits, 8);
  assert.deepEqual(forecast.calibration.map(b => [b.id, b.evidence, b.minutesPerUnit]), [
    ['batch-a', 'batch-a-r1#timer', 4], ['batch-b', 'batch-b-r2#timer', 6],
  ]);
  assert.deepEqual(forecast.activeMinutesRange, { min: 32, max: 48 });
  assert.deepEqual(forecast.approval, approval);
  assert.equal(forecast.novelWork, 'unknown');
  const actual = { evidence: 'batch-c-r1#timer', basis, units: 8, activeMinutes: 43 };
  const { comparison, ...preserved } = estimateBatchWork({ ...input, actual });
  const { comparison: pending, ...expected } = forecast;
  assert.deepEqual(pending, { state: 'pending' });
  assert.deepEqual(preserved, expected);
  assert.deepEqual(comparison, { state: 'within-range', evidence: actual.evidence, activeMinutes: 43 });
  assert.equal(estimateBatchWork({ ...input, actual: { ...actual, basis: 'wall-clock' } }).comparison.state, 'not-comparable');
});

const task = (id, hours, extra = {}) => ({ id, owner: `${id}-owner`, estimateMinutes: hours * 60, ...extra });
const states = plan => plan.tasks.map(({ id, state }) => [id, state]);

test('whole-package capacity reserves predecessors, recalculates on change and keeps deferral history', () => {
  const tasks = [task('extraction', 5), task('synthesis', 4, { after: ['extraction'] })];
  const input = { capacityMinutes: 480, tasks };
  const original = planCapacity(input);
  const change = '2030-04-02#extraction-estimate';
  const replan = replanCapacity(original, { ...input, tasks: [task('extraction', 4), tasks[1]] }, change);
  assert.deepEqual(states(original), [['extraction', 'ready'], ['synthesis', 'deferred']]);
  assert.deepEqual(original.tasks[1], {
    ...tasks[1], requires: [], state: 'deferred', reason: 'insufficient-capacity', availableMinutes: 180,
  });
  assert.deepEqual([original.usedMinutes, original.remainingMinutes], [300, 180]);
  assert.equal(replan.change, change);
  assert.deepEqual(replan.previous, original);
  assert.deepEqual(states(replan.revised), [['extraction', 'ready'], ['synthesis', 'scheduled-after-prerequisite']]);
  assert.deepEqual([replan.revised.usedMinutes, replan.revised.remainingMinutes], [480, 0]);
  assert.deepEqual(replan.transitions, [{ id: 'synthesis', from: 'deferred', to: 'scheduled-after-prerequisite' }]);

  const experiments = [task('run-a', 8), task('run-b', 8)];
  const first = planCapacity({ capacityMinutes: 720, tasks: experiments });
  const second = replanCapacity(first, { capacityMinutes: 960, tasks: experiments }, '2030-04-09#confirmed-hours');
  assert.deepEqual(states(second.previous), [['run-a', 'ready'], ['run-b', 'deferred']]);
  assert.deepEqual([first.usedMinutes, first.remainingMinutes], [480, 240]);
  assert.equal(first.tasks[1].reason, 'insufficient-capacity');
  assert.deepEqual(states(second.revised), [['run-a', 'ready'], ['run-b', 'ready']]);
  assert.equal(second.revised.usedMinutes, 960);
  assert.deepEqual(second.transitions, [{ id: 'run-b', from: 'deferred', to: 'ready' }]);
});

test('one failed shared gate frees only the affected reservations for eligible alternative work', () => {
  const requires = ['catalog-check'];
  const tasks = [task('stream-a', 4, { requires }), task('stream-b', 4, { requires }),
    task('stream-c-base', 4), task('stream-c-alternate', 7)];
  const original = planCapacity({ capacityMinutes: 720, tasks,
    gates: [{ id: 'catalog-check', state: 'pass', evidence: 'check-r1#pass' }],
  });
  const evidence = '2030-04-04#failed-check';
  const { revised, transitions } = replanCapacity(original, { capacityMinutes: 720, tasks,
    gates: [{ id: 'catalog-check', state: 'fail', evidence }],
  }, evidence);
  assert.deepEqual(states(original), [
    ['stream-a', 'ready'], ['stream-b', 'ready'], ['stream-c-base', 'ready'], ['stream-c-alternate', 'deferred'],
  ]);
  assert.deepEqual(states(revised), [
    ['stream-a', 'blocked'], ['stream-b', 'blocked'], ['stream-c-base', 'ready'], ['stream-c-alternate', 'ready'],
  ]);
  for (const row of revised.tasks.slice(0, 2)) {
    assert.equal(row.reason, 'prerequisite');
    assert.deepEqual(row.blockers, [{ gate: 'catalog-check', state: 'fail', evidence }]);
  }
  assert.deepEqual([original.usedMinutes, original.remainingMinutes], [720, 0]);
  assert.deepEqual([revised.capacityMinutes, revised.usedMinutes, revised.remainingMinutes], [720, 660, 60]);
  assert.deepEqual(transitions, [
    { id: 'stream-a', from: 'ready', to: 'blocked' }, { id: 'stream-b', from: 'ready', to: 'blocked' },
    { id: 'stream-c-alternate', from: 'deferred', to: 'ready' },
  ]);
});

test('existing ordered window funds curation and a quick check, not part of a larger bet', () => {
  const checks = [
    { id: 'curation', owner: 'reviewer-a', hours: 4 },
    { id: 'quick-check', owner: 'reviewer-b', hours: 3 },
    { id: 'larger-bet', owner: 'reviewer-b', hours: 6 },
  ];
  const plan = planWindow({ id: 'toy-week', reviewers: { 'reviewer-a': 4, 'reviewer-b': 6 }, checks, overflow: 'deferred' });
  assert.deepEqual([plan.capacity, plan.used, plan.remaining], [10, 7, 3]);
  assert.deepEqual(plan.checks, [
    { ...checks[0], state: 'committed' }, { ...checks[1], state: 'committed' },
    { ...checks[2], state: 'deferred', replanTrigger: { event: 'review window confirms free hours', minimumFreeHours: 6 } },
  ]);
});

const event = (date, state, evidence, blocker) => ({ date, state, evidence, ...(blocker && { blocker }) });

test('fixed-cutoff review measures completed cycles and current blocker age separately', () => {
  const review = reviewFlow({ from: '2030-06-01', asOf: '2030-06-08', histories: [
    { id: 'extraction', events: [
      event('2030-06-02', 'active', 'extract#start'), event('2030-06-05', 'done', 'extract#checked'),
    ] },
    { id: 'import', events: [event('2030-06-08', 'done', 'import#checked')] },
    { id: 'index', events: [
      event('2030-06-01', 'active', 'index#start'),
      event('2030-06-02', 'blocked', 'index#old-block', 'fixture-access'),
      event('2030-06-03', 'active', 'index#resumed'),
      event('2030-06-04', 'blocked', 'index#new-block', 'fixture-access'),
      event('2030-06-07', 'blocked', 'index#reminder', 'fixture-access'),
      event('2030-06-09', 'done', 'index#later-check'),
    ] },
    { id: 'old-checklist', events: [
      event('2030-06-03', 'ready', 'list#ready'), event('2030-06-06', 'superseded', 'list#replacement'),
    ] },
  ] });
  assert.deepEqual([review.throughput, review.cycleCount, review.meanCycleDays], [2, 1, 3]);
  assert.deepEqual(review.completed, [
    { id: 'extraction', date: '2030-06-05', evidence: 'extract#checked', cycleDays: 3 },
    { id: 'import', date: '2030-06-08', evidence: 'import#checked', cycleDays: null },
  ]);
  const current = { id: 'index', date: '2030-06-07', state: 'blocked', evidence: 'index#reminder', blocker: 'fixture-access' };
  assert.deepEqual(review.current, [current]);
  assert.deepEqual(review.blocked, [{ ...current, since: '2030-06-04', ageDays: 4 }]);
});

const replayInput = name => {
  const asset = new URL(`../../skills/research-supervision-milestones/assets/${name}.md`, import.meta.url);
  const input = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').match(/^```json\n([\s\S]+?)\n```$/m);
  assert.ok(input, 'missing pinned synthetic replay input');
  return input[1];
};

test('both private drafts keep delayed readiness tentative and omit restricted sponsor details', () => {
  const { labDraft, sponsorDraft } = replayBlockedTransfer(Buffer.from(`${replayInput('blocked-transfer-decision-brief')}\n`));
  assert.equal(labDraft.transfer.status, 'blocked');
  assert.deepEqual(labDraft.milestone, { id: 'M-07', date: '2030-05-24', status: 'tentative' });
  assert.deepEqual(sponsorDraft, { status: 'unsent-draft', milestone: labDraft.milestone });

  const { intake, aligned } = replayMilestoneBundle(Buffer.from(replayInput('milestone-review-rehearsal'))).drafts;
  assert.equal(intake.review, 'hold-both');
  assert.equal(aligned.review, 'aligned-for-review');
  assert.deepEqual(aligned.discrepancies, []);
  for (const view of [aligned.lab, aligned.sponsor]) {
    assert.equal(view.state, 'unsent-draft');
    const { id, date, commitment } = view.milestones.find(m => m.id === 'pilot');
    assert.deepEqual({ id, date, commitment }, { id: 'pilot', date: '2031-03-15', commitment: 'tentative' });
    assert.equal(view.pilot.disposition, 'failed');
  }
  const { restrictedDiagnostic, ...shareable } = aligned.lab.pilot;
  assert.ok(restrictedDiagnostic);
  assert.deepEqual(aligned.sponsor.pilot, shareable);
  assert.ok(!JSON.stringify(aligned.sponsor).includes(restrictedDiagnostic));
});

test('meeting replay traces actions, flags a missing owner and carries only unresolved prior work', () => {
  const priorOpen = { id: 'prior-open', state: 'open', owner: 'analyst', due: '2030-05-06', location: 'minutes-r1#open' };
  const priorClosed = { id: 'prior-closed', state: 'closed', owner: 'analyst', due: '2030-05-06', location: 'minutes-r1#closed' };
  const dated = { id: 'dated', state: 'open', owner: 'reviewer', due: '2030-05-10', location: 'minutes-r2#dated' };
  const ownerless = { id: 'ownerless', state: 'open', due: '2030-05-11', location: 'minutes-r2#ownerless' };
  const access = { question: 'Can the fictional example be used?', evidence: 'protocol-r1#scope', action: 'ownerless' };
  const result = replayMeeting({
    previous: { id: 'minutes-r1', confirmed: true, decision: { id: 'decision-r1' }, actions: [priorOpen, priorClosed] },
    current: { id: 'minutes-r2', confirmed: false, date: '2030-05-08', actions: [dated, ownerless],
      qualityCheck: { evidence: 'review-r1#pending' }, decisionSought: { id: 'decision-r2' }, feedback: [], access },
  });
  assert.deepEqual(result.snapshots, ['minutes-r1', 'minutes-r2']);
  assert.deepEqual(result.carry, [priorOpen]);
  assert.deepEqual(result.followUps, [dated, ownerless]);
  assert.deepEqual(result.brief.assignedFollowUp, [dated]);
  assert.deepEqual(result.flags, [{ id: 'ownerless', location: ownerless.location, missing: 'owner' }]);
  assert.deepEqual(result.agenda, [
    { kind: 'carry-over', action: priorOpen.id, evidence: priorOpen.location }, { kind: 'oversight', ...access, approval: 'pending' },
  ]);
  assert.deepEqual([result.minutes, result.access], ['provisional', 'provisional']);
});
