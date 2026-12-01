import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewFieldCards, reviewPaperExport, convertToyTrack, compareToyTracks,
  compareToyManifest } from '../../../skills/research-data-quality-audit/scripts/check-opaque-metadata-ledgers-and-offsets.mjs';

const metadata = { id: 'paper-cards', query: 'invented field cards',
  attribution: 'Fictional Card Club', license: 'toy-credit-required' };
const policy = { asOf: '2026-03-01', maxUncertainty: 20,
  effortByArea: [{ area: 'west', visits: 9 }, { area: 'east', visits: 1 }] };
const card = (id, overrides = {}) => ({ id, occurrenceId: `card-${id}`, taxonId: 'paper-label',
  match: 'exact', latitude: 40, longitude: 120, date: '2026-02-28', uncertainty: 10, area: 'west', ...overrides });

test('S-5ceb3ca4bc7a75a6 original: duplicate cards and invalid coordinates are not retained sampling clusters', () => {
  const rows = [card('r001'), card('r002'), card('r003', { area: 'east' }),
    card('r004', { occurrenceId: 'dup' }), card('r005', { occurrenceId: 'dup' }),
    card('r006', { latitude: 91 })];
  const result = reviewFieldCards({ ...metadata, rows }, policy);
  assert.deepEqual(result.quarantined, [
    { id: 'r004', reasons: ['duplicate-occurrence-id'] },
    { id: 'r005', reasons: ['duplicate-occurrence-id'] },
    { id: 'r006', reasons: ['invalid-coordinate'] },
  ]);
  assert.deepEqual(result.retained, ['r001', 'r002', 'r003'].map(id => ({ id, coverage: 'coverage-limited' })));
  const balanced = reviewFieldCards({ ...metadata, rows: rows.slice(0, 3) }, { ...policy,
    effortByArea: [{ area: 'west', visits: 2 }, { area: 'east', visits: 2 }] });
  assert.ok(balanced.retained.every(row => row.coverage === 'declared-effort-only'));
});

test('S-5ceb3ca4bc7a75a6 consolidated: unresolved labels, invalid metadata and retained attribution', () => {
  const result = reviewFieldCards({ ...metadata, rows: [card('r011', { match: 'ambiguous' }),
    card('r012', { date: '2026-02-30' }), card('r013', { longitude: -181 }),
    card('r014', { uncertainty: 21 }), card('r015', { uncertainty: 20 }), card('r016', { area: 'east' })] }, policy);
  assert.deepEqual(result.quarantined, [
    { id: 'r011', reasons: ['taxon-unresolved'] }, { id: 'r012', reasons: ['invalid-date'] },
    { id: 'r013', reasons: ['invalid-coordinate'] }, { id: 'r014', reasons: ['uncertainty-out-of-bounds'] },
  ]);
  assert.deepEqual(result.retained, ['r015', 'r016'].map(id => ({ id, coverage: 'coverage-limited' })));
  assert.deepEqual(result.dataset, metadata);
});

const exportRow = (id, domain, entry, term = 'card-open') => ({ id, domain, entry, term, note: 'not-for-ledger' });

test('S-5e832b0aa77d25a2 original local projection: an opaque ledger under a pinned fixture release', () => {
  const rows = [exportRow('r021', 'red', 'key-a'), exportRow('r022', 'blue', 'key-a'),
    exportRow('r023', 'blue', 'key-a'), exportRow('r024', 'red', 'key-b', 'not-a-term')];
  assert.deepEqual(reviewPaperExport({ release: 'paper-export-r1', rows }), {
    status: 'reviewed', release: 'paper-export-r1', retained: ['r021'], quarantined: [
      { id: 'r022', reasons: ['duplicate-compound-key'] }, { id: 'r023', reasons: ['duplicate-compound-key'] },
      { id: 'r024', reasons: ['bad-domain-term'] },
    ], counts: { input: 4, retained: 1, quarantined: 3 },
  });
  assert.deepEqual(reviewPaperExport({ release: 'paper-export-r2', rows }),
    { status: 'blocked', reason: 'rule-release-mismatch' });
});

