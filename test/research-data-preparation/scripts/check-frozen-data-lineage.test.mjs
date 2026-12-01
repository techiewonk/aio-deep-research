import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import {
  accessionReceipt, compareStrips, pairedCodebook, referenceReceipt, retiredAliasReceipt,
  toyCrystalAudit, traceReceipt, waveformWindows,
} from '../../../skills/research-data-preparation/scripts/check-frozen-data-lineage.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('S-749aa24336118743: align the pinned park strips before masking and differencing', () => {
  const px = (red, nir, cloud = false) => ({ red, nir, cloud });
  const before = { revision: 'park@1', grid: 'park-unit-v1', origin: 0, pixels: [
    px(.2, .4), px(.3, .3), px(.2, .6), px(.2, .6), px(.4, .4), px(.1, .3),
  ] };
  const after = { revision: 'park@2', grid: 'park-unit-v1', origin: 1, pixels: [
    px(.3, .3), px(.2, .6), px(.8, .2, true), px(.2, .6), px(.1, .3), px(.5, .5),
  ] };
  const receipt = compareStrips(before, after);
  assert.deepEqual(receipt.revisions, ['park@1', 'park@2']);
  assert.deepEqual(receipt.origins, [0, 1]);
  assert.deepEqual(receipt.pixels.map(({ x, status }) => [x, status]), [
    [0, 'outside-overlap'], [1, 'compared'], [2, 'compared'], [3, 'cloud'], [4, 'compared'], [5, 'compared'], [6, 'outside-overlap'],
  ]);
  assert.deepEqual([0, 1, 2, 3, 5, 6].map(x => receipt.pixels[x].delta), [null, 0, 0, null, 0, null]);
  assert.ok(Math.abs(receipt.pixels[4].delta - .5) < 1e-12);
  assert.deepEqual(receipt.pixels[3].right, { column: 2, red: .8, nir: .2, cloud: true });
  assert.notEqual(compareStrips(before, { ...after, origin: 0 }).pixels[1].delta, 0);
  assert.notEqual(compareStrips(before, { ...after, pixels: after.pixels.map(p => ({ ...p, cloud: false })) }).pixels[3].delta, 0);
  assert.throws(() => compareStrips(before, { ...after, grid: 'unknown' }), /grid/);
});

test('S-764537c77f5fd119: paired codebook binds identical fields and digests to exact rows', () => {
  const input = {
    observations: [
      { observation: 'A', station: 'desk', minutes: 3, code: 97, eligible: true },
      { observation: 'B', station: 'absent', minutes: 8, code: 1, eligible: true },
      { observation: 'C', station: 'desk', minutes: 5, code: 1, eligible: false },
    ],
    rooms: [{ station: 'desk', zone: 'north' }], factorsCsv: 'zone,label\nnorth,2\n', descriptions: { 1: 'recorded' },
  };
  const output = '[{"id":"A","minutes":3,"code":97,"factor":2,"adjusted":6},{"id":"B","minutes":8,"code":1,"factor":null,"adjusted":null}]';
  const { json, markdown, output: actual } = pairedCodebook(input);
  const { receipt, fields } = JSON.parse(json);
  assert.equal(actual, output);
  assert.equal(receipt.outputSha256, sha(output));
  assert.ok(markdown.includes(`Output SHA-256: ${sha(output)}`));
  assert.deepEqual(receipt.sources, {
    observations: sha(JSON.stringify(input.observations)), rooms: sha(JSON.stringify(input.rooms)),
    factors: sha(input.factorsCsv), descriptions: sha(JSON.stringify(input.descriptions)),
  });
  for (const [name, digest] of Object.entries(receipt.sources)) assert.ok(markdown.includes(`Source ${name} SHA-256: ${digest}`));
  assert.deepEqual(markdown.split('\n').filter(line => line.startsWith('| toy-lesson:')).map(line => line.slice(2).split(' | ').slice(0, 2)),
    fields.map(({ id, fieldSha256 }) => [id, fieldSha256]));
  for (const { fieldSha256, ...entry } of fields) assert.equal(fieldSha256, sha(JSON.stringify(entry)));
  const code = fields.find(f => f.name === 'code');
  assert.deepEqual(code.unresolved, [97]);
  assert.equal(Object.hasOwn(code.descriptions, 97), false);
  assert.ok(markdown.split('\n').some(line => line.startsWith('| toy-lesson:code ') && line.includes(' | 97 | ')));
  assert.deepEqual(fields.find(f => f.name === 'adjusted').locators, ['observations#/minutes', 'field:factor']);
  assert.deepEqual(receipt.filters[0].excluded, [{ id: 'C', reason: 'not-eligible' }]);
  assert.deepEqual(receipt.joins.map(j => [j.matchedLeft, j.unmatchedLeft, j.worklist.outputRows]), [[1, 1, 2], [1, 1, 2]]);
  assert.ok(markdown.includes('Join 2: 1 matched, 1 unmatched of 2; 2 output rows.'));
});

