import assert from 'node:assert/strict';
import test from 'node:test';
import { auditLibrary, checkPinnedApi, checkStoredResponse, projectMemory, rankReuseCandidates, retentionDecisionNote } from
  '../../../skills/research-software-selection/scripts/check-pinned-api-stored-response-and-reuse-evidence.mjs';

const api = [
  { packageId: 'paper-desk', revision: 'desk-r1', exports: ['tidy'], signatures: { tidy: 'tidy(text): text' } },
  { packageId: 'paper-desk', revision: 'desk-r2', exports: ['tidy', 'stamp'], signatures: { stamp: 'stamp(text): text' } },
];
const pinned = request => checkPinnedApi(api, { packageId: 'paper-desk', revision: 'desk-r1', ...request });
const goodDigest = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const memory = { weightMiB: 10, cacheMiBPerToken: 2, headroomMiB: 4, budgetMiB: 20, contexts: [3] };
const stored = overrides => checkStoredResponse({
  expected: { digest: goodDigest, quantization: 'toy-q4' }, artifact: { bytes: 'abc', quantization: 'toy-q4' },
  response: { status: 'ok', labels: ['desk'] }, memory, ...overrides,
});

test('F1 API original: two export lists; accept a pinned import and block a newer call', () => {
  assert.deepEqual(api.map(row => row.exports), [['tidy'], ['tidy', 'stamp']]);
  assert.deepEqual(pinned({ kind: 'import', symbol: 'tidy' }), { status: 'verified', evidence: 'pinned-extract', revision: 'desk-r1' });
  assert.deepEqual(pinned({ kind: 'call', symbol: 'stamp', signature: 'stamp(text): text' }), {
    status: 'blocked', evidence: 'other-revision-only', revision: 'desk-r1', otherRevisions: ['desk-r2'],
  });
});

test('F1 API consolidated: pinned export passes but another revision cannot supply it', () => {
  const request = { kind: 'import', symbol: 'stamp' };
  assert.equal(pinned({ ...request, revision: 'desk-r2' }).status, 'verified');
  assert.deepEqual(pinned(request), { status: 'blocked', evidence: 'other-revision-only', revision: 'desk-r1', otherRevisions: ['desk-r2'] });
  assert.equal(pinned({ ...request, revision: 'desk-r0' }).evidence, 'unknown-pin');
});

test('F1 digest original: inspect digest, quantization and structured response separately', () => {
  const result = stored();
  assert.equal(result.digest, goodDigest);
  assert.equal(result.fixtureReady, true);
  assert.deepEqual(result.checks, { digest: 'verified', quantization: 'verified', response: 'verified' });
  assert.equal(stored({ artifact: { bytes: 'changed', quantization: 'toy-q4' } }).fixtureReady, false);
  assert.equal(stored({ artifact: { bytes: 'abc', quantization: 'toy-q8' } }).checks.quantization, 'failed');
  assert.equal(stored({ response: { status: 'ok', labels: [null] } }).checks.response, 'failed');
});

test('F1 digest consolidated: correct stored response, wrong digest and an unknown peak', () => {
  const result = stored({ expected: { digest: '0'.repeat(64), quantization: 'toy-q4' } });
  assert.equal(result.fixtureReady, false);
  assert.equal(result.checks.digest, 'failed');
  assert.equal(result.checks.response, 'verified');
  assert.equal(result.memory.projected[0].totalMiB, 20);
  assert.deepEqual(result.memory.observed, { status: 'unknown' });
});

test('F1 mock response original: a different quantized artifact fails even when reply passes', () => {
  const result = stored({ artifact: { bytes: 'toy-q8 artifact', quantization: 'toy-q8' } });
  assert.deepEqual(result.checks, { digest: 'failed', quantization: 'failed', response: 'verified' });
  assert.equal(result.fixtureReady, false);
});

