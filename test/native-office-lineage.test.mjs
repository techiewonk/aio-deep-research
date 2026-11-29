import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const { AIO_OFFICE_PANDOC: pandoc, AIO_OFFICE_PDFTOTEXT: pdftotext,
  AIO_OFFICE_SCRATCH: scratch } = process.env;
const identity = bytes => ({ sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length });
const officeInput = `# 1. Intake

First note.[^retain] Second note.[^omit]

[^retain]: Retained note.
[^omit]: Omission seed.

| Kind | Count |
|------|-------|
| Ash  | 7     |
| Elm  | 11    |

# 2. Combined

+---------------+
| Group         |
+-------+-------+
| Ash   | 7     |
+-------+-------+
`;

function run(exe, args, cwd, input, output = 'stdout') {
  assert.ok(isAbsolute(exe), 'opt-in executable must be absolute');
  const r = spawnSync(exe, args, { cwd, input, shell: false, timeout: 20_000,
    maxBuffer: 1024 * 1024, windowsHide: true,
    env: { ...process.env, SOURCE_DATE_EPOCH: '946684800', TEMP: cwd, TMP: cwd, TMPDIR: cwd } });
  assert.ifError(r.error);
  assert.equal(r.status, 0, `${JSON.stringify([exe, ...args])}: ${r.stderr.toString()}`);
  return r[output];
}

function find(node, tag) {
  if (Array.isArray(node)) return node.flatMap(value => find(value, tag));
  if (!node || typeof node !== 'object') return [];
  return [...(node.t === tag ? [node] : []), ...Object.values(node).flatMap(value => find(value, tag))];
}

const text = node => find(node, 'Str').map(token => token.c).join(' ');
const bodyRows = table => table.c[4][0][3];
const firstTable = doc => find(doc.blocks, 'Table')[0];
const section = (doc, i) => text(find(doc.blocks, 'Header')[i - 1].c[2]);
const coordinate = (row, column) => ({ section: '1. Intake', table: 1, bodyRow: row, column });
const tableWidths = doc => bodyRows(firstTable(doc)).map(row => row[1].length);

function receipt(name, source, derivative, status, observation) {
  return { name, source: identity(source), derivative: identity(derivative), status, ...observation };
}

// This deliberately narrow ZIP support handles only these fixed, stored, first-party XML parts.
function crc32(bytes) {
  let crc = -1;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}

function storedZip(parts) {
  const locals = [], central = [];
  let offset = 0;
  for (const [key, xml] of Object.entries(parts)) {
    const name = Buffer.from(key), data = Buffer.from(xml);
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); c.writeUInt32LE(0x02014b50);
    c.writeUInt16LE(20, 4); l.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
    l.writeUInt16LE(33, 12); c.writeUInt16LE(33, 14); // 1980-01-01 DOS date
    l.writeUInt32LE(crc32(data), 14); c.writeUInt32LE(crc32(data), 16);
    l.writeUInt32LE(data.length, 18); l.writeUInt32LE(data.length, 22);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24);
    l.writeUInt16LE(name.length, 26); c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    locals.push(l, name, data); central.push(c, name);
    offset += l.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(central.length / 2, 8);
  end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

function storedPart(zip, wanted) {
  for (let p = 0; zip.readUInt32LE(p) === 0x04034b50;) {
    assert.equal(zip.readUInt16LE(p + 8), 0);
    const nameEnd = p + 30 + zip.readUInt16LE(p + 26);
    const start = nameEnd + zip.readUInt16LE(p + 28), end = start + zip.readUInt32LE(p + 18);
    if (zip.toString('utf8', p + 30, nameEnd) === wanted) {
      const data = zip.subarray(start, end);
      assert.equal(crc32(data), zip.readUInt32LE(p + 14));
      return data.toString('utf8');
    }
    p = end;
  }
  assert.fail(`missing first-party part: ${wanted}`);
}

