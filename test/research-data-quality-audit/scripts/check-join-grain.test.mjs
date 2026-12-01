import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-data-quality-audit/scripts/check-join-grain.mjs', import.meta.url));
const input = { kind: 'join-grain-worklist', schemaVersion: 1, leftSha256: 'a'.repeat(64), rightSha256: 'b'.repeat(64),
  outputSha256: 'c'.repeat(64), join: 'left', cardinality: 'many-to-one', leftRows: 3, rightRows: 1, outputRows: 3,
  groups: [{ id: 'opaque1', left: 2, right: 1 }, { id: 'opaque2', left: 1, right: 0 }],
};
function run(changes) {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({ ...input, ...changes }) });
  if (result.error) throw result.error;
  assert.doesNotMatch(result.stdout, /opaque/);
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null };
}

test('an unmatched left key contributes one output per left row only in a left join', () => {
  const left = run({});
  assert.equal(left.status, 0);
  assert.equal(left.report.predictedOutputRows, '3');
  assert.equal(left.report.unmatchedLeftGroups, 1);
  const inner = run({ join: 'inner', outputRows: 2 });
  assert.equal(inner.status, 0);
  assert.equal(inner.report.predictedOutputRows, '2');
});

test('catches fan-out even when the observed output count agrees, and catches incomplete inputs', () => {
  const groups = [{ ...input.groups[0], right: 2 }, input.groups[1]];
  const fanout = run({ groups, rightRows: 2, outputRows: 5 });
  assert.equal(fanout.status, 1);
  assert.deepEqual(fanout.report.issues, ['cardinality-violation']);
  assert.deepEqual(run({ groups: input.groups.slice(0, 1) }).report.issues, ['input-group-coverage-mismatch', 'output-count-mismatch']);
  assert.equal(run({ groups: [input.groups[0], input.groups[0]] }).status, 1);
});
