import { createHash } from 'node:crypto';

// Original fixed fixture. Draw at the target sampling grid; never resize.
const width = 600;
const height = 360;
const colors = [[184, 32, 32], [24, 59, 235]];
const plot = { x: 64, length: 464 };
const series = [
  { name: 'A', ys: [146, 128, 142, 100, 82], keyX: 64, glyph: [14, 17, 17, 31, 17, 17, 17] },
  { name: 'B', ys: [244, 216, 220, 189, 199], keyX: 328, glyph: [30, 17, 17, 30, 17, 17, 30] },
];
const keyY = 318;
const keyLength = 156;
const strokeWidth = 6;
const dashOn = 16;
const dashOff = 12;
const knots = [0, 116, 232, 348, 463];

function plotY(ys, dx) {
  const right = knots.findIndex((x, i) => i > 0 && dx <= x);
  const left = right - 1;
  return ys[left] + Math.round((ys[right] - ys[left]) * (dx - knots[left]) / (knots[right] - knots[left]));
}

function render(revised, palette) {
  const rgb = Buffer.alloc(width * height * 3, 255);
  const rect = (x, y, w, h, [r, g, b]) => {
    for (let row = y; row < y + h; row++) {
      for (let col = x; col < x + w; col++) {
        const at = (row * width + col) * 3;
        rgb[at] = r;
        rgb[at + 1] = g;
        rgb[at + 2] = b;
      }
    }
  };
  const axes = [190, 190, 190];
  const text = [30, 30, 30];
  rect(48, 44, 2, 234, axes);
  rect(48, 276, 504, 2, axes);
  for (const [i, { ys, keyX, glyph }] of series.entries()) {
    const trace = (x, length, yAt) => {
      for (let dx = 0; dx < length; dx++) {
        if (revised && i === 1 && dx % (dashOn + dashOff) >= dashOn) continue;
        rect(x + dx, yAt(dx) - strokeWidth / 2, 1, strokeWidth, palette[i]);
      }
    };
    trace(plot.x, plot.length, dx => plotY(ys, dx));
    trace(keyX, keyLength, () => keyY);
    for (const [row, mask] of glyph.entries()) {
      for (let col = 0; col < 5; col++) {
        if (mask & (16 >> col)) rect(keyX + keyLength + 12 + col * 4, keyY - 14 + row * 4, 4, 4, text);
      }
    }
  }
  return rgb;
}

function grayscale(rgb) {
  const gray = Buffer.alloc(width * height);
  for (let n = 0, i = 0; n < gray.length; n++, i += 3) {
    gray[n] = Math.floor((2126 * rgb[i] + 7152 * rgb[i + 1] + 722 * rgb[i + 2] + 5000) / 10000);
  }
  return gray;
}

function encode(pixels, channels) {
  return Buffer.concat([Buffer.from(`P${channels === 3 ? 6 : 5}\n${width} ${height}\n255\n`), pixels]);
}

const baselineRgb = render(false, colors);
const revisedRgb = render(true, colors);
const baselineGray = grayscale(baselineRgb);
const revisedGray = grayscale(revisedRgb);
const rasters = new Map([
  ['baseline-rgb', encode(baselineRgb, 3)],
  ['baseline-gray', encode(baselineGray, 1)],
  ['revised-rgb', encode(revisedRgb, 3)],
  ['revised-gray', encode(revisedGray, 1)],
]);

function compareTraces(pixels, channels, traceLength, point) {
  let differentColumns = 0;
  for (let dx = 0; dx < traceLength; dx++) {
    const [a, b] = series.map(spec => {
      const [x, y] = point(spec, dx);
      const i = (y * width + x) * channels;
      return pixels.subarray(i, i + channels);
    });
    if (!a.equals(b)) differentColumns++;
  }
  return differentColumns;
}

function compare(baseline, revised, length, point) {
  return {
    sampledColumnsPerSeries: length,
    baselineRgbDifferentColumns: compareTraces(baseline, 3, length, point),
    baselineGrayDifferentColumns: compareTraces(baselineGray, 1, length, point),
    revisedGrayDifferentColumns: compareTraces(revised, 1, length, point),
  };
}

const args = process.argv.slice(2);
if (args.length === 2 && args[0] === '--raster' && rasters.has(args[1])) {
  process.stdout.write(rasters.get(args[1]));
} else if (args.length) {
  console.error('Usage: node check-grayscale-series-preview.mjs [--raster baseline-rgb|baseline-gray|revised-rgb|revised-gray]');
  process.exitCode = 2;
} else {
  const plotComparison = compare(baselineRgb, revisedGray, plot.length, ({ ys }, dx) => [plot.x + dx, plotY(ys, dx)]);
  const legendComparison = compare(baselineRgb, revisedGray, keyLength, ({ keyX }, dx) => [keyX + dx, keyY]);
  const swappedColorsProduceSameRevisedGray = revisedGray.equals(grayscale(render(true, [...colors].reverse())));
  const demonstrated = [plotComparison, legendComparison].every(row =>
    row.baselineRgbDifferentColumns === row.sampledColumnsPerSeries &&
    row.baselineGrayDifferentColumns === 0 && row.revisedGrayDifferentColumns > 0) &&
    swappedColorsProduceSameRevisedGray;
  console.log(JSON.stringify({
    schemaVersion: 1,
    result: demonstrated ? 'synthetic-projection-demonstrated' : 'synthetic-projection-not-demonstrated',
    finalSize: { widthPx: width, heightPx: height, intendedPpi: 300, widthIn: 2, heightIn: 1.2 },
    grayscale: { model: 'rounded Rec. 709 luma of encoded RGB channels', weights: [0.2126, 0.7152, 0.0722], isCvdSimulation: false },
    style: { baseline: ['solid', 'solid'], revised: ['solid', 'dashed'], dashOnColumns: dashOn, dashOffColumns: dashOff, strokeWidthPx: strokeWidth },
    plot: plotComparison,
    legend: legendComparison,
    swappedColorsProduceSameRevisedGray,
    rasterSha256: Object.fromEntries([...rasters].map(([name, raster]) => [name, createHash('sha256').update(raster).digest('hex')])),
    manualFinalPlacementVisualReview: 'not-tested',
  }, null, 2));
  if (!demonstrated) process.exitCode = 1;
}
