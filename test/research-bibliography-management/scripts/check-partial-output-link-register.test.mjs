import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-partial-output-link-register.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = value => Buffer.from(`${JSON.stringify(value)}\n`);
const record = (id, kind, extra) => ({ id, kind, ...extra });
const preprint = (id, doi, version, title = id) => record(id, 'preprint', { doi, version, title });
const journal = (id, doi, title = id) => record(id, 'journal', { doi, title });
const page = (number, hasMore, ...records) => ({ number, hasMore, records });
const held = (pages, links = [], candidates = []) => ({ schemaVersion: 1, pages, links, candidates });
const edge = (from, type, to, page) => ({ from, type, to, page });

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-partial-output-links-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const heldPath = join(dir, 'held.json');
  const reviewPath = join(dir, 'review.json');
  return (input, files = [], options = {}) => {
    const inputBytes = Buffer.isBuffer(input) ? input : bytes(input);
    const heldSha256 = sha(inputBytes);
    const reviewBytes = options.reviewBytes ?? bytes({ schemaVersion: 1, heldSha256: options.binding ?? heldSha256, files });
    const reviewSha256 = sha(reviewBytes);
    writeFileSync(heldPath, inputBytes);
    writeFileSync(reviewPath, reviewBytes);
    const result = spawnSync(process.execPath, [script, heldPath, options.heldPin ?? heldSha256,
      reviewPath, options.reviewPin ?? reviewSha256], { encoding: 'utf8', timeout: 15000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(heldPath), inputBytes);
    assert.deepEqual(readFileSync(reviewPath), reviewBytes);
    if (options.reject) {
      assert.equal(result.status, 2, result.stderr);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, options.reject);
      return;
    }
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.status, 'held');
    assert.equal(receipt.heldSha256, heldSha256);
    assert.equal(receipt.reviewSha256, reviewSha256);
    return receipt;
  };
}

test('one journal counterpart is verified; a second is unknown with the last page missing', t => {
  const relation = edge('cedar-draft', 'published-as', 'cedar-journal', 1);
  const result = fixture(t)(held([page(1, true,
    preprint('cedar-draft', '10.99999/cedar-draft', 'v1'),
    journal('cedar-journal', '10.99999/cedar-article'),
    preprint('lichen-draft', '10.99999/lichen-draft', 'v1'))], [relation]));
  assert.deepEqual(result.paging, { state: 'partial', pages: 1, nextPage: 2 });
  assert.deepEqual(result.links, [relation]);
  assert.deepEqual(result.publications, [
    { id: 'cedar-draft', status: 'verified', journalDoi: '10.99999/cedar-article', page: 1 },
    { id: 'lichen-draft', status: 'unknown', reason: 'truncated-paging' },
  ]);
});

test('two held pages preserve two versions and separate a title lead from the verified DOI', t => {
  const title = 'Orchard {slope}: a second look';
  const r1 = preprint('orchard-r1', '10.99999/orchard-draft', 'v1', title);
  const r2 = preprint('orchard-r2', '10.99999/orchard-draft', 'v2', title);
  const lead = edge(r1.id, 'title-match', 'orchard-lead', 2);
  const relation = edge(r2.id, 'published-as', 'orchard-journal', 2);
  const result = fixture(t)(held([
    page(1, true, r1),
    page(2, true, r2, journal('orchard-lead', '10.99999/orchard-title-lead', title),
      journal('orchard-journal', '10.99999/orchard-article')),
  ], [relation], [lead]));
  assert.deepEqual(result.paging, { state: 'partial', pages: 2, nextPage: 3 });
  assert.deepEqual(result.records.filter(row => row.kind === 'preprint'), [{ ...r1, page: 1 }, { ...r2, page: 2 }]);
  assert.deepEqual(result.links, [relation]);
  assert.equal(result.records.find(row => row.id === lead.to).title, r1.title);
  assert.deepEqual(result.candidates, [{ ...lead, status: 'unresolved' }]);
  assert.deepEqual(result.publications, [
    { id: r1.id, status: 'unknown', reason: 'truncated-paging' },
    { id: r2.id, status: 'verified', journalDoi: '10.99999/orchard-article', page: 2 },
  ]);
});

function projectRegister() {
  const links = [edge('kiln-project', 'has-registration', 'kiln-registration', 1),
    edge('kiln-project', 'has-preprint', 'kiln-preprint', 1), edge('kiln-project', 'has-paper', 'kiln-paper', 1),
    edge('kiln-project', 'has-dataset', 'kiln-data', 1), edge('kiln-project', 'has-file', 'kiln-manifest', 1)];
  const name = 'Kiln Cooling Register';
  return held([page(1, false, record('kiln-project', 'project', { name }), record('lookalike-project', 'project', { name }),
    record('kiln-registration', 'registration'), preprint('kiln-preprint', '10.99999/kiln-draft', 'v1'),
    record('kiln-paper', 'paper'), record('kiln-data', 'dataset', { doi: '10.99999/kiln-data', landing: null }),
    record('kiln-manifest', 'file', { revisions: ['r04', 'r05'] }), record('kiln-private', 'withheld-file'))],
  links, [edge('kiln-paper', 'project-name-match', 'lookalike-project', 1)]);
}

