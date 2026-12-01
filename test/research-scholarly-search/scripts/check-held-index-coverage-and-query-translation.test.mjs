import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bilingualWorksheet, controlledMetadata, mapConcepts, openAlexReceipt,
  reconcileBatches, replayPages, resolveAlias } from
  '../../../skills/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.mjs';

const markdown = readFileSync(new URL('../../../skills/research-scholarly-search/assets/held-index-coverage-and-query-translation.md', import.meta.url), 'utf8');
function fixture(label) {
  const match = new RegExp('^```json ' + label + '\\r?\\n([\\s\\S]+?)^```$', 'm').exec(markdown);
  assert.ok(match, `Missing fixture ${label}`);
  return JSON.parse(match[1]);
}
const { search, resume, aliases, batches } = fixture('pubmed');
const bilingual = fixture('bilingual');
const worksheet = (excerpts = bilingual.excerpts) => bilingualWorksheet(bilingual.exports, bilingual.blocked, excerpts, bilingual.pdfPages);
const conflict = { alias: 'shared-label', status: 'unresolved', id: null,
  candidates: ['910000001', '910000002'], reason: 'conflicting-alias' };
const submitted = '"Transportation"[MeSH Terms] OR "night bus"[Title/Abstract]';
const translation = '"transportation"[MeSH Terms] OR "night bus"[Title/Abstract]';

function partialAliasReplay() {
  const receipt = replayPages(search, resume.slice(0, 1));
  assert.equal(receipt.submitted, submitted);
  assert.equal(receipt.translation, translation);
  assert.equal(receipt.coverage, 'incomplete');
  assert.deepEqual(receipt.ids, ['910000001']);
  assert.deepEqual(receipt.missing, ['910000002']);
  // Keep the conflicting candidate even when only one target appears in the partial export.
  assert.deepEqual(resolveAlias('shared-label', aliases, new Set(receipt.ids)), conflict);
}

test('F1 original 45231546: retain field scopes and resolve only supported report aliases', () => {
  const receipt = replayPages(search, resume);
  assert.equal(receipt.submitted, submitted);
  const ids = new Set(receipt.ids);
  for (const [alias, id] of [['report-a', '910000001'], ['report-b', '910000002']]) {
    assert.deepEqual(resolveAlias(alias, aliases, ids), { alias, id, status: 'resolved', candidates: [id] });
  }
  assert.deepEqual(resolveAlias('unknown-report', aliases, ids),
    { alias: 'unknown-report', status: 'unresolved', id: null, candidates: [], reason: 'alias-not-held' });
});
test('F1 consolidated 45231546: partial replay cannot resolve a conflicting alias', partialAliasReplay);

test('F1 original 4afdde64: overlap, access exception and verbatim held PDF excerpt', () => {
  const receipt = worksheet();
  assert.equal(receipt.unique, 3);
  assert.equal(receipt.sightings.flat().length, 4);
  assert.equal(receipt.unsearched.reason, 'No fixture access entitlement');
  assert.deepEqual(receipt.themes, [{ theme: 'Stop markers', index: 'es-toy', id: 'es-shared',
    pdf: 'stop-signs-fixture.pdf', page: 3, text: 'El mapa marca la parada nocturna con un círculo.' }]);
  for (const change of [{ id: 'unknown-row' }, { page: 2 }, { text: 'A paraphrase, not the excerpt.' }]) {
    assert.throws(() => worksheet([{ ...bilingual.excerpts[0], ...change }]), /Invalid held PDF excerpt/);
  }
});
test('F1 consolidated 4afdde64: retain both languages and leave blocked native index unsearched', () => {
  const receipt = worksheet();
  assert.equal(receipt.unique, 3);
  assert.deepEqual(receipt.sightings[0], [{ index: 'en-toy', id: 'en-shared' }, { index: 'es-toy', id: 'es-shared' }]);
  assert.deepEqual(receipt.queries, [
    { index: 'en-toy', language: 'en', native: 'night bus AND sign', translated: 'bus nocturno AND señal' },
    { index: 'es-toy', language: 'es', native: 'bus nocturno AND señal', translated: 'night bus AND sign' }
  ]);
  assert.deepEqual(receipt.unsearched, { index: 'es-native-archive', language: 'es', native: 'mapa de parada',
    reason: 'No fixture access entitlement', status: 'unsearched' });
});

