import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = name => fileURLToPath(new URL(`../../skills/research-evidence-extraction/scripts/${name}.mjs`, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// One first-party PDF. All stream bytes are ASCII, so byte and string offsets agree.
function fixturePdf() {
  const text = (x, y, value) => `BT /F1 12 Tf ${x} ${y} Td (${value}) Tj ET\n`;
  const row = (y, item, count, note) => text(24, y, item) + text(95, y, count) + text(166, y, note);
  const header = row(180, 'Item', 'Count', 'Note');
  const stream = (body, attributes = '') => `<< ${attributes}/Length ${body.length} >>\nstream\n${body}\nendstream`;
  const page = (resources, contents) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 210] /Resources << ${resources} >> /Contents ${contents} 0 R >>`;
  const font = '/Font << /F1 6 0 R >>';
  const raster = Buffer.alloc(32 * 24 / 8, 255);
  const ink = (x, y) => { raster[y * 4 + (x >> 3)] &= ~(128 >> (x & 7)); };
  for (const y of [0, 8, 16, 23]) for (let x = 0; x < 32; x++) ink(x, y);
  for (const x of [0, 15, 31]) for (let y = 0; y < 24; y++) ink(x, y);
  const digits = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111'];
  for (const [i, digit] of digits.entries()) for (let k = 0; k < digit.length; k++) {
    if (digit[k] === '1') ink(6 + 16 * (i % 2) + k % 3, 2 + 8 * Math.floor(i / 2) + Math.floor(k / 3));
  }
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    page(font, 7), page(font, 8), page('/XObject << /Im0 10 0 R >>', 9),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
    stream(header + row(150, 'A', '0', 'wrapped') + text(166, 136, 'continuation') + row(108, 'B', '4', 'fixed') + text(24, 28, 'A-7')),
    stream(header + row(150, 'C', '2', 'left') + text(166, 132, 'unassigned') + row(114, 'D', '3', 'right') + text(24, 28, 'A-8')),
    stream('q 128 0 0 96 86 57 cm /Im0 Do Q'),
    // Scanned-style 2-column, 3-row table with numbers drawn only into its raster.
    stream(`${raster.toString('hex')}>`, '/Type /XObject /Subtype /Image /Width 32 /Height 24 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /ASCIIHexDecode '),
  ];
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
}

// Retained pins from the PDF and MiKTeX pdftotext 24.04.0's exact page outputs.
// Page 3's digest identifies the empty *text output*, not a blank page or cell.
const sourcePin = '80d020b5d8a85f6de782dd950279ca5b90ecae3f0d3036fb6699e90698351220';
const pagePins = [
  'e058a863020f728df1e8a56ff7325ee5be210d3a4afd27d7714240914d4282ce',
  '098223a87579524d6e22bcd6291d10c3689c682d26306ca55d8890b28971e884',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
];
const recordedText = [
  'Item   Count   Note\n\nA      0       wrapped\n               continuation\n\nB      4       fixed\n\n\n\n\nA-7\n',
  'Item   Count   Note\n\nC      2       left\n               unassigned\nD      3       right\n\n\n\n\nA-8\n',
  '',
];
const rawStatus = ['native-text', 'native-text', 'no-text-extracted'];
const captured = {
  sourceSha256: sourcePin, pageCount: 3,
  pages: recordedText.map((text, i) => ({ page: i + 1, text, status: rawStatus[i], textSha256: pagePins[i] })),
};

function checkOriginal(bytes, report) {
  assert.equal(sha(bytes), sourcePin, 'PDF source pin');
  assert.equal(report.sourceSha256, sourcePin, 'report source pin');
  assert.equal(report.pageCount, 3);
  assert.equal(report.pages.length, 3);
  for (const [i, page] of report.pages.entries()) {
    assert.equal(page.page, i + 1);
    assert.equal(sha(page.text), pagePins[i], `exact text pin for physical page ${i + 1}`);
    assert.equal(page.textSha256, pagePins[i]);
    assert.equal(page.status, rawStatus[i]);
  }
  assert.deepEqual(report.pages.map(page => page.text), recordedText);
}

// Review decisions from this fixture's source layout, not heuristics for arbitrary PDFs.
// Physical line numbers in the pinned derivative are one-based (including blank lines).
const review = [
  { page: 1, label: 'A-7', rows: [[3, 4], [6]] },
  { page: 2, label: 'A-8', rows: [[3], [5]], ambiguousLine: 4 },
];
function consolidate(bytes, report) {
  checkOriginal(bytes, report);
  const headings = [];
  const rows = [];
  const unresolved = [];
  const coverage = [];
  for (const { page, status, text, textSha256 } of report.pages) {
    const decision = review.find(record => record.page === page);
    const location = { sourceSha256: report.sourceSha256, page, label: decision?.label ?? null, textSha256 };
    if (!decision) {
      assert.equal(status, 'no-text-extracted');
      coverage.push({ page, label: null, status: 'unavailable', reviewedRowCount: null });
      unresolved.push({ ...location, reason: 'image-only-no-ocr' });
      continue;
    }
    const lines = text.split('\n');
    const at = line => lines[line - 1];
    assert.equal(lines.filter(Boolean).at(-1), decision.label);
    headings.push({ ...location, line: 1, columns: at(1).split(/ {2,}/) });
    for (const [line, wrap] of decision.rows) {
      const [item, count, note] = at(line).split(/ {2,}/);
      assert.match(count, /^\d+$/);
      rows.push({ ...location, item, count: Number(count), note: wrap ? `${note} ${at(wrap).trim()}` : note,
        lines: wrap ? [line, wrap] : [line] });
    }
    if (decision.ambiguousLine) {
      const line = decision.ambiguousLine;
      unresolved.push({ ...location, line, text: at(line).trim(), reason: 'ambiguous-row-ownership' });
    }
    coverage.push({ page, label: decision.label, status: 'native-text', reviewedRowCount: decision.rows.length });
  }
  return { headings, rows, unresolved, coverage };
}

function checkConsolidated(bytes, report) {
  const { headings, rows, unresolved, coverage } = consolidate(bytes, report);
  const location = (page, label) => ({ page, label, sourceSha256: sourcePin, textSha256: pagePins[page - 1] });
  const first = location(1, 'A-7');
  const second = location(2, 'A-8');
  assert.deepEqual(headings, [first, second].map(locator => ({ ...locator, line: 1, columns: ['Item', 'Count', 'Note'] })));
  assert.deepEqual(rows, [
    { ...first, item: 'A', count: 0, note: 'wrapped continuation', lines: [3, 4] },
    { ...first, item: 'B', count: 4, note: 'fixed', lines: [6] },
    { ...second, item: 'C', count: 2, note: 'left', lines: [3] },
    { ...second, item: 'D', count: 3, note: 'right', lines: [5] },
  ]);
  assert.deepEqual(unresolved, [
    { ...second, line: 4, text: 'unassigned', reason: 'ambiguous-row-ownership' },
    { ...location(3, null), reason: 'image-only-no-ocr' },
  ]);
  assert.deepEqual(coverage, [
    { page: 1, label: 'A-7', status: 'native-text', reviewedRowCount: 2 },
    { page: 2, label: 'A-8', status: 'native-text', reviewedRowCount: 2 },
    { page: 3, label: null, status: 'unavailable', reviewedRowCount: null },
  ]);
}

test('replays exact recorded page bytes separately from the reviewed consolidation', () => {
  const pdf = fixturePdf();
  checkOriginal(pdf, captured);
  checkConsolidated(pdf, captured);
});

test('rejects changed source or derivative bytes and false page availability', () => {
  const pdf = fixturePdf();
  const changed = Buffer.from(pdf.toString('ascii').replace('unassigned', 'undecided!'), 'ascii');
  assert.equal(changed.length, pdf.length);
  assert.throws(() => consolidate(changed, captured), /PDF source pin/);
  const rewrapped = structuredClone(captured);
  rewrapped.pages[0].text = rewrapped.pages[0].text.replace('wrapped\n               continuation', 'wrapped continuation');
  rewrapped.pages[0].textSha256 = sha(rewrapped.pages[0].text);
  assert.throws(() => consolidate(pdf, rewrapped), /exact text pin for physical page 1/);
  const blank = structuredClone(captured);
  blank.pages[2].status = 'confirmed-blank';
  assert.throws(() => consolidate(pdf, blank), /no-text-extracted/);
});

const { AIO_TEST_PDFINFO: pdfinfo, AIO_TEST_PDFTOTEXT: pdftotext, AIO_TEST_PDF_SCRATCH: scratch } = process.env;

function run(name, args, cwd) {
  const out = spawnSync(process.execPath, [script(name), ...args], {
    cwd, encoding: 'utf8', timeout: 50_000, maxBuffer: 5 * 1024 * 1024, windowsHide: true,
  });
  assert.ifError(out.error);
  assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout);
}

test('capture native table layout from a local opt-in PDF extractor', {
  skip: (!pdfinfo || !pdftotext || !scratch) && 'requires absolute trusted PDF tool paths and a disposable offline scratch parent',
}, t => {
  assert.ok([pdfinfo, pdftotext, scratch].every(isAbsolute));
  const dir = mkdtempSync(join(scratch, 'aio-held-pdf-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'synthetic-table.pdf');
  writeFileSync(path, fixturePdf(), { flag: 'wx' });
  const report = run('extract-pdf-pages', [path, pdfinfo, pdftotext], dir);
  assert.equal(report.schemaVersion, 1);
  assert.match(report.converter, /^pdftotext version /);
  assert.match(report.limits, /Empty text is not proof of a blank page/);
  checkConsolidated(fixturePdf(), report);
});
