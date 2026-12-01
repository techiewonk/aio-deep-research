import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { previewVault, reviewAuthority, reviewEditionHoldings, reviewVariants } from '../../skills/research-bibliography-management/scripts/check-held-bibliography-exception-replay.mjs';
import { checkSameNameAuthorWorkBinding } from '../../skills/research-bibliography-management/scripts/check-same-name-author-work-binding.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const held = value => Buffer.from(`${JSON.stringify(value)}\n`);
const replay = (checker, value) => { const bytes = held(value); return checker(bytes, digest(bytes)); };
const fixture = rows => new Map(rows.map(([path, text]) => [path, Buffer.from(text)]));
const item = (id, name) => ({ id, sourceLink: `zotero://select/library/items/${id}`,
  path: `incoming/${name}.txt`, destination: `archive/${name}.txt` });
const dune = item('DUNE0001', 'dune');
const shore = item('SHOR0002', 'shore');

// Model only a fixture that already reflects the proposal; never touch a real vault.
function reflectMoves(before, operations) {
  const files = new Map(before);
  for (const { kind, from, to, sha256 } of operations) {
    assert.equal(kind, 'move-attachment');
    assert.equal(files.has(to), false);
    assert.equal(digest(files.get(from)), sha256);
    files.set(to, files.get(from));
    files.delete(from);
  }
  return files;
}

test('F-4b8b vault original: find one soon-stale inbound link across four notes and propose an inverse', () => {
  const rows = [
    ['notes/DUNE0001.md', 'Dune sketch\r\n'],
    ['notes/SHOR0002.md', 'Shoreline\r\nSee [[incoming/dune.txt]].\r\n'],
    ['notes/PEAT0003.md', 'Peat sketch\n'],
    ['notes/REED0004.md', 'Reed sketch\n'],
    [dune.path, 'Atlas rubbing\r\n'],
  ];
  const before = fixture(rows);
  const result = previewVault([dune], before);
  const sha256 = digest(before.get(dune.path));
  assert.equal(result.mode, 'dry-run');
  assert.deepEqual(result.findings, [{ code: 'stale-wikilink', note: 'notes/SHOR0002.md', line: 2, column: 5,
    path: dune.path, destination: dune.destination, noteSha256: digest(before.get('notes/SHOR0002.md')) }]);
  assert.deepEqual(result.operations, [{ kind: 'move-attachment', id: dune.id, from: dune.path, to: dune.destination, sha256 }]);
  assert.deepEqual(result.undo, [{ kind: 'move-attachment', id: dune.id, from: dune.destination, to: dune.path, sha256 }]);
  const after = reflectMoves(before, result.operations);
  assert.deepEqual(reflectMoves(after, result.undo), before);
  const reflectedItems = [{ ...dune, path: dune.destination }];
  assert.equal(previewVault(reflectedItems, after).findings[0].code, 'stale-wikilink');
  after.set('notes/SHOR0002.md', Buffer.from('Shoreline\r\nSee [[archive/dune.txt]].\r\n'));
  assert.deepEqual(previewVault(reflectedItems, after).findings, []);
  assert.deepEqual(before, fixture(rows));
});

test('F-4b8b vault consolidated: preserve edits, duplicate notice and unresolved attachment without repeated work', () => {
  const rows = [['notes/DUNE0001.md', 'Edited margin note\r\n'], [dune.path, 'Atlas rubbing\n']];
  const before = fixture(rows);
  const findings = [{ code: 'duplicate-item-id', id: dune.id },
    { code: 'unresolved-attachment', id: shore.id, path: shore.path }];
  const result = previewVault([dune, { ...dune }, shore], before);
  assert.deepEqual(result.findings, findings);
  assert.equal(result.operations.length, 1);
  const after = reflectMoves(before, result.operations);
  assert.deepEqual(after.get('notes/DUNE0001.md'), Buffer.from('Edited margin note\r\n'));
  const reflected = { ...dune, path: dune.destination };
  const second = previewVault([reflected, { ...reflected }, shore], after);
  assert.deepEqual([second.operations, second.undo, second.findings], [[], [], findings]);
  assert.deepEqual(reflectMoves(after, result.undo), before);
  const occupied = fixture([...rows, [dune.destination, 'Unrelated data']]);
  const blocked = previewVault([dune], occupied);
  assert.deepEqual(blocked.operations, []);
  assert.deepEqual(blocked.undo, []);
  assert.deepEqual(blocked.findings, [{ code: 'occupied-destination', id: dune.id, path: dune.destination }]);
  assert.deepEqual(before, fixture(rows));
});

