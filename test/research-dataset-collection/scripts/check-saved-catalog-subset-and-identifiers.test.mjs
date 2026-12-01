import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundedSubsetReceipt, fieldObservationReceipt, entityFacetReceipt, teachingCrosswalkReceipt }
  from '../../../skills/research-dataset-collection/scripts/check-saved-catalog-subset-and-identifiers.mjs';

test('pinned catalog slice separates raw and unique counts, skipped chunks, and permission', () => {
  const request = {
    release: 'course-catalog-r2', facet: 'delivery=evening', memoryCapBytes: 4096,
    expected: { rows: 4, columns: 3 }, expectedChunks: ['part-1', 'part-2', 'part-3'],
    expectedSubgroups: ['studio', 'tutoring', 'seminar']
  };
  const { release, facet } = request;
  const manifest = {
    release, facet, chunks: [{ id: 'part-1', rows: ['a', 'b', 'b'] }],
    columnIds: ['title', 'seats'], boundBlocked: ['part-2'],
    subgroups: [{ id: 'studio', included: 2, excluded: 1 }, { id: 'tutoring', included: 0, excluded: 0 }],
    candidates: [
      { id: 'studio-guide', release, facet, permission: 'approved-as-recorded' },
      { id: 'private-guide', release, facet, permission: 'unknown' },
      { id: 'day-guide', release, facet: 'delivery=day', permission: 'approved-as-recorded' },
      { id: 'old-guide', release: 'course-catalog-r1', facet, permission: 'approved-as-recorded' }
    ],
    exportRowIds: ['a']
  };
  assert.deepEqual(boundedSubsetReceipt(request, manifest), {
    release, facet, memoryCapBytes: 4096, expected: { rows: 4, columns: 3 },
    actual: { rows: 3, uniqueRows: 2, columns: 2 }, duplicateRows: 1,
    missingChunks: ['part-2', 'part-3'], boundBlocked: ['part-2'], coverage: 'partial',
    selected: ['studio-guide'], withheld: 1, unknownPermission: 1,
    subgroups: [
      { id: 'studio', status: 'recorded', included: 2, excluded: 1 },
      { id: 'tutoring', status: 'recorded', included: 0, excluded: 0 },
      { id: 'seminar', status: 'missing', included: null, excluded: null }
    ],
    exportMatch: { status: 'match-withheld', missingFromExport: 1, exportOnly: 0 }
  });
  const complete = { ...manifest, chunks: [{ id: 'part-1', rows: ['a', 'b'] }],
    boundBlocked: [], candidates: manifest.candidates.slice(0, 1) };
  const plan = { ...request, expected: { rows: 2, columns: 2 }, expectedChunks: ['part-1'], expectedSubgroups: ['studio', 'tutoring'] };
  assert.equal(boundedSubsetReceipt(plan, complete).coverage, 'complete-as-recorded');
  assert.equal(boundedSubsetReceipt(plan, complete).exportMatch.status, 'match-withheld');
  assert.equal(boundedSubsetReceipt(plan, { ...complete, exportRowIds: ['b', 'a'] }).exportMatch.status, 'matched-as-recorded');
  assert.throws(() => boundedSubsetReceipt(plan, { ...complete, release: 'different' }), /identity mismatch/);
});

