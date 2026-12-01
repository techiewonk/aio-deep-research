import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  auditPanelRecords, auditScaleBar, describeTwoSeries,
} from '../../../skills/research-figure-audit/scripts/check-figure-description-scale-bar-and-panel-records.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('figure description preserves the endpoint comparison but refuses a steady rise and silent intervals', () => {
  const interval = 'Whiskers show the supplied lower and upper bounds, not a significance test';
  const ledger = {
    x: [1, 2, 3, 4], xUnit: 'min', yUnit: 'mm', interval,
    series: [{ name: 'A', values: [2, 6, 4, 8] }, { name: 'B', values: [3, 3, 3, 3] }],
  };
  const comparison = 'A (8 mm) is higher than B (3 mm) at 4 min';
  const draft = { xUnit: 'min', yUnit: 'mm', comparison, trends: ['rises at every sample', 'flat'] };
  const result = describeTwoSeries(ledger, draft);
  assert.deepEqual(result, {
    findings: ['unsupported-trend', 'uncertainty-cue-missing'],
    short: `Two-series plot. ${comparison}.`,
    long: `Samples at 1, 2, 3, 4 min; values in mm. A: 2, 6, 4, 8 (ends higher, without rising at every sample); B: 3, 3, 3, 3 (flat). ${comparison}. Uncertainty: ${interval}.`,
  });
  const repaired = { ...draft, interval, trends: ['ends higher, without rising at every sample', 'flat'] };
  assert.deepEqual(describeTwoSeries(ledger, repaired).findings, []);
  assert.deepEqual(describeTwoSeries(ledger, {
    ...repaired, interval: 'standard error', comparison: 'A is higher at every sample', yUnit: 'cm',
  }).findings, ['axis-unit-mismatch', 'unsupported-comparison', 'uncertainty-cue-mismatch']);
});

test('measure the scale overlay on actual synthetic pixels after crop and resize', () => {
  const sourceSize = [8, 7];
  const sourcePixels = Uint8Array.from({ length: 56 }, (_, i) => 30 + i);
  const source = { sha256: sha256(sourcePixels), size: sourceSize };
  const calibration = { sourceSha256: source.sha256, unitsPerSourcePixel: 0.5, unit: 'um' };
  const bar = { row: 5, start: 1, unit: 'um', length: 2 };
  function render(crop, factor, drawnPixels) {
    const [x, y, cw, ch] = crop;
    const [width, height] = [cw * factor, ch * factor];
    const pixels = Uint8Array.from({ length: width * height }, (_, i) =>
      sourcePixels[(y + Math.floor(Math.floor(i / width) / factor)) * sourceSize[0] + x + Math.floor((i % width) / factor)]);
    const row = bar.row * width;
    pixels.fill(0, row, row + width);
    pixels.fill(255, row + bar.start, row + bar.start + drawnPixels);
    return { size: [width, height], pixels };
  }
  const first = [0, 0, 6, 6];
  const crop = [2, 1, 5, 4];
  assert.deepEqual(auditScaleBar({ source, calibration, crop: first, raster: render(first, 1, 4), bar }),
    { expected: 4, measured: 4, finding: null });
  const input = { source, calibration, crop, raster: render(crop, 2, 8), bar };
  assert.deepEqual(auditScaleBar(input), { expected: 8, measured: 8, finding: null });
  assert.deepEqual(auditScaleBar({ ...input, raster: render(crop, 2, 4) }),
    { expected: 8, measured: 4, finding: 'bar-span-mismatch' });
  assert.deepEqual(auditScaleBar({ ...input, calibration: { ...calibration, sourceSha256: sha256('different') } }),
    { finding: 'stale-calibration' });
  assert.deepEqual(auditScaleBar({ ...input, calibration: { ...calibration, unit: 'unknown' } }),
    { finding: 'unsupported-unit' });
});

const fixture = () => {
  const source = (origin, values) => ({ origin, values, sourceSize: [20, 10], sourceSha256: sha256(JSON.stringify({ origin, values })) });
  const ledger = {
    a: { ...source('evidence', [2, 10]), encodings: ['errorBars'], legend: {
      title: 'Paired lengths', unit: 'mm', denominator: '4 matched cards', intervalMethod: 'supplied endpoint bounds',
      errorBars: 'lower and upper bounds',
    } },
    b: { ...source('evidence', [11, 15]), encodings: [], legend: {
      title: 'Descriptive times', unit: 's', denominator: '2 cards', intervalMethod: 'none shown',
    } },
    c: { ...source('illustration', []), legend: { disclosure: 'Schematic illustration; no observations' } },
  };
  const panels = Object.entries(ledger).map(([id, { origin, sourceSha256, legend }], i) => ({
    id, origin, sourceSha256, crop: [0, 0, 20, 10], legend: { ...legend },
    ...(i < 2 && { extents: { vector: [0, 16], raster: [0, 16] } }),
  }));
  return { ledger, panels };
};

test('panel origin, crop, source and export-extent records remain separately attributable after repair', () => {
  const { ledger, panels } = fixture();
  const [a, b, c] = panels;
  const altered = [{ ...a, sourceSha256: b.sourceSha256, crop: [1, 0, 20, 10], legend: { ...a.legend, unit: b.legend.unit } },
    { ...b, extents: { ...b.extents, raster: [0, 12] } }, c];
  const first = auditPanelRecords(ledger, altered);
  assert.deepEqual(first, [
    { id: 'a', findings: ['source-mapping', 'out-of-bounds-crop', 'legend-unit'] },
    { id: 'b', findings: ['raster-extent-excludes-values'] }, { id: 'c', findings: [] },
  ]);
  const repaired = auditPanelRecords(ledger, [a, altered[1], c]);
  assert.deepEqual(repaired, [{ id: 'a', findings: [] }, first[1], first[2]]);
  assert.deepEqual(auditPanelRecords(ledger, [a, b, { ...c, legend: {} }])[2],
    { id: 'c', findings: ['illustration-disclosure'] });
  assert.throws(() => auditPanelRecords(ledger, [a, a, c]), /Panel IDs/);
});

test('panel legends do not invent meanings for error bars or significance symbols', () => {
  const { ledger, panels } = fixture();
  assert.deepEqual(auditPanelRecords(ledger, panels).flatMap(panel => panel.findings), []);
  ledger.a.legend.errorBars = null;
  ledger.b.encodings = ['significance'];
  delete panels[1].legend.intervalMethod;
  panels[1].legend.denominator = ledger.a.legend.denominator;
  assert.deepEqual(auditPanelRecords(ledger, panels), [
    { id: 'a', findings: ['legend-errorBars'] },
    { id: 'b', findings: ['legend-denominator', 'legend-intervalMethod', 'legend-significance'] },
    { id: 'c', findings: [] },
  ]);
});