const entity = (key, kind, name) => ({ id: `synthetic:${key}`, kind, name });
const assertion = (source, locator, label, target, reason) => ({ source, locator, label, entityId: target.id, reason });
const query = (key, label, row = null) => ({ id: `synthetic:${key}`, label,
  anchor: row && { source: row.source, locator: row.locator, entityId: row.entityId } });
const university = entity('quill-u', 'university', 'Quillmere University');
const hospital = entity('quill-h', 'hospital', 'Quillmere University Hospital');
const ambiguousOrg = [assertion('Directory', 'org/1', 'QU', university, 'university abbreviation'),
  assertion('Graph', 'org/9', 'QU', hospital, 'hospital shorthand')];
const exactOrg = [assertion('Directory', 'org/2', university.name, university, 'official label'),
  assertion('Graph', 'org/4', university.name, university, 'same stable node')];
const orgs = { entities: [university, hospital], assertions: [...ambiguousOrg, ...exactOrg],
  queries: [query('lookup-short', 'QU'), query('lookup-full', university.name, exactOrg[0])] };
const outcome = ({ status, acceptedId, candidates }) => ({ status, acceptedId, candidates });

test('F-4b8b graph original: two candidates remain; a third query accepts only an independently corroborated exact ID', () => {
  const other = entity('maple-u', 'university', 'Maplewhorl University');
  const assertions = [assertion('Graph A', 'node/1', 'Maplewhorl', other, 'alias edge'),
    assertion('Graph B', 'node/2', 'Maplewhorl', university, 'place-name edge'),
    assertion('Graph A', 'node/5', other.name, other, 'canonical node'),
    assertion('Graph B', 'node/6', other.name, other, 'catalogued exact identifier')];
  const data = { entities: [university, other], assertions,
    queries: [query('short', 'Maplewhorl', assertions[0]), query('single', other.name), query('third', other.name, assertions[2])] };
  const report = replay(reviewAuthority, data);
  assert.equal(report.snapshotSha256, digest(held(data)));
  const [short, unanchored, anchored] = report.decisions;
  assert.deepEqual(outcome(short), { status: 'ambiguous', acceptedId: null, candidates: [other.id, university.id] });
  assert.deepEqual(short.assertions, assertions.slice(0, 2));
  assert.equal(unanchored.status, 'unverified');
  assert.equal(anchored.acceptedId, other.id);
  assert.deepEqual(anchored.assertions, assertions.slice(2));
  assert.throws(() => reviewAuthority(held(data), '0'.repeat(64)), /SHA-256/);
  const wrong = structuredClone(data);
  wrong.queries[2].anchor.locator = 'node/1';
  assert.throws(() => replay(reviewAuthority, wrong), /exact assertion/);
  assert.equal(replay(reviewAuthority, { ...data, assertions: assertions.slice(0, 3) }).decisions[2].status, 'unverified');
});

test('F-4b8b person original: keep two identical names, leave unsupported variant unbound, accept the pinned exact evidence', () => {
  const a = entity('poet-a', 'person', 'Brindle Vale');
  const b = entity('poet-b', 'person', 'Brindle Vale');
  const assertions = [assertion('Register A', 'p/1', a.name, a, 'archivist role'),
    assertion('Register B', 'p/1', b.name, b, 'engraver role'),
    assertion('Register A', 'p/2', 'B. Vale (archivist)', a, 'stable personnel ID'),
    assertion('Finding aid', 'p/5', 'B. Vale (archivist)', a, 'same personnel ID')];
  const report = replay(reviewAuthority, { entities: [a, b], assertions,
    queries: [query('name', a.name), query('unlisted', 'Bryndle Vale'), query('exact', assertions[2].label, assertions[2])] });
  assert.deepEqual(report.entities, [a, b]);
  assert.deepEqual(report.decisions.map(outcome), [
    { status: 'ambiguous', acceptedId: null, candidates: [a.id, b.id] },
    { status: 'no-match-in-snapshot', acceptedId: null, candidates: [] },
    { status: 'anchored-in-snapshot', acceptedId: a.id, candidates: [a.id] },
  ]);
  assert.deepEqual(report.decisions.map(row => row.assertions), [assertions.slice(0, 2), [], assertions.slice(2)]);
});