test('S-5e832b0aa77d25a2 consolidated local projection: counts reconcile without any input rows', () => {
  const rows = [exportRow('r031', 'red', 'key-a', 'unknown'), exportRow('r032', 'red', 'key-b'),
    exportRow('r033', 'red', 'key-b'), exportRow('r034', 'blue', 'key-b', 'card-closed'),
    exportRow('r035', 'blue', 'key-c')];
  const result = reviewPaperExport({ release: 'paper-export-r1', rows });
  assert.deepEqual(result, { status: 'reviewed', release: 'paper-export-r1', retained: ['r034', 'r035'], quarantined: [
    { id: 'r031', reasons: ['bad-domain-term'] }, { id: 'r032', reasons: ['duplicate-compound-key'] },
    { id: 'r033', reasons: ['duplicate-compound-key'] },
  ], counts: { input: 5, retained: 2, quarantined: 3 } });
  assert.equal(result.counts.retained + result.counts.quarantined, rows.length);
  assert.equal(new Set([...result.retained, ...result.quarantined.map(row => row.id)]).size, rows.length);
});

const halfOpen = 'zero-based-half-open';
const closed = 'one-based-closed';
const track = (offsets, convention = halfOpen, overrides = {}) => ({
  assembly: 'paper-set-a', reference: 'page-r1', convention, offsets, ...overrides,
});

test('S-83f554976a282ff1 438bef original: explicit conversion, shifted control and missing declaration', () => {
  const query = track([0, 4]);
  const source = track([3, 5], closed);
  assert.deepEqual(compareToyTracks(source, query), { status: 'blocked', reason: 'explicit-conversion-required' });
  assert.deepEqual(compareToyTracks(convertToyTrack(source), query), { status: 'compared', overlap: [2, 4], width: 2 });
  assert.deepEqual(compareToyTracks(track([2, 5]), query), { status: 'compared', overlap: [2, 4], width: 2 });
  assert.deepEqual(compareToyTracks(track([3, 5]), query), { status: 'compared', overlap: [3, 4], width: 1 });
  const { convention: _omitted, ...undeclared } = source;
  assert.throws(() => compareToyTracks(undeclared, query), /coordinate declaration/);
});

for (const [criterion, start] of [['438bef', 5], ['517333', 11]]) {
  test(`S-83f554976a282ff1 ${criterion} consolidated: equivalence, adjacency and mixed assembly`, () => {
    const native = track([start, start + 4]);
    const converted = convertToyTrack(track([start + 1, start + 4], closed));
    const probe = track([start + 1, start + 3]);
    const expected = { status: 'compared', overlap: [start + 1, start + 3], width: 2 };
    assert.deepEqual(compareToyTracks(native, probe), expected);
    assert.deepEqual(compareToyTracks(converted, probe), expected);
    assert.deepEqual(compareToyTracks(converted, track([start + 4, start + 6])),
      { status: 'compared', overlap: null, width: 0 });
    assert.deepEqual(compareToyTracks(converted, { ...probe, assembly: 'paper-set-b' }),
      { status: 'blocked', reason: 'mixed-assembly' });
  });
}

const manifest = (offsets, reference = 'page-r1') => ({ collection: 'fictional-plant-cards',
  track: track(offsets), index: { assembly: 'paper-set-a', reference } });

test('S-83f554976a282ff1 53517b original: wrong index and explicit conversion in a fictional manifest', () => {
  const oneBased = track([2, 4], closed);
  assert.deepEqual(compareToyManifest(manifest([0, 3], 'page-r2'), convertToyTrack(oneBased)),
    { status: 'blocked', reason: 'index-reference-mismatch' });
  assert.deepEqual(compareToyManifest(manifest([0, 3]), oneBased),
    { status: 'blocked', reason: 'explicit-conversion-required' });
  const result = compareToyManifest(manifest([0, 3]), convertToyTrack(oneBased));
  assert.equal(result.status, 'compared');
  assert.deepEqual(result.overlap, [1, 3]);
  assert.equal(result.width, 2);
});

test('S-83f554976a282ff1 53517b consolidated: adjacency preserves both input convention declarations', () => {
  const raw = track([8, 9], closed);
  const converted = convertToyTrack(raw);
  assert.deepEqual(compareToyManifest(manifest([3, 7], 'page-r3'), converted),
    { status: 'blocked', reason: 'index-reference-mismatch' });
  assert.deepEqual(compareToyManifest(manifest([3, 7]), converted), { status: 'compared', overlap: null, width: 0,
    original: { track: { convention: halfOpen, offsets: [3, 7] }, query: { convention: closed, offsets: [8, 9] } } });
  assert.deepEqual(raw, track([8, 9], closed));
  assert.throws(() => compareToyManifest(manifest([3, 7]), { ...converted,
    original: { convention: closed, offsets: [9, 10] } }), /Conflicting original offsets/);
});
