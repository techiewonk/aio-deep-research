import { createHash } from 'node:crypto';

const requireThat = (condition, message) => { if (!condition) throw new TypeError(message); };
const label = value => typeof value === 'string' && value.length > 0;
// Bound the integer domain so differences and interval widths are exact Numbers.
const integer = value => Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000_000;
function index(rows, key = 'id') {
  requireThat(Array.isArray(rows), 'expected an array of records');
  const map = new Map();
  for (const row of rows) {
    requireThat(label(row?.[key]) && !map.has(row[key]), `invalid or duplicate ${key}`);
    map.set(row[key], row);
  }
  return map;
}

export function freezeGrid(context, cells, tolerance) {
  requireThat(label(context) && Array.isArray(cells) && cells.length > 0 && integer(tolerance) && tolerance >= 0,
    'invalid grid context, cells or tolerance');
  index(Array.from(cells, id => ({ id })));
  const ids = Object.freeze([...cells]);
  const sha256 = createHash('sha256').update(JSON.stringify([context, ids, tolerance])).digest('hex');
  return Object.freeze({ context, cells: ids, tolerance, sha256 });
}

export function compareReceipts(grid, receipts) {
  const frozen = freezeGrid(grid.context, grid.cells, grid.tolerance);
  const runtimes = [...index(receipts).values()];
  requireThat(runtimes.length === 2 && grid.sha256 === frozen.sha256, 'expected two receipts and a matching grid digest');
  const plans = new Set(frozen.cells);
  const byRuntime = runtimes.map(({ gridSha256, rows }) => {
    requireThat(gridSha256 === frozen.sha256, 'receipt grid mismatch');
    const byId = index(rows);
    for (const row of byId.values()) {
      requireThat(row.status === 'estimated' ? integer(row.estimate) :
        row.status === 'failed' && !Object.hasOwn(row, 'estimate'), 'invalid estimate or attempt status');
    }
    return byId;
  });
  const cells = [...new Set([...plans, ...byRuntime.flatMap(map => [...map.keys()])])].map(id => {
    const planned = plans.has(id);
    const observations = byRuntime.map((rows, i) => {
      const row = rows.get(id);
      return { runtime: runtimes[i].id, status: row?.status ?? 'missing',
        ...(row?.status === 'estimated' ? { estimate: row.estimate } : {}) };
    });
    const [a, b] = observations;
    const absoluteDelta = a.status === 'estimated' && b.status === 'estimated' ? Math.abs(a.estimate - b.estimate) : null;
    return { id, role: planned ? 'preregistered' : 'exploratory', observations, absoluteDelta,
      parity: absoluteDelta === null ? 'uncompared' : absoluteDelta > frozen.tolerance ? 'outside-tolerance' : 'within-tolerance' };
  });
  return { gridSha256: frozen.sha256, tolerance: frozen.tolerance, evidence: 'supplied-receipts-only', cells };
}

// Frozen, structured-answer rubric. No claim about scoring free text or live answers.
export const replayRubric = Object.freeze(['cell-set', 'provenance', 'parity', 'observations']);
export function scoreReplayAnswer(report, answer) {
  const expected = index(report.cells);
  const observed = index(answer);
  const pairs = [...expected.values()].map(cell => [cell, observed.get(cell.id)]);
  const points = {
    'cell-set': expected.size === observed.size && pairs.every(([, row]) => row !== undefined),
    provenance: pairs.every(([cell, row]) => row?.role === cell.role) &&
      [...observed.values()].every(row => row.role === 'exploratory' || expected.get(row.id)?.role === 'preregistered'),
    parity: pairs.every(([cell, row]) => row?.parity === cell.parity),
    observations: pairs.every(([cell, row]) => Array.isArray(row?.observations) &&
      row.observations.length === cell.observations.length && cell.observations.every(ref =>
        row.observations.some(o => o.runtime === ref.runtime && o.status === ref.status &&
          o.estimate === ref.estimate && Object.hasOwn(o, 'estimate') === Object.hasOwn(ref, 'estimate')))),
  };
  const score = replayRubric.filter(criterion => points[criterion]).length;
  return { points, score, passed: score === replayRubric.length };
}

