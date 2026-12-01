const present = value => typeof value === 'string' && value.trim().length > 0;
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

// This vocabulary describes only the sampled series, not inference between points.
function trend(values) {
  if (values.every(value => value === values[0])) return 'flat';
  if (values.slice(1).every((value, index) => value > values[index])) return 'rises at every sample';
  if (values.slice(1).every((value, index) => value < values[index])) return 'falls at every sample';
  if (values.at(-1) > values[0]) return 'ends higher, without rising at every sample';
  if (values.at(-1) < values[0]) return 'ends lower, without falling at every sample';
  return 'ends at its starting value after varying';
}

export function describeTwoSeries(ledger, draft) {
  const { x, xUnit, yUnit, series, interval } = ledger;
  if (!Array.isArray(x) || x.length < 2 || !x.every(Number.isFinite) ||
      x.slice(1).some((value, index) => value <= x[index]) || !present(xUnit) || !present(yUnit) ||
      !Array.isArray(series) || series.length !== 2 || !series.every(({ name, values }) =>
        present(name) && Array.isArray(values) && values.length === x.length && values.every(Number.isFinite)) ||
      series[0].name === series[1].name || !present(interval)) throw new TypeError('Invalid description ledger');
  const [a, b] = series;
  const [lastA, lastB] = [a.values.at(-1), b.values.at(-1)];
  const relation = lastA === lastB ? 'matches' : lastA > lastB ? 'is higher than' : 'is lower than';
  const comparison = `${a.name} (${lastA} ${yUnit}) ${relation} ${b.name} (${lastB} ${yUnit}) at ${x.at(-1)} ${xUnit}`;
  const trends = series.map(({ values }) => trend(values));
  const findings = [];
  if (draft.xUnit !== xUnit || draft.yUnit !== yUnit) findings.push('axis-unit-mismatch');
  if (draft.comparison !== comparison) findings.push('unsupported-comparison');
  if (!Array.isArray(draft.trends) || draft.trends.length !== 2 || trends.some((value, i) => draft.trends[i] !== value)) {
    findings.push('unsupported-trend');
  }
  if (!present(draft.interval)) findings.push('uncertainty-cue-missing');
  else if (draft.interval !== interval) findings.push('uncertainty-cue-mismatch');
  return {
    findings,
    short: `Two-series plot. ${comparison}.`,
    long: `Samples at ${x.join(', ')} ${xUnit}; values in ${yUnit}. ${series.map(({ name, values }, i) =>
      `${name}: ${values.join(', ')} (${trends[i]})`).join('; ')}. ${comparison}. Uncertainty: ${interval}.`,
  };
}

const boxFits = (box, size) => {
  if (!Array.isArray(box) || box.length !== 4 || !Array.isArray(size) || size.length !== 2 ||
      !box.every(Number.isSafeInteger) || !size.every(Number.isSafeInteger)) return false;
  const [x, y, width, height] = box;
  return x >= 0 && y >= 0 && width > 0 && height > 0 && x <= size[0] - width && y <= size[1] - height;
};

// Audit a known, isolated horizontal scale overlay; do not infer bar endpoints from image texture.
export function auditScaleBar({ source, calibration, crop, raster, bar }) {
  if (!isDigest(source.sha256) || source.sha256 !== calibration.sourceSha256) return { finding: 'stale-calibration' };
  if (calibration.unit !== 'um' || bar.unit !== calibration.unit) return { finding: 'unsupported-unit' };
  if (!boxFits(crop, source.size)) return { finding: 'invalid-crop' };
  const [width, height] = raster.size;
  const { pixels } = raster;
  if (![width, height].every(value => Number.isSafeInteger(value) && value > 0 && value <= 1024) ||
      !(pixels instanceof Uint8Array) || pixels.length !== width * height ||
      ![bar.row, bar.start].every(Number.isSafeInteger) || bar.row < 0 || bar.row >= height || bar.start < 0 || bar.start >= width ||
      ![calibration.unitsPerSourcePixel, bar.length].every(value => Number.isFinite(value) && value > 0)) {
    return { finding: 'invalid-scale-record' };
  }
  if (width * crop[3] !== height * crop[2]) return { finding: 'nonuniform-resize' };
  const expected = bar.length / calibration.unitsPerSourcePixel * (width / crop[2]);
  if (!Number.isSafeInteger(expected) || expected < 1 || expected > width - bar.start) return { finding: 'invalid-expected-span' };
  const row = pixels.subarray(bar.row * width, (bar.row + 1) * width);
  let end = bar.start;
  while (end < width && row[end] === 255) end++;
  const measured = end - bar.start;
  const extraInk = row.subarray(0, bar.start).some(Boolean) || row.subarray(end).some(Boolean);
  return { expected, measured, finding: measured === expected && !extraInk ? null : 'bar-span-mismatch' };
}

export function auditPanelRecords(ledger, panels) {
  if (Object.keys(ledger).length !== panels.length || new Set(panels.map(panel => panel.id)).size !== panels.length ||
      panels.some(panel => !Object.hasOwn(ledger, panel.id))) throw new TypeError('Panel IDs must match the ledger');
  return panels.map(panel => {
    const { id, origin, sourceSha256, crop, legend, extents } = panel;
    const expected = ledger[id];
    const findings = [];
    if (!isDigest(sourceSha256) || sourceSha256 !== expected.sourceSha256 || origin !== expected.origin) findings.push('source-mapping');
    if (!boxFits(crop, expected.sourceSize)) findings.push('out-of-bounds-crop');
    if (expected.origin === 'evidence') {
      for (const field of ['title', 'unit', 'denominator', 'intervalMethod']) {
        if (!present(expected.legend[field]) || legend[field] !== expected.legend[field]) findings.push(`legend-${field}`);
      }
      for (const field of ['errorBars', 'significance']) {
        const required = expected.encodings.includes(field) || legend[field] != null || expected.legend[field] != null;
        if (required && (!present(expected.legend[field]) || legend[field] !== expected.legend[field])) {
          findings.push(`legend-${field}`);
        }
      }
      for (const format of ['vector', 'raster']) {
        const extent = extents?.[format];
        if (!Array.isArray(extent) || extent.length !== 2 || !extent.every(Number.isFinite) || extent[0] > extent[1]) {
          findings.push(`${format}-extent-missing-or-invalid`);
        } else if (expected.values.some(value => value < extent[0] || value > extent[1])) {
          findings.push(`${format}-extent-excludes-values`);
        }
      }
    } else if (legend.disclosure !== expected.legend.disclosure || !present(expected.legend.disclosure)) {
      findings.push('illustration-disclosure');
    }
    return { id, findings };
  });
}
