import assert from 'node:assert/strict';
import test from 'node:test';
import {
  angular, projected, digest, projectPoints, areas, roundTripReceipt, overlay, datedOverlay, mapInput,
  normalizeMeasurement, exactReplicate, pricePanel, archiveReceipt, nestedCheckpoint, groupDenominator,
  annotationCrosswalk,
} from '../../../skills/research-data-preparation/scripts/check-projected-overlay-and-data-comparability.mjs';

const rect = (id, x0, x1, y0 = 0, y1 = 100) => ({ id, ring: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] });
const grid = { crs: projected, rows: [rect('west', 0, 100), rect('east', 100, 200)] };
const bow = { id: 'bow', ring: [[0, 0], [100, 100], [0, 100], [100, 0], [0, 0]] };
const degrees = { crs: angular, rows: [{ id: 'inside', xy: [0.05, 0.05] }, { id: 'shared', xy: [0.1, 0.05] }] };
const meters = { crs: projected, rows: [{ id: 'outside', xy: [250, 50] }] };
const expectedPoints = [[50, 50], [100, 50]];
const points = () => ({ crs: projected, rows: [...projectPoints(degrees).rows, ...projectPoints(meters).rows] });
const dispositions = (layer, predicate) => overlay(layer, grid, predicate)
  .map(({ id, matches, boundary, disposition }) => [id, matches, boundary, disposition]);

test('projected overlay accounts for border multiplicity and rejects an invalid polygon', () => {
  assert.deepEqual(dispositions(points(), 'within'), [
    ['inside', ['west'], [], 'matched'], ['shared', [], ['west', 'east'], 'border'], ['outside', [], [], 'unmatched'],
  ]);
  assert.deepEqual(dispositions(points(), 'intersects'), [
    ['inside', ['west'], [], 'matched'], ['shared', ['west', 'east'], ['west', 'east'], 'border'], ['outside', [], [], 'unmatched'],
  ]);
  assert.ok(overlay(points(), grid, 'intersects').every(row => row.predicate === 'intersects'));
  assert.throws(() => overlay(points(), { ...grid, rows: [...grid.rows, bow] }, 'within'), /invalid rectangle/);
  assert.throws(() => overlay(points(), grid), /predicate/);
});

test('declared coordinate transform changes numbers; metadata relabel does not', () => {
  assert.throws(() => projectPoints({ rows: degrees.rows }), /missing CRS/);
  assert.throws(() => overlay(degrees, grid, 'within'), /explicit transformation/);
  const verifyPinnedXY = layer => assert.deepEqual(layer.rows.map(row => row.xy), expectedPoints);
  assert.throws(() => verifyPinnedXY({ ...degrees, crs: projected }), { name: 'AssertionError' });
  const transformed = projectPoints(degrees);
  assert.equal(transformed.inputCRS, angular);
  assert.equal(transformed.crs, projected);
  verifyPinnedXY(transformed);
  assert.deepEqual(degrees.rows.map(row => row.xy), [[0.05, 0.05], [0.1, 0.05]]);
  assert.deepEqual(projectPoints(meters).rows, meters.rows);
});

test('projected overlay survives reimport; missing CRS, invalid geometry and changed area or IDs do not', () => {
  assert.throws(() => areas({ ...grid, crs: angular }), /area requires projected units/);
  assert.deepEqual(areas(grid), [{ id: 'west', areaM2: 10000 }, { id: 'east', areaM2: 10000 }]);
  const reimported = roundTripReceipt(grid, JSON.stringify(grid), 0.0001);
  assert.equal(reimported.crs, projected);
  assert.deepEqual(overlay(points(), reimported, 'intersects'), overlay(points(), grid, 'intersects'));
  assert.throws(() => roundTripReceipt(grid, JSON.stringify({ rows: grid.rows }), 0), /missing CRS/);
  assert.throws(() => roundTripReceipt(grid, JSON.stringify({ ...grid, rows: [grid.rows[0], bow] }), 0), /invalid rectangle/);
  assert.throws(() => roundTripReceipt(grid, JSON.stringify({ ...grid, rows: [grid.rows[0], rect('east', 100, 201)] }), 0.0001), /area changed/);
  assert.throws(() => roundTripReceipt(grid, JSON.stringify({ ...grid, rows: [grid.rows[0], rect('other', 100, 200)] }), 0), /identity changed/);
});

