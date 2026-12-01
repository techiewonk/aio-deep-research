import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { observeSyntheticRestores } from '../../../skills/research-checkpoint-resume/scripts/check-native-observed-restore-observation.mjs';

const enabled = process.env.AIO_NATIVE_RESTORE_OBSERVATION === '1';
const sha = text => createHash('sha256').update(text).digest('hex');
const expectedDigests = {
  'notes.txt': sha('Synthetic checkpoint notes.\n'),
  'results.json': sha('{"syntheticCount":2}\n'),
};

test('observed synthetic workspace restores enforce membership, integrity, freshness and recovery time (800278fd1750, 80be44e0e996)', {
  skip: !enabled && 'set AIO_NATIVE_RESTORE_OBSERVATION=1 and AIO_NATIVE_RESTORE_SCRATCH to run the local drill',
  timeout: 90_000,
}, t => {
  const rows = observeSyntheticRestores();
  t.diagnostic(JSON.stringify(rows));
  assert.deepEqual(rows.map(row => row.name), ['complete', 'missing-and-extra', 'extra-only', 'older', 'recovery-limit']);
  const [complete, missing, extra, older, late] = rows;

  for (const row of rows) {
    assert.deepEqual(row.initialMembers, []);
    assert.match(row.archiveSha256, /^[0-9a-f]{64}$/);
    assert.equal(row.checkpointSha256, complete.checkpointSha256);
    assert.equal(Object.hasOwn(row.restoredDigests, 'unlisted.txt'), false);
    assert.ok(Number.isSafeInteger(row.recoveryMs) && row.recoveryMs > 0);
    assert.equal(row.dataAgeMs, row.observedAtMs - row.capturedAtMs);
    assert.equal(row.maxDataAgeMs, 300_000);
    if (row !== older) assert.ok(row.dataAgeMs >= 0 && row.dataAgeMs <= row.maxDataAgeMs);
    if (row !== late) {
      assert.equal(row.maxRecoveryMs, 15_000);
      assert.ok(row.recoveryMs <= row.maxRecoveryMs);
    }
    if (row !== missing) {
      assert.deepEqual(row.restoredDigests, expectedDigests);
      assert.equal(row.checkpointExitCode, 0);
      assert.deepEqual(row.checkpoint, { status: 'unchanged', issues: [] });
      assert.equal(row.digestsPassed, true);
      assert.deepEqual(row.missing, []);
    }
    if (row !== complete) {
      assert.equal(row.handoffChecked, false);
      assert.equal(row.status, 'blocked');
      assert.equal(row.next, null);
    }
  }

  assert.deepEqual(complete.archiveMembers, ['notes.txt', 'results.json']);
  assert.deepEqual(complete.unauthorizedExtra, []);
  assert.deepEqual(complete.failed, []);
  assert.equal(complete.status, 'eligible-for-review');
  assert.equal(complete.handoffChecked, true);
  assert.equal(complete.next.id, 'synthetic-resume');
  assert.equal(complete.next.status, 'eligible-for-review');

  assert.deepEqual(missing.archiveMembers, ['notes.txt', 'unlisted.txt']);
  assert.deepEqual(missing.missing, ['results.json']);
  assert.deepEqual(missing.unauthorizedExtra, ['unlisted.txt']);
  assert.deepEqual(missing.restoredDigests, { 'notes.txt': expectedDigests['notes.txt'] });
  assert.equal(missing.checkpointExitCode, 1);
  assert.deepEqual(missing.checkpoint, { status: 'stale', issues: [{ name: 'results.json', reason: 'missing' }] });
  assert.equal(missing.digestsPassed, false);
  assert.deepEqual(missing.failed, ['missing-required', 'unauthorized-extra', 'checkpoint-integrity']);

  assert.deepEqual(extra.archiveMembers, ['notes.txt', 'results.json', 'unlisted.txt']);
  assert.deepEqual(extra.unauthorizedExtra, ['unlisted.txt']);
  assert.deepEqual(extra.failed, ['unauthorized-extra']);

  assert.deepEqual(older.archiveMembers, complete.archiveMembers);
  assert.deepEqual(older.unauthorizedExtra, []);
  assert.notEqual(older.archiveSha256, complete.archiveSha256);
  assert.ok(older.dataAgeMs > older.maxDataAgeMs);
  assert.deepEqual(older.failed, ['data-age']);

  assert.deepEqual(late.unauthorizedExtra, []);
  assert.equal(late.maxRecoveryMs, 0);
  assert.ok(late.recoveryMs > late.maxRecoveryMs);
  assert.deepEqual(late.failed, ['recovery-time']);
});
