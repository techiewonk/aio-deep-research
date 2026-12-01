import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { accessCategories, doiMetadata, languageCoverage, patentTimeline, regionalCoverage, substitutionReceipt } from
  '../../skills/research-scholarly-search/scripts/check-held-scholarly-coverage.mjs';
import { bilingualWorksheet, openAlexReceipt } from
  '../../skills/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.mjs';
import { replayHeldTopicFacets } from
  '../../skills/research-scholarly-search/scripts/check-held-topic-facets-and-repository-reconciliation.mjs';

const asset = name => readFileSync(new URL(`../../skills/research-scholarly-search/assets/${name}`, import.meta.url));
const current = asset('held-scholarly-coverage.md');
const existing = asset('held-index-coverage-and-query-translation.md');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
function fixture(label, bytes = current) {
  const match = new RegExp(`^\x60\x60\x60json ${label}\\r?\\n([\\s\\S]+?)^\x60\x60\x60$`, 'm').exec(decode(bytes));
  assert.ok(match, `Missing fixture ${label}`);
  return JSON.parse(match[1]);
}

function facets() {
  const bytes = Buffer.from(`${JSON.stringify(fixture('access'))}\n`);
  return replayHeldTopicFacets({ bytes, sha256: createHash('sha256').update(bytes).digest('hex') }).branches;
}

function bilingual() {
  const { exports, blocked, excerpts, pdfPages } = fixture('bilingual', existing);
  return bilingualWorksheet(exports, blocked, excerpts, pdfPages);
}

test('F1 original 2354c62b: DOI metadata preserves missingness, reference semantics and link limits', () => {
  const rows = fixture('doi');
  const [kite, fold] = doiMetadata(rows);
  assert.deepEqual([kite.doi, fold.doi], ['10.0000/fixture-kite', '10.0000/fixture-fold']);
  assert.deepEqual(kite.funder, { state: 'unknown' });
  assert.deepEqual(fold.funder, { state: 'reported', name: 'Toy Paper Arts Fund' });
  assert.deepEqual(kite.references, { count: 7, capturedOn: '2026-03-01', metric: 'outgoing-references-reported-by-index' });
  assert.deepEqual(fold.references, { count: 0, capturedOn: '2026-03-02', metric: 'outgoing-references-reported-by-index' });
  assert.deepEqual(kite.links, [{ url: 'https://index.invalid/metadata/kite', role: 'metadata-only' }]);
  assert.equal(kite.passageSupport, 'not-established');
  rows[0].references.metric = 'citations-received';
  assert.throws(() => doiMetadata(rows), /Invalid held DOI metadata/);
});

test('F1 consolidated 2354c62b: typed entities and alias remain distinct in a partial aggregate', () => {
  const receipt = openAlexReceipt(fixture('openalex', existing));
  const [affiliation] = receipt.affiliations;
  assert.deepEqual(affiliation.work, { kind: 'work', id: 'W910000001' });
  assert.deepEqual(affiliation.institution, { kind: 'institution', id: 'I910000001' });
  assert.deepEqual(affiliation.author, { alias: 'A. Marker', status: 'unresolved', id: null,
    candidates: ['A910000001', 'A910000002'], reason: 'conflicting-alias' });
  assert.equal(receipt.nextPage, 2);
  assert.deepEqual(receipt.aggregate, { metric: 'unique-works', observed: 1, status: 'incomplete', exact: null });
});

test('F1 original 4afdde64 (partial observation): trace the theme to supplied transcription only', () => {
  const receipt = bilingual();
  assert.equal(receipt.unique, 3);
  assert.equal(receipt.sightings.flat().length, 4);
  assert.equal(receipt.unsearched.reason, 'No fixture access entitlement');
  assert.deepEqual(receipt.themes, [{ theme: 'Stop markers', index: 'es-toy', id: 'es-shared',
    pdf: 'stop-signs-fixture.pdf', page: 3, text: 'El mapa marca la parada nocturna con un círculo.' }]);
});

test('F1 consolidated 4afdde64: shared work counted once and archive unsearched', () => {
  const receipt = bilingual();
  assert.equal(receipt.unique, 3);
  assert.deepEqual(receipt.sightings[0], [{ index: 'en-toy', id: 'en-shared' }, { index: 'es-toy', id: 'es-shared' }]);
  assert.deepEqual(receipt.queries, [
    { index: 'en-toy', language: 'en', native: 'night bus AND sign', translated: 'bus nocturno AND señal' },
    { index: 'es-toy', language: 'es', native: 'bus nocturno AND señal', translated: 'night bus AND sign' },
  ]);
  assert.deepEqual(receipt.unsearched, { index: 'es-native-archive', language: 'es', native: 'mapa de parada',
    reason: 'No fixture access entitlement', status: 'unsearched' });
});

