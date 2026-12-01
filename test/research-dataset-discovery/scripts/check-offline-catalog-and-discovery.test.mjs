import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  catalogReceipt, estimateComparison, componentTrend, schoolYearContext, asOfShortlist,
  subsetConformance, anomalyComparison, reconcileCounty, notebookEvidence, compareCards, coverageReceipt,
} from '../../../skills/research-dataset-discovery/scripts/check-offline-catalog-and-discovery.mjs';

test('catalog access, typed identity and truncated previews (three units)', () => {
  const model = { title: 'Sample', kind: 'model', id: 'm-1', revision: 'm-pin-1', access: 'public' };
  const demo = { title: 'Sample', kind: 'space', id: 's-1', revision: 's-pin-1', access: 'public' };
  const configurations = [{ id: 'basic', splits: ['train', 'validation'] }, { id: 'extended', splits: ['train', 'test'] }];
  const dataset = { title: 'Sample data', kind: 'dataset', id: 'd-1', revision: 'd-pin-1', access: 'gated',
    configurations, preview: { visibleRows: 3, truncated: true } };
  const requests = [dataset, demo, model, { ...model, revision: 'm-pin-2' }]
    .map(({ kind, id, revision }) => ({ kind, id, revision }));
  const receipts = catalogReceipt([model, demo, dataset], requests);
  assert.deepEqual(receipts.map(row => row.status), ['gated', 'non-dataset', 'non-dataset', 'missing-revision']);
  assert.deepEqual(receipts.map(row => row.request), requests);
  assert.deepEqual(receipts.map(row => row.resolvedRevision), ['d-pin-1', 's-pin-1', 'm-pin-1', null]);
  assert.deepEqual(receipts[0].configurations, configurations);
  assert.deepEqual(receipts[0].preview, { visibleRows: 3, truncated: true });
  assert.equal(receipts[0].totalRows, null);
  assert.equal(catalogReceipt([dataset], [{ ...requests[0], kind: 'model' }])[0].status, 'missing-revision');
});

test('district and county estimate intervals do not imply a change series', () => {
  const district = { source: 'district-release-1', geographyType: 'district', geographyId: 'D-1',
    vintage: 'release-1', measure: 'share', estimate: 20, interval: [18, 22] };
  const county = { source: 'county-release-2', geographyType: 'county', geographyId: 'C-1',
    vintage: 'release-2', measure: 'share', estimate: 24, interval: [21, 28] };
  const { estimates, issues, change } = estimateComparison(district, county);
  assert.deepEqual(estimates, [district, county]);
  assert.ok(issues.includes('geographyType'));
  assert.ok(issues.includes('vintage'));
  assert.equal(change, 'withheld');
});

test('interpret codes by field and release; do not trend an absent component', () => {
  const releases = [
    { year: '2001', codebook: { id: 'book-1', fields: { status: { X: 'missing' } } },
      components: ['roster', 'staff'], codes: { status: 'X' } },
    { year: '2002', codebook: { id: 'book-2', fields: { status: { X: 'suppressed' } } },
      components: ['roster'], codes: { status: 'X' } },
  ];
  const receipt = componentTrend(releases, 'staff', 'status');
  assert.deepEqual(receipt.matrix.map(row => [row.year, row.codebook, row.rawCode, row.meaning, row.available]),
    [['2001', 'book-1', 'X', 'missing', true], ['2002', 'book-2', 'X', 'suppressed', false]]);
  assert.deepEqual(receipt.issues, ['componentCoverage', 'definitionConsistency']);
  assert.equal(receipt.trend, 'withheld');
});

test('modeled range and meal proxy stay separate and require the exact school year', () => {
  const modeled = { schoolId: 'school-1', schoolYear: '2001/02', measure: 'modeled-estimate',
    value: 12, interval: [8, 16], release: 'modeled-pin-1' };
  const proxy = { schoolId: 'school-1', schoolYear: '2002/03', measure: 'meal-program-proxy',
    value: 52, release: 'meal-pin-1' };
  assert.deepEqual(schoolYearContext(modeled, proxy), {
    measures: { modeled, proxy }, issues: ['schoolYear'], join: 'withheld',
  });
  const aligned = schoolYearContext(modeled, { ...proxy, schoolYear: modeled.schoolYear, value: null });
  assert.equal(aligned.join, 'aligned-context-only');
  assert.equal(aligned.measures.proxy.value, null);
});

