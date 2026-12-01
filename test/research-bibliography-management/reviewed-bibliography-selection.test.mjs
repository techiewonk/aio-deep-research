import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = name => fileURLToPath(new URL(`../../skills/research-bibliography-management/scripts/${name}.mjs`, import.meta.url));
const selection = script('check-reviewed-bibliography-selection');
const strict = script('export-reviewed-bibtex');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = records => JSON.stringify({ schemaVersion: 1, records });
const entry = (id, key, title, { journal = true, doi } = {}) => ({
  id, title, year: 2073, version: 'fictional revision', ...(doi ? { doi } : {}),
  bibtex: { type: 'article', key, authors: [{ family: 'Shalewick', given: 'Arin' }],
    ...(journal ? { journal: 'Imaginary Journal of Cardboard Geography' } : {}),
    provenance: Object.fromEntries(['title', 'author', 'year', 'version', ...(journal ? ['journal'] : []), ...(doi ? ['doi'] : [])]
      .map(field => [field, { sourceSha256: sha(`synthetic ${id} ${field}`), locator: `Fictional field: ${field}` }])),
  },
});
const chosen = entry('src-paperfold.1', 'PaperFold:73', 'Échos of LiDAR in Paper Folds');
const missing = entry('src-no-journal', 'NoJournal:73', 'Unfinished Paper Valley', { journal: false });
const collisionA = entry('src-repeat-a', 'PaperTwice:73', 'First Folding Ridge');
const collisionB = entry('src-repeat-b', 'PaperTwice:73', 'Second Folding Ridge');
const unselected = entry('src-spare', 'PaperSpare:73', 'Unused Paper Shore');
const batch = encode([chosen, missing, collisionA, collisionB, unselected]);
const selectedMap = [{ keptId: chosen.id, citationKey: chosen.bibtex.key, sourceIds: [chosen.id] }];
const expectedFindings = [
  { recordIds: [missing.id], code: 'journal-metadata-missing-or-invalid', field: 'journal' },
  { recordIds: [collisionA.id, collisionB.id], code: 'citation-key-collision', field: 'key' },
];

function fixture(t, input = batch) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-reviewed-selection-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'batch.json');
  const candidate = join(dir, 'return.bib');
  writeFileSync(file, input);
  function run(scriptPath, mode, ...args) {
    const result = spawnSync(process.execPath, [scriptPath, mode, file, ...args], { encoding: 'utf8', timeout: 30000 });
    if (result.error) throw result.error;
    assert.equal(readFileSync(file, 'utf8'), input);
    return result;
  }
  const select = (mode, ids, pin = sha(input)) => run(selection, mode, pin, ...ids);
  function replay(bibtex, ids = [chosen.id], candidatePin = sha(bibtex)) {
    writeFileSync(candidate, bibtex);
    const result = run(selection, 'round-trip', sha(input), candidate, candidatePin, ...ids);
    assert.equal(readFileSync(candidate, 'utf8'), bibtex);
    return result;
  }
  const exportOne = () => receipt(select('export', [chosen.id]), 0);
  return { select, replay, exportOne, defaultRun: mode => run(strict, mode) };
}

