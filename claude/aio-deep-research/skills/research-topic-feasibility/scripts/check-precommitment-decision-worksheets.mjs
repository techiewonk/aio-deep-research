// Small R03 worksheets for parsed, synthetic declarations. No I/O or approval.
function requireValue(ok, name) {
  if (!ok) throw new TypeError(`Invalid planning declaration: ${name}`);
}
const label = (value, name) => requireValue(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value), name);
const integer = (value, name, min = 0, max = 1e9) => requireValue(Number.isSafeInteger(value) && value >= min && value <= max, name);
const finite = (value, name, min, max) => requireValue(Number.isFinite(value) && value >= min && value <= max, name);
function rows(value, name, min, max) {
  requireValue(Array.isArray(value) && value.length >= min && value.length <= max, name);
  for (let i = 0; i < value.length; i++) requireValue(Object.hasOwn(value, i), name);
}
function unique(set, value, name) {
  requireValue(!set.has(value), name);
  set.add(value);
}
function calendarDate(value) {
  requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'next measurement date');
  const ms = Date.parse(`${value}T00:00:00Z`);
  requireValue(Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value, 'next measurement date');
}

export function jointSampleLedger({ baseline, adverse, floor, fallbackOwner, nextMeasurementDate }) {
  integer(floor, 'usable floor', 1);
  label(fallbackOwner, 'fallback owner');
  calendarDate(nextMeasurementDate);
  for (const inputs of [baseline, adverse]) {
    integer(inputs.recruits, 'recruits');
    integer(inputs.attritionBps, 'attrition in basis points', 0, 10000);
  }
  requireValue(adverse.recruits <= baseline.recruits && adverse.attritionBps >= baseline.attritionBps, 'adverse directions');
  const scenario = (id, recruits, attritionBps) => {
    const usable = Math.floor(recruits * (10000 - attritionBps) / 10000);
    return { id, recruits, attritionBps, usable, belowFloor: usable < floor, status: 'forecast' };
  };
  const cases = [
    scenario('baseline', baseline.recruits, baseline.attritionBps),
    scenario('lower-recruitment', adverse.recruits, baseline.attritionBps),
    scenario('higher-attrition', baseline.recruits, adverse.attritionBps),
    scenario('joint', adverse.recruits, adverse.attritionBps),
  ];
  return { floor, cases, jointOnlyBreach: cases[3].belowFloor && cases.slice(0, 3).every(row => !row.belowFloor),
    contingency: { owner: fallbackOwner, nextMeasurementDate, measure: ['recruits', 'attritionBps'],
      reviewIf: 'updated forecast is below usable floor', status: 'proposed-not-triggered' } };
}

export function resourceThreshold({ setup, unit, cap }) {
  integer(setup, 'setup'); integer(unit, 'unit', 1); integer(cap, 'cap');
  const maxCount = setup > cap ? null : Math.floor((cap - setup) / unit);
  const receipt = count => {
    const variable = unit * count;
    return { count, setup, variable, total: setup + variable, fits: setup + variable <= cap };
  };
  return { setup, unit, cap, maxCount, lastFit: maxCount === null ? null : receipt(maxCount),
    firstOver: receipt(maxCount === null ? 0 : maxCount + 1) };
}

export function resourceCrossover(a, b) {
  for (const row of [a, b]) { integer(row.setup, 'setup', 0, 1e7); integer(row.unit, 'unit', 1, 1e7); }
  const delta = a.unit - b.unit;
  const gap = b.setup - a.setup;
  const compare = count => {
    const aTotal = a.setup + a.unit * count;
    const bTotal = b.setup + b.unit * count;
    return { count, aTotal, bTotal, cheaper: aTotal === bTotal ? 'tie' : aTotal < bTotal ? 'a' : 'b' };
  };
  if (delta === 0 || gap === 0 || Math.sign(gap) !== Math.sign(delta)) {
    return { strictReversal: false, atZero: compare(0), atOne: compare(1) };
  }
  const numerator = Math.abs(gap);
  const denominator = Math.abs(delta);
  const whole = Math.floor(numerator / denominator);
  const exact = numerator % denominator === 0;
  const below = compare(exact ? whole - 1 : whole);
  const above = compare(whole + 1);
  return { crossover: { numerator, denominator }, below, at: exact ? compare(whole) : null, above,
    strictReversal: below.cheaper !== 'tie' && above.cheaper !== 'tie' && below.cheaper !== above.cheaper };
}

export function corroborationWatch({ revision, minimum, reports }) {
  label(revision, 'revision'); integer(minimum, 'minimum origins', 1, 32);
  rows(reports, 'reports', 0, 32);
  const seen = new Set();
  const origins = new Map();
  const unresolved = [];
  const contradictory = [];
  for (const { id, origin, lineage, date, stance } of reports) {
    label(id, 'report id'); unique(seen, id, 'duplicate report id'); calendarDate(date);
    requireValue(['support', 'contradict', 'neutral'].includes(stance), 'stance');
    const record = { id, origin, lineage, date, stance };
    if (stance === 'contradict') contradictory.push(record);
    if (origin === null) {
      requireValue(lineage === null, 'unresolved lineage');
      unresolved.push(record);
      continue;
    }
    label(origin, 'origin'); label(lineage, 'lineage reference');
    if (!origins.has(origin)) origins.set(origin, []);
    origins.get(origin).push(record);
  }
  const supporting = [...origins.values()].filter(group => group.some(row => row.stance === 'support') &&
    !group.some(row => row.stance === 'contradict')).length;
  return { revision, minimum, originCount: origins.size, supporting, contradictory, unresolved,
    origins: [...origins].map(([id, records]) => ({ id, records })),
    status: supporting >= minimum && !contradictory.length ? 'eligible-for-review' : 'defer' };
}

