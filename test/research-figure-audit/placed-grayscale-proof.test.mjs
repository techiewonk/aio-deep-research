import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const script = name => fileURLToPath(new URL(`../../skills/research-figure-audit/scripts/${name}.mjs`, import.meta.url));
const preview = (...args) => execFileSync(process.execPath, [script('check-grayscale-series-preview'), ...args], { timeout: 10_000 });
const variants = ['baseline-gray', 'revised-gray'];
const inputPins = [
  '2675548104452b9077a472830defcd0b49bef30ec285364a1d3f85d0233a2a3a',
  'd18c8a1891ac2c0f75c8ce57a7cb64a5212d3e5b438bb665e4e55dc95ccedb31',
];
const pdfPin = '6365ee1c6f4ddc2d1ccb3d740e3bb7e304332f9f4290b1ad8441113df007ec53';
const renderer = process.env.FIGURE_PROOF_PDFTOPPM;
const dpi = 300;
const figure = 'synthetic-placed-proof.pdf';
const placements = [
  { leftPt: 72, bottomPt: 172.8, leftPx: 300, topPx: 120 },
  { leftPt: 72, bottomPt: 57.6, leftPx: 300, topPx: 600 },
];

function pgm(bytes, width, height) {
  const header = Buffer.from(`P5\n${width} ${height}\n255\n`);
  assert.deepEqual(bytes.subarray(0, header.length), header);
  assert.equal(bytes.length, header.length + width * height);
  return bytes.subarray(header.length);
}

