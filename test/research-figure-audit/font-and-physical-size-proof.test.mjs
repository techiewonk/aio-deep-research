import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const findings = {
  control: [], 'missing-glyph': ['missing-glyph'], 'wrong-size': ['wrong-size'],
  unembedded: ['unembedded'], 'low-contrast': ['low-contrast'], 'low-ppi': ['low-ppi'],
  'bilingual-size': ['missing-glyph', 'wrong-size'],
  'journal-font-ticks': ['low-contrast', 'unembedded'],
  'journal-font-ppi': ['unembedded', 'low-ppi'],
};
const cases = Object.keys(findings);
const has = (variant, defect) => findings[variant].includes(defect);
// Retained fixture digests, not recomputed expectations from the current generator.
const pins = {
  control: ['541979c0c9d8dbf0f84b771776f08279d711d34a929d1ecf9ac7235ba34773ad', '13dbf9fb6a91cf6e2dfdd994fc8b15ac8a8c88cd9fe418ecf9bb471f78cd7815'],
  'missing-glyph': ['74ed8c2cbcae8c96d809ba02ded1cd135e0e8790b5380f8e3aa745fcf52810fe', '7d8ebadfccc1f11361a9c98986292a7e333605c967775da9a8c6c6c962e55750'],
  'wrong-size': ['95a353b1b4ba10b0fadd8329b047a005bcb3e162a9a5461444d8e8a899e9e487', '0d87a3b0548181e5a46407e7c7d200353c4cf3eebb3d6e1eb65dfb3898a3c1c1'],
  unembedded: ['38264ade0d930d005c5c01da936527154c901980d49b0391fdbb2a8e8a88496d', '13dbf9fb6a91cf6e2dfdd994fc8b15ac8a8c88cd9fe418ecf9bb471f78cd7815'],
  'low-contrast': ['6bea20475a400d70fb447f46e33ba14e0f5139cd08ed477aa5ca729e3048bcce', 'f9d4f392516a669c0e724efb0143f6a4d54bb4a687968b3f2ac8322ecad65de9'],
  'low-ppi': ['541979c0c9d8dbf0f84b771776f08279d711d34a929d1ecf9ac7235ba34773ad', 'c2e531e01035e0b6f94b9b56f700585f244929433f7c5b2a6fa1cc67a2d4bcf6'],
  'bilingual-size': ['a8db65330cb1afcc1fe87a5f18542bfbcbe8618f8cf64f5e395808062155ec20', '47d8981fed8243575934274063f1e51535859f3339b322182243a48f2b7159b3'],
  'journal-font-ticks': ['e2b424040b8660a070d1ff6c131b7e38cbbd4797d6a4beb550abb8bc27517aeb', 'f9d4f392516a669c0e724efb0143f6a4d54bb4a687968b3f2ac8322ecad65de9'],
  'journal-font-ppi': ['38264ade0d930d005c5c01da936527154c901980d49b0391fdbb2a8e8a88496d', 'c2e531e01035e0b6f94b9b56f700585f244929433f7c5b2a6fa1cc67a2d4bcf6'],
};

// Original synthetic daily counts; one series, no category palette or legend.
const source = { observations: [6, 12, 9, 15], xLabel: 'DAY 中', placementMm: [85, 51], minPpi: 300 };
const masks = {
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  zhong: ['0001000', '1111111', '1001001', '1001001', '1111111', '0001000', '0001000'],
};
const glyphRects = (name, x, y) => masks[name].flatMap((row, j) =>
  [...row].flatMap((on, i) => on === '1' ? [[x + i, y + 6 - j, 1, 1, 25]] : []));
