import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, isAbsolute } from 'node:path';
import { test } from 'node:test';
import { structuredPdfBatch } from '../../skills/research-evidence-extraction/scripts/check-held-structured-pdf-and-release-receipts.mjs';

const width = 120;
const height = 96;
const pitch = 2;
const renderer = process.env.FIGURE_PROOF_PDFTOPPM;
const textReader = process.env.FIGURE_PROOF_PDFTOTEXT;
const scratch = process.env.AIO_TEST_SCRATCH;
const options = {
  skip: !(renderer && textReader && scratch) && 'not-tested: select trusted local PDF tools and a scratch directory',
  timeout: 30_000,
};

function tool(bin, name, args, input) {
  assert.ok(isAbsolute(bin) && [name, `${name}.exe`].includes(basename(bin).toLowerCase()));
  assert.ok(isAbsolute(scratch));
  const result = spawnSync(bin, args, { input, cwd: scratch, shell: false, timeout: 4000, maxBuffer: 128 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  return result.stdout;
}

function pin(id, value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  return { id, version: 'r1', bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}

function pdfBytes(pages) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const [i, { rotation, stream }] of pages.entries()) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Rotate ${rotation} ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}` +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(pdf)}\n%%EOF\n`);
}

const page = (physical, rotation, regions) => ({ physical, printed: rotation ? null : 'I', width, height,
  rotation, mode: rotation ? 'image-observation-supplied' : 'native', regions });
const region = (id, kind, box, text = null) => ({ id, kind, box, text, method: text === null ? null : 'native' });
const cell = (id, row, column, box, text) => ({ ...region(id, 'cell', box, text), table: 'inventory', row, column });
const ocr = (row, text, confidence) => ({ ...row, text, method: 'ocr', confidence });

// Paint image-only source pages. A faint broken mark before 7 deliberately leaves the sign ambiguous.
const sign = ['..........', '.......##.', '.....####.', '........#.', '..:....#..', '.::...#...', '.....#....', '.....#....'];
const four = ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'];
// Irregular loops and a faint break on the left make the handwritten 3/8 ambiguous.
const digit = ['..###..', '.#...#.', '.:....#', '..####.', '....#..', '.:...#.', '.#...#.', '..###..'];
const formula = ['.............', '...........#.', '#..#......##.', '.##..###...#.', '.#.........#.', '#.#..###...#.', '..........###'];
const shades = { '.': 255, '#': 0, ':': 153 };

function rasterPage(marks) {
  const pixels = Buffer.alloc(width * height, 255);
  for (const [item, glyph] of marks) {
    const [left, top, w, h] = item.box;
    assert.equal(glyph.length * pitch, h);
    for (const [j, line] of glyph.entries()) {
      assert.equal(line.length * pitch, w);
      for (const [i, sample] of [...line].entries()) {
        for (let dy = 0; dy < pitch; dy++) {
          const start = (top + j * pitch + dy) * width + left + i * pitch;
          pixels.fill(shades[sample], start, start + pitch);
        }
      }
    }
  }
  return { rotation: 90, stream: `q ${width} 0 0 ${height} 0 0 cm\n` +
    `BI /W ${width} /H ${height} /CS /G /BPC 8 /F /AHx ID\n${pixels.toString('hex')}>\nEI Q\n` };
}

function assertRenderedMarks(pdf, physical, marks) {
  const number = String(physical);
  const args = ['-f', number, '-l', number];
  const nativeText = tool(textReader, 'pdftotext', [...args, '-', '-'], pdf.bytes);
  assert.equal(nativeText.toString().trim(), '', 'scan has no native text layer');
  const ppm = tool(renderer, 'pdftoppm', [...args, '-singlefile', '-gray', '-r', '144', '-'], pdf.bytes);
  const stride = height * 2;
  const header = Buffer.from(`P5\n${stride} ${width * 2}\n255\n`);
  assert.deepEqual(ppm.subarray(0, header.length), header);
  const pixels = ppm.subarray(header.length);
  assert.equal(pixels.length, stride * width * 2);
  for (const [item, glyph] of marks) {
    const [left, top] = item.box; // Locators are unrotated, top-left coordinates in PDF points.
    for (const [j, line] of glyph.entries()) {
      for (const [i, sample] of [...line].entries()) {
        // At 144 dpi, sample well inside each painted cell after clockwise rotation.
        const x = (height - top - j * pitch - 1) * 2;
        const y = (left + i * pitch + 1) * 2 - 1;
        const actual = pixels[y * stride + x];
        assert.ok(Math.abs(actual - shades[sample]) <= 3, `${item.id} at ${i},${j}: ${actual} instead of ${shades[sample]}`);
      }
    }
  }
}