for (const origin of ['graph', 'person']) {
  test(`F-4b8b ${origin} consolidated: separate university and hospital; leave the abbreviation open`, () => {
    const report = replay(reviewAuthority, orgs);
    assert.deepEqual(report.entities, [university, hospital]);
    assert.deepEqual(report.decisions.map(outcome), [
      { status: 'ambiguous', acceptedId: null, candidates: [university.id, hospital.id] },
      { status: 'anchored-in-snapshot', acceptedId: university.id, candidates: [university.id] },
    ]);
    assert.deepEqual(report.decisions.map(row => row.assertions), [ambiguousOrg, exactOrg]);
  });
}

test('F-4e40 authority original: keep rival pseudonym assertions and exact catalog reasons', () => {
  const a = entity('author-ald', 'person', 'Purl Alder');
  const b = entity('author-tor', 'person', 'Fern Tor');
  const pseudonym = 'Thread Lark';
  const claims = [assertion('Poetry catalog', 'agents/18', pseudonym, a, 'pseudonym on a contributor card'),
    assertion('Print catalog', 'agents/34', pseudonym, b, 'literal byline indexed with a distinct person ID')];
  const report = replay(reviewAuthority, { entities: [a, b], assertions: claims,
    queries: [query('pseudonym', pseudonym, claims[0])] });
  assert.deepEqual(report.entities, [a, b]);
  assert.deepEqual(outcome(report.decisions[0]), { status: 'ambiguous', acceptedId: null, candidates: [a.id, b.id] });
  assert.deepEqual(report.decisions[0].assertions, claims);
});

test('F-4e40 authority consolidated: existing binding retains homonyms and dated conflicts, withholds unreviewed links', () => {
  const authors = [
    { orcid: 'synthetic-orcid:0000-0000-0000-001X', name: 'Loom Trace', affiliations: [
      { month: '2023-04', organization: 'Fallow Weaving College', locator: 'held-a/p2' },
      { month: '2023-04', organization: 'Loomridge Museum', locator: 'held-b/entry-4' },
    ] },
    { orcid: 'synthetic-orcid:0000-0000-0000-002X', name: 'Loom Trace', affiliations: [
      { month: '2024-03', organization: 'Cradlewood Archive', locator: 'held-c/entry-7' },
    ] },
  ];
  const [a, b] = authors.map(row => row.orcid);
  const works = [
    { workId: 'synthetic-work:twill', title: 'Twills of Loomridge', candidateOrcids: [a, b] },
    { workId: 'synthetic-work:dyes', title: 'Dyes in the Attic', candidateOrcids: [b] },
  ];
  const report = replay(checkSameNameAuthorWorkBinding, { schemaVersion: 1, authors, works, reviews: [] });
  assert.deepEqual(report.authors, authors);
  assert.deepEqual(report.works, works);
  assert.deepEqual(report.withheld, works.flatMap(({ workId, candidateOrcids }) => candidateOrcids.map(orcid =>
    ({ workId, orcid, reason: 'unreviewed' }))));
  assert.deepEqual(report.exportLinks, []);
});

const first = 'synthetic-isbn:0000000000010';
const second = 'synthetic-isbn:0000000000020';
const editions = [{ isbn: first, pages: 92, locator: 'ed/1' }, { isbn: second, pages: 136, locator: 'ed/2' }];
const editionFixture = { workId: 'synthetic:loomridge-atlas', catalog: 'Fictional catalog snapshot 12', editions,
  holdings: [{ isbn: first, locator: 'holdings/1' }] };
const inspectEdition = (data, request) => replay((bytes, pin) => reviewEditionHoldings(bytes, pin, request), data);

