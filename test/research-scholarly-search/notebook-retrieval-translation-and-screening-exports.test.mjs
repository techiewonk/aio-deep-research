import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { indexCorpus, retrieve, checkVerbatimClaims, reconcileCsPage, vocabularyBranches,
  translateTitleBlocks, assessTranslation, screeningExports } from '../../skills/research-scholarly-search/scripts/check-notebook-retrieval-translation-and-screening-exports.mjs';

const p = (id, locator, text, kind = 'pdf') => ({ id, locator, text, kind });
const source = (id, notebookId, section, version, passage) => ({
  id, notebookId, section, version, kind: passage?.kind ?? 'pdf', passages: passage ? [passage] : null,
});
const labelA = 'Paper kites use blue labels.';
const countA = 'Paper kites fill two shelves.';
const labelB = 'Paper kites use green labels.';
const alien = 'Paper kites fill nine shelves.';
const invented = 'Paper kites fill ten shelves.';
const notebooks = [{ id: 'north', title: 'Kite ledger' }, { id: 'south', title: 'Kite ledger' }];
const sources = [
  source('pdf-a', notebooks[0].id, 'results', 'v2', p('p-a', 'page 2', labelA)),
  source('pdf-b', notebooks[0].id, 'results', 'v2', p('p-b', 'page 3', 'Storage bins are numbered.')),
  source('pdf-missing', notebooks[0].id, 'results', 'v2', null),
  source('section-decoy', notebooks[0].id, 'appendix', 'v2', p('p-section', 'page 5', labelA)),
  source('old-decoy', notebooks[0].id, 'notes', 'v1', p('p-old', 'page 2', labelA)),
  source('north-note', notebooks[0].id, 'notes', 'v2', p('p-note', 'heading: Label', labelA, 'note')),
  source('north-caption', notebooks[0].id, 'notes', 'v2', p('p-caption', 'figure 2 caption', countA, 'caption')),
  source('south-note', notebooks[1].id, 'notes', 'v2', p('p-south', 'heading: Label', `${labelB} ${alien}`, 'note')),
];
const corpus = indexCorpus('kite-ledger', 'capture-02', sources);
const pick = (params = {}) => retrieve(corpus, { notebookId: 'north', section: 'results', version: 'v2', query: 'Paper kites', ...params });
const ids = (receipt) => receipt.hits.map((h) => h.passageId);
const first = 'F-53ec812db196cd61';

test(`${first} 373e06 original: parsed PDFs, missing PDF and exact phrase outside section`, () => {
  assert.deepEqual(pick().coverage.indexedPdfIds, ['pdf-a', 'pdf-b']);
  assert.deepEqual(pick().coverage.missingPdfIds, ['pdf-missing']);
  assert.deepEqual(ids(pick({ section: 'appendix' })), ['p-section']);
  assert.deepEqual(ids(pick()), ['p-a']);
});

test(`${first} a6b1d8 original: same title, distinct pinned notebooks and no supported answer`, () => {
  assert.equal(notebooks[0].title, notebooks[1].title);
  const selected = notebooks.map(({ id }) => pick({ notebookId: id, section: 'notes' }));
  assert.deepEqual(ids(selected[0]), ['p-caption', 'p-note']);
  assert.deepEqual(ids(selected[1]), ['p-south']);
  assert.equal(checkVerbatimClaims(selected[0], [labelA]).checks[0].evidence.sourceId, 'north-note');
  assert.equal(checkVerbatimClaims(selected[1], [labelB]).checks[0].evidence.sourceId, 'south-note');
  for (const receipt of selected) assert.equal(checkVerbatimClaims(receipt, [invented]).status, 'no-supported-answer');
});

test(`${first} cbca2a original: note and figure caption jointly support answer; excluded notebook cannot`, () => {
  const receipt = pick({ section: 'notes' });
  assert.deepEqual(receipt.hits.map(({ kind }) => kind), ['caption', 'note']);
  const supported = checkVerbatimClaims(receipt, [labelA, countA]);
  assert.equal(supported.status, 'supported-verbatim');
  assert.deepEqual(supported.checks.map(({ evidence }) => [evidence.sourceId, evidence.locator]), [
    ['north-note', 'heading: Label'], ['north-caption', 'figure 2 caption'],
  ]);
  assert.equal(checkVerbatimClaims(receipt, [labelA, alien]).status, 'no-supported-answer');
});

test(`${first} d64331 original: two expected hits, excluded old version, separate unsupported claim`, () => {
  const receipt = pick({ section: 'notes', expectedIds: ['p-caption', 'p-note'] });
  assert.deepEqual(ids(receipt), ['p-caption', 'p-note']);
  assert.deepEqual(receipt.coverage.found, ['p-caption', 'p-note']);
  assert.equal(receipt.coverage.recall, 1);
  assert.deepEqual(ids(pick({ section: 'notes', version: 'v1' })), ['p-old']);
  assert.equal(checkVerbatimClaims(receipt, [invented]).checks[0].status, 'unsupported');
});

