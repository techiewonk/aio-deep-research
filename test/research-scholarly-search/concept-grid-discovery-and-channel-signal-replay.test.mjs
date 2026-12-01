import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compareSentinel, discoveryReceipt, signalLedger } from '../../skills/research-scholarly-search/scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs';

const channels = ['noticeboard', 'bulletin', 'gazette'];
const snapshots = [
  { channel: 'noticeboard', date: '2026-02-02', matches: 4, denominator: 20 },
  { channel: 'bulletin', date: '2026-02-03', matches: 5, denominator: 100 },
];
const outlier = { channel: 'bulletin', date: '2026-02-04', id: 'post-viral', reactions: 9000 };
const grid = { id: 'reading-garden-r1', concepts: ['reading', 'garden'], translations: [
  { index: 'Square', query: 'title:reading AND title:garden' },
  { index: 'Brace', query: 'TITLE(reading AND garden)' },
  { index: 'Quartz', query: 'TI{reading} AND TI{garden}' },
] };
const [square, brace, quartz] = grid.translations;
const attempts = [
  { ...square, status: 'held', rows: [
    { nativeId: 'sq-1', identity: 'work-garden', version: 'published' },
    { nativeId: 'sq-2', identity: 'work-other', version: 'published' },
  ] },
  { ...brace, status: 'held', rows: [
    { nativeId: 'br-1', identity: 'work-garden', version: 'published' },
    { nativeId: 'br-2', identity: 'work-garden', version: null },
  ] },
  { ...quartz, status: 'failed', reason: 'held export unreadable', rows: [] },
];
const retained = ['["Square","sq-1"]', '["Square","sq-2"]', '["Brace","br-2"]'];
const merged = () => discoveryReceipt(grid, attempts, [retained[0], retained[2]]);

function checkMerge(receipt) {
  assert.deepEqual([receipt.rawCount, receipt.uniqueCount], [4, 3]);
  assert.deepEqual(receipt.ranking.map(work => [work.id, work.rank, work.rationale, work.members.map(({ index, nativeId }) => [index, nativeId])]), [
    [retained[0], 1, '2 held index sighting(s); ties retain import order', [['Square', 'sq-1'], ['Brace', 'br-1']]],
    [retained[1], 2, '1 held index sighting(s); ties retain import order', [['Square', 'sq-2']]],
    [retained[2], 3, '1 held index sighting(s); ties retain import order', [['Brace', 'br-2']]],
  ]);
  assert.deepEqual(receipt.ambiguities, [{ identity: 'work-garden', ids: [retained[0], retained[2]] }]);
  assert.deepEqual(receipt.coverage.map(({ status, rawCount, reason }) => [status, rawCount, reason]), [
    ['held', 2, undefined], ['held', 2, undefined], ['failed', null, 'held export unreadable'],
  ]);
  assert.equal(receipt.complete, false);
}
function checkSelection(receipt) {
  assert.deepEqual(receipt.selected, [receipt.ranking[0], receipt.ranking[2]]);
  assert.throws(() => discoveryReceipt(grid, attempts, ['["Quartz","q-1"]']), /not retained/);
  assert.throws(() => discoveryReceipt(grid, attempts, ['["Brace","br-1"]']), /not retained/);
}
function checkGrid(receipt) {
  assert.equal(receipt.gridId, 'reading-garden-r1');
  assert.deepEqual(receipt.coverage.map(({ index, query, gridId, concepts }) => [index, query, gridId, concepts]), [
    ['Square', 'title:reading AND title:garden', 'reading-garden-r1', ['reading', 'garden']],
    ['Brace', 'TITLE(reading AND garden)', 'reading-garden-r1', ['reading', 'garden']],
    ['Quartz', 'TI{reading} AND TI{garden}', 'reading-garden-r1', ['reading', 'garden']],
  ]);
  assert.deepEqual(receipt.selected.flatMap(work => work.members.map(({ gridId, query }) => [gridId, query])), [
    ['reading-garden-r1', square.query], ['reading-garden-r1', brace.query], ['reading-garden-r1', brace.query],
  ]);
  assert.throws(() => discoveryReceipt(grid, [{ ...attempts[0], query: 'wrong query' }], []), /Unbound/);
}

