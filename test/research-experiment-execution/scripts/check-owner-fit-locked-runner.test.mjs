import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { advanceFixture, lockFixture } from '../../../skills/research-experiment-execution/scripts/check-owner-fit-locked-runner.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => `${JSON.stringify(value)}\n`;

test('locked two-unit execution stops on missing or stale records, then resumes once and inventories verified bytes', t => {
  const root = mkdtempSync(join(tmpdir(), 'aio-two-unit-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = name => join(root, name);
  const read = name => readFileSync(file(name));
  const json = name => JSON.parse(read(name));
  const put = (name, value) => writeFileSync(file(name), encode(value));
  const snapshot = () => Object.fromEntries(readdirSync(root).map(name => {
    const stat = statSync(file(name), { bigint: true });
    return [name, [hash(read(name)), stat.ino, stat.mtimeNs]];
  }));
  const blocked = reason => {
    const before = snapshot();
    assert.deepEqual(advanceFixture(root), { status: 'blocked', reason, authenticatedApproval: false });
    assert.deepEqual(snapshot(), before);
  };

  blocked('lock-missing-or-mismatched');
  const lockSha256 = lockFixture(root);
  const lock = read('lock.json');
  assert.equal(lockSha256, hash(lock));
  put('lock.json', { ...json('lock.json'), pairs: [[0, 0]] });
  blocked('lock-missing-or-mismatched');
  writeFileSync(file('lock.json'), lock);
  assert.throws(() => lockFixture(root), { code: 'EEXIST' });

  assert.deepEqual(advanceFixture(root), {
    status: 'executed', unit: 'paired-differences', next: 'review-required', authenticatedApproval: false,
  });
  assert.deepEqual(readdirSync(root).sort(), ['lock.json', 'unit-one.attempt.json', 'unit-one.receipt.json']);
  const first = read('unit-one.attempt.json');
  const receipt = read('unit-one.receipt.json');
  const firstEntry = snapshot()['unit-one.attempt.json'];
  const observed = json('unit-one.attempt.json');
  assert.deepEqual(observed.output, { differences: [2, -2, 0] });
  assert.equal(observed.attempt, 1);
  assert.equal(observed.lockSha256, lockSha256);
  assert.equal(json('unit-one.receipt.json').attemptSha256, hash(first));

  // Separately authored fictional review record; not issued by the runner or an actual human approval channel.
  const revisionSha256 = hash(encode({ lockSha256, unit: 'summarize-differences' }));
  const check = { checkId: 'review-differences', toolId: 'fixture-receipt-check', revisionSha256, evidenceSha256: hash(receipt) };
  const decision = {
    reviewKind: 'independent-fixture-review', decisionId: 'synthetic-review', orderId: 'summarize-differences',
    outcome: 'approved', workflowSha256: lockSha256, orderRevisionSha256: revisionSha256,
    actionSha256: hash(encode({ action: 'summarize-differences', output: 'unit-two.attempt.json' })), checks: [check],
  };
  blocked('gate-missing');
  put('gate.json', decision);
  rmSync(file('unit-one.receipt.json'));
  blocked('receipt-missing');
  put('unit-one.receipt.json', { ...JSON.parse(receipt), attemptSha256: '0'.repeat(64) });
  blocked('receipt-mismatched');
  writeFileSync(file('unit-one.receipt.json'), receipt);
  put('gate.json', { ...decision, workflowSha256: '0'.repeat(64) });
  blocked('gate-mismatched');
  put('gate.json', { ...decision, checks: [{ ...check, evidenceSha256: '0'.repeat(64) }] });
  blocked('gate-mismatched');
  put('gate.json', { ...decision, outcome: 'denied' });
  blocked('gate-denied');
  put('gate.json', decision);
  assert.ok(!readdirSync(root).includes('unit-two.attempt.json'));

  const result = advanceFixture(root);
  assert.deepEqual(snapshot()['unit-one.attempt.json'], firstEntry);
  assert.deepEqual(json('unit-two.attempt.json'), {
    schemaVersion: 1, lockSha256, unit: 'summarize-differences', attempt: 1, status: 'completed',
    inputs: { attemptSha256: hash(first), receiptSha256: hash(receipt), gateSha256: hash(read('gate.json')) },
    output: { count: 3, total: 0, mean: 0 },
  });
  const entry = name => ({ name, sha256: hash(read(name)) });
  assert.deepEqual(json('inventory.json'), {
    schemaVersion: 1, lockSha256, authenticatedApproval: false,
    attempts: ['unit-one.attempt.json', 'unit-two.attempt.json'].map(entry),
    records: ['lock.json', 'unit-one.receipt.json', 'gate.json'].map(entry),
  });
  assert.deepEqual(result, {
    status: 'complete', executed: 'summarize-differences', inventorySha256: hash(read('inventory.json')), authenticatedApproval: false,
  });
  const complete = snapshot();
  assert.deepEqual(advanceFixture(root), { ...result, executed: null });
  assert.deepEqual(snapshot(), complete);

  put('unit-two.attempt.json', { ...json('unit-two.attempt.json'), output: { count: 3, total: 1, mean: 1 / 3 } });
  blocked('unit-two-attempt-mismatched');
});
