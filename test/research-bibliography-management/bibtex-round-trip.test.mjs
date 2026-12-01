import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-bibliography-management/scripts/export-reviewed-bibtex.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const provenance = (...names) => Object.fromEntries(['title', 'author', 'year', 'version', ...names]
  .map(name => [name, { sourceSha256: 'c'.repeat(64), locator: `Fixture field ${name}` }]));
const wind = {
  id: 'blueprint', title: 'Réglage of SVG {wind} — 風', year: 2024, version: 'édition 2',
  doi: 'https://doi.org/10.99999/Wind', pmid: '742619',
  bibtex: { type: 'article', key: 'Wind:24', authors: [{ family: 'Nuñez', given: 'Lu' }, { family: '水', given: '月' }],
    journal: 'Invented Cartography', volume: 'S2', number: '7', pages: 'L2–L8',
    provenance: provenance('journal', 'volume', 'number', 'pages', 'doi', 'pmid') },
};
const shadow = { ...wind, id: 'mirror', bibtex: { ...wind.bibtex, key: 'Mirror24' } };
const atlas = {
  id: 'sheet', title: String.raw`Atlas \ % # & _ $ ^ ~ {copy}`, year: 2025, version: 'draft A',
  bibtex: { type: 'misc', key: 'Sheet_25', authors: [{ family: 'Ionescu', given: 'Io' }], provenance: provenance() },
};
const worklist = (...records) => JSON.stringify({ schemaVersion: 1, records });
const source = worklist(wind, shadow, atlas);

function fixture(t, input = source) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-bibtex-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const work = join(dir, 'reviewed.json');
  const file = join(dir, 'returned.bib');
  writeFileSync(work, input);
  function run(mode, ...args) {
    const result = spawnSync(process.execPath, [script, mode, work, ...args], { timeout: 30000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(work), Buffer.from(input));
    return result;
  }
  function replay(candidate, pin = sha(input)) {
    writeFileSync(file, candidate);
    const result = run('round-trip', pin, file);
    assert.deepEqual(readFileSync(file), Buffer.from(candidate));
    return result;
  }
  function exportBibtex() {
    const { inputSha256, status } = receipt(run('check'), 0);
    assert.equal(inputSha256, sha(input));
    assert.equal(status, 'declared-export-ready');
    const result = run('export');
    assert.equal(result.status, 0, result.stderr.toString());
    return result.stdout.toString('utf8');
  }
  return { run, replay, exportBibtex };
}

function receipt(result, status) {
  assert.equal(result.status, status, result.stderr.toString());
  assert.equal(result.stderr.toString(), '');
  return JSON.parse(result.stdout);
}

function blocked(result, reason) {
  assert.equal(result.status, 1, result.stderr.toString());
  assert.equal(result.stdout.length, 0);
  assert.match(result.stderr.toString(), reason);
}

const title = String.raw`{Réglage of SVG \textbraceleft{}wind\textbraceright{} — 風}`.normalize('NFD');

test('replays the exact selected article/misc export with protected Unicode, literal escapes and retained source IDs', t => {
  const { replay, exportBibtex } = fixture(t);
  const exported = exportBibtex();
  for (const line of ['@article{Wind:24,', `  title = {${title}},`, '  author = {{Nuñez}, {Lu} and {水}, {月}},',
    '  year = {2024},', '  note = {Version: édition 2},', '  journal = {Invented Cartography},', '  volume = {S2},',
    '  number = {7},', '  pages = {L2–L8},', '  doi = {10.99999/wind},', '  pmid = {742619},', '@misc{Sheet_25,',
    String.raw`  title = {{Atlas \textbackslash{} \% \# \& \_ \$ \textasciicircum{} \textasciitilde{} \textbraceleft{}copy\textbraceright{}}},`]) {
    assert.ok(exported.split(/\r?\n/).includes(line), line);
  }
  assert.doesNotMatch(exported, /Mirror24/);
  const result = receipt(replay(exported), 0);
  assert.equal(result.status, 'round-trip-preserved');
  assert.equal(result.inputSha256, sha(source));
  assert.equal(result.bibtexSha256, sha(exported));
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.keyMap, [
    { keptId: 'blueprint', citationKey: 'Wind:24', sourceIds: ['blueprint', 'mirror'] },
    { keptId: 'sheet', citationKey: 'Sheet_25', sourceIds: ['sheet'] },
  ]);
  const [first, second] = exported.replaceAll('\r\n', '\n').trimEnd().split('\n\n');
  const reordered = `${second}\n\n${first}\n`
    .replace('  year = {2024},\n  note = {Version: édition 2},', '  note = {Version: édition 2},\n  year = {2024},')
    .replaceAll('\n', '\r\n');
  assert.equal(receipt(replay(reordered), 0).status, 'round-trip-preserved');
});