for (const criterion of ['373e06', 'a6b1d8', 'cbca2a', 'd64331']) {
  test(`${first} ${criterion} consolidated: coverage, missing PDF, excluded decoy, unsupported claim`, () => {
    const receipt = pick({ expectedIds: ['p-a'] });
    assert.deepEqual(receipt.coverage, { indexedPdfIds: ['pdf-a', 'pdf-b'], missingPdfIds: ['pdf-missing'], expected: ['p-a'], found: ['p-a'], recall: 1 });
    assert.deepEqual(ids(receipt), ['p-a']);
    assert.equal(checkVerbatimClaims(receipt, [invented]).status, 'no-supported-answer');
  });
}

const second = 'F-9e56d7c263ae0583';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const missingQuery = { notebookId: 'south', section: 'notes', version: 'v2', query: 'cardboard boats' };

test(`${second} e13356 original: ranked locator, pinned version and empty results do not establish entailment`, () => {
  const result = pick();
  assert.equal(result.corpus.version, 'capture-02');
  assert.deepEqual(result.hits.map(({ locator, count }) => [locator, count]), [['page 2', 1]]);
  assert.deepEqual(checkVerbatimClaims(result, [invented]).checks, [{ claim: invented, status: 'unsupported', evidence: null }]);
  assert.deepEqual(retrieve(corpus, missingQuery).hits, []);
  assert.equal(retrieve(null, missingQuery).hits, null);
  assert.throws(() => pick({ query: '' }), /nonblank/);
});

test(`${second} e13356 consolidated: exact corpus, query and locator; unavailable is not checked zero`, () => {
  const result = pick();
  const rows = sources.map((s) => ({ ...s, passages: s.passages?.map(({ id, locator, text }) => ({ id, locator, text })) ?? null }));
  assert.deepEqual(result.corpus, { id: 'kite-ledger', version: 'capture-02', sha256: sha(JSON.stringify(['kite-ledger', 'capture-02', rows])) });
  assert.notEqual(indexCorpus('kite-ledger', 'capture-03', sources).sha256, result.corpus.sha256);
  assert.deepEqual(result.request, { scope: { notebookId: 'north', section: 'results', version: 'v2' }, query: 'Paper kites' });
  assert.deepEqual(result.hits.map(({ sourceId, passageId, locator }) => [sourceId, passageId, locator]), [['pdf-a', 'p-a', 'page 2']]);
  const zero = retrieve(corpus, missingQuery);
  const unavailable = retrieve(null, missingQuery);
  assert.deepEqual(zero.request, unavailable.request);
  assert.deepEqual([zero.status, zero.hits, zero.corpus.sha256], ['checked-zero', [], result.corpus.sha256]);
  assert.deepEqual([unavailable.status, unavailable.hits, unavailable.corpus], ['index-unavailable', null, null]);
  assert.equal(pick({ query: missingQuery.query }).status, 'partial-zero');
});

const author = (scope, id) => ({ scope, id, name: 'Rin Quill' });
const csPage = { number: 1, hasMore: false, records: [
  { id: 'cs:north', author: author('fictional-cs', 'rq-1'),
    venue: { label: 'Kite Systems', authorityUrl: 'https://kite-index.invalid/venue/ks' }, doi: '10.0000/kite' },
  { id: 'cs:south', author: author('fictional-cs', 'rq-2'),
    venue: { label: 'Kite System', authorityUrl: 'https://kite-index.invalid/venue/kss' }, doi: '10.0000/KITE' },
  { id: 'cs:unresolved', author: author('fictional-cs', 'rq-1'), venue: { label: 'Kite Systems' }, doi: null },
] };

test(`${second} b0f4f4 original: terminal CS page preserves homonyms, venue labels and repeated DOI`, () => {
  const receipt = reconcileCsPage(csPage);
  assert.equal(receipt.pageStatus, 'terminal');
  assert.equal(reconcileCsPage({ ...csPage, hasMore: true }).pageStatus, 'not-terminal');
  assert.deepEqual(receipt.authors.map((a) => [a.name, a.id]), [['Rin Quill', 'rq-1'], ['Rin Quill', 'rq-2']]);
  assert.deepEqual(receipt.venues.map((v) => v.label), ['Kite Systems', 'Kite System']);
  assert.deepEqual(receipt.works[0], { doi: '10.0000/kite', recordIds: ['cs:north', 'cs:south'] });
});

test(`${second} b0f4f4 consolidated: DOI is work-only evidence and label-only venue stays unresolved`, () => {
  const receipt = reconcileCsPage(csPage);
  assert.equal(receipt.pageStatus, 'terminal');
  assert.equal(receipt.pageSha256, sha(JSON.stringify(csPage)));
  assert.deepEqual(receipt.authors.map(({ scope, id, recordIds }) => [scope, id, recordIds]), [
    ['fictional-cs', 'rq-1', ['cs:north', 'cs:unresolved']], ['fictional-cs', 'rq-2', ['cs:south']],
  ]);
  assert.deepEqual(receipt.venues.map(({ authorityUrl, recordIds }) => [authorityUrl, recordIds]), [
    ['https://kite-index.invalid/venue/ks', ['cs:north']], ['https://kite-index.invalid/venue/kss', ['cs:south']],
  ]);
  assert.deepEqual(receipt.unresolvedVenues, [{ recordId: 'cs:unresolved', label: 'Kite Systems' }]);
  assert.deepEqual(receipt.works, [{ doi: '10.0000/kite', recordIds: ['cs:north', 'cs:south'] }, { doi: null, recordIds: ['cs:unresolved'] }]);
});

