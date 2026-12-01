import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parsePinnedRecord } from '../../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const asset = new URL('../../../skills/research-study-design/assets/proposal-method-revision-handoff.md', import.meta.url);
// Fixed independently of the submitted fixture. Never backfill a pin from parsed content.
const pins = Object.freeze({
  problem: '273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41',
  a: '700ca108c6c32c4a28b8bd48771687e575552e254333c78a050ff2d0fb4116a0',
  b: '5c6123b0c5c4baf9e1c780eace7945dfb047888b07bea9fe931694e16bdd35e9',
  approval: 'd618be8b768574c8c15946991e3782c4b91b0de520fe38cbf565b962bba77bf3',
});
const tags = { problem: 'problem', a: 'method-a', b: 'method-b', approval: 'procedure-approval' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = row => Buffer.from(JSON.stringify(row));

function fixture() {
  const bytes = readFileSync(asset);
  assert.ok(bytes.length <= 8192, 'Expected a bounded synthetic asset');
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r?\n/);
  assert.equal(lines.filter(line => line.startsWith('```proposal-')).length, 4);
  return Object.fromEntries(Object.entries(tags).map(([key, tag]) => {
    const marker = `\`\`\`proposal-${tag}-v1`;
    const start = lines.indexOf(marker);
    assert.ok(start >= 0 && start === lines.lastIndexOf(marker), `Expected exactly one ${tag} block`);
    assert.equal(lines[start + 2], '```');
    return [key, Buffer.from(lines[start + 1])];
  }));
}

function shape(row, names) {
  assert.ok(row !== null && typeof row === 'object' && !Array.isArray(row), 'Expected a record');
  assert.deepEqual(Object.keys(row).sort(), names.split(' ').sort());
}
const id = value => typeof value === 'string' && value.length <= 48 && /^[a-z]/.test(value) && !/[^a-z0-9-]/.test(value);
const digest = value => typeof value === 'string' && value.length === 64 && !/[^a-f0-9]/.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
  value === value.trim() && !/[\u0000-\u001f\u007f-\u009f]/u.test(value);

// A local fixture check, not an approval service. The caller must hold the pins outside these records.
function review(records, expected, selection) {
  assert.ok(selection === 'a' || selection === 'b', 'Select a held method revision');
  const problem = parsePinnedRecord(records.problem, expected.problem);
  shape(problem, 'schemaVersion id question outcome nonGoal');
  assert.ok(problem.schemaVersion === 1 && id(problem.id) && [problem.question, problem.outcome, problem.nonGoal].every(text));

  const readMethod = key => {
    const row = parsePinnedRecord(records[key], expected[key]);
    shape(row, 'schemaVersion revision problemSha256 input action output claim');
    assert.ok(row.schemaVersion === 1 && id(row.revision) && [row.input, row.action, row.output].every(text));
    assert.equal(row.problemSha256, expected.problem, 'Method does not bind the approved problem');
    shape(row.claim, 'id baseline');
    assert.ok(id(row.claim.id) && (row.claim.baseline === null || id(row.claim.baseline)));
    return row;
  };
  const methods = { a: readMethod('a'), b: readMethod('b') };
  assert.notEqual(methods.a.revision, methods.b.revision, 'Competing methods require distinct revisions');
  assert.equal(methods.a.claim.id, methods.b.claim.id, 'Claim identity changed');
  const approval = parsePinnedRecord(records.approval, expected.approval);
  shape(approval, 'schemaVersion decision problemSha256 methodRevision methodSha256');
  assert.ok(approval.schemaVersion === 1 && approval.decision === 'approved' &&
    digest(approval.problemSha256) && id(approval.methodRevision) && digest(approval.methodSha256));

  const { revision, input, action, output, claim } = methods[selection];
  const methodSha256 = expected[selection];
  const procedure = approval.problemSha256 === expected.problem && approval.methodRevision === revision &&
    approval.methodSha256 === methodSha256 ? 'current' : 'stale';
  const claimStatus = claim.baseline === null ? 'open-missing-baseline' : 'comparison-specified-unrun';
  return {
    problemSha256: expected.problem, methodSha256, method: { revision, input, action, output },
    approvalSha256: expected.approval, procedure, claim: { ...claim, status: claimStatus },
    handoff: procedure === 'current' && claim.baseline !== null ? 'eligible-for-planning-review' : 'withheld',
    executionApproval: 'not-granted',
  };
}

