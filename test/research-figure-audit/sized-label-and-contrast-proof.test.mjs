import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const checker = fileURLToPath(new URL('../../skills/research-figure-audit/scripts/check-final-size-review.mjs', import.meta.url));
const figure = 'sized-proof.pdf';
const pins = [
  '72f71fb14156b7be003426f8c85c9202fef01568c86ead583ff847e7b127572c',
  '4bb65197d928057a6bbf283029965ae95776a9b3a5ac0608ba3a49c4559ef7d1',
];
const colors = [[[80, 96, 112], [81, 96, 111]], [[37, 125, 224], [218, 89, 29]]];
const dpi = 288;
const width = 1152, height = 576;
const context = { placement: 'PDF page 1, Figure Form at [72,36,216,108] pt', width: 2, height: 1, unit: 'in' };
const locators = {
  label: 'p1 axis label AXIS, baseline (110,48) pt',
  legend: 'p1 legend BETA-END, baseline (160,84) pt, initial right clip x=177 pt',
  contrast: 'p1 FIT glyph crop [79,91,109,104] pt; background probe (108,100) pt',
  series: 'p1 plot x=90–134 at y=63,73 pt; keyed swatches x=138–156 at y=86,98 pt',
};
const ink = (rgb, operator) => `${rgb.map(v => (v / 255).toFixed(8)).join(' ')} ${operator}`;

