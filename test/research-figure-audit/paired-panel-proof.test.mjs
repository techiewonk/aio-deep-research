import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';

// Closed, first-party fixture. The intervals are supplied, not estimated from the durations.
const ledger = {
  effectUnit: 'pp', durationUnit: 'min',
  groups: [
    { label: 'A', estimate: 1, bounds: [-1, 3], durations: [1, 2, 3, 3, 6] },
    { label: 'B', estimate: 2, bounds: [1, 4], durations: [2, 4, 4, 5, 7] },
  ],
};
const variants = ['reference', 'swapped-units', 'low-y-resolution'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Retained expectations: do not derive these from the fixture under test.
const ledgerPin = '5aef1f9f15fdb0d2b91fe9659c627602e0c618632f4de9934ba896ebba46c5bf';
const rasterPins = [
  '90f6fc152417d750af45c0aff987e40c7308465402ad841a2f6f85c95de6e3f2',
  '7851e2e01c7633a99a2236cd3e637e98225fd328f34066bd4f719dca84581dc4',
];
const pdfPins = [
  '8aa58c7bf417146d79eb4601082c0ec29c0a5e9aeb32af1426fb41d86a18938a',
  'e1e05ed038c51d9e3584e914b85c0cb20b732ab0ecb4a8576446c13b94ef8796',
  'a474e998dc23f81241f17834438e823b06ad2b95f2eba65f0e02949c35a3ecb7',
];
const bins = ledger.groups.flatMap(group => group.durations).reduce((counts, value) => {
  counts[Math.floor(value / 2)]++;
  return counts;
}, [0, 0, 0, 0]);
const dpi = 300;
const minimumPpi = 300;
const pageWidth = 1050;
const pageHeight = 1500;
const rasterWidth = 600;

function distribution(height) {
  const samples = Buffer.alloc(rasterWidth * height, 255);
  // Top-left local coordinates in points, then sampled at the intrinsic resolution.
  function fill(x, y, width, depth, gray) {
    const column = pt => Math.round(pt * rasterWidth / 144);
    const row = pt => Math.round(pt * height / 96);
    for (let r = row(y); r < row(y + depth); r++) {
      samples.fill(gray, r * rasterWidth + column(x), r * rasterWidth + column(x + width));
    }
  }
  fill(20, 76, 104, 0.8, 110);
  fill(20, 27, 0.8, 49, 110);
  bins.forEach((count, i) => fill(21.5 + 26 * i, 76 - 12 * count, 23, 12 * count, 55));
  return samples;
}

function makeProof(variant) {
  const height = variant === 'low-y-resolution' ? 200 : 400;
  const samples = distribution(height);
  const swapped = variant === 'swapped-units';
  const text = (x, y, size, value) => `0.1 g BT /F1 ${size} Tf ${x} ${y} Td (${value.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const effectX = value => 106 + 20 * value;
  const drawing = [
    '0.93 g 0 0 252 360 re f',
    '1 g 54 214 144 96 re f',
    'q 144 0 0 96 54 60 cm /Bars Do Q',
    text(54, 324, 12, 'A. Effect intervals'),
    text(54, 170, 12, 'B. Duration distribution'),
    text(54, 193, 9, `Effect legend: estimate and interval (${swapped ? ledger.durationUnit : ledger.effectUnit})`),
    text(54, 40, 9, `Duration legend: 2-unit bins (${swapped ? ledger.effectUnit : ledger.durationUnit})`),
    text(84, 298, 8, `Effect (${ledger.effectUnit})`),
    text(58, 141, 8, 'Count'),
    text(93, 51, 8, `Duration (${ledger.durationUnit})`),
    '0.7 G 0.6 w 86 232 m 186 232 l S 106 232 m 106 289 l S',
    ...[-1, 0, 1, 2, 3, 4].map(tick => text(effectX(tick) - 3, 220, 8, String(tick))),
    ...[0, 2, 4].map(tick => text(63, 77 + 12 * tick, 8, String(tick))),
    ...[0, 2, 4, 6, 8].map((tick, i) => text(72 + 26 * i, 68, 8, String(tick))),
  ];
  ledger.groups.forEach((group, index) => {
    const y = 274 - index * 28;
    const [left, right] = group.bounds.map(effectX);
    drawing.push(text(64, y - 3, 9, group.label),
      `0.15 G 1.2 w ${left} ${y} m ${right} ${y} l S`,
      ...[left, right].map(x => `${x} ${y - 4} m ${x} ${y + 4} l S`),
      `0.15 g ${effectX(group.estimate) - 2} ${y - 3} 4 6 re f`);
  });

  const stream = (spec, bytes) => Buffer.concat([
    Buffer.from(`<< ${spec} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from('\nendstream'),
  ]);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 252 360] /Resources << /Font << /F1 5 0 R >> /XObject << /Bars 6 0 R >> >> /Contents 4 0 R >>',
    stream('', Buffer.from(drawing.join('\n'))),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    stream(`/Type /XObject /Subtype /Image /Width 600 /Height ${height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate false`, samples),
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

