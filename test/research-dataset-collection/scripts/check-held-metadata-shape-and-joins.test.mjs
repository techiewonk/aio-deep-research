import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkHeldMetadata } from '../../../skills/research-dataset-collection/scripts/check-held-metadata-shape-and-joins.mjs';

const check = (kind, data) => checkHeldMetadata({ schemaVersion: 1, kind, data });
const cohort = (build = 'Grid-B', unknown = false, groups = []) => check('cohort', {
  pair: [
    { name: 'Slot-X', role: 'catalog', source: 'Shelf-A', release: 'R1', build: 'Grid-A', license: { status: 'recorded', label: 'Mock-Terms-A' } },
    { name: 'Slot-X', role: 'proxy', source: 'Shelf-B', release: 'R2', build,
      license: unknown ? { status: 'unknown', label: null } : { status: 'recorded', label: 'Mock-Terms-B' } },
  ],
  groups,
});
const groups = () => [
  { group: 'Tray-A', eligible: 12, profiled: 8, observations: 0 },
  { group: 'Tray-B', eligible: 5, profiled: 0, observations: null },
];

function checkCohortCombined(data) {
  assert.deepEqual(data.profiles, [
    { group: 'Tray-A', eligible: 12, profiled: 8, observations: 0, state: 'profiled-zero' },
    { group: 'Tray-B', eligible: 5, profiled: 0, observations: null, state: 'unprofiled' },
  ]);
  assert.deepEqual(data.comparison, { status: 'withheld', mismatches: ['build'], equivalence: null });
  assert.deepEqual(data.handoff, { status: 'withheld', unknownLicenseRoles: ['proxy'] });
  assert.deepEqual(cohort('Grid-A', true).comparison, { status: 'labels-aligned-only', mismatches: [], equivalence: null });
  assert.equal(cohort('Grid-A', true).handoff.status, 'withheld');
  assert.equal(cohort().comparison.status, 'withheld');
  assert.equal(cohort().handoff.status, 'license-recorded-only');
}

test('31c7b09257bf04a434c14dde83dbbc2ed32a827187cbd3ffa69062b7d97115b4 original', () => {
  const receipt = cohort();
  assert.deepEqual(receipt.pair.map(({ name, role, source, release, build, license }) => [name, role, source, release, build, license]), [
    ['Slot-X', 'catalog', 'Shelf-A', 'R1', 'Grid-A', { status: 'recorded', label: 'Mock-Terms-A' }],
    ['Slot-X', 'proxy', 'Shelf-B', 'R2', 'Grid-B', { status: 'recorded', label: 'Mock-Terms-B' }],
  ]);
  assert.deepEqual(receipt.comparison, { status: 'withheld', mismatches: ['build'], equivalence: null });
});

test('31c7b09257bf04a434c14dde83dbbc2ed32a827187cbd3ffa69062b7d97115b4 consolidated', () => {
  checkCohortCombined(cohort('Grid-B', true, groups()));
});

test('5b825e0ffa9ccb6611497463a252ec58084ce79fc54589572efad71ee7e3e29d original', () => {
  const receipt = cohort('Grid-B', true);
  assert.deepEqual(receipt.comparison, { status: 'withheld', mismatches: ['build'], equivalence: null });
  assert.deepEqual(receipt.handoff, { status: 'withheld', unknownLicenseRoles: ['proxy'] });
  assert.equal(receipt.access, 'not-verified');
  assert.equal(cohort('Grid-A', true).comparison.status, 'labels-aligned-only');
  assert.equal(cohort('Grid-B', false).handoff.status, 'license-recorded-only');
});

test('5b825e0ffa9ccb6611497463a252ec58084ce79fc54589572efad71ee7e3e29d consolidated', () => {
  checkCohortCombined(cohort('Grid-B', true, groups()));
});

test('9d2a21d4ed94503d4335c26269c729d8b0792a4e4671c7af1bbe79db82e549e7 original', () => {
  assert.deepEqual(cohort('Grid-A', false, groups()).profiles, [
    { group: 'Tray-A', eligible: 12, profiled: 8, observations: 0, state: 'profiled-zero' },
    { group: 'Tray-B', eligible: 5, profiled: 0, observations: null, state: 'unprofiled' },
  ]);
});