test('F-1233 signal original', () => {
  const ledger = signalLedger(channels, snapshots, outlier);
  assert.deepEqual(ledger.rows.map(row => [row.channel, row.status, row.rate]), [
    ['noticeboard', 'observed', 0.2], ['bulletin', 'observed', 0.05], ['gazette', 'unobserved', null],
  ]);
  assert.equal(ledger.trend, 'not established: no comparable time series');
});
test('F-1233 signal consolidated', () => {
  const ledger = signalLedger(channels, snapshots, outlier);
  assert.deepEqual(ledger.rows.map(row => [row.date, row.denominator]), [['2026-02-02', 20], ['2026-02-03', 100], [null, null]]);
  assert.deepEqual(ledger.outlier, { ...outlier, includedInRates: false });
  assert.equal(ledger.trend, signalLedger(channels, [], outlier).trend);
});
test('F-1233 merge/export original', () => { const receipt = merged(); checkMerge(receipt); checkSelection(receipt); });
test('F-1233 merge/export consolidated', () => { const receipt = merged(); checkMerge(receipt); checkSelection(receipt); checkGrid(receipt); });
test('F-1233 translation original', () => { const receipt = merged(); checkMerge(receipt); checkGrid(receipt); });
test('F-1233 translation consolidated', () => { const receipt = merged(); checkMerge(receipt); checkSelection(receipt); checkGrid(receipt); });

function crosswalk() {
  return discoveryReceipt({ ...grid, translations: [square, brace] }, [
    { ...attempts[0], rows: [attempts[0].rows[0], { nativeId: 'alias-1', identity: 'work-garden', version: 'published' }] },
    { ...brace, status: 'failed', reason: 'held response unavailable', rows: [] },
  ], [retained[0]]);
}
test('F-1233 crosswalk original', () => {
  const receipt = crosswalk();
  assert.deepEqual(receipt.selected[0].members.map(x => x.nativeId), ['sq-1', 'alias-1']);
  assert.deepEqual(receipt.coverage.map(x => x.status), ['held', 'failed']);
  assert.equal(receipt.coverage[1].absence, 'unknown');
});
test('F-1233 crosswalk consolidated', () => {
  const receipt = crosswalk();
  assert.deepEqual(receipt.ranking.map(x => x.members.map(m => [m.index, m.nativeId, m.version])), [[
    ['Square', 'sq-1', 'published'], ['Square', 'alias-1', 'published'],
  ]]);
  assert.deepEqual(receipt.coverage.map(x => [x.rawCount, x.reason]), [[2, undefined], [null, 'held response unavailable']]);
  assert.equal(receipt.complete, false);
});