test('preserves explicitly sourced Unicode editors in both entry types and detects loss or reordering', t => {
  const editors = [{ family: 'Sá', given: 'Inês' }, { family: '林', given: '雪' }];
  const withEditors = row => ({ ...row, bibtex: { ...row.bibtex, editors,
    provenance: { ...row.bibtex.provenance, editor: provenance('editor').editor } } });
  const article = withEditors(wind);
  const misc = withEditors(atlas);
  const input = worklist(article, misc);
  const { replay, exportBibtex } = fixture(t, input);
  const bib = exportBibtex();
  const before = '{Sá}, {Inês} and {林}, {雪}';
  const line = `  editor = {${before}},`;
  assert.deepEqual(bib.split('\n\n').map(entry => entry.split('\n').filter(row => row.startsWith('  editor'))), [[line], [line]]);
  const result = receipt(replay(bib), 0);
  assert.equal(result.status, 'round-trip-preserved');
  assert.equal(result.inputSha256, sha(input));
  assert.equal(result.bibtexSha256, sha(bib));
  for (const after of ['{林}, {雪} and {Sá}, {Inês}', before.normalize('NFC')]) {
    assert.deepEqual(receipt(replay(bib.replace(before, after)), 1).findings, [
      { citationKey: 'Wind:24', field: 'editor', code: 'bibtex-field-changed', before, after },
    ]);
  }
  assert.deepEqual(receipt(replay(bib.replace(`${line}\n`, '')), 1).findings, [
    { citationKey: 'Wind:24', field: 'editor', code: 'bibtex-field-missing', before },
  ]);
  blocked(replay(bib.replace(line, `${line}\n${line}`)), /Duplicate BibTeX field editor/);
  const ambiguous = input.replace('"editors":', String.raw`"editors":[],"editors":`);
  blocked(fixture(t, ambiguous).replay(bib), /Duplicate JSON object key/);

  const conflict = fixture(t, worklist(wind, { ...article, id: 'editor-only-alias' }));
  assert.deepEqual(receipt(conflict.run('check'), 1).findings, [
    { recordIds: ['blueprint', 'editor-only-alias'], code: 'duplicate-metadata-conflict', field: 'editors' },
  ]);
  delete misc.bibtex.provenance.editor;
  const missing = fixture(t, worklist(misc));
  assert.deepEqual(receipt(missing.run('check'), 1).findings, [
    { recordIds: ['sheet'], code: 'field-provenance-missing', field: 'editor' },
  ]);
  blocked(missing.run('export'), /unresolved findings/);
  blocked(missing.replay(bib), /unresolved findings/);
  for (const invalid of [[], [{ family: '林' }], [{ family: '林', given: '雪', suffix: 'Jr.' }]]) {
    const invalidList = fixture(t, worklist({ ...article, bibtex: { ...article.bibtex, editors: invalid } }));
    assert.deepEqual(receipt(invalidList.run('check'), 1).findings, [
      { recordIds: ['blueprint'], code: 'invalid-field', field: 'editor' },
    ]);
  }
  const unsupported = fixture(t, worklist({ ...article, bibtex: { ...article.bibtex, publisher: 'Synthetic Press' } }));
  assert.deepEqual(receipt(unsupported.run('check'), 1).findings, [
    { recordIds: ['blueprint'], code: 'unsupported-entry-field' },
  ]);
  blocked(unsupported.run('export'), /unresolved findings/);
});