function receipt(result, code) {
  assert.equal(result.status, code, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function fatal(result, pattern) {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, pattern);
}

test('audits a frozen full batch while leaving the default all-or-nothing exporter unchanged', t => {
  const { defaultRun, select } = fixture(t);
  assert.equal(receipt(defaultRun('check'), 1).status, 'not-ready');
  const strictExport = defaultRun('export');
  assert.equal(strictExport.status, 1);
  assert.equal(strictExport.stdout, '');
  const report = receipt(select('check', [chosen.id]), 0);
  assert.equal(report.status, 'selection-export-ready');
  assert.equal(report.inputSha256, sha(batch));
  assert.equal(report.subsetSha256, sha(encode([chosen])));
  assert.deepEqual(report.selectedSourceIds, [chosen.id]);
  assert.deepEqual(report.findings, expectedFindings);
  assert.deepEqual(report.entries, [
    { sourceId: chosen.id, selected: true, eligible: true },
    ...[missing, collisionA, collisionB].map(({ id }) => ({ sourceId: id, selected: false, eligible: false })),
    { sourceId: unselected.id, selected: false, eligible: true },
  ]);
  assert.deepEqual(report.keyMap, selectedMap);
  assert.ok(!Object.hasOwn(report, 'bibtex'));
});

test('exports and round-trips only the explicit eligible selection with its exact ID and protected title', t => {
  const { exportOne, replay } = fixture(t);
  const out = exportOne();
  assert.equal(out.status, 'selection-exported');
  assert.deepEqual(out.keyMap, selectedMap);
  assert.deepEqual(out.findings, expectedFindings);
  assert.equal(out.bibtexSha256, sha(out.bibtex));
  assert.deepEqual(out.bibtex.match(/^@.+$/gm), ['@article{PaperFold:73,']);
  assert.match(out.bibtex, /^  title = \{\{Échos of LiDAR in Paper Folds\}\},$/m);
  for (const row of [missing, collisionA, collisionB, unselected]) assert.ok(!out.bibtex.includes(row.bibtex.key));
  const result = receipt(replay(out.bibtex), 0);
  assert.equal(result.status, 'round-trip-preserved');
  assert.equal(result.inputSha256, out.inputSha256);
  assert.equal(result.subsetSha256, out.subsetSha256);
  assert.equal(result.bibtexSha256, out.bibtexSha256);
  assert.deepEqual(result.keyMap, selectedMap);
  assert.deepEqual(result.findings, expectedFindings);
  assert.deepEqual(result.roundTripFindings, []);
});

test('rejects missing, unknown, duplicate, or ineligible selection instead of pruning it', t => {
  const { select } = fixture(t);
  fatal(select('export', []), /Usage:/);
  for (const [id, code] of [[missing.id, 'selected-entry-ineligible'], [collisionA.id, 'selected-entry-ineligible'],
    [collisionB.id, 'selected-entry-ineligible'], ['SRC-PAPERFOLD.1', 'selection-id-unknown'], [chosen.id, 'selection-id-repeated']]) {
    const report = receipt(select('export', [chosen.id, id]), 1);
    assert.equal(report.status, 'selection-blocked');
    assert.deepEqual(report.findings, expectedFindings);
    assert.deepEqual(report.selectionFindings, [{ code, recordIds: [id] }]);
    assert.deepEqual(report.keyMap, []);
    assert.ok(!Object.hasOwn(report, 'bibtex'));
  }
});

test('fails for stale pins and ambiguous full batch structure before filtering', t => {
  const { select, exportOne, replay } = fixture(t);
  fatal(select('export', [chosen.id], sha(batch + '\n')), /Batch does not match its SHA-256 pin/);
  const out = exportOne();
  fatal(replay(out.bibtex, [chosen.id], sha(out.bibtex + '\n')), /BibTeX file does not match its SHA-256 pin/);
  const ambiguous = fixture(t, batch.replace('"journal":"Imaginary Journal of Cardboard Geography"',
    '"journal":"Hidden value","journal":"Imaginary Journal of Cardboard Geography"'));
  fatal(ambiguous.select('export', [chosen.id]), /worklist structure is invalid/);
  const repeatedId = fixture(t, encode([chosen, { ...unselected, id: chosen.id }]));
  fatal(repeatedId.select('export', [chosen.id]), /identity or worklist structure is invalid/);
});

test('diagnoses metadata and case-folded key reuse even for a row default identity reconciliation would merge', t => {
  const doi = '10.99999/fictional-paper-fold';
  const first = entry('src-identity-first', 'SharedKey', 'Imaginary Duplicated Papers', { doi });
  const shadow = entry('src-identity-shadow', 'sharedkey', first.title, { doi, journal: false });
  const { select, exportOne } = fixture(t, encode([first, shadow, chosen]));
  const out = exportOne();
  assert.deepEqual(out.keyMap, selectedMap);
  assert.deepEqual(out.findings, [
    { code: 'identity-merge-forbidden', recordIds: [first.id, shadow.id] },
    { code: 'journal-metadata-missing-or-invalid', field: 'journal', recordIds: [shadow.id] },
    { code: 'citation-key-collision', field: 'key', recordIds: [first.id, shadow.id] },
  ]);
  for (const id of [first.id, shadow.id]) {
    const blocked = receipt(select('export', [id]), 1);
    assert.deepEqual(blocked.selectionFindings, [{ code: 'selected-entry-ineligible', recordIds: [id] }]);
    assert.ok(!Object.hasOwn(blocked, 'bibtex'));
  }
});

test('replay detects lost title protection, changed case, added entries, and duplicate BibTeX keys', t => {
  const { exportOne, replay, select } = fixture(t);
  const { bibtex } = exportOne();
  for (const candidate of [bibtex.replace('{{Échos of LiDAR in Paper Folds}}', '{Échos of LiDAR in Paper Folds}'),
    bibtex.replace('LiDAR', 'lidar')]) {
    const changed = receipt(replay(candidate), 1);
    assert.equal(changed.status, 'round-trip-mismatch');
    assert.deepEqual(changed.roundTripFindings.map(({ code, field }) => [code, field]), [['bibtex-field-changed', 'title']]);
  }
  const spare = receipt(select('export', [unselected.id]), 0).bibtex;
  const extra = receipt(replay(`${bibtex}\n${spare}`), 1);
  assert.deepEqual(extra.roundTripFindings, [{ citationKey: unselected.bibtex.key, code: 'bibtex-record-unexpected' }]);
  const invalid = receipt(replay(`${bibtex}\n${bibtex}`), 1);
  assert.equal(invalid.status, 'round-trip-invalid');
  assert.deepEqual(invalid.findings, expectedFindings);
});

test('rejects a batch beyond the row limit instead of prefiltering it to fit', t => {
  const rows = [chosen, ...Array.from({ length: 64 }, (_, i) => entry(`src-invented-${i}`, `Invented${i}`, `Invented entry ${i}`))];
  const { select } = fixture(t, encode(rows));
  fatal(select('export', [chosen.id]), /Expected a version 1 bibliography worklist with 1–64 records/);
});

test('keeps multiple selected source mappings one-to-one in frozen batch order', t => {
  const { select, replay } = fixture(t);
  const ids = [unselected.id, chosen.id];
  const out = receipt(select('export', ids), 0);
  assert.deepEqual(out.selectedSourceIds, ids);
  assert.deepEqual(out.keyMap.map(row => row.sourceIds), [[chosen.id], [unselected.id]]);
  assert.deepEqual(out.bibtex.match(/^@.+$/gm), ['@article{PaperFold:73,', '@article{PaperSpare:73,']);
  assert.deepEqual(receipt(replay(out.bibtex, ids), 0).keyMap, out.keyMap);
});