test('saved course supplies queries preserve source fields, dates, coverage and incompatible estimates', () => {
  const query = (id, opts) => ({ id, source: 'fictional-catalog-a', mode: 'item-list', grain: 'item',
    filters: 'class=drawing', asOf: '2025-01-10', retrievedOn: '2025-02-03', denominator: 12, access: 'recorded', ...opts });
  const page = (hasMore, rows) => ({ number: 1, hasMore, rows });
  const item = { id: 'paper', fields: [
    { sourceField: 'listedFee', evidence: 'observed', value: 3, unit: 'credits' },
    { sourceField: 'forecastOrders', evidence: 'estimated', value: 20, unit: 'orders', method: 'fixture projection' },
    { sourceField: 'availability', evidence: 'unknown', value: null, unit: 'packs' }
  ] };
  const option = { id: 'blue-paper', fields: [
    { sourceField: 'projectedRequests', evidence: 'estimated', value: 46, unit: 'requests', method: 'fixture model' }
  ] };
  const attempts = [
    query('items', { pages: [page(false, [item])] }),
    query('options', { source: 'fictional-catalog-b', mode: 'variant-search', grain: 'variant', filters: 'class=drawing;color=blue',
      denominator: 30, pages: [page(true, [option])] }),
    query('empty', { filters: 'class=weaving', denominator: 0, pages: [page(false, [])] }),
    query('denied', { access: 'denied', denominator: null, pages: [] }),
    query('failed', { access: 'failed', denominator: null, pages: [] })
  ];
  const result = fieldObservationReceipt(attempts, [{ source: 'fictional-catalog-c', capability: 'catalog estimates' }], [
    { queryId: 'items', rowId: 'paper', sourceField: 'listedFee' },
    { queryId: 'items', rowId: 'paper', sourceField: 'forecastOrders' },
    { queryId: 'options', rowId: 'blue-paper', sourceField: 'projectedRequests' }
  ]);
  assert.deepEqual(result.fields.map(({ sourceField, evidence, value }) => [sourceField, evidence, value]), [
    ['listedFee', 'observed', 3], ['forecastOrders', 'estimated', 20],
    ['availability', 'unknown', null], ['projectedRequests', 'estimated', 46]
  ]);
  assert.deepEqual(result.queries.map(q => [q.status, q.coverage, q.nextPage]), [
    ['returned', 'terminal-as-recorded', null], ['truncated', 'incomplete', 2], ['empty', 'terminal-as-recorded', null],
    ['denied', 'unavailable', null], ['failed', 'unavailable', null]
  ]);
  const [items, options, empty, denied] = result.queries;
  assert.deepEqual([items.mode, items.grain, items.denominator, options.mode, options.grain, options.denominator],
    ['item-list', 'item', 12, 'variant-search', 'variant', 30]);
  assert.deepEqual([options.filters, options.asOf, options.retrievedOn, empty.filters, empty.capturedRows, denied.denominator],
    ['class=drawing;color=blue', '2025-01-10', '2025-02-03', 'class=weaving', 0, null]);
  assert.deepEqual(result.capabilities, [{ source: 'fictional-catalog-c', capability: 'catalog estimates', status: 'declared-unexercised' }]);
  assert.deepEqual(result.pooling, { status: 'withheld',
    reasons: ['incomplete-coverage', 'different-evidence-classes', 'incompatible-source-context'], rank: null });
  const terminal = [attempts[0], { ...attempts[1], pages: [page(false, [option])] }];
  assert.deepEqual(fieldObservationReceipt(terminal, [], [
    { queryId: 'items', rowId: 'paper', sourceField: 'forecastOrders' },
    { queryId: 'options', rowId: 'blue-paper', sourceField: 'projectedRequests' }
  ]).pooling, { status: 'withheld', reasons: ['incompatible-source-context'], rank: null });
});

test('same-name municipality and same-period facet and revision estimates remain distinct', () => {
  const entities = [
    { id: 'north-grove', label: 'Paper Grove', jurisdiction: 'North District' },
    { id: 'south-grove', label: 'Paper Grove', jurisdiction: 'South District' }
  ];
  const row = { label: 'Paper Grove', jurisdiction: 'North District', variableId: 'course-seats', period: '2025',
    facetId: 'budget-table', revision: 'r1', estimate: 20 };
  const rows = [row, { ...row, jurisdiction: 'South District', estimate: 15 },
    { ...row, facetId: 'registrar-table', estimate: 23 }, { ...row, facetId: 'registrar-table', revision: 'r2', estimate: 25 }];
  assert.deepEqual(entityFacetReceipt(entities, rows).map(entry => [entry.entityId, entry.variableId, entry.period, entry.facetId, entry.revision, entry.estimate]), [
    ['north-grove', 'course-seats', '2025', 'budget-table', 'r1', 20], ['south-grove', 'course-seats', '2025', 'budget-table', 'r1', 15],
    ['north-grove', 'course-seats', '2025', 'registrar-table', 'r1', 23], ['north-grove', 'course-seats', '2025', 'registrar-table', 'r2', 25]
  ]);
  assert.throws(() => entityFacetReceipt(entities, [{ ...row, jurisdiction: undefined }]), /Unresolved/);
});

test('reviewed and unreviewed teaching IDs retain their pinned release and distinct reference statuses', () => {
  const release = 'manual-r4';
  assert.deepEqual(teachingCrosswalkReceipt(release, 'index-r3', [
    { release, id: 'lesson-16', review: 'reviewed', reference: { id: 'index-02', revision: 'index-r2' } },
    { release, id: 'lesson-17', review: 'unreviewed', reference: null },
    { release: 'manual-r3', id: 'lesson-16', review: 'unreviewed', reference: null }
  ]), [
    { release, id: 'lesson-16', review: 'reviewed', targetRevision: 'index-r3', referenceId: 'index-02', referenceRevision: 'index-r2', status: 'stale' },
    { release, id: 'lesson-17', review: 'unreviewed', targetRevision: 'index-r3', referenceId: null, referenceRevision: null, status: 'missing' }
  ]);
});
