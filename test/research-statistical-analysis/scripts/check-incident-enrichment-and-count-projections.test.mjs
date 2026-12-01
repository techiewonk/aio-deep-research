import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  annotationReceipt, contrastReceipt, incidentReceipt, projectionManifests, readFixture, verifyProjectionManifests,
} from '../../../skills/research-statistical-analysis/scripts/check-incident-enrichment-and-count-projections.mjs';

const forward = ['variant', 'baseline'];
const reverse = ['baseline', 'variant'];
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const aliasGroups = fixture => ({ ...fixture, metadata: fixture.metadata.map((row, i) => ({
  ...row, group: i < 4 ? 'baseline' : 'variant',
})) });

// These tests isolate the original and consolidated metadata assertions; they do not qualify native outputs.
test('S-dc011f6361ceeaef original: descriptive incident flag and pending review handoff', () => {
  const { incident } = readFixture();
  const result = incidentReceipt(incident);
  assert.deepEqual([result.stage, result.cells, result.caseCount, result.descriptiveFlag], [
    'after-fictional-release', [[3, 1], [1, 3]], 8, 'flag',
  ]);
  assert.deepEqual(result.ledger.find(({ id }) => id === 'case-a'), {
    id: 'case-a', device: 'desk-a', event: 'feed', locators: ['report-01', 'report-09'],
  });
  assert.deepEqual(result.missingExposure, ['desk-b']);
  assert.equal(result.pooledReportRate, null);
  assert.deepEqual(result.interpretation, { status: 'held', handoff: 'qualified-review', reviewCompleted: false });
  assert.throws(() => incidentReceipt({ ...incident, reports: incident.reports.map(r =>
    r.locator === 'report-09' ? { ...r, code: 'display' } : r) }), /Conflicting follow-up/);
});

test('S-dc011f6361ceeaef consolidated: deduplication and denominator gating are separate', () => {
  const { incident } = readFixture();
  const followUp = { id: 'case-e', locator: 'report-10', device: 'desk-b', code: 'feed' };
  const reports = [...incident.reports, followUp];
  const result = incidentReceipt({ ...incident, reports, exposureByDevice: { 'desk-b': 50 } });
  assert.equal(result.caseCount, 8);
  assert.equal(result.ledger.filter(r => r.id === 'case-e').length, 1);
  assert.deepEqual(result.ledger.find(r => r.id === 'case-e').locators, ['report-05', 'report-10']);
  assert.deepEqual(result.missingExposure, ['desk-a']);
  assert.equal(result.pooledReportRate, null);
  assert.equal(incidentReceipt({ ...incident, reports, exposureByDevice: { 'desk-a': 50, 'desk-b': 50 } })
    .pooledReportRate, 8 / 100);
  assert.equal(incidentReceipt({ ...incident, reports, exposureByDevice: { 'desk-a': 50, 'desk-b': 3 } })
    .pooledReportRate, null);
});

test('S-0ed6f963c9e58136 original: fixed background, two sets and pinned annotation revision', () => {
  const { annotation } = readFixture();
  const result = annotationReceipt(annotation);
  const library = { revision: 'annotation-r1', terms: { 'set-a': ['item-a', 'item-b', 'item-c'], 'set-b': ['item-a'] } };
  const background = { revision: 'background-r1', ids: ['item-a', 'item-b', 'item-c', 'item-d', 'item-e', 'item-f', 'item-g', 'item-h'] };
  assert.deepEqual(result.lineage.library, { revision: 'annotation-r1', sha256: sha(library) });
  assert.deepEqual(result.lineage.background, { revision: 'background-r1', sha256: sha(background) });
  assert.equal(result.eligibleBackgroundSize, 8);
  assert.equal(result.method.adjustment, 'Holm');
  assert.deepEqual(result.unmappedIds, ['input-x']);
  assert.deepEqual(result.table, [
    { pathway: 'set-a', eligiblePathwaySize: 3, overlapCount: 3, rawTail: [1, 56], rawP: 1 / 56, adjustedP: 2 / 56 },
    { pathway: 'set-b', eligiblePathwaySize: 1, overlapCount: 1, rawTail: [21, 56], rawP: 21 / 56, adjustedP: 21 / 56 },
  ]);
  const drift = annotationReceipt({ ...annotation, library: { ...library, terms: { ...library.terms, 'set-b': ['item-h'] } } });
  assert.notEqual(drift.familySha256, result.familySha256);
  assert.equal(drift.table[1].overlapCount, 0);
  assert.equal(drift.table[1].adjustedP, 1);
});

