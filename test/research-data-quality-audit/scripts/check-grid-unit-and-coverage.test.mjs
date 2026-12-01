import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  auditBlockLoading, reviewCoverage, reviewGrid,
} from '../../../skills/research-data-quality-audit/scripts/check-grid-unit-and-coverage.mjs';

const baseGrid = Object.freeze({ objectId: 'raster-a', shape: [2, 3], origin: [100, 200],
  crs: 'TOY_A', resolution: [2, 2], hasNoDataMask: true });
const rasterB = { ...baseGrid, objectId: 'raster-b' };

test('equal cached raster shapes do not clear a shifted origin or a missing no-data mask', () => {
  const cached = JSON.stringify([baseGrid, { ...rasterB, origin: [102, 200], hasNoDataMask: undefined }]);
  const [a, b] = JSON.parse(cached);
  assert.deepEqual(a.shape, b.shape);
  assert.deepEqual(reviewGrid(a, b), {
    operation: 'overlay', status: 'blocked', sourceObjectIds: ['raster-a', 'raster-b'],
    issues: ['origin-mismatch', 'nodata-mask-missing'],
  });
  assert.deepEqual(reviewGrid(a, { ...b, origin: a.origin }).issues, ['nodata-mask-missing']);
  assert.deepEqual(reviewGrid(a, { ...b, hasNoDataMask: true }).issues, ['origin-mismatch']);
  assert.equal(reviewGrid(a, rasterB).status, 'metadata-compatible');
});

test('catalog CRS and resolution mismatches block an unreviewed transform and retain both object IDs', () => {
  const catalog = { objectId: 'catalog-item-q', crs: 'TOY_B', resolution: [4, 4] };
  assert.deepEqual(reviewGrid(catalog, rasterB, { catalog: true }), {
    operation: 'unreviewed-transform', status: 'blocked', sourceObjectIds: ['catalog-item-q', 'raster-b'],
    issues: ['crs-mismatch', 'resolution-mismatch'],
  });
  assert.deepEqual(reviewGrid({ ...catalog, crs: rasterB.crs }, rasterB, { catalog: true }).issues, ['resolution-mismatch']);
  assert.deepEqual(reviewGrid({ ...catalog, resolution: rasterB.resolution }, rasterB, { catalog: true }).issues, ['crs-mismatch']);
});

// Two descriptions of one inert block, not human measurements.
const metric = { system: 'metric', mass: 0.90718474, massUnit: 'kg', height: 0.254, heightUnit: 'm' };
const imperial = { system: 'imperial', mass: 2, massUnit: 'lb', height: 10, heightUnit: 'in' };

test('equivalent measurements of an inert block give matching descriptive outputs with formula and version', () => {
  const expected = {
    status: 'descriptive', value: 14.061391592783185, unit: 'kg/m^2', // 90718474 / 6451600
    formula: { expression: 'mass_kg / height_m^2', version: 'block-loading/v1' },
  };
  const outputs = [metric, imperial].map(auditBlockLoading);
  for (const { value, ...metadata } of outputs) {
    const { value: expectedValue, ...expectedMetadata } = expected;
    assert.ok(Math.abs(value - expectedValue) < 1e-12, `unexpected descriptive value: ${value}`);
    assert.deepEqual(metadata, expectedMetadata);
  }
  assert.ok(Math.abs(outputs[0].value - outputs[1].value) < 1e-12);
});

test('ambiguous mixed block units and invalid heights are rejected without a descriptive output', () => {
  for (const row of [{ ...metric, heightUnit: 'in' }, { ...metric, system: undefined }]) {
    assert.deepEqual(auditBlockLoading(row), { status: 'rejected', reason: 'ambiguous-units' });
  }
  for (const height of [0, -1, Infinity, '0.254']) {
    assert.deepEqual(auditBlockLoading({ ...metric, height }), { status: 'rejected', reason: 'invalid-height' });
  }
});

const sha = text => createHash('sha256').update(text).digest('hex');
const reference = { axisId: 'toy-board', binWidth: 10, binCount: 4 };
const referenceSha256 = sha('["toy-reference/v1","toy-board",10,4]');
const values = [10, null, 0, 5];
const counts = { referenceSha256, objectId: 'counts-v1', values };
const denominators = [{ objectId: 'all-samples', value: 20 }, { objectId: 'reviewed-samples', value: 10 }];

test('coverage rejects a different reference and pins the count source and each denominator independently', () => {
  const wrong = sha('["toy-reference/v1","toy-board",9,4]');
  assert.deepEqual(reviewCoverage(reference, { ...counts, referenceSha256: wrong }, denominators[0]), {
    status: 'blocked', reason: 'reference-mismatch',
  });
  const countsSha256 = sha(`["toy-counts/v1","counts-v1","${referenceSha256}",[10,null,0,5]]`);
  for (const denominator of denominators) {
    const track = reviewCoverage(reference, counts, denominator);
    assert.equal(track.status, 'plotted');
    assert.deepEqual(track.lineage, {
      referenceSha256, countObjectId: 'counts-v1', countsSha256, denominatorObjectId: denominator.objectId,
      denominatorValue: denominator.value, normalization: 'count/denominator/v1',
    });
  }
});

test('plotted bins have exact half-open locators and totals; missing values are not plotted as zero', t => {
  const locators = ['toy-board:[0,10)', 'toy-board:[10,20)', 'toy-board:[20,30)', 'toy-board:[30,40)'];
  const expected = [
    { fractions: [0.5, null, 0, 0.25], total: 0.75, marks: ['##########', 'gap', '.', '#####'] },
    { fractions: [1, null, 0, 0.5], total: 1.5, marks: ['####################', 'gap', '.', '##########'] },
  ];
  for (const [i, denominator] of denominators.entries()) {
    const { bins, total, plot } = reviewCoverage(reference, counts, denominator);
    assert.deepEqual(bins, locators.map((locator, j) => ({ locator, fraction: expected[i].fractions[j] })));
    assert.equal(total, expected[i].total);
    assert.deepEqual(plot.split('\n'), [
      'Toy coverage fractions (20 ticks = 1; . = zero; gap = missing)',
      ...locators.map((locator, j) => `${locator} ${expected[i].marks[j]}`),
    ]);
    t.diagnostic(`${denominator.objectId}:\n${plot}`);
  }
});
