import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import test from 'node:test';
import { coverageLedger } from '../../skills/research-evidence-extraction/scripts/check-revision-pinned-evidence-receipts.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const parser = process.env.AIO_TEST_PDFTOTEXT;

// Bounded first-party fixture: a valid cross-reference table, three physical
// pages, no external objects, and one page with no native text operators.
function makePdf(revised) {
  const streams = [
    `BT /F1 12 Tf 72 720 Td (${revised ? 'Updated overview mentions references inline.' : 'Overview mentions references inline.'}) Tj ET`,
    'q Q',
    'BT /F1 12 Tf 72 720 Td (Appendix) Tj ET',
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    ...streams.map((_, i) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 9 0 R >> >> /Contents ${i + 6} 0 R >>`),
    ...streams.map(x => `<< /Length ${Buffer.byteLength(x, 'ascii')} >>\nstream\n${x}\nendstream`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(pdf, 'ascii');
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = Buffer.byteLength(pdf, 'ascii');
  return Buffer.from(`${pdf}xref\n0 10\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 10 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'ascii');
}

function observePages(pdf) {
  assert.ok(isAbsolute(parser), 'Select the absolute path to a trusted installed pdftotext executable');
  const result = spawnSync(parser, ['-enc', 'UTF-8', '-eol', 'unix', '-', '-'], {
    input: pdf, encoding: 'utf8', shell: false, timeout: 10_000, maxBuffer: 64 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const pages = result.stdout.split('\f');
  assert.equal(pages.pop(), '');
  assert.equal(pages.length, 3);
  return pages.map(page => page.trim() || null);
}

test('actual PDF: an inline reference does not displace the reviewed appendix boundary', {
  skip: !parser && 'Select AIO_TEST_PDFTOTEXT for native PDF evidence',
}, () => {
  const original = makePdf(false), revised = makePdf(true);
  const originalPin = sha(original), revisedPin = sha(revised);
  const originalPages = observePages(original), revisedPages = observePages(revised);
  assert.match(originalPages[0], /references inline/);
  assert.equal(originalPages[1], null);
  assert.equal(originalPages[2], 'Appendix');
  assert.notEqual(originalPin, revisedPin);
  const plan = (pin, reviewPages) => [
    { id: 'fixture', disposition: 'held', sourceSha256: pin, pages: [1, 2, 3], boundaryPage: 3, reviewPages },
    ...['missing', 'denied', 'abstract-only'].map(disposition => ({ id: disposition, disposition })),
  ];
  const calls = [];
  const read = (id, pin, page) => {
    assert.equal(id, 'fixture');
    assert.ok(page < 3, 'excluded page must not be read into notes');
    calls.push([pin, page]);
    if (pin === originalPin) return originalPages[page - 1];
    assert.equal(pin, revisedPin);
    return revisedPages[page - 1];
  };
  const first = coverageLedger(plan(originalPin, [1, 2]), read);
  assert.deepEqual(first.fixture.pages, [{ page: 1, state: 'read' }, { page: 2, state: 'unavailable' }, { page: 3, state: 'excluded' }]);
  assert.deepEqual(first.fixture.notes.map(x => [x.page, x.sourceSha256, x.text]), [[1, originalPin, originalPages[0]]]);
  const next = coverageLedger(plan(revisedPin, [1]), read, first);
  assert.deepEqual(next.fixture.pages, [{ page: 1, state: 'read' }, { page: 2, state: 'pending' }, { page: 3, state: 'excluded' }]);
  assert.deepEqual(next.fixture.quarantined, first.fixture.notes);
  assert.deepEqual(next.fixture.notes.map(x => [x.page, x.sourceSha256, x.text]), [[1, revisedPin, revisedPages[0]]]);
  for (const disposition of ['missing', 'denied', 'abstract-only']) {
    assert.deepEqual(first[disposition], { disposition, notes: [], pages: [] });
    assert.deepEqual(next[disposition], first[disposition]);
  }
  assert.deepEqual(calls, [[originalPin, 1], [originalPin, 2], [revisedPin, 1]]);
  assert.equal(sha(original), originalPin);
  assert.equal(sha(revised), revisedPin);
});
