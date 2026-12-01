import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateGate } from '../../../skills/research-pilot-readiness/scripts/check-evidence-linked-pilot-transition.mjs';

const doc = readFileSync(new URL('../../../skills/research-pilot-readiness/assets/pilot-gate-triage-lookup-and-usability-exercises.md', import.meta.url), 'utf8');
const records = new Map([...doc.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)].map(([, text]) => [JSON.parse(text).id, text]));
const bytes = id => records.get(`toy:${id}@1`);
const read = id => JSON.parse(bytes(id));
const run = id => evaluateGate(read('gate-plan'), bytes(id), 1);

const expected = [
  ['floor', 'disqualified', 'stop this transition and return to scoping', ['coverage']],
  ['repair', 'repairable', 'repair the fixture and rerun the same check', ['error']],
  ['missing', 'insufficient', 'obtain the missing measurement and reassess', ['error']],
  ['edge', 'pass', 'queue the next fixture stage for review', []],
];

test('F1 original thresholds: separate rationales, units and directions; veto below floor', () => {
  const plan = read('gate-plan');
  assert.notEqual(plan.coverage.rationale, plan.error.rationale);
  assert.deepEqual([plan.coverage.limit, plan.error.limit], [90, 0.05]);
  const sample = read('floor');
  for (const id of ['coverage', 'error']) {
    const opposite = id === 'coverage' ? 'error' : 'coverage';
    assert.throws(() => evaluateGate({ ...plan, [id]: { ...plan[id], unit: plan[opposite].unit } }, bytes('floor'), 1), /threshold/);
    assert.throws(() => evaluateGate({ ...plan, [id]: { ...plan[id], direction: plan[opposite].direction } }, bytes('floor'), 1), /threshold/);
    assert.throws(() => evaluateGate(plan, JSON.stringify({ ...sample, [id]: { ...sample[id], unit: plan[opposite].unit } }), 1), /measurement/);
  }
  const veto = run('floor');
  assert.deepEqual(veto.checks.map(c => c.status), ['disqualified', 'pass', 'pass']);
  assert.equal(veto.advancementAllowed, false);
});

test('F1 original stage gate: four distinct next actions; veto takes precedence', () => {
  for (const [id, status, nextAction, blockers] of expected) {
    const replay = run(id);
    assert.deepEqual([replay.status, replay.nextAction, replay.blockers], [status, nextAction, blockers]);
    assert.equal(replay.advancementAllowed, id === 'edge');
    assert.equal(replay.liveWorkAuthorized, false);
  }
  const floor = read('floor');
  const combined = evaluateGate(read('gate-plan'), JSON.stringify({ ...floor, error: read('repair').error }), 1);
  assert.deepEqual(combined.blockers, ['coverage', 'error']);
  assert.equal(combined.status, 'disqualified');
  assert.equal(combined.advancementAllowed, false);
});

test('F1 original transition: quality clears, exhausted allowance blocks, exact result retained', () => {
  const replay = run('spent');
  assert.deepEqual(replay.checks.map(c => [c.id, c.status, c.compared, c.locator]), [
    ['coverage', 'pass', 98, 'toy:spent@1#/coverage'],
    ['error', 'pass', 0.02, 'toy:spent@1#/error'],
    ['compute', 'disqualified', 13, 'toy:spent@1#/compute'],
  ]);
  assert.deepEqual(replay.source, {
    id: 'toy:spent@1', bytes: bytes('spent'), sha256: createHash('sha256').update(bytes('spent'), 'utf8').digest('hex'),
  });
  assert.equal(replay.stage, 2);
  assert.deepEqual(replay.blockers, ['compute']);
  assert.equal(replay.advancementAllowed, false);
});

test('F1 consolidated: independent replay distinguishes four seeds and catches cumulative overrun', () => {
  const replays = ['floor', 'repair', 'missing', 'edge', 'spent'].map(run);
  assert.deepEqual(replays.map(r => [r.status, r.advancementAllowed]), [
    ['disqualified', false], ['repairable', false], ['insufficient', false], ['pass', true], ['disqualified', false],
  ]);
  assert.equal(new Set(replays.slice(0, 4).map(r => r.nextAction)).size, 4);
  assert.deepEqual(replays[4].blockers, ['compute']);
});

function scoreLookup({ expected, maxSeconds }, { seconds, hints, ...answer }) {
  return seconds <= maxSeconds && hints === 0 &&
    Object.keys(expected).every(key => answer[key] === expected[key]);
}

