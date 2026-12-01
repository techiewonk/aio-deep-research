import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acquisitionStopLedger, authorYearReceipt, publicationTrend, softwarePriorArt
} from '../../../skills/research-scholarly-search/scripts/check-held-search-coverage-receipts.mjs';

const authorName = 'A. Example';
const work = (id, author, publication_year, doi = null, access) => ({ id, title: `School workshop record ${id}`,
  publication_year, authors: [{ id: author, display_name: authorName }], doi,
  ...(access === undefined ? {} : { open_access: access }) });
const authorBranches = [{ id: 'author-first', authorId: 'A101', authorName, pages: [
  { number: 1, cursor: null, nextCursor: 'first-2', rows: [work('W101', 'A101', 2031, '10.0000/fictional-workshop', false)] },
  { number: 2, cursor: 'first-2', nextCursor: null, rows: [work('W102', 'A101', 2031, null, true)] }
] }, { id: 'author-second', authorId: 'A102', authorName, pages: [
  { number: 1, cursor: null, nextCursor: 'second-2', rows: [work('W201', 'A102', 2031)] }
] }];

test('author/year mapping preserves identities and cursor-local count scope', () => {
  const receipt = authorYearReceipt(authorBranches);
  assert.deepEqual(receipt.field, { source: 'publication_year', mapped: 'year' });
  const [complete, partial] = receipt.branches;
  assert.deepEqual([complete.author, partial.author], [
    { nativeId: 'A101', displayName: authorName }, { nativeId: 'A102', displayName: authorName }
  ]);
  assert.deepEqual([complete.state, complete.nextCursor, partial.state, partial.nextCursor],
    ['complete', null, 'partial', 'second-2']);
  assert.deepEqual(complete.groups, [{ year: 2031, nativeIds: ['W101', 'W102'], observed: 2, exact: 2 }]);
  assert.deepEqual(partial.groups, [{ year: 2031, nativeIds: ['W201'], observed: 1, exact: null }]);
  assert.deepEqual(complete.works[0], { nativeId: 'W101', title: 'School workshop record W101',
    doi: '10.0000/fictional-workshop', authors: [{ nativeId: 'A101', displayName: authorName }], openAccess: false });
  assert.equal(partial.works[0].openAccess, null);
  const wrongScope = structuredClone(authorBranches);
  wrongScope[1].pages[0].rows[0].authors[0].id = 'A101';
  assert.throws(() => authorYearReceipt(wrongScope), /outside held author scope/);
  const wrongCursor = structuredClone(authorBranches);
  wrongCursor[0].pages[1].cursor = 'second-2';
  assert.throws(() => authorYearReceipt(wrongCursor), /cursor chain/);
});

const index = 'school-index';
const corpus = 'school-reports';
const exact = (year, outputs, corpusTotal) => ({ year, index, corpus, state: 'exact', outputs, corpusTotal, reason: null });
const other = (year, state, outputs, reason, source = index) => ({ year, index: source, corpus,
  state, outputs, reason, corpusTotal: null });
const trendInput = { index, corpus, series: [
  { topic: 'workshops', buckets: [exact(2030, 8, 32), exact(2031, 24, 64), exact(2032, 32, 64),
    other(2033, 'truncated', 11, 'Indexing lag'), other(2034, 'unavailable', null, 'No held export')] },
  { topic: 'reading', buckets: [exact(2030, 8, 32), exact(2031, 16, 64), exact(2032, 16, 64),
    other(2033, 'proxy', 28, 'Different index', 'bulletin-index')] },
  { topic: 'tutoring', buckets: [exact(2030, 0, 32), exact(2031, 8, 64), exact(2032, 0, 64)] },
  { topic: 'lectures', buckets: [other(2030, 'unavailable', null, 'No held export'), exact(2031, 8, 64)] }
] };

