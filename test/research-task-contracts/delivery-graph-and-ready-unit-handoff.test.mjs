import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const graphCli = new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url);
const selectorCli = new URL('../../skills/research-workflow-routing/scripts/select-ready-unit.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const criterion = (requirementId, observation, expected) => ({ requirementId, observation, expected });
const task = (id, acceptance, { prerequisites = [], durationMinutes = 1, writePaths = [] } = {}) =>
  ({ id, prerequisites, acceptance, durationMinutes, writePaths });

function invoke(cli, args, exit, input) {
  const result = spawnSync(process.execPath, [fileURLToPath(cli), ...args], {
    input, maxBuffer: 256 * 1024, timeout: 10_000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, exit, `${result.stdout}${result.stderr}`);
  assert.equal(result.stderr.length, 0);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(result.stdout));
}

function graph(requirementIds, tasks, exit) {
  const bytes = Buffer.from(`${JSON.stringify({ schemaVersion: 2,
    requirements: requirementIds.map(id => ({ id, mandatory: true })), tasks })}\n`);
  const report = invoke(graphCli, ['--analyze'], exit, bytes);
  assert.equal(report.inputSha256, sha(bytes));
  return report;
}

const workflowRevision = 'synthetic-handoff-1';
const unit = (id, dependsOn = [], { revision = '1', requiresApproval = false, completion, approval } = {}) => ({
  id, revision, dependsOn, requiresApproval, state: completion ? 'complete' : 'pending',
  ...(completion && { completion }), ...(approval && { approval }),
});
const receipt = (bytes, pin, unitRevision) => {
  assert.equal(sha(bytes), pin);
  return { workflowRevision, unitRevision, status: 'checks-recorded', receiptSha256: pin, dependencies: [] };
};

async function selection(t) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-scoped-handoff-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'synthetic-worklist.json');
  // Construct the worklist from fixture objects only; never forward externally supplied JSON.
  return async (units, expected, selectedUnit) => {
    const bytes = Buffer.from(`${JSON.stringify({ schemaVersion: 1, kind: 'unit-worklist', workflowRevision, units })}\n`);
    await writeFile(file, bytes);
    const report = invoke(selectorCli, [file], 0);
    assert.equal(report.inputSha256, sha(bytes));
    assert.deepEqual(report.units, expected.map(([id, state, waitingOn = []]) => ({ id, state, waitingOn })));
    assert.equal(report.selectedUnit, selectedUnit);
    assert.match(report.scope, /no unit execution, receipt authentication, or authorization/);
  };
}

const coverage = report => report.coverage.map(row => [row.requirementId, row.taskIds]);

test('two approved brief inputs map to distinct check modes; a third has a named deferral', () => {
  const brief = { status: 'approved-in-fixture', inputs: ['row-count', 'column-label', 'caption'] };
  const slices = [
    { id: 'count', mode: 'executable', checkId: 'count-rows', check: criterion('row-count', 'Count rows in synthetic table', '1') },
    { id: 'label', mode: 'manual', checkId: 'inspect-header', check: criterion('column-label', 'Inspect first column header', 'sample') },
  ];
  const deferred = { inputId: 'caption', disposition: 'deferred', owner: 'editor', reason: 'Local preview only', revisit: 'before publication' };
  assert.equal(brief.status, 'approved-in-fixture');
  assert.deepEqual(slices.map(({ mode, checkId }) => [mode, checkId]), [['executable', 'count-rows'], ['manual', 'inspect-header']]);
  assert.deepEqual([...slices.map(({ check }) => check.requirementId), deferred.inputId], brief.inputs);
  assert.equal(deferred.disposition, 'deferred');
  assert.ok(deferred.reason && deferred.owner && deferred.revisit);
  const tasks = slices.map(({ id, check }) => task(id, [check]));
  const withNoDisposition = graph(brief.inputs, tasks, 1);
  assert.deepEqual(withNoDisposition.missingCoverage, ['caption']);
  const active = graph(brief.inputs.filter(id => id !== deferred.inputId), tasks, 0);
  assert.deepEqual(coverage(active), [['row-count', ['count']], ['column-label', ['label']]]);
  assert.deepEqual(active.missingCoverage, []);
});

