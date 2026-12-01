import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { replayHeldHarvest } from '../../skills/research-scholarly-search/scripts/check-held-harvest-tombstone-replay.mjs';
import { mapConcepts } from '../../skills/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.mjs';
import { crosswalkHeldInstitutes, planCoverage, profileHeldMetadata, recordCoverageAttempts,
  replayChannelFollowup, replayWindowedHarvest }
  from '../../skills/research-scholarly-search/scripts/check-held-harvest-coverage-and-followup-replay.mjs';

const pin = value => {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const metadata = (id, sourceDate, title) => ({ id, kind: 'metadata', sourceDate, title });
const deleted = (id, sourceDate) => ({ id, kind: 'deleted', sourceDate });
function harvest(source, firstRows, secondRows) {
  const initial = { source, page: 1, capturedOn: '2025-05-04', parentSha256: null,
    requestedCursor: null, nextCursor: 'cursor-2', rows: firstRows };
  const first = pin(initial);
  const continuation = { source, page: 2, capturedOn: '2025-05-09', parentSha256: first.sha256,
    requestedCursor: 'cursor-2', nextCursor: null, rows: secondRows };
  return { first, second: pin(continuation), initial, continuation };
}

const replacedAndDeleted = (receipt, amended, withdrawn) => {
  const a = receipt.records.find(row => row.id === amended);
  const b = receipt.records.find(row => row.id === withdrawn);
  assert.equal(a.history.length, 2);
  assert.equal(a.current, a.history[1]);
  assert.equal(a.current.kind, 'metadata');
  assert.notEqual(a.history[0].title, a.current.title);
  assert.equal(b.history.length, 2);
  assert.equal(b.history[0].kind, 'metadata');
  assert.equal(b.current, b.history[1]);
  assert.equal(b.current.kind, 'deleted');
  for (const row of [a, b]) assert.deepEqual(row.history.map(x => x.sha256), receipt.batchSha256s);
};

test('F-7c2 original repository: saved token resumes the replacement and tombstone', () => {
  const fixture = harvest('toy-campus', [metadata('atlas', '2025-05-01', 'Initial atlas'),
    metadata('guide', '2025-05-02', 'Reading guide')], [metadata('atlas', '2025-05-05', 'Revised atlas'),
    deleted('guide', '2025-05-07')]);
  const before = replayHeldHarvest({ first: fixture.first });
  assert.deepEqual(before.resume, { afterPage: 1, lastBatchSha256: fixture.first.sha256,
    savedCursor: 'cursor-2', state: 'pending', expiry: null });
  assert.throws(() => replayHeldHarvest({ first: fixture.first,
    second: pin({ ...fixture.continuation, requestedCursor: 'other' }) }), /checkpoint/);
  const after = replayHeldHarvest(fixture);
  assert.equal(after.complete, true);
  replacedAndDeleted(after, 'atlas', 'guide');
});

test('F-7c2 consolidated repository: an overlapping sighting does not create a second row', () => {
  const repeated = metadata('map', '2025-05-04', 'Folded map');
  const fixture = harvest('toy-local', [repeated, metadata('index', '2025-05-03', 'Index'),
    metadata('notes', '2025-05-02', 'Desk notes')], [repeated, metadata('index', '2025-05-06', 'New index'),
    deleted('notes', '2025-05-07')]);
  const checkpoint = replayHeldHarvest({ first: fixture.first });
  assert.equal(checkpoint.complete, false);
  assert.equal(checkpoint.resume.savedCursor, fixture.continuation.requestedCursor);
  const after = replayHeldHarvest(fixture);
  assert.equal(after.complete, true);
  assert.equal(after.records.length, 3);
  assert.deepEqual(after.records.find(row => row.id === 'map').history.map(x => x.decision), ['applied', 'repeat']);
  replacedAndDeleted(after, 'index', 'notes');
});

const concepts = [{ id: 'sign', mesh: 'Signs', freeText: ['route map'],
  proximity: { terms: ['tactile', 'map'], distance: 3 } }];
const proximityQuery = '("Signs"[MeSH Terms] OR "route map"[Title/Abstract] OR "tactile map"[Title/Abstract:~3])';
const broadQuery = '(CONTROLLED("Signs") OR TIAB("route map") OR (TIAB("tactile") AND TIAB("map")))';
const syntaxCheck = (sourceIds, targetIds, expected) => mapConcepts(concepts,
  { submitted: proximityQuery, ids: sourceIds }, { submitted: broadQuery, ids: targetIds }, expected);

test('F-7c2 baseline syntax loss and held sentinel observations', () => {
  const report = syntaxCheck(['sentinel-a', 'sentinel-b'], ['sentinel-a'], ['sentinel-a', 'sentinel-b']);
  assert.deepEqual(report.losses, [{ concept: 'sign', operator: 'proximity:3', replacement: 'AND (distance not enforced)' }]);
  assert.deepEqual(report.sentinels, [{ id: 'sentinel-a', source: true, target: true },
    { id: 'sentinel-b', source: true, target: false }]);
});

function windowDeclaration(fixture) {
  return [{ batchSha256: fixture.first.sha256, from: '2025-05-01', through: '2025-05-04' },
    { batchSha256: fixture.second.sha256, from: '2025-05-04', through: '2025-05-08' }];
}

test('F-7c2 original dated harvest: overlapping windows retain the updated revision after interruption', () => {
  const repeat = metadata('fold', '2025-05-04', 'Folding guide');
  const fixture = harvest('toy-periodical', [repeat, metadata('chart', '2025-05-01', 'First chart')],
    [repeat, metadata('chart', '2025-05-05', 'Revised chart')]);
  const windows = windowDeclaration(fixture);
  const held = replayWindowedHarvest({ first: fixture.first, windows: pin(windows.slice(0, 1)) });
  assert.equal(held.complete, false);
  assert.equal(held.resume.savedCursor, fixture.continuation.requestedCursor);
  const report = replayWindowedHarvest({ ...fixture, windows: pin(windows) });
  assert.equal(report.complete, true);
  assert.deepEqual(report.windows, windows);
  assert.equal(report.uniqueIdentityCount, 2);
  assert.deepEqual(report.records.find(row => row.id === 'chart').history.map(row => row.title), ['First chart', 'Revised chart']);
  assert.equal(report.records.find(row => row.id === 'chart').current.title, 'Revised chart');
  assert.throws(() => replayWindowedHarvest({ ...fixture, windows: pin([windows[0], { ...windows[1], from: '2025-05-05' }]) }), /Window/);
  const other = harvest('toy-other', fixture.initial.rows, fixture.continuation.rows);
  assert.throws(() => replayWindowedHarvest({ ...other, windows: pin(windows) }), /Window/);
});

test('F-7c2 consolidated dated harvest: one repeated ID plus a replacement and deletion with histories', () => {
  const repeat = metadata('zine', '2025-05-04', 'Bench zine');
  const fixture = harvest('toy-reading-room', [repeat, metadata('card', '2025-05-01', 'Card'),
    metadata('handout', '2025-05-02', 'Handout')],
  [repeat, metadata('card', '2025-05-06', 'Revised card'), deleted('handout', '2025-05-08')]);
  const windows = windowDeclaration(fixture);
  const initial = replayWindowedHarvest({ first: fixture.first, windows: pin(windows.slice(0, 1)) });
  assert.equal(initial.resume.state, 'pending');
  assert.equal(initial.resume.savedCursor, fixture.continuation.requestedCursor);
  const report = replayWindowedHarvest({ ...fixture, windows: pin(windows) });
  assert.equal(report.resume.state, 'terminal');
  assert.equal(report.uniqueIdentityCount, 3);
  assert.deepEqual(report.records.find(row => row.id === 'zine').history.map(row => row.decision), ['applied', 'repeat']);
  replacedAndDeleted(report, 'card', 'handout');
});

function channelFixture(prefix) {
  const row = (nativeId, identity) => ({ nativeId, namespace: `${prefix}-series`, identity, version: 'r1' });
  const a = { channel: `${prefix}-shelf`, rows: [row('a1', 'primary')] };
  const b = { channel: `${prefix}-catalog`, rows: [row('b2', 'companion')] };
  const originals = [pin(a), pin(b)];
  const next = { channel: b.channel, rows: [row('b3', 'primary'), row('b4', 'extra')] };
  return { a, b, originals, next };
}

test('F-7c2 original follow-up: resume from two pinned original channel receipts', () => {
  const { a, b, originals, next } = channelFixture('paper');
  const held = replayChannelFollowup({ originals });
  assert.equal(held.state, 'awaiting-held-followup');
  const followup = pin({ ...next, parentSha256: held.parentSha256 });
  const report = replayChannelFollowup({ originals, followup });
  assert.deepEqual(report.originals, [{ ...a, sha256: originals[0].sha256 }, { ...b, sha256: originals[1].sha256 }]);
  assert.deepEqual(report.records.find(row => row.identity === 'primary').sightings.map(row => [row.channel, row.sha256]),
    [[a.channel, originals[0].sha256], [b.channel, followup.sha256]]);
  assert.equal(report.records.length, 3);
  assert.deepEqual(report.followupDecisions.map(row => row.decision), ['linked', 'appended']);
  assert.throws(() => replayChannelFollowup({ originals: [pin({ ...a, rows: [] }), originals[1]], followup }), /Stale/);
});

test('F-7c2 consolidated follow-up: keep both receipts and reject a stale parent before appending', () => {
  const { originals, next } = channelFixture('postcard');
  const held = replayChannelFollowup({ originals });
  assert.throws(() => replayChannelFollowup({ originals, followup: pin({ ...next, parentSha256: originals[0].sha256 }) }), /Stale/);
  const report = replayChannelFollowup({ originals, followup: pin({ ...next, parentSha256: held.parentSha256 }) });
  assert.deepEqual(report.originals, held.originals);
  assert.deepEqual(report.records.map(row => [row.identity, row.sightings.length]), [['primary', 2], ['companion', 1], ['extra', 1]]);
  assert.deepEqual(report.followupDecisions.map(row => [row.nativeId, row.decision]), [['b3', 'linked'], ['b4', 'appended']]);
});

test('F-7c2 original coverage: a skipped trial registry affects the intervention route, not education mapping', () => {
  const cards = [
    { id: 'fixture-clinics', role: 'clinical-index', status: 'held', reason: 'Held intervention paper metadata' },
    { id: 'fixture-trials', role: 'trial-registry', status: 'unsearched', reason: 'No held registry export' },
    { id: 'fixture-classrooms', role: 'education-index', status: 'held', reason: 'Held classroom mapping papers' },
    { id: 'fixture-ed-archive', role: 'education-archive', status: 'held', reason: 'Held local classroom reports' },
  ];
  const clinical = planCoverage(cards, 'intervention');
  const education = planCoverage(cards, 'education-mapping');
  assert.deepEqual(clinical.planned.map(row => row.id), ['fixture-clinics', 'fixture-trials']);
  assert.deepEqual(clinical.gaps, [{ ...cards[1], consequence: 'registered but unpublished intervention studies not checked' }]);
  assert.deepEqual(education.planned.map(row => row.id), ['fixture-classrooms', 'fixture-ed-archive']);
  assert.deepEqual(education.gaps, []);
  assert.deepEqual(planCoverage(cards.slice(0, 3), 'education-mapping').missingRoles, ['education-archive']);
});

const attempt = (provider, query, overrides = {}) => ({ provider, query, status: 'complete',
  fallbackFor: null, expectedIds: [], page: { number: 1, hasMore: false, ids: [] },
  total: { kind: 'exact', value: 0 }, leads: [], ...overrides });
const failed = { status: 'failed', page: null, total: null, reason: 'Held timeout' };

test('F-7c2 consolidated coverage: syntax loss, measured sentinel recall, failed index versus empty fallback', () => {
  const held = [attempt('toy-first', proximityQuery, { ...failed, expectedIds: ['s1', 's2'] }),
    attempt('toy-broad', broadQuery, { expectedIds: ['s1', 's2'], page: { number: 1, hasMore: false, ids: ['s1'] }, total: { kind: 'exact', value: 1 } }),
    attempt('toy-fallback', 'route map', { fallbackFor: 'toy-first' })];
  const [primary, broad, fallback] = recordCoverageAttempts(pin(held));
  // The syntax comparison uses a separate held reference, not an empty export attributed to the failed index.
  const syntax = syntaxCheck(['s1', 's2'], held[1].page.ids, broad.sentinelRecall.expected);
  assert.equal(syntax.losses[0].operator, 'proximity:3');
  assert.equal(syntax.sentinels[1].target, false);
  assert.deepEqual(broad.sentinelRecall, { expected: ['s1', 's2'], found: ['s1'], recall: 0.5 });
  assert.deepEqual([primary.status, primary.exactCount, primary.sentinelRecall, primary.confirmedEmpty], ['failed', null, null, false]);
  assert.deepEqual([fallback.status, fallback.exactCount, fallback.confirmedEmpty, fallback.equivalentCoverage], ['complete-held-export', 0, true, false]);
  const [missed] = recordCoverageAttempts(pin([attempt('toy-empty-miss', 'maps', { expectedIds: ['s1'] })]));
  assert.deepEqual([missed.exactCount, missed.sentinelRecall.recall, missed.confirmedEmpty], [0, 0, false]);
  assert.throws(() => recordCoverageAttempts(pin([held[0], { ...held[2], page: { ...held[2].page, hasMore: true } }])), /terminal/);
});

const access = (state, locator = null) => ({ state, locator });
const publication = (nativeId, nativeTitle, publishedOn, result = access('not-checked')) =>
  ({ nativeId, nativeTitle, publishedOn, access: result });

test('F-816 original thesis: bilingual searches share a thesis ID and preserve its native title', () => {
  const thesis = publication('tez-11', 'Kütüphane raflarında renkli işaretler', '2018-06-10', access('inaccessible', 'toy-access-note:1'));
  const searches = [
    { id: 'tr-search', language: 'tr', query: 'kütüphane rafı işaretleri', rows: [thesis] },
    { id: 'en-search', language: 'en', query: 'library shelf signs', rows: [thesis,
      publication('tez-12', 'Raf etiketleri', '2021-12-01')] },
  ];
  const report = profileHeldMetadata(pin({ provider: 'toy-thesis', indexingStartYear: null, searches, harvest: [] }));
  assert.deepEqual(report.queries, searches.map(({ id, language, query }) => ({ id, language, query })));
  assert.equal(report.metadataCount, 2);
  const held = report.records.find(row => row.nativeId === 'tez-11');
  assert.equal(held.nativeTitle, 'Kütüphane raflarında renkli işaretler');
  assert.deepEqual(held.matches, ['tr-search', 'en-search'].map(queryId => ({ queryId, row: 1,
    access: { state: 'inaccessible', locator: 'toy-access-note:1' } })));
  assert.equal(report.records[1].matches[0].access.state, 'not-checked');
});

test('F-816 consolidated thesis: pre-indexing date and held access state stay separate from metadata match', () => {
  const early = publication('tez-90', 'Sessiz okuma köşeleri', '2010-03-01', access('inaccessible', 'toy-note:early'));
  const later = publication('tez-91', 'Okuma masaları', '2021-09-19', access('accessible', 'toy-note:later'));
  const report = profileHeldMetadata(pin({ provider: 'toy-graduate', indexingStartYear: 2016,
    searches: [{ id: 'tr-a', language: 'tr', query: 'okuma alanı', rows: [early, later] }],
    harvest: [{ nativeId: 'tez-90', harvestedOn: '2025-01-08', locator: 'toy-harvest:3' }] }));
  assert.deepEqual(report.records[0].indexing, { state: 'unverified', reason: 'before-stated-indexing-year' });
  assert.equal(report.records[0].publishedOn, '2010-03-01');
  assert.equal(report.records[0].harvest[0].harvestedOn, '2025-01-08');
  assert.equal(report.records[0].matches[0].access.state, 'inaccessible');
  assert.equal(report.records[1].matches[0].access.state, 'accessible');
  assert.equal(report.metadataCount, 2);
});

test('F-816 original astronomy: ADS failure, empty astro-ph fallback, unverified discovery lead', () => {
  const held = [attempt('ADS', 'toy prism survey', failed),
    attempt('arXiv-astro-ph', 'cat:astro-ph AND toy prism survey', { fallbackFor: 'ADS' }),
    attempt('Giiisp', 'toy prism survey', { fallbackFor: 'ADS', status: 'discovery-only', reason: 'No authority match held',
      page: null, total: null, leads: ['toy-prism-lead'] })];
  const [primary, fallback, discovery] = recordCoverageAttempts(pin(held));
  assert.deepEqual([primary.provider, primary.status, primary.exactCount, primary.confirmedEmpty], ['ADS', 'failed', null, false]);
  assert.deepEqual([fallback.provider, fallback.fallbackFor, fallback.exactCount, fallback.confirmedEmpty, fallback.equivalentCoverage],
    ['arXiv-astro-ph', 'ADS', 0, true, false]);
  assert.deepEqual(discovery.candidates, [{ id: 'toy-prism-lead', provider: 'Giiisp', identityStatus: 'unverified' }]);
  assert.deepEqual([discovery.exactCount, discovery.confirmedEmpty, discovery.equivalentCoverage], [null, false, false]);
});

test('F-816 consolidated astronomy: lossy proximity translation and sentinel recall do not repair a failed index', () => {
  const expectedIds = ['sky-1', 'sky-2'];
  const held = [attempt('toy-sky-index', proximityQuery, { ...failed, expectedIds }),
    attempt('toy-sky-broad', broadQuery, { fallbackFor: 'toy-sky-index', expectedIds,
      page: { number: 1, hasMore: false, ids: ['sky-2'] }, total: { kind: 'exact', value: 1 } }),
    attempt('toy-sky-archive', 'sky route maps', { fallbackFor: 'toy-sky-index' })];
  const [primary, broad, fallback] = recordCoverageAttempts(pin(held));
  assert.equal(syntaxCheck(expectedIds, held[1].page.ids, expectedIds).losses[0].replacement, 'AND (distance not enforced)');
  assert.deepEqual(broad.sentinelRecall, { expected: expectedIds, found: ['sky-2'], recall: 0.5 });
  assert.deepEqual([primary.status, primary.sentinelRecall, primary.exactCount], ['failed', null, null]);
  assert.deepEqual([fallback.status, fallback.confirmedEmpty, fallback.equivalentCoverage], ['complete-held-export', true, false]);
});

test('F-816 original hosting: publication and repository harvest dates stay separate; hosting does not prove indexing', () => {
  const row = publication('journal-4', 'Renkli okuma lambaları', '2020-02-10');
  const fixture = { provider: 'toy-journal-host', indexingStartYear: null,
    searches: [{ id: 'online-record', language: 'tr', query: 'okuma lambaları', rows: [row] }],
    harvest: [{ nativeId: 'journal-4', harvestedOn: '2025-04-22', locator: 'toy-export:1' }] };
  const [held] = profileHeldMetadata(pin(fixture)).records;
  assert.equal(held.publishedOn, '2020-02-10');
  assert.deepEqual(held.harvest, [{ harvestedOn: '2025-04-22', locator: 'toy-export:1', row: 1 }]);
  assert.deepEqual(held.indexing, { state: 'unverified', reason: 'no-held-index-entry' });
  assert.throws(() => profileHeldMetadata(pin({ ...fixture, harvest: [{ ...fixture.harvest[0], nativeId: 'unbound' }] })), /Unbound/);
});

test('F-816 consolidated hosting: a recent harvest date does not make a vintage metadata match indexed or accessible', () => {
  const row = publication('folio-5', 'Eski çizim masaları', '2008-10-03', access('inaccessible', 'toy-hold:4'));
  const data = pin({ provider: 'toy-folio-host', indexingStartYear: 2012,
    searches: [{ id: 'host-entry', language: 'tr', query: 'çizim masası', rows: [row] }],
    harvest: [{ nativeId: 'folio-5', harvestedOn: '2024-08-09', locator: 'toy-folio-export:2' }] });
  const report = profileHeldMetadata(data);
  assert.equal(report.metadataCount, 1);
  const [held] = report.records;
  assert.deepEqual([held.publishedOn, held.harvest[0].harvestedOn], ['2008-10-03', '2024-08-09']);
  assert.deepEqual(held.indexing, { state: 'unverified', reason: 'before-stated-indexing-year' });
  assert.equal(held.matches[0].access.state, 'inaccessible');
  assert.throws(() => profileHeldMetadata({ bytes: data.bytes, sha256: '0'.repeat(64) }), /pin/);
});

function instituteFixture(name) {
  const institutes = [{ id: 'institute-1', label: `${name} Institute of Maps`, aliases: [`${name} Maps`, `${name} Institute`] },
    { id: 'institute-2', label: `${name} Institute for Maps`, aliases: [`${name} Cartography`, `${name} Institute`] }];
  const redirects = [{ obsoleteId: 'institute-0', currentId: 'institute-1', originalAlias: `Old ${name} Map Room`, locator: 'toy-authority:redirect-1' }];
  return { authority: 'toy-public-institute-catalog', institutes, redirects };
}

test('F-816 original crosswalk: held obsolete identifier resolves one of two similarly named institutes', () => {
  const fixture = instituteFixture('Birchglass');
  const input = pin(fixture);
  const lookup = { kind: 'obsolete-id', value: 'institute-0' };
  const resolved = crosswalkHeldInstitutes(input, lookup);
  assert.equal(resolved.status, 'resolved-from-held-redirect');
  assert.deepEqual(resolved.institute, fixture.institutes[0]);
  assert.deepEqual(resolved.evidence, [{ ...fixture.redirects[0], authority: fixture.authority, sha256: input.sha256 }]);
  assert.equal(crosswalkHeldInstitutes(pin({ ...fixture, redirects: [] }), lookup).status, 'unverified');
  const ambiguous = crosswalkHeldInstitutes(input, { kind: 'name', value: 'Birchglass Institute' });
  assert.deepEqual([ambiguous.status, ambiguous.candidates, ambiguous.evidence], ['ambiguous', fixture.institutes, []]);
});

test('F-816 consolidated crosswalk: preserve the alias and do not decide a name or conflicting redirects', () => {
  const fixture = instituteFixture('Cedarbell');
  const lookup = { kind: 'obsolete-id', value: 'institute-0' };
  const input = pin(fixture);
  const resolved = crosswalkHeldInstitutes(input, lookup);
  assert.equal(resolved.status, 'resolved-from-held-redirect');
  assert.equal(resolved.institute.id, 'institute-1');
  assert.equal(resolved.evidence[0].originalAlias, 'Old Cedarbell Map Room');
  const ambiguous = crosswalkHeldInstitutes(input, { kind: 'name', value: ' cedarbell institute ' });
  assert.deepEqual([ambiguous.status, ambiguous.candidates.map(row => row.id)], ['ambiguous', ['institute-1', 'institute-2']]);
  assert.equal(crosswalkHeldInstitutes(input, { kind: 'name', value: 'Cedarbell Maps' }).status, 'unverified');
  const conflicting = pin({ ...fixture, redirects: [...fixture.redirects,
    { ...fixture.redirects[0], currentId: 'institute-2', locator: 'toy-authority:redirect-2' }] });
  assert.equal(crosswalkHeldInstitutes(conflicting, lookup).status, 'ambiguous');
});
