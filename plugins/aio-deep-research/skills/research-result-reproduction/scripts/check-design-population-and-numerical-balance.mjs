import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

export const bytesSha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Fixtures build these records in a fixed field order. Hash raw output bytes, not reserialized output.
const recordSha256 = record => bytesSha256(JSON.stringify(record));
const within = (a, b, tolerance) => Number.isFinite(a) && Number.isFinite(b)
  && Number.isFinite(tolerance) && tolerance >= 0 && Math.abs(a - b) <= tolerance;

export function checkDesignTrace(plan, baseline, ablation) {
  const issues = [];
  for (const { field, locator, value } of plan.choices) {
    if (!locator || !Object.hasOwn(baseline.config, field) || !equal(baseline.config[field], value)) {
      issues.push(`unbound-design:${field}`);
    }
  }
  for (const field of ['split', 'metric']) {
    if (!plan[field] || baseline.config[field] !== plan[field] || ablation.config[field] !== plan[field]) {
      issues.push(`${field}-mismatch`);
    }
  }
  const fields = new Set([...Object.keys(baseline.config), ...Object.keys(ablation.config)]);
  const changed = [...fields].filter(field => !equal(baseline.config[field], ablation.config[field])
    || Object.hasOwn(baseline.config, field) !== Object.hasOwn(ablation.config, field));
  if (!equal(changed, [plan.factor])) issues.push('not-one-factor');
  const runs = [baseline, ablation].map(({ config, resultBytes, pinnedResultSha256 }, index) => {
    const resultSha256 = bytesSha256(resultBytes);
    if (resultSha256 !== pinnedResultSha256) issues.push(`result-byte-mismatch:${index}`);
    return { configSha256: recordSha256(config), resultSha256 };
  });
  return { choices: plan.choices, changed, runs, issues, comparable: issues.length === 0 };
}

export function reconcilePopulation(criteria, reference, rerun) {
  const issues = [];
  if (!equal([...reference.eligibleIds].sort(), [...rerun.eligibleIds].sort())) issues.push('sample-mismatch');
  if (!equal(reference.attrition, rerun.attrition)) issues.push('attrition-mismatch');
  if (!equal(reference.variable, rerun.variable)) issues.push('variable-substitution');
  const cells = criteria.map(({ id, tolerance }) => {
    const expected = Object.hasOwn(reference.cells, id) ? reference.cells[id] : null;
    const actual = Object.hasOwn(rerun.cells, id) ? rerun.cells[id] : null;
    return { id, expected, actual, withinTolerance: within(expected, actual, tolerance) };
  });
  if (!cells.length || cells.some(cell => !cell.withinTolerance)) issues.push('named-cell-mismatch');
  return { eligibleIds: [reference.eligibleIds, rerun.eligibleIds], cells, issues, equivalent: issues.length === 0 };
}

export function replayGates(events, transform, stored) {
  const { parent, child } = stored;
  const issues = [];
  if (child.parentId !== parent.id) issues.push('wrong-parent');
  if (parent.transformRevision !== transform.revision || child.transformRevision !== transform.revision) {
    issues.push('wrong-transform-revision');
  }
  if (issues.length) return { issues, counts: null };
  const transformed = events.map(({ score }) => score * transform.scale);
  const withinParent = transformed.filter(score => score >= parent.minimum);
  const numerator = withinParent.filter(score => score <= child.maximum).length;
  const counts = { numerator, parentDenominator: withinParent.length, globalDenominator: events.length };
  if (!equal(counts, stored.counts)) issues.push('count-mismatch');
  return { issues, counts };
}

export function checkField(field, line, reference) {
  const { y, xs, times, tolerance } = line;
  if (!equal(field.axes, ['x', 'y', 'time'])) return { status: 'axis-mismatch' };
  if (field.units !== 'points') return { status: 'unit-mismatch' };
  const samples = times.flatMap(time => xs.map(x => ({ x, y, time, value: field.at(x, y, time) })));
  if (!equal(samples.map(({ x, y, time }) => ({ x, y, time })),
    reference.map(({ x, y, time }) => ({ x, y, time })))) return { status: 'location-mismatch' };
  const errors = samples.map((sample, index) => Math.abs(sample.value - reference[index].value));
  const maxAbsoluteError = errors.length && errors.every(Number.isFinite) ? Math.max(...errors) : null;
  return { status: within(maxAbsoluteError, 0, tolerance) ? 'line-matches' : 'reference-error', samples, maxAbsoluteError };
}

// Arithmetic only: no compositions of real materials, physical parameters, or phase predictions.
export function checkFractionGrid(coarse, refined, { balanceTolerance, stabilityTolerance }) {
  const badPoints = [...coarse, ...refined].flatMap(({ grid, x, first, second }) => {
    const valid = [first, second].every(f => Number.isFinite(f) && f >= 0 && f <= 1)
      && within(first + second, 1, balanceTolerance);
    return valid ? [] : [{ grid, x }];
  });
  const fineAt = new Map(refined.map(row => [row.x, row]));
  const nested = coarse.length > 0 && new Set(coarse.map(row => row.x)).size === coarse.length
    && fineAt.size === refined.length && refined.length > coarse.length && coarse.every(row => fineAt.has(row.x));
  const stable = nested && coarse.every(({ x, first, second }) =>
    within(first, fineAt.get(x).first, stabilityTolerance) && within(second, fineAt.get(x).second, stabilityTolerance));
  return { balance: badPoints.length ? 'nonconserving' : 'conserving', badPoints,
    gridStability: !nested ? 'not-comparable' : stable ? 'stable-at-shared-points' : 'changed-at-shared-points',
    experimentalEvidence: 'not-obtained' };
}

export function evaluateToy(scores, evaluation) {
  if (!scores.length || !scores.every(Number.isFinite)) throw new TypeError('invalid fictional scores');
  return scores.filter(score => score >= evaluation.threshold).length;
}

export function draftCrosswalk(frozenPlan, evaluation, reference, attempts, independentReview = 'not-obtained') {
  const failures = attempts.filter(attempt => attempt.failure).map(({ id, failure }) => ({ id, failure }));
  const fresh = attempts.some(attempt => !attempt.failure && Number.isFinite(reference) && attempt.value === reference);
  const thresholdChanged = frozenPlan.threshold !== evaluation.threshold;
  // Order indices in these fictional records express declared chronology, not authenticated timestamps.
  const preOutcome = [frozenPlan.order, evaluation.order, evaluation.outcomesSeenOrder].every(Number.isSafeInteger)
    && frozenPlan.order <= evaluation.order && evaluation.order < evaluation.outcomesSeenOrder;
  const issues = [];
  if (thresholdChanged) issues.push('threshold-substitution');
  if (!preOutcome) issues.push('timing-not-pre-outcome');
  if (evaluation.type !== 'planned') issues.push('exploratory-evaluation');
  if (!fresh) issues.push('no-matching-rerun');
  if (failures.length) issues.push('rerun-failure-retained');
  if (independentReview !== 'recorded') issues.push('independent-review-not-obtained');
  return { planSha256: recordSha256(frozenPlan), evaluationSha256: recordSha256(evaluation),
    declaredTiming: { plan: frozenPlan.order, evaluation: evaluation.order, outcomeAccess: evaluation.outcomesSeenOrder },
    thresholds: { frozen: frozenPlan.threshold, evaluated: evaluation.threshold },
    evaluationType: evaluation.type, numericalReplay: fresh ? 'matches' : 'not-matched',
    independentReview, failures, issues, wording: issues.length ? 'no-confirmatory-wording' : 'candidate-only' };
}
