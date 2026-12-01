import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { citationWorklist, reviseHeldQuery, proceedingsProfile, withoutControlledVocabulary, selectSeeds,
  collaborationCounts, rerankHeldAbstracts, datedTriage, publicQueryCheckpoint }
  from '../../skills/research-scholarly-search/scripts/check-held-scholarly-search-worklists.mjs';
import { mapConcepts } from '../../skills/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.mjs';
import { recordCoverageAttempts, profileHeldMetadata } from '../../skills/research-scholarly-search/scripts/check-held-harvest-coverage-and-followup-replay.mjs';
import { vocabularyBranches, assessTranslation, screeningExports }
  from '../../skills/research-scholarly-search/scripts/check-notebook-retrieval-translation-and-screening-exports.mjs';
import { deriveWorklist, compareWorklistDegrees } from '../../skills/research-scholarly-search/scripts/check-held-citation-worklist.mjs';
import { replayHeldHarvest } from '../../skills/research-scholarly-search/scripts/check-held-harvest-tombstone-replay.mjs';

const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const hold = (data, lf = false) => {
  const bytes = Buffer.from(JSON.stringify(data) + (lf ? '\n' : ''));
  return { bytes, sha256: pin(bytes) };
};
const fr = ['F-1125d6bcf6ee3f97', 'F-c2f98959915a678b', 'F-fbfb6b18c1af65a1', 'F-aa1323e34cdbf22a'];
const check = (fragment, criterion, label, run) => test(`${fr[fragment]} ${criterion}: ${label}`, run);

const claims = [{ id: 'claim-storage', topic: 'storage', text: 'The paper kite storage box was labelled.' },
  { id: 'claim-paint', topic: 'paint', text: 'The red paint was sampled.' }];
const works = [{ id: 'box-index', title: 'Paper Kite Storage Box', topic: 'storage', revision: 'v1' },
  { id: 'box-report', title: 'Kite inventory', topic: 'storage', revision: 'v2' },
  { id: 'garden-list', title: 'Garden routes', topic: 'gardens', revision: 'v1' }];
const queries = [{ id: 'q-box', query: 'TITLE("kite storage")', workIds: ['box-index', 'box-report'] },
  { id: 'q-inventory', query: 'TITLE("kite inventory")', workIds: ['box-report'] },
  { id: 'q-garden', query: 'TITLE("garden routes")', workIds: ['garden-list'] }];
const subsections = [{ id: 'storage-notes', claimIds: ['claim-storage'], usedKeys: [], minimum: 1 },
  { id: 'paint-notes', claimIds: ['claim-paint'], usedKeys: [], minimum: 1 }];
const review = { claimId: 'claim-storage', workId: 'box-report', revision: 'v2', locator: 'page-2',
  excerpt: 'The paper kite storage box was labelled.', decision: 'supports' };
const citation = reviews => citationWorklist({ claims, works, queries, reviews, subsections });

check(0, '3d1f46f4cef50c197e298fadcc4172b43a2afe32166396b9d4dd82e5921e6f90', 'plan-only unique-key gaps', () => {
  const before = JSON.stringify({ claims, works, subsections });
  const report = citation([review]);
  assert.deepEqual(report.gaps.map(row => [row.subsectionId, row.proposed, row.unmet]), [
    ['storage-notes', [{ key: 'box-report', claimId: 'claim-storage' }], 0], ['paint-notes', [], 1],
  ]);
  assert.ok(report.findings[0].rejected.some(row => row.key === 'garden-list' && row.reason === 'off-topic'));
  assert.equal(report.manuscriptEdits, false);
  assert.equal(JSON.stringify({ claims, works, subsections }), before);
  const alreadyUsed = citationWorklist({ claims, works, queries, reviews: [review], subsections: [
    { ...subsections[0], usedKeys: ['box-report'], minimum: 2 },
  ] });
  assert.deepEqual([alreadyUsed.gaps[0].proposed, alreadyUsed.gaps[0].unmet], [[], 1]);
});

