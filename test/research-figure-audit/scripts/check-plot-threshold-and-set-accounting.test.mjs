import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import test from 'node:test';
import { exclusiveIntersections, page, parentShares, readPinnedLedger, renderThresholdPdf, thresholdPlot, thresholdPolicy }
  from '../../../skills/research-figure-audit/scripts/check-plot-threshold-and-set-accounting.mjs';

const labelLedger = readPinnedLedger('threshold-label-ledger');
const exportLedger = readPinnedLedger('threshold-export-ledger');
const setLedger = readPinnedLedger('exclusive-membership-ledger');
const countLedger = readPinnedLedger('parent-count-ledger');
const labelPlot = thresholdPlot(labelLedger);
const exportPlot = thresholdPlot(exportLedger);
const markRows = model => model.marks.map(({ id, plotted, score, passes, at }) => [id, plotted, score, passes, ...at]);
const inputRows = model => model.rows.map(({ id, effect, raw, adjusted }) => [id, effect, raw, adjusted]);
const leaderRows = model => model.leaders.map(({ id, label, from, to }) => [id, label, ...from, ...to]);
const labelMarks = [
  ['f01', 0.01, 2, true, 330, 228], ['f02', 0.01, 2, true, 342, 228], ['f03', 0.1, 1, false, 120, 264],
  ['f04', 0.00001, 5, true, 150, 120], ['f06', 0.001, 3, false, 300, 192],
];
const exportMarks = [
  ['f11', 0.01, 2, true, 150, 228], ['f12', 0.01, 2, true, 138, 228], ['f13', 0.1, 1, false, 360, 264],
  ['f14', 0.00001, 5, true, 330, 120], ['f16', 0.001, 3, false, 180, 192],
];
const labelLeaders = [['f01', 'Twin', 330, 228, 288, 83], ['f02', 'Twin', 342, 228, 382, 83]];
const exportLeaders = [['f12', 'Twin', 138, 228, 96, 83], ['f11', 'Twin', 150, 228, 190, 83]];
const expectedTitle = 'Synthetic threshold plot: effect vs -log10(adjusted)';
const expectedCutoffs = 'Cutoffs: abs(effect) >= 1.5; adjusted <= 0.01';

function reverseRows(raw) {
  const [header, ...rows] = raw.trimEnd().split('\n');
  return `${header}\n${rows.reverse().join('\n')}\n`;
}

test('814310c485a4 original: discordance, inclusive cutoffs and overlapping stable-ID leader endpoints', () => {
  assert.equal(labelPlot.cutoffs, expectedCutoffs);
  assert.deepEqual(inputRows(labelPlot).slice(0, 3), [
    ['f01', 1.5, 0.1, 0.01], ['f02', 1.7, 0.1, 0.01], ['f03', -2, 0.001, 0.1],
  ]);
  assert.deepEqual(markRows(labelPlot), labelMarks);
  assert.deepEqual(leaderRows(labelPlot), labelLeaders);
  assert.deepEqual(leaderRows(thresholdPlot(reverseRows(labelLedger))), labelLeaders);
});

test('814310c485a4 consolidated: declared adjusted column, zero floor, and missing omission preserve endpoints', () => {
  assert.deepEqual(thresholdPolicy, { x: 'effect', y: 'adjusted', effectMin: 1.5, adjustedMax: 0.01,
    zeroFloor: 0.00001, missing: 'omit' });
  assert.deepEqual(inputRows(labelPlot).slice(3), [
    ['f04', -1.5, 0.1, 0], ['f05', 2, 0.001, null], ['f06', 1, null, 0.001],
  ]);
  assert.deepEqual(labelPlot.excluded, ['f05']);
  assert.deepEqual(markRows(labelPlot), labelMarks);
  assert.deepEqual(leaderRows(labelPlot), labelLeaders);
});

test('89279fbafbd7 original: title and marks reconcile to a second fixed ledger', () => {
  assert.deepEqual(inputRows(exportPlot), [
    ['f11', -1.5, 0.1, 0.01], ['f12', -1.7, 0.1, 0.01], ['f13', 2, 0.0001, 0.1],
    ['f14', 1.5, null, 0], ['f15', -2, 0, null], ['f16', -1, 0.001, 0.001],
  ]);
  assert.equal(exportPlot.title, expectedTitle);
  assert.deepEqual(markRows(exportPlot), exportMarks);
  assert.deepEqual(exportPlot.excluded, ['f15']);
});

