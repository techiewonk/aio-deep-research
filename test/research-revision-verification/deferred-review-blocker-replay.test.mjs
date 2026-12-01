import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-revision-verification/scripts/check-bounded-review-rounds.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => `${JSON.stringify(value, null, 2)}\n`;
const ownerId = 'fixture-methods-owner';

// Fixed SHA-256 values in order: revision A, revision B, then ledger. Do not repin during replay.
const pins = {
  'narrowed-claim': [
    'f05dc843802af3dad662573f38ca8b841fa734b5623cc1a471d0b8fc7fb73461',
    '1e0871e4af59039cbc2e35ee9d70bcd514569a0545998ea8922a7cb55f4a66c3',
    '3a33e7c4c9bec928dc917cc7c88b8c9f36e54c6011a0ba394a416d86d34f26b6',
  ],
  'revision-mismatch': [
    '5ad4422f1013c10efba11cc72cd4ca520d45cae8557e0cca2adbc339ef029dad',
    'e478c1b14378897e6b5979b98ad434552dbe1c74fbbbcb0ffddbeee5350665a8',
    '7b46373c2a2f340078b749e07b1017e7c7f2ce098460c09480cf88465dff6e6d',
  ],
  'incomplete-at-cap': [
    '0ce095cbc23076bcfc314100b00cc5bb69dd97213e7c316641f4893c89ebbac1',
    'af99c29f9812415b77f4a0f438199e783a89c6eb405e734ccac7c297b4d267be',
    '89ca145cc6c1c75a7211b1e3e8e79bc3beced13e245e02f6773a4ae6bead3d34',
  ],
  'advisory-only': [
    'b776ae08ffdfc2d2ca34243b8f7dc2ab15ca85573089ddc7fa20b3b73a0ad459',
    '75436d84efc9a6aae8ef99e614762c1a9cf5ba79535d29057dd4f0715c5f6c2d',
    '45cb4ebd59dfa47337f4b3c500866faa2b7fdc96818392b8a197ff62f8681ada',
  ],
};

function fixture(runId, roundCap, id, a, b, advisoryId) {
  const bytes = { a: encode(a), b: encode(b) };
  const findings = [[id, 'required'], ...(advisoryId ? [[advisoryId, 'advisory']] : [])].map(([id, level]) => ({
    id, level, findingSha256: sha(`Synthetic finding: ${id}\n`),
    closureCriterionSha256: sha(`Observe a current check for ${id}\n`),
  }));
  const rounds = [bytes.a, bytes.b].map((candidate, index) => ({
    number: index + 1, candidateSha256: sha(candidate), authorIds: ['fixture-author'], evidence: [], receipts: [],
  }));
  const handoff = { proposedCandidateSha256: rounds[1].candidateSha256, blockerId: id, ownerId, state: 'deferred' };
  return { bytes, id, ledger: { kind: 'bounded-review-round-ledger', schemaVersion: 1, runId, roundCap, findings, rounds, handoff } };
}

function record(ledger, number, id, verdict, details = {}) {
  const { findingSha256, closureCriterionSha256 } = ledger.findings.find(row => row.id === id);
  const round = ledger.rounds[number - 1];
  const binding = { id, runId: ledger.runId, round: number, candidateSha256: round.candidateSha256,
    findingSha256, closureCriterionSha256 };
  const evidenceSha256 = verdict === 'closed' ? sha(`Synthetic declaration: ${ledger.runId}/${number}/${id}\n`) : null;
  if (evidenceSha256) round.evidence.push({ ...binding, evidenceSha256 });
  const receipt = { ...binding, reviewerId: 'fixture-reader', verdict, evidenceSha256, ...details };
  round.receipts.push(receipt);
  return receipt;
}