test('F1 original 7e844959: reject a missing sentinel then resume with attempt history intact', () => {
  const held = replayPages(search, resume.slice(0, 1));
  assert.deepEqual(held.pages.map(page => page.number), [1]);
  assert.equal(held.nextPage, 2);
  assert.deepEqual(held.missing, ['910000002']);
  const repaired = replayPages(search, resume);
  assert.equal(repaired.submitted, submitted);
  assert.equal(repaired.translation, translation);
  assert.equal(repaired.coverage, 'complete-held-window');
  assert.deepEqual(repaired.ids, ['910000001', '910000002']);
  assert.deepEqual(repaired.resumeAttempts, [
    { page: { number: 2, hasMore: false, rows: [{ id: '910000003', terms: ['Transportation'] }] }, outcome: 'missing-sentinel' },
    { page: { number: 2, hasMore: false, rows: [{ id: '910000002', terms: [] }] }, outcome: 'accepted' }
  ]);
});
test('F1 consolidated 7e844959: partial replay cannot resolve a conflicting alias', partialAliasReplay);

test('F1 original 91838ff6: reconcile retry, conflicting alias and absent summary', () => {
  const [, retried, conflicting, absent] = reconcileBatches(batches, aliases);
  assert.deepEqual(retried, { id: '910000002', history: [{ batch: 'batch-1', summary: 'absent' },
    { batch: 'batch-2', summary: 'held' }], identity: { status: 'resolved', id: '910000002' }, summary: 'held' });
  assert.deepEqual(conflicting.identity, conflict);
  assert.deepEqual(conflicting.history, [{ batch: 'batch-1', summary: 'absent' }]);
  assert.deepEqual(absent, { id: '910000004', history: [{ batch: 'batch-2', summary: 'absent' }],
    identity: { alias: '910000004', status: 'unresolved', id: null, candidates: [], reason: 'alias-not-held' }, summary: 'absent' });
});
test('F1 consolidated 91838ff6: partial replay cannot resolve a conflicting alias', partialAliasReplay);

const openAlex = fixture('openalex');
const work = { kind: 'work', id: 'W910000001' };
const institution = { kind: 'institution', id: 'I910000001' };
const author = { alias: 'A. Marker', status: 'unresolved', id: null,
  candidates: ['A910000001', 'A910000002'], reason: 'conflicting-alias' };
const heldAggregate = { metric: 'unique-works', observed: 1, status: 'incomplete', exact: null };

function partialTypedReplay() {
  const receipt = openAlexReceipt(openAlex);
  assert.deepEqual(receipt.publications.map(row => row.work), [work]);
  assert.deepEqual(receipt.affiliations.map(({ institution, author }) => ({ institution, author })), [{ institution, author }]);
  assert.equal(receipt.nextPage, 2);
  assert.deepEqual(receipt.aggregate, heldAggregate);
}

test('F2 original 9105d6b4: type boundaries, unresolved alias and a partial aggregate', () => {
  const receipt = openAlexReceipt(openAlex);
  const [affiliation] = receipt.affiliations;
  assert.deepEqual(affiliation.work, work);
  assert.deepEqual(affiliation.institution, institution);
  assert.deepEqual(affiliation.author, author);
  assert.deepEqual(receipt.aggregate, heldAggregate);
  const invalid = structuredClone(openAlex);
  invalid.pages[0].rows[0].affiliations[0].institution_id = invalid.pages[0].rows[0].id;
  assert.throws(() => openAlexReceipt(invalid), /Invalid institution ID/);
});
test('F2 consolidated 9105d6b4: retain typed IDs and hold aggregate after page 1', partialTypedReplay);