check(0, 'a443f7644abff3d4e07f74c1e2ab9fbaf5944dca88cadd0ef45339f8249692bc', 'search provenance is separate from reviewed support', () => {
  const report = citation([review]);
  assert.deepEqual(report.findings.map(row => row.claimId), ['claim-storage', 'claim-paint']);
  assert.deepEqual(report.findings[0].candidates.map(row => [row.key, row.queryIds, row.reasons, row.status]), [
    ['box-index', ['q-box'], ['scope-match', 'title-overlap', 'metadata-only'], 'unverified-lead'],
    ['box-report', ['q-box', 'q-inventory'], ['scope-match', 'title-overlap', 'held-passage-review'], 'supported-by-held-review'],
  ]);
  assert.equal(report.findings[0].candidates[1].passage.locator, 'page-2');
  assert.throws(() => citation([{ ...review, revision: 'v1' }]), /Invalid held passage review/);
});

check(1, '0e921c5603460c38b3ee1bb510055871f02ba67520704a8786c10a6f237447d4', 'separate annotations preserve the no-viable-lead row', () => {
  const report = citation([]);
  assert.deepEqual(report.annotatedCopy, [
    { claimId: 'claim-storage', text: claims[0].text, annotation: { status: 'ranked', rankedKeys: ['box-index', 'box-report'] } },
    { claimId: 'claim-paint', text: claims[1].text, annotation: { status: 'no-viable-lead', rankedKeys: [] } },
  ]);
  assert.ok(report.findings.every(row => row.candidates.every(candidate => candidate.status === 'unverified-lead')));
  assert.ok(claims.every(row => !Object.hasOwn(row, 'annotation')));
});

check(0, 'b780996da6331e1e5504af92665ce2c2a35761235f12923167aede4cf2706d12', 'one scope-safe synonym restores a held sentinel', () => {
  const plan = [{ id: 'q-box', terms: ['kite storage'], allowedSynonyms: ['kite shelving'], sentinel: 'sentinel-box' },
    { id: 'q-other', terms: ['kite paint'], allowedSynonyms: [], sentinel: 'sentinel-paint' }];
  const before = { id: 'before', queryId: 'q-box', query: 'TITLE("kite storage")', ids: ['old-box'] };
  const after = { id: 'after', queryId: 'q-box', query: 'TITLE("kite storage" OR "kite shelving")', ids: ['old-box', 'sentinel-box'] };
  const input = { plan, queryId: 'q-box', proposals: ['kite shelving', 'garden tools'], before, after };
  const receipt = reviseHeldQuery(input);
  assert.equal(receipt.planSha256, hold(plan).sha256);
  assert.deepEqual([receipt.queryId, receipt.from, receipt.to], [before.queryId, before.query, after.query]);
  assert.deepEqual(receipt.decisions, [{ term: 'kite shelving', reason: 'allowlisted-synonym' },
    { term: 'garden tools', reason: 'outside-approved-scope' }]);
  assert.deepEqual(receipt.coverage, { sentinel: 'sentinel-box', foundBefore: false, foundAfter: true, restored: true,
    before: { id: 'before', sha256: hold(before).sha256 }, after: { id: 'after', sha256: hold(after).sha256 },
    addedIds: ['sentinel-box'], lostIds: [] });
  assert.throws(() => reviseHeldQuery({ ...input, after: { ...after, queryId: 'q-other' } }), /Unbound/);
});