test('reports dropped and wrong versions separately with the checked value', t => {
  const { replay, exportBibtex } = fixture(t);
  const bib = exportBibtex();
  const missing = receipt(replay(bib.replace(/^  note = \{Version: édition 2\},\r?\n/m, '')), 1);
  assert.equal(missing.status, 'round-trip-mismatch');
  assert.deepEqual(missing.findings, [{ citationKey: 'Wind:24', field: 'version', code: 'bibtex-field-missing', before: 'édition 2' }]);
  const wrong = bib.replace('Version: édition 2', 'Version: édition 1');
  assert.deepEqual(receipt(replay(wrong), 1).findings, [
    { citationKey: 'Wind:24', field: 'version', code: 'bibtex-field-changed', before: 'édition 2', after: 'édition 1' },
  ]);
});

test('diagnoses lost case protection, altered Unicode and authors, missing pages, added fields and changed keys', t => {
  const { replay, exportBibtex } = fixture(t);
  const bib = exportBibtex();
  const bare = bib.replace(`title = {${title}},`, `title = {${title.slice(1, -1)}},`);
  assert.deepEqual(receipt(replay(bare), 1).findings, [
    { citationKey: 'Wind:24', field: 'title', code: 'bibtex-field-changed', before: title, after: title.slice(1, -1) },
  ]);
  const changed = bib.normalize('NFC').replace('of SVG', 'of Svg')
    .replace('{Nuñez}, {Lu} and {水}, {月}', '{水}, {月} and {Nuñez}, {Lu}')
    .replace(/^  pages = .*\r?\n/m, '').replace('Sheet_25', 'sheet_25');
  assert.deepEqual(receipt(replay(changed), 1).findings, [
    { citationKey: 'Wind:24', field: 'title', code: 'bibtex-field-changed', before: title, after: title.normalize('NFC').replace('of SVG', 'of Svg') },
    { citationKey: 'Wind:24', field: 'author', code: 'bibtex-field-changed', before: '{Nuñez}, {Lu} and {水}, {月}', after: '{水}, {月} and {Nuñez}, {Lu}' },
    { citationKey: 'Wind:24', field: 'pages', code: 'bibtex-field-missing', before: 'L2–L8' },
    { citationKey: 'Sheet_25', code: 'bibtex-record-missing' },
    { citationKey: 'sheet_25', code: 'bibtex-record-unexpected' },
  ]);
  const added = bib.replace('  year = {2025},', '  journal = {Unreviewed},\n  year = {2025},');
  assert.deepEqual(receipt(replay(added), 1).findings, [
    { citationKey: 'Sheet_25', field: 'journal', code: 'bibtex-field-unexpected', after: 'Unreviewed' },
  ]);
  assert.deepEqual(receipt(replay(bib.replace(/^  year = \{2024\},\r?\n/m, '')), 1).findings, [
    { citationKey: 'Wind:24', field: 'year', code: 'bibtex-field-missing', before: '2024' },
  ]);
  const changedIdentity = bib.replace('@article{Wind:24', '@misc{Wind:24').replace('10.99999/wind}', '10.99999/windnew}');
  assert.deepEqual(receipt(replay(changedIdentity), 1).findings, [
    { citationKey: 'Wind:24', field: 'type', code: 'bibtex-field-changed', before: 'article', after: 'misc' },
    { citationKey: 'Wind:24', field: 'doi', code: 'bibtex-field-changed', before: '10.99999/wind', after: '10.99999/windnew' },
  ]);
});

test('refuses unsupported values and structure and distinguishes malformed braces from duplicate keys', t => {
  const { replay, exportBibtex } = fixture(t);
  const bib = exportBibtex();
  blocked(replay(bib.replace('title = {{', 'title = {{{')), /Malformed or unsupported BibTeX value for title/);
  blocked(replay(bib.replace('Sheet_25', 'wind:24')), /Duplicate BibTeX citation key/);
  blocked(replay(bib.replace('Sheet_25', 'Wind:24')), /Duplicate BibTeX citation key/);
  blocked(replay(bib.replace('  year = {2024},', '  year = {2024},\n  year = {2025},')), /Duplicate BibTeX field year/);
  blocked(replay(bib.replace('  year = {2024},', '  publisher = {Synthetic Press},\n  year = {2024},')), /Unsupported BibTeX field publisher/);
  blocked(replay(bib.replace('Version: édition 2', 'Unmapped note')), /unsupported BibTeX value for note/);
  blocked(replay(bib.replace('of SVG', String.raw`of \unknown{SVG}`)), /unsupported BibTeX value for title/);
  blocked(replay(bib.replace('  year = {2024},', '  year = publicationYear,')), /single braced field/);
  blocked(replay(`@string{publicationYear = "2024"}\n${bib}`), /article or misc entry header/);
  blocked(replay(bib.trimEnd().slice(0, -1)), /Unterminated BibTeX entry/);
});

