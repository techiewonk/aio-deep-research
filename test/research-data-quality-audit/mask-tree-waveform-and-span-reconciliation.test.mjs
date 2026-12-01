import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { auditMaskMeasurements, auditTreeArchive, auditLabelEvidence, compareStoredSeries, reconcilePairReceipts,
  waveformReceipt, auditIndexedSpans } from '../../skills/research-data-quality-audit/scripts/check-mask-tree-label-clock-and-index-receipts.mjs';
import { observationReceipt } from '../../skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs';
import { auditSnapshots } from '../../skills/research-data-quality-audit/scripts/check-archive-recording-tile-and-snapshot-audits.mjs';
import { reviewCoverage, trackReferenceSha256 } from '../../skills/research-data-quality-audit/scripts/check-grid-unit-and-coverage.mjs';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const pin = value => {
  const bytes = JSON.stringify(value);
  return { bytes, sha256: sha(bytes) };
};

test('synthetic masks withhold merges and orphans and bind each retained area to exact pixels', () => {
  const image = 'AA.B.CC\nAA.B...';
  const expected = sha('AA.B.CC\nAA.B...');
  const masks = [
    { id: 'combined', pixels: [[0, 0], [1, 0], [0, 1], [1, 1], [3, 0], [3, 1]] },
    { id: 'clean', pixels: [[5, 0], [6, 0]] },
  ];
  const good = { id: 'm3', maskId: 'clean', area: 2 };
  const rows = [{ id: 'm1', maskId: 'combined', area: 6 }, { id: 'm2', maskId: 'absent', area: 1 }, good];
  const audit = auditMaskMeasurements(image, expected, masks, rows);
  assert.deepEqual(audit.findings, [{ id: 'combined', reason: 'merged-mask', labels: ['A', 'B'] },
    { id: 'm1', reason: 'withheld-region' }, { id: 'm2', reason: 'orphan-measurement' }]);
  assert.deepEqual(audit.retained, [{ ...good, imageSha256: expected, region: { label: 'C', pixels: [[5, 0], [6, 0]] } }]);
  assert.deepEqual(auditMaskMeasurements(image + '\n', expected, masks, rows), { status: 'image-unbound' });
});

test('archival tree binds alignment and preserves branch support across a root change', () => {
  const tree = { revision: 'tree1', alignmentRevision: 'alignment1', inferenceRecord: 'method1', root: 'q', edges: [
    { a: 'p', b: 'a', support: null }, { a: 'p', b: 'b', support: null }, { a: 'p', b: 'q', support: '0.90' },
    { a: 'q', b: 'c', support: null }, { a: 'q', b: 'extra', support: null },
  ] };
  const alignment = { inputRevision: 'cards1', revision: 'alignment1', tips: ['a', 'b', 'c', 'd'] };
  const report = auditTreeArchive(tree, alignment, 'p');
  assert.equal(report.status, 'flagged');
  assert.deepEqual([report.unmatchedTips, report.missingTips], [['extra'], ['d']]);
  assert.deepEqual([report.archivedRoot, report.declaredRoot, report.rootingChanged], ['p', 'q', true]);
  assert.deepEqual(report.branchEvidence, tree.edges);
  assert.equal(report.branchEvidence[2].support, '0.90');
  assert.equal(report.directionalInference, 'withheld');
  assert.equal(auditTreeArchive(tree, alignment, 'q').rootingChanged, false);
  assert.equal(auditTreeArchive(tree, { ...alignment, revision: 'alignment2' }, 'p').status, 'unbound-archive');
});

test('two fictional cluster batches retain source markers and the full supplied posterior', () => {
  const cluster = (id, batch, condition, p, values) => ({ id, batch, condition, reference: 'catalog1',
    markers: values.map((value, i) => ({ id: `mark-${i}`, source: 'marker-table1', value })),
    posterior: [{ id: 'type-A', probability: p }, { id: 'type-B', probability: 1 - p }] });
  const rows = [cluster('a', 'one', 'common', 0.95, [8, 0]), cluster('b', 'two', 'common', 0.9, [9, 1]),
    cluster('c', 'two', 'only-two', 0.52, [4, 4])];
  const policy = { minConfidence: 0.8, minMargin: 0.2 };
  const report = auditLabelEvidence(rows, policy);
  assert.deepEqual(report.confounded, ['only-two']);
  assert.deepEqual(report.conditionSupport, [{ condition: 'common', batches: ['one', 'two'] }, { condition: 'only-two', batches: ['two'] }]);
  assert.deepEqual(report.assignments[0], { ...rows[0], status: 'supported', label: 'type-A', alternatives: ['type-B'] });
  assert.deepEqual(report.assignments[2], { ...rows[2], status: 'uncertain', label: null, alternatives: ['type-A', 'type-B'] });
  assert.equal(report.harmonization, 'not-established');
});

