import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-identifier-export.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const metadata = { key: 'ToyFold2028', type: 'article', title: 'Échos of {LiDAR}', year: 2028, version: 'published',
  authors: [{ family: 'Pétale', given: 'Irène' }], journal: 'Toy Folds' };
const row = (id, kind, value, reply) => ({ id, request: { kind, value }, reply: { ...metadata, ...reply } });
const fixture = JSON.stringify({ schemaVersion: 1, records: [
  row('mock-doi', 'doi', 'https://doi.org/10.99999/TOY-FOLD', { doi: '10.99999/TOY-FOLD' }),
  row('mock-pmid', 'pmid', 'PMID: 8405', { doi: '10.99999/toy-fold', pmid: '8405' }),
  row('held-doi', 'doi', '10.99999/held-fold', { doi: '10.99999/held-fold', arxiv: '2401.00001v1', key: 'HeldOne', version: 'preprint v1' }),
  row('held-arxiv', 'arxiv', 'arXiv:2401.00001v2', { doi: '10.99999/held-fold', arxiv: '2401.00001v2', key: 'HeldTwo', version: 'preprint v2' }),
] });
const bibtex = [
  '@article{ToyFold2028,',
  String.raw`  title = {{Échos of \textbraceleft{}LiDAR\textbraceright{}}},`,
  '  author = {{Pétale}, {Irène}},',
  '  year = {2028},',
  '  note = {Version: published},',
  '  journal = {Toy Folds},',
  '  doi = {10.99999/toy-fold},',
  '  pmid = {8405},',
  '}',
  '',
].join('\n');
const malformed = bibtex + bibtex.replace('  year = {2028},', '  year = {2028,');
const pins = {
  fixture: 'b111c61649b8e9be808ca1bf71638258130639721f020d94f49e625df35b3734',
  bibtex: '3671ca49edf123e3f0fa411fe2412b8305a478e2ce0f4055b43825ff0f001cab',
  malformed: '8780fa24f11b7f95535b062a81c93252041a2a56c2c2157aec402405615bf8c1',
  worklist: '1044d5517f53e54b50851ca8d5f2eebd8134df90f756834586ec52ad4febf056',
};