test('dated overlay keeps point, cell and date keys and rejects incompatible slice metadata', () => {
  const slices = ['2030-01-01', '2030-01-02'].map((date, i) => ({
    crs: projected, date, timeUnit: 'day', gridId: 'classroom-v1', rows: [rect(`cell-${i}`, 0, 100)],
  }));
  const input = { crs: projected, timeUnit: 'day', gridId: 'classroom-v1',
    rows: slices.map(({ date }, i) => ({ id: `point-${i}`, xy: [50, 50], date })) };
  assert.deepEqual(datedOverlay(input, slices), [
    { pointId: 'point-0', cellId: 'cell-0', date: '2030-01-01', gridId: 'classroom-v1', disposition: 'matched' },
    { pointId: 'point-1', cellId: 'cell-1', date: '2030-01-02', gridId: 'classroom-v1', disposition: 'matched' },
  ]);
  assert.throws(() => datedOverlay(input, [{ ...slices[0], crs: angular }, slices[1]]), /wrong slice CRS/);
  assert.throws(() => datedOverlay(input, [{ ...slices[0], timeUnit: 'month' }, slices[1]]), /unmatched time unit/);
  assert.throws(() => datedOverlay(input, [{ ...slices[0], gridId: 'other-grid' }, slices[1]]), /unmatched grid ID/);
  assert.throws(() => datedOverlay(input, slices.slice(0, 1)), /uncovered date/);
});

test('a map specification binds exact projected rows and exposes same-sign neighboring residuals', () => {
  const gridSites = { crs: projected, rows: [
    { id: 'A', xy: [0, 0], residual: 2 }, { id: 'B', xy: [1, 0], residual: 1 },
    { id: 'C', xy: [20, 0], residual: -1 }, { id: 'D', xy: [21, 0], residual: -2 },
  ] };
  const result = mapInput(gridSites, 2);
  assert.equal(result.mapSpec.rowsSha256, digest(gridSites.rows));
  assert.equal(result.mapSpec.crs, projected);
  assert.deepEqual(result.neighbors, [{ ids: ['A', 'B'], sameSign: true }, { ids: ['C', 'D'], sameSign: true }]);
  const modified = structuredClone(gridSites);
  modified.rows[0].residual = -2;
  assert.notEqual(mapInput(modified, 2).mapSpec.rowsSha256, result.mapSpec.rowsSha256);
  assert.equal(mapInput(modified, 2).neighbors[0].sameSign, false);
  assert.throws(() => mapInput({ rows: gridSites.rows }, 2), /pin projected neighborhood/);
});

test('equivalent normalized magnitudes retain qualifiers and conditions', () => {
  const exact = normalizeMeasurement({ id: 'desk-a', measure: 'width', value: 100, unit: 'cm', relation: '=', condition: 'extended' });
  const lower = normalizeMeasurement({ ...exact, id: 'desk-b', value: 1, unit: 'm', relation: '>=' });
  const other = normalizeMeasurement({ ...exact, id: 'desk-c', value: 1, unit: 'm', condition: 'folded' });
  assert.deepEqual(exact.normalized, { value: 1, unit: 'm', relation: '=' });
  assert.deepEqual(lower.normalized, { value: 1, unit: 'm', relation: '>=' });
  assert.deepEqual([exact.value, exact.unit, exact.condition, other.condition], [100, 'cm', 'extended', 'folded']);
  assert.equal(exactReplicate(exact, lower), 'not-exact');
  assert.equal(exactReplicate(exact, other), 'unlike-or-unknown-condition');
  assert.equal(exactReplicate(exact, { ...other, condition: 'extended' }), 'poolable');
});

test('invented monthly prices normalize the denominator while preserving the unavailable period', () => {
  const months = ['2030-01', '2030-02', '2030-03'];
  const quotes = [
    { id: months[0], value: 20, unit: 'credits/pack', itemsPerPack: 10, status: 'observed' },
    { id: months[2], value: 27, unit: 'credits/pack', itemsPerPack: 9, status: 'observed' },
  ];
  const [first, missing, last] = pricePanel(months, quotes);
  assert.equal(first.comparisonUnit, 'credits/item');
  assert.equal(last.comparisonUnit, first.comparisonUnit);
  assert.deepEqual([first.perItem, last.perItem, last.perItem - first.perItem], [2, 3, 1]);
  assert.deepEqual(missing, { id: '2030-02', value: null, status: 'unavailable' });
  assert.throws(() => pricePanel(months, [{ ...quotes[0], itemsPerPack: null }]), /unknown price basis/);
});

