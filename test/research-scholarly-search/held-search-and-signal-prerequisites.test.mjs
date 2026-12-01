import assert from 'node:assert/strict';
import test from 'node:test';
import { discoveryReceipt, signalLedger } from '../../skills/research-scholarly-search/scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs';

// These prerequisite checks exercise the held-search replay used by the guide.
// None establishes acceptance of the dossier's new planning joins or decisions.
test('held search prerequisite: retain distinct attempt states and both reports of a reviewed identity/version', () => {
  const grid = {
    id: 'puzzle-grid-r1', concepts: ['turn cues'],
    translations: ['bulletin', 'archive', 'leaflets', 'gazette'].map(index => ({
      index, query: 'turn cues', language: 'en', kind: 'native',
    })),
  };
  const report = { identity: 'placement-study', version: 'r1' };
  const attempts = [
    { index: 'bulletin', status: 'held', rows: [{ ...report, nativeId: 'B7' }] },
    { index: 'archive', status: 'partial', reason: 'Only the first export segment was held', rows: [{ ...report, nativeId: 'A2' }] },
    { index: 'leaflets', status: 'held', rows: [] },
    { index: 'gazette', status: 'unsearched', reason: 'No held export', rows: [] },
  ].map(attempt => ({ query: 'turn cues', ...attempt }));
  const receipt = discoveryReceipt(grid, attempts, ['["bulletin","B7"]']);
  assert.deepEqual(receipt.coverage.map(({ status, rawCount, reason }) => [status, rawCount, reason]), [
    ['held', 1, undefined], ['partial', 1, 'Only the first export segment was held'],
    ['held', 0, undefined], ['unsearched', null, 'No held export'],
  ]);
  assert.equal(receipt.coverage[3].absence, 'unknown');
  assert.equal(receipt.complete, false);
  assert.equal(receipt.rawCount, 2);
  assert.equal(receipt.uniqueCount, 1);
  assert.deepEqual(receipt.selected[0].members.map(({ index, nativeId }) => [index, nativeId]), [
    ['bulletin', 'B7'], ['archive', 'A2'],
  ]);
});

test('held signal prerequisite: compute an observed channel share without treating a missing channel as zero', () => {
  const result = signalLedger(['bulletin', 'gazette'], [
    { channel: 'bulletin', date: '2026-05-01', matches: 2, denominator: 10 },
  ], null);
  assert.deepEqual(result.rows, [
    { channel: 'bulletin', status: 'observed', date: '2026-05-01', matches: 2, denominator: 10, rate: 0.2 },
    { channel: 'gazette', status: 'unobserved', date: null, denominator: null, rate: null },
  ]);
  assert.equal(result.trend, 'not established: no comparable time series');
});

// No executable dossier helper is mapped for these units. Keep their blockers
// explicit rather than turning the guide's worked examples into test-side logic.
test.todo('S-1442922a73780f29: no angle-to-exact-passage check or provisional snippet join to a failed retrieval attempt');
test.todo('S-2e404fdf9510c53e: no evidence-linked five-dimension field comparison preserving unknown tractability, or budgeted marginal-query decision');
test.todo('S-3b697f764c9612e7: no versioned field-merge review and approved-only search worklist binding');
test.todo('S-87830363b3b34d06: no qualifying-depth computation and separate bounded stops per approved subtopic');
test.todo('S-a1a93c04f7303a61: no language-preserving confirmation brief, dependency-scoped reopening on access changes, or per-question advancement gate');
test.todo('S-ab2387d70f6f7d69: no 2x2 cell classification resolving occupancy evidence, rule exclusions and full versus absent checks');
test.todo('S-dc27fd01fe5a08e5: no eligible-cell denominator, quality/dependence assessment, synonym resolution, or separate relaxed-assumption retest');
test.todo('S-dfc966db5cf598c9: no comparable-window count/share change with pinned representative records and index coverage');