test('F1 mock response consolidated: wrong digest blocks matching quantization and verified zero stays zero', () => {
  const result = stored({ artifact: { bytes: 'other toy-q4 artifact', quantization: 'toy-q4' }, memory: { ...memory, observedPeakMiB: 0 } });
  assert.equal(result.fixtureReady, false);
  assert.deepEqual(result.checks, { digest: 'failed', quantization: 'verified', response: 'verified' });
  assert.equal(result.memory.projected[0].fit, 'fits');
  assert.deepEqual(result.memory.observed, { status: 'verified', peakMiB: 0 });
});

test('F1 memory original: two contexts straddle budget; peak is not a projected component', () => {
  const result = projectMemory({ ...memory, contexts: [2, 4], observedPeakMiB: 17 });
  assert.deepEqual(result.projected, [
    { tokens: 2, weightMiB: 10, cacheMiB: 4, headroomMiB: 4, totalMiB: 18, budgetMiB: 20, fit: 'fits' },
    { tokens: 4, weightMiB: 10, cacheMiB: 8, headroomMiB: 4, totalMiB: 22, budgetMiB: 20, fit: 'exceeds' },
  ]);
  assert.deepEqual(result.observed, { status: 'verified', peakMiB: 17 });
});

test('F1 memory consolidated: digest mismatch still blocks when stored response and projection pass', () => {
  const result = stored({ expected: { digest: 'f'.repeat(64), quantization: 'toy-q4' }, memory: { ...memory, contexts: [1, 3], observedPeakMiB: 19 } });
  assert.equal(result.fixtureReady, false);
  assert.equal(result.checks.digest, 'failed');
  assert.equal(result.checks.response, 'verified');
  assert.deepEqual(result.memory.projected.map(row => [row.totalMiB, row.fit]), [[16, 'fits'], [20, 'fits']]);
  assert.deepEqual(result.memory.observed, { status: 'verified', peakMiB: 19 });
  assert.deepEqual(projectMemory({ ...memory, observedPeakMiB: -1 }).observed, { status: 'failed' });
  assert.equal(projectMemory({ ...memory, budgetMiB: undefined }).projected[0].fit, 'unknown');
  assert.equal(projectMemory({ ...memory, budgetMiB: -1 }).projected[0].fit, 'failed');
});

const rows = [{ key: 'desk-1', title: 'Paper trays' }, { key: 'desk-2', title: 'Shelf labels' }];
const baseline = { libraryVersion: 'toy-lib-1', addonVersion: 'toy-addon-1', rows };
const rollback = { addonVersion: 'toy-addon-1', rows: [...rows].reverse().map(row => ({ ...row })) };

test('F2 library original: loss of installed library compatibility alone holds rollout', () => {
  const result = auditLibrary({ baseline, proposed: { supportedLibraryVersions: ['toy-lib-2'], rows }, rollback });
  assert.equal(result.proposedExport.status, 'verified');
  assert.equal(result.compatible, 'failed');
  assert.equal(result.rollout, 'hold');
  assert.equal(result.rollback, 'fixture-match');
  assert.equal(result.rollbackExport.status, 'verified');
  assert.equal(result.rollbackAddon, 'verified');
});

test('F2 library consolidated: detect a changed key and independently check both rollback components', () => {
  const proposed = { supportedLibraryVersions: ['toy-lib-1'], rows: [rows[0], { ...rows[1], key: 'desk-3' }] };
  const result = auditLibrary({ baseline, proposed, rollback });
  assert.deepEqual(result.proposedExport, { status: 'failed', removed: ['desk-2'], added: ['desk-3'], changed: [] });
  assert.equal(result.rollout, 'hold');
  assert.equal(result.rollback, 'fixture-match');
  assert.equal(auditLibrary({ baseline, proposed, rollback: { ...rollback, addonVersion: 'toy-addon-2' } }).rollbackAddon, 'failed');
  const absent = auditLibrary({ baseline, proposed });
  assert.equal(absent.rollbackExport.status, 'unknown');
  assert.equal(absent.rollbackAddon, 'unknown');
  assert.equal(auditLibrary({ baseline, proposed, rollback: { ...rollback, rows: [] } }).rollbackExport.status, 'failed');
});