export function pairwiseLedger({ revision, candidates, events, pairs, budget, used }) {
  label(revision, 'revision'); rows(candidates, 'candidates', 2, 8);
  rows(events, 'events', 0, 64); rows(pairs, 'pair scores', 0, 28);
  integer(budget, 'comparison budget', 0, 64); integer(used, 'comparisons used', 0, budget);
  const index = new Map();
  const means = candidates.map(({ id, rating, uncertainty }, i) => {
    label(id, 'candidate id'); requireValue(!index.has(id), 'duplicate candidate'); index.set(id, i);
    finite(rating, 'rating', -100, 100); finite(uncertainty, 'uncertainty', 0.01, 100);
    return rating;
  });
  const n = candidates.length;
  const covariance = candidates.map(({ uncertainty }, i) => candidates.map((_, j) => i === j ? uncertainty ** 2 : 0));
  function endpoints(a, b) {
    requireValue(index.has(a) && index.has(b) && a !== b, 'pair endpoints');
    return [index.get(a), index.get(b)];
  }
  const key = (i, j) => `${Math.min(i, j)}:${Math.max(i, j)}`;
  const snapshot = () => candidates.map(({ id }, i) => ({ id, rating: means[i], uncertainty: Math.sqrt(covariance[i][i]) }));
  const history = new Map();
  const ids = new Set();
  const edges = Array.from({ length: n }, () => Array(n).fill(false));
  const replay = events.map(({ id, a, b, outcome, rater, reference }) => {
    label(id, 'event id'); unique(ids, id, 'duplicate event id'); label(rater, 'rater'); label(reference, 'judgment reference');
    const [i, j] = endpoints(a, b);
    const y = ['b', 'tie', 'a'].indexOf(outcome) - 1;
    requireValue(y >= -1, 'outcome');
    const contrast = covariance.map(row => row[i] - row[j]);
    const denominator = 1 + contrast[i] - contrast[j];
    const residual = y - (means[i] - means[j]);
    for (let p = 0; p < n; p++) {
      means[p] += contrast[p] * residual / denominator;
      for (let q = p; q < n; q++) {
        covariance[p][q] -= contrast[p] * contrast[q] / denominator;
        covariance[q][p] = covariance[p][q];
      }
    }
    if (y > 0) edges[i][j] = true;
    if (y < 0) edges[j][i] = true;
    const record = { id, a, b, outcome, rater, reference };
    const pairKey = key(i, j);
    if (!history.has(pairKey)) history.set(pairKey, []);
    history.get(pairKey).push({ ...record, direction: i < j ? y : -y });
    return { ...record, ratingsAfter: snapshot() };
  });
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    edges[i][j] ||= edges[i][k] && edges[k][j];
  }
  const missing = [];
  const conflicts = [];
  const reversals = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const pair = [candidates[i].id, candidates[j].id];
    const judgments = history.get(key(i, j));
    if (!judgments) { missing.push(pair); continue; }
    const directions = new Set(judgments.map(row => row.direction));
    const eventIds = judgments.map(row => row.id);
    if (directions.size > 1) conflicts.push({ pair, eventIds });
    const direction = judgments[0].direction;
    if (directions.size === 1 && direction * (means[i] - means[j]) < -1e-12) reversals.push({ pair, eventIds });
  }
  const cyclicCandidates = candidates.filter((_, i) => edges[i][i]).map(row => row.id);
  const scored = new Set();
  let best = null;
  for (const { a, b, information, eligible, reason } of pairs) {
    const [i, j] = endpoints(a, b);
    unique(scored, key(i, j), 'duplicate pair score');
    finite(information, 'information score', 0, 1e9);
    requireValue(typeof eligible === 'boolean', 'pair eligibility'); label(reason, 'pair rationale');
    const lo = Math.min(i, j), hi = Math.max(i, j);
    if (eligible && (!best || information > best.information || (information === best.information &&
      (lo < best.lo || (lo === best.lo && hi < best.hi))))) {
      best = { pair: [candidates[lo].id, candidates[hi].id], information, reason, lo, hi };
    }
  }
  const remaining = budget - used;
  const suggestion = remaining && best ? { pair: best.pair, information: best.information, eligibilityBasis: best.reason,
    rationale: 'highest-declared-eligible-information; ties use frozen candidate order' } : null;
  return { revision, model: 'gaussian-contrast-v1', replay, covariance,
    ratings: snapshot(),
    missing, conflicts, cyclicCandidates, reversals, consensus: 'not-assessed',
    ranking: 'diagnostic-scores-only', remaining, suggestion,
    status: remaining === 0 ? 'budget-exhausted' : suggestion ? 'suggestion-only' : 'no-eligible-pair' };
}