check(1, '5a580083de3a7e684ec3924eeeab602dbc1e9d4e11f989331c079df95bc7f313', 'track, version and inaccessible venue-year stay distinct', () => {
  const coverage = [{ id: 'year-25', year: 2025, state: 'held' }, { id: 'year-24', year: 2024, state: 'inaccessible' }];
  const sightings = [
    { id: 'storage-w', workId: 'storage', coverageId: 'year-25', year: 2025, track: 'workshop', version: 'proceedings' },
    { id: 'storage-p', workId: 'storage', coverageId: 'year-25', year: 2025, track: null, version: 'preprint' },
    { id: 'labels-m', workId: 'labels', coverageId: 'year-25', year: 2025, track: 'main-track', version: 'proceedings' },
  ];
  const profile = proceedingsProfile({ coverage, sightings });
  assert.deepEqual(profile.records, sightings);
  assert.deepEqual(profile.coverage[1], { id: 'year-24', year: 2024, status: 'unsearched', observedCount: null, reason: 'inaccessible' });
});

const withVocabulary = '("Storage"[MeSH Terms] OR "kite box"[Title/Abstract] OR "paper box"[Title/Abstract:~3])';
const mappedVocabulary = '(CONTROLLED("Storage") OR TIAB("kite box") OR (TIAB("paper") AND TIAB("box")))';
const withoutVocabulary = '(TIAB("kite box") OR (TIAB("paper") AND TIAB("box")))';
for (const criterion of ['b43df6a6aee1373cc2e635e332c33a9d7881460c9f2e9b747dc917c92b539334',
  'b8b142d608b772bc4c00ab095dea8e2e98e62f19256a4c0f7a890d812d4307f8']) {
  check(1, criterion, 'dialect losses, sentinel recovery, failure and confirmed zero', () => {
    const mapping = mapConcepts([{ id: 'storage', mesh: 'Storage', freeText: ['kite box'], proximity: { terms: ['paper', 'box'], distance: 3 } }],
      { submitted: withVocabulary, ids: ['sentinel-box'] }, { submitted: mappedVocabulary, ids: [] }, ['sentinel-box']);
    assert.deepEqual(mapping.losses, [{ concept: 'storage', operator: 'proximity:3', replacement: 'AND (distance not enforced)' }]);
    assert.deepEqual(mapping.sentinels, [{ id: 'sentinel-box', source: true, target: false }]);
    assert.deepEqual(withoutControlledVocabulary(mapping.blocks), { query: withoutVocabulary,
      losses: [{ concept: 'storage', lostHeading: 'Storage', reason: 'no-controlled-vocabulary' }], equivalent: false });
    const closed = (provider, query, fallbackFor, expectedIds, ids) => ({ provider, query, status: 'complete', reason: null,
      fallbackFor, expectedIds, page: { number: 1, hasMore: false, ids }, total: { kind: 'exact', value: ids.length }, leads: [] });
    const [controlled, plain, failed, fallback] = recordCoverageAttempts(hold([
      closed('square', withVocabulary, null, ['sentinel-box'], ['sentinel-box']),
      closed('brace', withoutVocabulary, null, ['sentinel-box'], ['other-box']),
      { provider: 'archive', query: withoutVocabulary, status: 'failed', reason: 'held outage', fallbackFor: null,
        expectedIds: [], page: null, total: null, leads: [] }, closed('catalog', withoutVocabulary, 'archive', [], []),
    ], true));
    assert.deepEqual([controlled.query, plain.query], [withVocabulary, withoutVocabulary]);
    assert.deepEqual([controlled.sentinelRecall.recall, plain.sentinelRecall.recall, failed.sentinelRecall], [1, 0, null]);
    assert.deepEqual([failed.exactCount, failed.confirmedEmpty, fallback.exactCount, fallback.confirmedEmpty, fallback.equivalentCoverage],
      [null, false, 0, true, false]);
  });
}