const vocabulary = { release: 'kite-vocab-02', edges: [{ term: 'Kite Labels', parent: 'Kite Storage' }] };
const branches = () => vocabularyBranches(vocabulary, 'Kite Storage', 'Paper kites', [
  { id: 'parent', headings: ['Kite Storage'], abstract: 'A catalog of decorations.' },
  { id: 'child', headings: ['Kite Labels'], abstract: 'A catalog of labels.' },
  { id: 'unindexed', headings: [], abstract: labelA },
]);
const blocks = [['paper kites', 'pinwheels'], ['blue labels', 'shelves']];
const square = '("paper kites"[ti] OR pinwheels[ti]) AND ("blue labels"[ti] OR shelves[ti])';
const brace = 'TITLE({paper kites} OR pinwheels) AND TITLE({blue labels} OR shelves)';
const sentinels = { square: ['square:eligible'], brace: ['brace:eligible'] };
const corrected = [
  { id: 'square-final', dialect: 'square', submitted: square, hasMore: false, recordIds: ['square:eligible'] },
  { id: 'brace-final', dialect: 'brace', submitted: brace, hasMore: false, recordIds: ['brace:eligible'] },
];
const lostPhrase = brace.replace('{paper kites}', 'paper kites');
const wrong = [corrected[0], { ...corrected[1], id: 'brace-draft', submitted: lostPhrase, recordIds: [] }];
const inspect = (attempts) => assessTranslation(blocks, attempts, sentinels);

test(`${second} 52fb09 original: pinned vocabulary, descendant and unindexed abstract on separate branches`, () => {
  assert.deepEqual(branches(), { release: 'kite-vocab-02', heading: 'Kite Storage', phrase: 'Paper kites',
    exactHeading: ['parent'], explodedHeading: ['parent', 'child'], freeText: ['unindexed'] });
});

test(`${second} 829e0e original: two exact dialects, changed phrase and missing eligible sentinel block approval`, () => {
  assert.equal(translateTitleBlocks(blocks, 'square'), square);
  assert.equal(translateTitleBlocks(blocks, 'brace'), brace);
  const result = inspect(wrong);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.checks[1], { id: 'brace-draft', dialect: 'brace', submitted: lostPhrase, expectedQuery: brace,
    constraintStatus: 'changed', missingSentinels: ['brace:eligible'], terminal: true });
  assert.equal(inspect([corrected[0], { ...corrected[1], submitted: lostPhrase }]).status, 'blocked');
  assert.equal(inspect([corrected[0], { ...corrected[1], recordIds: [] }]).status, 'blocked');
  assert.equal(inspect(corrected).status, 'fixture-translation-passed');
});

const screeningChecker = fileURLToPath(new URL('../../skills/research-study-screening/scripts/check-search-handoff.mjs', import.meta.url));
for (const criterion of ['52fb09', '829e0e']) {
  test(`${second} ${criterion} consolidated: dialect loss and miss, separate branches, corrected screening receipt`, () => {
    const blocked = inspect(wrong);
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual([blocked.checks[1].constraintStatus, blocked.checks[1].missingSentinels], ['changed', ['brace:eligible']]);
    assert.throws(() => screeningExports(blocks, wrong, sentinels), /must pass/);
    assert.deepEqual([branches().explodedHeading, branches().freeText], [['parent', 'child'], ['unindexed']]);
    const exports = screeningExports(blocks, corrected, sentinels);
    assert.deepEqual(exports.map((e) => [e.exportSha256, e.recordIds]), corrected.map((a) => [sha(JSON.stringify(a)), a.recordIds]));
    const handoff = { schemaVersion: 1, kind: 'search-screening-handoff', protocolSha256: sha('kite-protocol-02'), exports,
      links: [
        { exportId: 'square-final', recordId: 'square:eligible', reportId: 'kite-report', basis: 'Fixture exact report identity' },
        { exportId: 'brace-final', recordId: 'brace:eligible', reportId: 'kite-report', basis: 'Fixture exact report identity' },
      ],
      reports: [{ id: 'kite-report', revisionSha256: sha(labelA), titleAbstract: 'include', fullText: 'include', studyId: 'kite-study' }],
    };
    const input = JSON.stringify(handoff);
    const child = spawnSync(process.execPath, [screeningChecker], { input, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
    const receipt = JSON.parse(child.stdout);
    assert.equal(receipt.status, 'declared-handoff-reconciled');
    assert.equal(receipt.inputSha256, sha(input));
    assert.deepEqual([receipt.counts.sourceRecords, receipt.counts.linkedRecords, receipt.counts.distinctLinkedReports], [2, 2, 1]);
    assert.equal(receipt.includedStudies, null);
  });
}
