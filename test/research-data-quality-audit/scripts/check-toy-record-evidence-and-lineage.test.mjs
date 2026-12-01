import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { auditMaterials, auditRankPanel, reportReviewedCorrection, auditIntervals, auditSnapshots, auditFeatureRows }
  from '../../../skills/research-data-quality-audit/scripts/check-toy-record-evidence-and-lineage.mjs';

// Pins are generated from independently declared fixture baselines, not from candidates under test.
const pin = value => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');

test('inert classroom tiles retain properties, hold stale revisions, separate replicates and rerank the tie', () => {
  const catalog = [
    { id: 'a', composition: 'label-a', structure: 'layered', revision: 'v1', stability: 'eligible' },
    { id: 'b', composition: 'label-b', structure: 'grid', revision: 'v1', stability: 'eligible' },
    { id: 'c', composition: 'label-c', structure: 'grid', revision: 'v2', stability: 'eligible' },
  ];
  const row = (id, metric, value, extra = {}) => ({ id, metric, value, structure: id === 'a' ? 'layered' : 'grid', revision: 'v1',
    unit: 'point', method: 'rubric', condition: 'class-set-v1', ...extra });
  const properties = [row('a', 'x', 8), row('a', 'y', 6), row('b', 'x', 6), row('b', 'y', 8),
    row('c', 'x', 10), row('c', 'y', 10, { revision: 'v2' }),
    row('b', 'mass', null, { unit: 'g' }),
    row('a', 'mass', 10, { unit: 'g', method: 'measured', condition: 'bench' }),
    row('a', 'mass', 11, { unit: 'g', method: 'computed', condition: 'model' })];
  const result = auditMaterials(catalog, properties, [{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 1, y: 3 }]);
  assert.deepEqual(result.accepted.filter(r => r.metric === 'mass').map(r => [r.id, r.composition, r.structure, r.unit, r.value]),
    [['b', 'label-b', 'grid', 'g', null], ['a', 'label-a', 'layered', 'g', 10], ['a', 'label-a', 'layered', 'g', 11]]);
  assert.deepEqual(result.held.map(r => [r.id, r.reason]), [['c', 'structure-revision-mismatch']]);
  assert.deepEqual(result.replicateGroups.filter(r => r.key[3] === 'mass').map(r => [r.key[5], r.key[6], r.count]),
    [['measured', 'bench', 1], ['computed', 'model', 1]]);
  assert.deepEqual(result.rank.map(rank => rank.map(r => [r.id, r.score])),
    [[['a', 14], ['b', 14]], [['a', 30], ['b', 26]], [['b', 30], ['a', 26]]]);
});

test('reading-list exposure excludes unobserved queries but includes observed absences', () => {
  const expected = ['week1:a', 'week1:b', 'week2:a', 'week2:b'];
  const observed = [{ key: 'week1:a', items: ['target', 'other'] }, { key: 'week1:b', items: [] },
    { key: 'week2:a', items: ['other', 'target'] }];
  const report = auditRankPanel(expected, observed, 'target', 1);
  assert.deepEqual(report.coverage, [3, 4]);
  assert.deepEqual(report.exposure, [1, 3]);
  assert.deepEqual(report.outcomes.map(r => r.state), ['top-k', 'absent', 'below-k', 'unfetched']);
  assert.deepEqual(auditRankPanel(expected, [], 'target', 1).exposure, [0, 0]);
  assert.throws(() => auditRankPanel(expected, [...observed, observed[0]], 'target', 1), /invalid panel/);
});

