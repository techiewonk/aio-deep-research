import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayMilestoneBundle } from '../../../skills/research-supervision-milestones/scripts/replay-pinned-milestone-review.mjs';

const asset = new URL('../../../skills/research-supervision-milestones/assets/milestone-review-rehearsal.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').matchAll(/^```json\n([\s\S]+?)\n```$/gm)];
assert.equal(blocks.length, 1);
const bytes = Buffer.from(blocks[0][1], 'utf8');
const replay = () => replayMilestoneBundle(bytes);
const byId = (rows, id) => rows.find((row) => row.id === id);

// Criterion SHA-256 prefixes identify each original and consolidated check.
test('32a0c3fb original: compare two dates against the approved snapshot and align labels', () => {
  const { lab, sponsor } = replay().drafts.aligned;
  assert.equal(lab.snapshot, 'approved-review-r1');
  assert.equal(sponsor.snapshot, lab.snapshot);
  assert.deepEqual(lab.milestones, [
    { id: 'freeze', date: '2031-03-13', commitment: 'firm', previous: { date: '2031-03-10', commitment: 'firm' }, dateChange: 'moved' },
    { id: 'pilot', date: '2031-03-15', commitment: 'tentative', previous: { date: '2031-03-15', commitment: 'firm' }, dateChange: 'unchanged' },
  ]);
  assert.deepEqual(sponsor.milestones, lab.milestones);
});

test('355b6330 original: distinct unsent drafts share the failure, due action, and uncertainty', () => {
  const { lab, sponsor } = replay().drafts.aligned;
  assert.equal(lab.state, 'unsent-draft');
  assert.equal(sponsor.state, 'unsent-draft');
  const { restrictedDiagnostic, ...shared } = lab.pilot;
  assert.equal(restrictedDiagnostic, 'Toy diagnostic D-17: calibration token missing.');
  assert.deepEqual(shared, {
    id: 'pilot', disposition: 'failed', evidence: 'pilot-run-r2',
    dueAction: { text: 'Check the pilot setup before scheduling a rerun.', owner: 'toy-methods-lead', due: '2031-03-14' },
    unresolved: 'It is not yet clear whether the same fault would recur.',
  });
  assert.deepEqual(sponsor.pilot, shared);
});

test('6bb5b5fc original: flag a firm-versus-estimate discrepancy by ID and hold both drafts', () => {
  const { intake, aligned } = replay().drafts;
  assert.equal(byId(intake.lab.milestones, 'pilot').previous.commitment, 'firm');
  assert.equal(byId(intake.lab.milestones, 'pilot').date, '2031-03-15');
  assert.equal(byId(intake.sponsor.milestones, 'pilot').date, '2031-03-15');
  assert.deepEqual(intake.discrepancies, [{ id: 'pilot', field: 'commitment', lab: 'tentative', sponsor: 'firm' }]);
  assert.equal(intake.review, 'hold-both');
  assert.equal(intake.lab.state, 'unsent-draft');
  assert.equal(intake.sponsor.state, 'unsent-draft');
  assert.deepEqual(aligned.discrepancies, []);
  assert.equal(aligned.review, 'aligned-for-review');
});

test('afc57e12 original: a private recruitment decision request presents two proposed tradeoffs', () => {
  assert.deepEqual(replay().recruitmentRequest, {
    state: 'private-unsent', blocker: 'Recruitment start delayed by three calendar days.',
    owner: 'toy-supervisor', replyBy: '2031-03-14',
    question: 'Which option should we pursue, or should both stay on hold?', decision: 'pending',
    options: [
      { id: 'extend-window', benefit: 'Retains the planned sample target.', cost: 'Pushes the first review back three days.', state: 'proposed' },
      { id: 'stage-enrolment', benefit: 'Keeps the first review date for an initial cohort.', cost: 'Defers the full-cohort review.', state: 'proposed' },
    ],
  });
});

test('a14284d9 original: the three-day freeze slip consumes one day of analysis slack', () => {
  const { schedule } = replay();
  assert.deepEqual(byId(schedule, 'freeze'), {
    id: 'freeze', owner: 'toy-data-lead', deadline: '2031-03-10', forecast: '2031-03-13',
    conflictDays: 3, needs: 'delivery', slackDays: 0, path: ['delivery', 'freeze'],
  });
  assert.deepEqual(byId(schedule, 'analysis'), {
    id: 'analysis', owner: 'toy-analyst', deadline: '2031-03-14', forecast: '2031-03-16',
    conflictDays: 2, needs: 'freeze', slackDays: 1, path: ['delivery', 'freeze', 'analysis'],
  });
  assertIndependentBranch(schedule);
});