test('S-7f9402147d6bfbd8: response revision gates processing without losing either locator', () => {
  const event = { eventId: 'E9', locator: 'toy:catalog@4#E9' };
  const trace = { eventId: 'E9', locator: 'toy:wave@2#A', responseRevision: 'meter@3', gain: 2, samples: [4, 6, 2] };
  const [good, held] = traceReceipt([event], [trace, { eventId: 'E9', locator: 'toy:wave@2#B' }]);
  assert.deepEqual(good, { eventId: 'E9', eventLocator: event.locator, waveformLocator: trace.locator,
    responseRevision: 'meter@3', status: 'retained', history: [{ operation: 'scale', gain: 2 },
      { operation: 'subtract-first-scaled-sample', value: 8 }], samples: [0, 4, -4] });
  assert.deepEqual(held, { eventId: 'E9', eventLocator: event.locator, waveformLocator: 'toy:wave@2#B',
    responseRevision: null, status: 'quarantined', reason: 'missing-response-revision', history: [] });
  assert.throws(() => traceReceipt([], [trace]), /event link/);
});

test('S-b6d4174aae5a2348: recover periodic cubic symmetry and flag occupancy independently', () => {
  const cell = (fractional, occupancy = 1, species = 'A') => ({ metric: 'unit-cubic', declaredOperations: 48, sites: [{ species, fractional, occupancy }] });
  const a = cell([0, 0, 0]);
  const b = cell([1.00001, -2, 3]);
  const equivalent = toyCrystalAudit(a, b, .0001);
  assert.deepEqual(equivalent.sites, [...a.sites, ...b.sites]);
  assert.deepEqual(equivalent.symmetry, [48, 48]);
  assert.equal(equivalent.declaredSymmetryMatches, true);
  assert.equal(equivalent.speciesMatch, true);
  assert.equal(equivalent.positionsMatch, true);
  assert.equal(equivalent.occupancyIssue, false);
  assert.equal(toyCrystalAudit(a, b, .000001).declaredSymmetryMatches, false);
  assert.equal(toyCrystalAudit(a, cell(b.sites[0].fractional, 1.1), .0001).occupancyIssue, true);
  assert.equal(toyCrystalAudit(a, cell([1, 0, 0], .5), .0001).occupancyIssue, true);
  assert.equal(toyCrystalAudit(a, cell([0, 0, 0], 1, 'B'), .0001).speciesMatch, false);
});

test('S-c7cee75ff759a36d: diagnose both alignment blockers and trace windows to the mask', () => {
  const wave = { revision: 'signal@1', rateHz: 5, expectedRateHz: 10, expectedTrigger: 2, trigger: 3,
    samples: [2, 4, null, 8, 10, 12], artifacts: [4], windows: [
      { id: 'clear', start: 0, end: 2 }, { id: 'gap', start: 2, end: 4 }, { id: 'artifact', start: 4, end: 6 },
    ] };
  const held = waveformWindows(wave);
  assert.deepEqual(held.blockers, ['sample-rate-mismatch', 'event-offset']);
  assert.equal(held.errorSamples, 1);
  assert.equal(held.errorSecondsOnDeclaredGrid, .2);
  assert.deepEqual(held.missingCoverage, { missing: 1, total: 6 });
  assert.deepEqual(held.features, []);
  assert.deepEqual(waveformWindows({ ...wave, rateHz: 10 }).features, []);
  assert.deepEqual(waveformWindows({ ...wave, trigger: 2 }).features, []);
  const corrected = waveformWindows({ ...wave, revision: 'signal@2', rateHz: 10, trigger: 2 });
  assert.equal(corrected.revision, 'signal@2');
  assert.equal(corrected.errorSamples, 0);
  assert.deepEqual(corrected.blockers, []);
  assert.deepEqual(corrected.ledger, [{ index: 2, reasons: ['missing'] }, { index: 4, reasons: ['artifact'] }]);
  assert.deepEqual(corrected.coverage.map(w => [w.id, w.maskedIndices]), [['clear', []], ['gap', [2]], ['artifact', [4]]]);
  assert.deepEqual(corrected.features, [{ window: 'clear', mean: 3 }]);
});

test('S-cb0c0b55b59caf6c: series-only search and two-platform sample join with independent label check', () => {
  const study = { id: 'SERIES-1', revision: 'r3' };
  const platforms = [{ platform: 'METER-A', release: 'r1' }, { platform: 'METER-B', release: 'r2' }];
  const samples = platforms.map((p, i) => ({ ...p, study: study.id, studyRevision: study.revision, sample: `SAMPLE-${i + 1}`, label: `Class-${i + 1}` }));
  const fixture = { study, platforms, samples, term: 'desk', date: '2044-06-07', catalog: [
    { id: 'SERIES-1', kind: 'series', term: 'desk' }, { id: 'SAMPLE-1', kind: 'sample', term: 'desk' },
    { id: 'SERIES-2', kind: 'series', term: 'chair' },
  ] };
  const clean = accessionReceipt({ ...fixture, matrix: samples });
  assert.deepEqual(clean.query, { term: 'desk', recordType: 'series', date: '2044-06-07' });
  assert.deepEqual(clean.seriesIds, ['SERIES-1']);
  assert.deepEqual(clean.linked.map(l => [l.series, l.seriesRevision, l.sample, l.platform, l.release, l.label]), [
    ['SERIES-1', 'r3', 'SAMPLE-1', 'METER-A', 'r1', 'Class-1'], ['SERIES-1', 'r3', 'SAMPLE-2', 'METER-B', 'r2', 'Class-2'],
  ]);
  const swapped = accessionReceipt({ ...fixture, matrix: [samples[0], { ...samples[1], ...platforms[0], label: 'Class-1' }] });
  assert.equal(swapped.counts.linked, 1);
  assert.deepEqual(swapped.issues, [{ kind: 'platform-link-mismatch', sample: 'SAMPLE-2', expected: 'METER-B', actual: 'METER-A' }]);
  const mislabeled = accessionReceipt({ ...fixture, matrix: [samples[0], { ...samples[1], label: 'Class-1' }] });
  assert.equal(mislabeled.counts.linked, 1);
  assert.deepEqual(mislabeled.issues, [{ kind: 'label-mismatch', sample: 'SAMPLE-2', expected: 'Class-2', actual: 'Class-1' }]);
});

