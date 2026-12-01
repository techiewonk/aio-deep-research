import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { snapshotExperimentStatus } from '../../../skills/research-experiment-execution/scripts/check-experiment-status-snapshot.mjs';
import * as legacy from '../../../skills/research-experiment-execution/scripts/check-experiment-status-snapshot.mjs';

const capture = (at, status, fields = {}, revision = 'rev-2') => ({
  at, revision, payload: JSON.stringify({ status, ...fields }),
});
const output = (value, evaluationRevision = 'eval-1') => ({ evaluationRevision, metric: 'tiles', unit: 'count', value });
const run = (id, ...observations) => ({ id, observations });
const request = (...runs) => ({ schemaVersion: 1, currentRevision: 'rev-2', asOf: 1000, staleAfterMs: 200, runs });
const read = (...runs) => snapshotExperimentStatus(request(...runs));

test('both CLI paths preserve snapshot output, usage and the input size limit', t => {
  assert.deepEqual({ ...legacy }, { snapshotExperimentStatus });
  const scratch = mkdtempSync(join(tmpdir(), 'aio-status-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const path = join(scratch, 'snapshot.json');
  const oversized = join(scratch, 'oversized.json');
  const input = request(run('current', capture(950, 'completed', { output: output(4) })));
  writeFileSync(path, JSON.stringify(input));
  writeFileSync(oversized, ' '.repeat(1024 * 1024 + 1));

  const scripts = new URL('../../../skills/research-experiment-execution/scripts/', import.meta.url);
  for (const name of ['check-experiment-status-snapshot.mjs', 'check-experiment-status-snapshot.mjs']) {
    const invoke = (args, status, stdout, stderr) => {
      const result = spawnSync(process.execPath, [fileURLToPath(new URL(name, scripts)), ...args], {
        encoding: 'utf8', timeout: 5000,
      });
      assert.ifError(result.error);
      assert.deepEqual([result.status, result.stdout, result.stderr], [status, stdout, stderr]);
    };
    invoke([path], 0, `${JSON.stringify(snapshotExperimentStatus(input), null, 2)}\n`, '');
    invoke([], 1, '', `Usage: node ${name} SNAPSHOT.json\n`);
    invoke([oversized], 1, '', 'Expected a snapshot file up to 1 MiB.\n');
  }
});

test('original 8ecdc342: current result, stale checkpoint and blocked run remain distinct', () => {
  const current = run('current', capture(800, 'completed', { output: output(0) }));
  const checkpoint = run('checkpoint', capture(970, 'active', { output: output(8) }, 'rev-1'));
  const older = run('old-result', capture(980, 'completed', { output: output(10) }, 'rev-1'));
  const blocked = run('blocked', capture(990, 'blocked'));
  const result = read(current, checkpoint, older, blocked);
  assert.deepEqual(result.runs.map(({ status }) => status), ['completed', 'stale', 'stale', 'blocked']);
  assert.equal(result.runs[1].reason, 'revision-mismatch');
  assert.equal(result.runs[1].lastObserved.metric.value.value, 8);
  assert.deepEqual(result.lastVerifiedResult, { runId: 'current', at: 800, revision: 'rev-2', output: output(0) });
  assert.equal(read(checkpoint, older, blocked).lastVerifiedResult, null);
});

test('original a3f777de: old active observations are stale; only like-for-like metrics yield a delta', () => {
  const result = read(
    run('changed-eval', capture(640, 'completed', { output: output(2) }),
      capture(810, 'completed', { output: output(4, 'eval-2') })),
    run('same-eval', capture(640, 'completed', { output: output(8) }),
      capture(820, 'completed', { output: output(5) })),
    run('old-active', capture(800, 'active', { progress: 0.5 })),
    run('fresh-active', capture(801, 'active', { progress: 0 })),
    run('failed', capture(980, 'failed')),
  );
  assert.deepEqual(result.runs.map(({ status }) => status), ['completed', 'completed', 'stale', 'active', 'failed']);
  assert.equal(result.runs[0].metricDelta, null);
  assert.deepEqual(result.runs[1].metricDelta, { metric: 'tiles', unit: 'count', evaluationRevision: 'eval-1', value: -3 });
  assert.equal(result.runs[2].reason, 'old-active');
  assert.equal(result.runs[2].current.progress, null);
  assert.equal(result.runs[3].current.progress, 0);
  assert.equal(result.runs[4].verifiedCompletion, null);
});

test('original d68a3d32: an unreachable capture preserves old observations but no current estimates', () => {
  const budget = { unit: 'credits', value: 0 };
  const result = read(run('offline', capture(100, 'active', { output: output(3) }),
    capture(200, 'active', { budget, progress: 0.4 }), capture(990, 'unreachable')));
  const [offline] = result.runs;
  assert.equal(offline.status, 'unknown');
  assert.equal(offline.reason, 'unreachable');
  assert.equal(offline.latestAt, 990);
  assert.deepEqual(offline.lastObserved, {
    metric: { at: 100, revision: 'rev-2', value: output(3) },
    budget: { at: 200, revision: 'rev-2', value: budget },
  });
  assert.deepEqual(offline.current, { metric: null, budget: null, progress: null });
  assert.equal(offline.metricDelta, null);
  assert.equal(result.lastVerifiedResult, null);
});

test('shared consolidated criterion: scheduler-only completion and unreadable latest capture never verify', () => {
  const prior = capture(750, 'completed', { output: output(9) });
  const unreadable = { at: 980, revision: 'rev-2', payload: '{"status":"completed","output":' };
  const result = read(run('scheduler', prior, capture(970, 'completed')), run('unreadable', prior, unreadable));
  assert.deepEqual(result.runs.map(({ status, reason }) => [status, reason]),
    [['unverified', 'missing-output'], ['unknown', 'unreadable']]);
  for (const row of result.runs) {
    assert.equal(row.verifiedCompletion, null);
    assert.equal(row.metricDelta, null);
    assert.equal(row.current.metric, null);
    assert.deepEqual(row.lastObserved.metric, { at: 750, revision: 'rev-2', value: output(9) });
  }
  assert.equal(result.lastVerifiedResult, null);
});

test('reject ambiguous capture ordering and do not mutate input', () => {
  const first = capture(800, 'active');
  assert.throws(() => read(run('ambiguous', first, first)), /strictly increasing/);
  const input = request(run('first', first));
  const initial = structuredClone(input);
  assert.deepEqual(snapshotExperimentStatus(input), snapshotExperimentStatus(input));
  assert.deepEqual(input, initial);
});