test('stored sources agree in change direction but not magnitude', () => {
  const series = (id, values) => ({ id, rows: values.map((value, i) => ({ id: `period-${i}`, value })) });
  const a = series('counter-a', [10, 14, 12, 12]);
  const b = series('counter-b', [30, 38, 34, 34]);
  const report = compareStoredSeries(a, b, 1);
  assert.deepEqual(report.series, [a, b]);
  assert.deepEqual(report.changes.map(r => [r.left, r.right]), [[4, 8], [-2, -4], [0, 0]]);
  assert.deepEqual([report.direction, report.magnitude], ['pass', 'fail']);
  const reverse = compareStoredSeries(a, series('counter-b', [30, 26, 28, 28]), 0);
  assert.deepEqual([reverse.direction, reverse.magnitude], ['fail', 'pass']);
});

test('pair metadata and precomputed stage counts are checked without reading contents', () => {
  const files = [{ id: 'a-1', pair: 'one', side: 'left' }, { id: 'a-2', pair: 'one', side: 'right' },
    { id: 'b-1', pair: 'two', side: 'left' }];
  const stages = [{ id: 'received', count: 12 }, { id: 'kept', count: 9 }, { id: 'reported', count: 7 }];
  const result = reconcilePairReceipts(files, 'ref-A', { reference: 'ref-B' }, stages);
  assert.deepEqual(result.findings, [{ id: 'two', reason: 'missing-mate' },
    { reason: 'reference-mismatch', expectedReference: 'ref-A', observed: 'ref-B' }]);
  assert.deepEqual(result.stages, stages);
  assert.deepEqual(result.attrition, [{ from: 'received', to: 'kept', lost: 3 }, { from: 'kept', to: 'reported', lost: 2 }]);
  assert.equal(result.totalLost, 5);
  assert.equal(reconcilePairReceipts(files, 'ref-A', { reference: 'ref-A' }, [...stages].reverse()).totalLost, null);
});

const segments = value => [0, 20].map(offset => Array.from({ length: 16 }, (_, i) => ({
  tick: offset + i, ms: 125 * (offset + i), value: value(i),
})));

test('timestamp controls reject the declared clock and reconcile pulse rate and amplitude without crossing a gap', () => {
  const signal = segments(i => i % 4 === 1 ? 3 : 0);
  const events = [1, 5, 9, 13, 17, 21, 25, 29, 33].map(tick => ({ id: `pulse-${tick}`, tick, ms: tick * 125, amplitude: 3 }));
  const report = waveformReceipt(signal, events, 16);
  assert.equal(report.observedHz, 8);
  assert.deepEqual(report.findings, [{ reason: 'sample-rate-mismatch' }, { reason: 'gap', start: 16, end: 20 },
    { id: 'pulse-17', reason: 'event-in-gap' }]);
  assert.deepEqual(report.pulseFeatures, [
    { timesMs: [125, 625, 1125, 1625], amplitudes: [3, 3, 3, 3], rateHz: 2 },
    { timesMs: [2625, 3125, 3625, 4125], amplitudes: [3, 3, 3, 3], rateHz: 2 },
  ]);
});

test('two-frequency control recovers each peak in each segment using the reconciled clock', () => {
  const signal = segments(i => 2 * Math.sin(2 * Math.PI * i / 8) + Math.cos(2 * Math.PI * 3 * i / 8));
  const report = waveformReceipt(signal, [], 16);
  assert.deepEqual(report.findings, [{ reason: 'sample-rate-mismatch' }, { reason: 'gap', start: 16, end: 20 }]);
  assert.equal(report.spectra.length, 2);
  for (const peaks of report.spectra) {
    assert.deepEqual(peaks.map(p => p.hz), [1, 3]);
    peaks.forEach(({ amplitude }, i) => assert.ok(Math.abs(amplitude - [2, 1][i]) < 1e-10));
  }
});