const glyphOrigin = [55, 10];
const tickProbes = [[16, 25.75, 28], [16, 37.75, 40], [16, 49.75, 52]];
const tone = variant => has(variant, 'low-contrast') ? 204 : 25;
const physicalWidth = variant => has(variant, 'wrong-size') ? 80 : 85;
const scene = variant => [
  [19, 25, 70, 0.5, 100], [19, 25, 0.5, 28, 100],
  ...[25, 37, 49].map(y => [15, y, 4, 1.5, tone(variant)]),
  ...source.observations.map((count, i) => [26 + 16 * i, 25 + count * 1.5, 2, 2, 25]),
];

function makePdf(variant) {
  const rect = ([x, y, w, h, gray]) => `${(gray / 255).toFixed(8)} g ${x} ${y} ${w} ${h} re f`;
  const stream = (data, dict = '') => `<< ${dict} /Length ${Buffer.byteLength(data)} >>\nstream\n${data}\nendstream`;
  const scale = physicalWidth(variant) * 72 / 2540;
  const latin = has(variant, 'unembedded') ? '6' : '5';
  const pageArt = [
    `q ${scale.toFixed(9)} 0 0 ${scale.toFixed(9)} 0 0 cm`,
    ...scene(variant).map(rect),
    '0.09803922 g BT /Latin 10 Tf 31 10 Td (DAY) Tj ET',
    `BT /Cjk 10 Tf ${glyphOrigin.join(' ')} Td (Z) Tj ET Q`,
  ].join('\n');
  const type3 = (chars, encoding, first, last, widths, unicodeRef) =>
    `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 8 7] /FontMatrix [.1 0 0 .1 0 0] /Resources << >> /CharProcs << ${chars} >> /Encoding << /Type /Encoding /Differences [${encoding}] >> /FirstChar ${first} /LastChar ${last} /Widths [${widths}]${unicodeRef ? ` /ToUnicode ${unicodeRef} 0 R` : ''} >>`;
  const glyph = (name, advance) => stream(`${advance} 0 0 0 8 7 d1\n${glyphRects(name, 0, 0).map(([x, y, w, h]) => `${x} ${y} ${w} ${h} re f`).join('\n')}`);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(100 * scale).toFixed(6)} ${(60 * scale).toFixed(6)}] /Resources << /Font << /Latin ${latin} 0 R /Cjk 7 0 R >> >> /Contents 4 0 R >>`,
    stream(pageArt),
    type3('/A 8 0 R /D 9 0 R /Y 10 0 R', '65 /A 68 /D 89 /Y', 65, 89,
      Array.from({ length: 25 }, (_, i) => [0, 3, 24].includes(i) ? 6 : 0).join(' ')),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    type3('/zhong 11 0 R /.notdef 12 0 R', `90 /${has(variant, 'missing-glyph') ? '.notdef' : 'zhong'}`, 90, 90, '8', 13),
    glyph('A', 6), glyph('D', 6), glyph('Y', 6), glyph('zhong', 8), stream('8 0 0 0 8 7 d1'),
    stream([
      '/CIDInit /ProcSet findresource begin', '12 dict begin', 'begincmap',
      '/CIDSystemInfo << /Registry (Synthetic) /Ordering (Unicode) /Supplement 0 >> def',
      '/CMapName /SyntheticUnicode def', '/CMapType 2 def',
      '1 begincodespacerange', '<00> <FF>', 'endcodespacerange',
      '1 beginbfchar', '<5A> <4E2D>', 'endbfchar', 'endcmap',
      'CMapName currentdict /CMap defineresource pop', 'end', 'end',
    ].join('\n')),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((obj, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  return Buffer.from(`${pdf}xref\n0 ${size}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

const pngMagic = Buffer.from('89504e470d0a1a0a', 'hex');
const u32 = value => { const bytes = Buffer.alloc(4); bytes.writeUInt32BE(value); return bytes; };
const crc32 = bytes => {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (~crc) >>> 0;
};
const chunk = (tag, data) => {
  const body = Buffer.concat([Buffer.from(tag), data]);
  return Buffer.concat([u32(data.length), body, u32(crc32(body))]);
};