check(2, '9a4486916fcd99df27fa0a942e4505fa3b0e0c9f8706802ab21bfa908086ff29', 'existing dialect and screening input contract', () => {
  const blocks = [['paper kites']];
  const sentinels = { square: ['square:box'], brace: ['brace:box'] };
  const corrected = [{ id: 'square-final', dialect: 'square', submitted: '("paper kites"[ti])', executedOn: '2025-02-01', hasMore: false, recordIds: ['square:box'] },
    { id: 'brace-final', dialect: 'brace', submitted: 'TITLE({paper kites})', executedOn: '2025-02-02', hasMore: false, recordIds: ['brace:box'] }];
  const draft = [corrected[0], { ...corrected[1], submitted: 'TITLE(paper kites)', recordIds: [] }];
  const status = assessTranslation(blocks, draft, sentinels);
  assert.deepEqual([status.status, status.checks[1].constraintStatus, status.checks[1].missingSentinels], ['blocked', 'changed', ['brace:box']]);
  assert.throws(() => screeningExports(blocks, draft, sentinels), /must pass/);
  const branches = vocabularyBranches({ release: 'toy-kite-v1', edges: [{ parent: 'Containers', term: 'Kite Boxes' }] },
    'Containers', 'paper kites', [{ id: 'parent', headings: ['Containers'], abstract: 'Some containers.' },
      { id: 'child', headings: ['Kite Boxes'], abstract: 'Also boxes.' }, { id: 'unindexed', headings: [], abstract: 'Some paper kites.' }]);
  assert.deepEqual([branches.exactHeading, branches.explodedHeading, branches.freeText], [['parent'], ['parent', 'child'], ['unindexed']]);
  // Replay the input-digest binding of the existing checker without launching a process.
  // This is a synthetic receipt, not a new observed screening result.
  const handoff = exports => ({ schemaVersion: 1, kind: 'search-screening-handoff', protocolSha256: pin('toy-protocol'), exports,
    links: [{ exportId: 'square-final', recordId: 'square:box', reportId: 'toy-report', basis: 'Declared fixture identity' },
      { exportId: 'brace-final', recordId: 'brace:box', reportId: 'toy-report', basis: 'Declared fixture identity' }],
    reports: [{ id: 'toy-report', revisionSha256: pin('toy-report-v1'), titleAbstract: 'include', fullText: 'include', studyId: 'toy-study' }] });
  const receipt = { inputSha256: hold(handoff(corrected.map(({ id, recordIds }, i) => ({ id,
    exportSha256: hold(corrected[i]).sha256, status: 'complete', recordIds })))).sha256 };
  assert.equal(hold(handoff(screeningExports(blocks, corrected, sentinels))).sha256, receipt.inputSha256);
  const changedDate = [corrected[0], { ...corrected[1], executedOn: '2025-02-03' }];
  assert.notEqual(hold(handoff(screeningExports(blocks, changedDate, sentinels))).sha256, receipt.inputSha256);
});

check(2, 'ddd8c720cd06ba10c3f1cb43deb4f6fde27c4324a63a33604581bc4c9ba62bac', 'independent seed supplies missing context', () => {
  const result = selectSeeds({ contexts: ['store', 'studio'], limit: 2, reports: [
    { id: 'store-a', cohort: 'same-cohort', design: 'inventory', contexts: ['store'], priority: 100 },
    { id: 'store-b', cohort: 'same-cohort', design: 'inventory', contexts: ['store'], priority: 95 },
    { id: 'studio-a', cohort: 'other-cohort', design: 'interview', contexts: ['studio'], priority: 60 },
  ] });
  assert.deepEqual(result.selected.map(row => [row.id, row.addedContexts]), [['store-a', ['store']], ['studio-a', ['studio']]]);
  assert.deepEqual(result.lineage.map(row => [row.id, row.cohort, row.rank, row.selectedCohortReport]), [
    ['store-a', 'same-cohort', 1, 'store-a'], ['store-b', 'same-cohort', 2, 'store-a'], ['studio-a', 'other-cohort', 3, 'studio-a'],
  ]);
  assert.deepEqual(result.uncovered, []);
});