test('indexed spans bind the exact archive and distinguish endpoint, overlap pairs and union coverage', () => {
  const reference = 'map-A';
  const axis = 'strip';
  const row = (id, start, end, endpoints = '[start,end)') => ({ id, axis, reference, endpoints, start, end });
  const source = { reference, axis, length: 10, intervals: [row('a', 0, 5), row('b', 3, 6, '[first,last]'),
    row('c', 4, 8), row('touch', 8, 10)] };
  const indexFor = object => ({ reference, sourceSha256: pin(object).sha256 });
  const index = indexFor(source);
  const query = row('query', 1, 8);
  const report = auditIndexedSpans(source, index, query);
  assert.deepEqual([report.status, report.hits, report.pairs, report.covered],
    ['checked', ['a', 'b', 'c'], [['a', 'b'], ['a', 'c'], ['b', 'c']], 7]);
  assert.deepEqual(report.clipped, [{ id: 'a', start: 1, end: 5 }, { id: 'b', start: 2, end: 6 }, { id: 'c', start: 4, end: 8 }]);
  assert.deepEqual(auditIndexedSpans(source, index, row('query', 2, 8, '[first,last]')), report);
  assert.deepEqual(auditIndexedSpans(source, index, row('end', 8, 10)).hits, ['touch']);
  const replaceLast = last => ({ ...source, intervals: [...source.intervals.slice(0, -1), last] });
  const overflow = replaceLast(row('touch', 8, 11));
  assert.equal(auditIndexedSpans(overflow, index, query).status, 'stale-index');
  assert.equal(auditIndexedSpans(overflow, indexFor(overflow), query).status, 'invalid-interval-contract');
  const mixed = replaceLast({ ...row('touch', 8, 10), reference: 'map-B' });
  assert.equal(auditIndexedSpans(mixed, indexFor(mixed), query).status, 'reference-mismatch');
  assert.equal(auditIndexedSpans(source, index, { ...query, reference: 'map-B' }).status, 'reference-mismatch');
  assert.equal(auditIndexedSpans(source, null, query).status, 'missing-index');
});

test('existing snapshot ledger adds disjoint numerators and denominators, withholding incomplete totals', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `card-${i + 1}`);
  const expected = pin({ cutoff: 10, rows: ids.map(id => ({ id })) });
  const observed = pin(ids.map((id, i) => i === 11 ? { id, kind: 'closed-no-match' } : { id, kind: 'observed', at: i === 1 ? 11 : 10 }));
  const small = { id: 'small', window: 'finalized', members: ids.slice(0, 2) };
  const large = { id: 'large', window: 'finalized', members: ids.slice(2) };
  const report = auditSnapshots(expected, observed, pin([small, large]));
  assert.deepEqual(report.parts, [{ id: 'small', numerator: 1, denominator: 2 }, { id: 'large', numerator: 9, denominator: 10 }]);
  assert.deepEqual(report.total, { numerator: 10, denominator: 12, residual: 2 });
  assert.deepEqual(report.byId.map(r => [r.id, r.disposition]), ids.map((id, i) => [id, i === 1 ? 'timing' : i === 11 ? 'closed-no-match' : 'on-time']));
  for (const [scope, reason] of [[[small, { ...large, members: [ids[0], ...large.members] }], 'overlap'],
    [[small, { ...large, window: 'pending' }], 'pending'], [[small], 'out-of-scope']]) {
    const blocked = auditSnapshots(expected, observed, pin(scope));
    assert.equal(blocked.total, null);
    assert.ok(blocked.blockers.some(b => b.reason === reason));
  }
});

test('existing triage distinguishes dispersed template-like text, a benign burst, and untimed boilerplate', () => {
  const rows = [{ id: 't1', text: 'Open after lunch', day: '2030-01-02' }, { id: 't2', text: ' open  after lunch ', day: '2030-01-22' },
    { id: 'a', text: 'Check the shelves', day: '2030-01-14' }, { id: 'b', text: 'Sweep the floor', day: '2030-01-14' },
    { id: 'c', text: 'Hinge repaired', day: '2030-01-14' }, { id: 'p1', text: 'Workshop notice', day: '2030-01-02' },
    { id: 'p2', text: 'Workshop notice' }];
  const overrides = [{ id: 'a', decision: 'retain', reason: 'Same-day room inventory in the fictional log.' }];
  const report = observationReceipt(rows, { boilerplate: ['workshop notice'], burstMin: 3 }, overrides);
  assert.deepEqual(report, { copies: [['t1', 't2']], bursts: [['a', 'b', 'c']], overlap: [], boilerplate: ['p1', 'p2'],
    timingUnassessed: ['p2'], overrides });
});

test('existing coverage track rejects another ruler and preserves exact zero and missing bins', () => {
  const ref = { axisId: 'strip', binWidth: 5, binCount: 4 };
  const counts = { objectId: 'tallies', referenceSha256: trackReferenceSha256(ref), values: [2, 0, null, 3] };
  const denominator = { objectId: 'exposure', value: 4 };
  assert.deepEqual(reviewCoverage({ ...ref, axisId: 'other' }, counts, denominator), { status: 'blocked', reason: 'reference-mismatch' });
  const report = reviewCoverage(ref, counts, denominator);
  assert.equal(report.status, 'plotted');
  assert.equal(report.lineage.referenceSha256, counts.referenceSha256);
  const locators = ['strip:[0,5)', 'strip:[5,10)', 'strip:[10,15)', 'strip:[15,20)'];
  assert.deepEqual(report.bins, locators.map((locator, i) => ({ locator, fraction: [0.5, 0, null, 0.75][i] })));
  assert.deepEqual(report.plot.split('\n').slice(1), locators.map((locator, i) => `${locator} ${['##########', '.', 'gap', '###############'][i]}`));
  assert.equal(report.total, 1.25);
});