const reference = (organism, rows) => ({
  organism, release: 'classroom@8', source: 'toy:annotation-cache', background: ['A', 'B', 'C'], usage: 'fictional-fixture-only',
  mappings: rows.map(([alias, id, tag = organism, release = 'classroom@8']) => ({ alias, id, organism: tag, release, source: 'toy:annotation-cache' })),
  terms: [{ organismId: 'organism:lesson-1', referenceId: 'reference:lesson-1', members: ['A', 'C', 'outside', 'A'] }],
});

test('S-d4d71838db14c132: cached yeast-labelled teaching receipt, denominators and withheld output', () => {
  const input = { ...reference('yeast', [['first', 'A'], ['second', 'B'], ['foreign', 'C', 'other']]),
    inputs: ['first', 'second', 'missing', 'foreign'] };
  const r = referenceReceipt(input);
  assert.equal(r.release, 'classroom@8');
  assert.deepEqual(r.decisions.map(d => [d.input, d.status]), [['first', 'mapped'], ['second', 'mapped'],
    ['missing', 'unmapped'], ['foreign', 'species-mismatch']]);
  assert.deepEqual(r.summary, { background: ['A', 'B', 'C'], accepted: ['A', 'B'], distinctAccepted: 2,
    counts: [{ organismId: 'organism:lesson-1', referenceId: 'reference:lesson-1', acceptedInTerm: 1,
      termDenominator: 2, acceptedDenominator: 2, universeDenominator: 3 }] });
  const noBackground = referenceReceipt({ ...input, background: undefined });
  assert.equal(noBackground.summary, null);
  assert.equal(noBackground.reason, 'missing-background');
  assert.deepEqual(noBackground.decisions, r.decisions);
  assert.equal(referenceReceipt({ ...input, usage: undefined }).exportStatus, 'blocked-unrecorded-terms');
  assert.throws(() => referenceReceipt({ ...input, release: '' }), /Unpinned reference/);
});

test('S-d481838ce46ac067: release, alias dispositions, stable IDs and distinct counts', () => {
  const input = { ...reference('human', [['one', 'A'], ['duplicate', 'A'], ['ambiguous', 'B'], ['ambiguous', 'C'],
    ['foreign', 'B', 'other'], ['stale', 'C', 'human', 'classroom@7']]),
    inputs: ['one', 'duplicate', 'ambiguous', 'missing', 'foreign', 'stale'] };
  const r = referenceReceipt(input);
  assert.deepEqual(r.decisions[0], { input: 'one', status: 'mapped', candidates: ['A'], organism: 'human',
    release: 'classroom@8', source: 'toy:annotation-cache' });
  assert.deepEqual(r.decisions.map(d => [d.input, d.status, d.candidates]), [
    ['one', 'mapped', ['A']], ['duplicate', 'mapped', ['A']], ['ambiguous', 'ambiguous', ['B', 'C']],
    ['missing', 'unmapped', []], ['foreign', 'species-mismatch', []], ['stale', 'unmapped', []],
  ]);
  assert.deepEqual(r.summary.background, input.background);
  assert.deepEqual(r.summary.accepted, ['A']);
  assert.equal(r.summary.distinctAccepted, 1);
  assert.equal(r.summary.counts[0].acceptedInTerm, 1);
  assert.equal(r.summary.counts[0].termDenominator, 2);
});

test('S-d481838ce46ac067: ambiguous retired plant-labelled alias preserves both candidates and flags the interval', () => {
  const candidates = [
    { alias: 'old-label', id: 'new-1', catalog: 'plant-toy', release: 'r2', reviewed: true, start: 1, end: 4 },
    { alias: 'old-label', id: 'new-2', catalog: 'plant-toy', release: 'r2', reviewed: false, start: 2, end: 6 },
  ];
  const r = retiredAliasReceipt(candidates, { alias: 'old-label', length: 5 });
  assert.equal(r.status, 'ambiguous');
  assert.deepEqual(r.rows, candidates.map((candidate, i) => ({ ...candidate, intervalStatus: i ? 'out-of-range' : 'in-range' })));
});
