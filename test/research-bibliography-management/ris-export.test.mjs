import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = name => fileURLToPath(new URL(`../../skills/research-bibliography-management/scripts/export-reviewed-${name}.mjs`, import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const worklist = (...records) => JSON.stringify({ schemaVersion: 1, records });
const provenance = (...fields) => Object.fromEntries(['title', 'year', 'version', 'author', ...fields]
  .map(field => [field, { sourceSha256: 'a'.repeat(64), locator: `Fixture ${field}` }]));

const article = {
  id: 'article-index', title: 'Étude {A&B} — 測定', year: 2025, version: 'révision 2', doi: 'DOI: 10.99999/Draft', pmid: '12345',
  bibtex: { key: 'Study:2025', type: 'article', authors: [{ family: 'García', given: 'Ana' }, { family: '王', given: '小明' }],
    journal: 'Revue de mesure', volume: 'Ⅲ', number: 'S1', pages: 'S3--S8',
    provenance: provenance('journal', 'volume', 'number', 'pages', 'doi', 'pmid') },
};
const duplicate = { ...article, id: 'secondary-index' };
const misc = { id: 'misc-index', title: 'Cuaderno de medición', year: 2024, version: 'v1',
  bibtex: { key: 'Notebook_2024', type: 'misc', authors: [{ family: 'Sá', given: 'Inês' }], provenance: provenance() } };

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-ris-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'worklist.json');
  return (format, mode, bytes, ...args) => {
    writeFileSync(path, bytes);
    const result = spawnSync(process.execPath, [script(format), mode, path, ...args], { encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(path), Buffer.from(bytes));
    return result;
  };
}

function report(result, status) {
  assert.equal(result.status, status, result.stderr);
  return JSON.parse(result.stdout);
}

function blocked(result, diagnostic) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  if (diagnostic) assert.match(result.stderr, diagnostic);
}

test('exports deterministic UTF-8 article/misc RIS with the exact checked BibTeX key map and supplied fields', t => {
  const run = fixture(t);
  const bytes = Buffer.from(worklist(article, duplicate, misc));
  const bib = report(run('bibtex', 'check', bytes), 0);
  const ris = report(run('ris', 'check', bytes), 0);
  assert.equal(ris.inputSha256, hash(bytes));
  assert.equal(ris.inputSha256, bib.inputSha256);
  assert.equal(ris.status, 'declared-export-ready');
  assert.deepEqual(ris.findings, []);
  assert.deepEqual(ris.keyMap, bib.keyMap);
  assert.deepEqual(ris.keyMap, [
    { keptId: 'article-index', citationKey: 'Study:2025', sourceIds: ['article-index', 'secondary-index'] },
    { keptId: 'misc-index', citationKey: 'Notebook_2024', sourceIds: ['misc-index'] },
  ]);
  const result = run('ris', 'export', bytes, ris.inputSha256);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, [
    'TY  - JOUR', 'ID  - Study:2025', 'TI  - Étude {A&B} — 測定', 'AU  - García, Ana', 'AU  - 王, 小明',
    'PY  - 2025', 'N1  - Version: révision 2', 'JO  - Revue de mesure', 'VL  - Ⅲ', 'IS  - S1',
    'SP  - S3', 'EP  - S8', 'N1  - Supplied pages: S3--S8', 'DO  - 10.99999/draft', 'AN  - PMID: 12345', 'ER  - ', '',
    'TY  - GEN', 'ID  - Notebook_2024', 'TI  - Cuaderno de medición', 'AU  - Sá, Inês', 'PY  - 2024',
    'N1  - Version: v1', 'ER  - ', '',
  ].join('\r\n'));
  assert.equal(run('ris', 'export', bytes, ris.inputSha256).stdout, result.stdout);
});

test('passes through exact BibTeX findings and blocks all export for unresolved identity, missing provenance, or bad keys', t => {
  const run = fixture(t);
  const missing = structuredClone(article);
  delete missing.bibtex.provenance.pages;
  const cases = [
    [[article, { ...duplicate, version: 'v3' }], 'identity-unresolved'],
    [[missing], 'field-provenance-missing'],
    [[{ ...article, bibtex: { ...article.bibtex, key: 'bad key' } }], 'citation-key-missing-or-invalid'],
    [[article, { ...misc, bibtex: { ...misc.bibtex, key: 'study:2025' } }], 'citation-key-collision'],
    [[{ ...article, title: 'Line one\nER  - ' }], 'title-or-version-unverified'],
  ];
  for (const [records, code] of cases) {
    const bytes = worklist(...records);
    const ris = report(run('ris', 'check', bytes), 1);
    const bib = report(run('bibtex', 'check', bytes), 1);
    assert.equal(ris.status, 'not-ready');
    assert.deepEqual(ris.findings, bib.findings);
    assert.ok(ris.findings.some(finding => finding.code === code), code);
    blocked(run('ris', 'export', bytes, ris.inputSha256));
  }
});

test('reports ambiguous RIS values without guessing or exporting even the eligible record', t => {
  const run = fixture(t);
  const ambiguous = structuredClone(article);
  ambiguous.bibtex.pages = '12, 14–17';
  ambiguous.bibtex.authors[0].given = 'Ana, Jr.';
  const bytes = worklist(misc, ambiguous);
  report(run('bibtex', 'check', bytes), 0);
  const check = report(run('ris', 'check', bytes), 1);
  assert.equal(check.status, 'not-ready');
  assert.deepEqual(check.findings, ['author', 'pages'].map(field => ({
    recordIds: ['article-index'], code: 'ris-field-unrepresentable', field,
  })));
  blocked(run('ris', 'export', bytes, check.inputSha256));
});

test('requires the exact reviewed bytes, rejects escaped duplicate JSON keys and malformed UTF-8', t => {
  const run = fixture(t);
  const bytes = worklist(misc);
  const check = report(run('ris', 'check', bytes), 0);
  blocked(run('ris', 'export', bytes), /REVIEWED_SHA256/);
  blocked(run('ris', 'export', `${bytes}\n`, check.inputSha256), /differ from the reviewed/);
  blocked(run('ris', 'export', worklist({ ...misc, title: 'Other valid title' }), check.inputSha256), /differ from the reviewed/);
  const repeated = bytes.replace('"key":', String.raw`"key":"ShadowKey","key":`);
  blocked(run('ris', 'check', repeated), /Duplicate JSON/);
  blocked(run('ris', 'export', repeated, hash(repeated)), /Duplicate JSON/);
  blocked(run('ris', 'check', Buffer.concat([Buffer.from(bytes), Buffer.from([0xff])])));
});