const bilingualGrid = { ...grid, id: 'bilingual-garden-r1', translations: [
  { index: 'Sol', language: 'es', kind: 'native', query: 'jardín de lectura' },
  { index: 'Square', language: 'en', kind: 'translated', query: 'reading garden' },
  { index: 'Luna', language: 'es', kind: 'native', query: 'lectura al aire libre' },
  { index: 'Brace', language: 'en', kind: 'translated', query: 'outdoor reading' },
] };
const bilingual = () => discoveryReceipt(bilingualGrid, bilingualGrid.translations.map((translation, i) => ({
  ...translation,
  status: i === 2 ? 'unsearched' : 'held',
  reason: i === 2 ? 'fixture index inaccessible' : undefined,
  rows: i < 2 ? [{ ...attempts[0].rows[0], nativeId: ['sol-1', 'sq-1'][i] }] : [],
})), []);
const queryRows = receipt => receipt.coverage.map(x => [x.index, x.language, x.kind, x.query]);
const expectedQueryRows = [
  ['Sol', 'es', 'native', 'jardín de lectura'], ['Square', 'en', 'translated', 'reading garden'],
  ['Luna', 'es', 'native', 'lectura al aire libre'], ['Brace', 'en', 'translated', 'outdoor reading'],
];
test('F-ee65 bilingual original', () => {
  const receipt = bilingual();
  assert.deepEqual(queryRows(receipt), expectedQueryRows);
  assert.deepEqual(receipt.coverage.map(x => [x.status, x.rawCount]), [['held', 1], ['held', 1], ['unsearched', null], ['held', 0]]);
  assert.equal(receipt.coverage[2].absence, 'unknown');
});
test('F-ee65 bilingual consolidated', () => {
  const receipt = bilingual();
  assert.deepEqual([receipt.rawCount, receipt.uniqueCount], [2, 1]);
  assert.deepEqual(receipt.ranking[0].members.map(x => [x.language, x.nativeId]), [['es', 'sol-1'], ['en', 'sq-1']]);
  assert.deepEqual(queryRows(receipt), expectedQueryRows);
  assert.deepEqual([receipt.coverage[2].status, receipt.coverage[2].newUniqueCount, receipt.complete], ['unsearched', null, false]);
});

test('F-ee65 PMID original', () => {
  const correct = '"Paper models"[MeSH Terms] OR ("folded bridge"[tiab] AND "garden"[tiab])';
  const broken = '("Paper models"[MeSH Terms] OR "folded bridge"[tiab]) AND "garden"[tiab]';
  assert.deepEqual(compareSentinel({ query: correct, ids: ['900000108', '900000317'] },
    { query: broken, ids: ['900000108'] }, '900000317'), {
    sentinel: '900000317', differingStrings: true,
    runs: [{ query: correct, missedSentinel: false }, { query: broken, missedSentinel: true }],
  });
});
test('F-ee65 PMID consolidated', () => {
  const receipt = discoveryReceipt(grid, [attempts[0], { ...brace, status: 'partial', reason: 'next page not held', rows: [
    { ...attempts[1].rows[0], aliasCandidates: ['work-garden', 'work-other'] },
  ] }, attempts[2]], []);
  assert.equal(receipt.complete, false);
  assert.deepEqual(receipt.coverage[1], { index: 'Brace', query: 'TITLE(reading AND garden)', gridId: grid.id, concepts: grid.concepts,
    language: undefined, kind: undefined, status: 'partial', reason: 'next page not held', rawCount: 1, newUniqueCount: 1 });
  const id = '["Brace","br-1"]';
  assert.deepEqual(receipt.unresolved, [{ id, candidates: ['work-garden', 'work-other'] }]);
  assert.deepEqual(receipt.ranking.map(work => [work.id, work.members.map(x => x.nativeId)]), [
    [retained[0], ['sq-1']], [retained[1], ['sq-2']], [id, ['br-1']],
  ]);
});

