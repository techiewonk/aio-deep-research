import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { deriveCitationReceipt } from '../../../skills/research-scholarly-search/scripts/check-held-citation-projection.mjs';

const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const originalHold = Buffer.from('[2,["A","B","C","D"],[],[["A","complete"],["B","complete"],["C","complete"],["D","unavailable"]]]\n');
const originalHoldPin = 'db552d14c742ecd36b26c538572b00169ca0da071e06176f3721c0d069b2608a';
const originalExport = Buffer.from('citing\tcited\nA\tC\nB\tC\nA\tD\nA\tC\n');
const originalExportPin = '70202e661715c5c5dd6c0a7307739c79eaa96f457f5d2055725be9343ea510d8';
const consolidatedHold = Buffer.from('[2,["D","B","C","A"],[],[["D","unavailable"],["C","complete"],["A","complete"],["B","complete"]]]\n');
const consolidatedHoldPin = 'd70b99361b246d788fcff6fa2e458b1c0596482089a1c7ba7c53fee241a4c2c4';
const consolidatedExport = Buffer.from('citing\tcited\r\nB\tC\r\nA\tC\r\nA\tC\r\nA\tD\r\n');
const consolidatedExportPin = '399044299a19a2cf2d73d0c4defbfa982998f63799bbf5092634cf31d433a409';
const edge = (sha256, citing, cited, ...lines) => ({ citing, cited, locators: lines.map(line => ({ sha256, line })) });
const branch = (sha256, index, work, status, edgeCount) => ({ work, status, edgeCount, locator: { sha256, pointer: `/3/${index}` } });

test('original: count directed citations and typed projections with exact frozen locators', () => {
  const r = deriveCitationReceipt(originalHold, originalHoldPin, originalExport, originalExportPin);
  const ac = edge(originalExportPin, 'A', 'C', 2, 5);
  const ad = edge(originalExportPin, 'A', 'D', 4);
  const bc = edge(originalExportPin, 'B', 'C', 3);
  assert.deepEqual(r.pins, { holdSha256: originalHoldPin, exportSha256: originalExportPin });
  assert.equal(r.directedEdgeCount, 3);
  assert.deepEqual(r.citations, [ac, ad, bc].map(item => ({ ...item, status: 'held' })));
  assert.deepEqual(r.coCitation, [{ works: ['C', 'D'], weight: 1, via: ['A'], witnesses: [{ work: 'A', edges: [ac, ad] }] }]);
  assert.deepEqual(r.bibliographicCoupling, [{ works: ['A', 'B'], weight: 1, via: ['C'], witnesses: [{ work: 'C', edges: [ac, bc] }] }]);
  assert.deepEqual(r.coverage, { status: 'partial', branches: [
    branch(originalHoldPin, 0, 'A', 'complete', 2), branch(originalHoldPin, 1, 'B', 'complete', 1),
    branch(originalHoldPin, 2, 'C', 'complete', 0), branch(originalHoldPin, 3, 'D', 'unavailable', null),
  ] });
  assert.equal(r.scientificSupport, 'not-assessed');
});

test('original rejection: refuse export byte drift and repinned invalid endpoints', () => {
  const drift = Buffer.from(originalExport.toString().replaceAll('\n', '\r\n'));
  assert.throws(() => deriveCitationReceipt(originalHold, originalHoldPin, drift, originalExportPin), /export: SHA-256 mismatch/);
  for (const invalid of ['A\tX\n', 'A\tA\n', 'A\tC\textra\n']) {
    const changed = Buffer.concat([originalExport, Buffer.from(invalid)]);
    assert.throws(() => deriveCitationReceipt(originalHold, originalHoldPin, changed, pin(changed)), /invalid directed edge at line 6/);
  }
});

