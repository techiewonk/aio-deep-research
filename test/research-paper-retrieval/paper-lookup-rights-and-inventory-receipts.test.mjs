import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  projectRecommendations, heldLocationLedger, versionRights, artifactRelationships,
  locateCodePointQuote, libraryHandoff, pinnedLookup, compareRanks, corpusIntake, savedArticle,
} from '../../skills/research-paper-retrieval/scripts/check-held-literature-receipt-replay.mjs';
import { readFixtureText } from '../../skills/research-evidence-extraction/scripts/check-permitted-corpus-exact-lookup.mjs';

const sha = value => createHash('sha256').update(value, 'utf8').digest('hex');
const doi = '10.99999/fictional-lantern';
const text = 'The display has two paper lanterns.';
const textPin = sha(text);

test('project reasons stay separate and metadata is not queued across projects', () => {
  const evidence = { sha256: textPin, locator: 'page 2' };
  const result = projectRecommendations([
    { projectId: 'map', items: [{ workId: doi, reason: 'route layout', textState: 'locatable-held-text', evidence }] },
    { projectId: 'signs', items: [
      { workId: doi, reason: 'legible labels', textState: 'metadata-only', evidence },
      { workId: 'work-unpinned', reason: 'sign count', textState: 'locatable-held-text', evidence: { locator: 'page 1' } },
    ] },
  ]);
  assert.deepEqual(result.entries.map(row => [row.projectId, row.workId, row.reason, row.quoteCandidate]), [
    ['map', doi, 'route layout', true], ['signs', doi, 'legible labels', false],
    ['signs', 'work-unpinned', 'sign count', false],
  ]);
  assert.deepEqual(result.quoteQueue, [result.entries[0]]);
  assert.equal('evidence' in result.entries[1], false);
});

test('three held lookups separate open match, absence and failure and reconcile duplicates', () => {
  const match = { id: 'copy-a', version: 'vor', access: 'authorized-open', evidence: 'inventory row 2' };
  const uncertain = { id: 'copy-b', version: null, access: 'ambiguous', evidence: 'inventory row 1' };
  const input = { requestedVersion: 'vor', outcome: 'complete' };
  const [found, absent, failed] = heldLocationLedger([
    { ...input, doi, locations: [uncertain, match, { ...match }, { ...match, evidence: 'index row 3' }] },
    { ...input, doi: '10.99999/fictional-absent', locations: [] },
    { ...input, doi: '10.99999/fictional-failure', outcome: 'failed', locations: [] },
  ]);
  assert.equal(found.status, 'matching-open-copy');
  assert.equal(found.preferred, 'copy-a');
  assert.equal(found.locations.length, 2);
  assert.equal(found.locations[1].reports.length, 2);
  assert.equal(absent.status, 'no-known-matching-open-copy');
  assert.equal(failed.status, 'lookup-failed');
  const [conflict] = heldLocationLedger([{ ...input, doi,
    locations: [match, { ...match, version: 'am' }] }]);
  assert.equal(conflict.preferred, null);
  assert.equal(conflict.status, 'unresolved-location');
});

const rights = {
  doi, asOf: '2025-01-05', versions: [
    { version: 'vor', readability: 'readable', reuse: {
      state: 'unverified', license: 'unconfirmed label', checkedOn: '2025-01-02', evidence: 'saved title page',
    }, deposits: [{ venue: 'town archive', state: 'prohibited', checkedOn: '2025-01-03', evidence: 'terms row 1' }] },
    { version: 'am', readability: 'embargoed', reuse: {
      state: 'prohibited', checkedOn: '2025-01-04', evidence: 'terms row 2',
    }, deposits: [
      { venue: 'town archive', state: 'embargoed', releaseOn: '2025-04-01', checkedOn: '2025-01-02', evidence: 'terms row 3' },
      { venue: 'personal archive', state: 'unknown', checkedOn: '2025-01-03', evidence: 'terms row 4' },
    ] },
  ],
};

test('rights evidence stays version and venue scoped; embargo does not self-clear', () => {
  const [published, accepted] = versionRights(rights).versions;
  assert.equal(published.readability, 'readable');
  assert.equal(accepted.readability, 'embargoed');
  assert.deepEqual(published.reuse, {
    state: 'unverified', license: 'unknown', checkedOn: '2025-01-02', evidence: 'saved title page',
  });
  assert.equal(accepted.reuse.checkedOn, '2025-01-04');
  assert.equal(accepted.reuse.evidence, 'terms row 2');
  assert.deepEqual(published.deposits[0], { venue: 'town archive', state: 'prohibited',
    checkedOn: '2025-01-03', evidence: 'terms row 1', eligibility: 'blocked-prohibited' });
  assert.deepEqual(accepted.deposits[0], { venue: 'town archive', state: 'embargoed', releaseOn: '2025-04-01',
    checkedOn: '2025-01-02', evidence: 'terms row 3', eligibility: 'blocked-embargo' });
  assert.equal(accepted.deposits[1].eligibility, 'unknown');
  assert.equal(versionRights({ ...rights, asOf: '2025-04-01' }).versions[1].deposits[0].eligibility, 'recheck-required');
});