// Stored DEFLATE blocks avoid relying on encoder/version-specific output for the PNG pins.
function storeZlib(raw) {
  const blocks = [Buffer.from([0x78, 0x01])];
  let a = 1, b = 0;
  for (let start = 0; start < raw.length; start += 65535) {
    const data = raw.subarray(start, start + 65535);
    const header = Buffer.alloc(5);
    header[0] = start + data.length === raw.length ? 1 : 0;
    header.writeUInt16LE(data.length, 1);
    header.writeUInt16LE(data.length ^ 65535, 3);
    blocks.push(header, data);
    for (const byte of data) { a = (a + byte) % 65521; b = (b + a) % 65521; }
  }
  return Buffer.concat([...blocks, u32((b * 65536) + a)]);
}

function makePng(variant) {
  const width = has(variant, 'low-ppi') ? 510 : 1020;
  const height = width * 0.6;
  const pixelsPerM = width * 1000 / physicalWidth(variant);
  const rows = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  const art = [...scene(variant), ...[...'DAY'].flatMap((name, i) => glyphRects(name, 31 + 6 * i, 10)),
    ...(has(variant, 'missing-glyph') ? [] : glyphRects('zhong', ...glyphOrigin))];
  const at = n => Math.round(n * width / 100);
  for (const [x, y, w, h, gray] of art) {
    for (let j = at(60 - y - h); j < at(60 - y); j++) {
      const row = j * (width + 1) + 1;
      rows.fill(gray, row + at(x), row + at(x + w));
    }
  }
  return Buffer.concat([pngMagic,
    chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 0, 0, 0, 0])])),
    chunk('pHYs', Buffer.concat([u32(pixelsPerM), u32(pixelsPerM), Buffer.from([1])])),
    chunk('IDAT', storeZlib(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

function readFixturePng(bytes) {
  assert.deepEqual(bytes.subarray(0, 8), pngMagic);
  const payloads = {};
  let offset = 8;
  for (const tag of ['IHDR', 'pHYs', 'IDAT', 'IEND']) {
    const size = bytes.readUInt32BE(offset);
    const end = offset + 8 + size;
    assert.equal(bytes.toString('ascii', offset + 4, offset + 8), tag);
    assert.equal(crc32(bytes.subarray(offset + 4, end)), bytes.readUInt32BE(end));
    payloads[tag] = bytes.subarray(offset + 8, end);
    offset = end + 4;
  }
  assert.equal(offset, bytes.length);
  assert.equal(payloads.IHDR.length, 13);
  assert.deepEqual([...payloads.IHDR.subarray(8)], [8, 0, 0, 0, 0]);
  assert.equal(payloads.pHYs.length, 9);
  assert.equal(payloads.pHYs[8], 1);
  assert.equal(payloads.IEND.length, 0);
  const width = payloads.IHDR.readUInt32BE(0), height = payloads.IHDR.readUInt32BE(4);
  const mm = [width / payloads.pHYs.readUInt32BE(0) * 1000, height / payloads.pHYs.readUInt32BE(4) * 1000];
  const rows = inflateSync(payloads.IDAT, { maxOutputLength: (width + 1) * height });
  assert.equal(rows.length, (width + 1) * height);
  for (let y = 0; y < height; y++) assert.equal(rows[y * (width + 1)], 0);
  return { pixels: [width, height], mm, grayAt: (fx, fy) => rows[Math.floor(fy * height) * (width + 1) + 1 + Math.floor(fx * width)] };
}

const fixture = variant => { const pdf = makePdf(variant), png = makePng(variant); return { pdf, png, hashes: [sha(pdf), sha(png)] }; };
const fixtures = Object.fromEntries(cases.map(variant => [variant, fixture(variant)]));
const sizeOk = mm => mm.every((value, i) => Math.abs(value - source.placementMm[i]) <= 0.1);
const linear = code => code / 255 <= 0.04045 ? code / 255 / 12.92 : ((code / 255 + 0.055) / 1.055) ** 2.4;
function measureInk(at) {
  // Independent probes: 中's center stem, closed box, counter and blank corner.
  const glyph = [[3, 0], [0, 2], [6, 3], [3, 6], [1, 3], [0, 0]].map(([x, y]) =>
    at(glyphOrigin[0] + x + 0.5, glyphOrigin[1] + y + 0.5));
  assert.ok(glyph.slice(4).every(value => value === 255), 'glyph counters/corner remain white');
  const ticks = tickProbes.map(([x, y, bgY]) => {
    const tick = at(x, y), backing = at(x, bgY);
    assert.equal(backing, 255);
    assert.ok(tick < backing, 'tick is present');
    return { tick, backing, contrast: (linear(backing) + 0.05) / (linear(tick) + 0.05) };
  });
  const markInk = [[27, 35], [43, 44], [59, 39.5], [75, 48.5]].map(([x, y]) => at(x, y));
  assert.deepEqual(markInk, [25, 25, 25, 25], 'fixed synthetic data marks remain visible');
  return { glyph, ticks, worstTickContrast: Math.min(...ticks.map(t => t.contrast)), markInk };
}
function inkFindings(ink) {
  const strokes = ink.glyph.slice(0, 4);
  const missing = strokes.every(value => value === 255);
  if (!missing) assert.ok(strokes.every(value => value <= 40), 'expected 中 strokes, not arbitrary ink');
  return [...(missing ? ['missing-glyph'] : []), ...(ink.worstTickContrast < 3 ? ['low-contrast'] : [])];
}

test('pre-retained SHA-256 pins bind each exact PDF/PNG pair', t => {
  const observed = Object.fromEntries(cases.map(name => [name, fixtures[name].hashes]));
  t.diagnostic(JSON.stringify(observed));
  assert.deepEqual(observed, pins);
  for (const name of cases.slice(1)) assert.notDeepEqual(pins[name], pins.control);
  for (const [index, name] of [[0, 'pdf'], [1, 'png']]) {
    const changed = Buffer.from(fixtures.control[name]);
    changed[0] ^= 1;
    assert.notEqual(sha(changed), pins.control[index]);
  }
});

test('decodes pinned final PNGs: glyph pixels, intrinsic size, ticks and placed PPI', t => {
  for (const variant of cases) {
    const { png, hashes } = fixtures[variant];
    assert.equal(sha(png), pins[variant][1]);
    const { pixels, mm, grayAt } = readFixturePng(png);
    const ppi = pixels.map((px, i) => px * 25.4 / source.placementMm[i]);
    const ink = measureInk((x, y) => grayAt(x / 100, 1 - y / 60));
    const actual = [...inkFindings(ink), ...(!sizeOk(mm) ? ['wrong-size'] : []),
      ...(Math.min(...ppi) < source.minPpi ? ['low-ppi'] : [])];
    assert.deepEqual(actual, findings[variant].filter(value => value !== 'unembedded'), variant);
    t.diagnostic(JSON.stringify({ variant, pngSha256: hashes[1], pixels, intrinsicMm: mm, placedMm: source.placementMm, ppi, ...ink, findings: actual }));
  }
});

const tools = Object.fromEntries(['pdftoppm', 'pdftotext', 'pdffonts'].map(name => [name, process.env[`FIGURE_PROOF_${name.toUpperCase()}`]]));
const absent = Object.keys(tools).filter(name => !tools[name]);
const renderArgs = ['-f', '1', '-l', '1', '-singlefile', '-r', '304.8', '-aa', 'no', '-aaVector', 'no', '-'];
function run(name, args, input) {
  assert.ok(isAbsolute(tools[name]), `select an explicit absolute path to trusted, preinstalled ${name}`);
  const r = spawnSync(tools[name], args, { input, maxBuffer: 4 * 1024 * 1024, timeout: 15_000, windowsHide: true });
  assert.equal(r.status, 0, r.error?.message ?? r.stderr?.toString());
  return r;
}

function readPpm(bytes) {
  const header = /^P6\r?\n(\d+) (\d+)\r?\n255\r?\n/.exec(bytes.subarray(0, 50).toString('ascii'));
  assert.ok(header, 'expected raw RGB PPM');
  const width = +header[1], height = +header[2];
  assert.equal(bytes.length, header[0].length + width * height * 3);
  return { pixels: [width, height], grayAt: (x, y) => {
    const start = header[0].length + 3 * (Math.floor(y) * width + Math.floor(x));
    const [r, g, b] = bytes.subarray(start, start + 3);
    assert.ok(Number.isInteger(r) && r === g && g === b);
    return r;
  } };
}

test('measures pinned final PDFs with selected Poppler tools', { skip: absent.length ? `not-tested: select trusted, preinstalled ${absent.join(', ')}` : false }, t => {
  const versions = Object.keys(tools).map(name => {
    const { stdout, stderr } = run(name, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(version.startsWith(`${name} version `));
    return version;
  });
  t.diagnostic(JSON.stringify({ versions, source, renderArgs }));
  for (const variant of cases) {
    const { pdf, hashes } = fixtures[variant];
    assert.equal(sha(pdf), pins[variant][0]);
    const image = run('pdftoppm', renderArgs, pdf);
    const text = run('pdftotext', ['-f', '1', '-l', '1', '-enc', 'UTF-8', '-bbox', '-', '-'], pdf);
    const fontResult = run('pdffonts', ['-f', '1', '-l', '1', '-'], pdf);
    const bbox = text.stdout.toString('utf8');
    const page = /<page width="([\d.]+)" height="([\d.]+)">/.exec(bbox);
    assert.ok(page, bbox);
    assert.match(bbox, />DAY<\/word>/u);
    assert.match(bbox, />中<\/word>/u, 'Unicode mapping stays present even when no Chinese glyph paints');
    const pts = page.slice(1).map(Number), mm = pts.map(pt => pt * 25.4 / 72);
    const rendered = readPpm(image.stdout);
    for (let i = 0; i < 2; i++) assert.ok(Math.abs(rendered.pixels[i] - mm[i] * 12) <= 1);
    const ink = measureInk((x, y) => rendered.grayAt(x / 100 * mm[0] * 12, (1 - y / 60) * mm[1] * 12));
    const fonts = fontResult.stdout.toString().trimEnd().split(/\r?\n/).slice(2).map(line => {
      const columns = /^(\S+)\s+.*?\s+(yes|no)\s+(yes|no)\s+(yes|no)\s+(\d+)\s+0\s*$/.exec(line);
      assert.ok(columns, line);
      return { name: columns[1], embedded: columns[2] === 'yes', object: +columns[5] };
    });
    assert.equal(fonts.length, 2);
    assert.ok(fonts.some(font => font.object === 7 && font.embedded), 'Chinese Type 3 CharProcs stay embedded');
    const actual = [...inkFindings(ink), ...(!sizeOk(mm) ? ['wrong-size'] : []),
      ...(fonts.some(font => !font.embedded) ? ['unembedded'] : [])];
    assert.deepEqual(actual, findings[variant].filter(value => value !== 'low-ppi'), variant);
    if (actual.includes('unembedded')) assert.deepEqual(fonts.filter(f => !f.embedded), [{ name: 'Helvetica', embedded: false, object: 6 }]);
    t.diagnostic(JSON.stringify({ variant, pdfSha256: hashes[0], renderSha256: sha(image.stdout), extractionSha256: sha(text.stdout),
      fontReportSha256: sha(fontResult.stdout), renderPixels: rendered.pixels, pagePt: pts, pageMm: mm, fonts, extractedChinese: '中', ...ink,
      warnings: [image, text, fontResult].map(r => r.stderr.toString().trim()).filter(Boolean), findings: actual }));
  }
});
