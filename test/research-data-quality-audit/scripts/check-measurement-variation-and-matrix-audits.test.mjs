import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditMatrix, auditMeasurements, auditVariations } from '../../../skills/research-data-quality-audit/scripts/check-measurement-variation-and-matrix-audits.mjs';

const measurement = () => ({
  expectedPages: 3, requestedGrain: 'catalog/category/month',
  pages: [
    { page: 1, grain: 'catalog/category/month', collectionDate: '2025-02-03', rows: [
      { observationDate: '2025-01-31', fields: [
        { id: 'counted-items', kind: 'fact', value: 12 },
        { id: 'estimated-items', kind: 'estimate', value: 19, method: 'toy-model' },
      ] },
    ] },
    { page: 3, grain: 'catalog/month', collectionDate: '2025-02-04', rows: [
      { observationDate: '2025-01-31', fields: [{ id: 'estimated-items', kind: 'estimate', value: 22, method: 'toy-model' }] },
    ] },
  ],
});

const variations = () => ({
  expectedPages: 3, market: 'toy-west', pages: [
    { page: 1, rows: [
      { id: 'plain', parentId: 'paper', kind: 'child', market: 'toy-west' },
      { id: 'glossy', parentId: 'paper', kind: 'child', market: 'toy-east' },
    ] },
    { page: 3, rows: [
      { id: 'paper', kind: 'parent', market: 'toy-west' },
      { id: 'lined', parentId: 'paper', kind: 'child', market: 'toy-west' },
    ] },
  ],
});

function freezeFixture(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeFixture);
    Object.freeze(value);
  }
  return value;
}

const matrix = () => ({
  layerKind: 'counts', columns: ['a', 'b'], referenceColumns: ['a', 'b'], referenceCategories: ['toy-a', 'toy-b'],
  query: [{ category: 'toy-a', values: [7, 2] }, { category: 'toy-b', values: [2, 7] }],
  observations: [
    { group: 'toy-donor-1', split: 'train', label: 'square', before: 0, after: 4 },
    { group: 'toy-donor-2', split: 'holdout', label: 'square', before: 2, after: 4 },
    { group: 'toy-donor-3', split: 'train', label: 'circle', before: 8, after: 6 },
    { group: 'toy-donor-1', split: 'holdout', label: 'circle', before: 10, after: 6 },
  ],
});

function permuteAndAddCategory(fixture) {
  fixture.columns.reverse();
  fixture.query.forEach(row => row.values.reverse());
  fixture.query[1].category = 'toy-unseen';
  return fixture;
}

test('measurement original: missing page and distinct dates do not erase each field’s status', () => {
  const report = auditMeasurements(measurement());
  assert.equal(report.coverage, 'incomplete');
  assert.deepEqual(report.missingPages, [2]);
  assert.deepEqual(report.fields.slice(0, 2), [
    { page: 1, rowIndex: 0, grain: 'catalog/category/month', id: 'counted-items', value: 12, kind: 'fact',
      observationDate: '2025-01-31', collectionDate: '2025-02-03' },
    { page: 1, rowIndex: 0, grain: 'catalog/category/month', id: 'estimated-items', value: 19, kind: 'estimate',
      method: 'toy-model', observationDate: '2025-01-31', collectionDate: '2025-02-03' },
  ]);
});

test('variation original: a cross-page parent retains only its valid children; no complete total', () => {
  const fixture = variations();
  const report = auditVariations(fixture);
  assert.equal(report.coverage, 'incomplete');
  assert.deepEqual(report.missingPages, [2]);
  assert.deepEqual(report.findings, [{ page: 1, id: 'glossy', reason: 'wrong-market' }]);
  assert.deepEqual(report.parents, [{ id: 'paper', page: 3, children: [{ id: 'plain', page: 1 }, { id: 'lined', page: 3 }] }]);
  assert.equal(report.observedValidChildren, 2);
  assert.equal(report.declaredCaptureChildTotal, null);
  fixture.pages.push({ page: 2, rows: [] });
  assert.equal(auditVariations(fixture).declaredCaptureChildTotal, null);
  fixture.pages[0].rows.pop();
  assert.equal(auditVariations(fixture).declaredCaptureChildTotal, 2);
});

