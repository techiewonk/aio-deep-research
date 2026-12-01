import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = (skill, file) => fileURLToPath(new URL(`../../skills/${skill}/scripts/${file}`, import.meta.url));
const intake = script('research-scholarly-search', 'check-fielded-search-intake.mjs');
const handoff = script('research-paper-retrieval', 'check-held-handoff.mjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const title = 'Cardboard Kaleidoscope Assembly Notes';
const doi = '10.55555/fixture-cardboard-kaleidoscope';
const scope = { categories: ['cs.HC'], from: '2001-12-04', through: '2001-12-07' };
// Fixture IDs use the intake grammar; they are not references to live records.
const v1 = { id: '0112.98765v1', title, category: 'cs.HC', date: scope.from, abstract: null };
const v2 = { ...v1, id: '0112.98765v2', date: scope.through };
const olderTitleMatch = { ...v1, id: '0112.98764v1', date: '2001-12-03' };
const otherCategory = { ...v2, id: '0112.98763v1', title: 'Cardboard Prism Folding Notes', category: 'cs.GR' };

const query = {
  author: { id: 'author', field: 'author', query: 'au:"Mira Paperfold"  ' },
  category: { id: 'category', field: 'category', query: 'cat:cs.HC' },
  title: { id: 'title', field: 'keyword', query: `ti:"${title}"` },
  window: { id: 'window', field: 'date', query: 'submittedDate:[200112040000 TO 200112072359]' },
  secondary: { id: 'secondary-index', field: 'keyword', query: `ti:"${title}"` },
};
const page = ({ id, field, query }, number, hasMore, hits) =>
  JSON.stringify({ schemaVersion: 1, queryId: id, field, query, number, hasMore, hits });
const pages = {
  author: page(query.author, 1, false, [v1, v2, otherCategory]),
  category: page(query.category, 1, false, [v2]),
  title: page(query.title, 1, false, [olderTitleMatch, v1, v2]),
  first: page(query.window, 1, true, [v1]),
  terminal: page(query.window, 2, false, [v2]),
  broken: page(query.window, 3, true, [v2]),
  secondary: page(query.secondary, 1, false, [v2]), // Reviewed snapshot pin; not supplied on the unavailable route.
};
const pagePins = {
  author: 'f6fdb29a05e557769467965783f350eb07252a3890bdf93cd8bd991ecd6fc45f',
  category: '45295e5dc81b18f842743edf5466564becd59d11ae8250c35a58c72561e46676',
  title: '9bc2229b590cf4a66a12da6364cc98b5a2e200f3b021de365cc12356a0e879f8',
  first: '1c2f6743174f172776e7452e316ad4d50e6388bf66659076bd4ae1f68703251b',
  terminal: '32b91852f1f6734be69488e6558036210eb9a6bf549c6a1590aeb5e27191ab65',
  broken: '8bdc7c2fd8d6eb4ffc6c96cc8b5a8ac1ce5776c24786f6f91dd641ec6671b244',
  secondary: '29a6ba602fbaf648ab7040e0a3919ec7940753614813663d506c0070d1ce80c3',
};
const spec = (query, total, ...names) => ({ ...query, total, pages: names.map(name => ({ format: 'json', sha256: pagePins[name] })) });
const plan = (queries, followUp = []) => JSON.stringify({ schemaVersion: 1, scope, minimum: 0, followUp, queries });
const plans = {
  direct: plan([spec(query.author, 3, 'author'), spec(query.category, 1, 'category')], [v2.id]),
  title: plan([spec(query.title, 3, 'title')]),
  window: plan([spec(query.window, 2, 'first', 'terminal')]),
  broken: plan([spec(query.window, 2, 'first', 'broken')], [v2.id]),
  secondary: plan([spec(query.secondary, 1, 'secondary')]),
};
const planPins = {
  direct: 'b36d73f55891b99a3251fe0032bf2264ea17125b12d7a47f70d46d6c3cacd6ae',
  title: 'b4e9756017e23f7694d03c253c67bbb4399712b5cd23ca16d47c29a60eff98d1',
  window: '34af20f3f1ed3680e5b02138ae2245f98839af1fe5da96c1bf586e7ef4554f3f',
  broken: 'dcc631d5c85881a1bfd1ad4eb876094e087e5971b6802214269b0c3080fb285c',
  secondary: 'da83b1d27f0b3e21e83d72c2e41d04cf225c3e9cc31f20bebdaf3108080a0804',
};

function syntheticPdf() {
  const stream = `BT /F1 10 Tf 10 70 Td (${title}) Tj 0 -14 Td (${doi} v2) Tj ET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const xref = pdf.length;
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}
const pdfPin = '8ffa8f52717e877eb015bc3457f33e98b1db67422ffc920cf35b13f90fce377b';
const bibliography = record => JSON.stringify({ schemaVersion: 1, records: [
  { id: record.id, doi, title: record.title, year: Number(record.date.slice(0, 4)), version: record.version },
] });
const bibliographyPins = {
  v1: 'f2c499160d603bc4d19fed1448a6ad40d7e4abc3175394d855781df7383c50a0',
  v2: 'd800ea3b1bebf22ac4528105e1edead635953d3d21126fbf3476429257c103cf',
};
const decision = record => JSON.stringify({ schemaVersion: 1, kind: 'held-paper-handoff',
  bibliographySha256: bibliographyPins[record.version], entries: [{ recordId: record.id, status: 'held', candidates: [
    { id: 'held-cardboard-copy', file: 'held.pdf', sha256: pdfPin, doi, title, version: 'v2',
      source: 'Original synthetic fixture', accessBasis: 'Fixture supplied locally', identityLocator: 'Page 1, title and revision line' },
  ] }],
});
const decisionPins = {
  v1: '4801ddcf98decfb8314b9d332a3689311f99387ce10cbe61d08ebba7786445f1',
  v2: 'd0efe83c136fc29953e36083006b42584b30d3514e9adf80569503a7c908dccc',
};

function staging(t) {
  const directory = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-date-held-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const inputs = new Map();
  const put = (name, data) => {
    const path = join(directory, name);
    const bytes = Buffer.from(data);
    writeFileSync(path, bytes);
    inputs.set(name, bytes);
    return path;
  };
  const run = (script, ...args) => {
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.deepEqual(readdirSync(directory).sort(), [...inputs.keys()].sort());
    for (const [name, bytes] of inputs) assert.deepEqual(readFileSync(join(directory, name)), bytes);
    return result;
  };
  const replay = (name, ...names) => run(intake, put(`${name}-plan.json`, plans[name]), planPins[name],
    ...names.map(pageName => put(`${pageName}.json`, pages[pageName])));
  return { put, run, replay };
}

function receipt(result, exit) {
  assert.equal(result.stderr, '');
  assert.equal(result.status, exit, result.stdout);
  return JSON.parse(result.stdout);
}
const ids = records => records.map(record => record.id);
const ref = (queryId, page, row) => ({ queryId, page, row });

test('direct fields, title matches and window pages are separate; broken paging and unavailable index stay visible', t => {
  const { replay } = staging(t);
  const direct = receipt(replay('direct', 'author', 'category'), 0);
  const titles = receipt(replay('title', 'title'), 0);
  const date = receipt(replay('window', 'first', 'terminal'), 0);
  const broken = receipt(replay('broken', 'first', 'broken'), 1);
  const unavailable = receipt(replay('secondary'), 1);
  const savedIndexControl = receipt(replay('secondary', 'secondary'), 0);
  for (const result of [direct, titles, date, broken, unavailable, savedIndexControl]) {
    assert.equal(result.acquisition, 'not-attempted');
    assert.ok(result.records.every(row => row.status === 'metadata-only' && !Object.hasOwn(row, 'pdf')));
  }
  assert.deepEqual(direct.queries.map(({ id, field, query, status }) => [id, field, query, status]),
    [query.author, query.category].map(({ id, field, query }) => [id, field, query, 'complete-recorded']));
  assert.deepEqual(direct.records.map(({ id, version, provenance }) => [id, version, provenance]), [
    [v1.id, 'v1', [ref('author', 1, 1)]], [v2.id, 'v2', [ref('author', 1, 2), ref('category', 1, 1)]],
  ]);
  assert.deepEqual(direct.selectedFollowUp, [v2.id]);
  assert.deepEqual(direct.exclusions, [{ id: otherCategory.id, source: ref('author', 1, 3), reasons: ['category-outside-scope'] }]);
  assert.equal(titles.queries[0].query, query.title.query);
  assert.equal(titles.queries[0].rawHits, 3);
  assert.deepEqual(ids(titles.records), [v1.id, v2.id]);
  assert.deepEqual(titles.exclusions, [{ id: olderTitleMatch.id, source: ref('title', 1, 1), reasons: ['date-outside-scope'] }]);
  assert.equal(date.queries[0].field, 'date');
  assert.equal(date.queries[0].query, query.window.query);
  assert.deepEqual(date.records.map(({ id, date, provenance }) => [id, date, provenance]), [
    [v1.id, scope.from, [ref('window', 1, 1)]], [v2.id, scope.through, [ref('window', 2, 1)]],
  ]);
  assert.equal(broken.status, 'incomplete-pages');
  assert.equal(broken.queries[0].rawHits, 2, 'matching counts do not repair the page chain');
  assert.deepEqual(broken.queries[0].issues, ['page-number-mismatch', 'terminal-page-unverified']);
  assert.deepEqual(broken.queries[0].pages.map(({ expectedPage, number, hasMore, sha256 }) => [expectedPage, number, hasMore, sha256]),
    [[1, 1, true, pagePins.first], [2, 3, true, pagePins.broken]]);
  assert.deepEqual(broken.requestedFollowUp, [v2.id]);
  assert.deepEqual(broken.selectedFollowUp, []);
  assert.deepEqual(broken.records, []);
  assert.equal(unavailable.status, 'incomplete-pages');
  assert.equal(unavailable.queries[0].id, 'secondary-index');
  assert.deepEqual(unavailable.queries[0].issues, ['page-missing', 'raw-total-mismatch']);
  assert.equal(unavailable.queries[0].pages[0].status, 'missing');
  assert.deepEqual(unavailable.records, []);
  assert.deepEqual(ids(savedIndexControl.records), [v2.id]);
});

test('one held PDF is accepted only for its explicitly declared revision, not for the same title and DOI at v1', t => {
  const { put, run, replay } = staging(t);
  const direct = receipt(replay('direct', 'author', 'category'), 0);
  assert.deepEqual(ids(direct.records), [v1.id, v2.id]);
  assert.deepEqual(direct.selectedFollowUp, [v2.id]);
  const pdf = syntheticPdf();
  assert.equal(sha(pdf), pdfPin);
  const pdfPath = put('held.pdf', pdf);
  const inputs = direct.records.map(record => {
    const bib = bibliography(record), manifest = decision(record);
    assert.equal(sha(bib), bibliographyPins[record.version]);
    assert.equal(sha(manifest), decisionPins[record.version]);
    return [put(`${record.version}-bib.json`, bib), put(`${record.version}-decisions.json`, manifest)];
  });
  const wrong = receipt(run(handoff, ...inputs[0]), 1);
  assert.equal(wrong.status, 'not-ready');
  assert.equal(wrong.entries.length, 1);
  assert.deepEqual(wrong.entries[0], { recordId: v1.id, doi, title, version: 'v1', status: 'not-ready',
    attempts: [{ candidateId: 'held-cardboard-copy', status: 'identity-mismatch' }] });
  const exact = receipt(run(handoff, ...inputs[1]), 0);
  assert.equal(exact.status, 'decisions-checked');
  assert.equal(exact.bibliographySha256, bibliographyPins.v2);
  assert.equal(exact.decisionsSha256, decisionPins.v2);
  assert.equal(exact.entries.length, 1);
  const [ready] = exact.entries;
  assert.equal(ready.recordId, v2.id);
  assert.equal(ready.version, 'v2');
  assert.equal(ready.status, 'ready-for-extraction');
  assert.deepEqual(ready.attempts, [{ candidateId: 'held-cardboard-copy', status: 'checked' }]);
  assert.equal(ready.pdf.path, pdfPath);
  assert.equal(ready.pdf.sha256, pdfPin);

  put('held.pdf', Buffer.concat([pdf, Buffer.from('\n')]));
  const swapped = receipt(run(handoff, ...inputs[1]), 1);
  assert.deepEqual(swapped.entries[0].attempts, [{ candidateId: 'held-cardboard-copy', status: 'checksum-mismatch' }]);
  assert.ok(!Object.hasOwn(swapped.entries[0], 'pdf'));
});

test('a stale pin or ambiguous repinned page or declaration fails closed', t => {
  const { put, run } = staging(t);
  const first = put('first.json', pages.first);
  const stale = run(intake, put('window-plan.json', plans.window), planPins.window, first,
    put('terminal.json', `${pages.terminal}\n`));
  assert.equal(stale.status, 2);
  assert.equal(stale.stdout, '');
  assert.match(stale.stderr, /page SHA-256 pin mismatch/);

  // Repin adversarial bytes to exercise parsing separately from the checksum gate.
  const ambiguous = pages.terminal.replace('"number":2', '"number":1,"numb\\u0065r":2');
  const malformedPlan = plans.window.replace(pagePins.terminal, sha(ambiguous));
  const rejected = run(intake, put('window-plan.json', malformedPlan), sha(malformedPlan), first, put('terminal.json', ambiguous));
  assert.equal(rejected.status, 2);
  assert.equal(rejected.stdout, '');
  assert.match(rejected.stderr, /Duplicate JSON member/);

  const target = { ...v2, version: 'v2' };
  const duplicateVersion = decision(target).replace('"version":"v2"', '"version":"v1","vers\\u0069on":"v2"');
  const rejectedDecision = run(handoff, put('v2-bib.json', bibliography(target)), put('v2-decisions.json', duplicateVersion));
  assert.equal(rejectedDecision.status, 1);
  assert.equal(rejectedDecision.stdout, '');
  assert.match(rejectedDecision.stderr, /Duplicate JSON object key/);
});