test('archive receipt does not conflate suppression and zero', () => {
  const suppressed = { period: '2030-01', unit: 'kits', released: '2030-02-01', status: 'suppressed', value: null, reason: 'not reported' };
  const zero = { period: '2030-02', unit: 'kits', released: '2030-03-01', status: 'observed', value: 0 };
  assert.deepEqual(archiveReceipt([suppressed, zero]), [suppressed, zero]);
  assert.throws(() => archiveReceipt([{ ...suppressed, value: 0 }]), /invalid archived observation/);
});

const raw = [
  { id: 'r1', counts: [1, 0] }, { id: 'r2', counts: [3, 1] }, { id: 'r3', counts: [4, 1] },
  { id: 'r4', counts: [0, 1] }, { id: 'r5', counts: [5, 2] },
];
const meta = [
  { id: 'r1', group: 'A', batch: 'red' }, { id: 'r2', group: 'A', batch: 'red' }, { id: 'r3', group: 'A', batch: 'red' },
  { id: 'r4', group: 'B', batch: 'blue' }, { id: 'r5', group: 'B', batch: 'blue' },
];
const options = { threshold: 3, split: 5, seed: 42 };

test('checkpoint retains exact raw values and flags a seeded threshold sensitivity by ID', () => {
  const before = nestedCheckpoint(raw, meta, options);
  const after = nestedCheckpoint(raw, meta, { ...options, split: 6 });
  assert.deepEqual(before.raw, raw);
  assert.notEqual(before.raw[0].counts, raw[0].counts);
  assert.deepEqual(after.raw, before.raw);
  assert.equal(before.rawSha256, digest(raw));
  assert.equal(after.rawSha256, before.rawSha256);
  assert.deepEqual(before.dispositions.filter(row => !row.kept).map(row => row.id), ['r1', 'r4']);
  assert.deepEqual(before.excludedByBatch, { red: 1, blue: 1 });
  assert.deepEqual(before.dispositions.map(row => [row.id, row.cluster]), [
    ['r1', null], ['r2', 'low'], ['r3', 'high'], ['r4', null], ['r5', 'high'],
  ]);
  const prior = new Map(before.dispositions.map(row => [row.id, row.cluster]));
  assert.deepEqual(after.dispositions.filter(row => row.cluster !== prior.get(row.id)).map(row => row.id), ['r3']);
  assert.equal(after.seed, before.seed);
});

test('metadata order is harmless for keyed joins, but position-attached labels and row denominators fail', () => {
  const baseline = nestedCheckpoint(raw, meta, options);
  const reordered = [...meta].reverse();
  assert.deepEqual(nestedCheckpoint(raw, reordered, options), baseline);
  const misjoined = nestedCheckpoint(raw, reordered.map((row, i) => ({ ...row, id: raw[i].id })), options);
  assert.throws(() => groupDenominator(misjoined, meta, 'group'), /label alignment mismatch/);
  assert.throws(() => groupDenominator(baseline, meta, 'row'), /group-level denominator required/);
  assert.equal(groupDenominator(baseline, meta, 'group'), 2);
});

test('versioned lesson aliases retain all candidates and flag invalid page intervals', () => {
  const records = [
    { alias: 'intro', catalog: 'school-A', id: 'A:7', release: 'edition-2', start: 1, end: 10 },
    { alias: 'intro', catalog: 'school-B', id: 'B:9', release: 'edition-3', start: 8, end: 11 },
  ];
  const ambiguous = annotationCrosswalk(records, { alias: 'intro', length: 10 });
  assert.equal(ambiguous.candidateState, 'multiple');
  assert.deepEqual(ambiguous.rows, [
    { ...records[0], intervalStatus: 'in-range' }, { ...records[1], intervalStatus: 'out-of-range' },
  ]);
  const qualified = annotationCrosswalk(records, { alias: 'intro', catalog: 'school-B', length: 10 });
  assert.equal(qualified.candidateState, 'one');
  assert.deepEqual(qualified.rows.map(({ id, release }) => [id, release]), [['B:9', 'edition-3']]);
});