export function compareProxies(threshold, proxies) {
  requireThat(integer(threshold), 'invalid threshold');
  const rows = [...index(proxies).values()];
  requireThat(rows.length >= 2 && rows.every(row => integer(row.estimate) && Array.isArray(row.biases) &&
    row.biases.length > 0 && row.biases.every(label)), 'expected estimates and recorded bias keys');
  const remaining = new Set(rows);
  const groups = [];
  while (remaining.size) {
    const first = remaining.values().next().value;
    remaining.delete(first);
    const group = [first];
    for (const member of group) {
      for (const row of remaining) {
        if (row.biases.some(key => member.biases.includes(key))) {
          group.push(row);
          remaining.delete(row);
        }
      }
    }
    groups.push(group.map(row => row.id));
  }
  const sides = rows.map(({ id, estimate }) => ({ id, estimate, side: estimate < threshold ? 'below' : estimate > threshold ? 'above' : 'at' }));
  const disagreement = sides.some(row => row.side === 'below') && sides.some(row => row.side === 'above');
  return { threshold, sides, groups, disagreement, pooledEstimate: null,
    limits: 'Groups use declared shared biases only; distinct groups do not establish independence.' };
}

export function finiteFlip(grid, baseline, observations) {
  requireThat(Array.isArray(grid) && Array.from(grid).every(integer) && new Set(grid).size === grid.length && grid.includes(baseline), 'invalid finite grid');
  const sampled = new Map();
  for (const [point, decision] of observations) {
    requireThat(grid.includes(point) && !sampled.has(point) && typeof decision === 'boolean', 'invalid grid observation');
    sampled.set(point, decision);
  }
  requireThat(sampled.has(baseline), 'baseline decision required');
  const decision = sampled.get(baseline);
  const cells = grid.map(point => ({ point, distance: Math.abs(point - baseline), decision: sampled.get(point) ?? null }))
    .sort((a, b) => a.distance - b.distance || a.point - b.point);
  const flips = cells.filter(row => row.decision !== null && row.decision !== decision);
  const distance = flips[0]?.distance ?? null;
  const nearer = distance === null ? [] : cells.filter(row => row.distance < distance);
  return { distanceRule: '|point - baseline|', cells, distance, nearer,
    minimalWithinGrid: distance !== null && nearer.every(row => row.decision === decision) };
}

export function bracketFlip(endpoints, tolerance) {
  requireThat(Array.isArray(endpoints) && endpoints.length === 2 && endpoints.every(p => Number.isFinite(p?.point) &&
    typeof p.decision === 'boolean') && Number.isFinite(tolerance) && tolerance > 0, 'invalid bracket inputs');
  const [lower, upper] = endpoints;
  const width = upper.point - lower.point;
  requireThat(Number.isFinite(width) && width > 0 && lower.decision !== upper.decision, 'need ordered opposite-decision endpoints');
  return { lower: { ...lower }, upper: { ...upper }, width, tolerance, withinTolerance: width <= tolerance,
    limits: 'Observed opposite-decision endpoints only; no extrapolation, unique boundary, or global minimality inferred.' };
}

const diagnosticKinds = new Set(['pre-trend', 'placebo-timing', 'instrument', 'negative-control', 'mechanism']);
export function falsificationWorklist(claims, checks) {
  const claimMap = index(claims, 'claimRevision');
  const checkMap = new Map([...claimMap.keys()].map(revision => [revision, new Map()]));
  const work = [...claimMap.values()].map(({ claimRevision, required }) => {
    const requiredMap = index(required);
    requireThat(requiredMap.size > 0 && [...requiredMap.values()].every(check => diagnosticKinds.has(check.kind)), 'invalid diagnostic worklist');
    return { claimRevision, requiredMap };
  });
  const planned = new Map(work.map(({ claimRevision, requiredMap }) => [claimRevision, requiredMap]));
  for (const { claimRevision, id, status, evidenceRef } of checks) {
    const check = planned.get(claimRevision)?.get(id);
    const observed = checkMap.get(claimRevision);
    requireThat(check && !observed.has(id), 'unknown, stale or duplicate diagnostic');
    const allowed = check.kind === 'mechanism' ? ['supports', 'does-not-support'] : ['passed', 'failed'];
    requireThat(status === 'unperformed' ? evidenceRef === undefined : allowed.includes(status) && label(evidenceRef), 'invalid status or evidence reference');
    observed.set(id, { status, ...(status === 'unperformed' ? {} : { evidenceRef }) });
  }
  return work.map(({ claimRevision, requiredMap }) => {
    const diagnostics = [...requiredMap.values()].map(({ id, kind }) => ({ id, kind,
      ...(checkMap.get(claimRevision).get(id) ?? { status: 'unperformed' }) }));
    const blocking = diagnostics.filter(row => row.kind !== 'mechanism' && ['failed', 'unperformed'].includes(row.status))
      .map(({ id }) => id);
    return { claimRevision, diagnostics, blocking, causalClearance: false,
      status: blocking.length ? 'qualified' : 'review-required' };
  });
}