test('F-4e40 pagination original: same work, changed pagination, mismatched ISBN refused even when both holdings exist', () => {
  const data = { ...editionFixture, holdings: [...editionFixture.holdings, { isbn: second, locator: 'holdings/2' }] };
  const request = { requestedIsbn: second, candidateIsbn: first, page: 27 };
  const report = inspectEdition(data, request);
  assert.equal(report.snapshotSha256, digest(held(data)));
  assert.equal(report.workId, data.workId);
  assert.deepEqual(report.editions, editions.map((edition, i) => ({ ...edition, holding: data.holdings[i] })));
  assert.equal(report.availability, 'holding-recorded');
  assert.equal(report.passageStatus, 'edition-mismatch');
  assert.equal(report.pageEvidence, null);
});

test('F-4e40 holdings original: frozen inventory has only the first edition; do not substitute for the requested second', () => {
  const report = inspectEdition(editionFixture, { requestedIsbn: second, candidateIsbn: first, page: 100 });
  assert.equal(report.snapshotSha256, digest(held(editionFixture)));
  assert.equal(report.catalog, editionFixture.catalog);
  assert.deepEqual(report.editions.map(({ isbn, holding }) => [isbn, holding]),
    [[first, editionFixture.holdings[0]], [second, null]]);
  assert.equal(report.availability, 'unavailable-in-snapshot');
  assert.equal(report.passageStatus, 'edition-mismatch');
  assert.equal(report.pageEvidence, null);
  const same = inspectEdition(editionFixture, { requestedIsbn: first, candidateIsbn: first, page: 27 });
  assert.equal(same.passageStatus, 'page-not-verified');
  assert.equal(same.pageEvidence, null);
});

for (const origin of ['pagination', 'holdings']) {
  test(`F-4e40 ${origin} consolidated: preserve both IDs under one work while refusing unavailable-edition substitution`, () => {
    const report = inspectEdition(editionFixture, { requestedIsbn: second, candidateIsbn: first, page: 31 });
    assert.equal(report.workId, editionFixture.workId);
    assert.deepEqual(report.editions.map(edition => edition.isbn), [first, second]);
    assert.deepEqual([report.availability, report.passageStatus, report.pageEvidence],
      ['unavailable-in-snapshot', 'edition-mismatch', null]);
  });
}

const disputed = { id: 'synthetic:bell-oral', title: 'Bell of Willowmere', attributions: [
  { name: 'Wren Burl', source: 'Fictional archive', locator: 'oral/10' },
  { name: 'Lark Knot', source: 'Fictional index', locator: 'oral/12' },
] };
const printed = { id: 'synthetic:bell-print', title: disputed.title,
  attributions: [{ name: 'Wren Burl', source: 'Fictional archive', locator: 'print/3' }] };
const lookup = { source: 'Fictional index', scope: 'Willowmere broadsides only' };
const failed = { ...lookup, id: 'synthetic:failed', locator: 'lookup/2', outcome: 'failed',
  variantIds: null, diagnostic: 'recorded timeout' };
const empty = { ...lookup, id: 'synthetic:empty', locator: 'lookup/1', outcome: 'completed', variantIds: [], diagnostic: null };

test('F-4e40 variants original: preserve disputed assertions and distinguish scoped no match from failure', () => {
  const report = replay(reviewVariants, { variants: [disputed, printed], queries: [empty, failed] });
  assert.deepEqual(report.variants, [{ ...disputed, attributionStatus: 'competing-assertions' },
    { ...printed, attributionStatus: 'recorded-assertions' }]);
  assert.deepEqual(report.queries, [{ ...empty, status: 'no-match-in-scope' }, { ...failed, status: 'query-failed' }]);
});

test('F-4e40 variants consolidated: keep both IDs and sources, and never coerce failed results to empty', () => {
  const found = { ...empty, variantIds: [disputed.id, printed.id] };
  const data = { variants: [disputed, printed], queries: [found, failed] };
  const report = replay(reviewVariants, data);
  assert.equal(report.snapshotSha256, digest(held(data)));
  assert.deepEqual(report.variants.map(({ id, attributions }) => ({ id, attributions })),
    [disputed, printed].map(({ id, attributions }) => ({ id, attributions })));
  assert.deepEqual(report.queries, [{ ...found, status: 'matches-in-snapshot' }, { ...failed, status: 'query-failed' }]);
  assert.throws(() => replay(reviewVariants, { ...data, queries: [{ ...failed, variantIds: [] }] }), /query outcome/);
});
