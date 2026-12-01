import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-task-contracts/scripts/check-approved-design-task-graph.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const invariantBytes = '{"schemaVersion":1,"kind":"invariants","requirementIds":["INV-schema","INV-report","INV-empty"],"units":[{"id":"schema","prerequisites":[],"durationMinutes":2,"writePaths":[],"checks":[{"id":"CHECK-schema","requirementId":"INV-schema","observation":"Inspect sample row fields","expected":"Only label and count"}]},{"id":"report","prerequisites":["schema"],"durationMinutes":3,"writePaths":[],"checks":[{"id":"CHECK-report","requirementId":"INV-report","observation":"Inspect sample report","expected":"Count: 7"}]}]}';
const archiveBytes = '{"schemaVersion":1,"kind":"archived-data","requirementIds":["REQ-import","REQ-analyze"],"units":[{"id":"import","prerequisites":[],"durationMinutes":4,"writePaths":[],"checks":[{"id":"CHECK-import","requirementId":"REQ-import","observation":"Count staged rows","expected":"2"}]},{"id":"analyze","prerequisites":["import"],"durationMinutes":7,"writePaths":[],"checks":[{"id":"CHECK-analyze","requirementId":"REQ-analyze","observation":"Sum staged counts","expected":"7"}]}],"collection":{"status":"waived","reasonCode":"existing-snapshot","reason":"A frozen two-row snapshot already exists.","snapshotId":"synthetic-snapshot-1"}}';
const incompleteArchiveBytes = archiveBytes.replace('"REQ-analyze"],"units"', '"REQ-analyze","REQ-review"],"units"');
// Fixed independently of the envelope and of candidate dependency edits.
const invariantPin = '53d1e7b1fdc7822c356dc71159e13dc31161c58fba99fbf0c2dc9723849b2672';
const archivePin = '5348e112d1ed8a1a0c479d9280fbc9a32d6ac8a28f1f4277a6cb90bc9d6de9bc';
const incompleteArchivePin = 'a4afab1f44f1ddd4d63f06d42c23f63e631a57553224ab5640f6bd3269b3daa4';

function envelope(design, addedPrerequisites = []) {
  return JSON.stringify({ approvedDesignBase64: Buffer.from(design).toString('base64'), addedPrerequisites });
}