test('89279fbafbd7 consolidated: raw zero is not a fallback; adjusted zero and duplicate labels retain distinct identities', () => {
  assert.deepEqual(markRows(exportPlot), exportMarks);
  assert.deepEqual(exportPlot.excluded, ['f15']);
  assert.deepEqual(leaderRows(exportPlot), exportLeaders);
  assert.deepEqual(thresholdPlot(reverseRows(exportLedger)), exportPlot);
});

const exactCells = [
  { sets: 'A', count: 1, items: ['a1'] }, { sets: 'B', count: 1, items: ['b1'] },
  { sets: 'A+B', count: 2, items: ['ab1', 'ab2'] }, { sets: 'C', count: 2, items: ['c1', 'c2'] },
  { sets: 'A+C', count: 0, items: [] }, { sets: 'B+C', count: 1, items: ['bc1'] },
  { sets: 'A+B+C', count: 1, items: ['abc'] },
];

test('0ac4e9a403f4 original: three set names, all exclusive cells, and a display-only filter', () => {
  const before = exclusiveIntersections(setLedger);
  const after = exclusiveIntersections(setLedger, 2);
  assert.deepEqual(before, { sourceTotals: { A: 4, B: 5, C: 4 }, unionTotal: 8,
    rows: exactCells, visible: exactCells.filter(row => row.count > 0) });
  assert.deepEqual(after, { sourceTotals: { A: 4, B: 5, C: 4 }, unionTotal: 8,
    rows: exactCells, visible: [exactCells[2], exactCells[3]] });
});

test('0ac4e9a403f4 consolidated: duplicate and triple members count exactly once per exclusive cell', () => {
  for (const minimum of [1, 2, 3]) {
    const model = exclusiveIntersections(reverseRows(setLedger), minimum);
    assert.deepEqual(model.rows, exactCells);
    assert.deepEqual(model.rows.filter(row => row.items.includes('abc')), [exactCells[6]]);
    const items = model.rows.flatMap(row => row.items);
    assert.equal(items.length, new Set(items).size);
    assert.equal(items.length, 8);
    assert.deepEqual(model.sourceTotals, { A: 4, B: 5, C: 4 });
    assert.deepEqual(model.visible, minimum === 1 ? [exactCells[0], exactCells[1], exactCells[2], exactCells[3],
      exactCells[5], exactCells[6]] : minimum === 2 ? [exactCells[2], exactCells[3]] : []);
  }
});

const falseTotal = countLedger.replace('Parent,10\n', 'Parent,11\n');
const sumMismatch = /parent total 11 does not match child sum 10/;

test('e7c9b97f0efb original: exact category shares; false parent total flagged', () => {
  assert.deepEqual(parentShares(countLedger).rows, [
    { category: 'One', count: 2, share: 0.2 }, { category: 'Two', count: 3, share: 0.3 },
    { category: 'Three', count: 5, share: 0.5 },
  ]);
  assert.throws(() => parentShares(falseTotal), sumMismatch);
});

test('e7c9b97f0efb consolidated: summed denominator 10 and no shares returned for declared 11', () => {
  const model = parentShares(countLedger);
  assert.equal(model.parent, 'Parent');
  assert.equal(model.total, 10);
  assert.deepEqual(model.rows.map(row => [row.count, row.share]), [[2, 0.2], [3, 0.3], [5, 0.5]]);
  assert.equal(model.rows.reduce((sum, row) => sum + row.share, 0), 1);
  assert.throws(() => parentShares(falseTotal), sumMismatch);
});

