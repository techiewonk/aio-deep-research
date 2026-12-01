import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-bibliography-management/scripts/export-reviewed-ris.mjs', import.meta.url));
const bibtexScript = fileURLToPath(new URL('../../skills/research-bibliography-management/scripts/export-reviewed-bibtex.mjs', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const provenance = (...fields) => Object.fromEntries(['title', 'year', 'version', 'author', ...fields]
  .map(field => [field, { sourceSha256: 'b'.repeat(64), locator: `Synthetic ${field}` }]));
const article = {
  id: 'paper', title: 'Café {AX} — 星', year: 2023, version: 'rév. β', doi: 'doi:10.99999/Test', pmid: '54321',
  bibtex: { key: 'Axis:2023', type: 'article', authors: [{ family: 'Żuk', given: 'Ewa' }, { family: '李', given: '明' }],
    journal: 'Études fictives', volume: 'Ⅱ', number: 'N2', pages: 'A2–A7',
    provenance: provenance('journal', 'volume', 'number', 'pages', 'doi', 'pmid') },
};
const misc = {
  id: 'notebook', title: 'Mémento', year: 2022, version: '版 1',
  bibtex: { key: 'Memo_1', type: 'misc', authors: [{ family: 'Ivić', given: 'Ana' }], provenance: provenance() },
};
const worklist = (...records) => JSON.stringify({ schemaVersion: 1, records });
const bytes = worklist(article, { ...article, id: 'paper-alias' }, misc);

function fixture(t, source = bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-ris-round-trip-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const work = join(dir, 'bibliography.json');
  const ris = join(dir, 'returned.ris');
  writeFileSync(work, source);
  function command(exporter, mode, ...args) {
    const result = spawnSync(process.execPath, [exporter, mode, work, ...args], { timeout: 30000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(work), Buffer.from(source));
    return result;
  }
  const run = (...args) => command(script, ...args);
  function roundTrip(candidate, digest = sha256(source), exporter = script, path = ris) {
    writeFileSync(path, candidate);
    const result = command(exporter, 'round-trip', digest, path);
    assert.deepEqual(readFileSync(path), Buffer.from(candidate));
    return result;
  }
  function exportRis() {
    const check = receipt(run('check'), 0);
    assert.equal(check.inputSha256, sha256(source));
    const exported = run('export', check.inputSha256);
    assert.equal(exported.status, 0, exported.stderr.toString());
    return exported.stdout;
  }
  return { run, roundTrip, exportRis, command, bib: join(dir, 'returned.bib') };
}

function receipt(result, status) {
  assert.equal(result.status, status, result.stderr.toString());
  assert.equal(result.stderr.toString(), '');
  return JSON.parse(result.stdout);
}

function blocked(result, diagnostic) {
  assert.equal(result.status, 1, result.stderr.toString());
  assert.equal(result.stdout.toString(), '');
  assert.match(result.stderr.toString(), diagnostic);
}

test('exact checked article/misc export round-trips with literal Unicode and the reviewed key map', t => {
  const { exportRis, roundTrip } = fixture(t);
  const ris = exportRis();
  const text = ris.toString();
  for (const line of ['TY  - JOUR', 'ID  - Axis:2023', `TI  - ${article.title}`, 'AU  - Żuk, Ewa', 'AU  - 李, 明',
    'PY  - 2023', 'N1  - Version: rév. β', 'JO  - Études fictives', 'VL  - Ⅱ', 'IS  - N2', 'SP  - A2', 'EP  - A7',
    'N1  - Supplied pages: A2–A7', 'DO  - 10.99999/test', 'AN  - PMID: 54321', 'TY  - GEN', 'ID  - Memo_1']) {
    assert.ok(text.split('\r\n').includes(line), line);
  }
  const result = receipt(roundTrip(ris), 0);
  assert.equal(result.status, 'round-trip-preserved');
  assert.equal(result.inputSha256, sha256(bytes));
  assert.equal(result.risSha256, sha256(ris));
  assert.deepEqual(result.keyMap, [
    { keptId: 'paper', citationKey: 'Axis:2023', sourceIds: ['paper', 'paper-alias'] },
    { keptId: 'notebook', citationKey: 'Memo_1', sourceIds: ['notebook'] },
  ]);
  assert.deepEqual(result.findings, []);
  // Changes in record order, singleton tag order or line endings are not field losses.
  const [first, second] = text.replaceAll('\r\n', '\n').split('\n\n');
  const reordered = `${second}\n${first}\n`.replace('PY  - 2023\nN1  - Version: rév. β', 'N1  - Version: rév. β\nPY  - 2023');
  assert.equal(receipt(roundTrip(reordered), 0).status, 'round-trip-preserved');
});

test('hands off exact BibTeX and RIS bytes against one reviewed canonical worklist', t => {
  const paper = { ...article, bibtex: { ...article.bibtex, editors: [{ family: 'Sá', given: 'Inês' }],
    provenance: { ...article.bibtex.provenance, ...provenance('editor') } } };
  const source = worklist(paper, { ...paper, id: 'paper-alias' }, misc);
  const { run, command, bib, roundTrip } = fixture(t, source);
  const check = receipt(command(bibtexScript, 'check'), 0);
  const pin = check.inputSha256;
  assert.equal(pin, sha256(source));
  const risCheck = receipt(run('check'), 0);
  assert.deepEqual(risCheck.keyMap, check.keyMap);
  assert.equal(risCheck.inputSha256, pin);
  assert.equal(risCheck.status, check.status);
  assert.equal(check.status, 'declared-export-ready');
  const bibDraft = command(bibtexScript, 'export');
  const risDraft = run('export', pin);
  const replayBibtex = candidate => roundTrip(candidate, pin, bibtexScript, bib);
  const replayRis = candidate => roundTrip(candidate, pin);
  const keyMap = [
    { keptId: 'paper', citationKey: 'Axis:2023', sourceIds: ['paper', 'paper-alias'] },
    { keptId: 'notebook', citationKey: 'Memo_1', sourceIds: ['notebook'] },
  ];
  for (const [draft, replay, digestField] of [[bibDraft, replayBibtex, 'bibtexSha256'], [risDraft, replayRis, 'risSha256']]) {
    assert.equal(draft.status, 0, draft.stderr.toString());
    const checked = receipt(replay(draft.stdout), 0);
    assert.equal(checked.status, 'round-trip-preserved');
    assert.equal(checked.inputSha256, pin);
    assert.equal(checked[digestField], sha256(draft.stdout));
    assert.deepEqual(checked.keyMap, keyMap);
    assert.deepEqual(checked.findings, []);
  }

  const bibText = bibDraft.stdout.toString('utf8');
  const risText = risDraft.stdout.toString('utf8');
  const escapedTitle = String.raw`{Café \textbraceleft{}AX\textbraceright{} — 星}`;
  const bareTitle = '{Café AX — 星}';
  const changedBibtex = bibText.replace(escapedTitle, bareTitle).replace('  pages = {A2–A7},\n', '');
  const changedRis = risText.replace(`TI  - ${paper.title}`, 'TI  - Café AX — 星')
    .replace('SP  - A2\r\nEP  - A7\r\nN1  - Supplied pages: A2–A7\r\n', '');
  const bibMismatch = receipt(replayBibtex(changedBibtex), 1);
  const risMismatch = receipt(replayRis(changedRis), 1);
  assert.deepEqual(bibMismatch.findings, [
    { citationKey: 'Axis:2023', field: 'title', code: 'bibtex-field-changed', before: escapedTitle, after: bareTitle },
    { citationKey: 'Axis:2023', field: 'pages', code: 'bibtex-field-missing', before: 'A2–A7' },
  ]);
  assert.deepEqual(risMismatch.findings, [
    { citationKey: 'Axis:2023', field: 'TI', code: 'ris-field-changed', before: [paper.title], after: ['Café AX — 星'] },
    { citationKey: 'Axis:2023', field: 'SP', code: 'ris-field-missing', before: ['A2'], after: null },
    { citationKey: 'Axis:2023', field: 'EP', code: 'ris-field-missing', before: ['A7'], after: null },
    { citationKey: 'Axis:2023', field: 'N1:Supplied pages', code: 'ris-field-missing', before: ['Supplied pages: A2–A7'], after: null },
  ]);
  assert.equal(bibMismatch.bibtexSha256, sha256(changedBibtex));
  assert.equal(risMismatch.risSha256, sha256(changedRis));
});

test('replays ordered Unicode editors as repeated ED tags for both entry types', t => {
  const editors = [{ family: 'Sá', given: 'Inês' }, { family: '林', given: '雪' }];
  const withEditors = row => ({ ...row, bibtex: { ...row.bibtex, editors,
    provenance: { ...row.bibtex.provenance, editor: provenance('editor').editor } } });
  const paper = withEditors(article);
  const notebook = withEditors(misc);
  const source = worklist(paper, notebook);
  const { exportRis, roundTrip } = fixture(t, source);
  const ris = exportRis();
  const text = ris.toString('utf8');
  const first = 'ED  - Sá, Inês';
  const second = 'ED  - 林, 雪';
  assert.deepEqual(text.split('\r\n\r\n').map(entry => entry.split('\r\n').filter(line => line.startsWith('ED'))),
    [[first, second], [first, second]]);
  const result = receipt(roundTrip(ris), 0);
  assert.equal(result.status, 'round-trip-preserved');
  assert.equal(result.inputSha256, sha256(source));
  assert.equal(result.risSha256, sha256(ris));
  const before = ['Sá, Inês', '林, 雪'];
  for (const [changed, after] of [
    [text.replace(`${first}\r\n${second}`, `${second}\r\n${first}`), [...before].reverse()],
    [text.replace(first, first.normalize('NFC')), before.map(value => value.normalize('NFC'))],
  ]) {
    assert.deepEqual(receipt(roundTrip(changed), 1).findings, [
      { citationKey: 'Axis:2023', field: 'ED', code: 'ris-field-changed', before, after },
    ]);
  }
  assert.deepEqual(receipt(roundTrip(text.replace(`${first}\r\n${second}\r\n`, '')), 1).findings, [
    { citationKey: 'Axis:2023', field: 'ED', code: 'ris-field-missing', before, after: null },
  ]);
  blocked(roundTrip(text.replace('ED  - ', 'A2  - ')), /Unsupported RIS tag A2/);

  delete notebook.bibtex.provenance.editor;
  const noEvidence = worklist(notebook);
  const missing = fixture(t, noEvidence);
  assert.deepEqual(receipt(missing.run('check'), 1).findings, [
    { recordIds: ['notebook'], code: 'field-provenance-missing', field: 'editor' },
  ]);
  blocked(missing.run('export', sha256(noEvidence)), /unresolved findings/);
  blocked(missing.roundTrip(ris), /unresolved findings/);

  const ambiguousNames = worklist({ ...paper, bibtex: { ...paper.bibtex, editors: [...editors, { family: 'López, Jr.', given: 'Íñigo' }] } });
  const unrepresentable = fixture(t, ambiguousNames);
  assert.deepEqual(receipt(unrepresentable.run('check'), 1).findings, [
    { recordIds: ['paper'], code: 'ris-field-unrepresentable', field: 'editor' },
  ]);
  blocked(unrepresentable.run('export', sha256(ambiguousNames)), /unresolved findings/);
});

test('reports a deliberately dropped version even when the supplied-pages note survives', t => {
  const { exportRis, roundTrip } = fixture(t);
  const changed = exportRis().toString().replace('N1  - Version: rév. β\r\n', '');
  const result = receipt(roundTrip(changed), 1);
  assert.equal(result.status, 'round-trip-mismatch');
  assert.deepEqual(result.findings, [{ citationKey: 'Axis:2023', field: 'N1:Version', code: 'ris-field-missing',
    before: ['Version: rév. β'], after: null }]);
});

test('reports changed Unicode, version and author order, missing page locator, extra field and renamed key', t => {
  const { exportRis, roundTrip } = fixture(t);
  const ris = exportRis().toString();
  const changed = ris.normalize('NFC')
    .replace('AU  - Żuk, Ewa\r\nAU  - 李, 明', 'AU  - 李, 明\r\nAU  - Żuk, Ewa')
    .replace('EP  - A7\r\n', '').replace('N1  - Version: rév. β', 'N1  - Version: rév. γ')
    .replace('ID  - Memo_1', 'ID  - Memo_2');
  assert.deepEqual(receipt(roundTrip(changed), 1).findings, [
    { citationKey: 'Axis:2023', field: 'TI', code: 'ris-field-changed', before: [article.title], after: [article.title.normalize('NFC')] },
    { citationKey: 'Axis:2023', field: 'AU', code: 'ris-field-changed', before: ['Żuk, Ewa', '李, 明'], after: ['李, 明', 'Żuk, Ewa'] },
    { citationKey: 'Axis:2023', field: 'N1:Version', code: 'ris-field-changed', before: ['Version: rév. β'], after: ['Version: rév. γ'] },
    { citationKey: 'Axis:2023', field: 'EP', code: 'ris-field-missing', before: ['A7'], after: null },
    { citationKey: 'Memo_1', code: 'ris-record-missing' },
    { citationKey: 'Memo_2', code: 'ris-record-unexpected' },
  ]);
  const added = ris.replace('N1  - Version: 版 1', 'N1  - Version: 版 1\r\nJO  - Guessed journal');
  assert.deepEqual(receipt(roundTrip(added), 1).findings, [
    { citationKey: 'Memo_1', field: 'JO', code: 'ris-field-unexpected', before: null, after: ['Guessed journal'] },
  ]);
});

test('does not silently drop unsupported tags or notes, duplicate IDs or duplicate singleton fields', t => {
  const { exportRis, roundTrip } = fixture(t);
  const ris = exportRis().toString();
  blocked(roundTrip(ris.replace('EP  - A7', 'EP  - A7\r\nPB  - Synthetic Press')), /Unsupported RIS tag PB/);
  blocked(roundTrip(ris.replace('EP  - A7', 'EP  - A7\r\nN1  - Unmapped note')), /Unsupported RIS N1 note/);
  blocked(roundTrip(ris.replace('ID  - Memo_1', 'ID  - axis:2023')), /Duplicate RIS record ID/);
  blocked(roundTrip(ris.replace('ID  - Memo_1', 'ID  - Axis:2023')), /Duplicate RIS record ID/);
  blocked(roundTrip(ris.replace('ID  - Memo_1', 'ID  - Memo_1\r\nID  - Memo_1')), /Duplicate RIS field ID/);
});

test('requires literal, bounded UTF-8, exact reviewed bytes and an unambiguous export', t => {
  const { exportRis, roundTrip } = fixture(t);
  const ris = exportRis();
  blocked(roundTrip(Buffer.concat([ris, Buffer.from([0xff])])), /not valid UTF-8/);
  blocked(roundTrip(ris.toString().replace('TY  - JOUR', 'TY - JOUR')), /literal RIS tag/);
  blocked(roundTrip(ris.toString().replace('ER  - \r\n', '')), /literal RIS tag|opening JOUR/);
  blocked(roundTrip(Buffer.alloc(4 * 1024 * 1024 + 1)), /up to 4 MiB/);
  blocked(roundTrip(ris, '0'.repeat(64)), /differ from the reviewed/);

  const duplicateKey = bytes.replace('"version":"rév. β"', String.raw`"version":"shadow","version":"rév. β"`);
  blocked(fixture(t, duplicateKey).roundTrip(ris), /Duplicate JSON object key/);
  const duplicateCitationKey = worklist(article, { ...misc, bibtex: { ...misc.bibtex, key: 'axis:2023' } });
  blocked(fixture(t, duplicateCitationKey).roundTrip(ris), /unresolved findings/);
  const conflict = worklist(article, { ...article, id: 'paper-other-version', version: 'rev. 3' });
  const conflictingWorklist = fixture(t, conflict);
  assert.ok(receipt(conflictingWorklist.run('check'), 1).findings.some(f => f.code === 'identity-unresolved'));
  blocked(conflictingWorklist.roundTrip(ris), /unresolved findings/);

  const badPages = fixture(t, worklist({ ...article, bibtex: { ...article.bibtex, pages: 'A2, A5–A7' } }));
  assert.deepEqual(receipt(badPages.run('check'), 1).findings,
    [{ recordIds: ['paper'], code: 'ris-field-unrepresentable', field: 'pages' }]);
  blocked(badPages.roundTrip(ris), /unresolved findings/);
});
