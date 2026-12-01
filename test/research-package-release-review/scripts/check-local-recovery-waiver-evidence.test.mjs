import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLocalRecoveryWaiverEvidence } from '../../../skills/research-package-release-review/scripts/check-local-recovery-waiver-evidence.mjs';

const skill = new URL('../../../skills/research-package-release-review/', import.meta.url);
const asset = new URL('assets/local-recovery-waiver-evidence.md', skill);
const cli = fileURLToPath(new URL('scripts/check-local-recovery-waiver-evidence.mjs', skill));
const fixture = readFileSync(asset);
const source = fixture.toString('utf8');

function run(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  return result;
}

test('the unowned recovery step and unapproved waiver hold readiness without running the retrospective', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt, checkLocalRecoveryWaiverEvidence(fixture));
  assert.equal(receipt.kind, 'synthetic-recovery-waiver-evidence');
  assert.equal(receipt.fixtureSha256, 'bb42eb15336e2fe924f72f2da50ce7347a2176c6691591320452b5da0b8bb4eb');
  assert.deepEqual(receipt.candidate, {
    version: 'toy-v2', sha256: '6a5a05a86be2d0a1391c245a12aee38abd468b185123661feaadbd805938e6da',
  });
  assert.equal(receipt.readiness, 'held');
  assert.deepEqual(receipt.blockers, ['unowned-recovery-step', 'proposed-waiver-without-approver']);
  assert.deepEqual(receipt.recoveryStep, { id: 'confirm-toy-tray-labels', owner: null });
  assert.deepEqual(receipt.waiver, {
    id: 'toy-waiver-1', stepId: 'confirm-toy-tray-labels', status: 'proposed', approver: null, clearsRecoveryStep: false,
  });
  assert.deepEqual(receipt.retrospective, { status: 'not-run' });
  assert.equal(receipt.realOperationsPerformed, false);
  assert.equal(receipt.releaseAuthorization, 'none');
  assert.deepEqual(readFileSync(asset), fixture);
});

test('the prior artifact is selectable only before migration, with a proposed corrective fallback', () => {
  const { recovery } = checkLocalRecoveryWaiverEvidence(fixture);
  assert.deepEqual(recovery, {
    priorArtifact: {
      version: 'toy-v1', sha256: 'd8b7df1db062c714b52ec4348ec90930700e08072f306fbf979709a83df820fd',
      status: 'selectable-before-migration-only', restored: false,
    },
    migration: { id: 'toy-tray-merge', reversible: false, applied: false, status: 'blocked' },
    correctiveVersion: {
      version: 'toy-v3', status: 'proposed', condition: 'prior-artifact-unusable-after-irreversible-change', executed: false,
    },
  });
});

test('tampering with any decision or toy artifact yields no receipt, even for equivalent JSON bytes', () => {
  for (const [before, after] of [
    ['"owner": null', '"owner": "toy-owner"'],
    ['"approver": null', '"approver": "toy-approver"'],
    ['"status": "not-run"', '"status": "completed"'],
    ['"applied": false', '"applied": true'],
    ['toy exhibit: two trays', 'toy exhibit: four trays'],
    ['toy exhibit: three trays', 'toy exhibit: one tray'],
    ['"kind": "synthetic', '"kind":  "synthetic'],
  ]) {
    const altered = source.replace(before, after);
    assert.notEqual(altered, source);
    assert.throws(() => checkLocalRecoveryWaiverEvidence(Buffer.from(altered)), /Pinned JSON block did not match/);
  }
});

test('oversized, ambiguous and invalid UTF-8 evidence is rejected; CLI does not take external inputs', () => {
  assert.throws(() => checkLocalRecoveryWaiverEvidence(Buffer.alloc(4097)), /4096 bytes/);
  const block = source.match(/^```json\n[\s\S]*?\n```$/m)[0];
  assert.throws(() => checkLocalRecoveryWaiverEvidence(Buffer.from(`${source}\n${block}\n`)), /Pinned JSON block did not match/);
  assert.throws(() => checkLocalRecoveryWaiverEvidence(Buffer.concat([fixture, Buffer.from([0xff])])), /utf-8/i);
  const result = run('unsupported-input');
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /takes no arguments/);
});
