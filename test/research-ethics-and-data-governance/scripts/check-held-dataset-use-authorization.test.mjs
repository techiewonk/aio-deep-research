import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkHeldDatasetUse, matchesDatasetPin } from '../../../skills/research-ethics-and-data-governance/scripts/check-held-dataset-use-authorization.mjs';

const skill = new URL('../../../skills/research-ethics-and-data-governance/', import.meta.url);
const fixture = readFileSync(new URL('assets/held-dataset-use-authorization.md', skill));
const cli = fileURLToPath(new URL('scripts/check-held-dataset-use-authorization.mjs', skill));
const scopeId = 'toy-plan-review-v1';
const copper = { datasetId: 'toy-copper', revision: 'v1', ownerId: 'owner-copper',
  sha256: 'f92d8a93e51ba335e3b388b772fdb9fd39d50017353040719c85c4ee1727d438' };
const slate = { datasetId: 'toy-slate', revision: 'v1', ownerId: 'owner-slate',
  sha256: '590f265913ec83227a39d2d05958c3ce913db10949a0757dd1704a3be107a38d' };
const match = 'declared-scope-match';
const soloRun = { runId: 'solo-plan', scopeId, status: match, blockers: [],
  claims: [{ claimId: 'solo-claim', status: match }] };
const combinedRun = (status, blockers) => ({ runId: 'combined-plan', scopeId, status, blockers,
  claims: [{ claimId: 'combined-claim-a', status }, { claimId: 'combined-claim-b', status }] });
const slateBlocker = (decisionId, reason) => ({ ...slate, scopeId, decisionId, reason });

test('held manifest pins two datasets and blocks combined use with the second owner named', () => {
  assert.deepEqual(checkHeldDatasetUse(fixture), {
    snapshot: 'held',
    manifestSha256: 'a6dbf1b13637921aca6b69a628cae8bc7aefe108859dac51ce8d4fa1b3a99f48',
    verifiedDatasets: [copper, slate],
    status: 'blocked',
    runs: [soloRun, combinedRun('blocked', [slateBlocker('slate-hold', 'license-unresolved')])],
  });
});

test('separate clearance changes the combined outcome; revocation affects exactly its run and claims', () => {
  const cleared = checkHeldDatasetUse(fixture, 'cleared');
  const revoked = checkHeldDatasetUse(fixture, 'revoked');
  assert.equal(cleared.status, match);
  assert.deepEqual(cleared.runs, [soloRun, combinedRun(match, [])]);
  assert.equal(revoked.status, 'blocked');
  assert.deepEqual(revoked.runs, [cleared.runs[0],
    combinedRun('blocked', [slateBlocker('slate-revoke', 'license-revoked')])]);
  assert.equal(revoked.manifestSha256, cleared.manifestSha256);
  assert.deepEqual(revoked.verifiedDatasets, cleared.verifiedDatasets);
  assert.deepEqual(checkHeldDatasetUse(fixture, 'cleared'), cleared);
});

test('a disposition must match all five pins, without normalizing owner or scope', () => {
  const expected = { ...slate, scopeId };
  assert.equal(matchesDatasetPin(expected, { ...expected, license: 'permitted' }), true);
  for (const [key, wrong] of Object.entries({ datasetId: copper.datasetId, revision: 'v2',
    sha256: copper.sha256, ownerId: 'Owner-slate', scopeId: `${scopeId} ` })) {
    assert.equal(matchesDatasetPin(expected, { ...expected, [key]: wrong }), false, key);
    const missing = { ...expected };
    delete missing[key];
    assert.equal(matchesDatasetPin(expected, missing), false, key);
  }
});

test('rejects edits to payload, owner, scope, disposition, or manifest whitespace before issuing a receipt', () => {
  const original = fixture.toString('utf8');
  for (const [before, after] of [
    ['square,4', 'triangle,3'], ['"ownerId":"owner-slate"', '"ownerId":"owner-spoof"'],
    ['"scopeId":"toy-plan-review-v1"', '"scopeId":"toy-plan-review-v2"'],
    ['"license":"unresolved"', '"license":"permitted"'], ['  "runs"', '    "runs"'],
  ]) {
    assert.ok(original.includes(before), before);
    const tampered = Buffer.from(original.replace(before, after));
    assert.throws(() => checkHeldDatasetUse(tampered), /Fixture SHA-256 mismatch/, before);
  }
  assert.throws(() => checkHeldDatasetUse(Buffer.alloc(8193)), /at most 8 KiB/);
  assert.throws(() => checkHeldDatasetUse(fixture, 'toString'), /Expected snapshot/);
});

test('bundled CLI returns receipt on hold and clearance, but not on invalid arguments', () => {
  for (const [args, code, status] of [[[], 1, 'blocked'], [['cleared'], 0, match], [['unknown'], 2, null]]) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    assert.equal(result.error, undefined);
    assert.equal(result.status, code, result.stderr);
    if (status) {
      assert.equal(JSON.parse(result.stdout).status, status);
      assert.equal(result.stderr, '');
    } else {
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Expected snapshot/);
    }
  }
});