function run(input, pin, exit) {
  const result = spawnSync(process.execPath, [checker, pin], { input, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, exit, result.stdout);
  const report = JSON.parse(result.stdout);
  if (exit !== 2) {
    assert.equal(report.approvedDesignSha256, pin);
    assert.equal(report.diagnostic.inputSha256, hash(JSON.stringify(report.graph)));
  } else {
    assert.equal(report.status, 'invalid-input');
    assert.equal(Object.hasOwn(report, 'graph'), false);
    assert.equal(Object.hasOwn(report, 'diagnostic'), false);
  }
  return report;
}

function checkRepair({ bytes, pin, path, missing, estimatedMinutes }) {
  const before = run(envelope(bytes, [{ unitId: path[0], prerequisiteId: path[1] }]), pin, 1);
  const after = run(envelope(bytes), pin, 1);
  assert.equal(before.status, 'blocked');
  assert.equal(after.status, 'blocked');
  assert.deepEqual(before.diagnostic.missingCoverage, [missing]);
  assert.deepEqual(after.diagnostic.missingCoverage, [missing]);
  assert.deepEqual(before.diagnostic.cycleBlockedTaskIds, path);
  assert.deepEqual(after.diagnostic.cycleBlockedTaskIds, []);
  assert.equal(before.diagnostic.criticalPath, null);
  assert.deepEqual(after.diagnostic.criticalPath, { taskIds: path, estimatedMinutes });
  assert.equal(before.diagnostic.suggestedOrder, null);
  assert.equal(after.diagnostic.suggestedOrder, null);
  assert.deepEqual(before.graph.requirements, after.graph.requirements);
  assert.deepEqual(before.checkLinks, after.checkLinks);
  assert.deepEqual(before.diagnostic.coverage, after.diagnostic.coverage);
  assert.deepEqual(before.collection, after.collection);
  assert.deepEqual(before.graph.tasks[1], after.graph.tasks[1]);
  assert.deepEqual(before.graph.tasks[0], { ...after.graph.tasks[0], prerequisites: [path[1]] });
  return after;
}

test('approved invariant IDs trace to their units and survive removal of only the candidate back edge', () => {
  const report = checkRepair({ bytes: invariantBytes, pin: invariantPin, path: ['schema', 'report'], missing: 'INV-empty', estimatedMinutes: 5 });
  assert.deepEqual(report.diagnostic.coverage, [
    { requirementId: 'INV-schema', mandatory: true, taskIds: ['schema'] },
    { requirementId: 'INV-report', mandatory: true, taskIds: ['report'] },
    { requirementId: 'INV-empty', mandatory: true, taskIds: [] },
  ]);
  assert.deepEqual(report.graph.tasks[1].prerequisites, ['schema']);
  assert.deepEqual(report.checkLinks.map(({ checkId, unitId, requirementId }) => [checkId, unitId, requirementId]), [
    ['CHECK-schema', 'schema', 'INV-schema'], ['CHECK-report', 'report', 'INV-report'],
  ]);
});

test('the archived design derives import then analyze, each with its own check and an explicit collection waiver', () => {
  const report = run(envelope(archiveBytes), archivePin, 0);
  assert.equal(report.status, 'analysis-suggested');
  assert.deepEqual(report.diagnostic.suggestedOrder, ['import', 'analyze']);
  assert.deepEqual(report.collection, {
    status: 'waived', reasonCode: 'existing-snapshot', reason: 'A frozen two-row snapshot already exists.', snapshotId: 'synthetic-snapshot-1',
  });
  assert.deepEqual(report.checkLinks, [
    { checkId: 'CHECK-import', unitId: 'import', requirementId: 'REQ-import', acceptanceIndex: 0 },
    { checkId: 'CHECK-analyze', unitId: 'analyze', requirementId: 'REQ-analyze', acceptanceIndex: 0 },
  ]);
  assert.deepEqual(report.graph.tasks.map(task => [task.id, task.prerequisites, task.acceptance]), [
    ['import', [], [{ requirementId: 'REQ-import', observation: 'Count staged rows', expected: '2' }]],
    ['analyze', ['import'], [{ requirementId: 'REQ-analyze', observation: 'Sum staged counts', expected: '7' }]],
  ]);
});

test('an archived data coverage gap is distinct from a cycle and persists after repair', () => {
  checkRepair({ bytes: incompleteArchiveBytes, pin: incompleteArchivePin, path: ['import', 'analyze'], missing: 'REQ-review', estimatedMinutes: 11 });
});

test('exact approval fails closed on changed bytes or a pin supplied by the envelope', () => {
  assert.match(run(envelope(`${archiveBytes}\n`), archivePin, 2).error, /does not match/);
  assert.match(run(envelope(archiveBytes.replace('REQ-import', 'REQ-surprise')), archivePin, 2).error, /does not match/);
  const selfPinned = { ...JSON.parse(envelope(archiveBytes)), approvedDesignSha256: archivePin };
  assert.match(run(JSON.stringify(selfPinned), archivePin, 2).error, /envelope fields/);
});

test('a matching pin does not excuse an omitted, optional or invalid collection waiver', () => {
  for (const change of [
    record => { delete record.collection; },
    record => { delete record.collection.reason; },
    record => { record.collection.reason = ' \t '; },
    record => { record.collection.status = 'optional'; },
    record => { record.collection.reasonCode = 'convenience'; },
    record => { record.collection.snapshotId = ''; },
  ]) {
    const record = JSON.parse(archiveBytes);
    change(record);
    const bytes = JSON.stringify(record);
    // Deliberately pin malformed fixtures here to reach validation after the digest check.
    assert.match(run(envelope(bytes), hash(bytes), 2).error, /collection waiver|approved design fields/i);
  }
});

test('strict parsing rejects duplicate keys, invalid UTF-8, noncanonical base64 and oversized inputs', () => {
  const duplicate = archiveBytes.replace('"kind":', '"ki\\u006ed":"invariants","kind":');
  assert.match(run(envelope(duplicate), hash(duplicate), 2).error, /duplicate JSON object key/i);
  const duplicateEnvelope = envelope(archiveBytes).replace('"addedPrerequisites":', '"addedPrer\\u0065quisites":[],"addedPrerequisites":');
  assert.match(run(duplicateEnvelope, archivePin, 2).error, /duplicate JSON object key/i);
  const invalidUtf8 = Buffer.from([0xc0, 0x80]);
  assert.equal(run(envelope(invalidUtf8), hash(invalidUtf8), 2).error, 'Invalid UTF-8.');
  assert.equal(run(invalidUtf8, archivePin, 2).error, 'Invalid UTF-8.');
  const noncanonical = JSON.parse(envelope(archiveBytes));
  noncanonical.approvedDesignBase64 += ' ';
  assert.match(run(JSON.stringify(noncanonical), archivePin, 2).error, /canonical base64/);
  assert.match(run(envelope(' '.repeat(64 * 1024 + 1)), archivePin, 2).error, /bounded canonical base64/);
  assert.match(run(' '.repeat(128 * 1024 + 1), archivePin, 2).error, /128 KiB/);
});

test('candidate prerequisites cannot override the design, duplicate an edge or link an unknown unit', () => {
  for (const [edge, expected] of [
    [{ unitId: 'analyze', prerequisiteId: 'import', requirementId: 'other' }, /added prerequisite fields/],
    [{ unitId: 'analyze', prerequisiteId: 'import' }, /duplicate prerequisite link/i],
    [{ unitId: 'analyze', prerequisiteId: 'collect' }, /declared units/],
  ]) assert.match(run(envelope(archiveBytes, [edge]), archivePin, 2).error, expected);
});