function nativeFixture(rows) {
  return { rotation: 0, stream: rows.map(({ box: [x, y, , h], text }) =>
    `BT /F1 10 Tf ${x} ${height - y - h + 2} Td (${text}) Tj ET\n`).join('') };
}

function observedNativeRows(pdf, rows) {
  const raw = tool(textReader, 'pdftotext', ['-f', '1', '-l', '1', '-raw', '-', '-'], pdf.bytes);
  const values = raw.toString().trim().split(/\s+/);
  assert.deepEqual(values, rows.map(row => row.text));
  return rows.map((row, i) => ({ ...row, text: values[i] }));
}

function handoff(pdf, pages, candidate) {
  const bound = { sourceId: pdf.id, sourceSha256: pdf.sha256 };
  return { pdf, reference: pin('inventory', { ...bound, pages, headings: [], references: [] }),
    derivatives: [pin('candidate', { ...bound, pages: candidate }), pin('without-ocr', { ...bound, pages })] };
}

function tableFixture() {
  const left = cell('native-left', 1, 1, [10, 18, 20, 12], '-2');
  const right = cell('native-right', 1, 2, [72, 18, 20, 12], '5');
  const signed = cell('scan-left', 2, 1, [10, 30, 20, 16]);
  const neighbor = cell('scan-right', 2, 2, [72, 30, 10, 14]);
  const marks = [[signed, sign], [neighbor, four]];
  const scanned = page(2, 90, [signed, neighbor]);
  const source = pin('inventory-pdf', pdfBytes([nativeFixture([left, right]), rasterPage(marks)]));
  const changed = [{ ...left, text: '2' }, right];
  const revised = pin('changed-conversion', pdfBytes([nativeFixture(changed), rasterPage(marks)]));
  const native = page(1, 0, observedNativeRows(source, [left, right]));
  const [changedSign, observedRight] = observedNativeRows(revised, changed);
  // The mismatch in region order and the OCR candidates are seeds, not OCR/parser observations.
  return { marks, input: handoff(source, [native, scanned], [page(1, 0, [observedRight, changedSign]),
    page(2, 90, [ocr(signed, '?7', 0.41), ocr(neighbor, '4', 0.99)])]) };
}

function scanFixture() {
  const unclear = region('digit', 'text', [20, 18, 14, 16]);
  const equation = region('formula', 'equation', [52, 50, 26, 14]);
  const marks = [[unclear, digit], [equation, formula]];
  const source = pin('worksheet-pdf', pdfBytes([rasterPage(marks)]));
  return { marks, input: handoff(source, [page(1, 90, [unclear, equation])],
    [page(1, 90, [ocr(unclear, '3?', 0.39), ocr(equation, 'x = 1', 0.99)])]) };
}

function assertLocator(pdf, physical, rotation, row, actual) {
  const { id, version, sha256 } = pdf;
  assert.deepEqual(actual, { source: { id, version, sha256 }, physical, printed: rotation ? null : 'I',
    rotation, region: row.id, box: row.box, cell: row.kind === 'cell'
      ? { table: row.table, row: row.row, column: row.column } : null });
}

