import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = JSON.stringify;
const source = {
  encoding: { labels: [[26, 23], [32, 28]], traces: ['A', 'B'], keys: ['B', 'A'] },
  priority: { unit: 'ms', minimumContrast: 4.5, minimumDecorationGapPx: 3 },
  occlusion: { marks: [[94, 42], [118, 52]], minimumDecorationGapPx: 3 },
  coverage: { category: 'North lab', rows: [
    { id: 'a', point: [50, 59], shown: true, label: [28, 40] },
    { id: 'b', point: [100, 71], shown: true, label: [34, 45] },
    { id: 'c', point: [148, 87], shown: false, exclusionReason: null },
  ] },
};

// Fixed monochrome synthetic fixtures: geometry, not font substitution, controls
// the overlap and contrast probes. The title is also presented as visible text.
const svg = (body, title = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="2.5in" height="1.25in" viewBox="0 0 240 120">${title ? `<title>${title}</title><text id="title" x="14" y="19" font-family="sans-serif" font-size="14">${title}</text>` : ''}${body}</svg>`;
const rect = (id, x, y, w, h, fill = '#171717') => `<rect id="${id}" x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const label = (id, [x, y], glyph) => `<path id="${id}" transform="translate(${x} ${y})" d="${glyph}"/>`;
const glyphs = ['M0 0h3v5h6V0h3v13H9V8H3v5H0Z', 'M0 0h14v3H9v10H6V3H0Z'];
const labels = (origins, i) => origins.map((xy, k) => i == null || i === k ? label(`label-${k}`, xy, glyphs[k]) : '').join('');
const marks = (rows) => rows.map(({ id, point: [x, y] }) => rect(`mark-${id}`, x, y, 8, 8)).join('');
const axes = '<path d="M18 33v67h154" fill="none" stroke="#777"/>';
const line = (id, x, y, dashed) => `<path id="${id}" d="M${x} ${y}h24" stroke="#171717" stroke-width="2"${dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
const encoding = fixed => svg(axes + labels(fixed ? [[26, 23], [44, 28]] : source.encoding.labels) +
  line('trace-a', 56, 53, false) + line('trace-b', 56, 75, fixed) +
  line('key-b', 176, 46, fixed) + line('key-a', 176, 65, false) +
  '<text x="204" y="50">B</text><text x="204" y="69">A</text>');
const spacing = rect('decoration-1', 180, 93, 10, 2) + rect('decoration-2', 191, 93, 10, 2);
const priority = fixed => svg(axes + rect('mark-a', 62, 57, 8, 8) + spacing +
  `<path id="unit" aria-label="ms" transform="translate(102 105)" fill="${fixed ? '#171717' : '#f5f5f5'}" d="M0 0h10v8H8V2H6v6H4V2H2v6H0ZM13 0h8v2h-6v1h6v5h-8V6h6V5h-6Z"/>`);
const occlusion = covered => svg(axes + marks(source.occlusion.marks.map((point, id) => ({ id, point }))) + spacing +
  (covered ? rect('legend', 90, 37, 48, 26, '#eee') + '<text x="97" y="48" font-size="8">Group</text>' : ''));
const title = 'All regional labs';
const coverageLabels = source.coverage.rows.filter(row => row.shown).map(row => row.label);
const fixtures = {
  source: json(source), encoding: encoding(false), encodingControl: encoding(true),
  encodingA: svg(labels(source.encoding.labels, 0)), encodingB: svg(labels(source.encoding.labels, 1)),
  priority: priority(false), priorityRevised: priority(true),
  occlusion: occlusion(true), occlusionControl: occlusion(false),
  coverage: svg(axes + marks(source.coverage.rows.filter(row => row.shown)) + labels(coverageLabels), title),
  coverageControl: svg(axes + marks(source.coverage.rows) + labels([[28, 40], [47, 45]]), 'North lab'),
  coverageA: svg(labels(coverageLabels, 0)), coverageB: svg(labels(coverageLabels, 1)),
};

// Retained fixture digests, not derived from the observed bytes at verification time.
const pins = {
  source: '39ebd3b178998a394ba1b426a5f5b7e33b4953d6a0cfa78e28cfc33b78d40825',
  encoding: '6d263125476689681490b14e708175ae4b46d75e82d5ab0dfbc612fb2af24b71',
  encodingControl: '9254175a4c17d22299ab78ff1bb152c0f1ae08c7f3b90e4dd4daa3b7bd758687',
  encodingA: '4960893dd9880be7f2abf30e2b28a75d60110c782f948488723fe35d7b088382',
  encodingB: '801a83027c8ad076995f4b459d9d2f4d8b7314f88225b778acf3ddea40f429fc',
  priority: '1c9597bb6ac302685529e5f82f9133676c0543d0639a7ce9412a81b6c86514c8',
  priorityRevised: '7ec70846b9a561b1a36d8582bdba283db6713b6167b4ccf0f343bdce4f12fd55',
  occlusion: '1217db8ea8d557378fcfd559951e68866c9e0b7fc0df31343c8c882d3d882767',
  occlusionControl: 'c4a7e756fe0638de9a20f16f596d5f77e6b7042b0d0b7e9707c98ac5311fc301',
  coverage: '547533a0cb41ea1650497c7cd859ee84be58806d0f6a4be747a4c71c6bccc7f7',
  coverageControl: '0bfd44c560ce31557c647920f46606391b244f14376ba2dfd049aa1b41b68cbf',
  coverageA: 'e35d6fb65a3b962759d79c0cbbce16a22de14614e711dc1d81269dcd72bdc06f',
  coverageB: '4dae66c0c95bdf439cc0489b6d38b44170b158bdf359d146896ae28b0dc265fe',
};
const actualPins = Object.fromEntries(Object.entries(fixtures).map(([key, value]) => [key, sha(value)]));
test('fixed synthetic ledger, exports and controls match independent byte pins', t => {
  t.diagnostic(json(actualPins));
  assert.deepEqual(actualPins, pins);
});

const python = process.env.FIGURE_PROOF_QT_PYTHON;
const renderOptions = { skip: python ? false : 'not-tested: select a trusted preinstalled absolute Python path with PySide6' };
const width = 240, height = 120;
const placement = { view: 'full viewport', sizeIn: [2.5, 1.25], sampleDpi: 96, width, height };
const qt = `
import sys
from PySide6.QtCore import QByteArray, QRectF, qVersion
from PySide6.QtGui import QImage, QPainter
from PySide6.QtWidgets import QApplication
from PySide6.QtSvg import QSvgRenderer
app = QApplication(['figure-proof', '-platform', 'offscreen'])
svg = QSvgRenderer(QByteArray(sys.stdin.buffer.read(4096)))
assert svg.isValid() and svg.viewBox() == QRectF(0, 0, 240, 120).toRect()
image = QImage(240, 120, QImage.Format.Format_RGB32)
image.fill(0xffffffff)
painter = QPainter(image)
svg.render(painter, QRectF(0, 0, 240, 120))
painter.end()
sys.stderr.write('Qt ' + qVersion() + '\\n')
sys.stdout.buffer.write(bytes(image.convertToFormat(QImage.Format.Format_Grayscale8).constBits()))
`;
function render(key) {
  assert.ok(isAbsolute(python), 'choose an explicit absolute path to preinstalled Python with PySide6');
  assert.equal(actualPins[key], pins[key]);
  const result = spawnSync(python, ['-I', '-c', qt], { input: fixtures[key], maxBuffer: 128 * 1024, timeout: 15000, windowsHide: true });
  const stderr = result.stderr?.toString() ?? '';
  assert.equal(result.status, 0, result.error?.message ?? stderr);
  assert.equal(result.stdout.length, width * height);
  const engine = stderr.trim().split(/\r?\n/).find(line => /^Qt \d/.test(line));
  assert.ok(engine);
  return { artifact: `${key}.svg`, sha256: pins[key], pixelSha256: sha(result.stdout), engine,
    at: (x, y) => result.stdout[y * width + x] };
}
function crop([x, y, w, h], fn) {
  return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => fn(x + i, y + j))).flat();
}
const pixels = (raster, box) => crop(box, raster.at);
const dark = (raster, box) => pixels(raster, box).filter(value => value < 64).length;
const linear = g => g / 255 <= 0.04045 ? g / 255 / 12.92 : ((g / 255 + 0.055) / 1.055) ** 2.4;
const gapBox = [180, 93, 21, 1];
function gapWidth(raster) {
  const row = pixels(raster, gapBox);
  assert.equal(row[0], 23);
  assert.equal(row.at(-1), 23);
  assert.deepEqual(row.map(value => value === 255), Array.from({ length: 21 }, (_, i) => i === 10));
  return row.filter(value => value === 255).length;
}
function overlap(raster, a, b, box) {
  const inBoth = crop(box, (x, y) => {
    if (a.at(x, y) >= 64 || b.at(x, y) >= 64) return 0;
    assert.ok(raster.at(x, y) < 64, 'isolated masks must agree with the composite');
    return 1;
  });
  return inBoth.reduce((sum, ink) => sum + ink, 0);
}
const finding = (id, impact, artifactLocators, evidenceLocators, criterion, observed, retest) =>
  ({ id, impact, artifactLocators, evidenceLocators, criterion, observed, retest });
function report(t, rendered, findings, extra = {}) {
  const [{ artifact, sha256 }] = rendered;
  t.diagnostic(json({ placement, artifact, exportSha256: sha256, ledgerSha256: pins.source, viewerReview: 'not-tested',
    renders: rendered.map(({ at, ...record }) => record), findings, ...extra }));
}

test('one exact export yields separate label-collision and indistinguishable-series failures', renderOptions, t => {
  const [baseline, control, maskA, maskB] = ['encoding', 'encodingControl', 'encodingA', 'encodingB'].map(render);
  const box = [26, 23, 20, 18];
  const sharedInk = overlap(baseline, maskA, maskB, box);
  assert.ok(sharedInk > 0);
  assert.equal(dark(control, [38, 23, 6, 18]), 0, 'separated labels have a clear gap');
  const boxes = [[56, 51, 24, 4], [56, 73, 24, 4], [176, 44, 24, 4], [176, 63, 24, 4]];
  const [traceA, traceB, keyB, keyA] = boxes.map(box => pixels(baseline, box));
  assert.equal(dark(baseline, boxes[0]), 48);
  for (const sample of [traceB, keyB, keyA]) assert.deepEqual(sample, traceA);
  const [a, b, kb, ka] = boxes.map(box => pixels(control, box));
  assert.deepEqual(a, ka);
  assert.deepEqual(b, kb);
  assert.notDeepEqual(a, b);
  const findings = [
    finding('label-collision', 'reading', ['#label-0', '#label-1'], ['ledger.json#/encoding/labels', 'encodingA.svg + encodingB.svg masks'],
      'No shared glyph ink', { box, sharedInk }, 'Repeat same-size isolated-mask overlap; expect none.'),
    finding('indistinguishable-series', 'interpretation', ['#trace-a', '#trace-b', '#key-a', '#key-b'], ['ledger.json#/encoding/traces', 'ledger.json#/encoding/keys'],
      'Match each trace to only one key by stroke pattern', { boxes, allFourCropsEqual: true }, 'Repeat same-size trace/key crop comparison; A matches only solid A, B only dashed B.'),
  ];
  assert.deepEqual(findings.map(row => row.id), ['label-collision', 'indistinguishable-series']);
  report(t, [baseline, control, maskA, maskB], findings);
});

test('interpretation-blocking unit ranks ahead of minor spacing; same-size recheck is bound to new bytes', renderOptions, t => {
  const [baseline, revised] = ['priority', 'priorityRevised'].map(render);
  const measure = raster => {
    const [ink, backing] = [raster.at(102, 105), raster.at(101, 105)];
    assert.equal(backing, 255);
    return { ink, backing, ratio: (linear(backing) + 0.05) / (linear(ink) + 0.05), gapPx: gapWidth(raster) };
  };
  const before = measure(baseline), after = measure(revised);
  assert.deepEqual([before.ink, after.ink], [245, 23]);
  assert.ok(before.ratio < source.priority.minimumContrast && after.ratio >= source.priority.minimumContrast);
  assert.equal(before.gapPx, after.gapPx);
  assert.ok(after.gapPx < source.priority.minimumDecorationGapPx);
  const unit = finding('illegible-unit', 'interpretation', ['#unit (102,105)'], ['ledger.json#/priority/unit', 'neighbor backing (101,105)'],
    'Unit contrast >= 4.5:1 at fixture size', before.ratio, 'Re-sample unit and adjacent backing and recompute contrast.');
  const minor = finding('minor-spacing', 'polish', ['#decoration-1', '#decoration-2'], ['ledger.json#/priority/minimumDecorationGapPx', `pixel row ${gapBox}`],
    'Decorative-only gap >= 3 px', before.gapPx, 'Re-measure the gap; unit correction alone does not change it.');
  const rank = { interpretation: 0, polish: 1 };
  const findings = [minor, unit].sort((a, b) => rank[a.impact] - rank[b.impact]);
  assert.deepEqual(findings.map(row => row.id), ['illegible-unit', 'minor-spacing']);
  const receipt = { placement, exportSha256: baseline.sha256, findings };
  const current = (record, bytes, context) => record.exportSha256 === sha(bytes) && json(record.placement) === json(context);
  assert.ok(current(receipt, fixtures.priority, placement));
  assert.ok(!current(receipt, fixtures.priorityRevised, placement));
  assert.ok(!current(receipt, fixtures.priority, { ...placement, sizeIn: [5, 2.5] }));
  const recheck = { placement, exportSha256: revised.sha256, findings: [
    { ...unit, status: after.ratio >= source.priority.minimumContrast ? 'resolved' : 'open', observed: after.ratio },
    { ...minor, status: after.gapPx >= source.priority.minimumDecorationGapPx ? 'resolved' : 'open', observed: after.gapPx },
  ] };
  assert.ok(current(recheck, fixtures.priorityRevised, placement));
  assert.deepEqual(recheck.findings.map(row => row.status), ['resolved', 'open']);
  const locatorsOf = rows => rows.map(row => [row.artifactLocators, row.evidenceLocators]);
  assert.deepEqual(locatorsOf(recheck.findings), locatorsOf(findings));
  report(t, [baseline, revised], findings, { receipt, recheck });
});

test('two overlapping-legend reports collapse into one finding without losing either locator', renderOptions, t => {
  const [baseline, control] = ['occlusion', 'occlusionControl'].map(render);
  const probes = source.occlusion.marks.map(([x, y], index) => {
    const box = [x, y, 8, 8];
    const lost = 64 - pixels(baseline, box).filter(value => value === 23).length;
    assert.equal(pixels(control, box).filter(value => value === 23).length, 64);
    assert.equal(lost, 64);
    return { box, lost, artifactLocator: `#legend over #mark-${index}`, evidenceLocator: `ledger.json#/occlusion/marks/${index}` };
  });
  const gap = gapWidth(baseline);
  assert.ok(gap < source.occlusion.minimumDecorationGapPx);
  // Identity of the defect is the exact export, panel, and occluding object;
  // affected mark positions are evidence, not deduplication keys.
  const reports = probes.map(probe => ({ exportSha256: baseline.sha256, panel: 'full viewport', occluder: '#legend', probe }));
  const groups = new Map();
  for (const { exportSha256, panel, occluder, probe } of reports) {
    const key = json([exportSha256, panel, occluder]);
    const entries = groups.get(key) ?? [];
    entries.push(probe);
    groups.set(key, entries);
  }
  const findings = [...groups.values()].map(entries => finding('legend-obscures-marks', 'interpretation',
    entries.map(row => row.artifactLocator), entries.map(row => row.evidenceLocator),
    'Legend must not hide either data mark', entries, 'Recheck both 8×8 probes at the same size for restoration of all 64 mark pixels each.'));
  findings.push(finding('minor-spacing', 'polish', ['#decoration-1', '#decoration-2'], ['ledger.json#/occlusion/minimumDecorationGapPx', `pixel row ${gapBox}`],
    'Decorative-only gap >= 3 px', gap, 'Measure the decorative gap separately.'));
  assert.deepEqual(findings.map(row => row.id), ['legend-obscures-marks', 'minor-spacing']);
  assert.deepEqual(findings[0].artifactLocators, ['#legend over #mark-0', '#legend over #mark-1']);
  assert.deepEqual(findings[0].evidenceLocators, ['ledger.json#/occlusion/marks/0', 'ledger.json#/occlusion/marks/1']);
  report(t, [baseline, control], findings);
});

