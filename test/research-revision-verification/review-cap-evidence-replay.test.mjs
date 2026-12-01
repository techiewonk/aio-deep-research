import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-revision-verification/scripts/check-bounded-review-rounds.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const candidate = 'Synthetic table with one row.\n';
const candidateSha256 = sha(candidate);
const finding = id => ({ id, level: 'required', findingSha256: sha(`issue:${id}`), closureCriterionSha256: sha(`check:${id}`) });
const emptyRound = number => ({ number, candidateSha256, authorIds: ['fixture-author'], receipts: [], evidence: [] });
const ledger = (runId, ids, roundCount = 2) => ({
  kind: 'bounded-review-round-ledger', schemaVersion: 1, runId, roundCap: 2, findings: ids.map(finding),
  rounds: Array.from({ length: roundCount }, (_, index) => emptyRound(index + 1)),
});

function declare(record, round, id, verdict, attemptStatus) {
  const { findingSha256, closureCriterionSha256 } = record.findings.find(row => row.id === id);
  const pins = { id, runId: record.runId, round, candidateSha256, findingSha256, closureCriterionSha256 };
  const evidence = verdict === 'closed' ? { ...pins, evidenceSha256: sha(`observed:${id}`) } : null;
  const receipt = { ...pins, reviewerId: 'fixture-reviewer', verdict, evidenceSha256: evidence?.evidenceSha256 ?? null,
    ...(attemptStatus ? { attemptStatus } : {}) };
  if (evidence) record.rounds[round - 1].evidence.push(evidence);
  record.rounds[round - 1].receipts.push(receipt);
  return receipt;
}

function archive(record) {
  const bytes = { candidate, ledger: `${JSON.stringify(record, null, 2)}\n` };
  const pins = Object.freeze({ candidate: sha(bytes.candidate), ledger: sha(bytes.ledger) });
  return { bytes, pins };
}