test('cleaning report binds the reviewed change; disputed correction, deletion and fan-out do not escape', () => {
  const raw = [{ id: 'toy-a', applicable: true, value: 180 }, { id: 'toy-b', applicable: true, value: null },
    { id: 'toy-c', applicable: false, value: 0 }];
  const expected = [{ id: 'toy-a', applicable: true, value: 12 }, raw[1], raw[2]];
  const correction = { rowId: 'toy-a', action: 'correct', value: 12 };
  const disputed = { rowId: 'toy-b', action: 'correct', value: 9, state: 'disputed' };
  const review = { ...correction, id: 'toy-reviewed', state: 'accepted', rationale: 'Fictional tray recount',
    ruleId: 'TOY-MAD-v1', inputSha256: pin(raw) };
  const approvedDigest = pin(['reviewed-correction/v1', pin(raw), pin(expected), 'TOY-MAD-v1', [{
    rowId: 'toy-a', action: 'correct', reason: 'impossible', value: 12, ruleId: 'TOY-MAD-v1', reviewId: 'toy-reviewed', rationale: 'Fictional tray recount',
  }]]);
  const options = { correction, disputed, review, approvedDigest, projectedIds: raw.map(r => r.id) };
  const result = reportReviewedCorrection(raw, options);
  assert.equal(result.exportAllowed, true);
  assert.equal(result.report.appliedDigest, approvedDigest);
  assert.deepEqual(result.disputed, disputed);
  assert.deepEqual(result.output, expected);
  assert.equal(raw[0].value, 180);
  assert.equal(result.report.after.blanks, 1);
  assert.equal(result.report.after.structuralZeros, 1);
  for (const [overrides, reason] of [[{ projectedIds: ['toy-a', 'toy-b'] }, 'unapproved-deletion'],
    [{ projectedIds: ['toy-a', 'toy-a', 'toy-b', 'toy-c'] }, 'reshape-fan-out'],
    [{ correction: disputed }, 'unreviewed-change'], [{ approvedDigest: '0'.repeat(64) }, 'transformation-digest-mismatch']]) {
    const rejected = reportReviewedCorrection(raw, { ...options, ...overrides });
    assert.equal(rejected.exportAllowed, false);
    assert.equal(rejected.report, null);
    assert.ok(rejected.issues.includes(reason));
  }
});

test('classroom schedule convention and vocabulary are gated before independent coverage and dummy shape checks', () => {
  const reference = 'hall-timeline-v1', convention = 'zero-based-half-open';
  const vocabulary = { reference, convention, slots: [{ start: 0, end: 8 }, { start: 10, end: 12 }] };
  const vocabularySha256 = pin(['schedule-slots/v1', vocabulary]);
  const contract = { reference, convention, vocabularySha256, fixtureWidth: 2 };
  const span = (id, start, end) => ({ id, start, end, reference, convention });
  const spans = [span('a', 0, 1), span('b', 7, 9), span('c', 10, 12)];
  const dummy = { vocabularySha256, rows: [{ id: 'a', values: [0, 1] }, { id: 'c', values: [1, 0] }] };
  const good = auditIntervals(contract, vocabulary, spans, dummy);
  assert.deepEqual(good, { issues: [], coverage: { inputRows: 3, coveredRows: 2, outOfVocabulary: 1, uncovered: ['b'] }, shape: [2, 2] });
  for (const [code, vocab, input, model] of [
    ['coordinate-convention', vocabulary, [{ ...spans[0], start: 1, convention: 'one-based-closed' }, ...spans.slice(1)], dummy],
    ['reference-id', vocabulary, [spans[0], { ...spans[1], reference: 'other-timeline' }, spans[2]], dummy],
    ['vocabulary-digest', { ...vocabulary, slots: [{ start: 0, end: 9 }, vocabulary.slots[1]] }, spans, dummy],
    ['vocabulary-digest', vocabulary, spans, { ...dummy, vocabularySha256: '0'.repeat(64) }],
  ]) assert.deepEqual(auditIntervals(contract, vocab, input, model), { issues: [code], coverage: null, shape: null });
  assert.deepEqual(auditIntervals(contract, vocabulary, spans, { ...dummy, rows: [{ id: 'a', values: [0, Infinity] }, dummy.rows[1]] }),
    { issues: ['dummy-shape-or-alignment'], coverage: good.coverage, shape: null });
});