test('refuses stale pins, duplicate JSON keys and a conflicting identity without emitting resolved keys', t => {
  const { replay, exportBibtex } = fixture(t);
  const bib = exportBibtex();
  blocked(fixture(t, `${source}\n`).replay(bib, sha(source)), /differ from the reviewed SHA-256/);
  const duplicateJson = source.replace('"version":"édition 2"', String.raw`"version":"draft B","version":"édition 2"`);
  blocked(fixture(t, duplicateJson).replay(bib), /Duplicate JSON object key/);
  const variant = { ...shadow, id: 'other-edition', doi: '10.99999/WindNew', version: 'édition 3' };
  const conflict = fixture(t, worklist(wind, shadow, variant, atlas));
  assert.deepEqual(receipt(conflict.run('check'), 1).findings[0], {
    recordIds: ['blueprint', 'mirror', 'other-edition'], code: 'identity-unresolved',
    reasons: ['conflicting-doi', 'different-or-unverified-version'],
  });
  blocked(conflict.run('export'), /unresolved findings/);
  blocked(conflict.replay(bib), /unresolved findings/);
  const conflictingPages = fixture(t, worklist(wind, { ...shadow, bibtex: { ...shadow.bibtex, pages: 'L2–L9' } }, atlas));
  assert.deepEqual(receipt(conflictingPages.run('check'), 1).findings, [
    { recordIds: ['blueprint', 'mirror'], code: 'duplicate-metadata-conflict', field: 'pages' },
  ]);
  blocked(conflictingPages.replay(bib), /unresolved findings/);
});

test('held DOI-only and PMID-only rows retain separate identities until explicit evidence joins them', t => {
  const doiOnly = { ...wind, bibtex: { ...wind.bibtex, provenance: provenance('journal', 'volume', 'number', 'pages', 'doi') } };
  delete doiOnly.pmid;
  const pmidOnly = { ...shadow, bibtex: { ...shadow.bibtex, provenance: provenance('journal', 'volume', 'number', 'pages', 'pmid') } };
  delete pmidOnly.doi;
  const input = worklist(doiOnly, pmidOnly);
  const stable = fixture(t, input);
  const exported = stable.exportBibtex();
  assert.match(exported, /@article\{Wind:24,/);
  assert.match(exported, /@article\{Mirror24,/);
  assert.match(exported, /\\textbraceleft\{\}wind\\textbraceright\{\}/);
  assert.deepEqual(receipt(stable.replay(exported), 0).keyMap.map(row => row.sourceIds), [['blueprint'], ['mirror']]);
  const inconsistentBridge = { ...wind, id: 'cross-version-link', version: 'édition 3' };
  const conflicted = fixture(t, worklist(doiOnly, pmidOnly, inconsistentBridge));
  const blockedReceipt = receipt(conflicted.run('check'), 1);
  assert.equal(blockedReceipt.findings[0].code, 'identity-unresolved');
  assert.deepEqual(blockedReceipt.findings[0].recordIds, ['blueprint', 'mirror', 'cross-version-link']);
  blocked(conflicted.run('export'), /unresolved findings/);
});

test('bounds candidate reads and requires valid UTF-8, regular local files and at most 512 entries', t => {
  const { run, replay, exportBibtex } = fixture(t);
  const bib = exportBibtex();
  blocked(replay(Buffer.concat([Buffer.from(bib), Buffer.from([0xff])])), /not valid UTF-8/);
  blocked(replay(Buffer.alloc(20 * 1024 * 1024 + 1)), /up to 20 MiB/);
  blocked(replay(Array.from({ length: 513 }, (_, i) => `@misc{Key${i},\n}\n`).join('')), /more than 512 records/);
  blocked(run('round-trip', sha(source), tmpdir()), /regular local BibTeX file/);
});