function replay(t, { bytes, pins }) {
  const dir = mkdtempSync(join(tmpdir(), 'review-cap-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = { candidate: join(dir, 'candidate.txt'), ledger: join(dir, 'ledger.json') };
  for (const key of Object.keys(paths)) {
    writeFileSync(paths[key], bytes[key]);
    assert.equal(sha(readFileSync(paths[key])), pins[key], `Restart ${key} bytes do not match the frozen pin`);
  }
  const result = spawnSync(process.execPath, [checker, paths.candidate, paths.ledger], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 128 * 1024,
  });
  assert.ifError(result.error);
  for (const key of Object.keys(paths)) assert.equal(readFileSync(paths[key], 'utf8'), bytes[key]);
  const output = result.stdout ? JSON.parse(result.stdout) : null;
  if (output) {
    assert.equal(output.candidateSha256, pins.candidate);
    assert.equal(output.ledgerSha256, pins.ledger);
  }
  return { code: result.status, output, stderr: result.stderr, restoredLedger: JSON.parse(readFileSync(paths.ledger, 'utf8')) };
}

function atCap(result, remaining, dispositions) {
  assert.equal(result.code, 1);
  const { output, restoredLedger } = result;
  assert.equal(output.status, 'budget-exhausted');
  assert.equal(output.runId, restoredLedger.runId);
  assert.equal(output.roundCap, 2);
  assert.deepEqual(output.rounds.map(round => [round.number, round.candidateSha256]), [[1, candidateSha256], [2, candidateSha256]]);
  assert.deepEqual(output.remainingRequiredIds, remaining);
  assert.deepEqual(output.rounds[1].results.map(row => [row.id, row.status, row.receipt?.attemptStatus ?? null]), dispositions);
  // Retain declarations (not just derived statuses), even for stale or non-closing receipts.
  for (const round of output.rounds) {
    const original = restoredLedger.rounds[round.number - 1];
    assert.deepEqual(round.results.flatMap(row => row.receipt ?? []), original.receipts);
    assert.deepEqual(round.results.flatMap(row => row.evidence ?? []), original.evidence);
  }
  assert.equal(Object.hasOwn(output, 'nextRound'), false);
}

function previousPass(t, ids) {
  const prior = ledger('run-a', ids);
  for (const id of ids) declare(prior, 2, id, 'closed');
  const frozen = archive(prior);
  const result = replay(t, frozen);
  assert.equal(result.code, 0);
  assert.equal(result.output.status, 'required-closures-recorded');
  return frozen;
}

test('current closure alongside an unavailable required review stops at two rounds', t => {
  const current = ledger('run-b', ['row-count', 'units']);
  declare(current, 1, 'units', 'open');
  declare(current, 2, 'row-count', 'closed');
  declare(current, 2, 'units', 'unavailable');
  atCap(replay(t, archive(current)), ['units'], [['row-count', 'declared-closed', null], ['units', 'unavailable', null]]);
});

test('same-digest prior pass and separate declared authorization do not close a pending current check', t => {
  const prior = previousPass(t, ['units']);
  const current = ledger('run-b', ['units'], 1);
  declare(current, 1, 'units', 'partial');
  const pending = replay(t, archive(current));
  assert.equal(pending.code, 1);
  assert.equal(pending.output.status, 'pending');
  assert.deepEqual(pending.output.remainingRequiredIds, ['units']);
  current.rounds.push(emptyRound(2));
  declare(current, 2, 'units', 'open');
  const humanDecision = { decisionId: 'decision-1', authorityId: 'fixture-supervisor', action: 'continue-drafting',
    runId: current.runId, candidateSha256, disposition: 'declared-authorized' };
  const withoutDecision = replay(t, archive(current));
  current.humanDecision = humanDecision;
  const result = replay(t, archive(current));
  atCap(result, ['units'], [['units', 'open', null]]);
  assert.deepEqual(result.restoredLedger.humanDecision, humanDecision);
  assert.deepEqual(result.output.rounds, withoutDecision.output.rounds);
  assert.deepEqual(result.output.remainingRequiredIds, withoutDecision.output.remainingRequiredIds);
  assert.equal(Object.hasOwn(result.output, 'humanDecision'), false);
  assert.equal(prior.pins.candidate, result.output.candidateSha256);
  assert.equal(replay(t, prior).output.rounds[1].results[0].receipt.runId, 'run-a');
});

test('foreign completed receipt and a current partial review cannot clear a missing check at cap', t => {
  const prior = previousPass(t, ['units']);
  const current = ledger('run-b', ['units', 'labels', 'denominator']);
  declare(current, 1, 'units', 'closed');
  declare(current, 2, 'units', 'closed');
  current.rounds[1].receipts[0] = JSON.parse(prior.bytes.ledger).rounds[1].receipts[0];
  declare(current, 2, 'labels', 'partial');
  const result = replay(t, archive(current));
  atCap(result, ['units', 'labels', 'denominator'], [
    ['units', 'stale-receipt', null], ['labels', 'partial', null], ['denominator', 'missing', null],
  ]);
  assert.equal(result.output.rounds[0].results[0].status, 'declared-closed');
  assert.equal(result.output.rounds[1].results[0].receipt.verdict, 'closed');
});

test('partial and timed-out attempts retain their exact restart state and remaining finding IDs', t => {
  const current = ledger('run-b', ['labels', 'units'], 1);
  declare(current, 1, 'units', 'closed');
  const checkpoint = replay(t, archive(current));
  assert.equal(checkpoint.code, 1);
  assert.equal(checkpoint.output.status, 'pending');
  assert.deepEqual(checkpoint.output.remainingRequiredIds, ['labels']);

  current.rounds.push(emptyRound(2));
  declare(current, 2, 'labels', 'partial');
  declare(current, 2, 'units', 'blocked', 'timed-out');
  const frozen = archive(current);
  const first = replay(t, frozen);
  const restarted = replay(t, JSON.parse(JSON.stringify(frozen)));
  assert.deepEqual(restarted, first);
  assert.deepEqual(restarted.restoredLedger.rounds[0], checkpoint.restoredLedger.rounds[0]);
  atCap(restarted, ['labels', 'units'], [['labels', 'partial', null], ['units', 'blocked', 'timed-out']]);

  const altered = { ...frozen, bytes: { ...frozen.bytes, ledger: frozen.bytes.ledger.replace('timed-out', 'unavailable') } };
  assert.throws(() => replay(t, altered), /Restart ledger bytes do not match the frozen pin/);
  current.rounds.push({ ...current.rounds[1], number: 3 });
  const overCap = replay(t, archive(current));
  assert.equal(overCap.code, 2);
  assert.equal(overCap.output, null);
  assert.match(overCap.stderr, /round cap/i);
});

test('current provisional approval is not the required independent disposition', t => {
  const prior = previousPass(t, ['units']);
  const current = ledger('run-b', ['units']);
  declare(current, 1, 'units', 'unavailable');
  declare(current, 2, 'units', 'open', 'provisional');
  const result = replay(t, archive(current));
  atCap(result, ['units'], [['units', 'open', 'provisional']]);
  assert.equal(prior.pins.candidate, result.output.candidateSha256);
  assert.equal(result.output.rounds[0].results[0].status, 'unavailable');
});

test('same-digest evidence from run A cannot back a closing run B receipt', t => {
  const prior = previousPass(t, ['units']);
  const current = ledger('run-b', ['units']);
  declare(current, 2, 'units', 'closed');
  const fresh = archive(current);
  current.rounds[1].evidence = JSON.parse(prior.bytes.ledger).rounds[1].evidence;
  const result = replay(t, archive(current));
  atCap(result, ['units'], [['units', 'stale-evidence', null]]);
  const [{ evidence, receipt }] = result.output.rounds[1].results;
  assert.equal(evidence.runId, 'run-a');
  assert.equal(receipt.runId, 'run-b');
  const { reviewerId, verdict, ...receiptPins } = receipt;
  assert.deepEqual({ ...evidence, runId: receipt.runId }, receiptPins);
  const control = replay(t, fresh);
  assert.equal(control.code, 0);
  assert.equal(control.output.status, 'required-closures-recorded');
  assert.deepEqual(control.output.remainingRequiredIds, []);
});
