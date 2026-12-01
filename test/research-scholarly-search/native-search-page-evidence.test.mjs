import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { bilingualWorksheet } from '../../skills/research-scholarly-search/scripts/check-held-index-coverage-and-query-translation.mjs';
import { checkVerbatimClaims, indexCorpus, retrieve } from '../../skills/research-scholarly-search/scripts/check-notebook-retrieval-translation-and-screening-exports.mjs';

const enabled = process.env.AIO_NATIVE_SEARCH_PDF;
const skip = !enabled || enabled === '0' ? 'set AIO_NATIVE_SEARCH_PDF=1 to run installed pdftotext' : false;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = new TextDecoder('utf-8', { fatal: true });

// Fixed first-party text-layer PDF, with a real page tree, streams and xref.
// Encode WinAnsi text as hex so all serialized offsets are ASCII byte offsets.
function pdf(pages) {
  const kids = pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  for (const [i, lines] of pages.entries()) {
    const stream = lines.map((line, j) => {
      assert.match(line, /^[\x20-\x7eñíó]+$/u);
      const hex = Buffer.from(line, 'latin1').toString('hex');
      return `BT /F1 12 Tf 40 ${740 - 14 * j} Td <${hex}> Tj ET\n`;
    }).join('');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  }
  let output = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = output.length;
    output += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const xref = output.length;
  return Buffer.from(`${output}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

function native(t) {
  assert.equal(enabled, '1', 'AIO_NATIVE_SEARCH_PDF must be 1 to run');
  const exe = process.env.AIO_NATIVE_SEARCH_PDFTOTEXT;
  const scratch = process.env.AIO_NATIVE_SEARCH_SCRATCH;
  assert.ok(exe && isAbsolute(exe) && statSync(exe).isFile(), 'Use an absolute installed pdftotext executable path');
  assert.ok(scratch && isAbsolute(scratch) && statSync(scratch).isDirectory(), 'Use an existing absolute disposable scratch directory');
  const dir = mkdtempSync(join(scratch, 'native-search-page-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function run(args) {
    t.diagnostic(JSON.stringify({ executable: exe, argv: args, timeoutMs: 10_000, shell: false }));
    const child = spawnSync(exe, args, { cwd: dir, timeout: 10_000, shell: false, windowsHide: true, maxBuffer: 1024 * 1024 });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr.toString('utf8'));
    assert.equal(child.signal, null);
    return child;
  }
  const version = run(['-v']);
  const banner = Buffer.concat([version.stdout, version.stderr]).toString('utf8').trim();
  assert.match(banner, /pdftotext version/i);
  t.diagnostic(banner.split(/\r?\n/u)[0]);
  return {
    path: name => join(dir, name),
    write(name, pages) {
      const path = join(dir, name);
      const bytes = pdf(pages);
      writeFileSync(path, bytes, { flag: 'wx' });
      return { path, sha256: sha(readFileSync(path)) };
    },
    extract(source, page) {
      const number = String(page);
      const { stdout, stderr } = run(['-f', number, '-l', number, '-enc', 'UTF-8', '-eol', 'unix', '-nopgbrk', source.path, '-']);
      assert.equal(stderr.length, 0, stderr.toString('utf8'));
      const text = utf8.decode(stdout);
      assert.ok(text.trim(), 'Expected native text on the seeded physical page');
      assert.equal(sha(readFileSync(source.path)), source.sha256, 'Extraction must not change source bytes');
      t.diagnostic(JSON.stringify({ pdfSha256: source.sha256, page, stdoutSha256: sha(stdout), text }));
      return text;
    },
  };
}

test('4afdde6479: held bilingual coverage with a native PDF page excerpt', { skip }, t => {
  const local = native(t);
  const fixture = readFileSync(new URL('../../skills/research-scholarly-search/assets/held-index-coverage-and-query-translation.md', import.meta.url), 'utf8');
  const data = fixture.match(/```json bilingual\r?\n([\s\S]*?)\r?\n```/u);
  assert.ok(data, 'Expected the held bilingual fixture');
  const { exports, blocked, pdfPages: [seed], excerpts: [excerpt] } = JSON.parse(data[1]);
  assert.equal(seed.page, 3);
  assert.equal(seed.pdf, 'stop-signs-fixture.pdf');
  // The held transcription seeds the synthetic PDF, but only live extraction is passed to the worksheet.
  const source = local.write(seed.pdf, [['Transit fixture cover'], ['Transit fixture contents'], seed.text.split('\n')]);
  for (const page of [1, 2]) assert.ok(!local.extract(source, page).includes(excerpt.text));
  const text = local.extract(source, 3);
  assert.equal(text.replace(/\n+$/u, ''), seed.text);
  const { queries, sightings, unique, unsearched, themes } = bilingualWorksheet(exports, blocked, [excerpt], [{ ...seed, text }]);
  assert.equal(unique, 3);
  assert.deepEqual(sightings, [
    [{ index: 'en-toy', id: 'en-shared' }, { index: 'es-toy', id: 'es-shared' }],
    [{ index: 'en-toy', id: 'en-only' }], [{ index: 'es-toy', id: 'es-only' }],
  ]);
  assert.deepEqual(queries, [
    { index: 'en-toy', language: 'en', native: 'night bus AND sign', translated: 'bus nocturno AND señal' },
    { index: 'es-toy', language: 'es', native: 'bus nocturno AND señal', translated: 'night bus AND sign' },
  ]);
  assert.deepEqual(unsearched, { index: 'es-native-archive', language: 'es', native: 'mapa de parada',
    reason: 'No fixture access entitlement', status: 'unsearched' });
  assert.deepEqual(themes, [excerpt]);
  assert.throws(() => bilingualWorksheet(exports, blocked, [{ ...excerpt, page: 2 }], [{ ...seed, text }]), /Invalid held PDF excerpt/);
  t.diagnostic(JSON.stringify({ queries, sightings, unique, unsearched, themes }));
});

test('373e06dc91: native scoped PDF retrieval, coverage and unsupported claim', { skip }, t => {
  const local = native(t);
  // Minimal native counterpart to the non-exported kite fixture rows in notebook-retrieval-translation-and-screening-exports.test.mjs.
  const phrase = 'Paper kites use blue labels.';
  const scope = { notebookId: 'north', section: 'results', version: 'v2' };
  const parsed = (id, passageId, section, page, sentence) => {
    const pages = Array.from({ length: page - 1 }, (_, i) => [`Kite ledger front matter ${i + 1}.`]);
    const source = local.write(`${id}.pdf`, [...pages, [sentence]]);
    const text = local.extract(source, page).replace(/\n+$/u, '');
    assert.equal(text, sentence);
    return { ...scope, id, section, kind: 'pdf', passages: [{ id: passageId, locator: `page ${page}`, text }] };
  };
  const sources = [
    parsed('pdf-a', 'p-a', 'results', 2, phrase),
    parsed('pdf-b', 'p-b', 'results', 3, 'Storage bins are numbered.'),
    { ...scope, id: 'pdf-missing', kind: 'pdf', passages: null },
    parsed('section-decoy', 'p-section', 'appendix', 5, phrase),
  ];
  assert.ok(!existsSync(local.path('pdf-missing.pdf')), 'Missing PDF must not exist in fresh scratch');
  const corpus = indexCorpus('kite-ledger', 'native-page-capture-01', sources);
  const receipt = retrieve(corpus, { ...scope, query: phrase, expectedIds: ['p-a'] });
  assert.deepEqual(receipt.coverage, { indexedPdfIds: ['pdf-a', 'pdf-b'], missingPdfIds: ['pdf-missing'],
    expected: ['p-a'], found: ['p-a'], recall: 1 });
  assert.deepEqual(receipt.hits, [{ sourceId: 'pdf-a', passageId: 'p-a', kind: 'pdf', version: 'v2',
    locator: 'page 2', text: phrase, count: 1 }]);
  const appendix = retrieve(corpus, { ...scope, section: 'appendix', query: phrase });
  assert.deepEqual(appendix.hits.map(({ passageId, locator }) => [passageId, locator]), [['p-section', 'page 5']]);
  // A negative-control claim generated by this fixture, not by a live model.
  const claim = `Paper kites fill ${['ten', 'shelves'].join(' ')}.`;
  const checks = checkVerbatimClaims(receipt, [phrase, claim]);
  assert.deepEqual(checks, { status: 'no-supported-answer', checks: [
    { claim: phrase, status: 'supported-verbatim', evidence: { sourceId: 'pdf-a', passageId: 'p-a', locator: 'page 2' } },
    { claim, status: 'unsupported', evidence: null },
  ] });
  t.diagnostic(JSON.stringify({ receipt, appendixHit: appendix.hits[0], checks }));
});