test('consolidated: fold reordered rows without losing locators or treating unavailable as empty', () => {
  const r = deriveCitationReceipt(consolidatedHold, consolidatedHoldPin, consolidatedExport, consolidatedExportPin);
  const ac = edge(consolidatedExportPin, 'A', 'C', 3, 4);
  const ad = edge(consolidatedExportPin, 'A', 'D', 5);
  const bc = edge(consolidatedExportPin, 'B', 'C', 2);
  assert.deepEqual(r.pins, { holdSha256: consolidatedHoldPin, exportSha256: consolidatedExportPin });
  assert.equal(r.directedEdgeCount, 3);
  assert.deepEqual(r.citations, [ac, ad, bc].map(item => ({ ...item, status: 'held' })));
  assert.deepEqual(r.coCitation, [{ works: ['C', 'D'], weight: 1, via: ['A'], witnesses: [{ work: 'A', edges: [ac, ad] }] }]);
  assert.deepEqual(r.bibliographicCoupling, [{ works: ['A', 'B'], weight: 1, via: ['C'], witnesses: [{ work: 'C', edges: [ac, bc] }] }]);
  assert.deepEqual(r.coverage, { status: 'partial', branches: [
    branch(consolidatedHoldPin, 2, 'A', 'complete', 2), branch(consolidatedHoldPin, 3, 'B', 'complete', 1),
    branch(consolidatedHoldPin, 1, 'C', 'complete', 0), branch(consolidatedHoldPin, 0, 'D', 'unavailable', null),
  ] });
  assert.equal(r.scientificSupport, 'not-assessed');
});

test('consolidated rejection: coverage requires pinned branch declarations with no gaps or duplicate works', () => {
  const changed = Buffer.from(consolidatedHold.toString().replace('unavailable', 'complete'));
  assert.throws(() => deriveCitationReceipt(changed, consolidatedHoldPin, consolidatedExport, consolidatedExportPin), /hold: SHA-256 mismatch/);
  const missing = Buffer.from(consolidatedHold.toString().replace('["D","unavailable"],', ''));
  assert.throws(() => deriveCitationReceipt(missing, pin(missing), consolidatedExport, consolidatedExportPin), /one branch per work/);
  const duplicate = Buffer.from(consolidatedHold.toString().replace('["D","unavailable"]', '["C","unavailable"]'));
  assert.throws(() => deriveCitationReceipt(duplicate, pin(duplicate), consolidatedExport, consolidatedExportPin), /invalid branch at \/3\/1/);
  const invalid = Buffer.from(consolidatedHold.toString().replace('unavailable', 'empty'));
  assert.throws(() => deriveCitationReceipt(invalid, pin(invalid), consolidatedExport, consolidatedExportPin), /invalid branch at \/3\/0/);
});

test('direction and coverage are independent even when an unavailable branch has a held edge', () => {
  const refs = Buffer.concat([originalExport, Buffer.from('C\tA\nD\tB\n')]);
  const digest = pin(refs);
  const r = deriveCitationReceipt(originalHold, originalHoldPin, refs, digest);
  assert.equal(r.directedEdgeCount, 5);
  assert.deepEqual(r.citations.slice(-2), [edge(digest, 'C', 'A', 6), edge(digest, 'D', 'B', 7)]
    .map(item => ({ ...item, status: 'held' })));
  assert.equal(r.coverage.status, 'partial');
  assert.deepEqual(r.coverage.branches.at(-1), branch(originalHoldPin, 3, 'D', 'unavailable', null));
});

test('reject oversized bytes and more than 256 physical rows, even when repeated', () => {
  const oversized = Buffer.alloc(16 * 1024 + 1);
  assert.throws(() => deriveCitationReceipt(originalHold, originalHoldPin, oversized, pin(oversized)), /at most 16384 bytes/);
  const rows = Buffer.from('citing\tcited\n' + 'A\tC\n'.repeat(257));
  assert.throws(() => deriveCitationReceipt(originalHold, originalHoldPin, rows, pin(rows)), /invalid TSV header or row count/);
});