test('registration and preprint links survive an exact file-revision selection; private file stays withheld', t => {
  const selected = { id: 'kiln-manifest', revision: 'r04' };
  const check = fixture(t);
  const result = check(projectRegister(), [selected]);
  assert.deepEqual(result.links.filter(row => ['has-registration', 'has-preprint', 'has-file'].includes(row.type)), [
    edge('kiln-project', 'has-registration', 'kiln-registration', 1), edge('kiln-project', 'has-preprint', 'kiln-preprint', 1),
    edge('kiln-project', 'has-file', 'kiln-manifest', 1),
  ]);
  assert.deepEqual(result.records.find(row => row.id === selected.id).revisions, ['r04', 'r05']);
  assert.deepEqual(result.reviewedFiles, [selected]);
  assert.deepEqual(result.records.find(row => row.id === 'kiln-private'), { id: 'kiln-private', kind: 'withheld-file', page: 1 });
  assert.deepEqual(result.withheldFiles, [{ id: 'kiln-private', status: 'unresolved' }]);
  check(projectRegister(), [{ id: 'kiln-private', revision: 'r04' }], { reject: /non-withheld/ });
  check(projectRegister(), [{ id: 'kiln-manifest', revision: 'latest' }], { reject: /non-withheld/ });
});

test('explicit project IDs link the paper and dataset, but the project-name lead is not a link', t => {
  const result = fixture(t)(projectRegister(), [{ id: 'kiln-manifest', revision: 'r04' }]);
  assert.deepEqual(result.links.filter(row => ['has-paper', 'has-dataset'].includes(row.type)), [
    edge('kiln-project', 'has-paper', 'kiln-paper', 1), edge('kiln-project', 'has-dataset', 'kiln-data', 1),
  ]);
  assert.ok(result.links.every(row => row.from === 'kiln-project'));
  assert.deepEqual(result.records.filter(row => row.kind === 'project').map(row => row.name),
    ['Kiln Cooling Register', 'Kiln Cooling Register']);
  assert.deepEqual(result.candidates, [{ ...edge('kiln-paper', 'project-name-match', 'lookalike-project', 1), status: 'unresolved' }]);
  assert.deepEqual(result.paging, { state: 'captured-complete', pages: 1, nextPage: null });
  assert.deepEqual(result.publications, [{ id: 'kiln-preprint', status: 'unknown', reason: 'no-explicit-link' }]);
});

test('a dataset version edge keeps its direction and identities with an unresolved landing', t => {
  const earlier = record('estuary-baseline', 'dataset', { doi: '10.99999/estuary-base', landing: 'https://estuary.invalid/base' });
  const later = record('estuary-update', 'dataset', { doi: '10.99999/estuary-update', landing: null });
  const relation = edge(later.id, 'is-new-version-of', earlier.id, 1);
  const result = fixture(t)(held([page(1, false, earlier, later)], [relation]));
  assert.deepEqual(result.records, [{ ...earlier, page: 1 }, { ...later, page: 1 }]);
  assert.deepEqual(result.links, [relation]);
  assert.deepEqual(result.datasetLandings, [{ id: earlier.id, status: 'recorded-not-checked' }, { id: later.id, status: 'unresolved' }]);
});

test('inputs must match independent byte pins and the review must bind the held bytes', t => {
  const check = fixture(t);
  const input = projectRegister();
  const other = sha('different bytes');
  check(input, [], { heldPin: other, reject: /Held register SHA-256 mismatch/ });
  check(input, [], { reviewPin: other, reject: /Review SHA-256 mismatch/ });
  check(input, [], { binding: other, reject: /wrong held SHA-256 binding/ });
});

test('reject ambiguous JSON, unrecognized fields, bad paging and invalid evidence references', t => {
  const check = fixture(t);
  check(Buffer.from('{"schemaVersion":1,"schema\\u0056ersion":1}'), [], { reject: /Duplicate JSON member/ });
  check(projectRegister(), [], { reviewBytes: Buffer.from('{"files":[],"files":[]}'), reject: /Duplicate JSON member/ });
  check(Buffer.from([0xc3, 0x28]), [], { reject: /not valid UTF-8/ });
  check(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes(projectRegister())]), [], { reject: /not valid JSON/ });
  check(Buffer.from('['.repeat(9) + ']'.repeat(9)), [], { reject: /eight container levels/ });
  check(Buffer.alloc(65537, 0x20), [], { reject: /64 KiB/ });
  const input = projectRegister();
  input.pages[0].records.at(-1).locator = 'https://ignored.invalid/private';
  check(input, [], { reject: /Invalid or duplicate record/ });
  check(held([page(1, false), page(2, false)]), [], { reject: /page sequence/ });
  check(held([page(1, true), page(3, false)]), [], { reject: /page sequence/ });
  const invalidEdge = projectRegister();
  invalidEdge.links[0].page = 2;
  check(invalidEdge, [], { reject: /evidence page/ });
  invalidEdge.links[0] = edge('kiln-paper', 'project-name-match', 'lookalike-project', 1);
  check(invalidEdge, [], { reject: /edge type/ });
});