test('S-0ed6f963c9e58136 consolidated: both adjusted rows and the unresolved ID survive reordering', () => {
  const { annotation } = readFixture();
  const reordered = { ...annotation, library: { ...annotation.library, terms: {
    'set-b': annotation.library.terms['set-b'], 'set-a': annotation.library.terms['set-a'],
  } } };
  const result = annotationReceipt(reordered);
  assert.equal(result.status, 'computed');
  assert.deepEqual(result.table.map(r => [r.pathway, r.overlapCount, r.adjustedP]), [
    ['set-b', 1, 3 / 8], ['set-a', 3, 1 / 28],
  ]);
  assert.deepEqual(result.unmappedIds, ['input-x']);
});

test('0199bbf4 original: unmatched sample rejects before either projection is accepted', () => {
  const { contrast } = readFixture();
  const unmatched = { ...contrast, metadata: contrast.metadata.map((row, i) => i === 3 ? { ...row, id: 'missing-sample' } : row) };
  assert.throws(() => contrastReceipt(unmatched, forward), /Sample order mismatch/);
  const receipt = contrastReceipt(contrast, forward);
  const projections = projectionManifests(receipt);
  assert.deepEqual(projections.map(p => [p.kind, p.rows.map(r => r.id)]), [
    ['volcano', ['counter-a', 'counter-b']], ['heatmap', ['counter-a']],
  ]);
  assert.deepEqual(projections.map(p => p.sourceTableSha256), [sha(receipt.full), sha(receipt.filtered)]);
  verifyProjectionManifests(receipt, projections);
  const wrongRow = structuredClone(projections);
  wrongRow[1].rows[0].id = 'counter-b'; // In the full table but not the filtered one.
  assert.throws(() => verifyProjectionManifests(receipt, wrongRow), /exact contrast output/);
});

test('33517cfa original: alias rejects and signed counter effects use both rows for adjustment', () => {
  const { contrast } = readFixture();
  assert.throws(() => contrastReceipt(aliasGroups(contrast), forward), /Aliased or unsupported group\/batch design/);
  const result = contrastReceipt(contrast, forward);
  assert.deepEqual(result.adjustmentFamily, { method: 'Holm', rowIds: ['counter-a', 'counter-b'] });
  // Four positive signs yield 2/16; the balanced sign row yields 1. Holm uses both before any filtering.
  assert.deepEqual(result.full, [
    { id: 'counter-a', p: 0.125, adjustedP: 0.25, effect: 2 },
    { id: 'counter-b', p: 1, adjustedP: 1, effect: 0.25 },
  ]);
  assert.deepEqual(result.filtered, [{ id: 'counter-a', p: 0.125, adjustedP: 0.25, effect: 2 }]);
});

for (const key of ['0199bbf4', '33517cfa']) {
  test(`${key} consolidated: reject aliasing and bind reversed projections to the signed adjusted output`, () => {
    const { contrast } = readFixture();
    assert.throws(() => contrastReceipt(aliasGroups(contrast), reverse), /Aliased/);
    const [left, right] = [forward, reverse].map(direction => contrastReceipt(contrast, direction));
    assert.equal(left.dataSha256, right.dataSha256);
    assert.notEqual(left.contrast.id, right.contrast.id);
    assert.deepEqual(right.full, left.full.map(row => ({ ...row, effect: -row.effect })));
    const manifests = projectionManifests(right);
    assert.deepEqual(manifests.map(p => p.rows), [
      [{ id: 'counter-a', adjustedP: 0.25, effect: -2 }, { id: 'counter-b', adjustedP: 1, effect: -0.25 }],
      [{ id: 'counter-a', adjustedP: 0.25, effect: -2 }],
    ]);
    for (const manifest of manifests) {
      assert.equal(manifest.contrastId, right.contrast.id);
      assert.equal(manifest.adjustedOutputSha256, sha(right.full));
    }
    verifyProjectionManifests(right, manifests);
    assert.throws(() => verifyProjectionManifests(left, manifests), /exact contrast output/);
    const staleValue = structuredClone(manifests);
    staleValue[0].rows[0].adjustedP = 0.125;
    assert.throws(() => verifyProjectionManifests(right, staleValue), /exact contrast output/);
  });
}