const node = (kind, id, version) => ({ kind, id, version });
const project = node('project', 'lantern walk', 'r1');
const paper = node('paper', 'lantern routes', 'v3');
const edge = (from, to, relation, evidence, access = 'public metadata', state = 'held') =>
  ({ from, to, relation, evidence, access, state });

test('project export retains frozen candidates, both preprint and file versions, and rejects unrelated matches', () => {
  const candidates = [
    edge(project, node('registration', 'schedule A', 'frozen-1'), 'frozen-registration', 'export row 1', 'members only'),
    edge(project, node('registration', 'schedule B', 'frozen-2'), 'frozen-registration', 'export row 2'),
    edge(project, node('preprint', 'walk', 'v1'), 'preprint', 'export row 3'),
    edge(project, node('preprint', 'walk', 'v2'), 'preprint', 'export row 4'),
    edge(project, node('file', 'map', 'v1'), 'supplement', 'export row 5'),
    edge(project, node('file', 'map', 'v2'), 'supplement', 'export row 6', 'local read only'),
    edge(node('project', 'lantern walk', 'r9'), node('project', 'another walk', 'r1'), 'similar', 'export row 7'),
  ];
  const result = artifactRelationships({ anchor: project, candidates });
  assert.deepEqual(result, { anchor: project, edges: candidates.map(({ state, ...row }, i) => ({ ...row,
    status: i < 2 ? 'ambiguous-registration' : i === 6 ? 'unrelated' : 'linked' })) });
  assert.equal(artifactRelationships({ anchor: project, candidates: [candidates[0]] }).edges[0].status, 'linked');
});

test('paper metadata retains exact model versions and unresolved dataset evidence', () => {
  const candidates = [
    edge(paper, node('model', 'toy route estimator', 'v1'), 'companion-model', 'paper export row 1'),
    edge(paper, node('model', 'toy route estimator', 'v2'), 'companion-model', 'paper export row 2'),
    edge(paper, node('dataset', 'missing route list', null), 'dataset-reference', 'paper export row 3', 'unknown', 'unresolved'),
    edge(node('paper', paper.id, 'v2'), node('project', 'another walk', 'r1'), 'candidate', 'paper export row 4'),
  ];
  const result = artifactRelationships({ anchor: paper, candidates });
  assert.deepEqual(result, { anchor: paper, edges: candidates.map(({ state, ...row }, i) => ({ ...row,
    status: ['linked', 'linked', 'unresolved', 'unrelated'][i] })) });
});

test('BioC code-point spans locate literal excerpts at nonzero offsets; disagreement fails closed', () => {
  const document = JSON.parse(JSON.stringify({ id: 'fictional-catalogue', offsetUnit: 'unicode-code-point', passages: [
    { offset: 12, infons: { section_type: 'abstract' }, text: '🪁 café at dusk' },
    { offset: 81, infons: { section_type: 'notes' }, text: 'Map: α lane' },
  ] }));
  const req = { pmid: document.id, section: 'abstract', offsetUnit: 'unicode-code-point',
    start: 14, end: 18, expectedQuote: 'café' };
  const result = locateCodePointQuote(document, req);
  assert.deepEqual(result, { state: 'located', excerpt: 'café', locator: {
    sourceId: document.id, sourceSha256: sha(JSON.stringify(document)), section: 'abstract',
    offsetUnit: 'unicode-code-point', start: 14, end: 18,
  } });
  assert.equal(locateCodePointQuote(document, { ...req, start: 86, end: 87, section: 'notes', expectedQuote: 'α' }).excerpt, 'α');
  assert.equal(locateCodePointQuote(document, { ...req, start: 15 }).reason, 'quote-disagrees');
  assert.equal(locateCodePointQuote(document, { ...req, end: 86 }).locator, null);
  assert.equal(locateCodePointQuote({ ...document, offsetUnit: undefined }, req).reason, 'undeclared-or-unsupported-offset-unit');
});

test('library request retains pending and wrong-edition events as distinct observations', () => {
  const requestId = 'library-1';
  const pending = { id: 'event-1', requestId, kind: 'pending', on: '2025-01-02', evidence: 'held log row 1' };
  const delivery = { id: 'event-2', requestId, kind: 'delivery', edition: 'ed1', on: '2025-01-03', evidence: 'held log row 2' };
  const receipt = libraryHandoff({ requestId, edition: 'ed2', events: [pending, delivery] });
  assert.deepEqual(receipt.history, [
    { id: pending.id, on: pending.on, evidence: pending.evidence, status: 'pending' },
    { id: delivery.id, on: delivery.on, evidence: delivery.evidence, edition: 'ed1', status: 'wrong-edition' },
  ]);
  assert.equal(receipt.retrieved, false);
  assert.equal(libraryHandoff({ requestId, edition: 'ed1', events: [pending, delivery] }).retrieved, true);
});

