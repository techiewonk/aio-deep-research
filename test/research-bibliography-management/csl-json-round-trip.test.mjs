import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const exporters = new Map(['bibtex', 'ris', 'csl-json'].map(format => [format, fileURLToPath(
  new URL(`../../skills/research-bibliography-management/scripts/export-reviewed-${format}.mjs`, import.meta.url))]));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const provenance = (...optional) => Object.fromEntries(['title', 'year', 'version', 'author', ...optional]
  .map(field => [field, { sourceSha256: sha(`Synthetic evidence: ${field}`), locator: `Fixture ${field}` }]));
const article = {
  id: 'held-article', title: 'Résumé {QRS} — 環', year: 2031, version: 'édition β',
  doi: 'https://doi.org/10.99999/Mock-Ring', pmid: '90909',
  bibtex: {
    key: 'Ring:2031', type: 'article', authors: [{ family: 'Muñoz', given: 'Luz' }, { family: '何', given: '静' }],
    editors: [{ family: 'Béla', given: 'Zoë' }, { family: '岡', given: '葵' }],
    journal: 'Gazette fictive', volume: '07', number: 'B', pages: 'S1–S9',
    provenance: provenance('editor', 'journal', 'volume', 'number', 'pages', 'doi', 'pmid'),
  },
};
const misc = {
  id: 'held-misc', title: 'Notas do círculo', year: 2030, version: 'prova 2',
  bibtex: { key: 'RingNotes', type: 'misc', authors: [{ family: 'Díaz', given: 'Noa' }], provenance: provenance() },
};
const encode = data => Buffer.from(`${JSON.stringify(data, null, 2)}\n`);
const worklist = (...records) => encode({ schemaVersion: 1, records });
const reviewed = worklist(article, { ...article, id: 'article-copy' }, misc);
const keyMap = [
  { keptId: 'held-article', citationKey: 'Ring:2031', sourceIds: ['held-article', 'article-copy'] },
  { keptId: 'held-misc', citationKey: 'RingNotes', sourceIds: ['held-misc'] },
];

function fixture(t, source = reviewed) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-csl-json-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const work = join(dir, 'reviewed.json');
  writeFileSync(work, source);
  function run(format, mode, ...args) {
    const result = spawnSync(process.execPath, [exporters.get(format), mode, work, ...args], { timeout: 30000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(work), Buffer.from(source));
    return result;
  }
  function replay(format, candidate, pin = sha(source)) {
    const path = join(dir, `returned.${format}`);
    writeFileSync(path, candidate);
    const result = run(format, 'round-trip', pin, path);
    assert.deepEqual(readFileSync(path), Buffer.from(candidate));
    return result;
  }
  return { run, replay };
}

function receipt(result, status = 0) {
  assert.equal(result.status, status, result.stderr.toString());
  assert.equal(result.stderr.toString(), '');
  return JSON.parse(result.stdout);
}

function blocked(result, diagnostic) {
  assert.equal(result.status, 1, result.stderr.toString());
  assert.equal(result.stdout.length, 0);
  assert.match(result.stderr.toString(), diagnostic);
}

test('checks and replays BibTeX, RIS and CSL-JSON from the same byte-pinned worklist', t => {
  const { run, replay } = fixture(t);
  const pin = sha(reviewed);
  for (const [format, digest] of [['bibtex', 'bibtexSha256'], ['ris', 'risSha256'], ['csl-json', 'cslJsonSha256']]) {
    const check = receipt(run(format, 'check'));
    assert.equal(check.status, 'declared-export-ready');
    assert.equal(check.inputSha256, pin);
    assert.deepEqual(check.keyMap, keyMap);
    assert.deepEqual(check.findings, []);
    const draft = run(format, 'export', ...(format === 'bibtex' ? [] : [pin]));
    assert.equal(draft.status, 0, draft.stderr.toString());
    const checked = receipt(replay(format, draft.stdout, pin));
    assert.equal(checked.status, 'round-trip-preserved');
    assert.equal(checked.inputSha256, pin);
    assert.equal(checked[digest], sha(draft.stdout));
    assert.deepEqual(checked.keyMap, keyMap);
    assert.deepEqual(checked.findings, []);
    if (format === 'bibtex') {
      assert.ok(draft.stdout.toString().includes(`  title = {{${String.raw`Résumé \textbraceleft{}QRS\textbraceright{} — 環`}}},`));
      assert.match(draft.stdout.toString(), /editor = \{\{Béla\}, \{Zoë\} and \{岡\}, \{葵\}\}/u);
    } else if (format === 'ris') {
      assert.ok(draft.stdout.toString().includes(`TI  - ${article.title}\r\n`));
      assert.match(draft.stdout.toString(), /ED  - Béla, Zoë\r\nED  - 岡, 葵/u);
    } else {
      assert.deepEqual(JSON.parse(draft.stdout), [
        { id: 'Ring:2031', type: 'article-journal', title: article.title, author: article.bibtex.authors,
          editor: article.bibtex.editors, issued: { 'date-parts': [[2031]] }, version: article.version,
          'container-title': 'Gazette fictive', volume: '07', issue: 'B', page: 'S1–S9', DOI: '10.99999/mock-ring', PMID: '90909' },
        { id: 'RingNotes', type: 'document', title: misc.title, author: misc.bibtex.authors,
          issued: { 'date-parts': [[2030]] }, version: misc.version },
      ]);
    }
  }
});

