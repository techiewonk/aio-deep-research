import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-evidence-extraction/scripts/extract-pdf-pages.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const render = () => {
  const text = 'BT /F1 16 Tf 20 100 Td (Synthetic page one) Tj ET\n';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${text.length} >>\nstream\n${text}endstream`];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (const [i, body] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
};

test('PDF converter requires explicit absolute executable paths', () => {
  const result = spawnSync(process.execPath, [script, 'file.pdf', 'pdfinfo', 'pdftotext'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ABSOLUTE-PDFINFO/);
});

const { AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: converter } = process.env;
test('extracts native page text from the exact snapshot while retaining pages with no text',
  { skip: !info || !converter }, t => {
    const dir = mkdtempSync(join(tmpdir(), 'aio-pdf-'));
    t.after(() => rmSync(dir, { force: true, recursive: true }));
    const path = join(dir, 'synthetic.pdf');
    const pdf = render();
    writeFileSync(path, pdf);
    const run = () => spawnSync(process.execPath, [script, path, info, converter], { encoding: 'utf8' });
    const output = run();
    assert.equal(output.status, 0, output.stderr);
    const report = JSON.parse(output.stdout);
    assert.equal(report.sourceSha256, sha(pdf));
    assert.equal(report.pageCount, 2);
    assert.deepEqual(report.pages.map(row => [row.page, row.status]), [[1, 'native-text'], [2, 'no-text-extracted']]);
    assert.match(report.pages[0].text, /Synthetic page one/);
    assert.equal(report.pages[0].textSha256, sha(Buffer.from(report.pages[0].text, 'utf8')));
    const pagePath = join(dir, 'page-1.txt');
    const requestPath = join(dir, 'request.json');
    const excerpt = fileURLToPath(new URL('../../skills/research-evidence-extraction/scripts/excerpt.mjs', import.meta.url));
    const text = report.pages[0].text;
    const start = text.indexOf('Synthetic page one');
    writeFileSync(pagePath, text, 'utf8');
    writeFileSync(requestPath, JSON.stringify({ schemaVersion: 1, sourceId: report.sourceSha256, locator: 'physical page 1',
      sha256: report.pages[0].textSha256, start, end: start + 'Synthetic page one'.length }));
    const extract = () => spawnSync(process.execPath, [excerpt, pagePath, requestPath], { encoding: 'utf8' });
    const verifiedExcerpt = extract();
    assert.equal(verifiedExcerpt.status, 0, verifiedExcerpt.stderr);
    assert.equal(JSON.parse(verifiedExcerpt.stdout).excerpt, 'Synthetic page one');
    writeFileSync(pagePath, `${text}\n`, 'utf8');
    assert.match(extract().stderr, /Source revision does not match/);
    writeFileSync(path, 'not a PDF');
    const invalid = run();
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
  });
