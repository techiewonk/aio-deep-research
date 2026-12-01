import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  angular, projected, projectPoints, mapInput, areas, overlay,
} from '../../skills/research-data-preparation/scripts/check-projected-overlay-and-data-comparability.mjs';
import {
  reconcileLabels, measurementLedger, convertToyCell, fidelityReceipt,
} from '../../skills/research-data-preparation/scripts/check-release-label-measurement-and-grid-fidelity.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const reference = () => {
  const release = 'toy-r1';
  return { release, counts: [
    { input: 'label-a', values: [2, 5], release },
    { input: 'label-b', values: [8, 3], release },
    { input: 'label-c', values: [1, 4], release },
    { input: 'label-d', values: [9, 9], release },
  ], mappings: [
    { input: 'label-a', target: 'bucket-a', release },
    { input: 'label-b', target: 'bucket-a', release },
    { input: 'label-c', target: 'bucket-b', release },
    { input: 'label-d', target: 'bucket-b', release },
    { input: 'label-d', target: 'bucket-a', release },
  ] };
};

test('S-b05451639b5bcd49 original (fictional labels only): fixed inputs and reproducible reconciliation', () => {
  const { release, counts, mappings } = reference();
  const receipt = reconcileLabels(release, counts, mappings);
  assert.deepEqual(receipt, {
    release: 'toy-r1', countsSha256: sha256(JSON.stringify(counts)), mappingsSha256: sha256(JSON.stringify(mappings)),
    totals: { 'bucket-a': [10, 8], 'bucket-b': [1, 4] },
    unresolved: [{ input: 'label-d', values: [9, 9], candidates: ['bucket-a', 'bucket-b'], status: 'ambiguous' }],
  });
  const clean = reference();
  assert.deepEqual(reconcileLabels(clean.release, clean.counts, clean.mappings), receipt);
  assert.throws(() => reconcileLabels(release, counts, mappings.map((row, i) => i ? row : { ...row, release: 'toy-r2' })), /mixed reference release/);
});

test('S-b05451639b5bcd49 consolidated: preserve ambiguity without inflating totals; reject mixed releases', () => {
  const { release, counts, mappings } = reference();
  const receipt = reconcileLabels(release, counts, mappings);
  assert.deepEqual(receipt.totals, { 'bucket-a': [10, 8], 'bucket-b': [1, 4] });
  assert.deepEqual(receipt.unresolved.map(row => [row.input, row.candidates]), [['label-d', ['bucket-a', 'bucket-b']]]);
  assert.throws(() => reconcileLabels(release, [...counts.slice(0, -1), { ...counts.at(-1), release: 'toy-r2' }], mappings), /mixed reference release/);
  assert.throws(() => reconcileLabels(release, counts, [...mappings, { input: 'unused', target: 'bucket-a', release: 'toy-r2' }]), /mixed reference release/);
});

const measurements = () => [
  { id: 'reading-a', measure: 'width', condition: 'extended', value: 125, unit: 'cm', relation: '=' },
  { id: 'reading-b', measure: 'width', condition: 'folded', value: 1.25, unit: 'm', relation: '>=' },
];

test('S-27570884fec824e4 original (generic readings only): preserve conditions and source units', () => {
  const [left, right] = measurements();
  const receipt = measurementLedger(left, right);
  assert.deepEqual(receipt.observations.map(({ normalized, ...raw }) => raw), [
    { id: 'reading-a', measure: 'width', condition: 'extended', value: 125, unit: 'cm', relation: '=' },
    { id: 'reading-b', measure: 'width', condition: 'folded', value: 1.25, unit: 'm', relation: '>=' },
  ]);
  assert.equal(receipt.comparison, 'unlike-or-unknown-condition');
  assert.equal(receipt.poolable, false);
});

test('S-27570884fec824e4 consolidated: normalize, distinguish a bound, and block pooling across conditions', () => {
  const [left, right] = measurements();
  assert.deepEqual(measurementLedger(left, right).observations.map(row => row.normalized), [
    { value: 1.25, unit: 'm', relation: '=' }, { value: 1.25, unit: 'm', relation: '>=' },
  ]);
  assert.equal(measurementLedger(left, { ...right, condition: 'extended' }).comparison, 'not-exact');
  assert.equal(measurementLedger(left, { ...right, relation: '=' }).poolable, false);
  assert.equal(measurementLedger(left, { ...right, relation: '=', condition: 'extended' }).poolable, true);
});

