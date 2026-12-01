import { buildMetaLedger } from './check-study-effect-ledger-and-meta-analysis-exports.mjs';
import { survivalReplay } from './check-survival-risk-sets.mjs';

const need = (ok, message) => { if (!ok) throw new Error(message); };
const key = value => typeof value === 'string' && /^[a-z0-9-]+$/.test(value);
const positiveInteger = n => Number.isSafeInteger(n) && n > 0;
const sum = values => values.reduce((a, b) => a + b, 0);

// Add a strict extraction gate before delegating to the existing fixed-effect ledger.
export function checkedPool(rows, contract) {
  need(positiveInteger(contract?.followUpDay) && ['baseline', 'outcome', 'measure'].every(k => key(contract[k])),
    'Declare the target estimand and follow-up day.');
  need(Array.isArray(rows) && rows.length >= 2 && rows.length <= 100 &&
    rows.every(row => key(row?.id)) && new Set(rows.map(row => row.id)).size === rows.length,
  'Require 2–100 distinct extraction row IDs.');
  const cohorts = new Map();
  for (const row of rows) {
    if (!key(row.cohort)) continue;
    if (!cohorts.has(row.cohort)) cohorts.set(row.cohort, []);
    cohorts.get(row.cohort).push(row.id);
  }
  const blockers = rows.flatMap(row => {
    const issues = [];
    if (!key(row.cohort)) issues.push(['cohort', 'missing-cohort-id']);
    else if (cohorts.get(row.cohort).length > 1) issues.push(['cohort', 'duplicate-cohort']);
    if (row.followUpDay !== contract.followUpDay) issues.push(['followUpDay', 'wrong-follow-up']);
    if (!Number.isFinite(row.variance) || row.variance <= 0) issues.push(['variance', 'missing-or-invalid-variance']);
    return issues.map(([field, reason]) => ({ id: row.id, field, reason }));
  });
  if (blockers.length) return { status: 'blocked', blockers, ledger: null };

  const extraction = rows.map(row => ({ ...row, se: Math.sqrt(row.variance) }));
  const ledger = buildMetaLedger(extraction, contract);
  const unresolved = ledger.excluded.filter(row => !['unresolved-or-incompatible-scale', 'incompatible-estimand'].includes(row.reason));
  if (unresolved.length) return { status: 'blocked', blockers: unresolved.map(({ id, reason }) => ({ id, reason })), ledger: null };
  return { status: 'pooled', blockers: [], followUpDay: contract.followUpDay, ledger };
}

// This routes design records, not outcomes. Neither a method nor fallback is fitted here.
export function routeDesign(brief, checkpoint = undefined) {
  const blocked = reason => ({ status: 'blocked', reason, selected: null });
  const { endpoint, unit, dependence, estimand } = brief ?? {};
  if (!key(endpoint)) return blocked('missing-endpoint-label');
  if (unit === 'study' && dependence === 'independent' && estimand === 'common-log-ratio') {
    return { status: 'routed', selected: 'fixed-effect inverse-variance pooling', unit, estimand,
      rejected: { method: 'pool raw observations', reason: 'Only study-level estimates are available.' }, fallback: null };
  }
  if (unit === 'request' && dependence === 'independent' && estimand === 'time-to-completion') {
    if (!key(brief.origin) || !key(brief.censoringRule) || brief.censorCode !== 0 || brief.eventCode !== 1) {
      return blocked('missing-or-invalid-time-origin-or-censoring-metadata');
    }
    return { status: 'routed', selected: 'Kaplan–Meier product limit', unit, estimand,
      rejected: { method: 'mean among completed requests', reason: 'Drops right-censored durations.' }, fallback: null };
  }
  if (unit !== 'learner' || dependence !== 'paired' || estimand !== 'mean-within-learner-change' ||
      brief.resamplingUnit !== unit) return blocked('unsupported-design-or-resampling-unit');
  const primary = 'seeded learner-pair bootstrap';
  const fallbackMethod = 'enumerated learner-pair bootstrap';
  const trigger = 'seeded-resampler-unavailable';
  const permitted = brief.prespecifiedFallback === fallbackMethod && positiveInteger(brief.completePairs) &&
    brief.completePairs >= 2 && brief.completePairs <= 6;
  const fallback = permitted ? { method: fallbackMethod, trigger } : null;
  const rejected = { method: 'independent visit-row bootstrap', reason: 'Splits repeated observations within a learner.' };
  if (checkpoint !== undefined && (checkpoint !== trigger || !fallback)) {
    return { ...blocked('no-permitted-fallback-for-checkpoint'), unit, estimand, rejected, fallback };
  }
  return { status: checkpoint === trigger ? 'fallback' : 'routed', selected: checkpoint === trigger ? fallback.method : primary,
    unit, estimand, resamplingUnit: unit, rejected, fallback };
}

