import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { tutoringAudit } from './check-ordination-and-design-based-estimate-replays.mjs';

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const sum = xs => xs.reduce((a, b) => a + b, 0);
const se = xs => Math.sqrt(sum(xs.map(x => (x - mean(xs)) ** 2)) / (xs.length * (xs.length - 1)));
const interval = (point, error, multiplier) => [point - multiplier * error, point + multiplier * error];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const stock = [
  ['a1', 'regular', 'train', 2], ['a2', 'regular', 'train', 4], ['a3', 'regular', 'analysis', null],
  ['b1', 'tiny', 'train', 7], ['b2', 'tiny', 'analysis', null],
  ['c1', 'empty', 'train', null], ['c2', 'empty', 'analysis', null],
  ['a4', 'regular', 'analysis', 30],
];
export function fillLedger(rows = stock) {
  const ledger = rows.map(([id, stratum, split, observed]) => {
    const donors = rows.filter(([, s, role, value]) => s === stratum && role === 'train' && value !== null);
    const result = (policy, value, donorIds = []) => ({ id, stratum, split, observed, policy, value, donorIds });
    if (observed !== null) return result('observed', observed);
    if (split !== 'analysis' || donors.length === 0) return result('not-imputed', null);
    if (donors.length < 2) return result('prespecified-constant', 5);
    return result('within-stratum-training-mean', mean(donors.map(r => r[3])), donors.map(r => r[0]));
  });
  const count = predicate => ledger.filter(predicate).length;
  return { ledger, originallyMissing: count(r => r.observed === null),
    filled: count(r => r.observed === null && r.value !== null), residual: count(r => r.value === null) };
}

const counts = [['c1', 0, 2], ['c2', 0, 2], ['c3', 0, 1], ['c4', 0, 1],
  ['t1', 1, 3], ['t2', 1, 2], ['t3', 1, 2], ['t4', 1, 3]];
const orders = [[0, 'first'], [0, 'first'], [0, 'first'], [0, 'second'],
  [1, 'first'], [1, 'second'], [1, 'second'], [1, 'second']];
export function itemCountAudit(rows = counts, sequence = orders) {
  const arms = [0, 1].map(arm => {
    const values = rows.filter(r => r[1] === arm).map(r => r[2]);
    const max = 2 + arm;
    if (!values.length || values.some(v => !Number.isInteger(v) || v < 0 || v > max)) throw new Error('Invalid count domain');
    const first = sequence.filter(r => r[0] === arm && r[1] === 'first').length;
    const second = sequence.filter(r => r[0] === arm && r[1] === 'second').length;
    if (first + second === 0) throw new Error('Missing order block arm');
    return { arm, n: values.length, mean: mean(values), max, ceiling: values.filter(v => v === max).length,
      first, second };
  });
  const [a, b] = arms;
  const findings = [];
  if (arms.some(r => r.ceiling / r.n >= 0.5)) findings.push('ceiling');
  if (Math.abs(a.first / (a.first + a.second) - b.first / (b.first + b.second)) > 0.25) findings.push('order-imbalance');
  return { arms, difference: b.mean - a.mean, findings, carryover: 'not ruled out by this audit', interpretation: 'descriptive only' };
}

const roster = [
  ['w1', 'web', 'main', 'response', 2, 1, [1, 1, 1], false],
  ['w2', 'web', 'main', 'response', 4, 1, [2, 4, 2], true],
  ['w3', 'web', 'main', 'refusal'], ['w4', 'web', 'outside', 'ineligible'],
  ['d1', 'desk', 'main', 'response', 8, 3, [4, 2, 4], true],
  ['d2', 'desk', 'main', 'refusal'], ['d3', 'desk', 'main', 'refusal'],
  ['d4', 'desk', 'main', 'noncontact'], ['d5', 'desk', 'outside', 'ineligible'],
];
export function responseAudit(rows = roster) {
  const modes = [...new Set(rows.map(r => r[1]))].map(mode => {
    const cases = rows.filter(r => r[1] === mode);
    const tally = Object.fromEntries(['response', 'refusal', 'noncontact', 'ineligible'].map(key => [key, cases.filter(r => r[3] === key).length]));
    if (sum(Object.values(tally)) !== cases.length) throw new Error('Unreconciled disposition');
    const eligible = cases.length - tally.ineligible;
    const attrition = cases.filter(r => r[3] === 'response' && !r[7]).length;
    return { mode, contactedFrame: cases.length, eligible, ...tally, responseRate: eligible ? tally.response / eligible : null,
      refusalRate: eligible ? tally.refusal / eligible : null, attrition, attritionRate: tally.response ? attrition / tally.response : null };
  });
  const responses = rows.filter(r => r[3] === 'response');
  const flags = responses.filter(r => new Set(r[6]).size === 1).map(r => ({ id: r[0], flag: 'straight-line', action: 'retained' }));
  const anchors = responses.map(r => (r[6][0] + r[6][2]) / 2);
  const reversed = responses.map(r => 6 - r[6][1]);
  const x = anchors.map(v => v - mean(anchors));
  const y = reversed.map(v => v - mean(reversed));
  const scale = Math.sqrt(sum(x.map(v => v * v)) * sum(y.map(v => v * v)));
  const correlation = scale > 0 ? sum(x.map((v, i) => v * y[i])) / scale : null;
  return { modes, flags, retained: responses.map(r => r[0]), unweighted: mean(responses.map(r => r[4])),
    weighted: sum(responses.map(r => r[4] * r[5])) / sum(responses.map(r => r[5])),
    item: { id: 'item-2', key: '6 - raw', correlation, minimum: 0.3, issue: correlation === null || correlation < 0.3 ? 'unresolved' : 'not flagged' } };
}

