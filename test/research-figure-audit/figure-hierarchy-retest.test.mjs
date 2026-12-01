import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const width = 432, height = 324, dpi = 144, scale = dpi / 72;
// Review both revisions before changing either constant; never infer expected pins from the render.
const pins = [
  'ae371296f4d58a5831116a2460fc816e7e1138a344340606adf8dce31e22e56f',
  'd0660e4419f721466394af9294e1f1c3fd9bbb79c7b8306b20aa9b16f65e6dd2',
];
const panelValues = [[8, 12, 24], [8, 10, 16]];
const comparison = [[12, 22, 28], [12, 15, 16]];
const text = (x, y, pt, label, tone = 0, font = 'F1') =>
  `${tone} g BT /${font} ${pt} Tf ${x} ${y} Td (${label}) Tj ET`;
const rect = (x, y, w, h, tone) => `${tone} g ${x} ${y} ${w} ${h} re f`;
const line = (points, tone, weight, dash = '[]') =>
  `q ${tone} G ${weight} w ${dash} 0 d ${points.map(([x, y], i) => `${x} ${y} ${i ? 'l' : 'm'}`).join(' ')} S Q`;

function chart(bottom) {
  const ys = v => bottom + 2 * v;
  return [line([[42, ys(28)], [42, bottom], [246, bottom]], 0.7, 0.75),
    text(27, bottom - 3, 9, '0'), text(22, ys(28) - 3, 9, '28'),
    ...comparison.map((series, i) => line(series.map((v, j) => [50 + 95 * j, ys(v)]), 0.2, 2, i ? '[5 3]' : '[]')),
    ...comparison.map((series, i) => text(248, ys(series.at(-1)) - 3, 9, i ? 'Beta' : 'Alpha')),
    ...['1', '2', '3'].map((label, i) => text(48 + 95 * i, bottom - 13, 9, label))];
}