// Return log-rank inputs for two groups and one event, not a constant hazard ratio or a model fit.
export function logRankInputs({ origin, rows }) {
  need(Array.isArray(rows) && rows.length > 0 && rows.length <= 200 &&
    rows.every(r => ['A', 'B'].includes(r?.group) && [0, 1].includes(r.code)),
  'Require groups A and B and numeric codes 0 and 1.');
  const pooled = survivalReplay({ origin, rows });
  const groups = ['A', 'B'].map(group => {
    const records = rows.filter(r => r.group === group);
    return { group, records, replay: survivalReplay({ origin, rows: records }) };
  });
  const steps = pooled.riskTable.filter(step => step.cause1 > 0).map(({ time, atRisk, cause1 }) => {
    const strata = groups.map(({ group, records }) => ({ group,
      atRisk: records.filter(r => r.entry < time && time <= r.exit).length,
      observed: records.filter(r => r.exit === time && r.code === 1).length,
    }));
    need(sum(strata.map(r => r.atRisk)) === atRisk && sum(strata.map(r => r.observed)) === cause1,
      'Stratified risks and events must reconcile to the pooled ledger.');
    const [a, b] = strata;
    return { time, atRisk, events: cause1, strata: strata.map(r => ({ ...r, expected: cause1 * r.atRisk / atRisk })),
      variance: atRisk > 1 ? a.atRisk * b.atRisk * cause1 * (atRisk - cause1) / (atRisk ** 2 * (atRisk - 1)) : 0 };
  });
  return { method: 'two-group unweighted log-rank inputs', ledgerSha256: pooled.ledgerSha256,
    strata: groups.map(({ group, replay }) => ({ group, ...replay })), steps };
}

// Equal-probability scenarios. Rational confidence levels make boundary ties deterministic.
export function tailStats({ changes, units, horizonDays, alpha }) {
  need(key(units) && positiveInteger(horizonDays), 'Declare the point units and scenario horizon.');
  const { numerator: p, denominator: q } = alpha ?? {};
  need(positiveInteger(p) && positiveInteger(q) && p < q && q <= 10000, 'Invalid rational confidence level.');
  need(Array.isArray(changes) && changes.length >= 2 && changes.length <= 200 &&
    changes.every(x => Number.isSafeInteger(x) && Math.abs(x) <= 1e6), 'Require bounded integer point changes.');
  const losses = changes.map(x => x === 0 ? 0 : -x).sort((a, b) => a - b);
  const n = losses.length;
  const tailMass = n * (q - p); // Each observation contributes at most q subunits.
  let remaining = tailMass;
  let weightedLoss = 0;
  for (let i = n - 1; i >= 0 && remaining > 0; i--) {
    const used = Math.min(q, remaining);
    weightedLoss += used * losses[i];
    remaining -= used;
  }
  return { units, horizonDays, alpha: { numerator: p, denominator: q }, convention: 'loss = negative point change; equal mass',
    losses, valueAtRisk: losses[Math.ceil(n * p / q) - 1], expectedShortfall: weightedLoss / tailMass };
}

export function compareTailScenarios(left, right) {
  const a = tailStats(left), b = tailStats(right);
  const changed = ['units', 'horizonDays', 'convention'].filter(k => a[k] !== b[k]);
  if (a.alpha.numerator * b.alpha.denominator !== b.alpha.numerator * a.alpha.denominator) changed.push('alpha');
  return { left: a, right: b, comparable: changed.length === 0, changed,
    difference: changed.length ? null : { valueAtRisk: b.valueAtRisk - a.valueAtRisk,
      expectedShortfall: b.expectedShortfall - a.expectedShortfall } };
}
