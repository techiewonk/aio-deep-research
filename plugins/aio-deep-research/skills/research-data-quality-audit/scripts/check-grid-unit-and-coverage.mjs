import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const positive = value => Number.isFinite(value) && value > 0;
const pair = (value, check) => Array.isArray(value) && value.length === 2 && Array.from(value).every(check);
const differs = (a, b) => a.some((value, index) => value !== b[index]);

export function reviewGrid(expected, raster, { catalog = false } = {}) {
  const grid = x => id(x?.objectId) && id(x.crs) && pair(x.resolution, positive);
  const rasterGrid = x => grid(x) && pair(x.shape, n => Number.isSafeInteger(n) && n > 0) && pair(x.origin, Number.isFinite);
  if (!(catalog ? grid(expected) : rasterGrid(expected)) || !rasterGrid(raster)) {
    return { status: 'blocked', issues: ['invalid-grid-metadata'] };
  }
  const issues = [];
  if (expected.crs !== raster.crs) issues.push('crs-mismatch');
  if (differs(expected.resolution, raster.resolution)) issues.push('resolution-mismatch');
  if (!catalog && differs(expected.shape, raster.shape)) issues.push('shape-mismatch');
  if (!catalog && differs(expected.origin, raster.origin)) issues.push('origin-mismatch');
  if ((!catalog && expected.hasNoDataMask !== true) || raster.hasNoDataMask !== true) issues.push('nodata-mask-missing');
  return {
    operation: catalog ? 'unreviewed-transform' : 'overlay',
    status: issues.length ? 'blocked' : 'metadata-compatible',
    sourceObjectIds: [expected.objectId, raster.objectId],
    issues,
  };
}

const units = { metric: ['kg', 'm', 1, 1], imperial: ['lb', 'in', 0.45359237, 0.0254] };
const formula = Object.freeze({ expression: 'mass_kg / height_m^2', version: 'block-loading/v1' });

export function auditBlockLoading(row) {
  const system = row?.system;
  if (!Object.hasOwn(units, system) || typeof system !== 'string') return { status: 'rejected', reason: 'ambiguous-units' };
  const [massUnit, heightUnit, massScale, heightScale] = units[system];
  if (row.massUnit !== massUnit || row.heightUnit !== heightUnit) return { status: 'rejected', reason: 'ambiguous-units' };
  if (!positive(row.height)) return { status: 'rejected', reason: 'invalid-height' };
  if (!positive(row.mass)) return { status: 'rejected', reason: 'invalid-mass' };
  const value = row.mass * massScale / ((row.height * heightScale) ** 2);
  if (!positive(value)) return { status: 'rejected', reason: 'unrepresentable-loading' };
  return { status: 'descriptive', value, unit: 'kg/m^2', formula };
}

export function trackReferenceSha256(reference) {
  const { axisId, binWidth, binCount } = reference ?? {};
  if (!id(axisId) || !Number.isSafeInteger(binWidth) || binWidth < 1 || !Number.isInteger(binCount) || binCount < 1 ||
      binCount > 64 || !Number.isSafeInteger(binWidth * binCount)) throw new RangeError('invalid toy reference');
  return digest(['toy-reference/v1', axisId, binWidth, binCount]);
}

export function reviewCoverage(reference, counts, denominator) {
  const referenceSha256 = trackReferenceSha256(reference);
  if (counts?.referenceSha256 !== referenceSha256) return { status: 'blocked', reason: 'reference-mismatch' };
  const values = counts.values;
  if (!id(counts.objectId) || !id(denominator?.objectId) || !Number.isSafeInteger(denominator.value) || denominator.value < 1 ||
      !Array.isArray(values) || values.length !== reference.binCount ||
      !Array.from(values).every(n => n === null || (Number.isSafeInteger(n) && n >= 0 && n <= denominator.value))) {
    return { status: 'blocked', reason: 'invalid-counts-or-denominator' };
  }
  const bins = values.map((count, i) => ({
    locator: `${reference.axisId}:[${i * reference.binWidth},${(i + 1) * reference.binWidth})`,
    fraction: count === null ? null : count / denominator.value,
  }));
  const plot = ['Toy coverage fractions (20 ticks = 1; . = zero; gap = missing)', ...bins.map(({ locator, fraction }) =>
    `${locator} ${fraction === null ? 'gap' : fraction === 0 ? '.' : '#'.repeat(Math.max(1, Math.round(fraction * 20)))}`)].join('\n');
  return {
    status: 'plotted', bins, plot,
    total: bins.reduce((sum, bin) => sum + (bin.fraction ?? 0), 0),
    lineage: {
      referenceSha256,
      countObjectId: counts.objectId,
      countsSha256: digest(['toy-counts/v1', counts.objectId, referenceSha256, values]),
      denominatorObjectId: denominator.objectId,
      denominatorValue: denominator.value,
      normalization: 'count/denominator/v1',
    },
  };
}