test('F1 original 1e016c60: native IDs and same names survive two pages while the other branch is interrupted', () => {
  const [complete, partial] = facets();
  assert.deepEqual(complete.works.map(({ nativeId, authors, doi, openAccess }) => [nativeId, authors[0], doi, openAccess]), [
    ['work-11', { nativeId: 'author-11', displayName: 'A. Fold' }, '10.0000/fixture-kite', false],
    ['work-12', { nativeId: 'author-12', displayName: 'A. Fold' }, '10.0000/fixture-ink', null],
  ]);
  assert.deepEqual([complete.state, complete.nextCursor, complete.uniqueWorks, complete.topicMemberships], ['complete', null, 2, 2]);
  assert.deepEqual(complete.groups.map(group => [group.topic, group.count]), [['Folds', 1], ['Pigments', 1]]);
  assert.deepEqual([partial.state, partial.nextCursor, partial.uniqueWorks, partial.topicMemberships], ['partial', 'pigments-2', 1, 1]);
  assert.deepEqual(partial.groups, [{ topic: 'Pigments', count: 1, nativeIds: ['work-12'] }]);
});

test('F1 consolidated 1e016c60: separate closed from unknown without inferring retrieval', () => {
  assert.deepEqual(accessCategories(facets()[0].works), {
    open: [], closed: [{ nativeId: 'work-11', doi: '10.0000/fixture-kite', retrieval: 'not-observed' }],
    unknown: [{ nativeId: 'work-12', doi: '10.0000/fixture-ink', retrieval: 'not-observed' }],
  });
  assert.throws(() => accessCategories([{ openAccess: 'false' }]), /Invalid normalized access field/);
});

test('F1 original 268074e2: bilingual replay retains UTF-8 bytes and labeled translations', () => {
  assert.deepEqual(Buffer.from(decode(current)), current);
  const { perQuery, uniqueWorks } = languageCoverage(fixture('languages'));
  assert.equal(uniqueWorks, 3);
  assert.deepEqual(perQuery.map(({ language, submitted, translationLanguage, translation, coverage }) =>
    [language, submitted, translationLanguage, translation, coverage]), [
    ['en', 'paper kite', 'zh', '纸风筝', 'complete-held-window'],
    ['zh', '纸风筝', 'en', 'paper kite', 'complete-held-window'],
  ]);
});

test('F1 consolidated 268074e2: show script, query coverage and exact overlap membership', () => {
  const queries = fixture('languages');
  const receipt = languageCoverage(queries);
  assert.deepEqual(receipt.perQuery.map(({ id, submitted, ids, coverage }) => [id, submitted, ids, coverage]), [
    ['en-paper', 'paper kite', ['en-shared', 'en-fold'], 'complete-held-window'],
    ['zh-paper', '纸风筝', ['zh-shared', 'zh-color'], 'complete-held-window'],
  ]);
  assert.deepEqual(receipt.works.map(work => work.sightings.map(hit => [hit.id, hit.title])), [
    [['en-shared', 'Paper kite shapes'], ['zh-shared', '纸风筝的形状']],
    [['en-fold', 'Toy kite folds']], [['zh-color', '纸风筝的颜色']],
  ]);
  queries[1].pages[0].rows[0].version = 'preprint';
  assert.equal(languageCoverage(queries).uniqueWorks, 4);
});

test('F2 original 4a72053c: retain both regional query variants, hit sets and sentinel outcomes', () => {
  const { held, omitted } = regionalCoverage(fixture('regional'));
  assert.deepEqual(held.map(({ collection, language, submitted, ids, sentinels }) => [collection, language, submitted, ids, sentinels]), [
    ['toy-pt-coast', 'pt', 'pipas de papel', ['pt-kite', 'pt-fold'], [{ id: 'pt-kite', found: true }]],
    ['toy-es-harbor', 'es', 'cometas de papel', ['es-fold', 'es-color'], [{ id: 'es-kite', found: false }]],
  ]);
  assert.equal(omitted[0].collection, 'toy-es-river');
});

test('F2 consolidated 4a72053c: a missed record and an omitted collection are distinct risks', () => {
  const input = fixture('regional');
  const { held, omitted } = regionalCoverage(input);
  assert.deepEqual(held.map(({ submitted, ids, risk, coverage }) => [submitted, ids, risk, coverage]), [
    ['pipas de papel', ['pt-kite', 'pt-fold'], null, 'complete-held-window'],
    ['cometas de papel', ['es-fold', 'es-color'], 'expected-result-missing', 'incomplete'],
  ]);
  assert.deepEqual(omitted, [{ collection: 'toy-es-river', state: 'unsearched' }]);
  input.queries[1].pages[0].rows[0].id = 'es-kite';
  const repaired = regionalCoverage(input);
  assert.equal(repaired.held[1].risk, null);
  assert.deepEqual(repaired.omitted, omitted);
});

