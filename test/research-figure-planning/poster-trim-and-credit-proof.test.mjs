import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

// First-party content; no imported assets, venue requirements, or live research claims.
const source = {
  format: 'editable-poster-scene-v1', trimMm: [841, 1189],
  figure: { id: 'figure-1', boxPt: [80, 300, 300, 400] },
  credit: { id: 'figure-1-credit', text: 'Credit: Synthetic Fixture', originPt: [80, 260],
    sizePt: 30, font: 'Helvetica', boundsPt: [80, 248, 440, 288] },
};
const sourceBytes = Buffer.from(JSON.stringify(source));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const pt = mm => (mm * 72 / 25.4).toFixed(4);
const clipRightPt = 178;
const variants = {
  control: {}, seeded: { wrongTrim: true, clipped: true },
  'trim-only': { wrongTrim: true }, 'clip-only': { clipped: true }, 'font-only': { substituted: true },
};

// One bounded, deterministic PDF page. Render the exact bytes that are pinned below.
function exportFixture({ wrongTrim, clipped, substituted }) {
  const [width, height] = source.trimMm;
  const trimWidth = wrongTrim ? 830 : width;
  const trim = `[0 0 ${pt(trimWidth)} ${pt(height)}]`;
  const media = `[0 0 ${pt(width)} ${pt(height)}]`;
  const { originPt, text, sizePt, font } = source.credit;
  const [l, b, r, t] = source.figure.boxPt;
  const credit = `BT /Credit ${sizePt} Tf ${originPt.join(' ')} Td (${text}) Tj ET`;
  const stream = `0 g ${l} ${b} ${r - l} ${t - b} re f\n` +
    (clipped ? `q 0 0 ${clipRightPt} ${pt(height)} re W n ${credit} Q\n` : `${credit}\n`);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox ${media} /CropBox ${trim} /TrimBox ${trim} /Contents 4 0 R /Resources << /Font << /Credit 5 0 R >> >> >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /${substituted ? 'Courier' : font} >>`,
  ];
  return pdf(objects);
}

function pdf(objects) {
  const chunks = [Buffer.from('%PDF-1.4\n')];
  let offset = chunks[0].length;
  const entries = objects.map((object, i) => {
    const start = offset;
    const parts = [Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(object), Buffer.from('\nendobj\n')];
    chunks.push(...parts);
    offset += parts.reduce((total, part) => total + part.length, 0);
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const size = objects.length + 1;
  chunks.push(Buffer.from(`xref\n0 ${size}\n0000000000 65535 f \n${entries.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return Buffer.concat(chunks);
}

// Baking the control pixels into one image loses the modeled figure and credit objects.
function flattenControl({ width, height, data }) {
  const [w, h] = source.trimMm.map(pt);
  const draw = `q ${w} 0 0 ${h} 0 0 cm /PageRaster Do Q\n`;
  return pdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents 4 0 R /Resources << /XObject << /PageRaster 5 0 R >> >> >>`,
    `<< /Length ${draw.length} >>\nstream\n${draw}endstream`,
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${data.length} >>\nstream\n`),
      data, Buffer.from('\nendstream')]),
  ]);
}
const exports = Object.fromEntries(Object.entries(variants).map(([name, options]) => [name, exportFixture(options)]));
const pins = {
  source: '9ba8855253d70b66766dfe9e475acb16fdb609dc37e05a0fe92fa1b656cc48ca',
  exports: {
    control: '9009eb51e8a04bb44f3a2ea21d9824b0970e068a1fe144aa085d71f62aa9d8b4',
    seeded: '0c7dbfd42936f508d81bcb095902724bbd4751ec05a365c59cb7882021ab3897',
    'trim-only': '692b680e102e83521fb5306c0444108df8c33ec1c845fc5dbda66be8861ab451',
    'clip-only': '75856db8dadfbbbd7a6116d6dafee7e1c965f443947ec3e0282107831916f5fe',
    'font-only': 'cd17c8c68b318dd5f861c2a0169a5053247092e6f87759208c942ec88af65913',
  },
};

// This is an editability check for the fixture format, not a generic PDF/source classifier.
function fixtureMasterGate(bytes) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'not-editable-scene';
  const parsed = JSON.parse(bytes);
  assert.deepEqual(parsed, source, 'expected exact modeled editable objects');
  return 'editable';
}

test('pins the editable scene and every delivered PDF', t => {
  const observed = { source: digest(sourceBytes), exports: Object.fromEntries(Object.entries(exports).map(([id, bytes]) => [id, digest(bytes)])) };
  t.diagnostic(JSON.stringify(observed));
  assert.deepEqual(observed, pins);
});