function harness(t) {
  const base = mkdtempSync(join(realpathSync(tmpdir()), 'held-identifier-export-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const held = join(base, 'held identifiers.json');
  const bib = join(base, 'candidate.bib');
  return ({ data = fixture, fixturePin = pins.fixture, id = 'mock-doi', candidate, candidatePin = pins.bibtex } = {}) => {
    writeFileSync(held, data);
    if (candidate !== undefined) writeFileSync(bib, candidate);
    const args = candidate === undefined ? ['export', held, fixturePin, id] : ['round-trip', held, fixturePin, id, bib, candidatePin];
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 35000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(held), Buffer.from(data));
    if (candidate !== undefined) assert.deepEqual(readFileSync(bib), Buffer.from(candidate));
    return { status: result.status, stderr: result.stderr, report: result.stdout ? JSON.parse(result.stdout) : null };
  };
}

function checked(run, args, exit) {
  const { status, stderr, report } = run(args);
  assert.equal(status, exit, stderr || JSON.stringify(report));
  assert.equal(stderr, '');
  return report;
}

const conflict = [{ recordIds: ['held-doi', 'held-arxiv'], reasons: ['conflicting-arxiv', 'different-or-unverified-version'] }];

test('exports one stable entry with field provenance and replays the independently pinned bytes', t => {
  assert.deepEqual({ fixture: sha(fixture), bibtex: sha(bibtex), malformed: sha(malformed) },
    { fixture: pins.fixture, bibtex: pins.bibtex, malformed: pins.malformed });
  const run = harness(t);
  const exported = checked(run, undefined, 0);
  assert.equal(exported.status, 'selection-exported');
  assert.equal(exported.intake.status, 'blocked');
  assert.equal(exported.intake.citationSupport, 'not-assessed');
  assert.deepEqual(exported.intake.unresolvedIdentities, conflict);
  assert.deepEqual(exported.intake.records.slice(2).map(row => row.identifiers.arxiv.raw), ['2401.00001v1', '2401.00001v2']);
  assert.deepEqual(exported.sourceIds, ['mock-doi', 'mock-pmid']);
  assert.deepEqual(exported.selection.keyMap, [{ keptId: 'mock-doi', citationKey: 'ToyFold2028', sourceIds: ['mock-doi'] }]);
  assert.equal(exported.worklistSha256, pins.worklist);
  assert.equal(exported.selection.subsetSha256, pins.worklist);
  assert.equal(exported.selection.bibtex, bibtex);
  assert.equal(exported.selection.bibtexSha256, pins.bibtex);
  const pointers = { key: '0/key', type: '0/type', title: '0/title', author: '0/authors', year: '0/year',
    note: '0/version', journal: '0/journal', doi: '0/doi', pmid: '1/pmid' };
  assert.deepEqual(exported.fieldSources, Object.fromEntries(Object.entries(pointers).map(([field, path]) =>
    [field, { sha256: pins.fixture, pointer: `/records/${path.replace('/', '/reply/')}` }])));
  assert.deepEqual(checked(run, undefined, 0), exported);

  // Replay expected bytes, not the exporter's own output fed back to itself.
  const replay = checked(run, { candidate: bibtex }, 0);
  assert.equal(replay.status, 'round-trip-preserved');
  assert.equal(replay.worklistSha256, pins.worklist);
  assert.equal(replay.selection.bibtexSha256, pins.bibtex);
  assert.deepEqual(replay.selection.keyMap, exported.selection.keyMap);
  assert.deepEqual(replay.fieldSources, exported.fieldSources);
  assert.deepEqual(replay.intake.unresolvedIdentities, conflict);
});

test('held versions, aliases, and unknown IDs cannot be selected instead of the kept source', t => {
  const run = harness(t);
  for (const id of ['held-doi', 'held-arxiv', 'mock-pmid', 'unknown']) {
    const report = checked(run, { id }, 1);
    assert.equal(report.status, 'selection-blocked');
    assert.deepEqual(report.intake.unresolvedIdentities, conflict);
    assert.equal(report.selection, undefined);
  }
  const bridged = fixture.replaceAll('10.99999/held-fold', '10.99999/toy-fold');
  const report = checked(run, { data: bridged, fixturePin: sha(bridged) }, 1);
  assert.equal(report.status, 'selection-blocked');
  assert.deepEqual(report.intake.unresolvedIdentities, [{ ...conflict[0],
    recordIds: ['mock-doi', 'mock-pmid', 'held-doi', 'held-arxiv'] }]);
  assert.equal(report.selection, undefined);
});

test('diagnoses brace and key errors separately and rejects a well-formed field change on replay', t => {
  const run = harness(t);
  const report = checked(run, { candidate: malformed, candidatePin: pins.malformed }, 1);
  assert.equal(report.status, 'round-trip-invalid');
  assert.deepEqual(report.intake.bibtexRepair.findings.map(row => row.code), ['duplicate-literal-key', 'malformed-braces']);
  assert.deepEqual(report.intake.unresolvedIdentities, conflict);
  assert.equal(report.selection, undefined);

  const changed = bibtex.replace('Toy Folds', 'Other Folds');
  const mismatch = checked(run, { candidate: changed, candidatePin: sha(changed) }, 1);
  assert.equal(mismatch.status, 'round-trip-mismatch');
  assert.equal(mismatch.selection.bibtex, undefined);
  assert.deepEqual(mismatch.intake.bibtexRepair.findings, []);
});

test('fails before export or replay for stale pins, invalid UTF-8, malformed JSON, duplicate keys, or oversized inputs', t => {
  const run = harness(t);
  const duplicate = fixture.replace('"title":', '"titl\\u0065":"duplicate","title":');
  const invalidUtf8 = Buffer.from([0xff]);
  for (const [args, error] of [
    [{ data: fixture + '\n' }, /Fixture SHA-256/],
    [{ candidate: bibtex + '\n' }, /BibTeX candidate SHA-256/],
    [{ data: invalidUtf8, fixturePin: sha(invalidUtf8) }, /valid UTF-8/],
    [{ candidate: invalidUtf8, candidatePin: sha(invalidUtf8) }, /valid UTF-8/],
    [{ data: '{', fixturePin: sha('{') }, /not valid JSON/],
    [{ data: duplicate, fixturePin: sha(duplicate) }, /duplicate JSON/],
    [{ data: Buffer.alloc(1024 * 1024 + 1) }, /up to 1 MiB/],
  ]) {
    const result = run(args);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.report, null);
    assert.match(result.stderr, error);
  }
});