test('F2 original 95c320b7: normalize publication and dated affiliation; withhold exact total', () => {
  const receipt = openAlexReceipt(openAlex);
  assert.deepEqual(receipt.publications, [{ work, title: 'Night bus signage', year: 2024 }]);
  assert.deepEqual(receipt.affiliations, [{ work, institution, date: '2024-03-15', author }]);
  assert.equal(receipt.nextPage, 2);
  assert.deepEqual(receipt.aggregate, heldAggregate);
  const completed = structuredClone(openAlex);
  completed.pages.push({ number: 2, hasMore: false, rows: [] });
  assert.deepEqual(openAlexReceipt(completed).aggregate,
    { metric: 'unique-works', observed: 1, status: 'exact-held-window', exact: 1 });
});
test('F2 consolidated 95c320b7: retain typed IDs and hold aggregate after page 1', partialTypedReplay);

test('F2 original 34f47bb7: map all three concept blocks and test both sentinels', () => {
  const { blocks, sourceExport, targetExport } = fixture('concepts');
  const output = mapConcepts(blocks, sourceExport, targetExport, search.expectedIds);
  assert.deepEqual(output.blocks, [
    { id: 'setting', source: '("Transportation"[MeSH Terms] OR "night bus"[Title/Abstract])',
      target: '(CONTROLLED("Transportation") OR TIAB("night bus"))' },
    { id: 'aid', source: '("Signs and Symbols"[MeSH Terms] OR "stop map"[Title/Abstract] OR "tactile map"[Title/Abstract:~3])',
      target: '(CONTROLLED("Signs and Symbols") OR TIAB("stop map") OR (TIAB("tactile") AND TIAB("map")))' },
    { id: 'use', source: '("Orientation"[MeSH Terms] OR "wayfinding"[Title/Abstract])',
      target: '(CONTROLLED("Orientation") OR TIAB("wayfinding"))' }
  ]);
  assert.equal(output.source, output.blocks.map(row => row.source).join(' AND '));
  assert.equal(output.target, output.blocks.map(row => row.target).join(' AND '));
  assert.deepEqual(output.losses, [{ concept: 'aid', operator: 'proximity:3', replacement: 'AND (distance not enforced)' }]);
  assert.deepEqual(output.sentinels, [{ id: '910000001', source: true, target: true },
    { id: '910000002', source: true, target: true }]);
  assert.deepEqual(mapConcepts(blocks, sourceExport, { ...targetExport, ids: ['910000001'] }, search.expectedIds).sentinels[1],
    { id: '910000002', source: true, target: false });
  assert.throws(() => mapConcepts(blocks, { ...sourceExport, submitted }, targetExport, search.expectedIds), /Concept export query mismatch/);
});
test('F2 consolidated 34f47bb7: partial replay cannot resolve a conflicting alias', partialAliasReplay);

test('F2 original 37cbff95: merge exact duplicate PMID only and keep the missing final page visible', () => {
  const receipt = controlledMetadata(fixture('controlled'));
  assert.equal(receipt.coverage, 'incomplete');
  assert.equal(receipt.nextPage, 3);
  assert.deepEqual(receipt.exact, [{ pmid: '910000001', sightings: [
    { page: 1, id: 'row-a', title: 'Night bus signage', terms: ['Transportation'] },
    { page: 2, id: 'row-c', title: 'Night bus signage', terms: ['Transportation'] }
  ] }]);
  assert.deepEqual(receipt.unlinked, [
    { page: 1, id: 'row-b', title: 'Stop map notes', terms: ['Signs and Symbols'] },
    { page: 2, id: 'row-d', title: 'Stop map notes', terms: ['Signs and Symbols'] }
  ]);
});
test('F2 consolidated 37cbff95: partial replay cannot resolve a conflicting alias', partialAliasReplay);