test('annual rankings use only adjacent comparable exact windows and indexed denominators', () => {
  const { series: [workshops, reading, tutoring, lectures], rankings } = publicationTrend(trendInput);
  assert.deepEqual(workshops.buckets.map(({ outputs, corpusTotal, share }) => [outputs, corpusTotal, share]),
    [[8, 32, 0.25], [24, 64, 0.375], [32, 64, 0.5], [11, null, null], [null, null, null]]);
  assert.deepEqual(workshops.changes.map(({ rawGrowth, normalizedGrowth, normalizedAcceleration, reason }) =>
    [rawGrowth, normalizedGrowth, normalizedAcceleration, reason]),
  [[2, 0.5, null, null], [1/3, 1/3, 1/3 - 0.5, null], [null, null, null, 'non-exact-window'],
    [null, null, null, 'non-exact-window']]);
  assert.deepEqual(reading.buckets.at(-1),
    { ...other(2033, 'proxy', 28, 'Different index', 'bulletin-index'), share: null });
  assert.equal(workshops.buckets.at(-2).state, 'truncated');
  assert.equal(workshops.buckets.at(-2).reason, 'Indexing lag');
  assert.equal(workshops.buckets.at(-1).state, 'unavailable');
  assert.deepEqual(tutoring.changes[0], { from: 2030, to: 2031, reason: 'zero-base', rawGrowth: null,
    normalizedGrowth: null, normalizedAcceleration: null });
  assert.deepEqual(lectures.changes[0], { from: 2030, to: 2031, reason: 'non-exact-window', rawGrowth: null,
    normalizedGrowth: null, normalizedAcceleration: null });
  assert.deepEqual(rankings, [
    { from: 2030, to: 2031, ranked: [{ topic: 'workshops', normalizedGrowth: 0.5 }, { topic: 'reading', normalizedGrowth: 0 }] },
    { from: 2031, to: 2032, ranked: [{ topic: 'workshops', normalizedGrowth: 1/3 }, { topic: 'reading', normalizedGrowth: 0 },
      { topic: 'tutoring', normalizedGrowth: -1 }] }
  ]);
  const mismatched = structuredClone(trendInput);
  mismatched.series[1].buckets[0].corpusTotal = 48;
  assert.throws(() => publicationTrend(mismatched), /Inconsistent corpus totals/);
  const gap = publicationTrend({ index, corpus, series: [{ topic: 'reading', buckets: [exact(2030, 8, 32), exact(2032, 16, 64)] }] });
  assert.equal(gap.series[0].changes[0].reason, 'nonadjacent-years');
  assert.deepEqual(gap.rankings, []);
});

const protocol = { scope: 'school-workshops', consecutiveCompleteZero: 2,
  rationale: 'Check two complete waves for repeat-only yields before ending this acquisition route.' };
const batch = (id, parentStudy, studies) => ({ id, scope: protocol.scope, branches: [
  { id: 'citation-leads', parentStudy, state: 'complete', reason: null,
    leads: studies.map(study => ({ study, eligibility: 'eligible' })) }
] });
const batches = [batch('initial', null, ['study-A', 'study-B', 'study-C']),
  batch('wave-1', 'study-A', ['study-B', 'study-B']), batch('wave-2', 'study-B', ['study-A'])];

