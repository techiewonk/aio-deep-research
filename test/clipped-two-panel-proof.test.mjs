import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';

// Original synthetic ledger: the supplied intervals are not estimated from the delays.
const ledger = {
  gainUnit: 'dB', delayUnit: 'ms', binWidth: 2,
  rows: [
    { name: 'Flint', gain: 3, interval: [1, 4], delays: [0, 2, 3, 6] },
    { name: 'Quartz', gain: 5, interval: [3, 6], delays: [1, 3, 4, 7] },
  ],
};
const variants = ['control', 'clipped-label', 'swapped-units', 'low-y-ppi'];
const bins = [0, 0, 0, 0];
for (const { delays } of ledger.rows) for (const delay of delays) bins[Math.floor(delay / ledger.binWidth)]++;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Retained byte expectations, not derived from the fixture at runtime.
const normalImagePin = 'fece4dc7dffc0c6c4195bb2a5b36e68a471626fc22c9f56ee689762b2fb14ca2';
const pins = {
  ledger: '491d8c98883958a4b1348d9abcc2de4055b4d3a01eaa33b612f16e846d23fb91',
  images: [normalImagePin, normalImagePin, normalImagePin,
    '36f4a85755ac47be080e06576725bb7ef536b1af3e597758d12b4290c077164f'],
  pdfs: [
    '454cfeb3fcc9268b3192f6ab08addde7cd5a25c95de8735a95a06b03cda6240d',
    '8e86dec7f888da5e4d663ee21ac0014114d3be145df0d42ec77ecdc9a1371b6a',
    '901fc87c97e49576f56d60916c48d584da96486de0aae3c7b581a6a050f900ec',
    'f46a10c0a66e1c0755838e8006bebd7d55f909a023d93cd55d97496f1775c94d',
  ],
};