test('pins the one ledger, the intrinsic grayscale samples, and all three exact PDFs', t => {
  const ledgerSha256 = sha(JSON.stringify(ledger));
  const rasterSha256 = proofs.map(proof => sha(proof.samples));
  const pdfSha256 = proofs.map(proof => sha(proof.pdf));
  t.diagnostic(JSON.stringify({ ledgerSha256, rasterSha256, pdfSha256 }));
  assert.equal(ledgerSha256, ledgerPin);
  assert.deepEqual(bins, [1, 4, 3, 2]);
  assert.deepEqual(rasterSha256, [rasterPins[0], rasterPins[0], rasterPins[1]]);
  assert.deepEqual(pdfSha256, pdfPins);
});

const selection = {
  pdftoppm: process.env.FIGURE_PROOF_PDFTOPPM,
  pdfimages: process.env.FIGURE_PROOF_PDFIMAGES,
  pdftotext: process.env.FIGURE_PROOF_PDFTOTEXT,
};
const missing = Object.keys(selection).filter(tool => !selection[tool]);

function imagePlacement(report) {
  const rows = report.split(/\r?\n/).filter(line => /^\s*\d/.test(line)).map(line => line.trim().split(/\s+/));
  assert.equal(rows.length, 1, 'exactly one embedded image, no extra images or masks');
  const [page, index, type, width, height, color, components, bits, , interpolation, object, generation, xPpi, yPpi] = rows[0];
  assert.deepEqual([page, index, type, color, components, bits, interpolation, object, generation],
    ['1', '0', 'image', 'gray', '1', '8', 'no', '6', '0']);
  const measured = { widthPx: +width, heightPx: +height, xPpi: +xPpi, yPpi: +yPpi };
  assert.ok(Object.values(measured).every(v => Number.isSafeInteger(v) && v > 0));
  return measured;
}

function observePage(pgm) {
  const header = Buffer.from(`P5\n${pageWidth} ${pageHeight}\n255\n`);
  assert.deepEqual(pgm.subarray(0, header.length), header);
  assert.equal(pgm.length, header.length + pageWidth * pageHeight);
  const pixel = (x, y) => pgm[header.length + y * pageWidth + x];
  const px = pt => Math.floor(pt * dpi / 72);
  const sample = (x, y) => pixel(px(x), px(360 - y));
  function extent(length, get, startPt, endPt) {
    const white = Array.from({ length }, (_, i) => i).filter(i => get(i) >= 250);
    const first = white[0], last = white.at(-1);
    assert.ok(Math.abs(first - px(startPt)) <= 1 && Math.abs(last - (px(endPt) - 1)) <= 1,
      `white footprint ${first}..${last}, expected near ${px(startPt)}..${px(endPt) - 1}`);
    assert.equal(white.length, last - first + 1, 'contiguous panel footprint');
    return [first, white.length];
  }
  const footprints = [[214, 310], [60, 156]].map(([bottom, top]) => {
    const [left, width] = extent(pageWidth, x => pixel(x, px(360 - top + 4)), 54, 198);
    const [y, height] = extent(pageHeight,
      row => row < px(360 - top - 4) || row > px(360 - bottom + 4) ? 0 : pixel(px(194), row), 360 - top, 360 - bottom);
    return [left, y, width, height];
  });
  // Values and probes are fixed independently of the drawing coordinates and bin computation.
  for (const [left, estimate, right, y] of [[86, 126, 166, 274], [126, 146, 186, 246]]) {
    for (const x of [left, estimate, right]) assert.ok(sample(x, y + 2) < 100, `interval mark at ${x},${y}`);
    for (const x of [left + 7, right - 7]) assert.ok(sample(x, y) < 100, `interval span at ${x},${y}`);
    for (const x of [left - 3, right + 3]) assert.ok(sample(x, y) > 245, `no interval at ${x},${y}`);
  }
  for (const [x, top] of [[87, 92], [113, 128], [139, 116], [165, 104]]) {
    assert.ok(sample(x, top + 2) > 245 && sample(x, top - 2) < 100 && sample(x, 82) < 100,
      `bar extent at ${x},${top}`);
  }
  for (const x of [100, 126, 152]) assert.ok(sample(x, 88) > 245, `bar gap at ${x}`);
  return footprints;
}