test('measurement consolidated: missing coverage and incompatible grain independently withhold comparison', () => {
  const fixture = measurement();
  const report = auditMeasurements(fixture);
  assert.equal(report.coverage, 'incomplete');
  assert.deepEqual(report.missingPages, [2]);
  assert.deepEqual(report.grainMismatchPages, [3]);
  assert.equal(report.comparison, 'withheld');
  assert.deepEqual(report.fields.filter(field => field.kind === 'estimate').map(field => [
    field.page, field.observationDate, field.collectionDate, field.method,
  ]), [[1, '2025-01-31', '2025-02-03', 'toy-model'], [3, '2025-01-31', '2025-02-04', 'toy-model']]);
  fixture.pages[1].grain = fixture.requestedGrain;
  assert.equal(auditMeasurements(fixture).comparison, 'withheld');
  fixture.pages[1].grain = 'catalog/month';
  fixture.pages.push({ ...fixture.pages[0], page: 2, rows: [] });
  assert.equal(auditMeasurements(fixture).comparison, 'withheld');
  fixture.pages[1].grain = fixture.requestedGrain;
  assert.equal(auditMeasurements(fixture).comparison, 'coverage-and-grain-checks-passed');
});

test('matrix leakage original: group reuse and loss of separation do not establish correction', () => {
  const fixture = matrix();
  const report = auditMatrix(fixture);
  assert.deepEqual(report.reusedGroups, ['toy-donor-1']);
  assert.deepEqual(report.separation, { before: 8, after: 2, status: 'weaker' });
  assert.equal(report.batchCorrection, 'not-established');
  fixture.observations[3].group = 'toy-donor-4';
  for (const row of fixture.observations) row.after = row.before;
  const control = auditMatrix(fixture);
  assert.deepEqual(control.reusedGroups, []);
  assert.equal(control.separation.status, 'not-weaker');
  assert.equal(control.batchCorrection, 'not-established');
});

test('matrix mapping original: actual permuted counts and an unseen category block mapping', () => {
  const fixture = permuteAndAddCategory(matrix());
  const report = auditMatrix(fixture);
  assert.equal(report.mapping, 'blocked');
  assert.deepEqual(report.mappingIssues, ['feature-order-or-set-mismatch', 'unseen-category']);
  assert.deepEqual(report.unseenCategories, ['toy-unseen']);
  fixture.columns.reverse();
  fixture.query.forEach(row => row.values.reverse());
  assert.deepEqual(auditMatrix(fixture).mappingIssues, ['unseen-category']);
  fixture.query[1].category = 'toy-b';
  assert.equal(auditMatrix(fixture).mapping, 'input-checks-passed');
  assert.equal(auditMatrix(permuteAndAddCategory(matrix())).batchCorrection, 'not-established');
});

test('matrix consolidated: read-only audit blocks all mapping defects and still reports both evaluation findings', () => {
  const fixture = permuteAndAddCategory(matrix());
  fixture.query[0].values[0] = 0.25; // The layer still claims counts.
  const report = auditMatrix(freezeFixture(fixture));
  assert.equal(report.mapping, 'blocked');
  assert.deepEqual(report.mappingIssues, ['not-a-counts-layer', 'feature-order-or-set-mismatch', 'unseen-category']);
  assert.deepEqual(report.reusedGroups, ['toy-donor-1']);
  assert.deepEqual(report.separation, { before: 8, after: 2, status: 'weaker' });
  assert.equal(report.batchCorrection, 'not-established');
  const control = matrix();
  control.layerKind = 'normalized';
  assert.deepEqual(auditMatrix(control).mappingIssues, ['not-a-counts-layer']);
});