// This writer has no inputs other than the four fixed fixture variants. Like the paired-panel
// proof, it emits a single PDF page with a vector panel and one raw grayscale image stream.
function makeProof(variant) {
  const rows = variant === 'low-y-ppi' ? 100 : 200;
  const samples = Buffer.alloc(400 * rows, 255);
  function fill(left, top, right, bottom, gray) {
    const x = pt => Math.round(pt * 400 / 96);
    const y = pt => Math.round(pt * rows / 48);
    for (let row = y(top); row < y(bottom); row++) {
      samples.fill(gray, row * 400 + x(left), row * 400 + x(right));
    }
  }
  fill(0, 46, 96, 46.6, 175);
  bins.forEach((count, i) => fill(3 + 24 * i, 46 - 9.1 * count, 21 + 24 * i, 46, 60));

  const text = (x, y, size, value) => `0.08 g BT /F1 ${size} Tf ${x} ${y} Td (${value.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const swap = variant === 'swapped-units';
  const gainX = value => 72 + 8 * value;
  const drawing = [
    text(24, 121, 12, 'A. Gain by sample'), text(165, 121, 12, 'B. Pooled delays'),
    text(24, 18, 9, `Interval legend: gain (${swap ? ledger.delayUnit : ledger.gainUnit})`),
    text(165, 18, 9, `Bin legend: width ${ledger.binWidth} (${swap ? ledger.gainUnit : ledger.delayUnit})`),
    text(78, 33, 9, `Gain (${ledger.gainUnit})`), text(199, 33, 9, `Delay (${ledger.delayUnit})`),
    text(165, 104, 9, 'Count'),
    'q 96 0 0 48 174 51 cm /Bins Do Q',
    '0.65 G 0.6 w 72 53 m 136 53 l S 174 53 m 174 92 l S',
    ...[0, 2, 4, 6, 8].flatMap((n, i) => [text(gainX(n) - 2, 44, 8, String(n)), text(172 + 24 * i, 44, 8, String(n))]),
    ...[1, 2, 3, 4].map(n => text(166, 50.5 + 9.1 * n, 8, String(n))),
  ];
  ledger.rows.forEach(({ name, gain, interval }, i) => {
    const y = 88 - 21 * i;
    const label = text(24, y - 3, 10, name);
    drawing.push(i === 1 && variant === 'clipped-label' ? `q 20 50 29 25 re W n ${label} Q` : label,
      `0.15 G 1.2 w ${gainX(interval[0])} ${y} m ${gainX(interval[1])} ${y} l S`,
      ...interval.map(n => `${gainX(n)} ${y - 3} m ${gainX(n)} ${y + 3} l S`),
      `0.15 g ${gainX(gain) - 2} ${y - 2} 4 4 re f`);
  });
  const stream = (spec, bytes) => Buffer.concat([
    Buffer.from(`<< ${spec} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from('\nendstream'),
  ]);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 144] /Resources << /Font << /F1 5 0 R >> /XObject << /Bins 6 0 R >> >> /Contents 4 0 R >>',
    stream('', Buffer.from(drawing.join('\n'))),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream(`/Type /XObject /Subtype /Image /Width 400 /Height ${rows} /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate false`, samples),
  ];
  const chunks = [Buffer.from('%PDF-1.4\n%'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  const size = () => chunks.reduce((sum, part) => sum + part.length, 0);
  const offsets = objects.map((object, i) => {
    const offset = size();
    chunks.push(Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(object), Buffer.from('\nendobj\n'));
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  chunks.push(Buffer.from(`xref\n0 7\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${size()}\n%%EOF\n`));
  return { pdf: Buffer.concat(chunks), samples };
}

const proofs = variants.map(makeProof);
test('pins the synthetic ledger, embedded image samples, and all four PDFs', t => {
  const observed = { ledger: sha(JSON.stringify(ledger)), images: proofs.map(({ samples }) => sha(samples)),
    pdfs: proofs.map(({ pdf }) => sha(pdf)) };
  t.diagnostic(JSON.stringify(observed));
  assert.deepEqual(bins, [2, 3, 1, 2]);
  assert.deepEqual(observed, pins);
});

const tools = {
  pdftoppm: process.env.FIGURE_PROOF_PDFTOPPM,
  pdfimages: process.env.FIGURE_PROOF_PDFIMAGES,
  pdftotext: process.env.FIGURE_PROOF_PDFTOTEXT,
};
const missing = Object.keys(tools).filter(tool => !tools[tool]);
const dpi = 300;
const width = 1200, height = 600;
const toPx = pt => Math.floor(pt * dpi / 72);
// PDF points: [left, bottom, right, top]. The label is isolated from the interval and ticks.
const label = [22, 61, 65, 74];
const clipX = 49;
const legendRegions = [[23, 14, 146, 28], [164, 14, 270, 28]];
const imageRegion = [174, 51, 270, 99];
const rasterBox = ([left, bottom, right, top]) => [toPx(left), toPx(144 - top), toPx(right) + 1, toPx(144 - bottom) + 1];

function pixels(pgm) {
  const header = Buffer.from(`P5\n${width} ${height}\n255\n`);
  assert.deepEqual(pgm.subarray(0, header.length), header);
  assert.equal(pgm.length, header.length + width * height);
  return pgm.subarray(header.length);
}

function inkIn(pix, box) {
  const [left, top, right, bottom] = rasterBox(box);
  let ink = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) if (pix[y * width + x] < 160) ink++;
  }
  return ink;
}

function differences(reference, raster, allowed) {
  const boxes = allowed.map(rasterBox);
  const counts = boxes.map(() => 0);
  for (let i = 0; i < raster.length; i++) {
    if (raster[i] === reference[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    const j = boxes.findIndex(([l, t, r, b]) => x >= l && x < r && y >= t && y < b);
    assert.notEqual(j, -1, `unexpected changed pixel (top-left origin): ${x},${y}`);
    counts[j]++;
  }
  assert.ok(counts.every(n => n > 0), 'every seeded region changes on the rendered page');
  return counts;
}

function checkMarks(pix) {
  const at = (x, y) => pix[toPx(144 - y) * width + toPx(x)];
  // Fixed probes for the visible caps and point estimates in the vector panel.
  for (const [left, point, right, y] of [[80, 96, 104, 88], [96, 112, 120, 67]]) {
    for (const x of [left, point, right]) assert.ok(at(x, y + 1) < 160, `interval mark at ${x},${y}`);
    assert.ok(at(left - 2, y) > 245 && at(right + 2, y) > 245, 'interval ends at the caps');
  }
  // Fixed probes for peak heights from the ledger (2, 3, 1, 2), not from the PDF writer.
  for (const [x, top] of [[186, 71.2], [210, 80.3], [234, 62.1], [258, 71.2]]) {
    assert.ok(at(x, top - 2) < 160 && at(x, top + 2) > 245, `histogram height at ${x}`);
  }
  for (const x of [198, 222, 246]) assert.ok(at(x, 58) > 245, `bin gap at ${x}`);
}

function readPlacement(text) {
  const rows = text.split(/\r?\n/).filter(line => /^\s*\d/.test(line)).map(line => line.trim().split(/\s+/));
  assert.equal(rows.length, 1, 'exactly one embedded image');
  const [page, index, type, w, h, color, components, bits, , interpolation, object, generation, x, y] = rows[0];
  assert.deepEqual([page, index, type, color, components, bits, interpolation, object, generation],
    ['1', '0', 'image', 'gray', '1', '8', 'no', '6', '0']);
  const values = { widthPx: +w, heightPx: +h, xPpi: +x, yPpi: +y };
  assert.ok(Object.values(values).every(v => Number.isSafeInteger(v) && v > 0));
  return values;
}

test('renders final-size PDF/raster pairs and isolates all three blockers', {
  skip: missing.length ? `not-tested: select trusted, preinstalled ${missing.join(', ')}` : false,
}, t => {
  const warnings = new Set();
  function run(tool, args, input) {
    assert.ok(isAbsolute(tools[tool]), `select an absolute path to ${tool}`);
    const result = spawnSync(tools[tool], args, { input, maxBuffer: 2 * 1024 * 1024, timeout: 15_000 });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr?.toString());
    if (input) for (const line of result.stderr.toString().trim().split(/\r?\n/)) if (line) warnings.add(line);
    return result;
  }
  const versions = Object.keys(tools).map(tool => {
    const { stdout, stderr } = run(tool, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(version.startsWith(`${tool} version `), `expected Poppler ${tool}`);
    return version;
  });
  const args = ['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', `${dpi}`, '-aaVector', 'no', '-'];
  const pages = proofs.map(({ pdf }, i) => {
    assert.equal(sha(pdf), pins.pdfs[i]);
    return run('pdftoppm', args, pdf).stdout;
  });
  const rasters = pages.map(pixels);
  const locator = { page: 1, panel: 'A', text: 'Quartz', labelBoundsPt: label, rightClipEdgePt: clipX,
    rasterBoundsPx: rasterBox(label) };
  const results = proofs.map(({ pdf }, i) => {
    const raster = rasters[i];
    checkMarks(raster);
    // The prefix must still paint. The control's suffix must paint strictly beyond the
    // clip boundary; the seeded clip does not move the label or change its source text.
    const prefixInk = inkIn(raster, [22, 61, 46, 74]);
    const suffixInk = inkIn(raster, [50, 61, 65, 74]);
    assert.ok(prefixInk > 50, 'visible text before clip edge');
    assert.ok(suffixInk === 0 || suffixInk > 20, 'visible suffix or complete suffix loss');
    const text = run('pdftotext', ['-layout', '-', '-'], pdf).stdout.toString();
    assert.match(text, /A\. Gain by sample\s+B\. Pooled delays/);
    assert.match(text, /\bQuartz\b/, 'extraction retains the clipped label; pixels detect the loss');
    const axisUnits = [/Gain \(([^)]+)\)/, /Delay \(([^)]+)\)/].map(re => re.exec(text)?.[1]);
    assert.deepEqual(axisUnits, [ledger.gainUnit, ledger.delayUnit]);
    const legendUnits = [/Interval legend: gain \(([^)]+)\)/, /Bin legend: width 2 \(([^)]+)\)/].map(re => re.exec(text)?.[1]);
    assert.deepEqual(legendUnits, i === 2 ? ['ms', 'dB'] : ['dB', 'ms']);
    const placement = readPlacement(run('pdfimages', ['-list', '-'], pdf).stdout.toString());
    assert.deepEqual(placement, { widthPx: 400, heightPx: i === 3 ? 100 : 200, xPpi: 300, yPpi: i === 3 ? 150 : 300 });
    const blockers = [];
    if (suffixInk === 0) blockers.push({ code: 'clipped-label', ...locator });
    if (legendUnits.some((unit, j) => unit !== axisUnits[j])) blockers.push({ code: 'legend-unit-mismatch', page: 1, panels: ['A', 'B'] });
    if (Math.min(placement.xPpi, placement.yPpi) < 300) blockers.push({ code: 'effective-raster-resolution', page: 1, panel: 'B', imageObject: 6 });
    return { variant: variants[i], pagePgmSha256: sha(pages[i]), prefixInk, suffixInk, axisUnits, legendUnits, placement, blockers };
  });
  assert.deepEqual(results.map(row => row.blockers.map(b => b.code)),
    [[], ['clipped-label'], ['legend-unit-mismatch'], ['effective-raster-resolution']]);
  assert.equal(results[0].prefixInk, results[1].prefixInk);
  const changedPixels = {
    clippedSuffix: differences(rasters[0], rasters[1], [[clipX - 72 / dpi, 61, 65, 74]])[0], // allow one pixel at the clip edge
    legendRegions: differences(rasters[0], rasters[2], legendRegions),
    embeddedImage: differences(rasters[0], rasters[3], [imageRegion])[0],
  };
  t.diagnostic(JSON.stringify({ versions, args, changedPixels, warnings: [...warnings], results }));
});