test('two fictional supply ledgers preserve gaps and classify claims before any combined brief', () => {
  const periods = ['2040-01-07', '2040-01-14', '2040-01-21'];
  const field = (id, kind, value, observationDate, collectionDate) => ({ id, kind, value, observationDate, collectionDate });
  const north = { id: 'north-a', source: 'toy-capture-a', site: 'north', metric: 'budget', currency: 'USD', grain: 'site-total',
    sample: 'all-rooms', window: 'calendar-week', scope: 'all-classes', periods, expectedPages: [1, 2], pages: [{ id: 1, fields: [
      field('counted', 'observed', 0, periods[0], '2040-01-27'), field('projected', 'modeled', 8, periods[2], '2040-01-28'),
      field('prior', 'assumed', 3, periods[2], '2040-01-27'), field('read-error', 'failed', null, periods[1], '2040-01-27'),
    ] }] };
  const south = { ...north, id: 'south-b', source: 'toy-capture-b', site: 'south', currency: 'CAD', grain: 'one-item',
    sample: 'selected-room', window: 'rolling-week', scope: 'afternoon-only', expectedPages: [1], pages: [{ id: 1, fields: [
      field('projected', 'modeled', 12, periods[1], '2040-01-29'),
    ] }] };
  const goodClaim = { id: 'supported', snapshot: 'north-a', field: 'counted', value: 0 };
  const report = auditSnapshots([north, south], [goodClaim,
    ...[['projected', 8], ['prior', 3], ['read-error', null], ['not-held', 1]].map(([id, value]) => ({ id, snapshot: 'north-a', field: id, value }))]);
  assert.deepEqual(report.unsupported, ['projected', 'prior', 'read-error', 'not-held']);
  assert.equal(report.briefAllowed, false);
  assert.equal(report.combinedAllowed, false);
  assert.deepEqual(report.comparisons, [{ ids: ['north-a', 'south-b'], mismatch: ['currency', 'grain', 'sample', 'window', 'scope', 'site'], comparable: false }]);
  assert.deepEqual(report.series.map(s => [s.site, s.source, s.coverage, s.missingPages, s.unrepresentedPeriods]),
    [['north', 'toy-capture-a', [1, 2], [2], [periods[1]]], ['south', 'toy-capture-b', [1, 1], [], [periods[0], periods[2]]]]);
  assert.deepEqual(report.series[0].fields.map(f => f.label), ['observed', 'estimate', 'assumed', 'failed']);
  assert.deepEqual(report.series.flatMap(s => s.fields.filter(f => f.label === 'estimate').map(f => [f.observationDate, f.collectionDate])),
    [[periods[2], '2040-01-28'], [periods[1], '2040-01-29']]);
  const supportedOnly = auditSnapshots([north, south], [goodClaim]);
  assert.equal(supportedOnly.briefAllowed, true);
  assert.equal(supportedOnly.combinedAllowed, false);
});

test('opaque exercise descriptor rows retain lineage after a rejection and expose aliases crossing splits', () => {
  const settings = { width: 2, layout: 'toy-layout-v1' };
  const manifest = { revision: 'hand-authored-v1', settings, rows: [
    { id: 'task-1', disposition: 'accepted', aliasGroup: 'alias-a', split: 'train', values: [4, 1] },
    { id: 'task-2', disposition: 'rejected', reason: 'invalid record' },
    { id: 'task-3', disposition: 'accepted', aliasGroup: 'alias-a', split: 'holdout', values: [4, 1] },
    { id: 'task-4', disposition: 'accepted', aliasGroup: 'alias-b', split: 'holdout', values: [5, 2] },
  ] };
  const output = { revision: 'hand-authored-v1', settingsSha256: pin(settings), rows: [
    { id: 'task-1', values: [4, 1] }, { id: 'task-3', values: [4, 1] }, { id: 'task-4', values: [5, 2] },
  ] };
  const result = auditFeatureRows(manifest, output);
  assert.deepEqual(result, { issues: [], excluded: [{ id: 'task-2', reason: 'invalid record' }],
    crossSplit: [{ group: 'alias-a', ids: ['task-1', 'task-3'] }], alignedIds: ['task-1', 'task-3', 'task-4'], handoffAllowed: false });
  const shifted = [...output.rows];
  shifted[1] = { ...shifted[1], values: shifted[2].values };
  assert.deepEqual(auditFeatureRows(manifest, { ...output, rows: shifted }).issues, ['source-alignment']);
  assert.deepEqual(auditFeatureRows(manifest, { ...output, revision: 'stale' }).issues, ['feature-revision']);
  assert.deepEqual(auditFeatureRows(manifest, { ...output, settingsSha256: '0'.repeat(64) }).issues, ['feature-revision']);

  // An independent three-record slice checks alignment without an alias crossing.
  const slice = { ...manifest, rows: [manifest.rows[0], manifest.rows[1], manifest.rows[3]] };
  const aligned = { ...output, rows: [output.rows[0], output.rows[2]] };
  const sliceReceipt = auditFeatureRows(slice, aligned);
  assert.deepEqual(sliceReceipt.alignedIds, ['task-1', 'task-4']);
  assert.deepEqual(sliceReceipt.excluded, [{ id: 'task-2', reason: 'invalid record' }]);
  assert.equal(sliceReceipt.handoffAllowed, true);
  assert.deepEqual(auditFeatureRows(slice, { ...aligned, rows: [aligned.rows[0], { ...aligned.rows[1], id: 'task-2' }] }).issues,
    ['source-alignment']);
});
