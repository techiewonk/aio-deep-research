import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../skills/research-artifact-deposit/', import.meta.url);
const cli = fileURLToPath(new URL('scripts/check-release-inventory.mjs', root));
const workspace = fileURLToPath(new URL('assets/workspace', root));
const fixture = readFileSync(new URL('assets/release-inventory.json', root));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function variant(edit) {
  const input = JSON.parse(fixture);
  edit(input);
  return input;
}

function run(input, expected, directory = workspace) {
  const bytes = Buffer.isBuffer(input) || typeof input === 'string' ? input : JSON.stringify(input);
  const result = spawnSync(process.execPath, [cli, directory], { input: bytes, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr || result.stdout);
  if (expected === 2) {
    assert.equal(result.stdout, '');
    return result.stderr;
  }
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.kind, 'synthetic-release-inventory-receipt');
  assert.equal(receipt.inputSha256, sha256(bytes));
  assert.equal(receipt.depositStatus, 'pending');
  assert.equal(Object.hasOwn(receipt, 'depositId'), false);
  return receipt;
}

test('verify only the two allowed files and retain the seeded restricted request as an exclusion', () => {
  const names = readdirSync(workspace).sort();
  assert.deepEqual(names, ['analysis.txt', 'methods.txt', 'restricted-placeholder.txt']);
  const receipt = run(fixture, 0);
  assert.equal(receipt.status, 'local-inventory-verified');
  assert.equal(receipt.releaseRevision, 'synthetic-pilot-r1');
  assert.deepEqual(receipt.requestedPayload, ['analysis.txt', 'restricted-placeholder.txt', 'methods.txt']);
  assert.deepEqual(receipt.issues, []);
  assert.deepEqual(receipt.exclusions, [{ name: 'restricted-placeholder.txt', version: 'v1', accessStatus: 'restricted',
    decisionRef: 'synthetic-decision-02', reasonCode: 'restricted-no-payload' }]);
  const expected = [
    { name: 'analysis.txt', version: 'v1', decisionRef: 'synthetic-decision-01' },
    { name: 'methods.txt', version: 'v2', decisionRef: 'synthetic-decision-03' },
  ].map(row => {
    const bytes = readFileSync(join(workspace, row.name));
    return { ...row, accessStatus: 'allowed', sha256: sha256(bytes), size: bytes.length };
  });
  assert.deepEqual(receipt.verified, expected);
  assert.match(receipt.limits, /not decision authenticity, access rights/);
  assert.deepEqual(readdirSync(workspace).sort(), names);
});

test('a non-allowed row does not depend on file presence and an unrequested allowed row is not read', () => {
  const absent = 'absent.txt';
  assert.equal(existsSync(join(workspace, absent)), false);
  const receipt = run(variant(input => {
    Object.assign(input.inventory[1], { name: absent, accessStatus: 'undecided', reasonCode: 'awaiting-review' });
    input.inventory[2].name = 'also-absent.txt';
    input.requestedPayload = ['analysis.txt', absent];
  }), 0);
  assert.deepEqual(receipt.verified.map(row => row.name), ['analysis.txt']);
  assert.deepEqual(receipt.exclusions, [{ name: absent, version: 'v1', accessStatus: 'undecided',
    decisionRef: 'synthetic-decision-02', reasonCode: 'awaiting-review' }]);
});

test('a stale digest or an unavailable allowed file keeps the handoff blocked', () => {
  for (const [edit, reason] of [
    [input => { input.inventory[2].sha256 = input.inventory[0].sha256; }, 'allowed-file-digest-mismatch'],
    [input => { input.inventory[2].name = input.requestedPayload[2] = 'missing.txt'; }, 'allowed-file-unavailable-or-unsupported'],
  ]) {
    const receipt = run(variant(edit), 1);
    assert.equal(receipt.status, 'blocked');
    assert.deepEqual(receipt.verified.map(row => row.name), ['analysis.txt']);
    assert.equal(receipt.exclusions[0].accessStatus, 'restricted');
    assert.deepEqual(receipt.issues.map(issue => issue.reason), [reason]);
  }
  const excludedOnly = run(variant(input => { input.requestedPayload = ['restricted-placeholder.txt']; }), 1);
  assert.deepEqual(excludedOnly.verified, []);
  assert.deepEqual(excludedOnly.issues, [{ reason: 'no-verified-payload-files' }]);
});

test('ambiguous and unsupported decisions cannot produce a receipt', () => {
  for (const edit of [
    input => { input.depositStatus = 'completed'; },
    input => { input.depositId = 'not-minted'; },
    input => { delete input.inventory[1].accessStatus; },
    input => { delete input.inventory[1].reasonCode; },
    input => { input.inventory[1].sha256 = input.inventory[0].sha256; },
    input => { input.inventory[1].name = 'ANALYSIS.TXT'; },
    input => { input.requestedPayload[2] = 'Analysis.txt'; },
    input => { input.requestedPayload.push('analysis.txt'); },
    input => { input.requestedPayload.push('unclassified.txt'); },
    input => { input.inventory[0].name = input.requestedPayload[0] = '../analysis.txt'; },
    input => { input.inventory[0].name = input.requestedPayload[0] = 'NUL.txt'; },
    input => { input.requestedPayload = Array(33).fill('analysis.txt'); },
  ]) assert.ok(run(variant(edit), 2));
});

test('reject duplicate keys, including escaped equivalents, before they can change a decision', () => {
  const text = fixture.toString('utf8');
  for (const ambiguous of [
    text.replace('"depositStatus": "pending"', '"depositStatus": "completed", "depositStatus": "pending"'),
    text.replace('"accessStatus": "allowed"', String.raw`"accessStatus": "restricted", "accessStatus": "allowed"`),
    text.replace('"inventory": [', '"inventory": [{"unknown": [{"flag": 0, "flag": 1}]},'),
  ]) assert.match(run(ambiguous, 2), /Duplicate JSON object key/);
  assert.match(run(Buffer.from([0xff]), 2), /valid UTF-8 JSON/);
  assert.match(run(' '.repeat(32 * 1024 + 1), 2), /exceeds 32 KiB/);
  assert.match(run('['.repeat(9) + '0' + ']'.repeat(9), 2), /nesting exceeds/);
});