test('requirement-linked validation with a named owner waits for the current repair receipt', async t => {
  const validation = {
    id: 'validate', owner: 'schema-reviewer',
    check: criterion('validate-schema', 'Inspect synthetic repair output schema', 'sample,count'),
  };
  const repairCheck = criterion('repair-schema', 'Inspect synthetic repaired header', 'sample,count');
  const mapped = graph(['repair-schema', 'validate-schema'], [task('repair', [repairCheck]),
    task(validation.id, [validation.check], { prerequisites: ['repair'] })], 0);
  assert.deepEqual(coverage(mapped), [['repair-schema', ['repair']], ['validate-schema', ['validate']]]);
  assert.equal(validation.owner, 'schema-reviewer');
  const select = await selection(t);
  const validate = unit(validation.id, ['repair']);
  const old = receipt('synthetic repair revision 1: row schema checked\n',
    '7c62a48601e28b39e165276bb809372587a2f23c1d28236cdd64b99f74377d38', '1');
  const fresh = receipt('synthetic repair revision 2: row schema checked\n',
    'deba7987424dc488f5483d202531fa128a50ac689b73878f3fef254bed609dc8', '2');
  const repair = completion => unit('repair', [], { revision: '2', completion });
  await select([repair(), validate], [['repair', 'eligible'], ['validate', 'waiting-for-dependency', ['repair']]], 'repair');
  await select([repair(old), validate], [['repair', 'stale-completion'], ['validate', 'waiting-for-dependency', ['repair']]], null);
  await select([repair(fresh), validate], [['repair', 'complete'], ['validate', 'eligible']], 'validate');
});

test('a removed task retains its ID and disposition without covering the still-active requirement', () => {
  const requirements = ['row-count', 'caption'];
  const initial = [task('count', [criterion('row-count', 'Count synthetic rows', '1')]),
    task('caption-preview', [criterion('caption', 'Inspect preview caption', 'One synthetic row')])];
  assert.deepEqual(coverage(graph(requirements, initial, 0)), [['row-count', ['count']], ['caption', ['caption-preview']]]);
  const revision = { active: ['count'], history: [{ taskId: 'caption-preview', disposition: 'removed', reason: 'Replace preview workflow' }] };
  assert.deepEqual([...revision.active, ...revision.history.map(row => row.taskId)], initial.map(row => row.id));
  assert.equal(revision.history[0].disposition, 'removed');
  assert.ok(revision.history[0].reason);
  const revised = graph(requirements, initial.filter(row => revision.active.includes(row.id)), 1);
  assert.deepEqual(coverage(revised), [['row-count', ['count']], ['caption', []]]);
  assert.deepEqual(revised.missingCoverage, ['caption']);
  assert.equal(revised.suggestedOrder, null);
});

test('drop versus impute is flagged in its decision unit before dependent checks are eligible', async t => {
  const id = 'choose-missing-rule';
  const ambiguity = { unitId: id, field: 'missing-count', alternatives: ['drop', 'impute'], state: 'unresolved' };
  const select = await selection(t);
  const decision = (approval, completion) => unit(id, [], { requiresApproval: true, approval, completion });
  const check = unit('check-prepared-rows', [id]);
  assert.equal(ambiguity.unitId, decision().id);
  assert.deepEqual(ambiguity.alternatives, ['drop', 'impute']);
  assert.equal(ambiguity.state, 'unresolved');
  const blocked = [[id, 'approval-required'], [check.id, 'waiting-for-dependency', [id]]];
  await select([decision(), check], blocked, null);
  const recorded = { unit: id, rule: 'drop', state: 'recorded' };
  assert.ok(ambiguity.alternatives.includes(recorded.rule));
  const complete = receipt(`${JSON.stringify(recorded)}\n`,
    'f4e5d858c8b01fa037e405c86dad5d68aee3f1650aa7555e65e571ad2922033d', '1');
  const approval = { workflowRevision, unitRevision: '1', decision: 'approved' };
  // A decision recorded on a different revision does not resolve the current unit.
  await select([decision({ ...approval, unitRevision: '0' }, complete), check],
    [[id, 'stale-completion'], [check.id, 'waiting-for-dependency', [id]]], null);
  await select([decision(approval), check], [[id, 'eligible'], [check.id, 'waiting-for-dependency', [id]]], id);
  await select([decision(approval, complete), check], [[id, 'complete'], [check.id, 'eligible']], check.id);
});

