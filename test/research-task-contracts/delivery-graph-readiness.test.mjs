import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url));
const diagnostic = '--diagnose-readiness';

function check(graph, exit, ...flags) {
  const bytes = Buffer.from(typeof graph === 'string' ? graph : `${JSON.stringify(graph, null, 2)}\r\n`);
  const result = spawnSync(process.execPath, [checker, ...flags], { input: bytes, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, exit, result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.inputSha256, createHash('sha256').update(bytes).digest('hex'));
  return report;
}

const criterion = (requirementId, observation, expected) => ({ requirementId, observation, expected });
const task = (id, prerequisites, acceptance) => ({ id, prerequisites, acceptance });
const weighted = (row, durationMinutes, writePath) => ({ ...row, durationMinutes, writePaths: [writePath] });

const ready = taskId => ({ taskId, status: 'independently-startable-by-declaration', reasons: [] });
const blocked = (taskId, ...reasons) => ({ taskId, status: 'blocked-by-declaration', reasons });

test('schema-and-report fixture isolates the independent slice before repair, then weighted analysis finds the longest path', () => {
  const requirements = ['R-schema', 'R-report', 'R-empty'].map(id => ({ id, mandatory: true }));
  const reject = criterion('R-schema', 'invalid-count: schema result for {"count":"2"}', 'reject with count-type error');
  const importRow = criterion('R-schema', 'valid-count: normalized rows for [{"count":2}]', '[{"count":2}]');
  const total = criterion('R-report', 'report-total: rendered report for counts 2 and 5', 'Total: 7');
  const empty = criterion('R-empty', 'empty-report: rendered report for []', 'No rows');
  const validate = weighted(task('validate-schema', [], [reject]), 2, 'synthetic/schema.json');
  const ingest = weighted(task('ingest-rows', ['validate-schema', 'render-report'], [importRow]), 9, 'synthetic/rows.json');
  const render = weighted(task('render-report', ['ingest-rows', 'handle-empty'], [total]), 3, 'synthetic/report.txt');
  const handleEmpty = weighted(task('handle-empty', ['absent-schema'], []), 4, 'synthetic/empty.txt');
  const input = { schemaVersion: 2, requirements, tasks: [validate, ingest, render, handleEmpty] };

  const before = check(input, 1, '--analyze', diagnostic);
  assert.equal(before.status, 'blocked');
  assert.equal(before.criticalPath, null);
  assert.equal(before.suggestedOrder, null);
  assert.equal(before.suggestedWaves, null);
  assert.equal(before.readinessDiagnostic.kind, 'read-only-diagnostic');
  assert.match(before.readinessDiagnostic.scope, /not .*authorization to start work/);
  assert.deepEqual(before.readinessDiagnostic.unmappedMandatoryRequirementIds, ['R-empty']);
  assert.deepEqual(before.coverage.map(({ taskIds }) => taskIds), [['validate-schema', 'ingest-rows'], ['render-report'], []]);
  assert.deepEqual(before.cycleBlockedTaskIds, ['ingest-rows', 'render-report']);
  assert.deepEqual(before.readinessDiagnostic.taskChecks, [
    ready('validate-schema'),
    blocked('ingest-rows', { code: 'cycle-or-downstream' }, { code: 'blocked-prerequisites', taskIds: ['render-report'] }),
    blocked('render-report', { code: 'cycle-or-downstream' }, { code: 'blocked-prerequisites', taskIds: ['ingest-rows', 'handle-empty'] }),
    blocked('handle-empty', { code: 'unknown-prerequisite', taskIds: ['absent-schema'] }, { code: 'missing-requirement-mapping' }),
  ]);

  ingest.prerequisites.pop();
  handleEmpty.prerequisites = ['validate-schema'];
  const legacy = check(input, 1, '--analyze');
  assert.equal(Object.hasOwn(legacy, 'readinessDiagnostic'), false);
  assert.deepEqual(legacy.criticalPath, { taskIds: ['validate-schema', 'ingest-rows', 'render-report'], estimatedMinutes: 14 });
  const coverageOnly = check(input, 1, diagnostic, '--analyze');
  assert.equal(coverageOnly.criticalPath, null);
  assert.equal(coverageOnly.suggestedWaves, null);
  assert.deepEqual(coverageOnly.readinessDiagnostic.taskChecks[2],
    blocked('render-report', { code: 'blocked-prerequisites', taskIds: ['handle-empty'] }));

  handleEmpty.acceptance = [empty];
  const repaired = check(input, 0, '--analyze');
  assert.deepEqual(repaired.criticalPath, legacy.criticalPath);
  assert.deepEqual(repaired.suggestedWaves, [['validate-schema'], ['handle-empty', 'ingest-rows'], ['render-report']]);
  const repairedDiagnostic = check(input, 0, '--analyze', diagnostic);
  assert.deepEqual(repairedDiagnostic.readinessDiagnostic.unmappedMandatoryRequirementIds, []);
  assert.deepEqual(repairedDiagnostic.readinessDiagnostic.taskChecks[2], {
    taskId: 'render-report', status: 'waiting-on-prerequisites', reasons: [
      { code: 'declared-prerequisites', taskIds: ['ingest-rows', 'handle-empty'] },
    ],
  });
});

test('v1 diagnostic propagates blockers, distinguishes unknown links, and rejects duplicate decisions', () => {
  const observed = criterion('R-schema', 'header-only: schema disposition for a blank record', 'reject');
  const graph = { schemaVersion: 1, requirements: [{ id: 'R-schema', mandatory: true }], tasks: [
    task('next', ['middle'], [observed]),
    task('middle', ['enabler'], [observed]),
    task('enabler', [], []),
  ] };
  const legacy = check(graph, 0);
  assert.deepEqual(legacy.suggestedOrder, ['enabler', 'middle', 'next']);
  assert.equal(Object.hasOwn(legacy, 'readinessDiagnostic'), false);
  const readOnly = check(graph, 1, diagnostic);
  assert.equal(readOnly.suggestedOrder, null);
  assert.deepEqual(readOnly.readinessDiagnostic.taskChecks, [
    blocked('next', { code: 'blocked-prerequisites', taskIds: ['middle'] }),
    blocked('middle', { code: 'blocked-prerequisites', taskIds: ['enabler'] }),
    blocked('enabler', { code: 'missing-requirement-mapping' }),
  ]);

  graph.tasks[2].acceptance = [{ ...observed, requirementId: 'R-unknown' }];
  const unknown = check(graph, 1, diagnostic);
  assert.deepEqual(unknown.readinessDiagnostic.taskChecks[2],
    blocked('enabler', { code: 'unknown-requirement-mapping', requirementIds: ['R-unknown'] }));
  const duplicate = JSON.stringify(graph).replace('"prerequisites":["middle"]',
    '"prerequisit\\u0065s":[],"prerequisites":["middle"]');
  const invalid = check(duplicate, 2, diagnostic);
  assert.match(invalid.error, /duplicate JSON object key/i);
  assert.equal(Object.hasOwn(invalid, 'readinessDiagnostic'), false);
});