test('F2 original bf60a06c: frozen Chinese query misses its sentinel while English finds its own', () => {
  const { held } = regionalCoverage(fixture('sentinels'));
  assert.deepEqual(held.map(({ submitted, sentinels, risk }) => [submitted, sentinels, risk]), [
    ['纸风筝的颜色', [{ id: 'zh-color', found: false }], 'expected-result-missing'],
    ['paper kite colors', [{ id: 'en-color', found: true }], null],
  ]);
});

test('F2 consolidated bf60a06c: retained bilingual hit sets do not fill an omitted regional collection', () => {
  const { held, omitted } = regionalCoverage(fixture('sentinels'));
  assert.deepEqual(held, [
    { collection: 'toy-zh-city', language: 'zh', submitted: '纸风筝的颜色', ids: ['zh-shape'], coverage: 'incomplete',
      sentinels: [{ id: 'zh-color', found: false }], risk: 'expected-result-missing' },
    { collection: 'toy-en-city', language: 'en', submitted: 'paper kite colors', ids: ['en-color'], coverage: 'complete-held-window',
      sentinels: [{ id: 'en-color', found: true }], risk: null },
  ]);
  assert.deepEqual(omitted, [{ collection: 'toy-zh-hills', state: 'unsearched' }]);
});

test('F2 original fe3ef373: distinguish empty, unsupported and stale missing-date outcomes', () => {
  const { rows } = substitutionReceipt(fixture('substitution'));
  assert.deepEqual(rows, [
    { id: 'toy-primary', state: 'confirmed-empty', count: 0 },
    { id: 'toy-unsupported', state: 'unsupported-field', field: 'publicationDate', count: null, equivalent: false },
    { id: 'toy-old-cache', state: 'stale-fallback', capturedOn: '2026-02-14', observed: 1,
      missingDates: ['toy-cached-kite'], count: null, equivalent: false },
  ]);
});

test('F2 consolidated fe3ef373: only a fresh exact terminal primary can count as zero', () => {
  const input = fixture('substitution');
  const receipt = substitutionReceipt(input);
  assert.equal(receipt.confirmedZeros, 1);
  assert.deepEqual(receipt.rows.filter(row => row.count === 0).map(row => row.id), ['toy-primary']);
  assert.ok(receipt.rows.slice(1).every(row => row.equivalent === false));
  input.attempts[0].pages[0].hasMore = true;
  assert.equal(substitutionReceipt(input).confirmedZeros, 0);
  input.attempts[1].reportedTotal = 0;
  assert.throws(() => substitutionReceipt(input), /Unsupported query cannot claim results/);
});

test('F2 original c08f73ba: preserve publication and prosecution dates without legal conclusions', () => {
  const result = patentTimeline(fixture('patent'));
  assert.deepEqual(result.members, [
    { id: 'toy-pub-kite-a', familyId: 'toy-family-kite', publishedOn: '2024-04-10' },
    { id: 'toy-pub-kite-b', familyId: 'toy-family-kite', publishedOn: '2024-06-21' },
  ]);
  assert.deepEqual(result.timeline, [{ id: 'toy-event-kite-1', familyId: 'toy-family-kite', publicationId: 'toy-pub-kite-b',
    eventOn: '2025-01-09', kind: 'office-action-issued' }]);
  assert.equal(result.ownership.owner, null);
  assert.equal(result.legalStatus, 'not-established');
});

test('F2 consolidated c08f73ba: link exact family members and event date; hold ambiguous ownership', () => {
  const input = fixture('patent');
  const { familyId, members, timeline, ownership } = patentTimeline(input);
  assert.equal(familyId, 'toy-family-kite');
  assert.deepEqual(members.map(member => member.id), ['toy-pub-kite-a', 'toy-pub-kite-b']);
  assert.deepEqual(timeline.map(({ publicationId, eventOn }) => [publicationId, eventOn]), [['toy-pub-kite-b', '2025-01-09']]);
  assert.deepEqual(ownership, { publicationId: 'toy-pub-kite-a', recordedOn: '2025-03-01',
    candidates: ['Toy Fold Studio', 'Toy String Workshop'], owner: null, state: 'unresolved' });
  input.events[0].publicationId = 'toy-pub-unrelated';
  assert.throws(() => patentTimeline(input), /Invalid held event/);
});