test('stop threshold counts eligible identities once and does not promote unresolved waves to zero', () => {
  const complete = acquisitionStopLedger({ protocol, batches });
  assert.deepEqual(complete.protocol, protocol);
  assert.deepEqual(complete.batches.map(row => row.eligibleNew), [3, 0, 0]);
  assert.deepEqual(complete.batches.map(row => row.consecutiveCompleteZero), [0, 1, 2]);
  assert.equal(complete.thresholdMet, true);
  assert.deepEqual(complete.unresolved, []);
  const interrupted = structuredClone(batches);
  interrupted[1].branches.push({ id: 'appendix', parentStudy: 'study-C', state: 'inaccessible', reason: 'No held pages', leads: [] });
  const partial = acquisitionStopLedger({ protocol, batches: interrupted });
  assert.deepEqual(partial.batches.map(row => row.eligibleNew), [3, null, 0]);
  assert.deepEqual(partial.batches.map(row => row.consecutiveCompleteZero), [0, 0, 1]);
  assert.deepEqual(partial.batches[1].observedNew, []);
  assert.ok(partial.batches[1].coverage[0].sightings.every(row => row.duplicate));
  assert.deepEqual(partial.batches.slice(1).map(row => row.coverage[0].parentStudy), ['study-A', 'study-B']);
  assert.deepEqual(partial.unresolved, [{ batch: 'wave-1', branch: 'appendix', parentStudy: 'study-C',
    state: 'inaccessible', reason: 'No held pages' }]);
  assert.equal(partial.thresholdMet, false);
  const lastPageMissing = structuredClone(batches);
  Object.assign(lastPageMissing[2].branches[0], { state: 'partial', reason: 'Next page not held' });
  assert.deepEqual(acquisitionStopLedger({ protocol, batches: lastPageMissing }).batches.map(row => row.eligibleNew), [3, 0, null]);
});

const revision = '0123456789abcdef0123456789abcdef01234567';
const completeChannel = (channel, hits) => ({ channel, status: 'complete', reason: null, hits,
  page: { number: 1, hasMore: false, ids: hits.map(hit => hit.repository) }, total: { kind: 'exact', value: hits.length } });
const priorArt = { aliases: [{ alias: 'catalog:workshop-kit-old', id: 'catalog:workshop-kit' }], queries: [
  { id: 'q1', submitted: 'workshop timetable', attempts: [completeChannel('catalog', [
    { repository: 'catalog:workshop-kit', canonical: true, revision, rank: 1, rationale: 'Timetable template at this revision' }
  ]), completeChannel('archive', [])] },
  { id: 'q2', submitted: 'class session planner', attempts: [completeChannel('catalog', [
    { repository: 'catalog:workshop-kit-old', canonical: false, revision, rank: 1, rationale: 'Session planner listed under an earlier name' },
    { repository: 'catalog:lesson-notes', canonical: true, revision: 'a'.repeat(40), rank: 2, rationale: 'Notes only, no timetable' }
  ]), { channel: 'archive', status: 'failed', reason: 'No held response', hits: [], page: null, total: null }] }
] };

test('two repository query logs preserve ranked pins, deduplicated aliases and exact empty versus failed', () => {
  const receipt = softwarePriorArt(priorArt);
  assert.deepEqual(receipt.queries.map(({ id, submitted }) => [id, submitted]),
    [['q1', 'workshop timetable'], ['q2', 'class session planner']]);
  const [empty, failed] = receipt.queries.map(query => query.channels[1]);
  assert.deepEqual([empty.status, empty.exactCount, empty.confirmedEmpty], ['complete-held-export', 0, true]);
  assert.deepEqual([failed.status, failed.exactCount, failed.confirmedEmpty, failed.reason], ['failed', null, false, 'No held response']);
  assert.equal(receipt.candidates.length, 2);
  const [kit, notes] = receipt.candidates;
  assert.deepEqual([kit.repository, kit.revision, kit.identityStatus], ['catalog:workshop-kit', revision, 'resolved']);
  assert.deepEqual(kit.sightings.map(({ queryId, repository, rank, rationale }) => [queryId, repository, rank, rationale]), [
    ['q1', 'catalog:workshop-kit', 1, 'Timetable template at this revision'],
    ['q2', 'catalog:workshop-kit-old', 1, 'Session planner listed under an earlier name']
  ]);
  assert.equal(notes.sightings[0].rank, 2);
  const nonterminal = structuredClone(priorArt);
  nonterminal.queries[0].attempts[1].page.hasMore = true;
  assert.throws(() => softwarePriorArt(nonterminal), /Unverified terminal export/);
  const changedRevision = structuredClone(priorArt);
  changedRevision.queries[1].attempts[0].hits[0].revision = 'b'.repeat(40);
  assert.equal(softwarePriorArt(changedRevision).candidates.length, 3);
});