test('F2 original lookup proposal: seeded struggle yields a measurable outcome, not an interview claim', () => {
  const proposal = read('lookup');
  assert.equal(proposal.interviewStatus, 'unobserved');
  assert.equal(proposal.struggle.locator, 'toy:lookup@1#/struggle');
  assert.match(proposal.struggle.note, /correct document but the wrong paragraph/);
  assert.ok(proposal.nonGoals.includes('automated citation generation'));
  const exact = { ...proposal.expected, seconds: 60, hints: 0 };
  assert.equal(scoreLookup(proposal, exact), true);
  assert.equal(scoreLookup(proposal, { ...exact, paragraph: 2 }), false);
  assert.equal(scoreLookup(proposal, { ...exact, passage: 'A different passage.' }), false);
  assert.equal(scoreLookup(proposal, { ...exact, seconds: 61 }), false);
  assert.equal(scoreLookup(proposal, { ...exact, hints: 1 }), false);
});

const locate = (record, field) => `${record.id}#/${field}`;

function rankConsent(record) {
  const exitRate = record.exited / record.entered;
  const available = new Set(exitRate >= 0.5 ? ['entered/exited'] : []);
  if (record.facilitatorNote) available.add('facilitatorNote');
  const hypotheses = record.hypotheses.map(hypothesis => ({ ...hypothesis,
    signals: hypothesis.supports.filter(signal => available.has(signal)).length,
  })).sort((a, b) => b.signals - a.signals);
  return { exitRate, hypotheses };
}

function recordStall(record) {
  const { behavior, assistance, severity } = record.observations[0];
  return { finding: { behavior, assistance, severity, locator: locate(record, 'observations/0') }, changes: [record.change] };
}

function assessTask(record) {
  const n = record.attempts.length;
  assert.ok(n > 0);
  const counts = { unaided: 0, assisted: 0, abandoned: 0 };
  for (const outcome of record.attempts) {
    assert.ok(Object.hasOwn(counts, outcome), `unknown outcome ${outcome}`);
    counts[outcome]++;
  }
  const blocked = record.required && counts.unaided < n;
  const stall = blocked ? recordStall(record) : null;
  if (blocked) assert.equal(stall.finding.severity, 'blocks-required-task');
  return {
    outcomes: Object.fromEntries(Object.entries(counts).map(([kind, count]) => [kind, [count, n]])),
    favorable: [record.ratings.filter(rating => rating >= 4).length, record.ratings.length],
    blocker: stall?.finding ?? null, changes: stall?.changes ?? [], decision: blocked ? 'retest-required' : 'fixture-clear',
  };
}

test('F2 original consent: exit spike plus located facilitator note prioritizes readability; privacy survives', () => {
  const record = read('consent');
  const { exitRate, hypotheses } = rankConsent(record);
  assert.equal(exitRate, 0.6);
  assert.equal(locate(record, 'facilitatorNote'), 'toy:consent@1#/facilitatorNote');
  assert.match(record.facilitatorNote, /unreadable/);
  assert.deepEqual(hypotheses.map(h => [h.id, h.signals]), [['readability', 2], ['privacy-concern', 1]]);
  assert.match(hypotheses[0].test, /larger text/);
  assert.match(hypotheses[1].test, /Keep open/);
  assert.deepEqual(rankConsent({ ...record, facilitatorNote: '' }).hypotheses.map(h => h.signals), [1, 1]);
});

test('F2 original navigation: neutral goal, assistance and located severity before one retest change', () => {
  const record = read('stall');
  assert.equal(record.prompt, 'Find when kit returns close tomorrow.');
  assert.deepEqual(recordStall(record), {
    finding: { behavior: 'Mock attempt stalled at the overview; no return hours located.',
      assistance: 'Pointed to the schedule section after the stall.', severity: 'blocks-required-task',
      locator: 'toy:stall@1#/observations/0' }, changes: ['Rename the schedule entry to Return hours.'],
  });
});

test('F2 original satisfaction: high ratings do not clear a required task often completed with help', () => {
  const result = assessTask(read('satisfaction'));
  assert.deepEqual(result.favorable, [4, 4]);
  assert.deepEqual(result.outcomes.assisted, [4, 5]);
  assert.equal(result.blocker.severity, 'blocks-required-task');
  assert.equal(result.blocker.locator, 'toy:satisfaction@1#/observations/0');
  assert.deepEqual(result.changes, ['Rename the schedule entry to Return hours.']);
  assert.equal(result.decision, 'retest-required');
});

test('F2 consolidated usability: separate neutral-task denominators and a located blocker override satisfaction', () => {
  const record = read('neutral-retest');
  assert.equal(record.prompt, 'Find where to leave a kit after hours.');
  const result = assessTask(record);
  assert.deepEqual(result.outcomes, { unaided: [2, 6], assisted: [2, 6], abandoned: [2, 6] });
  assert.deepEqual(result.favorable, [3, 3]);
  assert.equal(result.blocker.locator, 'toy:neutral-retest@1#/observations/0');
  assert.equal(result.blocker.severity, 'blocks-required-task');
  assert.deepEqual(result.changes, ['Rename the entry to After-hours drop-off.']);
  assert.equal(result.decision, 'retest-required');
  assert.equal(assessTask({ ...record, attempts: Array(6).fill('unaided'), ratings: [1] }).decision, 'fixture-clear');
});