const left = { spec: 'Desk policy', revision: 'policy-r4', clause: '2.1', scope: 'toy index', days: 7, text: 'Keep the toy index for exactly 7 days.' };
const right = { spec: 'Tray contract', revision: 'tray-r2', clause: '4(b)', scope: 'toy index', days: 30, text: 'Keep the toy index for exactly 30 days.' };

test('F2 decision original: cite both pinned clauses and label consequence and question', () => {
  const result = retentionDecisionNote(left, right, 'Fixture steward');
  assert.equal(result.status, 'conflict');
  assert.deepEqual(result.facts, [
    { spec: left.spec, revision: left.revision, clause: left.clause, text: left.text },
    { spec: right.spec, revision: right.revision, clause: right.clause, text: right.text },
  ]);
  assert.equal(result.consequence.status, 'inferred');
  assert.match(result.consequence.text, /cannot meet both/);
  assert.equal(result.question.status, 'unresolved');
});

test('F2 decision consolidated: reversing clauses does not choose a winner; owner has an unresolved question', () => {
  const result = retentionDecisionNote(right, left, 'Toy records owner');
  assert.deepEqual(result.facts.map(row => [row.revision, row.clause]), [['tray-r2', '4(b)'], ['policy-r4', '2.1']]);
  assert.equal(result.consequence.status, 'inferred');
  assert.deepEqual(result.question, { status: 'unresolved', owner: 'Toy records owner', text: 'Which clause governs retention for this scope?' });
  assert.equal(result.decision, null);
  assert.equal(retentionDecisionNote(left, { ...right, revision: '' }, 'Toy records owner').status, 'unknown');
});

const technique = 'stable-title-sort';
const lead = { id: 'paper-only', paperRevision: 'index-r1', technique };
const candidate = { id: 'paper-and-code', paperRevision: 'trays-r2', technique, repository: 'desk-sort', revision: 'sort-r1', path: 'src/sort.txt' };
const { id: candidateId, ...fileMatch } = candidate;
const file = { ...fileMatch, locator: 'Example 2' };

test('F2 reuse original: rank frozen matching evidence ahead of paper-only and stale leads', () => {
  const stale = { ...candidate, id: 'stale', revision: 'sort-r0' };
  const ranked = rankReuseCandidates([lead, stale, candidate], [file], technique);
  assert.deepEqual(ranked.map(row => row.id), [candidateId, 'paper-only', 'stale']);
  assert.deepEqual(ranked[0].pin, { repository: 'desk-sort', revision: 'sort-r1', path: 'src/sort.txt', locator: 'Example 2' });
  assert.equal(ranked[1].status, 'unverified');
  assert.equal(ranked[2].pin, null);
});

test('F2 reuse consolidated: require a matching frozen file and revision; leave paper-only unverified', () => {
  assert.deepEqual(rankReuseCandidates([candidate, lead], [file], technique), [
    { id: candidateId, paperRevision: 'trays-r2', status: 'pinned-fixture-match', pin: { repository: 'desk-sort', revision: 'sort-r1', path: 'src/sort.txt', locator: 'Example 2' } },
    { id: 'paper-only', paperRevision: 'index-r1', status: 'unverified', pin: null },
  ]);
  assert.equal(rankReuseCandidates([candidate], [{ ...file, path: 'src/other.txt' }], technique)[0].status, 'unverified');
});

test('F2 signature original: verify the pinned signature and block a symbol absent everywhere', () => {
  assert.equal(pinned({ kind: 'call', symbol: 'tidy', signature: 'tidy(text): text' }).status, 'verified');
  assert.deepEqual(pinned({ kind: 'call', symbol: 'fold', signature: 'fold(text): text' }), {
    status: 'blocked', evidence: 'absent-from-extract', revision: 'desk-r1', otherRevisions: [],
  });
});

test('F2 signature consolidated: a known name cannot substantiate a different signature', () => {
  assert.equal(pinned({ kind: 'call', symbol: 'tidy', signature: 'tidy(text): text' }).evidence, 'pinned-extract');
  assert.deepEqual(pinned({ kind: 'call', symbol: 'tidy', signature: 'tidy(number): text' }), {
    status: 'blocked', evidence: 'signature-not-verified', revision: 'desk-r1',
  });
});
