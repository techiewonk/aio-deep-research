import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url));
const method = 'synthetic/method.txt';
const criterion = requirementId => ({ requirementId, observation: 'Sections in the synthetic note', expected: '2' });
const task = (id, durationMinutes, prerequisites = [], writePaths = [], acceptance = []) =>
  ({ id, prerequisites, acceptance, durationMinutes, writePaths });
const plan = (tasks, requirements = []) => ({ schemaVersion: 2, requirements, tasks });

function run(value, exit, analysis = true) {
  const input = typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);
  const result = spawnSync(process.execPath, analysis ? [checker, '--analyze'] : [checker],
    { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.status, exit, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.schemaVersion, analysis ? 2 : 1);
  assert.equal(report.inputSha256, Buffer.byteLength(input) <= 256 * 1024
    ? createHash('sha256').update(input).digest('hex') : null);
  return report;
}

function assertNoSuggestions(report) {
  assert.equal(report.suggestedOrder, null);
  assert.equal(report.suggestedWaves, null);
}

test('task planning: report missing coverage and cycle, then weighted path and independent write conflict before waves', () => {
  const requirements = ['R-note', 'R-method', 'R-count'].map(id => ({ id, mandatory: true }));
  const prepare = task('prepare', 2, ['combine']);
  const note = task('note', 4, ['outline'], [method]);
  const tasks = [
    task('combine', 1, ['note', 'method'], [], [criterion('R-note')]),
    note,
    task('outline', 3, ['prepare']),
    task('method', 13, ['prepare'], [method], [criterion('R-method')]),
    prepare,
  ];
  const input = plan(tasks, requirements);
  const cyclic = run(input, 1);
  assert.equal(cyclic.status, 'blocked');
  assert.deepEqual(cyclic.missingCoverage, ['R-count']);
  assert.deepEqual(cyclic.cycleBlockedTaskIds, tasks.map(row => row.id));
  assert.equal(cyclic.criticalPath, null);
  assert.equal(cyclic.writeConflicts, null);
  assertNoSuggestions(cyclic);

  prepare.prerequisites = [];
  const repaired = run(input, 1);
  assert.deepEqual(repaired.cycleBlockedTaskIds, []);
  assert.deepEqual(repaired.missingCoverage, ['R-count']);
  assert.deepEqual(repaired.criticalPath, { taskIds: ['prepare', 'method', 'combine'], estimatedMinutes: 16 });
  // A shorter chain in number of tasks wins on weight; the writers are independent even at different depths.
  assert.equal(repaired.writeConflictCount, 1);
  assert.deepEqual(repaired.writeConflicts, [{ taskIds: ['method', 'note'], writePaths: [method, method] }]);
  assertNoSuggestions(repaired);

  note.acceptance = [criterion('R-count')];
  const conflictOnly = run(input, 1);
  assert.deepEqual(conflictOnly.missingCoverage, []);
  assert.equal(conflictOnly.writeConflictCount, 1);
  assertNoSuggestions(conflictOnly);

  note.writePaths = ['synthetic/note.txt'];
  const clear = run(input, 0);
  assert.equal(clear.status, 'analysis-suggested');
  assert.deepEqual(clear.criticalPath, repaired.criticalPath);
  assert.deepEqual(clear.writeConflicts, []);
  assert.deepEqual(clear.suggestedWaves, [['prepare'], ['method', 'outline'], ['note'], ['combine']]);
  assert.deepEqual(clear.suggestedOrder, clear.suggestedWaves.flat());
});

