import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fixturePins, inspectTeaching, inspectTerm } from '../../skills/research-data-preparation/scripts/check-pinned-vocabulary-candidates.mjs';
import { bridge, catalogReceipt, filingReceipt, measurementReceipt, resample, segmentTotal, seriesReceipt,
  surveyReceipt } from '../../skills/research-data-preparation/scripts/check-offline-data-comparability-receipts.mjs';

const sha256 = text => createHash('sha256').update(text).digest('hex');

test('reuse pinned lookup; retain distinct scoped placements, merge notes and exact excerpt locations', () => {
  const pins = fixturePins();
  const [ambiguous, unmapped] = inspectTeaching(pins.teaching, 'synonym', ['study glow', 'unlisted']);
  assert.deepEqual(ambiguous.candidates.map(c => [c.id, c.evidence[0].revision]), [
    ['ITEM:ARC', 'teaching-east-r3'], ['ITEM:CUBE', 'teaching-west-r8'],
  ]);
  assert.deepEqual([unmapped.input, unmapped.candidateState, unmapped.candidates], ['unlisted', 'zero', []]);
  assert.deepEqual(unmapped.sources.map(({ revision, sha256 }) => ({ revision, sha256 })), pins.teaching);
  assert.deepEqual(['unlisted', 'desk arc', 'reading light'].map(input =>
    inspectTerm(pins.vocabularies[0], 'alias', input).candidateState), ['zero', 'one', 'multiple']);

  const east = { revision: 'map-east-r4', placements: [
    { id: 'E-14', aliases: ['reading nook', 'old nook'], catalog: 'East', layout: 'East-1',
      position: 'B-2', status: 'reviewed-label' },
  ], merges: [{ from: 'old nook', to: 'E-14', status: 'reviewed-label' }] };
  const west = { revision: 'map-west-r3', placements: [
    { id: 'W-09', aliases: ['reading nook'], catalog: 'West', layout: 'West-2',
      position: 'F-9', status: 'provisional-label' },
    { id: 'W-09', aliases: ['reading nook'], catalog: 'West', layout: 'West-3', position: null,
      status: 'provisional-label' },
  ], merges: [{ from: 'obsolete sign', to: null, status: 'unresolved' }] };
  const held = [east, west];
  const query = { rowId: 'lesson-8', text: 'Use the reading nook today.', literal: 'reading nook' };
  const note = { status: 'defer', locator: { start: 8, end: 20 }, reason: 'placement not established' };
  const receipt = catalogReceipt(held, query, note);
  assert.deepEqual(receipt.original, query);
  assert.deepEqual(receipt.disposition, note);
  assert.deepEqual(receipt.candidates.map(c => [c.id, c.catalog, c.layout, c.position, c.revision]), [
    ['E-14', 'East', 'East-1', 'B-2', 'map-east-r4'], ['W-09', 'West', 'West-2', 'F-9', 'map-west-r3'],
    ['W-09', 'West', 'West-3', null, 'map-west-r3'],
  ]);
  const unreviewed = catalogReceipt(held, query);
  assert.equal(unreviewed.disposition.status, 'unreviewed');
  assert.equal(new Set(unreviewed.candidates.map(c => c.id)).size, 2);
  assert.equal(receipt.selectedPlacement, null);
  assert.equal(receipt.candidateState, 'multiple');
  assert.deepEqual(receipt.sources.map(s => s.sha256), held.map(s => sha256(JSON.stringify(s))));
  assert.throws(() => catalogReceipt(held, query, { ...note, locator: { start: 7, end: 20 } }), /locator/);
  assert.equal(catalogReceipt(held, { literal: 'E-14' }).candidateState, 'one');
  assert.equal(catalogReceipt(held, { literal: 'old nook' }).sources[0].mergeHistory[0].from, 'old nook');
  assert.deepEqual(receipt.candidates.map(c => c.status), ['reviewed-label', 'provisional-label', 'provisional-label']);
  const obsolete = catalogReceipt(held, { literal: 'obsolete sign' });
  assert.deepEqual([obsolete.original.literal, obsolete.candidateState, obsolete.selectedPlacement], ['obsolete sign', 'zero', null]);
  assert.deepEqual(obsolete.sources[1].mergeHistory, [{ from: 'obsolete sign', to: null, status: 'unresolved', revision: west.revision }]);
});