const sheetPart = 'xl/worksheets/sheet1.xml';
function workbook() {
  const op = 'http://schemas.openxmlformats.org';
  const main = `${op}/spreadsheetml/2006/main`;
  const rel = `${op}/officeDocument/2006/relationships`;
  const relationship = (type, target) => `<Relationships xmlns="${op}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`;
  const cell = (address, value) => `<c r="${address}" t="inlineStr"><is><t>${value}</t></is></c>`;
  return storedZip({
    '[Content_Types].xml': `<Types xmlns="${op}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/${sheetPart}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': relationship('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Counts" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationship('worksheet', 'worksheets/sheet1.xml'),
    [sheetPart]: `<worksheet xmlns="${main}"><sheetData><row r="1">${cell('A1', 'Group')}</row><row r="2">${cell('A2', 'Ash')}${cell('B2', '7')}</row></sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells></worksheet>`,
  });
}

function spreadsheetProjection(source) {
  const book = storedPart(source, 'xl/workbook.xml');
  const [, sheet, relId] = book.match(/<sheet name="([A-Za-z]+)" sheetId="1" r:id="(rId1)"\/>/);
  const rels = storedPart(source, 'xl/_rels/workbook.xml.rels');
  const [, id, target] = rels.match(/<Relationship Id="(rId1)" Type="[^"]+\/worksheet" Target="(worksheets\/sheet1\.xml)"\/>/);
  assert.equal(id, relId);
  const xml = storedPart(source, `xl/${target}`);
  const cells = [...xml.matchAll(/<c r="([A-Z]+\d+)" t="inlineStr"><is><t>([\w ]+)<\/t><\/is><\/c>/g)]
    .map(([, address, value]) => ({ sheet, address, value }));
  const merges = [...xml.matchAll(/<mergeCell ref="([A-Z]+\d+:[A-Z]+\d+)"\/>/g)].map(([, range]) => ({ sheet, range }));
  assert.deepEqual(cells.map(({ sheet, address }) => `${sheet}!${address}`), ['Counts!A1', 'Counts!A2', 'Counts!B2']);
  assert.deepEqual(merges, [{ sheet: 'Counts', range: 'A1:B1' }]);
  const derivative = Buffer.from(JSON.stringify({ cells }) + '\n');
  assert.deepEqual(JSON.parse(derivative).cells, cells);
  assert.equal(Object.hasOwn(JSON.parse(derivative), 'merges'), false);
  return receipt('counts.xlsx', source, derivative, 'loss', { cells, warnings: [{ reason: 'merged-range-not-represented', ...merges[0] }] });
}

// A standalone one-page scan surrogate: the only page content paints a raster glyph.
function rasterPdf() {
  const stream = (body, props = '') => `<< ${props}/Length ${body.length} >>\nstream\n${body}\nendstream`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /I 5 0 R >> >> /Contents 4 0 R >>',
    stream('q 80 0 0 80 10 10 cm /I Do Q'),
    stream('ffc3fbf7efe7e7ff>', '/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /ASCIIHexDecode '),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${pdf}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

test('native Office and scan lineage (fixed first-party inputs)', {
  skip: (!pandoc || !scratch) && 'set AIO_OFFICE_PANDOC and AIO_OFFICE_SCRATCH to opt in',
  timeout: 120_000,
}, async t => {
  assert.ok([pandoc, scratch].every(isAbsolute));
  const dir = mkdtempSync(join(scratch, 'aio-office-lineage-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = file => join(dir, file);
  const write = (file, bytes) => writeFileSync(path(file), bytes, { flag: 'wx' });
  const read = file => readFileSync(path(file));
  const p = (args, input) => run(pandoc, ['--data-dir=.', ...args], dir, input);
  t.diagnostic(JSON.stringify({ tool: pandoc, version: run(pandoc, ['--version'], dir).toString().split(/\r?\n/)[0] }));
  p(['-f', 'markdown+raw_html+footnotes', '-t', 'docx', '-o', 'intake.docx', '-'], officeInput);
  const docx = read('intake.docx');
  assert.equal(docx.readUInt32LE(0), 0x04034b50);
  const nativeBytes = p(['-f', 'docx', '-t', 'json', 'intake.docx']);
  const native = JSON.parse(nativeBytes);
  const rewrite = ast => p(['-f', 'json', '-t', 'json', '-'], JSON.stringify(ast));
  const log = (sub, report) => sub.diagnostic(JSON.stringify(report));
  let dropped, sheet, scan;

  await t.test('51db224754: retain coordinates and report a seeded dropped cell', sub => {
    assert.deepEqual([section(native, 1), section(native, 2)], ['1. Intake', '2. Combined']);
    assert.deepEqual(tableWidths(native), [2, 2]);
    const changed = structuredClone(native);
    assert.equal(text(bodyRows(firstTable(changed))[1][1].pop()), '11');
    const bytes = rewrite(changed), derived = JSON.parse(bytes);
    assert.deepEqual([section(derived, 1), section(derived, 2)], ['1. Intake', '2. Combined']);
    const rows = bodyRows(firstTable(derived));
    assert.deepEqual(rows.map(row => row[1].map(text)), [['Ash', '7'], ['Elm']]);
    dropped = receipt('intake.docx', docx, bytes, 'loss', {
      nativeBaseline: identity(nativeBytes), expectedBodyWidths: tableWidths(native), observedBodyWidths: tableWidths(derived),
      retained: rows.flatMap((row, r) => row[1].map((cell, c) => ({ ...coordinate(r + 1, c + 1), value: text(cell) }))),
      warnings: [{ reason: 'dropped-cell', ...coordinate(2, 2) }],
    });
    log(sub, dropped);
  });

  await t.test('a1884b6840: bind notes and flag omission and unverified order', sub => {
    assert.deepEqual(find(native.blocks, 'Note').map(text), ['Retained note.', 'Omission seed.']);
    const changed = structuredClone(native);
    const para = changed.blocks.find(block => block.t === 'Para' && find(block, 'Note').length === 2);
    const notes = para.c.filter(inline => inline.t === 'Note');
    para.c.splice(para.c.indexOf(notes[1]), 1);
    const initial = bodyRows(firstTable(changed))[1][1];
    initial.reverse(); // equal width alone would fail to expose the unreviewed order
    const bytes = rewrite(changed), derived = JSON.parse(bytes);
    assert.deepEqual(find(derived.blocks, 'Note').map(text), ['Retained note.']);
    assert.deepEqual(tableWidths(derived), [2, 2]);
    assert.equal(section(derived, 1), '1. Intake');
    const rows = bodyRows(firstTable(derived));
    assert.deepEqual(rows.map(row => row[1].map(text)), [['Ash', '7'], ['11', 'Elm']]);
    log(sub, receipt('intake.docx', docx, bytes, 'loss', {
      nativeBaseline: identity(nativeBytes), retainedNote: { section: '1. Intake', noteReference: 1 },
      retainedCells: rows[0][1].map((cell, c) => ({ ...coordinate(1, c + 1), value: text(cell) })),
      warnings: [{ reason: 'omitted-footnote', section: '1. Intake', noteReference: 2 },
        { reason: 'cell-order-unverified', section: '1. Intake', table: 1, bodyRow: 2 }],
    }));
  });

  await t.test('d40b87bfbc: one current receipt per input', {
    skip: !pdftotext && 'set AIO_OFFICE_PDFTOTEXT to observe native text availability',
  }, sub => {
    write('counts.xlsx', workbook());
    sheet = spreadsheetProjection(read('counts.xlsx'));
    write('raster.pdf', rasterPdf());
    log(sub, { tool: pdftotext, version: run(pdftotext, ['-v'], dir, undefined, 'stderr').toString().split(/\r?\n/)[0] });
    const bytes = run(pdftotext, ['-f', '1', '-l', '1', '-enc', 'UTF-8', '-nopgbrk', 'raster.pdf', '-'], dir);
    assert.equal(bytes.length, 0, 'the raster must have no extractable text');
    scan = receipt('raster.pdf', read('raster.pdf'), bytes, 'unavailable', { physicalPage: 1, ocr: 'not-run' });
    const receipts = [dropped, sheet, scan];
    assert.deepEqual(receipts.map(item => item.status), ['loss', 'loss', 'unavailable']);
    assert.equal(new Set(receipts.map(item => item.source.sha256)).size, 3);
    receipts.forEach(item => log(sub, item));
  });

  await t.test('fcde50c4a8: DOCX and XLSX merge structure not represented in flat derivatives', sub => {
    const mergedTable = find(native.blocks, 'Table')[1];
    const span = bodyRows(mergedTable)[0][1][0];
    assert.equal(span[3], 2); // Pandoc Cell colSpan, observed from native DOCX
    assert.equal(text(span), 'Group');
    // Deliberate values-only export: omit the span field rather than implying lossless conversion.
    const flat = { ...native, blocks: [find(native.blocks, 'Header')[1], ...bodyRows(mergedTable)
      .map(row => ({ t: 'Para', c: [{ t: 'Str', c: row[1].map(text).join(', ') }] }))] };
    const plain = p(['-f', 'json', '-t', 'plain', '-'], JSON.stringify(flat));
    assert.deepEqual(plain.toString().trim().split(/\r?\n/).filter(Boolean), ['2. Combined', 'Group', 'Ash, 7']);
    log(sub, receipt('intake.docx', docx, plain, 'loss', { nativeBaseline: identity(nativeBytes),
      warnings: [{ reason: 'column-span-not-represented', section: '2. Combined', table: 2, bodyRow: 1, column: 1, columnSpan: 2 }] }));
    if (!sheet) {
      write('counts.xlsx', workbook());
      sheet = spreadsheetProjection(read('counts.xlsx'));
    }
    log(sub, sheet);
  });

  await t.test('2cd9da067e: distinct native identities and unavailable scan', {
    skip: !pdftotext && 'set AIO_OFFICE_PDFTOTEXT to observe native text availability',
  }, sub => {
    const retained = receipt('intake.docx', docx, nativeBytes, 'structure-observed', {
      locators: [{ section: section(native, 1) }, coordinate(1, 1)],
    });
    assert.equal(text(bodyRows(firstTable(native))[0][1][0]), 'Ash');
    assert.equal(scan.status, 'unavailable');
    assert.equal(scan.ocr, 'not-run');
    assert.equal(new Set([retained, scan].flatMap(item => [item.source.sha256, item.derivative.sha256])).size, 4);
    log(sub, retained);
    log(sub, scan);
  });
});
