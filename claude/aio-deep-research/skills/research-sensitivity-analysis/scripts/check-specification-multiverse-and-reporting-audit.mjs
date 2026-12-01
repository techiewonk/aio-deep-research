// Bounded helpers for fictional records. Locators are supplied references, not attestations.
import { isDeepStrictEqual } from 'node:util';

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
const text = x => typeof x === 'string' && x.trim().length > 0;
const finite = x => Number.isFinite(x);
const equal = isDeepStrictEqual;
const unique = xs => new Set(xs).size === xs.length;
const interval = x => Array.isArray(x) && x.length === 2 && x.every(finite) && x[0] <= x[1];
const keys = (xs, field) => xs.map(x => x[field]);

export function specificationLedger([original, common, adjusted, ...extra]) {
  requireThat(original && common && adjusted && !extra.length, 'expected three frozen fits');
  const fits = [original, common, adjusted];
  for (const fit of fits) {
    requireThat(text(fit.source) && text(fit.estimand) && text(fit.fixedEffects) && text(fit.clustering), 'missing fit provenance or metadata');
    requireThat(Array.isArray(fit.rows) && fit.rows.length > 0 && fit.rows.every(text) && unique(fit.rows) && fit.n === fit.rows.length, 'inconsistent sample count or identities');
    requireThat(finite(fit.coefficient) && (fit.interval === null || interval(fit.interval)), 'invalid recorded estimate or interval');
    requireThat(fit.se === undefined || fit.se === null || (finite(fit.se) && fit.se >= 0), 'invalid recorded SE');
    requireThat(Array.isArray(fit.blocks) && fit.blocks.every(text) && unique(fit.blocks), 'invalid confounder blocks');
  }
  requireThat(unique(keys(fits, 'source')), 'duplicate source locator');
  for (const field of ['estimand', 'fixedEffects', 'clustering']) {
    requireThat(fits.every(fit => fit[field] === original[field]), `changed ${field}`);
  }
  requireThat(equal(original.blocks, common.blocks) && adjusted.blocks.length === common.blocks.length + 1 && equal(adjusted.blocks.slice(0, -1), common.blocks), 'expected one appended confounder block');
  const full = new Set(original.rows);
  const retained = new Set(common.rows);
  requireThat(common.rows.every(id => full.has(id)), 'common rows are not a subset');
  requireThat(adjusted.rows.length === common.rows.length && adjusted.rows.every(id => retained.has(id)), 'adjusted rows differ from common rows');
  const shifts = {
    sample: common.coefficient - original.coefficient,
    sameSampleAdjustment: adjusted.coefficient - common.coefficient,
    total: adjusted.coefficient - original.coefficient,
  };
  requireThat(Object.values(shifts).every(finite), 'nonfinite coefficient shift');
  return {
    fits: fits.map((fit, i) => ({ ...structuredClone(fit), se: fit.se ?? null,
      seStatus: fit.se == null ? 'unknown' : 'recorded', role: ['original-baseline', 'restricted-baseline', 'same-sample-adjusted'][i] })),
    droppedRows: original.rows.filter(id => !retained.has(id)),
    addedBlock: adjusted.blocks.at(-1), shifts,
    interpretation: 'The total shift includes sample and adjustment components; neither is a causal attribution.',
  };
}

export function reviewReference({ frozen, observed, alert }) {
  for (const ref of [frozen, observed]) {
    requireThat(text(ref?.id) && typeof ref.revision === 'string' && /^[0-9a-f]{64}$/.test(ref.revision), 'missing exact reference');
  }
  requireThat(text(alert?.locator), 'missing alert locator');
  return {
    comparability: frozen.id !== observed.id || frozen.revision !== observed.revision ? 'blocked-reference-shift' : 'reference-match-only',
    frozen: { id: frozen.id, revision: frozen.revision },
    observed: { id: observed.id, revision: observed.revision },
    alertLocator: alert.locator,
  };
}