// Only this fixed, font-free synthetic proof: one 4-inch square page and two raw image streams.
function makeProof() {
  const report = JSON.parse(preview());
  assert.deepEqual(report.finalSize, { widthPx: 600, heightPx: 360, intendedPpi: dpi, widthIn: 2, heightIn: 1.2 });
  assert.equal(report.result, 'synthetic-projection-demonstrated');
  for (const region of ['plot', 'legend']) {
    assert.equal(report[region].baselineRgbDifferentColumns, report[region].sampledColumnsPerSeries);
    assert.equal(report[region].baselineGrayDifferentColumns, 0);
  }
  const rasters = variants.map(variant => preview('--raster', variant));
  assert.deepEqual(rasters.map(sha), inputPins);
  assert.deepEqual(variants.map(variant => report.rasterSha256[variant]), inputPins);
  const stream = (spec, data) => Buffer.concat([
    Buffer.from(`<< ${spec} /Length ${data.length} >>\nstream\n`), data, Buffer.from('\nendstream'),
  ]);
  // Gray page backing makes the full white raster footprint measurable, including blank margins.
  const drawing = ['0.9 g 0 0 288 288 re f', ...placements.map(({ leftPt, bottomPt }, i) =>
    `q 144 0 0 86.4 ${leftPt} ${bottomPt} cm /Im${i} Do Q`)].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 288] /Resources << /XObject << /Im0 5 0 R /Im1 6 0 R >> >> /Contents 4 0 R >>',
    stream('', Buffer.from(drawing)),
    ...rasters.map(bytes => stream('/Type /XObject /Subtype /Image /Width 600 /Height 360 /ColorSpace /DeviceGray /BitsPerComponent 8 /Interpolate false',
      pgm(bytes, 600, 360))),
  ];
  const chunks = [Buffer.from('%PDF-1.4\n%'), Buffer.from([0xe2, 0xe3, 0xcf, 0xd3, 0x0a])];
  const offsets = objects.map((object, i) => {
    const offset = chunks.reduce((total, part) => total + part.length, 0);
    chunks.push(Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(object), Buffer.from('\nendobj\n'));
    return offset;
  });
  const start = chunks.reduce((total, part) => total + part.length, 0);
  chunks.push(Buffer.from(`xref\n0 7\n0000000000 65535 f \n${offsets.map(offset =>
    `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`));
  const pdf = Buffer.concat(chunks);
  assert.equal(sha(pdf), pdfPin, 'exact PDF proof bytes');
  return pdf;
}

function checkManualReceipt(directory, pdf) {
  const requestPath = join(directory, 'request.json');
  const request = JSON.stringify({ schemaVersion: 1, figure, views: variants.map((id, i) => ({ id, context: {
    placement: `page 1, ${i === 0 ? 'upper' : 'lower'} panel`, width: 2, height: 1.2, unit: 'in',
  } })) });
  writeFileSync(requestPath, request);
  const receipt = JSON.stringify({
    schemaVersion: 1, requestSha256: sha(request), figureSha256: sha(pdf), reviewerId: 'synthetic-unreviewed',
    views: JSON.parse(request).views.map(view => ({ ...view, status: 'not-tested', observation: null, findings: [] })),
  });
  const check = () => {
    const result = spawnSync(process.execPath, [script('check-final-size-review'), directory, requestPath, '-'],
      { input: receipt, encoding: 'utf8', timeout: 10_000 });
    assert.equal(result.status, 1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, 'blocked');
    assert.equal(report.requestSha256, sha(request));
    assert.equal(report.receiptSha256, sha(receipt));
    return report;
  };
  const pdfPath = join(directory, figure);
  writeFileSync(pdfPath, pdf);
  const report = check();
  const untested = variants.map(view => ({ reason: 'not-tested', view }));
  assert.deepEqual(report.blockers, untested);
  assert.equal(report.figureSha256, sha(pdf));
  // Byte-only change; the old receipt must also be flagged as stale.
  writeFileSync(pdfPath, Buffer.concat([pdf, Buffer.from('\n')]));
  assert.deepEqual(check().blockers, [{ reason: 'figure-digest-mismatch' }, ...untested]);
  return { requestSha256: report.requestSha256, manualReceiptSha256: report.receiptSha256, manualReview: 'not-tested' };
}

function observe(page) {
  const sample = (x, y) => page[y * 1200 + x];
  const boxes = [];
  // Detect the full footprint with a clean horizontal and vertical line through the raster margins.
  for (const [i, { leftPx, topPx }] of placements.entries()) {
    const whiteX = [], whiteY = [];
    for (let x = 0; x < 1200; x++) if (sample(x, topPx + 20) > 248) whiteX.push(x);
    const [start, end] = i === 0 ? [0, 480] : [480, 1200];
    for (let y = start; y < end; y++) if (sample(leftPx + 20, y) > 248) whiteY.push(y);
    // Poppler can round either boundary to a neighboring pixel. Report the actual
    // footprint; test both edges at one-pixel precision, not a rounded physical size.
    const checkExtent = (coords, origin, extent, axis) => {
      const start = coords[0], end = coords.at(-1);
      assert.ok(Math.abs(start - origin) <= 1 && Math.abs(end - (origin + extent - 1)) <= 1,
        `${variants[i]} ${axis}: measured ${start}–${end} vs. target ${origin}–${origin + extent - 1}`);
      assert.equal(end - start + 1, coords.length, `${variants[i]} ${axis} contiguous footprint`);
    };
    checkExtent(whiteX, leftPx, 600, 'horizontal');
    checkExtent(whiteY, topPx, 360, 'vertical');
    boxes.push([whiteX[0], whiteY[0], whiteX.length, whiteY.length]);
  }
  return boxes.map(([left, top, width, height], i) => {
    const scan = (x, y0, y1, length) => Array.from({ length }, (_, dx) => {
      let darkest = 255;
      for (let y = y0; y <= y1; y++) darkest = Math.min(darkest, sample(left + x + dx, top + y));
      return darkest;
    });
    // Disjoint vertical bands cover the two curves without assuming their exact centerline geometry.
    const check = (label, a, b) => {
      let differentCoreColumns = 0;
      // Ignore two sample columns at each end and around dash edges; Poppler may
      // blend those pixels. Test the solid trace and every dash and gap core.
      for (let dx = 2; dx < a.length - 2; dx++) {
        assert.ok(a[dx] <= 110, `${variants[i]} ${label} A column ${dx} is solid ink: ${a[dx]}`);
        const phase = dx % 28;
        if (i === 1 && ((phase < 2 || phase >= 26) || (phase >= 14 && phase < 18))) continue;
        if (i === 1 && phase >= 18) {
          assert.ok(b[dx] >= 245, `${variants[i]} ${label} B column ${dx} is a gap: ${b[dx]}`);
          differentCoreColumns++;
        } else {
          assert.equal(b[dx], a[dx], `${variants[i]} ${label} matching ink at ${dx}`);
        }
      }
      return differentCoreColumns;
    };
    const plotDifferentCoreColumns = check('plot', scan(64, 70, 156, 464), scan(64, 180, 252, 464));
    const legendDifferentCoreColumns = check('legend', scan(64, 318, 318, 156), scan(328, 318, 318, 156));
    // Ensure both legend label regions survived placement, not only their swatches.
    for (const x of [232, 496]) assert.ok(scan(x, 304, 331, 20).includes(30), `${variants[i]} legend label at x=${x}`);
    return { variant: variants[i], boxPx: [left, top, width, height], plotDifferentCoreColumns, legendDifferentCoreColumns };
  });
}

test('pins the placed PDF and keeps its digest-bound manual receipt not tested', t => {
  const pdf = makeProof();
  const directory = mkdtempSync(join(process.env.FIGURE_PROOF_SCRATCH ?? tmpdir(), 'placed-gray-'));
  try {
    t.diagnostic(JSON.stringify({ pdfSha256: sha(pdf), ...checkManualReceipt(directory, pdf) }));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('measures physical placement and line styles in the rendered page', {
  skip: renderer ? false : 'not-tested: set FIGURE_PROOF_PDFTOPPM to an absolute path to a trusted, preinstalled pdftoppm',
}, t => {
  assert.ok(isAbsolute(renderer), 'explicit absolute renderer path required');
  const version = spawnSync(renderer, ['-v'], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(version.status, 0, version.error?.message ?? version.stderr);
  const rendererVersion = /pdftoppm version ([^\r\n]+)/.exec(`${version.stderr}\n${version.stdout}`)?.[1];
  assert.ok(rendererVersion, 'expected Poppler pdftoppm version');
  const pdf = makeProof();
  const args = ['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', String(dpi), '-aaVector', 'no', '-'];
  const raster = execFileSync(renderer, args, { input: pdf, maxBuffer: 2 * 1024 * 1024, timeout: 15_000 });
  const panels = observe(pgm(raster, 1200, 1200));
  assert.deepEqual(panels.map(p => [p.plotDifferentCoreColumns, p.legendDifferentCoreColumns]), [[0, 0], [128, 40]]);
  t.diagnostic(JSON.stringify({ status: 'measured', pdfSha256: sha(pdf), pagePgmSha256: sha(raster),
    renderer: `pdftoppm ${rendererVersion}`, args, dpi, panels, visualReview: 'not-tested' }));
});