// Fixed, one-page synthetic fixture. A Figure Form with a 288x144 pt native
// extent is placed at half scale; only its bounded drawing changes on retest.
function makePdf(revised) {
  const text = (x, y, size, value, rgb = [25, 25, 25]) =>
    `${ink(rgb, 'rg')} BT /F1 ${size} Tf ${x} ${y} Td (${value}) Tj ET`;
  const [a, b] = colors[Number(revised)];
  const line = (x1, x2, y, color, dash) =>
    `q ${ink(color, 'RG')} 4 w ${dash ? '[12 8]' : '[]'} 0 d ${x1} ${y} m ${x2} ${y} l S Q`;
  const form = [
    '1 g 0 0 288 144 re f',
    text(76, 24, revised ? 14 : 10, 'AXIS'),
    text(16, 116, 20, 'FIT', revised ? [25, 25, 25] : [170, 170, 170]),
    // The upper trace is Beta; the first legend row is Alpha. Order is not an identity cue.
    line(36, 124, 54, a, false), line(36, 124, 74, b, revised),
    line(132, 168, 124, a, false), line(132, 168, 100, b, revised),
    text(176, 120, 16, 'ALPHA'),
    `q 176 86 ${revised ? 106 : 34} 22 re W n ${text(176, 96, 16, 'BETA-END')} Q`,
  ].join('\n');
  const stream = (dict, data) => `<< ${dict} /Length ${Buffer.byteLength(data)} >>\nstream\n${data}\nendstream`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 144] /Resources << /XObject << /Figure 5 0 R >> >> /Contents 4 0 R >>',
    stream('', '0.9 g 0 0 288 144 re f\nq 0.5 0 0 0.5 72 36 cm /Figure Do Q'),
    stream('/Type /XObject /Subtype /Form /BBox [0 0 288 144] /Resources << /Font << /F1 6 0 R >> >>', form),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((obj, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}xref\n0 7\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

const pdfs = [makePdf(false), makePdf(true)];

test('pins both PDF revisions and checks the existing manual receipt gate', t => {
  t.diagnostic(JSON.stringify(pdfs.map(sha)));
  assert.deepEqual(pdfs.map(sha), pins);
  const root = mkdtempSync(join(process.env.FIGURE_PROOF_SCRATCH ?? tmpdir(), 'sized-proof-'));
  try {
    const views = [{ id: 'print', context }];
    const request = JSON.stringify({ schemaVersion: 1, figure, views });
    const requestFile = join(root, 'request.json');
    writeFileSync(requestFile, request);
    const receiptFor = figureSha256 => JSON.stringify({ schemaVersion: 1, requestSha256: sha(request), figureSha256,
      reviewerId: 'synthetic-not-reviewed', views: views.map(view => ({ ...view, status: 'not-tested', observation: null, findings: [] })) });
    const check = receipt => {
      const res = spawnSync(process.execPath, [checker, root, requestFile, '-'], { input: receipt, encoding: 'utf8', timeout: 10_000 });
      assert.equal(res.status, 1, res.error?.message ?? res.stderr);
      const report = JSON.parse(res.stdout);
      assert.equal(report.status, 'blocked');
      assert.equal(report.receiptSha256, sha(receipt));
      return report;
    };
    const untested = { reason: 'not-tested', view: 'print' };
    const old = receiptFor(pins[0]);
    writeFileSync(join(root, figure), pdfs[0]);
    const first = check(old);
    assert.equal(first.figureSha256, pins[0]);
    assert.deepEqual(first.blockers, [untested]);
    writeFileSync(join(root, figure), pdfs[1]);
    const stale = check(old);
    assert.equal(stale.figureSha256, pins[1]);
    assert.deepEqual(stale.blockers, [{ reason: 'figure-digest-mismatch' }, untested]);
    assert.deepEqual(check(receiptFor(pins[1])).blockers, [untested]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const tools = { pdftoppm: process.env.FIGURE_PROOF_PDFTOPPM, pdftotext: process.env.FIGURE_PROOF_PDFTOTEXT };
const missing = Object.keys(tools).filter(key => !tools[key]);
const renderArgs = ['-f', '1', '-l', '1', '-singlefile', '-r', String(dpi), '-aaVector', 'no', '-'];
const bboxArgs = ['-f', '1', '-l', '1', '-bbox', '-', '-'];
const linear = code => code / 255 <= 0.04045 ? code / 255 / 12.92 : ((code / 255 + 0.055) / 1.055) ** 2.4;
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const gray = rgb => {
  const l = luminance(rgb);
  return Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));
};
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

function run(tool, args, input) {
  assert.ok(isAbsolute(tools[tool]), `select an explicit absolute path to trusted, preinstalled ${tool}`);
  const result = spawnSync(tools[tool], args, { input, maxBuffer: 3 * 1024 * 1024, timeout: 15_000 });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr.toString());
  return result;
}

function readPage(bytes) {
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  assert.deepEqual(bytes.subarray(0, header.length), header);
  assert.equal(bytes.length, header.length + width * height * 3);
  const rgb = (x, y) => {
    const start = header.length + 3 * (Math.floor((144 - y) * 4) * width + Math.floor(x * 4));
    return [...bytes.subarray(start, start + 3)];
  };
  const crop = ([left, bottom, right, top]) => {
    const samples = [];
    for (let y = bottom + 0.125; y < top; y += 0.25) {
      for (let x = left + 0.125; x < right; x += 0.25) samples.push(rgb(x, y));
    }
    return samples;
  };
  return { rgb, crop };
}

function wordBounds(text, word) {
  const regex = new RegExp(`<word xMin="([\\d.]+)" yMin="([\\d.]+)" xMax="([\\d.]+)" yMax="([\\d.]+)">${word}</word>`, 'g');
  const matches = [...text.matchAll(regex)];
  assert.equal(matches.length, 1, `expected one extracted ${word}`);
  return matches[0].slice(1).map(Number);
}

function readRender(pdf, i) {
  assert.equal(sha(pdf), pins[i]);
  const image = run('pdftoppm', renderArgs, pdf);
  const extraction = run('pdftotext', bboxArgs, pdf);
  const bbox = extraction.stdout.toString();
  assert.match(bbox, /<page width="288.000000" height="144.000000">/);
  const { rgb, crop } = readPage(image.stdout);
  for (const [x, y] of [[72.125, 72], [215.875, 72], [80, 36.125], [80, 107.875]]) assert.deepEqual(rgb(x, y), [255, 255, 255]);
  for (const [x, y] of [[71.875, 72], [216.125, 72], [80, 35.875], [80, 108.125]]) assert.ok(rgb(x, y)[0] < 245);

  const darkPixels = box => crop(box).filter(pixel => luminance(pixel) < 0.30).length;
  const axisBbox = wordBounds(bbox, 'AXIS');
  assert.equal(axisBbox[0], 110);
  // Helvetica AXIS advance: (667+667+278+667)/1000 em. Use measured
  // extraction width, independently of the PDF writer's Tf and placement scale.
  const sizePt = (axisBbox[2] - axisBbox[0]) / 2.279;
  assert.ok(Math.abs(sizePt - [5, 7][i]) < 0.00001);
  const axisInk = darkPixels([109, 46, 128, 55]);
  assert.ok(axisInk > 0);
  const legendBbox = wordBounds(bbox, 'BETA-END'); // source extraction alone misses clipping
  assert.ok(legendBbox[0] === 160 && legendBbox[2] > 178 && legendBbox[2] < 213);
  const prefixInk = darkPixels([160, 81, 176, 91]);
  const suffixInk = darkPixels([178, 81, 213, 91]);
  assert.ok(prefixInk > 0 && (i === 0 ? suffixInk === 0 : suffixInk > 0));

  const fitBbox = wordBounds(bbox, 'FIT');
  assert.equal(fitBbox[0], 80);
  assert.ok(fitBbox[2] < 108 && fitBbox[1] > 40 && fitBbox[3] < 53, 'FIT lies wholly within its pixel crop');
  const fg = crop([79, 91, 109, 104]).reduce((a, b) => luminance(a) < luminance(b) ? a : b);
  const bg = rgb(108, 100);
  assert.deepEqual(fg, i === 0 ? [170, 170, 170] : [25, 25, 25]);
  assert.deepEqual(bg, [255, 255, 255]);
  const ratio = contrast(luminance(fg), luminance(bg));
  assert.equal(ratio >= 4.5, i === 1);

  // Interior probes include phase 2 pt (dash ink) and phase 8 pt (gap).
  // Same-width lines, same extent and no markers in the baseline: equal 8-bit
  // luminance projection across both traces and legend keys cannot associate them.
  const track = (start, y, deltas) => deltas.map(dx => rgb(start + dx, y));
  const sample = [2, 8, 12, 18, 22, 28, 32, 38];
  const keySample = [2, 8, 12];
  const [lower, upper, alpha, beta] = [track(90, 63, sample), track(90, 73, sample),
    track(138, 98, keySample), track(138, 86, keySample)];
  const a = colors[i][0], b = colors[i][1];
  assert.deepEqual(lower, sample.map(() => a));
  assert.deepEqual(alpha, [a, a, a]);
  const betas = sample.map(dx => i && dx % 10 === 8 ? bg : b);
  assert.deepEqual(upper, betas);
  assert.deepEqual(beta, betas.slice(0, 3));
  const luma = [luminance(lower[0]), luminance(upper[0])];
  const gapMask = samples => samples.map(rgb => gray(rgb) === gray(bg));
  const traceGaps = gapMask(upper), betaKeyGaps = gapMask(beta);
  const ambiguous = !traceGaps.some(Boolean) && !betaKeyGaps.some(Boolean) && gray(lower[0]) === gray(upper[0]);
  assert.equal(ambiguous, i === 0);
  if (ambiguous) {
    assert.ok(Math.abs(luma[0] - luma[1]) < 0.00025);
    assert.ok(Math.max(...a.map((v, k) => Math.abs(v - b[k]))) === 1);
    assert.deepEqual(lower.map(gray), upper.map(gray));
    assert.deepEqual(alpha.map(gray), beta.map(gray));
    // Check the whole line body and swatch in translation, including marker-sized
    // regions around the stroke. No non-color signature distinguishes the pair.
    for (const [boxA, boxB] of [[[90, 59, 134, 67], [90, 69, 134, 77]], [[138, 94, 156, 102], [138, 82, 156, 90]]]) {
      assert.deepEqual(crop(boxA).map(gray), crop(boxB).map(gray));
    }
  } else {
    assert.deepEqual(traceGaps, [false, true, false, true, false, true, false, true]);
    assert.deepEqual(betaKeyGaps, [false, true, false]);
    assert.ok(!gapMask(lower).some(Boolean) && !gapMask(alpha).some(Boolean));
  }
  const findings = [];
  if (sizePt < 7 - 0.00001) findings.push({ id: 'undersized-label', locator: locators.label, criterion: '>=7 pt at 2 in', retest: 'Re-extract AXIS advance and check ink at the same placement.' });
  if (!suffixInk) findings.push({ id: 'clipped-legend', locator: locators.legend, criterion: 'Entire BETA-END inside the form at 2 in', retest: 'Recover suffix ink beyond x=178 pt and retain the prefix on same-size page 1.' });
  if (ratio < 4.5) findings.push({ id: 'low-rendered-contrast', locator: locators.contrast, criterion: '>=4.5:1 for FIT on its fitted background', retest: 'Re-sample foreground and background pixels and recompute contrast.' });
  if (ambiguous) findings.push({ id: 'color-only-series', locator: locators.series, criterion: 'Identify upper trace by matching to key without chroma', retest: 'Verify Beta dash gaps in both trace and key and Alpha remains solid.' });
  return { pdfSha256: sha(pdf), ppmSha256: sha(image.stdout), bboxSha256: sha(extraction.stdout), warnings: [image.stderr, extraction.stderr].map(s => s.toString().trim()).filter(Boolean),
    axisBbox, sizePt: +sizePt.toFixed(5), axisInk, legendBbox, prefixInk, suffixInk, fg, bg, ratio, luma, gray8: [gray(a), gray(b)], findings, semanticReview: 'not-tested' };
}

test('measures the placed render and invalidates old observations on corrected bytes', {
  skip: missing.length ? `not-tested: select trusted, preinstalled ${missing.join(', ')}` : false,
}, t => {
  const versions = Object.keys(tools).map(tool => {
    const { stdout, stderr } = run(tool, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(version.startsWith(`${tool} version `));
    return version;
  });
  const [baseline, revised] = pdfs.map(readRender);
  assert.deepEqual(baseline.findings.map(finding => finding.id), ['undersized-label', 'clipped-legend', 'low-rendered-contrast', 'color-only-series']);
  assert.deepEqual(revised.findings, []);
  assert.deepEqual(baseline.legendBbox, revised.legendBbox);
  assert.equal(baseline.prefixInk, revised.prefixInk);
  assert.ok(revised.axisInk > baseline.axisInk);
  const current = (record, candidate) => record.pdfSha256 === sha(candidate);
  assert.ok(current(baseline, pdfs[0]) && !current(baseline, pdfs[1]) && current(revised, pdfs[1]));
  t.diagnostic(JSON.stringify({ versions, renderArgs, bboxArgs, context, baseline, revised }));
});
