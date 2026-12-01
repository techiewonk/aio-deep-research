import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-figure-audit/scripts/check-grayscale-series-preview.mjs', import.meta.url));
const run = (...args) => execFileSync(process.execPath, [script, ...args]);
const pins = {
  'baseline-rgb': '02346f4027246afa1441b82ef5c16b523d8b87e5da429f0ce147c66d95811119',
  'baseline-gray': '2675548104452b9077a472830defcd0b49bef30ec285364a1d3f85d0233a2a3a',
  'revised-rgb': '583aa069a50f6ab6833ba96621dfde2374ed9d27d30ecdf9e2576a114dc98a1d',
  'revised-gray': 'd18c8a1891ac2c0f75c8ce57a7cb64a5212d3e5b438bb665e4e55dc95ccedb31',
};

function readRaster(variant, channels) {
  const bytes = run('--raster', variant);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pins[variant]);
  const header = Buffer.from(`P${channels === 3 ? 6 : 5}\n600 360\n255\n`);
  assert.ok(bytes.subarray(0, header.length).equals(header));
  const pixels = bytes.subarray(header.length);
  assert.equal(pixels.length, 600 * 360 * channels);
  return (x, y, length = 1) => pixels.subarray((y * 600 + x) * channels, (y * 600 + x + length) * channels);
}

test('reports the observed conflict and repair at the same declared target size', () => {
  const report = JSON.parse(run());
  assert.equal(report.result, 'synthetic-projection-demonstrated');
  assert.deepEqual(report.finalSize, { widthPx: 600, heightPx: 360, intendedPpi: 300, widthIn: 2, heightIn: 1.2 });
  assert.deepEqual(report.plot, {
    sampledColumnsPerSeries: 464, baselineRgbDifferentColumns: 464, baselineGrayDifferentColumns: 0, revisedGrayDifferentColumns: 192,
  });
  assert.deepEqual(report.legend, {
    sampledColumnsPerSeries: 156, baselineRgbDifferentColumns: 156, baselineGrayDifferentColumns: 0, revisedGrayDifferentColumns: 60,
  });
  assert.equal(report.swappedColorsProduceSameRevisedGray, true);
  assert.equal(report.grayscale.isCvdSimulation, false);
  assert.equal(report.manualFinalPlacementVisualReview, 'not-tested');
  assert.deepEqual(report.rasterSha256, pins);
});

test('emits pinned raster bytes with equal grayscale swatches and a real dash sequence', () => {
  const baselineRgb = readRaster('baseline-rgb', 3);
  const baseline = readRaster('baseline-gray', 1);
  const revisedRgb = readRaster('revised-rgb', 3);
  const revised = readRaster('revised-gray', 1);
  assert.deepEqual([...baselineRgb(64, 318)], [184, 32, 32]);
  assert.deepEqual([...baselineRgb(328, 318)], [24, 59, 235]);
  assert.deepEqual([...revisedRgb(328, 318, 17).subarray(45)], [24, 59, 235, 255, 255, 255]);
  const solid = Buffer.alloc(156, 64);
  assert.deepEqual(baseline(64, 318, 156), solid);
  assert.deepEqual(baseline(328, 318, 156), solid);
  assert.deepEqual(revised(64, 318, 156), solid);
  const on = Buffer.alloc(16, 64);
  const off = Buffer.alloc(12, 255);
  assert.deepEqual(revised(328, 318, 156), Buffer.concat([on, off, on, off, on, off, on, off, on, off, on]));
  // Verify an actual gap on the lower data trace, not only the legend.
  assert.equal(baseline(80, 240)[0], 64);
  assert.equal(revised(79, 240)[0], 64);
  assert.equal(revised(80, 240)[0], 255);
  assert.equal(revised(92, 237)[0], 64);
});

test('rejects unrecognized raster requests without emitting evidence', () => {
  const run = spawnSync(process.execPath, [script, '--raster', 'other'], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.equal(run.stdout, '');
  assert.match(run.stderr, /Usage:/);
});