const measurementPlan = Object.freeze({ id: 'layout-factor-v1', groups: Object.freeze(['A1 A2 A3', 'B1 B2 B3']),
  factorVariances: 'fixed at one', factorCovariance: 'fixed at zero', residuals: 'diagonal', orientation: 'positive anchor loading' });
const crossPairs = [ ['A1', 'B1', 0], ['A1', 'B2', 0], ['A1', 'B3', 0],
  ['A2', 'B1', 0], ['A2', 'B2', 0], ['A2', 'B3', 0],
  ['A3', 'B1', .32], ['A3', 'B2', .28], ['A3', 'B3', .24] ];
export function measurementAudit(cross = crossPairs) {
  // With positive anchors and fixed factor scales, the three pairwise covariances in each block determine its three loadings.
  const loadings = [[.56, .48, .42], [.56, .48, .42]].map(([ab, ac, bc]) => {
    const a = Math.sqrt(ab * ac / bc);
    return [a, ab / a, ac / a];
  });
  const flagged = cross.filter(([, , observed]) => Math.abs(observed) > .2);
  const alternative = { id: 'free-all-residual-covariances', moments: 21, parameters: 6 + 21, status: 'underidentified' };
  return { plan: measurementPlan, loadings, alternative, flagged, suspectItems: [...new Set(flagged.map(([id]) => id))],
    structuralEffect: null, indirectEffect: null, interpretation: flagged.length ? 'held: measurement misfit' : 'not assessed' };
}

const cfaSummaries = [
  { engine: 'fictional-a', specification: measurementPlan.id, estimator: 'toy-unit-scale', loading: .60, residuals: [] },
  { engine: 'fictional-b', specification: measurementPlan.id, estimator: 'toy-unit-scale', loading: .74,
    residuals: [{ pair: ['A2', 'A3'], timing: 'post-hoc' }] },
];
export function compareCfa([a, b] = cfaSummaries) {
  if (a.specification !== b.specification || a.estimator !== b.estimator) throw new Error('Incomparable summary labels');
  const modification = [a, b].flatMap(r => r.residuals.filter(x => x.timing === 'post-hoc').map(x => ({ engine: r.engine, ...x })));
  const discrepancy = Math.abs(a.loading - b.loading);
  return { specification: a.specification, modification, discrepancy, tolerance: .05, beyondTolerance: discrepancy > .05, equivalence: 'not established' };
}

