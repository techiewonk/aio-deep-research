import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-claim-audit/scripts/check-reported-values.mjs', import.meta.url));
const fixture = name => readFileSync(new URL(`../../skills/research-proof-review/assets/${name}.tsv`, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Fixture grammar only; real proof observations must be transcribed and verified separately.
function rows(bytes) {
  const [header, ...lines] = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trimEnd().split(/\r?\n/u);
  assert.equal(header, 'metric\tvalue\tunit\tn');
  const seen = new Set();
  return lines.map((line, index) => {
    const match = /^([a-z-]+)\t(\d+\.\d+)\t([a-z]+)\t([1-9]\d*)$/u.exec(line);
    assert.ok(match, `Invalid fixture row at line ${index + 2}`);
    const [, metricId, displayValue, unit, n] = match;
    assert.ok(!seen.has(metricId), `Repeated fixture metric: ${metricId}`);
    seen.add(metricId);
    return { locator: `line ${index + 2}`, metricId, displayValue, unit, denominator: Number(n) };
  });
}

function compare(accepted, proof) {
  const expected = rows(accepted).map(({ locator, ...value }) => ({ ...value, requiredIn: ['table'] }));
  const observed = rows(proof).map(value => ({ ...value, id: `proof-${value.metricId}`, location: 'table' }));
  // Checker terminology: the proof is the manuscript; the accepted table is the results baseline.
  const input = JSON.stringify({ kind: 'reported-values-worklist', schemaVersion: 1,
    manuscriptSha256: sha(proof), resultsSha256: sha(accepted), expected, observed });
  const run = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
  assert.ifError(run.error);
  assert.ok(run.stdout, run.stderr);
  const receipt = JSON.parse(run.stdout);
  assert.equal(receipt.inputSha256, sha(input));
  assert.equal(receipt.manuscriptSha256, sha(proof));
  assert.equal(receipt.resultsSha256, sha(accepted));
  return { receipt, status: run.status, receiptSha256: sha(run.stdout), expected, observed };
}

test('a proof unit change is blocking; only a fresh recheck closes it for the corrected proof bytes', () => {
  const accepted = fixture('accepted-table');
  const original = fixture('proof-table-v1');
  const corrected = fixture('proof-table-v2');
  const blocked = compare(accepted, original);
  assert.equal(blocked.status, 1);
  assert.equal(blocked.receipt.status, 'discrepancies-recorded');
  const [finding] = blocked.receipt.findings;
  assert.deepEqual(blocked.receipt.findings, [
    { occurrenceId: 'proof-typical-elapsed', metricId: 'typical-elapsed', location: 'table', issues: ['unit'] },
  ]);
  const before = blocked.observed.find(row => row.id === finding.occurrenceId);
  const baseline = rows(accepted).find(row => row.metricId === finding.metricId);
  const correction = { id: `${finding.occurrenceId}.unit`, severity: 'blocking', status: 'open',
    accepted: { sha256: blocked.receipt.resultsSha256, locator: baseline.locator, unit: baseline.unit },
    originalProof: { sha256: blocked.receipt.manuscriptSha256, locator: before.locator, unit: before.unit },
    findingReceiptSha256: blocked.receiptSha256 };
  assert.deepEqual(correction.accepted, { sha256: sha(accepted), locator: 'line 2', unit: 'ms' });
  assert.deepEqual(correction.originalProof, { sha256: sha(original), locator: 'line 3', unit: 's' });
  assert.equal(correction.severity, 'blocking');
  assert.equal(correction.status, 'open');

  const rechecked = compare(accepted, corrected);
  assert.equal(rechecked.status, 0);
  assert.equal(rechecked.receipt.status, 'declared-values-match');
  assert.deepEqual(rechecked.receipt.findings, []);
  assert.deepEqual(rechecked.expected, blocked.expected);
  assert.deepEqual(rechecked.expected.map(({ displayValue, unit, denominator }) => [displayValue, unit, denominator]),
    [['12.50', 'ms', 24], ['19.00', 'ms', 24]]);
  assert.equal(rechecked.receipt.resultsSha256, correction.accepted.sha256);
  assert.notEqual(rechecked.receipt.inputSha256, blocked.receipt.inputSha256);
  assert.notEqual(rechecked.receiptSha256, correction.findingReceiptSha256);
  assert.notEqual(rechecked.receipt.manuscriptSha256, correction.originalProof.sha256);
  const recheckRecord = { findingId: correction.id, status: 'verified-for-table',
    proofSha256: rechecked.receipt.manuscriptSha256, acceptedSha256: rechecked.receipt.resultsSha256,
    receiptSha256: rechecked.receiptSha256 };
  assert.equal(recheckRecord.proofSha256, sha(corrected));
  assert.equal(correction.status, 'open', 'preserve the v1 finding as recorded');

  const newBytes = Buffer.concat([corrected, Buffer.from('\n')]);
  const refreshed = compare(accepted, newBytes);
  assert.equal(refreshed.status, 0, 'the recorded values are unchanged');
  assert.notEqual(recheckRecord.proofSha256, sha(newBytes), 'the previous verification does not cover these bytes');
  assert.notEqual(recheckRecord.receiptSha256, refreshed.receiptSha256);
});

test('fixing the unit does not excuse a changed accepted value, denominator, or missing row', () => {
  const accepted = fixture('accepted-table');
  const corrected = fixture('proof-table-v2').toString('utf8');
  for (const [proof, metricId, issue] of [
    [corrected.replace('12.50', '12.5'), 'typical-elapsed', 'displayValue'],
    [corrected.replace('12.50\tms\t24', '12.50\tms\t23'), 'typical-elapsed', 'denominator'],
    [corrected.replace(/^upper-elapsed.*\r?\n/mu, ''), 'upper-elapsed', 'required-occurrence-not-recorded'],
  ]) {
    const attempt = compare(accepted, Buffer.from(proof));
    assert.equal(attempt.status, 1);
    assert.equal(attempt.receipt.status, 'discrepancies-recorded');
    assert.deepEqual(attempt.receipt.findings.map(row => [row.metricId, row.issues]), [[metricId, [issue]]]);
  }
});
