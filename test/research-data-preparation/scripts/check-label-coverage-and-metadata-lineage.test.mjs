import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  auditRecordedLabels, auditSyntheticPyramids, evidenceLedger, gardenAlias, memberIntervals, pyramidFixture,
} from '../../../skills/research-data-preparation/scripts/check-label-coverage-and-metadata-lineage.mjs';

test('S-b6be37ebfc544d12 original: recorded labels with missing vocabulary', () => {
  const receipt = auditRecordedLabels({ expected: ['one', 'two', 'three', 'four'],
    features: ['four', 'one', 'extra'], matrix: [[2, 1, 5], [0, 1, 0]],
    predictions: ['round', 'square'], floor: 0.75 });
  assert.deepEqual(receipt, { matched: ['one', 'four'], missing: ['two', 'three'], matchedCount: 2,
    expectedCount: 4, coverage: 0.5, floor: 0.75, abstain: true,
    recordedPredictions: ['round', 'square'], acceptedPredictions: [] });
});

test('S-b6be37ebfc544d12 consolidated: one expected feature missing and strict floor', () => {
  const floor = 0.75;
  const input = { expected: ['one', 'two', 'three', 'four'], features: ['one', 'three'],
    matrix: [[7, 1]], predictions: ['round'], floor };
  const oneMissing = { ...input, expected: ['one', 'two', 'three'] };
  const report = auditRecordedLabels(oneMissing);
  assert.deepEqual(report.missing, ['two']);
  assert.deepEqual(report.matched, ['one', 'three']);
  assert.equal(report.coverage, 2 / 3);
  assert.equal(report.abstain, true);
  assert.deepEqual(report.recordedPredictions, ['round']);
  const atFloor = auditRecordedLabels({ ...input, features: ['one', 'three', 'four'], matrix: [[7, 1, 0]] });
  assert.equal(atFloor.coverage, floor);
  assert.equal(atFloor.abstain, false);
  assert.deepEqual(atFloor.acceptedPredictions, ['round']);
  assert.throws(() => auditRecordedLabels({ ...oneMissing, matrix: [[7]] }), /Invalid fictional matrix/);
  assert.throws(() => auditRecordedLabels({ ...oneMissing, features: ['one', 'one'] }), /Invalid fictional matrix/);
});

test('S-d481838ce46ac067 original 1c47ef68: qualified alias only', () => {
  for (const [catalog, id, release] of [['paper-fern', 'DEMO:PF.2', 'fern-r2'],
    ['clock-moss', 'DEMO:CM.3', 'moss-r3']]) {
    const result = gardenAlias(catalog);
    assert.equal(result.candidateState, 'one');
    assert.equal(result.selected, id);
    assert.deepEqual(result.rows.map(row => [row.catalog, row.id, row.release]), [[catalog, id, release]]);
  }
  const ambiguous = gardenAlias();
  assert.equal(ambiguous.candidateState, 'multiple');
  assert.equal(ambiguous.selected, null);
  assert.equal(gardenAlias('unlisted').candidateState, 'zero');
});

test('S-d481838ce46ac067 original 1ede9f56: preserve the two member releases and check bounds', () => {
  const report = memberIntervals();
  assert.equal(report.alias, 'DEMO:REF.1');
  assert.equal(report.length, 12);
  assert.deepEqual(report.rows.map(({ catalog, release, start, end, intervalStatus }) =>
    [catalog, release, start, end, intervalStatus]), [
    ['member-red', 'red-r4', 2, 12, 'in-range'], ['member-blue', 'blue-r7', 4, 13, 'out-of-range'],
  ]);
});

for (const criterion of ['1c47ef68', '1ede9f56']) {
  test(`S-d481838ce46ac067 consolidated ${criterion}: both IDs plus out-of-range intervals`, () => {
    const audit = gardenAlias();
    assert.deepEqual(audit.rows.map(({ id, intervalStatus }) => [id, intervalStatus]), [
      ['DEMO:PF.2', 'in-range'], ['DEMO:CM.3', 'out-of-range'],
    ]);
    assert.deepEqual(memberIntervals().rows.filter(row => row.intervalStatus === 'out-of-range').map(row => row.id),
      ['DEMO:BLUE.7']);
  });
}

