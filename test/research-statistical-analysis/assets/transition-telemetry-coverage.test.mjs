import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const document = readFileSync(new URL('../../../skills/research-statistical-analysis/assets/transition-telemetry-coverage.md', import.meta.url));
assert.ok(document.length <= 4096, 'fixture document exceeds 4 KiB');
const blocks = [...document.toString('latin1').matchAll(/^```(transition-[a-z0-9-]+)\n([^`]+)^```$/gm)];

function pinnedBlock(name, sha256) {
  const matches = blocks.filter(([, label]) => label === name);
  assert.equal(matches.length, 1, `expected exactly one ${name} block`);
  const bytes = Buffer.from(matches[0][2], 'latin1');
  assert.ok(bytes.length <= 1024, `${name} exceeds 1 KiB`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, `${name} digest mismatch`);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

const input = pinnedBlock('transition-ledger-v1', 'd6c397dd3ab094dcd8b1212a69560fae6c5dcd83ed3b73e213001c904cf67b59');
const stages = ['visit', 'start', 'complete'];
const validRow = row => Array.isArray(row) && row.length === 2 && typeof row[0] === 'string' &&
  /^[a-d]$/.test(row[0]) && stages.includes(row[1]);

function replay({ events, droppedTelemetry }) {
  assert.ok(Array.isArray(events) && events.length <= 16, 'expected at most 16 event rows');
  assert.ok(events.every(validRow) && validRow(droppedTelemetry), 'invalid journey or stage');
  const observed = new Map(stages.map(stage => [stage, new Set()]));
  for (const [id, stage] of events) observed.get(stage).add(id);
  const [droppedId, droppedStage] = droppedTelemetry;
  assert.notEqual(droppedStage, 'visit', 'this fixture requires covered entry');
  assert.ok(!observed.get(droppedStage).has(droppedId), 'event contradicts the declared telemetry loss');

  const transitions = Object.fromEntries(stages.slice(1).map((next, index) => {
    const prev = stages[index];
    const eligible = [...observed.get(prev)].sort();
    const recorded = [...observed.get(next)].sort();
    assert.ok(recorded.every(id => observed.get(prev).has(id)), 'next stage lacks an observed prerequisite');
    if (next === droppedStage) assert.ok(eligible.includes(droppedId), 'telemetry loss is not in the eligible cohort');
    const unknown = next === droppedStage ? [droppedId] : [];
    const notRecordedWithCoverage = eligible.filter(id => !observed.get(next).has(id) && !unknown.includes(id));
    return [`${prev}->${next}`, { eligible, recorded, notRecordedWithCoverage, unknown }];
  }));
  const uniqueEventCount = [...observed.values()].reduce((sum, ids) => sum + ids.size, 0);
  return { transitions, duplicateCount: events.length - uniqueEventCount };
}

function descriptiveDrops(transitions) {
  return Object.entries(transitions)
    .filter(([, { unknown, notRecordedWithCoverage }]) => !unknown.length && notRecordedWithCoverage.length)
    .map(([transition, { eligible, notRecordedWithCoverage }]) => ({
      transition, count: notRecordedWithCoverage.length, eligible: eligible.length, interpretation: 'descriptive-only',
    }));
}

test('consolidated acceptance: deduplicate events and retain eligible journeys with unknown next stage', () => {
  const { transitions, duplicateCount } = replay(input);
  assert.equal(duplicateCount, 1);
  assert.deepEqual(transitions, {
    'visit->start': { eligible: ['a', 'b', 'c', 'd'], recorded: ['a', 'b', 'c'], notRecordedWithCoverage: ['d'], unknown: [] },
    'start->complete': { eligible: ['a', 'b', 'c'], recorded: ['a'], notRecordedWithCoverage: ['c'], unknown: ['b'] },
  });
});

test('original acceptance: route only the covered drop to a controlled, unrun hypothesis', () => {
  const plan = pinnedBlock('transition-hypothesis-v1', '1fb141728633802479d97616380c7f787a1cc05db61d09a62884249b3fbfe9e4');
  const { transitions, duplicateCount } = replay(input);
  const completion = transitions['start->complete'];
  assert.equal(duplicateCount, 1);
  assert.deepEqual(completion.eligible, ['a', 'b', 'c']);
  assert.deepEqual(completion.recorded, ['a']);
  assert.deepEqual(completion.unknown, ['b']);
  assert.deepEqual(completion.notRecordedWithCoverage, ['c']);
  assert.deepEqual(descriptiveDrops(transitions), [{ transition: plan.trigger, count: 1, eligible: 4, interpretation: 'descriptive-only' }]);
  assert.deepEqual(plan, {
    trigger: 'visit->start',
    hypothesis: 'Clearer start instructions increase starts per eligible visit.',
    assignment: 'Randomize eligible journeys to unchanged or clearer instructions.',
    holdFixed: ['rest of flow', 'observation window', 'logging'],
    comparison: 'Starts per assigned eligible journey by arm.',
    gate: 'Verify equivalent logging before interpreting the contrast.',
    status: 'planned-only',
    effectEstimate: null,
  });
});

test('duplicates at any stage and shuffled rows leave all unique transition counts unchanged', () => {
  const { transitions, duplicateCount } = replay({ ...input, events: [...input.events, ['d', 'visit'], ['a', 'complete']].reverse() });
  assert.deepEqual(transitions, replay(input).transitions);
  assert.equal(duplicateCount, 3);
});

test('reject orphan stages and contradictory coverage instead of changing eligibility', () => {
  assert.throws(() => replay({ ...input, events: [...input.events, ['d', 'complete']] }), /lacks an observed prerequisite/);
  assert.throws(() => replay({ ...input, events: [...input.events, ['b', 'complete']] }), /contradicts the declared telemetry loss/);
  assert.throws(() => replay({ ...input, droppedTelemetry: ['d', 'complete'] }), /not in the eligible cohort/);
});