test('fe68d161 original: late external delivery affects two deadlines and needs an owned decision', () => {
  const { schedule, scheduleDecision } = replay();
  assert.deepEqual(byId(schedule, 'delivery'), {
    id: 'delivery', owner: 'toy-provider', deadline: '2031-03-09', forecast: '2031-03-12', source: 'external', conflictDays: 3,
  });
  assert.deepEqual(schedule.filter(({ needs }) => needs === 'freeze').map(({ id, deadline, forecast, path }) => ({ id, deadline, forecast, path })), [
    { id: 'analysis', deadline: '2031-03-14', forecast: '2031-03-16', path: ['delivery', 'freeze', 'analysis'] },
    { id: 'validation', deadline: '2031-03-17', forecast: '2031-03-19', path: ['delivery', 'freeze', 'validation'] },
  ]);
  assert.deepEqual(scheduleDecision, { owner: 'toy-supervisor', state: 'pending', question: 'Which dependent deadline should be replanned first?' });
  assertIndependentBranch(schedule);
});

test('73174b6b original: ordered lab outline separates the valid null from the failed run', () => {
  assert.deepEqual(replay().outline, [
    { title: 'Milestone context', snapshot: 'approved-review-r1' },
    { title: 'Valid comparison', evidence: 'comparison-run-r1', disposition: 'valid-null', interpretation: 'no-difference' },
    { title: 'Pilot failure', evidence: 'pilot-run-r2', disposition: 'failed-run', interpretation: null },
    { title: 'Decision for the lab', owner: 'toy-supervisor', state: 'pending', question: 'Should the lab repeat the pilot after checking the setup?' },
  ]);
});

test('03f89c11 original: private change notices put collectors before analysts with access markers', () => {
  assert.deepEqual(replay().notices, [
    { order: 1, recipient: 'collectors', state: 'private-unsent', decision: 'instrument-decision-r1', recordedOn: '2031-03-11',
      action: 'Use the revised checklist at the next session.', questionOwner: 'toy-methods-lead', access: 'confirmation-required' },
    { order: 2, recipient: 'analysts', state: 'private-unsent', decision: 'instrument-decision-r1', recordedOn: '2031-03-11',
      action: 'Apply the revised field mapping after collector handoff.', questionOwner: 'toy-methods-lead', access: 'no-additional-check-recorded' },
  ]);
});

for (const criterion of ['32a0c3fb', '355b6330', '6bb5b5fc', 'afc57e12', '03f89c11']) {
  test(`${criterion} consolidated: both drafts share the tentative milestone and only lab has restricted material`, () => {
    const { lab, sponsor } = replay().drafts.aligned;
    const pilot = byId(lab.milestones, 'pilot');
    assert.equal(pilot.commitment, 'tentative');
    assert.deepEqual(byId(sponsor.milestones, 'pilot'), pilot);
    assert.equal(sponsor.pilot.id, lab.pilot.id);
    const restricted = lab.pilot.restrictedDiagnostic;
    assert.equal(restricted, 'Toy diagnostic D-17: calibration token missing.');
    const serialized = JSON.stringify(sponsor);
    assert.doesNotMatch(serialized, /restrictedDiagnostic|D-17|calibration token missing/);
  });
}

function assertIndependentBranch(schedule) {
  assert.deepEqual(byId(schedule, 'glossary'), {
    id: 'glossary', owner: 'toy-editor', deadline: '2031-03-16', forecast: '2031-03-16', conflictDays: 0,
  });
}

for (const criterion of ['a14284d9', 'fe68d161']) {
  test(`${criterion} consolidated: three days minus one slack day leaves both downstream owners with two-day conflicts`, () => {
    const { schedule } = replay();
    assert.equal(byId(schedule, 'freeze').conflictDays, 3);
    assert.deepEqual(schedule.filter(({ needs }) => needs === 'freeze').map(({ id, owner, slackDays, conflictDays }) => ({ id, owner, slackDays, conflictDays })), [
      { id: 'analysis', owner: 'toy-analyst', slackDays: 1, conflictDays: 2 },
      { id: 'validation', owner: 'toy-validator', slackDays: 1, conflictDays: 2 },
    ]);
    assertIndependentBranch(schedule);
  });
}

test('73174b6b consolidated: dispositions differ and the owner has a pending, unapproved decision', () => {
  const [, comparison, pilot, decision] = replay().outline;
  assert.equal(comparison.disposition, 'valid-null');
  assert.equal(pilot.disposition, 'failed-run');
  assert.equal(decision.owner, 'toy-supervisor');
  assert.equal(decision.state, 'pending');
  assert.equal(Object.hasOwn(decision, 'approval'), false);
});

test('the replay accepts only the pinned fixture bytes', () => {
  const altered = Buffer.from(bytes);
  altered[1] ^= 1;
  for (const input of [altered, bytes.subarray(0, -1), Buffer.alloc(5000), bytes.toString('utf8')]) {
    assert.throws(() => replayMilestoneBundle(input), /fixture pin mismatch/);
  }
});