test('coverage retains unexplained exclusion, two-label overlap and overstated title separately', renderOptions, t => {
  const [baseline, control, ma, mb] = ['coverage', 'coverageControl', 'coverageA', 'coverageB'].map(render);
  const row = source.coverage.rows[2];
  const missingBox = [...row.point, 8, 8];
  assert.deepEqual([row.shown, row.exclusionReason], [false, null]);
  assert.deepEqual([dark(baseline, missingBox), dark(control, missingBox)], [0, 64]);
  for (const included of source.coverage.rows.slice(0, 2)) assert.equal(dark(baseline, [...included.point, 8, 8]), 64);
  const labelBox = [28, 40, 20, 18];
  const sharedInk = overlap(baseline, ma, mb, labelBox);
  assert.ok(sharedInk > 0);
  assert.equal(dark(control, [40, 38, 7, 18]), 0);
  const titleBox = [14, 4, 150, 20];
  assert.ok(dark(baseline, titleBox) > 0 && dark(control, titleBox) > 0, 'both titles render');
  // Semantic comparison uses the exact export text and the pinned ledger, not OCR or an invented reader receipt.
  const exactTitle = fixtures.coverage.match(/<text id="title"[^>]*>([^<]+)<\/text>/)?.[1];
  assert.equal(exactTitle, 'All regional labs');
  assert.equal(source.coverage.category, 'North lab');
  assert.notEqual(exactTitle, source.coverage.category);
  const findings = [
    finding('unexplained-exclusion', 'interpretation', ['expected #mark-c at (148,87)'], ['ledger.json#/coverage/rows/2'],
      'Plot every row or explain its exclusion', { missingBox, ink: 0, exclusionReason: row.exclusionReason }, 'Reconcile all rows and repeat the mark probe or verify the disclosed exclusion.'),
    finding('two-label-overlap', 'reading', ['#label-0', '#label-1'], ['ledger.json#/coverage/rows/0/label', 'ledger.json#/coverage/rows/1/label', 'coverageA.svg + coverageB.svg masks'],
      'No shared glyph ink', { labelBox, sharedInk }, 'Repeat same-size isolated-mask overlap for these two labels.'),
    finding('overstated-title', 'interpretation', ['#title'], ['ledger.json#/coverage/category'],
      'Name the supported category, not all labs', { text: exactTitle, ledger: source.coverage.category }, 'Confirm the rendered title is scoped to North lab and compare to the pinned ledger.'),
  ];
  assert.deepEqual(findings.map(row => row.id), ['unexplained-exclusion', 'two-label-overlap', 'overstated-title']);
  assert.ok(findings.every(row => row.artifactLocators.length && row.evidenceLocators.length));
  report(t, [baseline, control, ma, mb], findings);
});