test('as-of clock and interval coverage control shortlist membership', () => {
  const request = { asOf: '2001-11-15', clock: 'age-at-as-of', unit: 'days', window: [10, 20] };
  const base = { anchor: request.asOf, clock: request.clock, unit: request.unit, coverage: 'covered' };
  const records = [
    { ...base, id: 'stale', anchor: '2001-11-01', clock: 'age-at-discovery', interval: [11, 12] },
    { ...base, id: 'edge', interval: [9, 11] },
    { ...base, id: 'covered', interval: [15, 17] },
    { ...base, id: 'uncovered', coverage: 'unknown', interval: [15, 17] },
  ];
  const receipt = asOfShortlist(request, records);
  assert.deepEqual(receipt.request, request);
  assert.deepEqual(receipt.assessments.map(({ status }) => status),
    ['clock-not-aligned', 'straddling', 'eligible', 'coverage-unconfirmed']);
  assert.deepEqual(receipt.assessments[1].record.interval, [9, 11]);
  assert.deepEqual(receipt.shortlist, ['covered']);
  const narrow = asOfShortlist({ ...request, window: [10, 14] }, records);
  assert.deepEqual(narrow.shortlist, []);
  assert.deepEqual(narrow.assessments[1], receipt.assessments[1]);
});

test('a correct region does not hide calendar and variable mismatches', () => {
  const request = { region: [10, 15, 20, 25], coverage: ['2001-01', '2001-12'], calendar: '365_day',
    variables: ['synthetic-temperature'] };
  const observed = { ...request, calendar: '360_day', variables: ['synthetic-temperature', 'synthetic-pressure'] };
  assert.deepEqual(subsetConformance(request, observed), { request, observed, issues: ['calendar', 'variables'] });
  assert.deepEqual(subsetConformance(request, { ...request, region: [11, 15, 20, 25], coverage: ['2001-03', '2001-12'] }).issues,
    ['region', 'coverage']);
});

test('unharmonized anomaly periods block direct comparison even when calendars match', () => {
  const one = { scenario: 'A', count: 3, spread: 0.4, unit: 'K', spreadMeasure: 'SD', calendar: '365_day', referencePeriod: [1971, 2000] };
  const two = { ...one, scenario: 'B', count: 5, spread: 0.6, referencePeriod: [1981, 2010] };
  assert.deepEqual(anomalyComparison(one, two), { scenarios: [one, two], unequalCounts: true,
    issues: ['referencePeriod'], comparison: 'withheld' });
  assert.equal(anomalyComparison(one, { ...two, referencePeriod: one.referencePeriod }).comparison,
    'eligible-for-spatial-method-review');
});

test('report one county total only after independent reconciliation', () => {
  const scope = { county: 'county-1', election: 'election-1', contest: 'contest-1', measure: 'candidate-returns' };
  const expected = { votes: 100, reference: 'fixture-reference-1' };
  const rows = [
    { ...scope, id: 'summary', kind: 'total', votes: 100 },
    { ...scope, id: 'a', kind: 'mode', mode: 'mode-a', votes: 60 },
    { ...scope, id: 'b', kind: 'mode', mode: 'mode-b', votes: 40 },
    { ...scope, id: 'outside', kind: 'non-candidate', measure: 'non-candidate', votes: 8 },
  ];
  const receipt = reconcileCounty(scope, expected, rows);
  assert.equal(receipt.status, 'reconciled');
  assert.equal(receipt.reportedVotes, 100);
  assert.deepEqual(receipt.treatments.map(({ id, treatment }) => [id, treatment]), [
    ['summary', 'summary'], ['a', 'cross-check-only'], ['b', 'cross-check-only'], ['outside', 'outside-measure'],
  ]);
  const held = reconcileCounty(scope, expected, rows.map(row => row.id === 'b' ? { ...row, votes: 39 } : row));
  assert.equal(held.modeSum, 99);
  assert.equal(held.status, 'held');
  assert.equal(held.reportedVotes, null);
  assert.deepEqual(held.issues, ['modeReconciliation']);
});