test('held lookup verifies pins and compares ranks only within the same index lineage', () => {
  const reads = [];
  const baseline = pinnedLookup({ embeddingRevision: 'toy-revision-one', readText(variant, request) {
    reads.push(request.documentId);
    return readFixtureText(variant, request);
  } });
  assert.deepEqual(reads, ['LANTERN-MAP', 'LANTERN-MAP', 'LANTERN-NOTES']);
  assert.deepEqual(baseline.hits.map(({ rank, locator, count }) => [rank, locator, count]), [
    [1, { page: 2 }, 2], [2, { heading: 'Route' }, 1],
  ]);
  for (const hit of baseline.hits) assert.equal(hit.textSha256, sha(hit.text));
  assert.deepEqual(baseline.excluded, [{ documentId: 'LANTERN-RESTRICTED', reason: 'not-permitted' }]);
  assert.deepEqual(baseline.failures, [{ documentId: 'LANTERN-MAP', locator: { page: 3 }, status: 'failed', reason: 'parse-failed' }]);
  const revised = pinnedLookup({ embeddingRevision: 'toy-revision-two' });
  assert.equal(baseline.literalIndexRevision, revised.literalIndexRevision);
  assert.notEqual(baseline.indexRevision, revised.indexRevision);
  assert.equal(compareRanks(baseline, revised).status, 'stale');
  assert.equal(compareRanks(revised, pinnedLookup({ embeddingRevision: 'toy-revision-two' })).status, 'comparable');
  const changed = pinnedLookup({ embeddingRevision: 'toy-revision-two', variant: 'changed' });
  assert.equal(changed.hits[0].locator.heading, 'Route');
  assert.equal(compareRanks(revised, changed).status, 'stale');
  assert.throws(() => pinnedLookup({ embeddingRevision: 'toy-revision-one', readText: () => 'tampered' }), /pin mismatch/);
});

const packet = (id, extra = {}) => ({ id, packageSha256: sha(id), access: 'cleared', parse: 'parsed',
  textLocator: `local ${id}#paragraph-1`, textSha256: textPin, ...extra });

test('incremental inventory quarantines revocations, changed pins and parse failures', () => {
  const before = [packet('revoked'), packet('changed'), packet('omitted')];
  const current = [packet('added'), packet('revoked', { access: 'disallowed' }),
    packet('changed', { packageSha256: sha('replacement') }), packet('failed', { parse: 'failed' }),
    packet('denied', { access: 'disallowed', parse: 'not-parsed' })];
  const result = corpusIntake(before, current);
  assert.equal(result.baselineSha256, sha(JSON.stringify(before)));
  assert.equal(result.currentSha256, sha(JSON.stringify(current)));
  assert.deepEqual(result.entries.map(row => [row.id, row.changes, row.status]), [
    ['added', ['added'], 'eligible'], ['revoked', ['revoked'], 'quarantined'],
    ['changed', ['checksum-changed'], 'quarantined'], ['failed', ['added', 'parse-failed'], 'quarantined'],
    ['denied', ['added', 'disallowed', 'not-parsed'], 'quarantined'], ['omitted', ['not-listed'], 'quarantined'],
  ]);
  assert.deepEqual(result.entries.flatMap(row => row.extraction ? [row.extraction] : []), [
    { locator: 'local added#paragraph-1', sha256: textPin },
  ]);
});

test('saved article locator excludes repeated navigation and shell has no usable body', () => {
  const menu = '<nav><p>Browse issues</p></nav>';
  const head = '<html><head><title>Paper lantern routes</title></head><body>';
  const html = `${head}${menu}<article><h1>Abstract</h1>${menu}<p> ${text} </p></article></body></html>`;
  const result = savedArticle({ html, permitted: true });
  assert.equal(result.status, 'body-located');
  assert.equal(result.title, 'Paper lantern routes');
  assert.deepEqual(result.passages.map(({ tag, text: value }) => [tag, value]), [['h1', 'Abstract'], ['p', text]]);
  for (const { locator, text: value } of result.passages) {
    assert.equal(locator.sourceSha256, sha(html));
    assert.equal(html.slice(locator.start, locator.end), value);
  }
  assert.deepEqual(savedArticle({ html: `${head}${menu}<article>${menu}</article></body></html>`, permitted: true }),
    { status: 'no-usable-body', reason: 'no-article-paragraph' });
  assert.equal(savedArticle({ html, permitted: false }).reason, 'not-permitted');
  assert.equal(savedArticle({ html: html.replace('</article>', ''), permitted: true }).status, 'no-usable-body');
});