test('preserve the original and amendment, audit selection, and block incompatible arithmetic', () => {
  const issuer = 'FICT Workshop';
  const context = { period: '2090-Q1', currency: 'DEMO-A', unit: 'ones' };
  const makeFact = (accession, tag, scope, value, locator, segment) =>
    ({ accession, ...context, tag, scope, value, locator, ...(segment ? { segment } : {}) });
  const original = { issuer, period: context.period, accession: 'FICT-O', form: 'Q-DEMO', facts: [
    makeFact('FICT-O', 'earnings', 'consolidated', 10, 'O:1'),
    makeFact('FICT-O', 'earnings', 'segment', 4, 'O:2', 'west'),
  ] };
  const amended = { issuer, period: context.period, accession: 'FICT-A', form: 'Q-DEMO/A', amends: 'FICT-O', facts: [
    makeFact('FICT-A', 'earnings', 'consolidated', 12, 'A:1'), makeFact('FICT-A', 'earnings', 'segment', 4, 'A:2', 'west'),
    makeFact('FICT-A', 'earnings', 'segment', 8, 'A:3', 'east'), makeFact('FICT-A', 'cash', 'consolidated', 9, 'A:4'),
  ] };
  const selection = { accession: original.accession, rationale: 'replay what the original teaching comparison saw',
    comparison: 'as published versus the declared amendment' };
  const request = { issuer, period: context.period, ...selection };
  const receipt = filingReceipt([original, amended], request);
  assert.deepEqual(receipt.filings.map(f => [f.accession, f.form]), [['FICT-O', 'Q-DEMO'], ['FICT-A', 'Q-DEMO/A']]);
  assert.deepEqual(receipt.selection, selection);
  assert.deepEqual(receipt.restatements.map(r => [r.from, r.to, r.before.value, r.after.value]), [['FICT-O', 'FICT-A', 10, 12]]);
  assert.throws(() => filingReceipt([original, amended], { ...request, accession: undefined }), /exact accession/);
  assert.throws(() => filingReceipt([original, { ...amended, facts: [...amended.facts, amended.facts[0]] }], request), /distinct fact/);
  const [earnings, west, east, cash] = amended.facts;
  const aggregate = { ...context, accession: amended.accession, tag: 'earnings', segments: ['west', 'east'] };
  assert.equal(segmentTotal([west, east], aggregate).total, 12);
  for (const incompatible of [earnings, west, { ...east, accession: original.accession },
    { ...east, currency: 'DEMO-B' }, { ...east, period: '2090-Q2' }]) {
    assert.equal(segmentTotal([west, incompatible], aggregate).total, null);
  }
  const adjustment = { ...context, accession: amended.accession, value: 3 };
  assert.deepEqual(bridge(cash, earnings, [adjustment]), { amount: null, reason: 'incompatible context or untraced adjustment/input' });
  assert.equal(bridge(cash, earnings, [{ ...adjustment, locator: 'A:5' }]).amount, 12);
});

test('retain scoring and exclusion scope with the exact toy cleaned bytes', () => {
  const raw = JSON.stringify([
    { id: 'card-1', A: 5, B: 1, C: 2, attention: 'clear' },
    { id: 'card-2', A: 4, B: 4, C: 'skip', attention: 'clear' },
    { id: 'card-3', A: 2, B: null, C: 'skip', attention: 'clear' },
    { id: 'card-4', A: 3, B: 2, C: 1, attention: 'flag' },
    { id: 'card-5', A: 3, B: 3, C: 3, attention: 'flag' },
  ]);
  const decisions = [{ id: 'card-4', reason: 'fixture card marked as a duplicate submission' }];
  const definition = { revision: 'scale-r2', supersedes: 'scale-r1', reverse: 'B', minimum: 2 };
  const audited = surveyReceipt(raw, decisions, definition);
  assert.deepEqual(JSON.parse(audited.cleanedBytes), [
    { id: 'card-1', coded: { A: 5, B: 5, C: 2 }, answered: 3, attention: 'clear', score: 4 },
    { id: 'card-2', coded: { A: 4, B: 2, C: 'skip' }, answered: 2, attention: 'clear', score: 3 },
    { id: 'card-3', coded: { A: 2, B: null, C: 'skip' }, answered: 1, attention: 'clear', score: null },
    { id: 'card-5', coded: { A: 3, B: 3, C: 3 }, answered: 3, attention: 'flag', score: 3 },
  ]);
  const cleanedSha256 = sha256(audited.cleanedBytes);
  assert.notEqual(cleanedSha256, sha256(raw));
  assert.equal(audited.rawSha256, sha256(raw));
  assert.equal(audited.cleanedSha256, cleanedSha256);
  assert.deepEqual(audited.codebook, { ...definition, structuralSkip: 'skip', accidentalBlank: null, cleanedSha256 });
  assert.deepEqual(audited.attrition, { input: 5, rules: [{ rule: 'recorded discretionary attention exclusion', count: 1,
    decisions }], retained: 4, scored: 3, cleanedSha256 });
  assert.deepEqual(audited.reliability, { status: 'not-estimated', reason: 'fictional demonstration, no reliability estimate',
    basis: 'complete retained rows only', ids: ['card-1', 'card-5'], cleanedSha256 });
  assert.notEqual(surveyReceipt(raw, decisions, { ...definition, revision: 'scale-r3', minimum: 3 }).cleanedSha256, cleanedSha256);
});