test('9d2a21d4ed94503d4335c26269c729d8b0792a4e4671c7af1bbe79db82e549e7 consolidated', () => {
  checkCohortCombined(cohort('Grid-B', true, groups()));
});

const annotationRows = () => [
  { term: 'Tag-A', evidenceCode: 'Note-A', channel: 'Register', source: 'Shelf-A', release: 'R1', score: 0.96, deprecated: false },
  { term: 'Tag-A', evidenceCode: 'Note-B', channel: 'Index', source: 'Shelf-B', release: 'R2', score: null, deprecated: false },
];
const deprecated = () => ({ term: 'Tag-Old', evidenceCode: 'Note-C', channel: 'Index', source: 'Shelf-B', release: 'R2', score: 0.99, deprecated: true });
const annotations = (rows = annotationRows()) => check('annotations', { rows }).assertions;

function checkAnnotationsCombined() {
  const rows = [...annotationRows(), deprecated()];
  assert.deepEqual(annotations(rows), rows.map((row, i) => ({ ...row, termStatus: i === 2 ? 'deprecated' : 'as-recorded',
    equivalentTerm: null, validatedInteraction: null })));
}

test('409bcfb8d3acc91e9a9a743e557b151078c2aab0a00f0b6d7b39c681fa32996b original', () => {
  assert.deepEqual(annotations().map(row => [row.source, row.release, row.channel, row.evidenceCode, row.score, row.validatedInteraction]), [
    ['Shelf-A', 'R1', 'Register', 'Note-A', 0.96, null], ['Shelf-B', 'R2', 'Index', 'Note-B', null, null],
  ]);
});

test('409bcfb8d3acc91e9a9a743e557b151078c2aab0a00f0b6d7b39c681fa32996b consolidated', checkAnnotationsCombined);

test('a823f2d40426ce4c1184aee1e7db63a1147e8205a65e4b0ae59c7776a443957f original', () => {
  const rows = annotations([...annotationRows(), deprecated()]);
  assert.deepEqual(rows.map(row => [row.term, row.evidenceCode, row.termStatus, row.equivalentTerm]), [
    ['Tag-A', 'Note-A', 'as-recorded', null], ['Tag-A', 'Note-B', 'as-recorded', null], ['Tag-Old', 'Note-C', 'deprecated', null],
  ]);
});

test('a823f2d40426ce4c1184aee1e7db63a1147e8205a65e4b0ae59c7776a443957f consolidated', checkAnnotationsCombined);

const offsetRows = () => [
  { accession: 'Mock-19', release: 'R1', build: 'Grid-A', offset: 4 },
  { accession: 'Mock-19', release: 'R2', build: 'Grid-B', offset: 9 },
];
const offsets = (query, rows = offsetRows()) => check('offsets', { rows, query: { accession: 'Mock-19', ...query } });

test('d8b421516b62397072c1729e749ace48d6af34da921c67278f98f93afc34ee72 original', () => {
  const receipt = offsets({ build: null });
  assert.deepEqual(receipt.records.map(row => [row.accession, row.release, row.offset]), [['Mock-19', 'R1', 4], ['Mock-19', 'R2', 9]]);
  assert.deepEqual(receipt.join, { status: 'explicit-build-required', row: null });
  assert.deepEqual(offsets({ build: 'Grid-B' }).join, { status: 'matched', row: offsetRows()[1] });
});

test('d8b421516b62397072c1729e749ace48d6af34da921c67278f98f93afc34ee72 consolidated', () => {
  assert.deepEqual(offsets({}), { schemaVersion: 1, kind: 'offsets', records: offsetRows(),
    join: { status: 'explicit-build-required', row: null } });
  assert.deepEqual(offsets({ build: 'Grid-C' }).join, { status: 'unmapped', row: null });
});