test('detects a declared fixture collision, then proposes waves for the explicitly serialized plan', () => {
  const tasks = [
    task('normalize', [criterion('normalization', 'Inspect fixture values', 'Normalized')], { writePaths: ['fixture/sample.csv'] }),
    task('annotate', [criterion('annotations', 'Inspect fixture header', 'Annotated')], { writePaths: ['fixture/sample.csv'] }),
    task('document', [criterion('documentation', 'Inspect example text', 'Explains the fixture')], { writePaths: ['docs/example.md'] }),
  ];
  const requirements = ['normalization', 'annotations', 'documentation'];
  const conflict = graph(requirements, tasks, 1);
  assert.equal(conflict.writeConflictCount, 1);
  assert.deepEqual(conflict.writeConflicts, [{ taskIds: ['annotate', 'normalize'], writePaths: ['fixture/sample.csv', 'fixture/sample.csv'] }]);
  assert.equal(conflict.suggestedWaves, null);
  tasks[1].prerequisites = ['normalize'];
  const revised = graph(requirements, tasks, 0);
  assert.equal(revised.writeConflictCount, 0);
  assert.deepEqual(revised.suggestedWaves, [['document', 'normalize'], ['annotate']]);
  assert.equal(revised.status, 'analysis-suggested');
});

test('extraction and local validation have distinct checks; unresolved permission holds only release', async t => {
  const seeded = 'sample,count\nsynthetic-a,3\n';
  const extract = criterion('extract-seed', 'Count data rows in staged CSV', '1');
  const validate = criterion('validate-local', 'Inspect staged CSV header', 'sample,count');
  const permission = criterion('release-permission', 'Inspect separate permission decision', 'Explicit permission for release');
  const plan = [task('extract', [extract]), task('validate', [validate], { prerequisites: ['extract'] }),
    task('decide-permission', [permission]), task('release', [], { prerequisites: ['validate', 'decide-permission'] })];
  assert.deepEqual(coverage(graph(['extract-seed', 'validate-local', 'release-permission'], plan, 0)),
    [['extract-seed', ['extract']], ['validate-local', ['validate']], ['release-permission', ['decide-permission']]]);
  assert.equal(seeded.trimEnd().split('\n').length - 1, Number(extract.expected));
  assert.equal(seeded.split('\n')[0], validate.expected);
  const extracted = receipt('synthetic extraction: one row present\n',
    '3ae6d77c290dc277e25522962aefe5f224722cd7cf0dcc9d58f45bd383c23581', '1');
  const pending = { workflowRevision, unitRevision: '1', decision: 'pending' };
  const units = [unit('extract', [], { completion: extracted }), unit('validate', ['extract']),
    unit('decide-permission', [], { requiresApproval: true, approval: pending }),
    unit('release', ['validate', 'decide-permission'])];
  const select = await selection(t);
  await select(units, [['extract', 'complete'], ['validate', 'eligible'], ['decide-permission', 'approval-required'],
    ['release', 'waiting-for-dependency', ['validate', 'decide-permission']]], 'validate');
  const validated = { ...receipt(seeded,
    '8fd5700a0248cbbdf9a55d094edeec98732442882fab965e8b6ff21a2954e9b9', '1'), dependencies: [
    { id: 'extract', revision: '1', receiptSha256: extracted.receiptSha256 },
  ] };
  units[1] = unit('validate', ['extract'], { completion: validated });
  await select(units, [['extract', 'complete'], ['validate', 'complete'], ['decide-permission', 'approval-required'],
    ['release', 'waiting-for-dependency', ['decide-permission']]], null);
});

test('reports an unmapped requirement and a cycle; only the repaired dependency graph has a critical path', () => {
  const requirements = ['stage-rows', 'verify-rows', 'describe-source'];
  const stage = task('stage', [criterion('stage-rows', 'Count staged rows', '1')], { prerequisites: ['verify'], durationMinutes: 2 });
  const verify = task('verify', [criterion('verify-rows', 'Count valid staged rows', '1')], { prerequisites: ['stage'], durationMinutes: 5 });
  const tasks = [stage, verify];
  const cyclic = graph(requirements, tasks, 1);
  assert.deepEqual(cyclic.missingCoverage, ['describe-source']);
  assert.deepEqual(cyclic.cycleBlockedTaskIds, ['stage', 'verify']);
  assert.equal(cyclic.criticalPath, null);
  assert.equal(cyclic.suggestedOrder, null);

  stage.prerequisites = [];
  const repaired = graph(requirements, tasks, 1);
  assert.deepEqual(repaired.cycleBlockedTaskIds, []);
  assert.deepEqual(repaired.missingCoverage, ['describe-source']);
  assert.deepEqual(repaired.criticalPath, { taskIds: ['stage', 'verify'], estimatedMinutes: 7 });
  assert.equal(repaired.suggestedOrder, null);
  tasks.push(task('describe', [criterion('describe-source', 'Read synthetic source label', 'Synthetic')]));
  const mapped = graph(requirements, tasks, 0);
  assert.deepEqual(mapped.missingCoverage, []);
  assert.deepEqual(mapped.criticalPath, repaired.criticalPath);
  assert.deepEqual(mapped.suggestedWaves, [['describe', 'stage'], ['verify']]);
});