test('retain raw labels and event values and reject permuted channels or columns', () => {
  const held = { channels: ['left-counter', 'right-counter'], events: [{ id: 'tick-1', values: [3, 7] },
    { id: 'tick-2', values: [8, 2] }] };
  const before = JSON.stringify(held);
  const proposed = { channels: [...held.channels], events: [{ id: 'tick-1', values: [6, 14] }, { id: 'tick-2', values: [16, 4] }] };
  const transform = value => value * 2;
  const accepted = measurementReceipt(held, proposed, transform);
  assert.deepEqual(accepted.raw, JSON.parse(before));
  assert.deepEqual(accepted.derived, { ...proposed, representation: 'transformed' });
  assert.equal(measurementReceipt(held, { ...proposed, channels: [...proposed.channels].reverse() }, transform).derived, null);
  assert.equal(measurementReceipt(held, { ...proposed, events: proposed.events.map(e => ({ ...e,
    values: [...e.values].reverse() })) }, transform).derived, null);
  assert.equal(JSON.stringify(held), before);
});

test('replay saved pages as of a cutoff and require explicit homogeneous resampling', () => {
  const january = '2090-01-31';
  const february = '2090-02-28';
  const march = '2090-03-31';
  const flow = { series: 'FICT deliveries', unit: 'crates', frequency: 'monthly', kind: 'flow', transformation: 'raw' };
  const old = { ...flow, observed: january, available: '2090-02-02', revision: 'r1', value: 5 };
  const revised = { ...old, available: '2090-04-04', revision: 'r2', value: 90 };
  const otherUnit = { ...old, unit: 'bundles', value: 13 };
  const stock = { series: 'FICT inventory', unit: 'crates', frequency: 'quarterly', kind: 'stock', transformation: 'raw',
    observed: march, available: '2090-04-01', revision: 'r3', value: 30 };
  const pages = [{ number: 1, rows: [old, { ...old, observed: february, available: '2090-03-02', value: 7 }] },
    { number: 2, rows: [revised, otherUnit, stock, { ...old, observed: march, available: '2090-04-02', value: 9 }] }];
  const receipt = seriesReceipt(pages, 2, '2090-04-02');
  assert.deepEqual(receipt.coverage, pages.map(p => ({ number: p.number, count: p.rows.length, sha256: sha256(JSON.stringify(p)) })));
  assert.deepEqual(receipt.selected.find(r => r.series === flow.series && r.unit === flow.unit && r.observed === january), { ...old, page: 1 });
  assert.equal(receipt.revisions.find(r => r.revision === 'r2').disposition, 'after-cutoff');
  const later = seriesReceipt(pages, 2, '2090-04-04');
  assert.equal(later.revisions.find(r => r.revision === 'r2').disposition, 'selected');
  assert.equal(later.revisions.find(r => r.page === 1 && r.observed === january).disposition, 'superseded');
  assert.throws(() => seriesReceipt([pages[0], pages[0]], 2, '2090-04-02'), /page coverage/);
  assert.throws(() => seriesReceipt([pages[0]], 2, '2090-04-02'), /page coverage/);
  const crates = receipt.selected.filter(r => r.kind === 'flow' && r.unit === 'crates');
  const bundles = receipt.selected.filter(r => r.unit === 'bundles');
  const stocks = receipt.selected.filter(r => r.kind === 'stock');
  assert.throws(() => resample([...crates, ...bundles], [january, february, march], 'sum'), /Incompatible/);
  assert.throws(() => resample([...crates, ...stocks], [january, february, march]), /Incompatible/);
  assert.throws(() => resample(crates, [january, february, march]), /explicit/);
  assert.throws(() => resample(stocks, [march], 'sum'), /explicit/);
  assert.throws(() => resample(crates.slice(1), [january, february, march], 'sum'), /exact observation grid/);
  assert.deepEqual(resample(crates, [january, february, march], 'sum'), { policy: 'sum', observations: crates, value: 21 });
  assert.deepEqual(resample(stocks, [march], 'last'), { policy: 'last', observations: [{ ...stock, page: 2 }], value: 30 });
});