const support = [
  { cohort: 'early', adoption: 2, time: 2, before: [1, 1, 1, 1], after: [3, 5, 5, 7] },
  { cohort: 'late', adoption: 3, time: 3, before: [4, 4, 4, 4], after: [9, 11, 13, 15] },
  { cohort: 'late', adoption: 3, time: 4, before: [4, 4, 4, 4], after: [10, 12, 14, 16] },
];
const comparator = { 1: [0, 0, 0, 0], 2: [0, 0, 0, 0], 3: [0, 0, 0, 0] };
export function cohortAudit(cells = support, never = comparator) {
  const rule = 'never-treated only; same four independent matched blocks at g-1 and t';
  const ids = new Set();
  const estimates = cells.map(({ cohort, adoption, time, before, after }) => {
    const id = `cohort-v1:${cohort}:${time}`;
    if (ids.has(id)) throw new Error('Duplicate cohort-time');
    ids.add(id);
    const eventTime = time - adoption;
    const base = never[adoption - 1], post = never[time];
    const row = { id, cohort, time, eventTime, baseline: adoption - 1 };
    if (eventTime < 0 || ![base, post, before, after].every(v => v?.length === 4 && v.every(Number.isFinite))) {
      return { ...row, comparator: null, point: null, interval: null, reason: 'no complete eligible matched comparison window' };
    }
    const gaps = after.map((v, i) => (v - before[i]) - (post[i] - base[i]));
    const point = mean(gaps);
    return { ...row, comparator: 'never', point, interval: interval(point, se(gaps), 3.182446305284263), reason: null };
  });
  const points = estimates.filter(r => !r.reason).map(r => ({ estimateId: r.id, series: r.cohort, x: r.eventTime, y: r.point, interval: [...r.interval] }));
  return { rule, estimates, points };
}
export function checkCohortPoints(estimates, points) {
  const supported = new Map(estimates.filter(r => !r.reason).map(r => [r.id, r]));
  if (supported.size !== points.length) throw new Error('Plot point count mismatch');
  for (const p of points) {
    const r = supported.get(p.estimateId);
    if (!r || p.series !== r.cohort || p.x !== r.eventTime || p.y !== r.point || p.interval.length !== 2 ||
        !p.interval.every((v, i) => v === r.interval[i])) throw new Error('Plot estimate lineage mismatch');
    supported.delete(p.estimateId);
  }
}

const rankInput = Object.freeze({ rows: [['box', 9], ['atlas', 9], ['card', 5], ['desk', 3], ['easel', 2]], members: ['box', 'card'] });
export function rankAudit(input = rankInput) {
  const { rows, members } = input;
  const ids = new Set(rows.map(([id]) => id));
  const hits = new Set(members);
  if (ids.size !== rows.length || hits.size !== members.length || !hits.size || hits.size >= ids.size ||
      [...hits].some(id => !ids.has(id))) throw new Error('Invalid rank universe or subset');
  const tiePolicy = 'descending score; ascending ASCII ID within ties';
  const sorted = [...rows].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
  let running = 0;
  const trace = sorted.map(([id]) => {
    running += hits.has(id) ? rows.length - hits.size : -hits.size;
    return [id, running / (hits.size * (rows.length - hits.size))];
  });
  const peak = trace.reduce((best, current) => Math.abs(current[1]) > Math.abs(best[1]) ? current : best);
  return { tiePolicy, trace, peak, inputSha256: hash(JSON.stringify(input)), implementationSha256: hash(readFileSync(new URL(import.meta.url))) };
}

export function weightedContrasts() {
  // Grouped saturated logistic fit: within each non-boundary cell, inverse-logit(MLE) is successes / trials.
  const cells = [[2, 4], [3, 9]].map(pair => pair.map(k => k / 10));
  const deltas = cells.map(([p0, p1]) => p1 - p0);
  const variance = cells.map(pair => sum(pair.map(p => p * (1 - p) / 10)));
  return Object.fromEntries(Object.entries({ equal: [.5, .5], sample: [.75, .25] }).map(([name, weights]) => {
    const point = sum(weights.map((w, i) => w * deltas[i]));
    const error = Math.sqrt(sum(weights.map((w, i) => w * w * variance[i])));
    return [name, { grid: 'layout-margin-r1', scale: 'probability-difference', weights, point, interval: interval(point, error, 1.96) }];
  }));
}

export function heterogeneityAudit(rows) {
  const support = new Map();
  const assignments = new Map();
  for (const { group, person, fold, arm } of rows) {
    if (!support.has(group)) support.set(group, new Set());
    support.get(group).add(arm);
    if (!assignments.has(person)) assignments.set(person, { folds: new Set(), groups: new Set() });
    assignments.get(person).folds.add(fold);
    assignments.get(person).groups.add(group);
  }
  const affected = new Set([...assignments.values()].filter(r => r.folds.size > 1).flatMap(r => [...r.groups]));
  return [...support].map(([group, arms]) => {
    const findings = [arms.size < 2 && 'no-overlap', affected.has(group) && 'fold-leakage'].filter(Boolean);
    const predictions = findings.length ? [] : tutoringAudit(rows.filter(r => r.group === group))[0].predictions;
    return { group, findings, predictions, effect: null, uncertainty: null };
  });
}

export function weakNullGrid({ uptake, outcome, candidates }) {
  if (uptake.length !== 4 || outcome.length !== 4) throw new Error('Expected four independent paired blocks');
  return candidates.map(nullEffect => {
    const gaps = outcome.map((v, i) => v - nullEffect * uptake[i]);
    const error = se(gaps);
    return { nullEffect, status: error === 0 ? 'degenerate' : Math.abs(mean(gaps)) <= 3.182446305284263 * error ? 'not rejected' : 'rejected' };
  });
}
