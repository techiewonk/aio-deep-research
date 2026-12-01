import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-preregistration/scripts/check-chronology.mjs', import.meta.url));
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const originalSha = sha('synthetic protocol v1');
const amendedSha = sha('synthetic protocol v2');
const accessAt = '2024-02-29T00:00:00Z';
const record = (amendedAt, outcomeAccessAt = accessAt) => ({
  kind: 'preregistration-chronology', schemaVersion: 1, frozenOriginalSha256: originalSha,
  original: { protocolSha256: originalSha, recordedAt: '2024-02-28T00:00:00Z', outcomes: [
    { id: 'count', measure: 'Count all rows (including strings like "note": {x}).' },
    { id: 'length', measure: 'Measure the mean width.' },
    { id: 'sum', measure: 'Sum the synthetic values.' },
  ] },
  amendment: { protocolSha256: amendedSha, recordedAt: amendedAt, reason: 'Revise the synthetic plan.', outcomes: [
    { id: 'count', measure: 'Count all rows (including strings like "note": {x}).' },
    { id: 'length', measure: 'Measure the median width.' },
    { id: 'spread', measure: 'Measure the range.' },
  ] },
  outcomeAccessAt,
});

function receipt(input) {
  const bytes = `${JSON.stringify(input, null, 2)}\n`;
  const result = run(bytes);
  assert.equal(result.status, 0, result.stderr || String(result.error));
  assert.equal(result.stderr, '');
  const output = JSON.parse(result.stdout);
  assert.equal(output.kind, 'preregistration-chronology-receipt');
  assert.equal(output.frozenOriginalSha256, originalSha);
  assert.equal(output.amendmentSha256, amendedSha);
  assert.equal(output.outcomeAccessAt, input.outcomeAccessAt);
  assert.equal(output.inputSha256, sha(bytes));
  assert.match(output.limits, /does not authenticate protocol bytes, timestamp provenance, or first access/i);
  assert.match(output.limits, /register anything/);
  return output;
}

function reject(input, diagnostic) {
  const result = run(typeof input === 'string' ? input : JSON.stringify(input));
  assert.equal(result.status, 1, result.stderr || String(result.error));
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

test('pre-access changes are candidates, preserving the frozen digest', () => {
  const output = receipt(record('2024-02-28T23:59:59.999Z'));
  assert.equal(output.amendmentTiming, 'pre-access');
  assert.deepEqual(output.confirmatoryCandidates, ['count', 'length', 'spread']);
  assert.deepEqual(output.decisions, [
    { id: 'count', change: 'unchanged', timing: 'pre-access', disposition: 'confirmatory-candidate' },
    { id: 'length', change: 'modified', timing: 'pre-access', disposition: 'confirmatory-candidate' },
    { id: 'spread', change: 'added', timing: 'pre-access', disposition: 'confirmatory-candidate' },
    { id: 'sum', change: 'removed', timing: 'pre-access', disposition: 'removed' },
  ]);
});

test('post-access and simultaneous changes are exploratory only', () => {
  for (const [amendedAt, timing] of [['2024-02-29T00:00:00.001Z', 'post-access'], ['2024-02-29T00:00:00.000Z', 'at-access']]) {
    const output = receipt(record(amendedAt));
    assert.equal(output.amendmentTiming, timing);
    assert.deepEqual(output.confirmatoryCandidates, ['count']);
    assert.deepEqual(output.decisions.slice(1, 3), [
      { id: 'length', change: 'modified', timing, disposition: 'exploratory-only' },
      { id: 'spread', change: 'added', timing, disposition: 'exploratory-only' },
    ]);
  }
  assert.deepEqual(receipt(record('2024-02-29T00:00:00Z', '2024-02-28T00:00:00Z')).confirmatoryCandidates, []);
});

test('explicit unknown chronology withholds candidates; omission is invalid', () => {
  const input = record('2024-02-29T00:00:00Z', 'unknown');
  const output = receipt(input);
  assert.equal(output.amendmentTiming, 'unknown');
  assert.deepEqual(output.confirmatoryCandidates, []);
  for (const decision of output.decisions) {
    assert.equal(decision.timing, 'unknown');
    assert.equal(decision.disposition, decision.change === 'removed' ? 'removed' : 'confirmatory-withheld');
  }
  delete input.outcomeAccessAt;
  reject(input, /explicit outcomeAccessAt/);
});

test('rejects invalid calendar, clock, precision, range, and revision ordering', () => {
  for (const invalid of [null, '2024-02-29', '2023-02-29T00:00:00Z', '2024-04-31T00:00:00Z',
    '2024-02-29T24:00:00Z', '2024-02-29T00:00:60Z', '2024-02-29T00:00:00+00:00', '2024-02-29T00:00:00.0001Z',
    '2024-02-29T00:00:00Z\n']) {
    reject(record('2024-02-29T00:00:00Z', invalid), /outcomeAccessAt must be an exact UTC timestamp/);
  }
  reject(record('2024-02-28T00:00:00.000Z'), /strictly after the original/);
  reject(record('2024-02-27T00:00:00Z'), /strictly after the original/);
});

test('rejects overwritten digest, duplicate keys, and duplicate outcome IDs', () => {
  const input = record('2024-02-29T00:00:00Z');
  const bytes = JSON.stringify(input);
  reject(bytes.replace('{', '{"outcomeAccessAt":"unknown",'), /duplicate JSON key/);
  reject(bytes.replace('"id":"count"', '"\\u0069d":"other","id":"count"'), /duplicate JSON key/);
  input.original.protocolSha256 = sha('not the pinned protocol');
  reject(input, /match the frozen digest/);
  input.original.protocolSha256 = originalSha;
  input.amendment.protocolSha256 = originalSha;
  reject(input, /distinct digest/);
  input.amendment.protocolSha256 = amendedSha;
  input.amendment.outcomes.push(input.amendment.outcomes[0]);
  reject(input, /duplicate amendment outcome/);
});