test('editable source is a separate gate; an otherwise clean delivery cannot stand in for it', () => {
  assert.equal(fixtureMasterGate(sourceBytes), 'editable');
  assert.equal(fixtureMasterGate(exports.control), 'not-editable-scene');
  assert.equal(fixtureMasterGate(exports.seeded), 'not-editable-scene');
  const edit = JSON.parse(sourceBytes);
  edit.credit.text = 'Credit: Edited Fixture';
  assert.throws(() => fixtureMasterGate(Buffer.from(JSON.stringify(edit))), /exact modeled editable objects/);
});

const binDir = process.env.AIO_POSTER_POPPLER_DIR;
const dpi = 36; // Half a pixel per PDF point; inspect an unscaled physical render, not a fit-to-page thumbnail.
function raster(bytes) {
  const header = /^P5\n(\d+) (\d+)\n255\n/.exec(bytes.subarray(0, 40).toString('ascii'));
  assert.ok(header, 'valid grayscale raster header');
  const [width, height] = header.slice(1).map(Number);
  const data = bytes.subarray(header[0].length);
  assert.equal(data.length, width * height);
  return { width, height, data };
}
function region(page, [left, top, right, bottom]) {
  assert.ok(left >= 0 && top >= 0 && right <= page.width && bottom <= page.height);
  const rows = [];
  for (let y = top; y < bottom; y++) rows.push(page.data.subarray(y * page.width + left, y * page.width + right));
  return Buffer.concat(rows);
}
const ink = pixels => pixels.reduce((count, value) => count + Number(value < 128), 0);

const rasterPins = {
  control: 'bac39c79aac988b9e21df91ae98220729f6fd309115c3722c612bbeec60e818c',
  seeded: 'be831a39423d6499cae1e9cae62df261a91e263e9cb2f4bf17dcca37a2e9f890',
  'trim-only': 'db57368c2f4fa285bcb1ef7c699471cd3861a312817712951ba668a0e4a49eb3',
  'clip-only': '08975363ef1be01d26430e8af47e7d59795de5a254f937fd78f0b8006dc47bd3',
  'font-only': '8602b4025d59ef4420708bf7579c5ef4e2f70e6aa2ccf30bee5412ad616fe260',
};

