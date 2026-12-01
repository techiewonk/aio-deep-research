import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { forestCSV, forestProjection, orientEffect, verifyForest } from './check-ordination-and-design-based-estimate-replays.mjs';

const z = 1.96;
const sum = values => values.reduce((a, b) => a + b, 0);
const label = value => typeof value === 'string' && /^[a-z0-9-]+$/.test(value);
const positive = x => Number.isFinite(x) && x > 0;
const ratioRange = (theta, se) => [theta, theta - z * se, theta + z * se].map(Math.exp);
const freeze = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

// One declared independent estimate per study, on a specified log-ratio scale.
export function buildMetaLedger(studies, contract) {
  const keys = ['baseline', 'outcome', 'measure'];
  if (!keys.every(key => label(contract?.[key]))) throw new Error('Missing estimand definition');
  const estimand = Object.fromEntries(keys.map(key => [key, contract[key]]));
  if (!Array.isArray(studies) || !studies.every(row => label(row?.id)) ||
      new Set(studies.map(row => row.id)).size !== studies.length) throw new Error('Invalid or duplicate study ID');

  const included = [];
  const excluded = [];
  for (const row of studies) {
    const exclude = reason => excluded.push({ id: row.id, reason,
      scale: label(row.scale) ? row.scale : null, effect: Number.isFinite(row.effect) ? row.effect : null,
      se: Number.isFinite(row.se) ? row.se : null });
    if (row.scale !== 'log-ratio') { exclude('unresolved-or-incompatible-scale'); continue; }
    if (keys.some(key => row[key] !== estimand[key])) { exclude('incompatible-estimand'); continue; }
    if (row.independence !== 'declared-independent') { exclude('independence-unresolved'); continue; }
    if (!['forward', 'reverse'].includes(row.direction)) { exclude('unresolved-direction'); continue; }
    if (!Number.isFinite(row.effect)) { exclude('invalid-effect'); continue; }
    const weight = positive(row.se) ? 1 / row.se ** 2 : 0;
    if (!positive(weight)) { exclude('invalid-standard-error'); continue; }
    const [estimate, low, high] = ratioRange(row.effect, row.se);
    if (![estimate, low, high].every(positive)) { exclude('unrepresentable-ratio'); continue; }
    const oriented = orientEffect({ ...estimand, scale: 'ratio', direction: row.direction, estimate, low, high }, estimand);
    if (![oriented.estimate, oriented.low, oriented.high].every(positive)) { exclude('unrepresentable-ratio'); continue; }
    // Retain the log value directly after orientation, without a ratio round trip.
    const theta = oriented.original.direction === oriented.direction ? row.effect : -row.effect;
    included.push({ id: row.id, originals: { effect: row.effect, direction: row.direction }, theta,
      se: row.se, weight, estimate: oriented.estimate, low: oriented.low, high: oriented.high });
  }
  if (included.length < 2) throw new Error('Need at least two compatible independent studies');

  function pool(rows) {
    const totalWeight = sum(rows.map(row => row.weight));
    if (!positive(totalWeight)) throw new Error('Unrepresentable total weight');
    const theta = sum(rows.map(row => (row.weight / totalWeight) * row.theta));
    return { totalWeight, theta, se: 1 / Math.sqrt(totalWeight) };
  }
  const pooled = pool(included);
  const contributions = included.map(row => {
    const omitted = pool(included.filter(other => other.id !== row.id));
    const precision = 1 / row.se;
    return { id: row.id, qContribution: ((row.theta - pooled.theta) * precision) ** 2,
      omittedTheta: omitted.theta, influence: ((omitted.theta - pooled.theta) / omitted.se) ** 2,
      precision, standardizedEffect: row.theta * precision };
  });
  const q = sum(contributions.map(row => row.qContribution));
  const df = included.length - 1;
  const iSquared = q <= df ? 0 : 1 - df / q;
  const [estimate, low, high] = ratioRange(pooled.theta, pooled.se);
  if (![estimate, low, high].every(positive) || !Number.isFinite(q) ||
      contributions.some(({ id: _id, ...values }) => !Object.values(values).every(Number.isFinite))) {
    throw new Error('Unrepresentable pooled estimate or diagnostic');
  }
  const ledger = { estimand, model: 'fixed-effect inverse variance on log ratios; Wald 95%',
    included, excluded, pooled: { ...pooled, estimate, low, high, q, df, iSquared }, contributions,
    smallStudyBias: { status: 'not-performed', reason: 'No supported small-study bias procedure in this replay.' } };
  const poolSha256 = createHash('sha256').update(JSON.stringify(ledger)).digest('hex');
  return freeze({ ...ledger, poolSha256 });
}

export function captionRecord(ledger) {
  const { estimate, low, high, q, df, iSquared } = ledger.pooled;
  return { poolSha256: ledger.poolSha256, estimate, low, high, q, df, iSquared };
}

// Compare structured caption values before display rounding, not free text.
export function captionMismatches(ledger, caption) {
  return Object.entries(captionRecord(ledger)).filter(([key, value]) => caption?.[key] !== value)
    .map(([key]) => key);
}

function forestRows(ledger) {
  return [...ledger.included.map(row => ({ id: `study-${row.id}`, label: row.id, kind: 'study',
    theta: row.theta, variance: row.se ** 2, estimate: row.estimate, low: row.low, high: row.high })),
  { id: 'pooled', label: 'Overall', kind: 'pooled', theta: ledger.pooled.theta, variance: ledger.pooled.se ** 2,
    estimate: ledger.pooled.estimate, low: ledger.pooled.low, high: ledger.pooled.high }]
    .map(row => ({ ...row, subgroup: 'all', correction: null }));
}

const diagnosticPoints = ledger => ({
  baujat: ledger.contributions.map(({ id, qContribution, influence }) => ({ id, x: qContribution, y: influence })),
  radial: ledger.contributions.map(({ id, precision, standardizedEffect }) => ({ id, x: precision, y: standardizedEffect })),
});

export function metaExports(ledger) {
  const rows = forestRows(ledger);
  return { poolSha256: ledger.poolSha256, forest: { rows, csv: forestCSV(rows), plot: forestProjection(rows) },
    ...diagnosticPoints(ledger), excluded: ledger.excluded.map(row => ({ ...row })) };
}

export function verifyMetaExports(ledger, exported) {
  if (exported?.poolSha256 !== ledger.poolSha256) throw new Error('Wrong pool revision');
  const rows = forestRows(ledger);
  if (!isDeepStrictEqual(exported.forest?.rows, rows) || exported.forest.csv !== forestCSV(rows)) {
    throw new Error('Forest data do not match the ledger');
  }
  verifyForest(exported.forest.csv, exported.forest.plot);
  const points = diagnosticPoints(ledger);
  for (const kind of ['baujat', 'radial']) {
    if (!isDeepStrictEqual(exported[kind], points[kind])) throw new Error(`${kind} coordinates do not match the ledger`);
  }
  if (!isDeepStrictEqual(exported.excluded, ledger.excluded)) throw new Error('Exclusion ledger mismatch');
}