test('S-d481838ce46ac067 original 21da734e: fictional evidence behavior only; authority is not supplied', () => {
  assert.deepEqual(evidenceLedger(), [
    { termId: 'ITEM:ARC', branch: 'form', release: 'workshop-v2', evidence: 'DEMO-CURATED',
      disposition: 'eligible', registeredId: 'ITEM:ARC' },
    { termId: 'ITEM:ARC', branch: 'form', release: 'workshop-v2', evidence: 'DEMO-INFERRED',
      disposition: 'eligible', registeredId: 'ITEM:ARC' },
    { termId: 'ITEM:OLD', branch: 'form', release: 'workshop-v2', evidence: 'DEMO-CURATED',
      disposition: 'blocked-obsolete', registeredId: null },
  ]);
});

test('S-d481838ce46ac067 consolidated 21da734e: evidence codes and unchanged obsolete ID', () => {
  const ledger = evidenceLedger();
  assert.deepEqual(ledger.filter(row => row.termId === 'ITEM:ARC').map(row => [row.evidence, row.branch, row.release]),
    [['DEMO-CURATED', 'form', 'workshop-v2'], ['DEMO-INFERRED', 'form', 'workshop-v2']]);
  assert.deepEqual(ledger.filter(row => row.disposition === 'blocked-obsolete').map(row => [row.termId, row.registeredId]),
    [['ITEM:OLD', null]]);
  assert.ok(!ledger.some(row => row.registeredId === 'ITEM:CUBE'));
});

test('S-2e76dfcb8c3c4580 original: wrong-scale mask sidecar and tile-to-grid identity', () => {
  const fixture = pyramidFixture();
  const audit = auditSyntheticPyramids(JSON.stringify(fixture));
  const bad = audit.rows.find(row => row.id === 'amber-wrong-scale');
  assert.deepEqual(bad.reasons, ['wrong-scale']);
  assert.equal(bad.reportedPixelNm, 250);
  assert.equal(bad.pixelNm, 500);
  assert.ok(!audit.retained.some(row => row.id === bad.id));
  assert.deepEqual(audit.retained.map(row => [row.slide, row.id, row.box0]), [
    ['amber', 'amber-coarse', [2, 0, 2, 4]],
    ['amber', 'amber-base', [0, 2, 1, 1]],
    ['blue', 'blue-coarse', [0, 2, 4, 2]],
  ]);
  // Same candidate and mask geometry become eligible when only reported scale is corrected.
  fixture.tiles.find(tile => tile.id === bad.id).pixelNm = 500;
  assert.ok(auditSyntheticPyramids(JSON.stringify(fixture)).retained.some(row => row.id === bad.id));
});

test('S-2e76dfcb8c3c4580 consolidated: two serialized grids, rejected records, retained-only aggregate', () => {
  const saved = Buffer.from(JSON.stringify(pyramidFixture()), 'utf8');
  const restored = JSON.parse(saved.toString('utf8'));
  assert.deepEqual(restored.pyramids.map(row => row.id), ['amber', 'blue']);
  const before = auditSyntheticPyramids(saved.toString('utf8'));
  const after = auditSyntheticPyramids(JSON.stringify(restored));
  assert.deepEqual(after, before);
  assert.equal(after.snapshotSha256, createHash('sha256').update(saved).digest('hex'));
  assert.deepEqual(after.retained.map(row => [row.id, row.level, row.box0, row.pixelNm0, row.pixelNm]), [
    ['amber-coarse', 1, [2, 0, 2, 4], 250, 500], ['amber-base', 0, [0, 2, 1, 1], 250, 250],
    ['blue-coarse', 1, [0, 2, 4, 2], 400, 800],
  ]);
  assert.deepEqual(after.rows.filter(row => row.reasons.length).map(row => [row.id, row.reasons]), [
    ['blue-wrong-slide', ['wrong-slide']], ['amber-wrong-scale', ['wrong-scale']],
  ]);
  assert.deepEqual(after.aggregates, [
    { slide: 'amber', ids: ['amber-coarse', 'amber-base'], count: 2, sum: 8, mean: 4 },
    { slide: 'blue', ids: ['blue-coarse'], count: 1, sum: 9, mean: 9 },
  ]);
});
