import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-ethics-and-data-governance/', import.meta.url);
const cli = fileURLToPath(new URL('scripts/check-data-scope.mjs', skill));
const fixture = readFileSync(new URL('assets/data-scope-handoff.json', skill), 'utf8');

function run(input, expected) {
  const bytes = typeof input === 'string' || Buffer.isBuffer(input) ? input : JSON.stringify(input);
  const result = spawnSync(process.execPath, [cli], { input: bytes, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr || result.stdout);
  if (expected === 2) {
    assert.equal(result.stdout, '');
    return result.stderr;
  }
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.inputSha256, createHash('sha256').update(bytes).digest('hex'));
  return receipt;
}

function change(edit) {
  const input = JSON.parse(fixture);
  edit(input);
  return input;
}

function block(edit, ...blockers) {
  const receipt = run(change(edit), 1);
  assert.equal(receipt.status, 'blocked');
  assert.deepEqual(receipt.blockers, blockers);
  return receipt;
}

const decisionTrace = {
  decisionId: 'decision-1', ownerId: 'steward-role-1', evidenceId: 'review-record-1', reasonCode: 'bounded-quality-review',
};

test('report a declared scope match for an authorized subset, not a transfer authorization', () => {
  const receipt = run(fixture, 0);
  assert.equal(receipt.status, 'declared-scope-match');
  assert.deepEqual(receipt.blockers, []);
  assert.deepEqual(receipt.decision, decisionTrace);
  assert.match(receipt.limits, /Never authorizes or transfers data/);
  assert.match(receipt.limits, /Does not verify artifact bytes/);
});

test('one out-of-scope recipient blocks the whole proposal and retains the decision trace', () => {
  const receipt = block(input => input.proposal.recipientIds.push('Team-b'),
    { reason: 'recipient-out-of-scope', recipientIds: ['Team-b'] });
  assert.deepEqual(receipt.decision, decisionTrace);
});

test('block each artifact or transformation mismatch and a new intended use', () => {
  for (const field of ['artifactId', 'artifactRevision', 'transformationId', 'transformationRevision']) {
    block(input => input.proposal[field] = 'different', { reason: 'decision-stale', mismatchedFields: [field] });
  }
  block(input => input.proposal.intendedUseId = 'different', { reason: 'use-out-of-scope' });
});

test('block missing, denied, expired, and not-yet-effective decisions', () => {
  const missing = block(input => input.decision = null, { reason: 'decision-missing' });
  assert.equal(missing.decision, null);
  block(input => input.decision.status = 'deny', { reason: 'steward-denied' });
  block(input => input.checkedAt = input.decision.expiresAt, { reason: 'decision-expired' });
  block(input => input.checkedAt = '2026-02-28T23:59:59Z', { reason: 'decision-not-yet-effective' });
  run(change(input => input.checkedAt = input.decision.validFrom), 0);
});

test('reject literal and escaped duplicate decision keys and nested duplicates', () => {
  for (const text of [
    fixture.replace('"status": "allow"', '"status": "deny", "status": "allow"'),
    fixture.replace('"status": "allow"', '"st\\u0061tus": "deny", "status": "allow"'),
    fixture.replace('"status": "allow"', '"status": [{"a": 1, "a": 2}]'),
    fixture.replace('"decision": {', '"decision": null, "decision": {'),
  ]) {
    assert.match(run(text, 2), /Duplicate JSON key/);
  }
});

test('reject invalid records without emitting or echoing input data', () => {
  for (const edit of [
    input => input.proposal.extraField = 'do-not-echo',
    input => input.decision.evidenceId = 'do-not-echo\n',
    input => input.decision.ownerId = '',
    input => input.proposal.recipientIds = [],
    input => input.proposal.recipientIds = ['team-a', 'team-a'],
    input => input.decision.authorizedRecipientIds = ['team-a', 'team-a'],
    input => input.decision.authorizedRecipientIds = Array.from({ length: 33 }, (_, i) => `team-${i}`),
    input => input.checkedAt = '2026-02-30T00:00:00Z',
    input => input.decision.expiresAt = input.decision.validFrom,
    input => delete input.decision,
  ]) {
    const stderr = run(change(edit), 2);
    assert.doesNotMatch(stderr, /do-not-echo/);
  }
  assert.match(run('{', 2), /valid UTF-8 JSON/);
  assert.match(run(Buffer.from([0xff]), 2), /valid UTF-8 JSON/);
  assert.match(run(' '.repeat(16 * 1024 + 1), 2), /exceeds 16 KiB/);
});