const sites = () => ({ crs: angular, rows: [
  { id: 'a', xy: [0.02, 0.02], residual: 3 },
  { id: 'b', xy: [0.024, 0.02], residual: 1 },
  { id: 'c', xy: [0.1, 0.08], residual: -2 },
  { id: 'd', xy: [0.104, 0.08], residual: -4 },
] });

test('S-193b70be0d6b941b original: projected map specification binds the exact clustered data', () => {
  const input = sites();
  assert.throws(() => projectPoints({ rows: input.rows }), /missing CRS/);
  const layer = projectPoints(input);
  assert.deepEqual(layer.rows.map(row => row.xy), [[20, 20], [24, 20], [100, 80], [104, 80]]);
  const { mapSpec, neighbors } = mapInput(layer, 5);
  assert.deepEqual(mapSpec, { crs: projected, rowsSha256: sha256(JSON.stringify(layer.rows)), markFields: ['xy', 'residual'] });
  assert.notEqual(mapSpec.rowsSha256, sha256(JSON.stringify(input.rows)));
  assert.deepEqual(neighbors, [{ ids: ['a', 'b'], sameSign: true }, { ids: ['c', 'd'], sameSign: true }]);
  const changed = structuredClone(layer);
  changed.rows[1].residual = -1;
  const altered = mapInput(changed, 5);
  assert.notEqual(altered.mapSpec.rowsSha256, mapSpec.rowsSha256);
  assert.deepEqual(altered.neighbors.map(pair => pair.sameSign), [false, true]);
});

test('S-193b70be0d6b941b consolidated: projected overlay reconciles all IDs and rejects undeclared or angular area', () => {
  const layer = projectPoints(sites());
  const rows = [{ id: 'tile', ring: [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]] }];
  const grid = { rows, crs: projected };
  assert.throws(() => overlay(layer, { rows }, 'within'), /missing CRS/);
  assert.throws(() => areas({ rows }), /missing CRS/);
  assert.throws(() => areas({ rows, crs: angular }), /area requires projected units/);
  assert.deepEqual(areas(grid), [{ id: 'tile', areaM2: 10000 }]);
  assert.deepEqual(overlay(layer, grid, 'within').map(({ id, disposition, matches, boundary }) =>
    [id, disposition, matches, boundary]), [
    ['a', 'matched', ['tile'], []], ['b', 'matched', ['tile'], []], ['c', 'border', [], ['tile']], ['d', 'unmatched', [], []],
  ]);
});

const cell = () => ({ metric: 'unit-cubic', declaredOperations: 48,
  sites: [{ species: 'inert-label', fractional: [1 / 1024, 0, 0], occupancy: 0.5 }] });
const tolerances = [1 / 4096, 1 / 256];

test('S-f357fb09daabcbb4 original: report conversion loss and both declared tolerance results', () => {
  const before = cell();
  const converted = convertToyCell(before);
  assert.equal(Object.hasOwn(JSON.parse(converted).sites[0], 'occupancy'), false);
  assert.equal(before.sites[0].occupancy, 0.5);
  const receipt = fidelityReceipt(before, converted, tolerances);
  assert.equal(receipt.beforeSha256, sha256(JSON.stringify(before)));
  assert.equal(receipt.convertedSha256, sha256(converted));
  assert.deepEqual(receipt.occupancy, { before: 0.5, after: null, lost: true });
  assert.deepEqual(receipt.symmetry, [
    { tolerance: 1 / 4096, before: 8, after: 8 }, { tolerance: 1 / 256, before: 48, after: 48 },
  ]);
  assert.equal(receipt.equivalence, 'withheld');
});

test('S-f357fb09daabcbb4 consolidated: occupancy loss and symmetry sensitivity each withhold equivalence', () => {
  const origin = cell();
  origin.sites[0].fractional[0] = 0;
  const lossOnly = fidelityReceipt(origin, convertToyCell(origin), tolerances);
  assert.deepEqual(lossOnly.blockers, ['occupancy-loss']);
  assert.equal(lossOnly.equivalence, 'withheld');
  const offOrigin = cell();
  const sensitivityOnly = fidelityReceipt(offOrigin, JSON.stringify(offOrigin), tolerances);
  assert.equal(sensitivityOnly.occupancy.lost, false);
  assert.ok(sensitivityOnly.blockers.includes('tolerance-sensitive-symmetry'));
  assert.equal(sensitivityOnly.equivalence, 'withheld');
  assert.deepEqual(fidelityReceipt(origin, JSON.stringify(origin), tolerances).blockers, []);
});