check(2, '32f3a4abe60fa23d6cfa26f5e60534d354910a4e89e1047be4e3617904986892', 'co-citation provenance, collaboration fractions and noncomparable snapshots', () => {
  const authorship = [{ workId: 'a', authors: ['x', 'y', 'z'] }, { workId: 'b', authors: ['x', 'y'] },
    { workId: 'c', authors: ['z'] }, { workId: 'b', authors: ['y', 'x'] }];
  const counts = collaborationCounts(authorship);
  assert.deepEqual([counts.distinctPapers, counts.duplicateSightings, counts.pairs[0]], [3, 1, { pair: ['x', 'y'], full: 2, fractional: 1 + 1/3 }]);
  const snapshot = (status, reason) => deriveWorklist({ asOfYear: 2025,
    works: ['a', 'b', 'c'].map(id => ({ id, year: 2024, field: 'craft' })),
    sourceCoverage: [{ source: 'toy', work: 'c', direction: 'backward', status, reason }], references: [
      { citing: 'c', cited: 'a', role: null }, { citing: 'c', cited: 'b', role: null },
      { citing: 'c', cited: 'b', role: null }, { citing: 'c', cited: 'missing', role: null },
    ] });
  const before = snapshot('complete', null), after = snapshot('partial', 'page-missing');
  assert.equal(after.directedEdgeCount, 2);
  assert.deepEqual(after.coCitation, [{ works: ['a', 'b'], weight: 1, via: ['c'] }]);
  assert.deepEqual(after.exclusions.map(row => row.reason), ['duplicate', 'unresolved-endpoint']);
  assert.deepEqual(compareWorklistDegrees(before, after), { status: 'noncomparable', reason: 'coverage-changed', trends: null });
});

check(2, 'a25987fcef59dbbc5553cd5b1cc538b38caed7ded3ed9fbd489d58dbe7be5507', 'pinned concept scorer, exact ties, novelty triage only', () => {
  const held = [{ id: 'z-box', abstract: 'Paper kites and shelving' }, { id: 'a-box', abstract: 'Paper kite storage' },
    { id: 'b-tag', abstract: 'Kite tags' }];
  const scorerSha256 = hold({ id: 'toy-concept-jaccard-v1', groups: [['kite', 'kites'], ['storage', 'shelving'], ['paper'], ['labels', 'tags'], ['paint']] }).sha256;
  const input = { held, corpusSha256: hold(held).sha256, scorerSha256, question: 'Paper kite storage' };
  const result = rerankHeldAbstracts(input);
  assert.deepEqual(result, rerankHeldAbstracts(structuredClone(input)));
  assert.deepEqual(result.rows, [
    { id: 'a-box', intersection: 3, union: 3, disposition: 'novelty-review' },
    { id: 'z-box', intersection: 3, union: 3, disposition: 'novelty-review' },
    { id: 'b-tag', intersection: 1, union: 4, disposition: 'discovery-lead' },
  ]);
  assert.equal(result.noveltyVerdict, null);
  assert.throws(() => rerankHeldAbstracts({ ...input, held: [...held].reverse() }), /Mismatched/);
  assert.throws(() => rerankHeldAbstracts({ ...input, scorerSha256: input.corpusSha256 }), /Mismatched/);
});

check(3, '6f045d41518abaa408935d7253e118217b5eda24623f3ed37abe73547a1c69f4', 'reconcile the dated shortlist without closing a missing note', () => {
  const paper = (id, publishedOn, access = 'accessible') => ({ id, revision: 'v1', publishedOn, access });
  const kept = paper('store', '2025-04-05');
  const report = datedTriage({ from: '2025-04-01', through: '2025-04-05', papers: [kept, { ...kept },
    paper('studio', '2025-04-01'), paper('archive', '2025-03-31'), paper('labels', '2025-04-04', 'inaccessible')],
  notes: [{ id: 'store', revision: 'v1', backlink: 'store@v1', locator: 'note-store' }] });
  assert.deepEqual(report.counts, { read: 5, duplicates: 1, outOfWindow: 1, inaccessible: 1, shortlisted: 2 });
  assert.deepEqual(report.shortlist.map(row => [row.id, row.noteStatus]), [['store', 'held'], ['studio', 'missing']]);
  assert.deepEqual(report.unresolvedNotes, [{ id: 'studio', revision: 'v1' }]);
  assert.equal(report.completion, 'open');
});