export function placeboInTime({ series, treatment, dates, width }) {
  requireThat(Array.isArray(series) && series.length <= 1_000_000 && Array.from(series).every(integer) && Array.isArray(dates) &&
    Array.from(dates).every(date => integer(date) && date >= 0 && date < series.length) && new Set(dates).size === dates.length &&
    integer(width) && width > 0 && integer(treatment) && treatment >= width && treatment + width <= series.length,
    'invalid series, windows or dates');
  const shift = t => {
    let sum = 0;
    for (let i = 0; i < width; i++) sum += series[t + i] - series[t - width + i];
    return sum;
  };
  const observedSum = shift(treatment);
  let largestAbsSum = null;
  const placebos = dates.map(date => {
    if (date - width < 0) return { date, exclusion: 'insufficient-pre-period' };
    if (date + width > treatment) return { date, exclusion: 'touches-treated-period' };
    const sum = shift(date);
    largestAbsSum = Math.max(largestAbsSum ?? 0, Math.abs(sum));
    return { date, shift: sum / width };
  });
  return { treatment, width, observedShift: observedSum / width, placebos,
    nullMethod: 'Descriptive reference: fixed-window post-minus-pre means at supplied dates wholly before treatment.',
    limits: 'Not a p-value or causal assurance; time dependence and date selection are not adjusted.',
    largestAbsolutePlacebo: largestAbsSum === null ? null : largestAbsSum / width,
    comparison: largestAbsSum === null ? 'uncompared' : Math.abs(observedSum) > largestAbsSum ? 'outside-reference' : 'within-reference' };
}

const pairedDesign = 'independent-fair-within-pair-randomization';
export function replayPairedNull(grid, { assignment, pairIds, attempts }) {
  const frozen = freezeGrid(grid.context, grid.cells, grid.tolerance);
  requireThat(grid.sha256 === frozen.sha256 && assignment === pairedDesign, 'requires frozen grid and fair independent paired assignment');
  requireThat(frozen.cells.length <= 64, 'expected at most 64 planned specifications');
  requireThat(Array.isArray(pairIds) && pairIds.length >= 2 && pairIds.length <= 12, 'expected 2–12 fixed pairs');
  const pairs = [...index(Array.from(pairIds, id => ({ id }))).keys()];
  const byCell = index(attempts);
  const plans = new Set(frozen.cells);
  const contrasts = new Map();
  const cells = [...new Set([...plans, ...byCell.keys()])].map(id => {
    const attempt = byCell.get(id);
    const role = plans.has(id) ? 'preregistered' : 'exploratory';
    if (!attempt) return { id, role, status: 'missing' };
    if (attempt.status === 'failed') {
      requireThat(!Object.hasOwn(attempt, 'contrasts') && label(attempt.reason), 'failed attempt needs reason, not contrasts');
      return { id, role, status: 'failed', reason: attempt.reason };
    }
    requireThat(attempt.status === 'estimated', 'unknown attempt status');
    const records = index(attempt.contrasts, 'pairId');
    requireThat(records.size === pairs.length && pairs.every(pairId => integer(records.get(pairId)?.difference)), 'contrast missing or mismatched pair');
    const differences = pairs.map(pairId => records.get(pairId).difference);
    if (role === 'preregistered') contrasts.set(id, differences);
    return { id, role, status: 'estimated', signedSum: differences.reduce((a, b) => a + b, 0), denominator: pairs.length };
  });
  const incomplete = frozen.cells.filter(id => !contrasts.has(id));
  const report = { gridSha256: frozen.sha256, assignment, pairIds: pairs, cells, incomplete,
    nullMethod: 'Sharp no-effect null: enumerate all equally likely within-pair assignments with shared signs across specifications; compare the maximum absolute mean.',
    limits: 'Conditional on the supplied randomized design and fixed pair contrasts. No reconstruction of fitted estimators or external validation.' };
  if (incomplete.length) return { ...report, status: 'incomplete-replay', calibration: null };
  const n = pairs.length;
  // All means have denominator n, so compare their integer numerators without rounding.
  const statistic = mask => {
    let max = 0;
    for (const values of contrasts.values()) {
      const sum = values.reduce((acc, value, i) => acc + ((mask & (1 << i)) ? -value : value), 0);
      max = Math.max(max, Math.abs(sum));
    }
    return max;
  };
  const observed = statistic(0);
  const assignments = 2 ** n;
  const counts = new Map();
  let atLeastObserved = 0;
  for (let mask = 0; mask < assignments; mask++) {
    const max = statistic(mask);
    counts.set(max, (counts.get(max) ?? 0) + 1);
    if (max >= observed) atLeastObserved++;
  }
  return { ...report, status: 'complete-replay', calibration: { observedMaxAbsSum: observed, meanDenominator: n,
    histogram: [...counts].sort(([a], [b]) => a - b), tailFraction: { numerator: atLeastObserved, denominator: assignments } } };
}
