import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const { AIO_OFFICE_PDFTOTEXT: pdftotext, AIO_OFFICE_SCRATCH: scratch } = process.env;
const limit = 64 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function read(path) {
  const info = lstatSync(path);
  assert.ok(info.isFile() && info.size <= limit, 'expected a bounded regular fixture file');
  return readFileSync(path);
}
function write(path, bytes) {
  writeFileSync(path, bytes, { flag: 'wx' });
  return sha(bytes);
}
function pinned(path, expected) {
  const bytes = read(path);
  assert.equal(sha(bytes), expected, 'fixture bytes changed since pinning');
  return bytes;
}
function withScratch(t) {
  assert.ok(isAbsolute(scratch), 'select an absolute AIO_OFFICE_SCRATCH');
  const dir = mkdtempSync(join(scratch, 'aio-supplement-formats-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function extractText(dir, file) {
  assert.ok(isAbsolute(pdftotext) && /^pdftotext(?:\.exe)?$/i.test(basename(pdftotext)),
    'select a trusted absolute path to pdftotext');
  const env = { TEMP: dir, TMP: dir, TMPDIR: dir, HOME: dir, LC_ALL: 'C' };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  const result = spawnSync(pdftotext, ['-f', '1', '-l', '1', '-enc', 'UTF-8', '-nopgbrk', file, '-'], {
    cwd: dir, env, shell: false, windowsHide: true, timeout: 15_000, maxBuffer: limit, encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim().split(/\s+/);
}

// Stored ZIP pattern adapted from native-office-lineage.test.mjs. Only fixed ASCII XML parts,
// no extraction, compression, relationships to outside resources, or general document parsing.
function crc32(data) {
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ -1) >>> 0;
}
function zip(parts) {
  const locals = [], central = [];
  let offset = 0;
  for (const [key, xml] of parts) {
    const name = Buffer.from(key), data = Buffer.from(xml), crc = crc32(data);
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); c.writeUInt32LE(0x02014b50);
    l.writeUInt16LE(20, 4); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
    l.writeUInt16LE(33, 12); c.writeUInt16LE(33, 14);
    l.writeUInt32LE(crc, 14); c.writeUInt32LE(crc, 16);
    l.writeUInt32LE(data.length, 18); l.writeUInt32LE(data.length, 22);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24);
    l.writeUInt16LE(name.length, 26); c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    locals.push(l, name, data);
    central.push(c, name);
    offset += l.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(parts.size, 8); end.writeUInt16LE(parts.size, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
function unzip(bytes) {
  const parts = new Map();
  let p = 0;
  while (p + 30 <= bytes.length && bytes.readUInt32LE(p) === 0x04034b50) {
    assert.ok(parts.size < 16);
    assert.equal(bytes.readUInt16LE(p + 8), 0);
    const start = p + 30 + bytes.readUInt16LE(p + 26);
    const end = start + bytes.readUInt32LE(p + 18);
    assert.ok(end <= bytes.length);
    const name = bytes.toString('utf8', p + 30, start);
    assert.ok(!parts.has(name) && /^[\w./\[\]-]+$/.test(name));
    parts.set(name, bytes.toString('utf8', start, end));
    p = end;
  }
  assert.ok(parts.size && zip(parts).equals(bytes), 'invalid fixed ZIP layout, central directory or CRC');
  return parts;
}

const op = 'http://schemas.openxmlformats.org';
const office = `${op}/officeDocument/2006/relationships`;
const mime = 'application/vnd.openxmlformats-officedocument.';
const relationship = (type, target) => `<Relationships xmlns="${op}/package/2006/relationships"><Relationship Id="rId1" Type="${office}/${type}" Target="${target}"/></Relationships>`;
function packageXml(main, extras) {
  const types = extras.filter(([, kind]) => kind);
  return zip(new Map([
    ['[Content_Types].xml', `<Types xmlns="${op}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${types.map(([part, kind]) => `<Override PartName="/${part}" ContentType="${mime}${kind}+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', relationship('officeDocument', main)],
    ...extras.map(([part, , xml]) => [part, xml]),
  ]));
}
const wordPart = 'word/document.xml';
const wordHeaderSite = '<w:tr><w:tc><w:p><w:r><w:t>Group';
const wordHeaderPatch = wordHeaderSite.replace('<w:tr>', '<w:tr><w:trPr><w:tblHeader/></w:trPr>');
function word() {
  const cell = text => `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
  return packageXml(wordPart, [
    [wordPart, 'wordprocessingml.document.main', `<w:document xmlns:w="${op}/wordprocessingml/2006/main"><w:body><w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="1600"/></w:tblGrid><w:tr>${cell('Group')}</w:tr><w:tr>${cell('Ash')}</w:tr></w:tbl></w:body></w:document>`],
  ]);
}
const slidePart = 'ppt/slides/slide1.xml';
function deck() {
  const p = `${op}/presentationml/2006/main`, a = `${op}/drawingml/2006/main`;
  return packageXml('ppt/presentation.xml', [
    ['ppt/presentation.xml', 'presentationml.presentation.main', `<p:presentation xmlns:p="${p}" xmlns:r="${office}"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', null, relationship('slide', 'slides/slide1.xml')],
    [slidePart, 'presentationml.slide', `<p:sld xmlns:p="${p}" xmlns:a="${a}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Heading"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="400000" y="400000"/><a:ext cx="6000000" cy="600000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Sample counts</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`],
  ]);
}
const sheetPart = 'xl/worksheets/sheet1.xml', tablePart = 'xl/tables/table1.xml';
function workbook() {
  const main = `${op}/spreadsheetml/2006/main`;
  const cell = (addr, text) => `<c r="${addr}" t="inlineStr"><is><t>${text}</t></is></c>`;
  return packageXml('xl/workbook.xml', [
    ['xl/workbook.xml', 'spreadsheetml.sheet.main', `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Counts" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', null, relationship('worksheet', 'worksheets/sheet1.xml')],
    [sheetPart, 'spreadsheetml.worksheet', `<worksheet xmlns="${main}" xmlns:r="${office}"><sheetData><row r="1">${cell('A1', 'Group')}</row><row r="2">${cell('A2', 'Ash')}</row></sheetData><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`],
    ['xl/worksheets/_rels/sheet1.xml.rels', null, relationship('table', '../tables/table1.xml')],
    [tablePart, 'spreadsheetml.table', `<table xmlns="${main}" id="1" name="Groups" displayName="Groups" ref="A1:A2" headerRowCount="1"><tableColumns count="1"><tableColumn id="1" name="Group"/></tableColumns></table>`],
  ]);
}

// One real tagged page with MCIDs and an intentionally unassociated TH, based on the
// xref/stream construction pattern in native-office-lineage.test.mjs.
function tablePdf(scope = '') {
  const content = '/TH <</MCID 0>> BDC BT /F1 12 Tf 30 100 Td (Group) Tj ET EMC\n/TD <</MCID 1>> BDC BT /F1 12 Tf 30 80 Td (Ash) Tj ET EMC';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /StructTreeRoot 6 0 R /Lang (en) >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 150] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /StructParents 0 /Tabs /S >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /StructTreeRoot /K 7 0 R /ParentTree 12 0 R /ParentTreeNextKey 1 >>',
    '<< /Type /StructElem /S /Table /P 6 0 R /K [8 0 R 9 0 R] >>',
    '<< /Type /StructElem /S /TR /P 7 0 R /K [10 0 R] >>',
    '<< /Type /StructElem /S /TR /P 7 0 R /K [11 0 R] >>',
    `<< /Type /StructElem /S /TH /P 8 0 R /Pg 3 0 R /K 0${scope} >>`,
    '<< /Type /StructElem /S /TD /P 9 0 R /Pg 3 0 R /K 1 >>',
    '<< /Nums [0 [10 0 R 11 0 R]] >>',
  ];
  let body = '%PDF-1.7\n';
  const offsets = objects.map((value, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${value}\nendobj\n`;
    return offset;
  });
  return Buffer.from(`${body}xref\n0 13\n0000000000 65535 f \n${offsets.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 13 /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`, 'ascii');
}

const finding = (id, locator, state) => ({ id, locator, state });
function pdfReview(bytes) {
  const pdf = bytes.toString('ascii');
  assert.match(pdf, /6 0 obj\n<< \/Type \/StructTreeRoot \/K 7 0 R \/ParentTree 12 0 R/);
  assert.match(pdf, /7 0 obj\n<< \/Type \/StructElem \/S \/Table \/P 6 0 R \/K \[8 0 R 9 0 R\]/);
  assert.match(pdf, /8 0 obj\n<< \/Type \/StructElem \/S \/TR \/P 7 0 R \/K \[10 0 R\]/);
  assert.match(pdf, /12 0 obj\n<< \/Nums \[0 \[10 0 R 11 0 R\]\]/);
  const header = pdf.match(/\n10 0 obj\n<< \/Type \/StructElem \/S \/TH \/P 8 0 R \/Pg 3 0 R \/K 0(.*?) >>\nendobj/);
  assert.ok(header, 'expected the table-header element for page 1 MCID 0');
  assert.ok(['', ' /A << /O /Table /Scope /Column >>'].includes(header[1]));
  return [finding('PDF.TH.ASSOCIATION', 'page 1 / table 1 / TH 10 0 R (MCID 0)', header[1] ? 'metadata-present' : 'unassociated-header'),
    finding('PDF.READING-ORDER', 'page 1', 'manual-open')];
}
function workbookReview(bytes) {
  const parts = unzip(bytes);
  const sheet = parts.get('xl/workbook.xml').match(/<sheet name="(Counts)" sheetId="1" r:id="rId1"\/>/);
  assert.ok(sheet);
  assert.equal(parts.get('xl/_rels/workbook.xml.rels'), relationship('worksheet', 'worksheets/sheet1.xml'));
  assert.match(parts.get(sheetPart), /<tablePart r:id="rId1"\/>/);
  assert.equal(parts.get('xl/worksheets/_rels/sheet1.xml.rels'), relationship('table', '../tables/table1.xml'));
  const table = parts.get(tablePart).match(/<table [^>]+ ref="(A1:A2)" headerRowCount="1">/);
  assert.ok(table);
  return finding('XLSX.TABLE.REVIEW', `${sheet[1]}!${table[1]}`, 'manual-open');
}
function officeReview(bytes, format) {
  const parts = unzip(bytes);
  if (format === 'docx') {
    assert.equal(parts.get('_rels/.rels'), relationship('officeDocument', wordPart));
    const row = parts.get(wordPart).match(/<w:tbl>.*?<w:tr>(.*?)<\/w:tr>/)?.[1];
    assert.match(row, /<w:t>Group<\/w:t>/);
    const marked = row.includes('<w:trPr><w:tblHeader/></w:trPr>');
    return [finding('DOCX.TABLE.HEADER', 'word/document.xml / table 1 / row 1', marked ? 'metadata-present' : 'missing-header'),
      finding('DOCX.READING-ORDER', 'word/document.xml / table 1', 'manual-open')];
  }
  assert.equal(format, 'pptx');
  assert.match(parts.get('ppt/presentation.xml'), /<p:sldId id="256" r:id="rId1"\/>/);
  assert.equal(parts.get('ppt/_rels/presentation.xml.rels'), relationship('slide', 'slides/slide1.xml'));
  const shape = parts.get(slidePart).match(/<p:sp>(.*?)<\/p:sp>/)?.[1];
  assert.match(shape, /<a:t>Sample counts<\/a:t>/);
  const marked = shape.includes('<p:nvPr><p:ph type="title"/></p:nvPr>');
  return [finding('PPTX.SLIDE.TITLE', 'ppt/slides/slide1.xml / slide 1', marked ? 'metadata-present' : 'missing-title'),
    finding('PPTX.READING-ORDER', 'ppt/slides/slide1.xml / slide 1', 'manual-open')];
}
function review(format, bytes) {
  switch (format) {
    case 'pdf': return pdfReview(bytes);
    case 'xlsx': return [workbookReview(bytes)];
    case 'docx':
    case 'pptx': return officeReview(bytes, format);
    default: return [finding('FORMAT.UNSUPPORTED', format, 'manual-open')];
  }
}
function repairPart(bytes, part, from, to) {
  const parts = unzip(bytes), xml = parts.get(part);
  assert.equal(xml.split(from).length, 2, 'expected exactly one repair site');
  parts.set(part, xml.replace(from, to));
  return zip(parts);
}

test('S-b64e1f95571cbc1d: supplement format metadata and open manual checks', {
  skip: !scratch && 'set AIO_OFFICE_SCRATCH to opt in', timeout: 45_000,
}, async t => {
  const dir = withScratch(t);
  const unsupported = review('odt');
  assert.deepEqual(unsupported, [finding('FORMAT.UNSUPPORTED', 'odt', 'manual-open')]);
  t.diagnostic(JSON.stringify({ unsupported }));
  await t.test('df870ea5d34d: observe PDF bytes and XLSX table, keeping manual checks open', {
    skip: !pdftotext && 'set AIO_OFFICE_PDFTOTEXT; native PDF observation is open',
  }, sub => {
    const defective = 'table.pdf', fixed = 'table-repaired.pdf';
    const pin = write(join(dir, defective), tablePdf());
    const issue = finding('PDF.TH.ASSOCIATION', 'page 1 / table 1 / TH 10 0 R (MCID 0)', 'unassociated-header');
    const manual = finding('PDF.READING-ORDER', 'page 1', 'manual-open');
    assert.deepEqual(review('pdf', pinned(join(dir, defective), pin)), [issue, manual]);
    const goodPin = write(join(dir, fixed), tablePdf(' /A << /O /Table /Scope /Column >>'));
    assert.notEqual(goodPin, pin);
    const repaired = { ...issue, state: 'metadata-present' };
    assert.deepEqual(review('pdf', pinned(join(dir, fixed), goodPin)), [repaired, manual]);
    for (const file of [defective, fixed]) assert.deepEqual(extractText(dir, file), ['Group', 'Ash']);
    assert.deepEqual(review('pdf', pinned(join(dir, defective), pin)), [issue, manual]);
    const worksheet = join(dir, 'counts.xlsx'), xlsxPin = write(worksheet, workbook());
    const [table] = review('xlsx', pinned(worksheet, xlsxPin));
    assert.deepEqual(table, finding('XLSX.TABLE.REVIEW', 'Counts!A1:A2', 'manual-open'));
    sub.diagnostic(JSON.stringify({ pin, goodPin, xlsxPin, issue, repaired, manual, table,
      pdfText: 'observed, not semantic reading order', sight: 'not-run', assistiveTechnology: 'not-run' }));
  });
  await t.test('f32b5b99b8c1: retain original findings and rescan DOCX and PPTX corrections', sub => {
    const cases = [
      ['docx', word(), wordPart, wordHeaderSite, wordHeaderPatch,
        finding('DOCX.TABLE.HEADER', 'word/document.xml / table 1 / row 1', 'missing-header'),
        finding('DOCX.READING-ORDER', 'word/document.xml / table 1', 'manual-open')],
      ['pptx', deck(), slidePart, '<p:cNvSpPr/><p:nvPr/>', '<p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr>',
        finding('PPTX.SLIDE.TITLE', 'ppt/slides/slide1.xml / slide 1', 'missing-title'),
        finding('PPTX.READING-ORDER', 'ppt/slides/slide1.xml / slide 1', 'manual-open')],
    ];
    for (const [format, bytes, part, from, to, issue, manual] of cases) {
      const original = join(dir, `original.${format}`), fixed = join(dir, `repaired.${format}`);
      const pin = write(original, bytes), retained = review(format, pinned(original, pin));
      assert.deepEqual(retained, [issue, manual]);
      const goodPin = write(fixed, repairPart(pinned(original, pin), part, from, to));
      assert.notEqual(goodPin, pin);
      const repaired = { ...issue, state: 'metadata-present' };
      assert.deepEqual(review(format, pinned(fixed, goodPin)), [repaired, manual]);
      assert.deepEqual(review(format, pinned(original, pin)), retained);
      sub.diagnostic(JSON.stringify({ pin, goodPin, issue, repaired, manual, sight: 'not-run', assistiveTechnology: 'not-run' }));
    }
  });
});

// Discover only the fixed submission scope. Exclusions are recorded before opening any bytes.
const routes = new Map([['docx', 'word'], ['pdf', 'pdf'], ['xlsx', 'workbook'], ['pptx', 'presentation']]);
function snapshot(root) {
  const eligible = new Map(), excluded = new Map();
  function walk(dir, prefix) {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = `${prefix}${entry.name}`, lower = entry.name.toLowerCase();
      const suffix = /\.([a-z0-9]+)$/.exec(lower)?.[1], full = join(dir, entry.name);
      if (!prefix && lower !== 'submission') excluded.set(path, 'out-of-scope');
      else if (lower === 'scratch' || lower.startsWith('~') || ['tmp', 'bak'].includes(suffix)) excluded.set(path, 'temporary');
      else if (entry.isDirectory()) walk(full, `${path}/`);
      else if (!entry.isFile()) excluded.set(path, 'not-regular-file');
      else if (!routes.has(suffix)) excluded.set(path, 'unsupported-format');
      else eligible.set(path, { format: routes.get(suffix), pin: sha(read(full)) });
    }
  }
  walk(root, '');
  return { eligible, excluded };
}
function compare(before, after) {
  const routed = [], excluded = new Map(after.excluded);
  for (const [path, { format, pin }] of after.eligible) {
    const priorPin = before.eligible.get(path)?.pin ?? null;
    if (priorPin === pin) excluded.set(path, 'unchanged');
    else routed.push({ path, format, change: priorPin ? 'changed' : 'new', priorPin, pin });
  }
  return { routed, excluded };
}

test('b7a709d1d6cf: discover and compare two successive scoped revisions', {
  skip: !scratch && 'set AIO_OFFICE_SCRATCH to opt in',
}, t => {
  const dir = withScratch(t), scope = join(dir, 'submission');
  mkdirSync(join(scope, 'scratch'), { recursive: true });
  mkdirSync(join(dir, 'private'));
  const untouched = Buffer.alloc(limit + 1); // would fail the byte bound if exclusions were opened
  for (const path of ['submission/scratch/hold.docx', 'submission/~lock.docx', 'submission/notes.odt', 'private/outside.pdf']) {
    write(join(dir, path), untouched);
  }
  write(join(scope, 'table.pdf'), tablePdf());
  const doc = join(scope, 'groups.docx'), original = word();
  const oldPin = write(doc, original), before = snapshot(dir);
  rmSync(doc);
  const newPin = write(doc, repairPart(original, wordPart, wordHeaderSite, wordHeaderPatch));
  const revised = snapshot(dir), first = compare(before, revised);
  const excluded = new Map([
    ['private', 'out-of-scope'], ['submission/scratch', 'temporary'], ['submission/~lock.docx', 'temporary'],
    ['submission/notes.odt', 'unsupported-format'], ['submission/table.pdf', 'unchanged'],
  ]);
  assert.deepEqual(first, { routed: [{ path: 'submission/groups.docx', format: 'word', change: 'changed', priorPin: oldPin, pin: newPin }], excluded });
  const workbookPin = write(join(scope, 'counts.xlsx'), workbook());
  const second = compare(revised, snapshot(dir));
  assert.deepEqual(second, { routed: [{ path: 'submission/counts.xlsx', format: 'workbook', change: 'new', priorPin: null, pin: workbookPin }],
    excluded: new Map([...excluded, ['submission/groups.docx', 'unchanged']]) });
  t.diagnostic(JSON.stringify({ first: { ...first, excluded: [...first.excluded] }, second: { ...second, excluded: [...second.excluded] } }));
});
