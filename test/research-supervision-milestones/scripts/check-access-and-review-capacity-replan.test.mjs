import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { comparePortfolio, planToDeadline, planWindow, reopenForAccess, reviewCycle } from
  '../../../skills/research-supervision-milestones/scripts/check-access-and-review-capacity-replan.mjs';

const asset = new URL('../../../skills/research-supervision-milestones/assets/access-and-review-capacity-replan.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
assert.equal(blocks.length, 1);
assert.equal(createHash('sha256').update(blocks[0][1]).digest('hex'),
  '2643d2e35dabca9d5baca465f3f643a30fb277d0153e2ecc83ca06e28fa5a594');
const fixture = () => JSON.parse(blocks[0][1]);
const states = checks => checks.map(({ id, state }) => [id, state]);
const trigger = { event: 'review window confirms free hours', minimumFreeHours: 4 };

test('original 0c0d5886: month slip reopens the dependent commitment only', () => {
  const { access } = fixture();
  const result = reopenForAccess(access);
  assert.deepEqual(result.supersededAssumption, { id: 'access-r1', availableOn: '2030-01-10' });
  assert.deepEqual(result.current, { id: 'access-r2', supersedes: 'access-r1', availableOn: '2030-02-10' });
  assert.deepEqual(states(result.milestones), [['pilot', 'reopened'], ['local-notes', 'committed'], ['synthesis', 'tentative']]);
  assert.equal(result.milestones[0].previousState, 'committed');
  assert.equal(result.milestones[0].revisedAssumption, 'access-r2');
  assert.equal(result.milestones[0].assumption, 'access-r1');
  assert.deepEqual(result.milestones[2], access.milestones[2]);
  assert.deepEqual(access, fixture().access);
});

test('original 17b188de: distinguish feasible, stretch and prerequisite-blocked work', () => {
  const { cycle: { windows: [q1], unavailable, blocked } } = fixture();
  // Test the prerequisite first: it would fit if the planner ignored its blocker.
  const result = planWindow({ ...q1, checks: [blocked, ...q1.checks] }, { unavailable });
  assert.deepEqual([result.capacity, result.used, result.remaining], [6, 4, 2]);
  assert.deepEqual(states(result.checks), [['access-check', 'blocked'], ['methods', 'committed'], ['replication', 'stretch']]);
  assert.equal(result.checks[0].blockedBy, 'access clearance');
});

test('original 8170bf65: midcycle loses four hours and carries the retrospective action', () => {
  const { cycle } = fixture();
  const { baseline: [before], revised: [after], carryForward, reviewOn } = reviewCycle(cycle);
  assert.equal(reviewOn, '2030-02-14');
  assert.deepEqual([before.capacity, after.capacity, before.capacity - after.capacity], [10, 6, 4]);
  assert.equal(before.checks[1].state, 'committed');
  assert.deepEqual(after.checks[1], {
    id: 'replication', owner: 'reviewer-b', hours: 4, optional: true, state: 'deferred', replanTrigger: trigger,
  });
  assert.deepEqual(carryForward, {
    action: 'Confirm reviewer availability before freezing checks', owner: 'cycle-lead', nextWindow: '2030-Q2',
  });
});

test('original ad6f2bdf: postponement resolves overload without double booking', () => {
  const { portfolio } = fixture();
  const result = comparePortfolio(portfolio);
  assert.deepEqual(result.baseline.reviewerLoads[0], { date: '2030-01-12', demand: 12, capacity: 8, conflictHours: 4 });
  assert.deepEqual(result.proposed.reviewerLoads, [
    { date: '2030-01-12', demand: 6, capacity: 8, conflictHours: 0 },
    { date: '2030-01-19', demand: 6, capacity: 8, conflictHours: 0 },
  ]);
  assert.equal(result.deferral.study, 'study-b');
  assert.deepEqual(result.proposed.overlaps, []);
});

test('original b9233dbc: schedule one of three drafts without accepting any', () => {
  const { drafts } = fixture();
  const result = planWindow(drafts);
  assert.deepEqual([result.capacity, result.used, result.remaining], [3, 2, 1]);
  assert.deepEqual(states(result.checks), [['draft-a', 'committed'], ['draft-b', 'deferred'], ['draft-c', 'deferred']]);
  assert.deepEqual(result.checks.map(check => check.reviewState), ['unreviewed', 'unreviewed', 'unreviewed']);
});

test('original ce983dcd: fund analysis first and expose unfinished checking by deadline', () => {
  const { deadline } = fixture();
  assert.deepEqual(planToDeadline(deadline), {
    deadline: '2030-01-18',
    allocations: [{ id: 'analysis', spent: 3, unfinished: 0 }, { id: 'checking', spent: 1, unfinished: 1 }],
    unfinished: [{ id: 'checking', spent: 1, unfinished: 1 }],
  });
  // Even spare capacity cannot authorize checking before analysis is complete.
  assert.equal(planToDeadline({ ...deadline, tasks: [...deadline.tasks].reverse() }).allocations[0].spent, 0);
});

test('original e2a00bec: detect instrument overlap and overdue mitigation, preserve decision dates', () => {
  const { portfolio } = fixture();
  const result = comparePortfolio(portfolio);
  assert.deepEqual(result.baseline.overlaps, [
    { studies: ['study-a', 'study-b'], date: '2030-01-12', instrument: 'station-a', start: 11, end: 12 },
  ]);
  assert.deepEqual(result.overdue, [
    { study: 'study-b', id: 'confirm-station', due: '2030-01-08', status: 'open', owner: 'station-lead' },
  ]);
  assert.deepEqual(result.deferral, {
    study: 'study-b', from: '2030-01-12', to: '2030-01-19', decisionOwner: 'portfolio-lead', state: 'proposed',
  });
  assert.deepEqual(portfolio.studies, fixture().portfolio.studies);
});

test('original f35c3b52: loss applies in one quarter only and has an owned replan trigger', () => {
  const { cycle } = fixture();
  const { baseline, revised } = reviewCycle(cycle);
  assert.deepEqual(baseline.map(({ id, capacity }) => [id, capacity]), [['2030-Q1', 10], ['2030-Q2', 4]]);
  assert.deepEqual(revised.map(({ id, capacity }) => [id, capacity]), [['2030-Q1', 6], ['2030-Q2', 4]]);
  assert.deepEqual(states(revised[0].checks), [['methods', 'committed'], ['replication', 'deferred']]);
  assert.deepEqual(revised[0].checks[1].replanTrigger, trigger);
  assert.equal(revised[0].checks[1].owner, 'reviewer-b');
  assert.deepEqual(revised[1], baseline[1]);
  assert.deepEqual(states(revised[1].checks), [['synthesis-check', 'committed']]);
});

test('consolidated six hours: at most one four-hour check and an owned trigger for the other', () => {
  const { cycle: { windows: [q1], unavailable } } = fixture();
  const result = planWindow(q1, { unavailable });
  assert.equal(result.checks.length, 2);
  assert.ok(result.checks.every(check => check.hours === 4));
  assert.deepEqual([result.capacity, result.used, result.remaining], [6, 4, 2]);
  assert.deepEqual(result.checks.filter(check => check.state === 'committed').map(check => check.id), ['methods']);
  assert.deepEqual(result.checks[1], {
    id: 'replication', hours: 4, optional: true, state: 'stretch', owner: 'reviewer-b', replanTrigger: trigger,
  });
});

test('consolidated twelve against eight: four-hour conflict, owned deferral, untouched schedules', () => {
  const { portfolio } = fixture();
  const result = comparePortfolio(portfolio);
  assert.deepEqual(result.baseline.reviewerLoads[0], { date: '2030-01-12', demand: 12, capacity: 8, conflictHours: 4 });
  assert.deepEqual(result.deferral, {
    study: 'study-b', from: '2030-01-12', to: '2030-01-19', decisionOwner: 'portfolio-lead', state: 'proposed',
  });
  assert.deepEqual(portfolio, fixture().portfolio);
});