function makePdf(revised) {
  const stream = [
    text(24, 302, 13, '1. Peak count by panel'),
    ...panelValues.flatMap((values, i) => {
      const left = i ? 254 : 24;
      return [rect(left, 240, 162, 42, 0.9), text(left + 6, 269, 11, i ? 'B' : 'A'),
        ...values.map((v, j) => rect(left + 47 + 29 * j, 244, 16, v, 0.2))];
    }),
    revised ? text(30, 225, 11, 'A: Peak 24') : text(207, 255, 11, 'Peak 24'),
    text(24, 204, 13, '2. Count by visit'), ...chart(134),
    ...(revised ? [line([[313, 171], [329, 171]], 0.2, 2), text(337, 168, 10, 'Alpha'),
      line([[313, 155], [329, 155]], 0.2, 2, '[5 3]'), text(337, 152, 10, 'Beta')]
      : [rect(300, 132, 116, 62, 0.12), text(308, 175, 14, 'SERIES KEY', 1),
        line([[313, 163], [329, 163]], 1, 2), text(337, 159, 12, 'Alpha', 1),
        line([[313, 148], [329, 148]], 1, 2, '[5 3]'), text(337, 144, 12, 'Beta', 1)]),
    ...chart(34),
    ...(revised ? [text(24, 105, 13, '3. Count by visit')] : [text(24, 105, 13, '3.'),
      rect(103, 70, 286, 31, 1), text(107, 74, 30, 'PERFORMANCE', 0, 'F2')]),
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}xref\n0 7\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

const pdfs = [makePdf(false), makePdf(true)];
test('pins both fixed exports without a renderer', () => assert.deepEqual(pdfs.map(sha), pins));

const tools = { pdftoppm: process.env.FIGURE_PROOF_PDFTOPPM, pdftotext: process.env.FIGURE_PROOF_PDFTOTEXT };
const missing = Object.keys(tools).filter(key => !tools[key]);
const run = (tool, args, input) => {
  assert.ok(isAbsolute(tools[tool]), `select an absolute path to trusted, preinstalled ${tool}`);
  const result = spawnSync(tools[tool], args, { input, timeout: 15_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  return result;
};

function measure(pdf) {
  const ppm = run('pdftoppm', ['-f', '1', '-l', '1', '-singlefile', '-r', String(dpi), '-aaVector', 'no', '-'], pdf);
  const bounds = run('pdftotext', ['-f', '1', '-l', '1', '-bbox', '-', '-'], pdf);
  const header = Buffer.from(`P6\n${width * scale} ${height * scale}\n255\n`);
  assert.deepEqual(ppm.stdout.subarray(0, header.length), header);
  assert.equal(ppm.stdout.length, header.length + width * height * scale ** 2 * 3);
  const bbox = bounds.stdout.toString();
  assert.match(bbox, /<page width="432\.000000" height="324\.000000">/);
  const words = [...bbox.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g)]
    .map(([, x1, y1, x2, y2, label]) => ({ label, left: +x1, right: +x2, bottom: height - y2, top: height - y1 }));
  const word = (label, band) => {
    const matches = words.filter(w => w.label === label && w.bottom >= band[0] && w.top <= band[1]);
    assert.equal(matches.length, 1, `expected one ${label} in y=${band}`);
    return matches[0];
  };
  // Report bottom-left PDF coordinates; raster samples are at the pixel centers.
  const pixel = (x, y) => ppm.stdout[header.length + 3 * ((height * scale - 1 - y) * width * scale + x)];
  const count = ([left, bottom, right, top], predicate) => {
    let n = 0;
    for (let y = bottom * scale; y < top * scale; y++) {
      for (let x = left * scale; x < right * scale; x++) n += Number(predicate(pixel(x, y)));
    }
    return n;
  };
  const panelRuns = [];
  for (let x = 1; x < width * scale; x++) {
    const color = pixel(x, 277 * scale);
    if (color < 245 && pixel(x - 1, 277 * scale) >= 245) panelRuns.push([x / scale]);
    if (color >= 245 && x > 0 && pixel(x - 1, 277 * scale) < 245) panelRuns.at(-1).push(x / scale);
  }
  const peak = word('Peak', [217, 265]), value = word('24', [217, 265]);
  const captionCenterX = (peak.left + value.right) / 2;
  const dark = gray => gray < 100;
  const trace = gray => gray === 51;
  const legendWords = ['Alpha', 'Beta'].map(label => words.find(w => w.label === label && w.left > 300 && w.bottom > 130 && w.top < 195));
  return {
    pdfSha256: sha(pdf), ppmSha256: sha(ppm.stdout), bboxSha256: sha(bounds.stdout),
    warnings: [ppm.stderr, bounds.stderr].map(s => s.toString().trim()).filter(Boolean),
    panelRuns, captionCenterX, captionBounds: [peak.left, value.right, peak.bottom, peak.top],
    panelBarHeights: [[72, 101, 130], [302, 331, 360]].map(xs =>
      xs.map(x => count([x, 243, x + 1, 269], trace) / scale ** 2)),
    captionHasA: words.some(w => w.label === 'A:' && w.right < peak.left && w.bottom === peak.bottom),
    captionInk: count([Math.floor(peak.left), Math.floor(peak.bottom), Math.ceil(value.right), Math.ceil(peak.top)], dark),
    plotInk: count([20, 120, 290, 197], dark), plotTraceInk: count([48, 135, 244, 193], trace),
    legendInk: count([300, 131, 417, 195], dark), legendWords,
    legendSwatchInk: [[312, 158, 330, 174], [312, 144, 330, 158]].map(box =>
      count(box, pixel(301 * scale, 150 * scale) < 100 ? gray => gray === 255 : trace)),
    decorativeTitle: words.find(w => w.label === 'PERFORMANCE') ?? null,
    descriptiveTitle: words.find(w => w.label === 'Count' && w.bottom >= 100 && w.top < 120) ?? null,
    seriesInk: { centerAlpha: count([142, 75, 148, 81], trace), beforeMaskAlpha: count([82, 63, 88, 69], trace),
      centerBeta: count([142, 61, 148, 67], trace) },
    raster: ppm.stdout,
  };
}

// Locators and priorities describe this task, not a generic saliency or eye-tracking result.
const cases = {
  caption: { priority: 'high', locator: 'p1 item 1, gutter between A and B', intended: 'Peak 24 belongs to A',
    retest: 'Keep size and data fixed; render an explicit A caption within A’s horizontal footprint, below A.' },
  legend: { priority: 'medium', locator: 'p1 item 2, right key vs. left plot', intended: 'Alpha/Beta comparison first; key second',
    retest: 'Keep the key and data; keep both legend labels within the key crop, with less dark ink than the unchanged plot.' },
  title: { priority: 'high', locator: 'p1 item 3, center of Alpha around visit 2 at (145,78) pt', intended: 'Show the full Alpha/Beta comparison',
    retest: 'At the same size move to a short descriptive title above the plot and recover Alpha ink at visit 2 without losing Beta.' },
};

test('renders and reconciles the three hierarchy findings on the same-sized page', {
  skip: missing.length ? `not-tested: select trusted, preinstalled ${missing.join(', ')}` : false,
}, t => {
  assert.deepEqual(pdfs.map(sha), pins);
  const versions = Object.keys(tools).map(tool => {
    const { stdout, stderr } = run(tool, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(version.startsWith(`${tool} version `));
    return version;
  });
  const [before, after] = pdfs.map(measure);
  const report = ({ raster, ...record }) => record;
  t.diagnostic(JSON.stringify({ versions, pagePt: [width, height], dpi, before: report(before), after: report(after) }));
  if (process.env.FIGURE_HIERARCHY_SCRATCH) {
    const base = process.env.FIGURE_HIERARCHY_SCRATCH;
    assert.ok(isAbsolute(base));
    const output = mkdtempSync(join(base, 'figure-hierarchy-'));
    for (const [i, name] of ['before', 'after'].entries()) {
      writeFileSync(join(output, `${name}.pdf`), pdfs[i], { flag: 'wx' });
      writeFileSync(join(output, `${name}.ppm`), [before, after][i].raster, { flag: 'wx' });
    }
    t.diagnostic(`Exact local exports and raster evidence: ${output}`);
  }

  for (const m of [before, after]) {
    assert.deepEqual(m.panelRuns, [[24, 186], [254, 416]]);
    assert.deepEqual(m.panelBarHeights, [[8, 12, 24], [8, 10, 16]], 'same bars at one point per count');
    assert.ok(m.captionInk > 0);
    assert.ok(m.legendWords.every(w => w && w.left >= 300 && w.right <= 417 && w.bottom >= 131 && w.top <= 195));
    assert.ok(m.legendSwatchInk.every(n => n > 0));
  }
  const [, endA] = before.panelRuns[0], [startB] = before.panelRuns[1];
  const gutterMidpoint = (endA + startB) / 2;
  assert.ok(before.captionBounds[0] > endA && before.captionBounds[1] < startB && !before.captionHasA);
  assert.ok(before.captionCenterX > gutterMidpoint && before.captionCenterX - gutterMidpoint < 10);
  assert.ok(after.captionHasA && after.captionBounds[1] < endA && after.captionBounds[3] < 240);
  assert.ok(before.plotTraceInk > 0);
  assert.equal(after.plotTraceInk, before.plotTraceInk);
  // Same plot geometry; font glyph hinting can vary slightly with PDF paint order.
  assert.ok(Math.abs(after.plotInk - before.plotInk) < before.plotInk * 0.01);
  assert.ok(before.legendInk > 3 * before.plotInk && after.legendInk < after.plotInk);
  assert.ok(before.decorativeTitle && !after.decorativeTitle && after.descriptiveTitle);
  assert.ok(after.descriptiveTitle.bottom > 90);
  assert.equal(before.seriesInk.centerAlpha, 0);
  assert.ok(after.seriesInk.centerAlpha > 0);
  for (const spot of ['beforeMaskAlpha', 'centerBeta']) {
    assert.ok(before.seriesInk[spot] > 0);
    assert.equal(after.seriesInk[spot], before.seriesInk[spot]);
  }
  const findings = [
    { ...cases.caption, observed: 'Gutter caption slightly nearer B: proximity suggests the wrong owner; reader behavior not measured.' },
    { ...cases.legend, observed: 'Large dark key draws attention away from the plot in the fixture review; ink counts corroborate size/weight, not gaze.' },
    { ...cases.title, observed: 'Decorative headline and its backing interrupt the Alpha trace at visit 2.' },
  ].map(finding => ({ ...finding, page: 1, baselineSha256: before.pdfSha256, correctedSha256: after.pdfSha256 }));
  assert.deepEqual(findings.map(f => f.priority), ['high', 'medium', 'high']);
  assert.ok(findings.every(f => f.baselineSha256 === pins[0] && f.correctedSha256 === pins[1] && f.baselineSha256 !== f.correctedSha256));
  t.diagnostic(JSON.stringify({ findings, retest: 'No recurrence under the fixture-specific checks; no independent reader or gaze study.' }));
});