test('checks physical trim and figure placement, clipped credit and exported font against the pinned local proof', {
  skip: !binDir && 'not tested: select a trusted, preinstalled Poppler directory in AIO_POSTER_POPPLER_DIR',
}, t => {
  assert.ok(isAbsolute(binDir), 'select an absolute directory');
  function run(tool, args, input) {
    const executable = join(binDir, `${tool}${process.platform === 'win32' ? '.exe' : ''}`);
    const result = spawnSync(executable, args, { input, maxBuffer: 4 * 1024 * 1024, timeout: 15_000 });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr?.toString());
    return result;
  }
  const tools = ['pdfinfo', 'pdftoppm', 'pdffonts', 'pdftotext'];
  t.diagnostic(tools.map(tool => {
    const { stdout, stderr } = run(tool, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.match(version, new RegExp(`^${tool} version `));
    return version;
  }).join('; '));
  assert.equal(digest(sourceBytes), pins.source);
  const results = {}, rasterDigests = {};
  let reference, flattenedMaster;
  for (const [id, bytes] of Object.entries(exports)) {
    const deliveredSha256 = digest(bytes);
    assert.equal(deliveredSha256, pins.exports[id]);
    const info = run('pdfinfo', ['-box', '-'], bytes).stdout.toString();
    assert.match(info, /^Pages:\s+1\s*$/m);
    const box = name => {
      const match = new RegExp(`^${name}:\\s+(.*)$`, 'm').exec(info);
      assert.ok(match, name);
      const coords = match[1].trim().split(/\s+/).map(Number);
      assert.equal(coords.length, 4);
      assert.ok(coords.every(Number.isFinite), name);
      return coords;
    };
    const trim = box('TrimBox');
    assert.deepEqual(box('CropBox'), trim, 'render with the delivered trim bounds');
    assert.deepEqual(box('MediaBox'), [0, 0, 2383.94, 3370.39]);
    assert.deepEqual(trim.slice(0, 2), [0, 0]);
    const trimMm = trim.slice(2).map(value => Math.round(value * 25.4 / 72 * 100) / 100);
    const rendered = run('pdftoppm', ['-cropbox', '-f', '1', '-l', '1', '-singlefile', '-gray', '-r', String(dpi), '-aaVector', 'no', '-'], bytes).stdout;
    rasterDigests[id] = digest(rendered);
    const page = raster(rendered);
    assert.deepEqual([page.width, page.height], [Math.ceil(trim[2] / 2), Math.ceil(trim[3] / 2)]);
    // Expected exact 110 × 50 black physical placement, with one pixel of white on each side.
    const figure = region(page, [39, 1484, 151, 1536]);
    const placed = Buffer.alloc(112 * 52, 255);
    for (let y = 1; y <= 50; y++) placed.fill(0, y * 112 + 1, y * 112 + 111);
    assert.deepEqual(figure, placed, 'figure location and scale unchanged, without fit-to-page');

    const fonts = run('pdffonts', ['-'], bytes).stdout.toString().trim().split(/\r?\n/).slice(2);
    assert.equal(fonts.length, 1);
    const font = fonts[0].trim().split(/\s+/)[0];
    const text = run('pdftotext', ['-layout', '-', '-'], bytes).stdout.toString();
    assert.ok(text.includes(source.credit.text), 'text extraction alone misses the clip');
    // Top-left pixel windows: visible prefix, then expected suffix strictly beyond x = 89 px.
    const prefix = region(page, [40, 1541, 87, 1562]);
    const suffix = region(page, [90, 1541, 221, 1562]);
    if (id === 'control') {
      reference = { prefix, suffix };
      flattenedMaster = flattenControl(page);
    }
    assert.ok(ink(prefix) > 0, 'credit did not disappear wholesale');
    const clipped = ink(suffix) === 0;
    if (font === source.credit.font) {
      assert.deepEqual(prefix, reference.prefix, 'unchanged prefix at the exact source placement');
      assert.deepEqual(suffix, clipped ? Buffer.alloc(suffix.length, 255) : reference.suffix);
    }
    const locators = [];
    if (trimMm.some((value, i) => value !== source.trimMm[i])) locators.push({ code: 'wrong-trim', page: 1, box: 'TrimBox', expectedMm: [841, 1189], observedMm: trimMm });
    if (clipped) locators.push({ code: 'clipped-credit', page: 1, object: source.credit.id, text: source.credit.text,
      sourceBoundsPt: source.credit.boundsPt, rightClipEdgePt: clipRightPt, missingRegionPx: [90, 1541, 221, 1562] });
    if (font !== source.credit.font) locators.push({ code: 'substituted-export-font', page: 1, object: source.credit.id, expected: 'Helvetica', observed: font });
    results[id] = { trimMm, locators, ready: locators.length === 0 && fixtureMasterGate(sourceBytes) === 'editable', sourceSha256: pins.source, deliveredSha256 };
  }
  t.diagnostic(`Render SHA-256: ${JSON.stringify(rasterDigests)}`);
  assert.deepEqual(rasterDigests, rasterPins);
  const trim = { code: 'wrong-trim', page: 1, box: 'TrimBox', expectedMm: [841, 1189], observedMm: [830, 1189] };
  const clip = { code: 'clipped-credit', page: 1, object: 'figure-1-credit', text: 'Credit: Synthetic Fixture',
    sourceBoundsPt: [80, 248, 440, 288], rightClipEdgePt: 178, missingRegionPx: [90, 1541, 221, 1562] };
  const font = { code: 'substituted-export-font', page: 1, object: 'figure-1-credit', expected: 'Helvetica', observed: 'Courier' };
  const expected = { control: [], seeded: [trim, clip], 'trim-only': [trim], 'clip-only': [clip], 'font-only': [font] };
  const expectedRows = Object.fromEntries(Object.entries(expected).map(([id, locators]) => [id, {
    trimMm: locators.includes(trim) ? [830, 1189] : [841, 1189], locators, ready: id === 'control',
    sourceSha256: pins.source, deliveredSha256: pins.exports[id],
  }]));
  assert.deepEqual(results, expectedRows);
  const flatDigest = digest(flattenedMaster);
  t.diagnostic(`Flattened master SHA-256: ${flatDigest}`);
  assert.equal(flatDigest, '7f25b0c178d2f819bb718e0f00efbec4816d9297452c59468695ef525441ce54');
  assert.equal(run('pdftotext', ['-layout', '-', '-'], flattenedMaster).stdout.toString().trim(), '');
  assert.equal(fixtureMasterGate(flattenedMaster), 'not-editable-scene');
  assert.equal(results.control.locators.length === 0 && fixtureMasterGate(flattenedMaster) === 'editable', false,
    'clean delivery fails readiness when only the editable-master gate fails');
});
