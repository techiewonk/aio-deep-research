import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-bibliography-management/scripts/export-reviewed-bibtex.mjs', import.meta.url));
const evidence = { sourceSha256: 'a'.repeat(64), locator: 'Synthetic publication metadata' };
const record = { id: 'first-index', title: String.raw`Étude of RNA & A{B and \input{hidden}`, year: 2025, version: 'v1', doi: 'DOI: 10.99999/Trial',
  bibtex: { key: 'Study2025', type: 'article', authors: [{ family: 'García', given: 'Ana' }], journal: 'Synthetic Journal',
    provenance: Object.fromEntries(['title', 'year', 'version', 'author', 'journal', 'doi'].map(field => [field, evidence])) } };
const duplicate = { ...record, id: 'second-index' };
function run(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-bibtex-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'bibliography.json');
  return (mode, records) => {
    const input = JSON.stringify({ schemaVersion: 1, records });
    writeFileSync(file, input);
    const result = spawnSync(process.execPath, [script, mode, file], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, inputSha256: createHash('sha256').update(input).digest('hex') };
  };
}

test('renders one exact-identity record with provenance, stable key map, protected case and literal text', t => {
  const runMode = run(t);
  const check = runMode('check', [record, duplicate]);
  assert.equal(check.status, 0, check.stderr);
  const receipt = JSON.parse(check.stdout);
  assert.equal(receipt.inputSha256, check.inputSha256);
  assert.deepEqual(receipt.keyMap, [{ keptId: 'first-index', citationKey: 'Study2025', sourceIds: ['first-index', 'second-index'] }]);
  const bib = runMode('export', [record, duplicate]);
  assert.equal(bib.status, 0, bib.stderr);
  assert.equal(bib.stdout, runMode('export', [record, duplicate]).stdout);
  assert.equal((bib.stdout.match(/@article/g) ?? []).length, 1);
  assert.match(bib.stdout, /title = \{\{Étude of RNA \\& A\\textbraceleft\{\}B/);
  assert.doesNotMatch(bib.stdout, /\\input\b|pages\s*=/);
  assert.match(bib.stdout, /Version: v1/);
});

test('competing versions, missing provenance and key collisions block export without emitting a partial bibliography', t => {
  const runMode = run(t);
  const variant = { ...duplicate, version: 'v2', bibtex: { ...record.bibtex, key: 'StudyVersion2' } };
  const check = runMode('check', [record, variant]);
  assert.equal(check.status, 1);
  const report = JSON.parse(check.stdout);
  assert.equal(report.findings[0].code, 'identity-unresolved');
  assert.deepEqual(report.findings[0].recordIds, ['first-index', 'second-index']);
  assert.equal(runMode('export', [record, variant]).stdout, '');
  const missing = structuredClone(record);
  delete missing.bibtex.provenance.journal;
  assert.deepEqual(JSON.parse(runMode('check', [missing]).stdout).findings[0],
    { recordIds: ['first-index'], code: 'field-provenance-missing', field: 'journal' });
  const collision = { ...duplicate, doi: '10.99999/Other', bibtex: { ...record.bibtex, key: 'study2025' } };
  assert.equal(JSON.parse(runMode('check', [record, collision]).stdout).findings.at(-1).code, 'citation-key-collision');
  assert.equal(JSON.parse(runMode('check', [record, { ...duplicate, title: 'Different title' }]).stdout).findings[0].code,
    'duplicate-metadata-conflict');
});