test('pinned notebook use is bound to the recorded revision and declared split', () => {
  const dataset = { provider: 'fixture-catalog', id: 'sample-data', revision: 'data-pin-1' };
  const notebook = { id: 'sample-notebook', revision: 'notebook-pin-1', dataset };
  const splits = [
    { id: 'preview', visibility: 'public-preview', allowedUses: ['schema-inspection'] },
    { id: 'test', visibility: 'hidden', allowedUses: ['evaluation-only'] },
  ];
  const datasets = [{ ...dataset, revision: 'data-pin-2', splits: [] }, { ...dataset, splits }];
  const claim = { evidenceSplit: 'preview', outcomeSplit: 'test', use: 'schema-inspection' };
  const receipt = notebookEvidence(notebook, datasets, claim);
  assert.deepEqual(receipt.notebook, notebook);
  assert.deepEqual(receipt.resolvedDataset, dataset);
  assert.deepEqual(receipt.splits, splits);
  assert.equal(receipt.attribution, 'withheld');
  assert.deepEqual(receipt.issues, ['splitEvidence']);
  assert.equal(notebookEvidence(notebook, datasets, { ...claim, outcomeSplit: 'preview' }).attribution, 'preview-scope-only');
  assert.equal(notebookEvidence(notebook, datasets.slice(0, 1), claim).resolvedDataset, null);
});

test('same-title cards have separate terms and provenance; no title-based borrowing', () => {
  const first = { title: 'Same title', provider: 'catalog-A', id: 'id-1', revision: 'pin-a', license: 'fixture-A',
    termsReference: 'terms-a', access: 'public', accessNotes: 'metadata supplied', allowedUses: ['analysis'],
    biasNotes: 'older years absent', splitProvenance: 'split-book-A' };
  const second = { ...first, provider: 'catalog-B', revision: 'pin-b', license: 'fixture-B', termsReference: 'terms-b',
    access: 'gated', allowedUses: ['display'], biasNotes: null, splitProvenance: null };
  const results = compareCards([first, second], 'analysis');
  assert.deepEqual(results.map(row => row.card), [first, second]);
  assert.deepEqual(results.map(row => row.selection), ['eligible-before-transfer', 'withheld']);
  assert.deepEqual(results[1].issues, ['terms', 'use', 'bias', 'splitProvenance']);
  assert.deepEqual(compareCards([{ ...first, revision: null }], 'analysis')[0].issues, ['identity']);
});

test('local DOI filters preserve original extent, normalized extent and disjoint dates', () => {
  const query = { id: 'local-query-1', extent: [10, 20, 18, 26], years: [2000, 2003] };
  const records = [
    { doi: '10.0000/fictional-a', source: 'local-record-a', years: [2001, 2002],
      extent: { order: 'south-west-north-east', bounds: [20, 10, 25, 16] } },
    { doi: '10.0000/fictional-b', source: 'local-record-b', years: [2010, 2012],
      extent: { order: 'west-south-east-north', bounds: [12, 21, 18, 26] } },
  ];
  const receipt = coverageReceipt(query, records);
  assert.deepEqual(receipt.executedLocalFilters, query);
  assert.deepEqual(receipt.observations.map(row => [row.doi, row.source, row.queryId, row.years, row.originalExtent]),
    records.map(row => [row.doi, row.source, query.id, row.years, row.extent]));
  assert.deepEqual(receipt.observations.map(row => [row.normalizedExtent, row.spatial, row.temporal]),
    [[[10, 20, 16, 25], true, true], [[12, 21, 18, 26], true, false]]);
  assert.deepEqual(receipt.matches, [records[0].doi]);
});