test('fixture parsers reject ambiguous, out-of-domain and duplicate-ID tokens', () => {
  for (const p of ['', '00', '0.01 ', '0.01\r', '0.01 ', '1e-2', '0.010', '-0', 'NaN', '0.02', '0.01,extra']) {
    assert.throws(() => thresholdPlot(labelLedger.replace('0.1,0.01\n', `0.1,${p}\n`)), /noncanonical/);
  }
  assert.throws(() => thresholdPlot(labelLedger.replace('f02,', 'f01,')), /duplicate feature ID/);
  assert.throws(() => thresholdPlot(labelLedger.replace('1.5,', '2.1,')), /canonical bounds/);
  assert.throws(() => exclusiveIntersections(setLedger.replace('C,c1', 'D,c1')), /noncanonical/);
  assert.throws(() => exclusiveIntersections(setLedger, '2'), /display minimum/);
  assert.throws(() => parentShares(countLedger.replace('One,2', 'One,02')), /noncanonical/);
  assert.throws(() => parentShares(countLedger.replace('Two,3', 'One,3')), /parent\/child shape/);
  assert.throws(() => parentShares(`${countLedger}${'More,1\n'.repeat(25)}`), /too many rows/);
});

const rasterTool = process.env.PLOT_ACCOUNTING_PDFTOPPM;
const textTool = process.env.PLOT_ACCOUNTING_PDFTOTEXT;
const skip = rasterTool === undefined && textTool === undefined ? 'explicit Poppler paths not configured' : false;

function renderProof(raw) {
  for (const tool of [rasterTool, textTool]) {
    assert.ok(tool && isAbsolute(tool) && statSync(tool).isFile(), 'set both renderer paths to reviewed executables');
  }
  const pdf = renderThresholdPdf(raw);
  assert.ok(pdf.length < 8192);
  function execute(tool, args, maxBuffer) {
    const result = spawnSync(tool, args, { input: pdf, timeout: 10_000, maxBuffer, windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr.toString('utf8'));
    return result.stdout;
  }
  const raster = execute(rasterTool, ['-gray', '-r', '72', '-singlefile', '-'], 240_000);
  const header = `P5\n${page.width} ${page.height}\n255\n`;
  assert.equal(raster.subarray(0, header.length).toString('ascii'), header);
  assert.equal(raster.length, header.length + page.width * page.height);
  return { pixel: (x, y) => raster[header.length + y * page.width + x],
    lines: execute(textTool, ['-layout', '-enc', 'UTF-8', '-', '-'], 8192).toString('utf8').trim().split('\n')
      .map(line => line.trim()) };
}

for (const [prefix, raw, marks, leaders, omitted, absent, counterfactual] of [
  ['814310c485a4', labelLedger, labelMarks, labelLeaders, 'f05', [360, 192], [120, 192]],
  ['89279fbafbd7', exportLedger, exportMarks, exportLeaders, 'f15', [120, 120], [360, 156]],
]) {
  test(`${prefix} figure proof: raster marks and leaders, exported title and policy`, { skip }, () => {
    const { pixel, lines } = renderProof(raw);
    assert.deepEqual(lines.filter(Boolean).slice(0, 3), [expectedTitle, expectedCutoffs, '-log10(adjusted)']);
    assert.ok(lines.includes(`Adjusted zero plotted at 1e-5. Missing adjusted omitted: ${omitted}.`));
    assert.ok(lines.some(line => line.replace(/ +/g, ' ') === leaders.map(([id, label]) => `${label} ${id}`).join(' ')),
      'both distinct IDs appear in left-to-right export order');
    for (const [id, , , passes, x, y] of marks) {
      assert.ok(pixel(x, y) < 64, `missing mark for ${id}`);
      if (passes) assert.ok(pixel(x - 4, y - 4) > 180, `circle corner for ${id}`);
      else assert.ok(pixel(x - 4, y - 4) < 100, `square corner for ${id}`);
    }
    for (const [x, y] of [absent, counterfactual]) assert.equal(pixel(x, y), 255, 'unexpected raw fallback mark');
    for (const [id, , x, y, tx, ty] of leaders) {
      for (const top of [85, 150, 218]) {
        const left = Math.round(tx + (x - tx) * (top - ty) / (y - ty));
        assert.ok([-1, 0, 1].some(dx => pixel(left + dx, top) < 150), `leader for ${id} missing at ${top}`);
      }
    }
    for (const [x, y] of [[150, 180], [330, 180], [90, 228]]) {
      assert.ok([-2, -1, 0, 1, 2].some(d => pixel(x + (y === 228 ? d : 0), y + (y === 180 ? d : 0)) < 230),
        'missing threshold guide');
    }
  });
}