// Reuse the existing reviewed concept-grid worksheet and its exact held rows.
function dialectFixture() {
  const bytes = readFileSync(new URL('../../skills/research-scholarly-search/assets/cross-index-concept-grid-replay.md', import.meta.url), 'utf8');
  const blocks = Object.fromEntries([...bytes.matchAll(/^```json ([a-z-]+)\r?\n([^\r\n]+)\r?\n```$/gm)]
    .map(([, label, json]) => [label, JSON.parse(json)]));
  const worksheet = blocks.worksheet;
  const exports = ['square-export', 'brace-export', 'archive-export'].map(label => blocks[label].queries[0]);
  const translations = worksheet.reviewedDrafts.map(x => ({ index: x.id, query: x.query }));
  translations.push({ index: worksheet.notRun.id, query: exports[2].query });
  const receipt = discoveryReceipt({ id: worksheet.protocolRevision, concepts: worksheet.concepts, translations }, exports.map(held => ({
    index: held.id, query: held.query, status: held.status === 'skipped' ? 'unsearched' : 'held', reason: held.reason,
    rows: held.pages.flatMap(x => x.recordIds).map(id => {
      const row = blocks['identity-worklist'].records.find(x => x.id === id);
      return { nativeId: id, identity: row.doi, version: row.version };
    }),
  })), []);
  return { worksheet, exports, receipt };
}
function checkDialectCounts(receipt) {
  assert.deepEqual(receipt.coverage.map(x => [x.index, x.status, x.rawCount, x.newUniqueCount]), [
    ['square-r1', 'held', 2, 2], ['brace-r1', 'held', 2, 1], ['archive-r1', 'unsearched', null, null],
  ]);
  assert.deepEqual([receipt.rawCount, receipt.uniqueCount, receipt.complete], [4, 3, false]);
  assert.deepEqual(receipt.ranking[0].members.map(x => x.nativeId), ['square:overlap', 'brace:overlap']);
}
test('F-ee65 dialects original', () => {
  const { worksheet, exports, receipt } = dialectFixture();
  assert.deepEqual(worksheet.reviewedDrafts.map(x => x.query), [
    worksheet.concepts.map(([phrase, word]) => `("${phrase}"[ti] OR ${word}[ti])`).join(' AND '),
    worksheet.concepts.map(([phrase, word]) => `TITLE({${phrase}} OR ${word})`).join(' AND '),
  ]);
  assert.deepEqual(worksheet.reviewedDrafts.map(x => x.access), ['permitted', 'permitted']);
  assert.deepEqual(worksheet.sentinel, { queryId: 'square-r1', recordId: 'square:sentinel' });
  assert.equal(exports[0].status, 'complete');
  assert.equal(exports[0].executedOn, '2026-02-04');
  assert.ok(exports[0].pages.flatMap(x => x.recordIds).includes(worksheet.sentinel.recordId));
  assert.deepEqual([worksheet.notRun.access, exports[2].executedOn, exports[2].reportedTotal], ['inaccessible', null, null]);
  checkDialectCounts(receipt);
});
test('F-ee65 dialects consolidated', () => {
  const { worksheet, exports, receipt } = dialectFixture();
  assert.deepEqual(worksheet.reviewedDrafts.map(x => x.query), [
    '("night bus"[ti] OR paratransit[ti]) AND ("tactile map"[ti] OR wayfinding[ti])',
    'TITLE({night bus} OR paratransit) AND TITLE({tactile map} OR wayfinding)',
  ]);
  assert.deepEqual(exports.slice(0, 2).map(x => x.query), worksheet.reviewedDrafts.map(x => x.query));
  assert.equal(receipt.coverage[2].absence, 'unknown');
  checkDialectCounts(receipt);
});

test('F-ee65 dated event original', () => {
  const event = { id: 'reading-room-opening', date: '2026-02-03' };
  const ledger = signalLedger(channels, snapshots, null, event);
  assert.deepEqual(ledger.event, event);
  assert.deepEqual(ledger.rows.map(x => [x.channel, x.status, x.date, x.denominator]), [
    ['noticeboard', 'observed', '2026-02-02', 20], ['bulletin', 'observed', '2026-02-03', 100], ['gazette', 'unobserved', null, null],
  ]);
  assert.equal(ledger.causalConclusion, 'withheld: timing alone is not causal evidence');
});
test('F-ee65 dated event consolidated', () => {
  const ledger = signalLedger(channels, snapshots, outlier);
  assert.deepEqual(ledger.rows.map(x => [x.denominator, x.status]), [[20, 'observed'], [100, 'observed'], [null, 'unobserved']]);
  assert.deepEqual(ledger.outlier, { ...outlier, includedInRates: false });
  assert.equal(signalLedger(channels, [], outlier).trend, 'not established: no comparable time series');
  assert.equal(ledger.trend, 'not established: no comparable time series');
});
