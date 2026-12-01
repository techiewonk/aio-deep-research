import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-pilot-readiness/scripts/check-readiness.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtureSha256 = sha('synthetic count fixture v1');
const protocolSha256 = sha('synthetic count protocol v1');
const plan = {
  fixtureSha256, protocolSha256,
  requiredChecks: [
    { id: 'count', criterion: 'Counts both synthetic rows.' },
    { id: 'blank', criterion: 'Skips the optional blank line.' },
  ],
};
const observation = (checkId, fields = {}) => ({
  id: `${checkId}-1`, checkId, fixtureSha256, protocolSha256,
  status: 'passed', detail: 'Observed the expected synthetic count.', retestOf: null, retestReason: null,
  ...fields,
});
const record = (...observations) => ({ kind: 'pilot-dry-run', schemaVersion: 1, plan, observations });
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
function check(input, expectedExit) {
  const bytes = `${JSON.stringify(input, null, 2)}\n`;
  const result = run(bytes);
  assert.equal(result.status, expectedExit, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.inputSha256, sha(bytes));
  assert.equal(receipt.kind, 'pilot-readiness-receipt');
  assert.equal(receipt.status, expectedExit ? 'blocked' : 'declared-checks-passed');
  assert.deepEqual(receipt.plan, plan);
  assert.deepEqual(receipt.observations, input.observations);
  return receipt;
}

test('checks both planned digests on every observation, including retained history', () => {
  const failed = observation('count', { status: 'failed', detail: 'Counted one row.', fixtureSha256: sha('stale fixture') });
  const retest = observation('count', { id: 'count-2', retestOf: failed.id, retestReason: 'Reset the local counter.' });
  const blank = observation('blank', { protocolSha256: sha('stale protocol') });
  const receipt = check(record(failed, blank, retest), 1);
  assert.deepEqual(receipt.blockers, [
    { checkId: 'count', observationId: 'count-1', reason: 'stale', mismatchedDigests: ['fixtureSha256'] },
    { checkId: 'blank', observationId: 'blank-1', reason: 'stale', mismatchedDigests: ['protocolSha256'] },
  ]);
});

test('retains a failed observation and blocks until a matching linked retest passes', () => {
  const failed = observation('count', { status: 'failed', detail: 'Counted one row.' });
  const blank = observation('blank');
  const blocked = check(record(failed, blank), 1);
  assert.deepEqual(blocked.blockers, [{ checkId: 'count', observationId: 'count-1', reason: 'failed' }]);
  const retest = observation('count', { id: 'count-2', retestOf: failed.id, retestReason: 'Reset the local counter.' });
  const receipt = check(record(failed, blank, retest), 0);
  assert.deepEqual(receipt.blockers, []);
  assert.match(receipt.limits, /does not authorize or start downstream work/);
});

test('blocks both missing and unavailable checks', () => {
  const receipt = check(record(observation('blank', { status: 'unavailable', detail: 'Blank-line probe disabled.' })), 1);
  assert.deepEqual(receipt.blockers, [
    { checkId: 'count', reason: 'missing' },
    { checkId: 'blank', observationId: 'blank-1', reason: 'unavailable' },
  ]);
});

test('rejects an unlinked pass after failure and escaped duplicate JSON keys', () => {
  const failed = observation('count', { status: 'failed', detail: 'Counted one row.' });
  const unlinked = run(JSON.stringify(record(failed, observation('count', { id: 'count-2' }), observation('blank'))));
  assert.equal(unlinked.status, 1);
  assert.equal(unlinked.stdout, '');
  assert.match(unlinked.stderr, /retest must link/);

  const duplicate = JSON.stringify(record(observation('count'), observation('blank')))
    .replace('"status":"passed"', '"status":"failed","st\\u0061tus":"passed"');
  const rejected = run(duplicate);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, '');
  assert.match(rejected.stderr, /duplicate JSON key/);
});
