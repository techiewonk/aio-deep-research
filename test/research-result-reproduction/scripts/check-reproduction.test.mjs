import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../../../skills/research-result-reproduction/scripts/check-reproduction.mjs', import.meta.url));
const original = 'a'.repeat(64);
const replacement = 'b'.repeat(64);
const dimensions = ['code', 'inputs', 'procedure', 'environment', 'evaluation'];
const metric = { id: 'error', definitionRevision: '1', unit: 'points', role: 'downstream' };
function fixture() {
  const run = id => ({ id, identities: Object.fromEntries(dimensions.map(key => [key, original])), metrics: [{ ...metric, value: 4 }] });
  return { schemaVersion: 1, kind: 'reproduction-worklist', reference: run('ref'), rerun: run('run'),
    criteria: [{ ...metric, absoluteTolerance: 0.25 }], substitutions: [] };
}
function compare(worklist) {
  const dir = mkdtempSync(join(tmpdir(), 'research-reproduction-'));
  try {
    const path = join(dir, 'inputs.json');
    writeFileSync(path, JSON.stringify(worklist));
    const { status, stdout, stderr, error } = spawnSync(process.execPath, [script, path], { encoding: 'utf8' });
    if (error) throw error;
    return { status, report: stdout ? JSON.parse(stdout) : null, stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('reproduction comparison requires matching identities and checks numeric tolerance', () => {
  const input = fixture();
  input.rerun.metrics[0].value = 4.25;
  const first = compare(input);
  assert.equal(first.status, 0);
  assert.equal(first.report.status, 'recorded-exact-match');
  assert.match(first.report.inputSha256, /^[a-f0-9]{64}$/);
  input.rerun.metrics[0].value = 4.5;
  const second = compare(input);
  assert.equal(second.status, 1);
  assert.equal(second.report.metrics[0].status, 'outside-tolerance');
  assert.notEqual(first.report.inputSha256, second.report.inputSha256);
});

test('matching metrics cannot hide unknown, undeclared, or declared changes in any identity', () => {
  for (const dimension of dimensions) {
    const input = fixture();
    input.rerun.identities[dimension] = null;
    assert.equal(compare(input).report.status, 'not-verified');
    input.rerun.identities[dimension] = replacement;
    assert.equal(compare(input).report.status, 'not-verified');
    input.substitutions.push({ dimension, referenceSha256: original, rerunSha256: replacement, reason: 'Approved replacement' });
    const substituted = compare(input);
    assert.equal(substituted.status, 0);
    assert.equal(substituted.report.status, 'recorded-substituted-match');
    input.rerun.identities[dimension] = 'c'.repeat(64);
    const stale = compare(input);
    assert.equal(stale.status, 1);
    assert.equal(stale.report, null);
    assert.match(stale.stderr, /current digest pair/);
  }
});

test('missing or incompatible measurements cannot verify a result', () => {
  for (const [metrics, status] of [[[], 'missing-measurement'], [[{ ...metric, value: 4, role: 'proxy' }], 'metric-context-mismatch']]) {
    const input = fixture();
    input.rerun.metrics = metrics;
    const output = compare(input);
    assert.equal(output.status, 1);
    assert.equal(output.report.metrics[0].status, status);
  }
});
