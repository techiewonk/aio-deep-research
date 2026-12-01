import assert from 'node:assert/strict';
import test from 'node:test';
import { replayHeldTask } from '../../../skills/research-task-contracts/scripts/check-held-task-lifecycle.mjs';

const bytes = value => Buffer.from(JSON.stringify(value));
// Expected pins are fixed independently of the bytes supplied to replay.
const pins = {
  artifact: '0f726521ffff76b14c83452a5410ed3eb09160214565b6a30632556fb1028114',
  contract: '4fed743671261133a1c9da61613d2eb840ae8a6151529d3de82b07f056d7682e',
  held: '346adc9d109c4530989b25e80a3fb0d58cb89cf705ca97068b32e49138dfd321',
  retry: '13ecd3312516e16ace30eaa29118aab237ff369ae404d3182119956cd831b858',
  capped: 'f6d87e3e02fb6f39cf08bb65196e4d6c5753edb3f9e3af219040bfb95ae08c43',
  pass: '0cbda706c65a29578854f5cd910556c2bbf359b2a74f1be11059b5990379c175',
  stale: 'efe619e3a72b33c1c9b3e938574ff14b225db9a97dd9374a4e94549735176c26',
  fail: 'bb9b9bfdcf8db8acac1eb613d8fbfe22d43be8e8967030983e8e348e41f8512f',
};
const contractBytes = bytes({ schemaVersion: 1, id: 'count-pebbles', revision: 2, owner: 'recorder', reviewer: 'checker',
  objective: 'Count the marks on the synthetic tally.', dueDate: '2031-04-08', maxAttempts: 2,
  artifact: 'tally', subjectSha256: pins.artifact, check: 'count-marks' });
const held = [{ type: 'dispatch' }, { type: 'acknowledge' }, { type: 'reschedule', dueDate: '2031-04-12' }, { type: 'remind' }];
const retry = [...held, { type: 'attempt-failed' }, { type: 'retry' }];
const capped = [...retry, { type: 'attempt-failed' }, { type: 'retry' }];
const input = (events, logSha256) => ({ contractBytes, contractSha256: pins.contract,
  logBytes: bytes({ contractSha256: pins.contract, events }), logSha256 });
const artifactBytes = Buffer.from('marks: |||\n');
const pass = { contractSha256: pins.contract, task: 'count-pebbles', revision: 2, attempt: 1, artifact: 'tally',
  subjectSha256: pins.artifact, check: 'count-marks', reviewer: 'checker', outcome: 'pass' };
const evidence = (receipt = pass, reviewSha256 = pins.pass) => ({ artifactBytes, reviewBytes: bytes(receipt), reviewSha256 });

test('acknowledgement and a trailing reminder leave a missing artifact outstanding at the contracted date', () => {
  assert.deepEqual(replayHeldTask(input(held, pins.held)), {
    task: 'count-pebbles', revision: 2, dueDate: '2031-04-08', status: 'outstanding',
    started: 1, failures: 0, activeAttempt: 1, acknowledged: true, reminders: 1,
    rejected: [{ index: 2, reason: 'reschedule-not-authorized' }], artifact: 'missing', review: 'missing',
  });
});

test('the cap rejects a third attempt and a byte-matching artifact cannot lift the stop', () => {
  const stopped = input(capped, pins.capped);
  const report = replayHeldTask({ ...stopped, artifactBytes });
  assert.equal(report.status, 'stopped-at-cap');
  assert.deepEqual([report.started, report.failures, report.activeAttempt], [2, 2, null]);
  assert.equal(report.dueDate, '2031-04-08');
  assert.deepEqual(report.rejected, [{ index: 2, reason: 'reschedule-not-authorized' }, { index: 7, reason: 'attempt-cap' }]);
  assert.deepEqual([report.artifact, report.review], ['bytes-match', 'missing']);
  const withEarlierPass = replayHeldTask({ ...stopped, ...evidence() });
  assert.deepEqual([withEarlierPass.status, withEarlierPass.review], ['stopped-at-cap', 'not-current']);
});

test('only a current passing review of the exact observed bytes counts as matching evidence', () => {
  const pending = input(held, pins.held);
  const passing = replayHeldTask({ ...pending, ...evidence() });
  assert.deepEqual([passing.status, passing.artifact, passing.review], ['review-evidence-matches', 'bytes-match', 'pass']);
  for (const [overrides, expectedArtifact, expectedReview] of [
    [{ artifactBytes }, 'bytes-match', 'missing'],
    [{ ...evidence(), artifactBytes: null }, 'missing', 'not-current'],
    [{ ...evidence(), artifactBytes: Buffer.from('marks: |||\r\n') }, 'changed', 'not-current'],
    [evidence({ ...pass, revision: 1 }, pins.stale), 'bytes-match', 'not-current'],
    [evidence({ ...pass, outcome: 'fail' }, pins.fail), 'bytes-match', 'fail'],
  ]) {
    const report = replayHeldTask({ ...pending, ...overrides });
    assert.deepEqual([report.status, report.artifact, report.review], ['outstanding', expectedArtifact, expectedReview]);
  }
  const retried = replayHeldTask({ ...input(retry, pins.retry), ...evidence() });
  assert.deepEqual([retried.activeAttempt, retried.review, retried.status], [2, 'not-current', 'outstanding']);
});

test('contract, log and review each fail closed when their exact bytes change', () => {
  const pending = { ...input(held, pins.held), ...evidence() };
  for (const field of ['contractBytes', 'logBytes', 'reviewBytes']) {
    assert.throws(() => replayHeldTask({ ...pending, [field]: Buffer.concat([pending[field], Buffer.from('\n')]) }),
      /Record pin mismatch/);
  }
});