test('reports an unrepresentable source value instead of silently dropping it from CSL-JSON', t => {
  const authors = [{ ...article.bibtex.authors[0], suffix: 'Jr.' }, article.bibtex.authors[1]];
  const source = worklist({ ...article, bibtex: { ...article.bibtex, authors } }, misc);
  const { run, replay } = fixture(t, source);
  for (const other of ['bibtex', 'ris']) assert.equal(receipt(run(other, 'check')).inputSha256, sha(source));
  const check = receipt(run('csl-json', 'check'), 1);
  assert.equal(check.inputSha256, sha(source));
  assert.equal(check.status, 'not-ready');
  assert.deepEqual(check.findings,
    [{ recordIds: ['held-article'], citationKey: 'Ring:2031', field: 'author', code: 'csl-json-field-unrepresentable' }]);
  blocked(run('csl-json', 'export', sha(source)), /unresolved findings/);
  blocked(replay('csl-json', '[]'), /unresolved findings/);
});

test('reports altered fields and rejects byte-only changes', t => {
  const { run, replay } = fixture(t);
  const original = run('csl-json', 'export', sha(reviewed)).stdout;
  const [paper, notes] = JSON.parse(original);
  const changed = {
    ...paper, title: paper.title.normalize('NFC'), author: paper.author.toReversed(),
    editor: paper.editor.toReversed(), version: 'édition γ',
  };
  delete changed.page;
  const candidate = encode([changed, notes]);
  const result = receipt(replay('csl-json', candidate), 1);
  assert.equal(result.status, 'round-trip-mismatch');
  assert.equal(result.cslJsonSha256, sha(candidate));
  const fieldChange = field => ({ citationKey: paper.id, field, code: 'csl-json-field-changed', before: paper[field], after: changed[field] });
  assert.deepEqual(result.findings, ['title', 'author', 'version', 'editor'].map(fieldChange).concat({
    citationKey: paper.id, field: 'page', code: 'csl-json-field-missing', before: paper.page, after: null,
  }));
  const whitespace = Buffer.concat([original, Buffer.from('\n')]);
  const bytesOnly = receipt(replay('csl-json', whitespace), 1);
  assert.equal(bytesOnly.cslJsonSha256, sha(whitespace));
  assert.deepEqual(bytesOnly.findings, [{ code: 'csl-json-bytes-changed', expectedCslJsonSha256: sha(original) }]);
  const altered = fixture(t, Buffer.concat([reviewed, Buffer.from('\n')]));
  blocked(altered.run('csl-json', 'export', sha(reviewed)), /differ from the reviewed/);
  blocked(altered.replay('csl-json', original, sha(reviewed)), /differ from the reviewed/);
});

test('refuses ambiguous keys, unsupported fields and unreviewable inputs', t => {
  const { run, replay } = fixture(t);
  const original = run('csl-json', 'export', sha(reviewed)).stdout;
  const [paper, notes] = JSON.parse(original);
  blocked(replay('csl-json', encode([{ ...paper, publisher: 'Imaginary press' }, notes])), /Unsupported CSL-JSON item field/);
  blocked(replay('csl-json', encode([paper, { ...notes, id: 'ring:2031' }])), /Duplicate CSL-JSON item ID/);
  const backslash = String.fromCharCode(92);
  blocked(replay('csl-json', original.toString().replace('"id":', `"${backslash}u0069d":"Shadow","id":`)), /Duplicate JSON object key/);
  blocked(replay('csl-json', Buffer.concat([original, Buffer.from([0xff])])), /not valid UTF-8/);
  blocked(replay('csl-json', Buffer.alloc(4 * 1024 * 1024 + 1)), /up to 4 MiB/);
  const ambiguous = fixture(t, reviewed.toString().replace('"key": "Ring:2031"', `"k${backslash}u0065y":"Shadow","key":"Ring:2031"`));
  blocked(ambiguous.run('csl-json', 'check'), /Exact BibTeX check failed/);
  const collision = fixture(t, worklist(article, { ...misc, bibtex: { ...misc.bibtex, key: 'ring:2031' } }));
  assert.ok(receipt(collision.run('csl-json', 'check'), 1).findings.some(f => f.code === 'citation-key-collision'));
  const noEditor = structuredClone(article);
  delete noEditor.bibtex.provenance.editor;
  const later = { ...article, id: 'later', version: 'édition γ', bibtex: { ...article.bibtex, key: 'RingLater' } };
  const conflict = fixture(t, worklist(noEditor, later));
  assert.deepEqual(receipt(conflict.run('csl-json', 'check'), 1).findings.map(f => f.code),
    ['identity-unresolved', 'field-provenance-missing']);
  blocked(conflict.replay('csl-json', original), /unresolved findings/);
});