test('a split two-column table retains the uncertain sign at its rotated physical row', options, () => {
  const { input, marks } = tableFixture();
  assertRenderedMarks(input.pdf, 2, marks);
  const [{ derivatives: [candidate, withoutOcr] }] = structuredPdfBatch([input]);
  assert.equal(candidate.state, 'source-review-required');
  assert.deepEqual(candidate.pages.map(p => p.physical), [1, 2]);
  const [native, scan] = candidate.pages;
  assert.deepEqual(native.issues, ['reading-order-mismatch']);
  assert.deepEqual(native.regions.map(r => [r.at.physical, r.at.cell]), [
    [1, { table: 'inventory', row: 1, column: 1 }], [1, { table: 'inventory', row: 1, column: 2 }],
  ]);
  assert.equal(scan.rotation, 90);
  assert.equal(scan.mode, 'image-observation-supplied');
  assert.equal(scan.disposition, 'source-review-required');
  for (const [i, [item]] of marks.entries()) assertLocator(input.pdf, 2, 90, item, scan.regions[i].at);
  const [uncertain, neighbor] = scan.regions;
  assert.equal(uncertain.candidate.text, '?7');
  assert.equal(uncertain.state, 'source-review-required');
  assert.deepEqual(uncertain.flags, ['low-confidence-ocr']);
  assert.equal(neighbor.state, 'unreviewed');
  assert.deepEqual(withoutOcr.pages[1].issues, ['ocr-unavailable']);
  assert.equal(withoutOcr.pages[1].regions[0].state, 'text-unavailable');
});

test('a changed sign and a different file’s scan keep distinct source-review dispositions', options, () => {
  const table = tableFixture();
  const sheet = scanFixture();
  assertRenderedMarks(sheet.input.pdf, 1, sheet.marks);
  const [first, second] = structuredPdfBatch([table.input, sheet.input]);
  assert.deepEqual([first.source.sha256, second.source.sha256], [table.input.pdf.sha256, sheet.input.pdf.sha256]);
  assert.notEqual(first.source.sha256, second.source.sha256);
  const [changed, scanned] = [first, second].map(r => r.derivatives[0]);
  for (const derivative of [changed, scanned]) assert.equal(derivative.state, 'source-review-required');
  assert.deepEqual(changed.pages.map(p => [p.physical, p.disposition]), [[1, 'source-review-required'], [2, 'source-review-required']]);
  assert.deepEqual(scanned.pages.map(p => [p.physical, p.disposition]), [[1, 'source-review-required']]);
  const signed = changed.pages[0].regions[0];
  assert.deepEqual(signed.at, { source: first.source, physical: 1, printed: 'I', rotation: 0,
    region: 'native-left', box: [10, 18, 20, 12], cell: { table: 'inventory', row: 1, column: 1 } });
  assert.equal(signed.candidate.text, '2');
  assert.deepEqual(signed.flags, ['dropped-minus']);
  assert.equal(signed.state, 'source-review-required');
  const digit = scanned.pages[0].regions[0];
  assertLocator(sheet.input.pdf, 1, 90, sheet.marks[0][0], digit.at);
  assert.equal(digit.candidate.text, '3?');
  assert.deepEqual(digit.flags, ['low-confidence-ocr']);
  assert.equal(digit.state, 'source-review-required');
});

test('a rendered handwritten digit and formula remain unverified at separate scan regions', options, () => {
  const { input, marks } = scanFixture();
  assertRenderedMarks(input.pdf, 1, marks);
  const [{ derivatives: [candidate, withoutOcr] }] = structuredPdfBatch([input]);
  const [scan] = candidate.pages;
  assert.equal(scan.disposition, 'source-review-required');
  for (const [i, [item]] of marks.entries()) assertLocator(input.pdf, 1, 90, item, scan.regions[i].at);
  assert.deepEqual(scan.regions.map(r => [r.kind, r.candidate.text, r.candidate.method, r.state, r.flags]), [
    ['text', '3?', 'ocr', 'source-review-required', ['low-confidence-ocr']],
    ['equation', 'x = 1', 'ocr', 'unreviewed', []],
  ]);
  assert.deepEqual(withoutOcr.pages[0].issues, ['ocr-unavailable']);
});
