import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAttempts } from '../../../skills/research-experiment-execution/scripts/check-attempts.mjs';

const planned = { kind: 'computational-attempt-ledger', schemaVersion: 1, cap: 3,
  conditions: [{ id: 'control', repeats: 2 }, { id: 'variant', repeats: 1 }] };
const attempts = [
  { id: 'failed', condition: 'control', repeat: 1, execution: 'failed', qc: 'not-checked', outcome: 'not-assessed' },
  { id: 'retry', condition: 'control', repeat: 1, execution: 'completed', qc: 'passed', outcome: 'null' },
  { id: 'bad-qc', condition: 'variant', repeat: 1, execution: 'completed', qc: 'failed', outcome: 'not-assessed' },
];

test('failed attempts count toward the cap without becoming null results or unrun repeats', () => {
  const checked = checkAttempts({ ...planned, attempts });
  assert.equal(checked.status, 'cap-reached');
  assert.equal(checked.remaining, 0);
  assert.deepEqual(checked.conditions, [
    { condition: 'control', planned: 2, unrun: 1, attemptedWithoutPassingQc: 0, passedQc: 1, validNullAttempts: 1 },
    { condition: 'variant', planned: 1, unrun: 0, attemptedWithoutPassingQc: 1, passedQc: 0, validNullAttempts: 0 },
  ]);
  assert.equal(checkAttempts({ ...planned, attempts: [...attempts, { ...attempts[0], id: 'extra', repeat: 2 }] }).status, 'cap-exceeded');
});

test('rejects unplanned repeats, retries after QC pass, and unverified outcomes', () => {
  assert.throws(() => checkAttempts({ ...planned, attempts: [{ ...attempts[0], repeat: 3 }] }), /unplanned/);
  assert.throws(() => checkAttempts({ ...planned, attempts: [...attempts, { ...attempts[1], id: 'duplicate-repeat' }] }), /cannot be retried/);
  assert.throws(() => checkAttempts({ ...planned, attempts: [{ ...attempts[2], outcome: 'null' }] }), /conflict/);
});