export function auditReporting(plan, ledger, draft) {
  for (const rows of [plan, ledger, draft]) {
    requireThat(rows.every(row => text(row.id) && text(row.source)) && unique(keys(rows, 'id')), 'missing provenance or duplicate specification');
  }
  const rowsById = rows => new Map(rows.map(row => [row.id, row]));
  const results = rowsById(ledger);
  const claims = rowsById(draft);
  const specs = rowsById(plan);
  requireThat(plan.every(row => ['confirmatory', 'exploratory'].includes(row.role) && results.has(row.id)) && ledger.length === plan.length, 'ledger does not match plan');
  requireThat(ledger.every(row => ['null', 'positive', 'negative', 'unavailable'].includes(row.outcome)), 'invalid recorded outcome');
  const flags = [];
  const exploration = [];
  for (const spec of plan) {
    const result = results.get(spec.id);
    const claim = claims.get(spec.id);
    if (!claim && spec.role === 'confirmatory') {
      flags.push({ id: spec.id, issue: 'omitted-registered-result', outcome: result.outcome, planSource: spec.source, resultSource: result.source });
    } else if (claim && claim.role !== spec.role) {
      flags.push({ id: spec.id, issue: 'role-mismatch', expectedRole: spec.role, outcome: result.outcome, planSource: spec.source, resultSource: result.source, draftSource: claim.source });
    } else if (claim && spec.role === 'exploratory') {
      exploration.push({ id: spec.id, outcome: result.outcome, draftSource: claim.source, resultSource: result.source });
    }
  }
  for (const claim of draft) {
    if (!specs.has(claim.id)) flags.push({ id: claim.id, issue: 'not-in-plan-ledger', draftSource: claim.source });
  }
  return { flags, exploration };
}

// Descriptive fixture screen only. Equal-width windows straddle .05;
// the broad window excludes both local windows. Labels describe shape, not cause.
export function describeToyDistribution(values) {
  requireThat(Array.isArray(values) && values.length >= 2000 && [...values].every(p => finite(p) && p >= 0 && p <= 1), 'expected at least 2000 valid values');
  const below = values.filter(p => p >= 0.04 && p < 0.05).length;
  const above = values.filter(p => p >= 0.05 && p < 0.06).length;
  const broad = values.filter(p => p < 0.04).length;
  const ratios = { below: below / (values.length * 0.01), above: above / (values.length * 0.01), broad: broad / (values.length * 0.04) };
  let shape = 'other-or-mixed';
  if (ratios.below >= 2 && ratios.above <= 0.5 && ratios.broad >= 0.7 && ratios.broad <= 1.3) shape = 'localized-threshold-distortion';
  if (ratios.broad >= 2 && ratios.below < 2 && ratios.above >= 0.7 && ratios.above <= 1.3) shape = 'broad-small-value-excess';
  if (Object.values(ratios).every(ratio => ratio >= 0.7 && ratio <= 1.3)) shape = 'local-windows-near-uniform';
  return { n: values.length, counts: { below, above, broad }, ratios, shape,
    limitation: 'Descriptive toy windows; no inferred selection mechanism or individual misconduct attribution.' };
}

export function omissionReport({ baseline, roster, runs }, draftSentence) {
  const valid = row => text(row?.source) && text(row.context) && finite(row.estimate) && interval(row.interval);
  requireThat(valid(baseline), 'invalid baseline');
  requireThat(Array.isArray(roster) && roster.length >= 2 && roster.every(row => /^[A-Za-z0-9-]+$/.test(row.study) && typeof row.study === 'string' && text(row.source)) && unique(keys(roster, 'study')), 'invalid study roster');
  requireThat(runs.length === roster.length && unique(keys(runs, 'study')) && unique([baseline.source, ...keys(runs, 'source')]), 'wrong run count or duplicate run');
  const byStudy = new Map(runs.map(row => [row.study, row]));
  const table = roster.map(({ study, source }) => {
    const row = byStudy.get(study);
    requireThat(valid(row) && row.source === source && row.context === baseline.context, 'stale run or mismatched synthesis context');
    const shift = Math.abs(row.estimate - baseline.estimate);
    requireThat(finite(shift), 'nonfinite omission shift');
    return { study, source, estimate: row.estimate, interval: [...row.interval], shift };
  });
  const max = Math.max(...table.map(row => row.shift));
  const largestShifts = table.filter(row => row.shift === max);
  const details = largestShifts.map(row => `${row.study} (${row.estimate}; interval [${row.interval.join(', ')}])`).join('; ');
  const sentence = `Across ${table.length} omission runs, the largest absolute estimate shift from the baseline was observed when omitting ${details}.`;
  return { baselineSource: baseline.source, context: baseline.context, table, largestShifts, sentence,
    draftStatus: draftSentence === undefined ? 'not-supplied' : draftSentence === sentence ? 'matches-canonical' : 'rejected-canonical-mismatch' };
}

