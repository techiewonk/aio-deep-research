import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url));
const task = (id, prerequisites = [], acceptance = []) => ({ id, prerequisites, acceptance });
const criterion = requirementId => ({ requirementId, observation: 'Rows in synthetic summary', expected: '3' });
const graph = (tasks, requirements = [{ id: 'R-count', mandatory: true }]) => ({ schemaVersion: 1, requirements, tasks });

function run(value, exit) {
  const input = typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);
  const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.status, exit, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  if (Buffer.byteLength(input) <= 256 * 1024) {
    assert.equal(report.inputSha256, createHash('sha256').update(input).digest('hex'));
  }
  return report;
}

test('maps observable criteria and returns a prerequisite-first order without requiring optional coverage', () => {
  const check = { ...criterion('R-count'), observation: 'Row count in the {"synthetic": "summary"}' };
  const input = graph([
    task('summary', ['prepare', 'calibrate'], [check]), task('calibrate'), task('prepare'),
  ], [{ id: 'R-count', mandatory: true }, { id: 'R-optional', mandatory: false }]);
  const report = run(` ${JSON.stringify(input, null, 2).replaceAll('\n', '\r\n')}\r\n`, 0);
  assert.equal(report.status, 'order-suggested');
  assert.deepEqual(report.suggestedOrder, ['calibrate', 'prepare', 'summary']);
  assert.deepEqual(report.missingCoverage, []);
  assert.deepEqual(report.coverage, [
    { requirementId: 'R-count', mandatory: true, taskIds: ['summary'] },
    { requirementId: 'R-optional', mandatory: false, taskIds: [] },
  ]);
});

test('withholds an order for missing mandatory coverage even when the graph is acyclic', () => {
  const report = run(graph([task('prepare'), task('summary', ['prepare'])]), 1);
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.missingCoverage, ['R-count']);
  assert.equal(report.suggestedOrder, null);
});

test('reports missing coverage, unknown references and cycles together without leaking a partial order', () => {
  const report = run(graph([
    task('first', ['second', 'absent-task'], [criterion('R-typo')]), task('second', ['first']),
    task('downstream', ['first']), task('self', ['self']), task('independent'),
  ]), 1);
  assert.deepEqual(report.missingCoverage, ['R-count']);
  assert.deepEqual(report.unknownPrerequisites, [{ taskId: 'first', prerequisiteId: 'absent-task' }]);
  assert.deepEqual(report.unknownRequirements, [{ taskId: 'first', requirementId: 'R-typo' }]);
  assert.deepEqual(report.cycleBlockedTaskIds, ['first', 'second', 'downstream', 'self']);
  assert.equal(report.suggestedOrder, null);
});

test('unknown prerequisites and cycles each independently block an otherwise covered graph', () => {
  for (const prerequisite of ['absent-task', 'summary']) {
    const report = run(graph([task('summary', [prerequisite], [criterion('R-count')])]), 1);
    assert.deepEqual(report.missingCoverage, []);
    assert.equal(report.suggestedOrder, null);
  }
});

test('rejects blank criteria, ambiguous IDs and duplicate prerequisite entries', () => {
  const invalid = [
    graph([task('summary', [], [{ ...criterion('R-count'), expected: '  ' }])]),
    graph([task('summary'), task('summary')]),
    graph([], [{ id: 'R-count', mandatory: true }, { id: 'R-count', mandatory: false }]),
    graph([task('summary', ['prepare', 'prepare']), task('prepare')]),
  ];
  for (const input of invalid) {
    const report = run(input, 2);
    assert.equal(report.status, 'invalid-input');
    assert.equal(report.suggestedOrder, null);
  }
});

test('rejects duplicate JSON keys before making decisions, including escape-equivalent keys', () => {
  const valid = JSON.stringify(graph([task('summary', [], [criterion('R-count')])]));
  for (const [key, replacement] of [
    ['"schemaVersion":1', '"schemaVersion":2,"schemaVersion":1'],
    ['"mandatory":true', '"mandat\\u006fry":false,"mandatory":true'],
    ['"prerequisites":[]', '"prerequisites":["absent-task"],"prerequisites":[]'],
    ['"expected":"3"', '"expected":"2","expected":"3"'],
  ]) {
    const report = run(valid.replace(key, replacement), 2);
    assert.match(report.error, /duplicate JSON object key/i);
    assert.equal(report.suggestedOrder, null);
  }
});

test('rejects malformed JSON, invalid UTF-8 and oversized input', () => {
  assert.equal(run('{', 2).error, 'Invalid JSON.');
  assert.equal(run(Buffer.from([0xff]), 2).error, 'Invalid UTF-8.');
  assert.equal(run(' '.repeat(256 * 1024 + 1), 2).inputSha256, null);
});