const candidate = (accession, overrides) => ({ accession, scope: 'Scope-A', source: 'Shelf-C', release: 'R3', state: 'current', replacement: null, ...overrides });
const item = (original, ...candidates) => ({ original, attempt: 'recorded', candidates });
const matched = () => item('Label-01', candidate('Mock-21'));
const unmapped = () => item('Label-02');
const outside = () => item('Label-03', candidate('Mock-23', { scope: 'Scope-B' }));
const ambiguous = () => item('Label-04', candidate('Mock-24'), candidate('Mock-25', { source: 'Shelf-D', release: 'R4' }));
const retired = () => item('Label-05', candidate('Mock-26', { state: 'retired', replacement: 'Mock-27' }));
const unavailable = () => ({ original: 'Label-06', attempt: 'unavailable', candidates: [] });
const crosswalk = (...items) => check('crosswalk', { release: 'Map-1', scope: 'Scope-A', items });
const outcomes = receipt => receipt.results.map(row => [row.original, row.status, row.match, row.replacement]);

test('0b37ca00b687197410f8d19a8fffd350be95344330a635061305cbd119a46908 original', () => {
  const receipt = crosswalk(matched(), unmapped(), outside());
  assert.equal(receipt.release, 'Map-1');
  assert.deepEqual(outcomes(receipt), [
    ['Label-01', 'matched', 'Mock-21', null], ['Label-02', 'unmapped', null, null], ['Label-03', 'out-of-scope', null, null],
  ]);
});

test('0b37ca00b687197410f8d19a8fffd350be95344330a635061305cbd119a46908 consolidated', () => {
  const receipt = crosswalk(ambiguous(), outside(), matched(), unmapped());
  assert.equal(receipt.release, 'Map-1');
  assert.deepEqual(outcomes(receipt), [
    ['Label-04', 'ambiguous', null, null], ['Label-03', 'out-of-scope', null, null],
    ['Label-01', 'matched', 'Mock-21', null], ['Label-02', 'unmapped', null, null],
  ]);
  assert.deepEqual(receipt.results[0].candidates, ambiguous().candidates);
});

test('51771128e9ab0f5c18cd02607ab7f4320789d162edd3fafc7a98f1d7aa468074 original', () => {
  assert.deepEqual(outcomes(crosswalk(retired(), outside(), unavailable(), matched())), [
    ['Label-05', 'retired-with-replacement', null, 'Mock-27'], ['Label-03', 'out-of-scope', null, null],
    ['Label-06', 'unavailable', null, null], ['Label-01', 'matched', 'Mock-21', null],
  ]);
});

test('51771128e9ab0f5c18cd02607ab7f4320789d162edd3fafc7a98f1d7aa468074 consolidated', () => {
  const items = [unavailable(), ambiguous(), matched(), retired(), unmapped(), outside()];
  const receipt = crosswalk(...items);
  assert.deepEqual(outcomes(receipt), [
    ['Label-06', 'unavailable', null, null], ['Label-04', 'ambiguous', null, null], ['Label-01', 'matched', 'Mock-21', null],
    ['Label-05', 'retired-with-replacement', null, 'Mock-27'], ['Label-02', 'unmapped', null, null], ['Label-03', 'out-of-scope', null, null],
  ]);
  assert.deepEqual(receipt.results.map(row => row.candidates), items.map(row => row.candidates));
});

test('malformed metadata is not converted into an observed zero, source record or choice', () => {
  assert.throws(() => cohort('Grid-A', false, [{ ...groups()[1], observations: 0 }]), /Invalid group counts/);
  assert.throws(() => annotations([{ ...annotationRows()[0], score: Infinity }]), /Invalid assertion/);
  assert.throws(() => crosswalk({ ...unavailable(), candidates: matched().candidates }), /Invalid lookup item/);
  assert.throws(() => annotations(Array(1)), /Invalid assertion list/);
  assert.deepEqual(offsets({ build: 'Grid-A' }, [...offsetRows(), { ...offsetRows()[0], release: 'R3' }]).join,
    { status: 'ambiguous', row: null });
});