// Intercept OLS on small synthetic rows only; x is +/-1 and the added covariate is 0/1.
export function refitCartLedger(rows, source) {
  requireThat(text(source) && Array.isArray(rows) && rows.length > 0 && rows.length <= 10000 && [...rows].every(row =>
    text(row?.id) && (row.x === -1 || row.x === 1) && Number.isSafeInteger(row.y) && Math.abs(row.y) <= 1e6 &&
    (row.z == null || row.z === 0 || row.z === 1)), 'invalid bounded toy rows');
  requireThat(unique(keys(rows, 'id')), 'duplicate toy row identity');
  const common = rows.filter(row => row.z != null);
  function fit(sample, name, adjusted = false) {
    const n = sample.length;
    requireThat(n > (adjusted ? 2 : 1), 'insufficient complete rows');
    const mean = key => sample.reduce((sum, row) => sum + row[key], 0) / n;
    const mx = mean('x'), my = mean('y'), mz = adjusted ? mean('z') : 0;
    let xx = 0, xy = 0, xz = 0, zz = 0, zy = 0;
    for (const row of sample) {
      const dx = row.x - mx, dy = row.y - my, dz = adjusted ? row.z - mz : 0;
      xx += dx * dx; xy += dx * dy; xz += dx * dz; zz += dz * dz; zy += dz * dy;
    }
    const determinant = xx * zz - xz * xz;
    requireThat(xx > 0 && (!adjusted || determinant > 1e-10 * xx * zz), 'rank-deficient toy fit');
    return {
      source: `${source}#${name}`, rows: keys(sample, 'id'), n,
      coefficient: adjusted ? (xy * zz - zy * xz) / determinant : xy / xx,
      interval: null, se: null, estimand: 'x slope in items/window (x coded -1/+1)',
      fixedEffects: 'none', clustering: 'none', blocks: adjusted ? ['cart-load'] : [],
    };
  }
  return specificationLedger([fit(rows, 'original'), fit(common, 'restricted'), fit(common, 'adjusted', true)]);
}

export function multiverseLedger(plan, runs) {
  requireThat(plan.length > 0 && [...plan].every(row => text(row?.id) && text(row.source) && typeof row.admissible === 'boolean') && unique(keys(plan, 'id')), 'invalid plan');
  const primaries = plan.filter(row => row.primary === true);
  requireThat(primaries.length === 1 && primaries[0].admissible && text(primaries[0].estimand), 'expected one admissible primary with estimand');
  const byId = new Map(runs.map(row => [row.id, row]));
  requireThat(byId.size === runs.length && runs.length === plan.filter(row => row.admissible).length, 'wrong run roster');
  return plan.map(spec => {
    const row = byId.get(spec.id);
    const base = { id: spec.id, role: spec.primary === true ? 'primary' : 'alternative', planSource: spec.source };
    if (!spec.admissible) {
      requireThat(!row && text(spec.reason), 'excluded specification needs a reason and no run');
      return { ...base, status: 'excluded', reason: spec.reason };
    }
    requireThat(spec.estimand === primaries[0].estimand && row?.estimand === spec.estimand, 'changed estimand or missing run');
    requireThat(text(row.source) && (row.status === 'completed' && finite(row.estimate) ||
      row.status === 'failed' && row.estimate == null && text(row.reason)), 'invalid admissible run');
    return { ...base, estimand: spec.estimand, runSource: row.source, status: row.status, estimate: row.estimate ?? null,
      ...(row.status === 'failed' ? { reason: row.reason } : {}) };
  });
}