function assertRasterChangesOnly(reference, edited, regions) {
  const offset = reference.length - pageWidth * pageHeight;
  const changes = regions.map(() => 0);
  for (let i = 0; i < pageWidth * pageHeight; i++) {
    if (reference[offset + i] === edited[offset + i]) continue;
    const x = i % pageWidth, y = Math.floor(i / pageWidth);
    const region = regions.findIndex(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom);
    assert.notEqual(region, -1, `unexpected pixel change at ${x},${y}`);
    changes[region]++;
  }
  assert.ok(changes.every(n => n > 0), 'each seeded region changed actual pixels');
  return changes;
}

test('audits the placed PDF and its page raster; rejects each seeded defect alone', {
  skip: missing.length ? `not-tested: select trusted, preinstalled tools for ${missing.join(', ')}` : false,
}, t => {
  const versions = Object.fromEntries(Object.entries(selection).map(([tool, path]) => {
    assert.ok(isAbsolute(path), `select an absolute path to ${tool}`);
    const result = spawnSync(path, ['-v'], { encoding: 'utf8', timeout: 10_000 });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    const versionLine = `${result.stderr}\n${result.stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(versionLine.startsWith(`${tool} version `), `expected Poppler ${tool}`);
    return [tool, versionLine];
  }));
  const run = (tool, args, pdf) => execFileSync(selection[tool], args,
    { input: pdf, maxBuffer: 2 * 1024 * 1024, timeout: 15_000 });
  const renderArgs = ['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', `${dpi}`, '-aaVector', 'no', '-'];
  const warnings = new Set();
  const rasters = proofs.map(({ pdf }, i) => {
    assert.equal(sha(pdf), pdfPins[i]);
    const rendered = spawnSync(selection.pdftoppm, renderArgs,
      { input: pdf, maxBuffer: 2 * 1024 * 1024, timeout: 15_000 });
    assert.equal(rendered.status, 0, rendered.error?.message ?? rendered.stderr.toString());
    for (const line of rendered.stderr.toString().trim().split(/\r?\n/)) if (line) warnings.add(line);
    return rendered.stdout;
  });
  const results = proofs.map(({ pdf }, i) => {
    const pgm = rasters[i];
    const footprints = observePage(pgm);
    const placement = imagePlacement(run('pdfimages', ['-list', '-'], pdf).toString());
    assert.deepEqual([placement.widthPx, placement.heightPx], [600, i === 2 ? 200 : 400]);
    // The inspection utility reports whole PPI. The panel dimensions make both ratios exact integers.
    assert.deepEqual([placement.xPpi, placement.yPpi], [300, i === 2 ? 150 : 300]);
    const extracted = run('pdftotext', ['-layout', '-', '-'], pdf).toString();
    const panels = extracted.split(/(?:A\. Effect intervals|B\. Duration distribution)/);
    assert.equal(panels.length, 3);
    assert.equal(panels[0].trim(), '');
    const units = [
      /Effect legend: estimate and interval \(([^)]+)\)/.exec(panels[1])?.[1],
      /Duration legend: 2-unit bins \(([^)]+)\)/.exec(panels[2])?.[1],
    ];
    assert.deepEqual(units, i === 1 ? ['min', 'pp'] : ['pp', 'min']);
    assert.match(panels[1], /Effect \(pp\)/);
    assert.match(panels[2], /Duration \(min\)/);
    const blockers = [];
    if (units[0] !== 'pp' || units[1] !== 'min') blockers.push('legend-unit-mismatch');
    if (Math.min(placement.xPpi, placement.yPpi) < minimumPpi) blockers.push('effective-raster-resolution');
    return { variant: variants[i], pdfSha256: sha(pdf), pagePgmSha256: sha(pgm), footprints, units, placement, blockers };
  });
  assert.deepEqual(results.map(row => row.blockers), [[], ['legend-unit-mismatch'], ['effective-raster-resolution']]);
  const [left, top, width, height] = results[0].footprints[1];
  const changedPixels = {
    swappedUnitsByLegend: assertRasterChangesOnly(rasters[0], rasters[1], [[220, 660, 970, 725], [220, 1300, 970, 1365]]),
    underResolvedImage: assertRasterChangesOnly(rasters[0], rasters[2], [[left, top, left + width, top + height]])[0],
  };
  t.diagnostic(JSON.stringify({ versions, renderArgs, minimumPpi, changedPixels, warnings: [...warnings], results }));
});