function replay(t, { bytes, ledger }) {
  const input = { ...bytes, ledger: encode(ledger) };
  assert.deepEqual(Object.values(input).map(sha), pins[ledger.runId]);
  const dir = mkdtempSync(join(tmpdir(), 'deferred-review-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = Object.keys(input).map(name => join(dir, `${name}.json`));
  for (const [i, text] of Object.values(input).entries()) writeFileSync(paths[i], text, { flag: 'wx' });
  const checkBytes = () => assert.deepEqual(paths.map(path => sha(readFileSync(path))), pins[ledger.runId]);
  checkBytes();
  const result = spawnSync(process.execPath, [checker, paths[1], paths[2]], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 128 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  checkBytes();
  return { report: JSON.parse(result.stdout), saved: JSON.parse(readFileSync(paths[2], 'utf8')),
    revisions: paths.slice(0, 2).map(path => JSON.parse(readFileSync(path, 'utf8'))) };
}

// Shared consolidated criterion, independent of the case-specific assertions below.
function assertConsolidated({ report, saved }, id, expectedStatus) {
  const [digestA, digestB, ledgerDigest] = pins[saved.runId];
  assert.notEqual(digestA, digestB);
  assert.equal(report.runId, saved.runId);
  assert.equal(report.candidateSha256, digestB);
  assert.equal(report.ledgerSha256, ledgerDigest);
  assert.equal(report.roundCap, saved.roundCap);
  assert.equal(report.status, expectedStatus);
  assert.deepEqual(report.remainingRequiredIds, [id]);
  assert.deepEqual(report.rounds.map(row => [row.number, row.candidateSha256]), [[1, digestA], [2, digestB]]);
  const retained = report.rounds[0].results.find(row => row.id === id).receipt;
  assert.deepEqual(retained, saved.rounds[0].receipts.find(row => row.id === id));
  assert.equal(retained.candidateSha256, digestA);
  assert.equal(retained.ownerId, ownerId);
  assert.deepEqual(saved.handoff, { proposedCandidateSha256: digestB, blockerId: id, ownerId, state: 'deferred' });
}

const resultFor = (report, round, id) => report.rounds[round - 1].results.find(row => row.id === id);

test('narrowing a claim retains dissent and links the unrun comparator', t => {
  const comparator = 'paired-window-check';
  const narrowed = { id: 'window-claim', windows: ['north'], comparator };
  const f = fixture('narrowed-claim', 3, 'missing-comparator',
    { claim: { id: 'window-claim', windows: ['north', 'south'], comparator: null } }, { claim: narrowed });
  const dissent = 'A paired-window comparator is missing.';
  record(f.ledger, 1, f.id, 'open', { ownerId, dissent });
  record(f.ledger, 2, f.id, 'open', { ownerId, dissent, claimId: narrowed.id, comparator: { id: comparator, state: 'unrun' } });
  const replayed = replay(t, f);
  assertConsolidated(replayed, f.id, 'pending');

  const [a, b] = replayed.revisions;
  const before = resultFor(replayed.report, 1, f.id);
  const after = resultFor(replayed.report, 2, f.id);
  assert.equal(before.receipt.dissent, dissent);
  assert.equal(after.receipt.dissent, before.receipt.dissent);
  assert.equal(after.receipt.candidateSha256, replayed.report.candidateSha256);
  assert.equal(after.receipt.claimId, a.claim.id);
  assert.equal(after.receipt.claimId, b.claim.id);
  assert.deepEqual(a.claim.windows, ['north', 'south']);
  assert.deepEqual(b.claim.windows, ['north']);
  assert.deepEqual(after.receipt.comparator, { id: b.claim.comparator, state: 'unrun' });
  assert.equal(b.claim.comparator, comparator);
  assert.equal(after.status, 'open');
  assert.equal(after.receipt.evidenceSha256, null);
  assert.equal(after.evidence, null);
});

test('a declared closing receipt on A is stale for the proposed B', t => {
  const f = fixture('revision-mismatch', 3, 'denominator-check', { denominator: 10 }, { denominator: 12 });
  const onA = record(f.ledger, 1, f.id, 'closed', { ownerId });
  // Present the A disposition in B's slot with the B round number; its A digest alone makes it stale.
  f.ledger.rounds[1].receipts.push({ ...onA, round: 2 });
  f.ledger.rounds[1].evidence.push({ ...f.ledger.rounds[0].evidence[0], round: 2,
    candidateSha256: f.ledger.rounds[1].candidateSha256 });
  const replayed = replay(t, f);
  assertConsolidated(replayed, f.id, 'pending');

  const [a, b] = [1, 2].map(number => resultFor(replayed.report, number, f.id));
  assert.equal(a.status, 'declared-closed');
  assert.equal(b.status, 'stale-receipt');
  assert.deepEqual(b.receipt, { ...a.receipt, round: 2 });
  assert.deepEqual(b.evidence, { ...a.evidence, round: 2, candidateSha256: replayed.report.candidateSha256 });
  assert.match(replayed.report.limits, /does not .*verify evidence contents or reviewer identity, or authorize release/);
});

test('two incomplete reviews exhaust the cap without approval or an independence claim', t => {
  const scope = { id: 'unit-labels', state: 'settled', checks: ['units', 'axis-labels'] };
  const f = fixture('incomplete-at-cap', 2, 'units-review', { revision: 'A', scope }, { revision: 'B', scope });
  record(f.ledger, 1, f.id, 'partial', { ownerId, scopeId: scope.id });
  record(f.ledger, 2, f.id, 'unavailable', { ownerId, scopeId: scope.id });
  const replayed = replay(t, f);
  assertConsolidated(replayed, f.id, 'budget-exhausted');

  assert.equal(replayed.report.rounds.length, replayed.report.roundCap);
  assert.deepEqual(replayed.revisions.map(revision => revision.scope), [scope, scope]);
  const rounds = [1, 2].map(number => resultFor(replayed.report, number, f.id));
  assert.deepEqual(rounds.map(row => [row.status, row.receipt.scopeId, row.evidence]),
    [['partial', scope.id, null], ['unavailable', scope.id, null]]);
  for (const entry of [replayed.report, replayed.saved, replayed.saved.handoff, ...rounds.map(row => row.receipt)]) {
    for (const key of ['approval', 'approved', 'independence', 'independent', 'nextRound']) {
      assert.equal(Object.hasOwn(entry, key), false);
    }
  }
  assert.match(replayed.report.limits, /does not .*verify evidence contents or reviewer identity, or authorize release/);
});

test('an advisory-only B round does not close an owned deferred blocker', t => {
  const advisory = 'label-alignment';
  const f = fixture('advisory-only', 3, 'units-calibration', { label: 'Mass', units: null }, { label: 'Sample mass', units: null }, advisory);
  record(f.ledger, 1, f.id, 'blocked', { ownerId, disposition: 'deferred' });
  record(f.ledger, 2, advisory, 'closed');
  const replayed = replay(t, f);
  assertConsolidated(replayed, f.id, 'pending');

  const before = resultFor(replayed.report, 1, f.id);
  const after = resultFor(replayed.report, 2, f.id);
  const note = resultFor(replayed.report, 2, advisory);
  assert.equal(before.status, 'blocked');
  assert.equal(before.receipt.disposition, 'deferred');
  assert.deepEqual(replayed.saved.rounds[1].receipts.map(row => row.id), [advisory]);
  assert.deepEqual(replayed.saved.rounds[1].evidence.map(row => row.id), [advisory]);
  assert.deepEqual([note.level, note.status], ['advisory', 'declared-closed']);
  assert.deepEqual([after.level, after.status, after.receipt, after.evidence], ['required', 'missing', null, null]);
});