check(3, '7720e10163f082c81ee7b9ebd4ba3659734f7963ed25de0644d2c0a27fb2c8b6', 'closed public vocabulary and absent-approval block', () => {
  const localSlots = [{ slot: 'topic', localLabel: 'fictional-local-label-05' }, { slot: 'context', localLabel: 'fictional-local-cohort-05' }];
  const result = publicQueryCheckpoint(localSlots);
  assert.equal(result.publicQuery, '"kite storage" AND "community workshops"');
  assert.deepEqual(result.receipt, { state: 'awaiting-review', sendAuthorized: false, sent: false });
  assert.ok(localSlots.every(({ localLabel }) => !JSON.stringify(result).includes(localLabel)));
  assert.throws(() => publicQueryCheckpoint([{ ...localSlots[0], localLabel: 'kite storage' }, localSlots[1]]), /^Error: Public formulation blocked$/);
});

check(3, '0bda92633476c7265290be13333a49e7a254c610c916247bfb23f51ce048b059', 'existing pinned harvest replay leaves missing terminal page open', () => {
  const base = { source: 'toy-catalog', capturedOn: '2025-04-05' };
  const metadata = { id: 'box', kind: 'metadata', sourceDate: '2025-04-01', title: 'Kite box' };
  const first = hold({ ...base, page: 1, parentSha256: null, requestedCursor: null, nextCursor: 'cursor-2', rows: [metadata] });
  const continued = { ...base, page: 2, parentSha256: first.sha256, requestedCursor: 'cursor-2', nextCursor: 'cursor-3',
    rows: [metadata, { id: 'box', kind: 'deleted', sourceDate: '2025-04-02' }] };
  assert.equal(replayHeldHarvest({ first }).resume.savedCursor, 'cursor-2');
  const second = replayHeldHarvest({ first, second: hold(continued) });
  assert.equal(second.complete, false);
  assert.equal(second.resume.savedCursor, 'cursor-3');
  assert.equal(second.records.length, 1);
  assert.deepEqual(second.records[0].history.map(row => row.decision), ['applied', 'repeat', 'applied']);
  assert.equal(second.records[0].current.kind, 'deleted');
  assert.equal(replayHeldHarvest({ first, second: hold({ ...continued, nextCursor: null }) }).complete, true);
  assert.throws(() => replayHeldHarvest({ first, second: hold({ ...continued, requestedCursor: 'wrong' }) }), /checkpoint/);
});

check(3, '2b415516dc5acbb4598f4a57d2d5dc6ffdc537ab3d944f095097e3cbb7e3a198', 'existing held metadata keeps distinct IDs, dates, access and indexing separate', () => {
  const result = profileHeldMetadata(hold({ provider: 'catalog', indexingStartYear: 2023,
    searches: [{ id: 'q-journals', language: 'en', query: 'Workshop Letters', rows: [
      { nativeId: 'journal-a', nativeTitle: 'WL', publishedOn: '2022-07-01', access: { state: 'inaccessible', locator: 'entry-a' } },
      { nativeId: 'journal-b', nativeTitle: 'WL', publishedOn: '2024-07-01', access: { state: 'accessible', locator: 'entry-b' } },
    ] }], harvest: [{ nativeId: 'journal-a', harvestedOn: '2025-04-05', locator: 'capture-a' }] }, true));
  assert.equal(result.metadataCount, 2);
  assert.deepEqual(result.records.map(row => [row.nativeId, row.nativeTitle, row.matches[0].access.state]),
    [['journal-a', 'WL', 'inaccessible'], ['journal-b', 'WL', 'accessible']]);
  const prior = result.records[0];
  assert.deepEqual([prior.publishedOn, prior.harvest[0].harvestedOn], ['2022-07-01', '2025-04-05']);
  assert.deepEqual(prior.indexing, { state: 'unverified', reason: 'before-stated-indexing-year' });
});
