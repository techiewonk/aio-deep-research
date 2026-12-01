import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPdfOutlineIndex } from '../../skills/research-evidence-extraction/scripts/check-native-observed-pdf-outline.mjs';

const enabled = process.env.AIO_NATIVE_PDF_OUTLINE;
const extractor = fileURLToPath(new URL('../../skills/research-evidence-extraction/scripts/extract-pdf-pages.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const phrase = 'blue tile';
const reviewPanel = { page: 3, bbox: [72, 132, 192, 252] };

function fixture(alternate = false) {
  const text = (x, y, text) => `BT /F1 12 Tf ${x} ${y} Td (${text}) Tj ET\n`;
  const stream = (body, attrs = '') => `<< /Length ${body.length}${attrs} >>\nstream\n${body}endstream`;
  const page = (id, resources) =>
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << ${resources} >> /Contents ${id} 0 R >>`;
  const font = '/Font << /F1 3 0 R >>';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Outlines 11 0 R /Names 13 0 R >>',
    '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    page(5, font), stream(text(72, 690, 'Fixture cover')), // searched, no matching phrase
    page(7, font), stream(text(72, 690, phrase) + text(350, 690, phrase)),
    page(9, '/XObject << /Panel 10 0 R >>'), stream('q 120 0 0 120 72 540 cm /Panel Do Q\n'),
    stream('aa55aa55aa55aa55>\n', ' /Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /ASCIIHexDecode'),
    '<< /Type /Outlines /First 12 0 R /Last 12 0 R /Count 1 >>',
    alternate ? '<< /Title (Front matter) /Parent 11 0 R /Dest (cover) >>' : '<< /Title (Tile inventory) /Parent 11 0 R /Dest (tiles) >>',
    '<< /Dests 14 0 R >>',
    '<< /Names [(cover) [4 0 R /Fit] (tiles) [6 0 R /Fit]] >>',
  ];
  let pdf = '%PDF-1.4\n';
  const rows = objects.map((object, i) => {
    const row = `${String(pdf.length).padStart(10, '0')} 00000 n \n`;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return row;
  });
  return Buffer.from(`${pdf}xref\n0 15\n0000000000 65535 f \n${rows.join('')}trailer\n<< /Size 15 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`, 'ascii');
}

function localPath(value, name) {
  const localAbsolute = path => path && isAbsolute(path) && !/^[\\/]{2}/u.test(path) &&
    (process.platform !== 'win32' || /^[A-Za-z]:[\\/]/u.test(path));
  assert.ok(localAbsolute(value), `${name} must select a trusted absolute local path`);
  const resolved = realpathSync(value);
  assert.ok(localAbsolute(resolved), `${name} did not resolve to an absolute local path`);
  return resolved;
}

function executable(name, tool) {
  const path = localPath(process.env[name], name);
  assert.ok(statSync(path).isFile() && [tool, `${tool}.exe`].includes(basename(path).toLowerCase()), `Select trusted installed ${tool}`);
  return path;
}

test('2b6ba0176765 / 14611af3c46b: native PDF outline, located occurrences and image-only coverage', {
  skip: !enabled || enabled === '0' ? 'open: set AIO_NATIVE_PDF_OUTLINE=1 and select the installed PDF tools and scratch' : false,
}, t => {
  assert.equal(enabled, '1', 'AIO_NATIVE_PDF_OUTLINE must be 1 to run');
  const info = executable('AIO_TEST_PDFINFO', 'pdfinfo');
  const text = executable('AIO_TEST_PDFTOTEXT', 'pdftotext');
  const scratch = localPath(process.env.AIO_NATIVE_PDF_OUTLINE_SCRATCH, 'AIO_NATIVE_PDF_OUTLINE_SCRATCH');
  assert.ok(statSync(scratch).isDirectory(), 'Select an existing disposable scratch parent');
  const dir = mkdtempSync(join(scratch, 'native-pdf-outline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, LC_ALL: 'C', LANG: 'C' };
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  function run(exe, argv, { input, timeout = 15_000 } = {}) {
    const child = spawnSync(exe, argv, { cwd: dir, env, input, timeout, maxBuffer: 64 * 1024, shell: false, windowsHide: true });
    assert.ifError(child.error);
    assert.equal(child.signal, null);
    assert.equal(child.status, 0, child.stderr.toString('utf8'));
    return child;
  }
  function output(exe, argv, options) {
    const { stdout, stderr } = run(exe, argv, options);
    assert.equal(stderr.length, 0, stderr.toString('utf8'));
    return stdout;
  }
  for (const [exe, tool] of [[info, 'pdfinfo'], [text, 'pdftotext']]) {
    const { stdout, stderr } = run(exe, ['-v']);
    const banner = Buffer.concat([stdout, stderr]).toString('utf8').split(/\r?\n/u)[0];
    assert.ok(banner.startsWith(`${tool} version `), banner);
    t.diagnostic(banner);
  }

  for (const alternate of [false, true]) {
    const pdf = fixture(alternate);
    const path = join(dir, alternate ? 'front-matter.pdf' : 'tile-inventory.pdf');
    writeFileSync(path, pdf, { flag: 'wx' });
    const inventory = JSON.parse(output(process.execPath, [extractor, path, info, text], { timeout: 50_000 }));
    assert.equal(inventory.pageCount, 3);
    assert.equal(inventory.sourceSha256, sha(pdf));
    assert.deepEqual(inventory.pages.map(({ status }) => status), ['native-text', 'native-text', 'no-text-extracted']);
    const destinations = output(info, ['-enc', 'UTF-8', '-dests', '-'], { input: pdf });
    const layoutByPage = new Map();
    for (const number of ['1', '2']) {
      layoutByPage.set(Number(number), output(text, ['-f', number, '-l', number, '-enc', 'UTF-8', '-bbox-layout', '-', '-'], { input: pdf }));
    }
    assert.deepEqual(readFileSync(path), pdf, 'Native tools must not change the fixture');

    const report = checkPdfOutlineIndex({ pdf, inventory, destinations, layoutByPage, phrase, reviewPanel });
    assert.deepEqual(report.outline, alternate
      ? { title: 'Front matter', destination: 'cover', page: 1, href: '#page=1' }
      : { title: 'Tile inventory', destination: 'tiles', page: 2, href: '#page=2' });
    assert.equal(report.searchableCount, 2);
    assert.deepEqual(report.hits.map(({ page, href, region }) => ({ page, href, region })), [
      { page: 2, href: '#page=2', region: 'left-column' }, { page: 2, href: '#page=2', region: 'right-column' },
    ]);
    for (const [i, { bbox: [x0, y0, x1, y1] }] of report.hits.entries()) {
      const left = i === 0 ? 72 : 350;
      assert.ok(Math.abs(x0 - left) < 1 && x1 > left + 20 && x1 < left + 60 && y0 > 80 && y0 < y1 && y1 < 110);
    }
    assert.deepEqual(report.coverage, [
      { page: 1, href: '#page=1', status: 'searched', count: 0 },
      { page: 2, href: '#page=2', status: 'searched', count: 2 },
      { page: 3, href: '#page=3', status: 'unsearched', count: null, reason: 'no native text extracted',
        review: { ...reviewPanel, action: 'Review this region locally; no OCR or visual review was run.' } },
    ]);
    assert.throws(() => checkPdfOutlineIndex({ pdf: fixture(!alternate), inventory, destinations, layoutByPage, phrase, reviewPanel }), /Inventory does not match the PDF/u);
    t.diagnostic(JSON.stringify({ ...report, layoutSha256: [...layoutByPage].map(([page, bytes]) => ({ page, sha256: sha(bytes) })),
      destinationSha256: sha(destinations), pageTextSha256: inventory.pages.map(({ textSha256 }) => textSha256) }));
  }
});