test('ties, conflict evidence and waves are independent of task, prerequisite and write declaration order', () => {
  const root = task('root', 1);
  const right = task('z-note', 4, ['root'], ['fixture/text', 'fixture-extra']);
  const left = task('a-note', 4, ['root'], ['Fixture/z', 'Fixture']);
  const join = task('record', 2, ['z-note', 'a-note'], ['Fixture']);
  const input = plan([join, right, left, root]);
  const first = run(input, 1);
  assert.deepEqual(first.criticalPath, { taskIds: ['root', 'a-note', 'record'], estimatedMinutes: 7 });
  assert.deepEqual(first.writeConflicts, [{ taskIds: ['a-note', 'z-note'], writePaths: ['Fixture', 'fixture/text'] }]);
  assert.equal(first.writeConflictCount, 1);
  assertNoSuggestions(first);

  input.tasks.reverse();
  join.prerequisites.reverse();
  right.writePaths.reverse();
  left.writePaths.reverse();
  const reordered = run(input, 1);
  assert.deepEqual(reordered.criticalPath, first.criticalPath);
  assert.deepEqual(reordered.writeConflicts, first.writeConflicts);

  // Same-prefix siblings don't overlap; identical writes to an ancestor and transitive dependent are ordered.
  right.writePaths = ['fixture-extra'];
  root.writePaths = ['fixture'];
  const clear = run(input, 0);
  assert.deepEqual(clear.writeConflicts, []);
  assert.deepEqual(clear.suggestedWaves, [['root'], ['a-note', 'z-note'], ['record']]);
});

test('unknown prerequisites withhold graph analysis even if a known component is acyclic', () => {
  const report = run(plan([task('draft', 5, ['absent']), task('note', 2)]), 1);
  assert.deepEqual(report.unknownPrerequisites, [{ taskId: 'draft', prerequisiteId: 'absent' }]);
  assert.equal(report.criticalPath, null);
  assert.equal(report.writeConflictCount, null);
  assertNoSuggestions(report);
});

test('bounds the displayed conflict pairs without losing the total or allowing waves', () => {
  const report = run(plan(Array.from({ length: 18 }, (_, index) => task(`t${index}`, 1, [], [method]))), 1);
  assert.equal(report.writeConflictCount, 153);
  assert.equal(report.writeConflicts.length, 128);
  assertNoSuggestions(report);
});

test('rejects duplicate decision keys, invalid estimates or claims, and oversized input', () => {
  const valid = JSON.stringify(plan([task('draft', 5)]));
  for (const [key, duplicate] of [
    ['"durationMinutes":5', '"durationMinut\\u0065s":3,"durationMinutes":5'],
    ['"writePaths":[]', '"writePaths":["other"],"writePaths":[]'],
  ]) {
    const report = run(valid.replace(key, duplicate), 2);
    assert.match(report.error, /duplicate JSON object key/i);
    assertNoSuggestions(report);
  }
  for (const invalid of [
    task('draft', 0), task('draft', 0.5), task('draft', 1_000_001), task('draft', '5'),
    ...[['../method'], ['X:/method'], ['a\\b'], ['a//b'], ['a/*'], ['a./m'], ['a', 'A']].map(paths => task('draft', 5, [], paths)),
  ]) {
    const report = run(plan([invalid]), 2);
    assert.equal(report.criticalPath, null);
    assertNoSuggestions(report);
  }
  assert.match(run(plan(Array.from({ length: 129 }, (_, index) => task(`t${index}`, 1))), 2).error, /128 tasks/);
  assert.match(run(' '.repeat(256 * 1024 + 1), 2).error, /exceeds 256 KiB/);
});

test('version 1 stays the default with its original output; version 2 requires opt-in', () => {
  const legacy = { schemaVersion: 1, requirements: [], tasks: [{ id: 'draft', prerequisites: [], acceptance: [] }] };
  const { inputSha256, ...report } = run(legacy, 0, false);
  assert.deepEqual(report, {
    schemaVersion: 1, status: 'order-suggested', missingCoverage: [], coverage: [],
    unknownPrerequisites: [], unknownRequirements: [], cycleBlockedTaskIds: [], suggestedOrder: ['draft'],
  });
  assert.equal(run(legacy, 2).error, 'Expected schemaVersion 2.');
  assert.equal(run(plan([task('draft', 5)]), 2, false).error, 'Expected schemaVersion 1.');
});