test('selecting the competing method preserves exact Part 1 but does not inherit procedure approval or a baseline', () => {
  const records = fixture();
  const originalProblem = Buffer.from(records.problem);
  const originalApproval = Buffer.from(records.approval);
  const a = review(records, pins, 'a');
  const b = review(records, pins, 'b');
  assert.deepEqual(records.problem, originalProblem);
  assert.deepEqual(records.approval, originalApproval);
  assert.equal(a.problemSha256, pins.problem);
  assert.equal(b.problemSha256, pins.problem);
  assert.equal(a.methodSha256, pins.a);
  assert.equal(b.methodSha256, pins.b);
  assert.equal(b.approvalSha256, a.approvalSha256);
  assert.deepEqual(b.method, {
    revision: 'method-b', input: 'Synthetic service logs from the two-lane toy queue.',
    action: 'Pair logged arrivals with service starts and calculate the median elapsed time.',
    output: 'Median wait in minutes for the two-lane queue only.',
  });
  assert.equal(a.claim.id, b.claim.id);
  assert.equal(a.claim.baseline, 'one-lane-paper-timestamps');
  assert.equal(a.procedure, 'current');
  assert.equal(a.handoff, 'eligible-for-planning-review');
  assert.deepEqual(b.claim, { id: 'wait-reduction', baseline: null, status: 'open-missing-baseline' });
  assert.equal(b.procedure, 'stale');
  assert.equal(b.handoff, 'withheld');
  assert.equal(a.executionApproval, 'not-granted');
  assert.equal(b.executionApproval, 'not-granted');
});

test('even independently reviewed method B stays blocked without its own baseline', () => {
  const records = fixture();
  const approval = json({ ...parsePinnedRecord(records.approval, pins.approval), methodRevision: 'method-b', methodSha256: pins.b });
  assert.throws(() => review({ ...records, approval }, pins, 'b'), /Record pin mismatch/);
  const next = review({ ...records, approval }, { ...pins, approval: sha(approval) }, 'b');
  assert.equal(next.procedure, 'current');
  assert.equal(next.claim.status, 'open-missing-baseline');
  assert.equal(next.handoff, 'withheld');
});

test('method approval cannot be applied to changed bytes even with the same revision label', () => {
  const records = fixture();
  const a = json({ ...parsePinnedRecord(records.a, pins.a), action: 'Compare the median waits using only the morning pairs.' });
  assert.throws(() => review({ ...records, a }, pins, 'a'), /Record pin mismatch/);
  const changed = review({ ...records, a }, { ...pins, a: sha(a) }, 'a');
  assert.equal(changed.method.revision, 'method-a');
  assert.equal(changed.procedure, 'stale');
  assert.equal(changed.handoff, 'withheld');
});

test('rejects byte drift, wrong subjects, duplicate JSON keys and unknown selections', () => {
  const records = fixture();
  const problem = Buffer.concat([records.problem, Buffer.from('\n')]);
  assert.throws(() => review({ ...records, problem }, pins, 'b'), /Record pin mismatch/);
  const method = parsePinnedRecord(records.b, pins.b);
  const wrongProblem = json({ ...method, problemSha256: 'f'.repeat(64) });
  assert.throws(() => review({ ...records, b: wrongProblem }, { ...pins, b: sha(wrongProblem) }, 'b'), /approved problem/);
  const duplicate = Buffer.from(records.b.toString().replace('"revision":', '"revision":"method-a","revision":'));
  assert.throws(() => review({ ...records, b: duplicate }, { ...pins, b: sha(duplicate) }, 'b'), /without duplicate keys/);
  assert.throws(() => review(records, pins, 'latest'), /Select a held method/);
});
