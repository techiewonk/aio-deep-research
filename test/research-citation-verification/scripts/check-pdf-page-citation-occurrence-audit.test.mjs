import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { checkPdfCitationReceipt, createPdfCitationReceipt, pdfCitationWorklist } from
  '../../../skills/research-citation-verification/scripts/check-pdf-page-citation-occurrence-audit.mjs';

const enabled = process.env.AIO_NATIVE_CITATION_PDF;
const cleanSkip = !enabled || enabled === '0';
const pageCount = 3;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const passage = 'The north shelf holds blue tiles.';
const source = Buffer.from(passage);
const bib = Buffer.from('@misc{tiles,title={Fictional tile note}}\n');
const prose = 'North shelf holds blue tiles [@tiles].';
const caption = 'Caption: South shelf holds blue tiles [@tiles].';
const unknown = 'Display note [@unheld].';

function fixture(captionLine = caption) {
  // The physical middle page contains a painted raster image and no text operators.
  const text = lines => lines.map((line, i) =>
    `BT /F1 12 Tf 36 ${740 - 16 * i} Td <${Buffer.from(line, 'ascii').toString('hex')}> Tj ET\n`).join('');
  const stream = (body, opts = '') => `<< /Length ${body.length} ${opts}>>\nstream\n${body}endstream`;
  const page = (content, resources) =>
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << ${resources} >> /Contents ${content} 0 R >>`;
  const font = '/Font << /F1 3 0 R >>';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 3 /Kids [4 0 R 6 0 R 9 0 R] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    page(5, font), stream(text([prose])),
    page(7, '/XObject << /Im1 8 0 R >>'), stream('q 120 0 0 120 36 610 cm /Im1 Do Q\n'),
    stream('aa55aa55aa55aa55>\n', '/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /ASCIIHexDecode '),
    page(10, font), stream(text([captionLine, unknown])),
  ];
  let output = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const row = `${String(output.length).padStart(10, '0')} 00000 n \n`;
    output += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return row;
  });
  const xref = output.length;
  return Buffer.from(`${output}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

function localPath(value, name) {
  const localAbsolute = path => path && isAbsolute(path) && !/^[\\/]{2}/u.test(path) &&
    (process.platform !== 'win32' || /^[A-Za-z]:[\\/]/u.test(path));
  assert.ok(localAbsolute(value), `${name} requires a trusted absolute local path`);
  const resolved = realpathSync(value);
  assert.ok(localAbsolute(resolved), `${name} must resolve to an absolute local path`);
  return resolved;
}

test('9711bcd8b29c: native PDF page coverage and revision-bound occurrence audit', {
  skip: cleanSkip ? 'open: set AIO_NATIVE_CITATION_PDF=1 and select installed pdftotext and disposable scratch' : false,
}, t => {
  assert.equal(enabled, '1', 'AIO_NATIVE_CITATION_PDF must be 1 to run');
  const exe = localPath(process.env.AIO_TEST_PDFTOTEXT, 'AIO_TEST_PDFTOTEXT');
  assert.ok(statSync(exe).isFile() && /^pdftotext(?:\.exe)?$/iu.test(basename(exe)), 'Select the trusted installed pdftotext executable');
  const scratch = localPath(process.env.AIO_NATIVE_CITATION_SCRATCH, 'AIO_NATIVE_CITATION_SCRATCH');
  assert.ok(statSync(scratch).isDirectory(), 'Select an existing disposable scratch directory');
  const cwd = mkdtempSync(join(scratch, 'native-citation-pages-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  function run(argv) {
    const result = spawnSync(exe, argv, { cwd, shell: false, windowsHide: true, timeout: 10_000, maxBuffer: 64 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, result.stderr.toString('utf8'));
    return result;
  }
  const version = run(['-v']);
  const banner = Buffer.concat([version.stdout, version.stderr]).toString('utf8').trim().split(/\r?\n/u)[0];
  assert.match(banner, /^pdftotext version\b/iu);
  t.diagnostic(banner);

  function extract(name, pdf) {
    const path = join(cwd, name);
    writeFileSync(path, pdf, { flag: 'wx' });
    const pageOutputs = [];
    for (let page = 1; page <= pageCount; page++) {
      const number = String(page);
      const { stdout, stderr } = run(['-f', number, '-l', number, '-raw', '-enc', 'UTF-8', '-eol', 'unix', '-nopgbrk', path, '-']);
      assert.equal(stderr.length, 0, stderr.toString('utf8'));
      assert.deepEqual(readFileSync(path), pdf, 'Native extraction must not change the held PDF');
      pageOutputs.push(stdout);
    }
    return { pdf, pageCount, pageOutputs };
  }
  const inputs = extract('fixture.pdf', fixture());
  const current = pdfCitationWorklist(inputs, bib);
  const [a, b, c] = current.occurrences;
  assert.deepEqual(current.pages, [
    { page: 1, status: 'native-text', stdoutSha256: sha(inputs.pageOutputs[0]) },
    { page: 2, status: 'no-text-extracted', stdoutSha256: sha(inputs.pageOutputs[1]) },
    { page: 3, status: 'native-text', stdoutSha256: sha(inputs.pageOutputs[2]) },
  ]);
  assert.deepEqual(current.occurrences.map(row => [row.page, row.pageLine, row.column, row.context, row.reference, row.reconciled, row.lineText]), [
    [1, 1, prose.indexOf('[@') + 1, 'prose', 'tiles', true, prose],
    [3, 1, caption.indexOf('[@') + 1, 'caption', 'tiles', true, caption],
    [3, 2, unknown.indexOf('[@') + 1, 'prose', 'unheld', false, unknown],
  ]);
  const held = new Map([['tiles', source]]);
  const verdicts = [
    { id: a.id, outcome: 'supported', passage, offset: 0 },
    { id: b.id, outcome: 'no-supporting-passage', reason: 'The fixture note describes only the north shelf.' },
  ];
  assert.throws(() => createPdfCitationReceipt(inputs, bib, held, [...verdicts,
    { id: c.id, outcome: 'inaccessible', reason: 'No held reference.' }]), /Only reconciled citation keys/u);
  const receipt = createPdfCitationReceipt(inputs, bib, held, verdicts);
  assert.deepEqual([receipt.pdfSha256, receipt.receipt.bibliographySha256], [sha(inputs.pdf), sha(bib)]);
  const fresh = checkPdfCitationReceipt(inputs, bib, held, receipt);
  assert.deepEqual(fresh.staleInputs, []);
  assert.deepEqual(fresh.missing, []);
  assert.deepEqual(fresh.structural, [{ id: c.id, code: 'unheld-reference', reference: 'unheld', page: 3, pageLine: 2 }]);
  assert.deepEqual(fresh.semantic.map(row => [row.id, row.page, row.context, row.reference, row.outcome, row.sourceSha256]), [
    [a.id, 1, 'prose', 'tiles', 'supported', sha(source)],
    [b.id, 3, 'caption', 'tiles', 'no-supporting-passage', sha(source)],
  ]);
  assert.equal(fresh.pageCoverageComplete, false);
  assert.equal(fresh.coverageComplete, false);
  assert.equal(fresh.submissionReviewBlocked, true);

  const missingCaption = checkPdfCitationReceipt(inputs, bib, held, createPdfCitationReceipt(inputs, bib, held, verdicts.slice(0, 1)));
  assert.deepEqual(missingCaption.missing, [b.id], 'A prose verdict must not stand in for a caption verdict');

  // Resolve the structural finding and supply every verdict. The unreadable page still blocks coverage.
  const repairedBib = Buffer.concat([bib, Buffer.from('@misc{unheld,title={Fictional display note}}\n')]);
  const repairedSources = new Map([...held, ['unheld', Buffer.from('Display note.')]]);
  const coveredVerdicts = [verdicts[0],
    { id: b.id, outcome: 'not-applicable', reason: 'Structural-control verdict only.' },
    { id: c.id, outcome: 'supported', passage: 'Display note.', offset: 0 }];
  const pagesOnly = checkPdfCitationReceipt(inputs, repairedBib, repairedSources,
    createPdfCitationReceipt(inputs, repairedBib, repairedSources, coveredVerdicts));
  assert.deepEqual([pagesOnly.structural, pagesOnly.missing, pagesOnly.staleInputs], [[], [], []]);
  assert.deepEqual(pagesOnly.semantic.map(row => row.id), [a.id, b.id, c.id]);
  assert.equal(pagesOnly.coverageComplete, false);
  assert.equal(pagesOnly.submissionReviewBlocked, true);

  const amended = extract('caption-edit.pdf', fixture(caption.replace('South', 'West')));
  assert.notEqual(sha(amended.pdf), sha(inputs.pdf));
  assert.deepEqual(amended.pageOutputs.slice(0, 2), inputs.pageOutputs.slice(0, 2));
  assert.equal(pdfCitationWorklist(amended, bib).occurrences[1].lineText, caption.replace('South', 'West'));
  const bibEdit = Buffer.from(bib.toString().replace('Fictional', 'Revised fictional'));
  for (const [snapshot, bibliography, stale] of [[amended, bib, 'pdf'], [inputs, bibEdit, 'bibliography']]) {
    const replay = checkPdfCitationReceipt(snapshot, bibliography, held, receipt);
    assert.deepEqual(replay.staleInputs, [stale]);
    assert.deepEqual(replay.semantic, []);
    assert.equal(replay.coverageComplete, false);
    assert.equal(replay.submissionReviewBlocked, true);
  }
  t.diagnostic(JSON.stringify({ pdfSha256: fresh.pdfSha256, bibliographySha256: fresh.bibliographySha256,
    pages: fresh.pages, structural: fresh.structural, semantic: fresh.semantic, pageCoverageComplete: fresh.pageCoverageComplete }));
});
