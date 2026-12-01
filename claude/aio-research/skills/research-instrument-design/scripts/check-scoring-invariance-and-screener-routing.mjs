// Fixed synthetic examples for R16 review; not a psychometric fitting engine.
const scoring = Object.freeze({
  revision: '1.0.0', min: 1, max: 5, minAnswered: 2, reverseItem: 'B',
  items: Object.freeze(['A', 'B', 'C']), method: 'mean-of-answered-keyed-items',
});
const rules = Object.freeze({ alphaFloor: 0.70, minPairs: 5, discriminationFloor: 0.20 });
const rows = [
  // ID, A, B (raw, reverse keyed), C (suspect), prior routing band, candidate P, candidate R
  ['p1', 1, 5, 5, 1, 1, null],
  ['p2', 2, 4, 4, 1, 2, null],
  ['p3', 3, 3, 3, 1, 3, null],
  ['p4', 4, 2, 2, 1, 2, null],
  ['p5', 5, 1, 1, 2, 1, 4],
  ['p6', 4, 2, 2, 0, null, null],
  ['p7', 2, 4, null, 0, null, null],
  ['p8', 3, null, null, 0, null, null],
];
const ratingPairs = [['Y', 'Y'], ['Y', 'N'], ['N', 'N'], ['N', 'N']];
const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length;
const sumSquares = values => {
  const center = mean(values);
  return values.reduce((s, v) => s + (v - center) ** 2, 0);
};
function alpha(matrix) {
  const k = matrix[0].length;
  const totals = matrix.map(row => row.reduce((s, v) => s + v, 0));
  return k / (k - 1) * (1 - matrix[0].reduce((s, _, i) =>
    s + sumSquares(matrix.map(row => row[i])), 0) / sumSquares(totals));
}
function correlation(pairs) {
  const x = pairs.map(([a]) => a);
  const y = pairs.map(([, b]) => b);
  const dx = mean(x);
  const dy = mean(y);
  const denominator = Math.sqrt(sumSquares(x) * sumSquares(y));
  return denominator ? pairs.reduce((s, [a, b]) => s + (a - dx) * (b - dy), 0) / denominator : null;
}
function itemCheck(item, exposures) {
  const paired = exposures.filter(([response, rest]) => response !== null && rest !== null);
  const discrimination = paired.length >= rules.minPairs ? correlation(paired) : null;
  return {
    item, exposed: exposures.length, paired: paired.length, discrimination,
    status: discrimination === null ? 'information-unavailable' :
      discrimination < 0 ? 'negative-discrimination' :
      discrimination < rules.discriminationFloor ? 'poor-discrimination' : 'passes-fixture-check',
  };
}
export function scoringReport() {
  const scored = rows.map(([id, a, b, c]) => {
    const keyed = [a, b === null ? null : scoring.min + scoring.max - b, c];
    const answered = keyed.filter(v => v !== null);
    return { id, rawReverse: b, keyed, answered: answered.length,
      score: answered.length >= scoring.minAnswered ? mean(answered) : null };
  });
  const eligible = scored.filter(row => row.score !== null);
  const complete = scored.filter(row => row.answered === scoring.items.length);
  const matrix = complete.map(row => row.keyed);
  const cronbachAlpha = alpha(matrix);
  const observed = ratingPairs.filter(([a, b]) => a === b).length / ratingPairs.length;
  const expected = ['Y', 'N'].reduce((s, label) => s +
    ratingPairs.filter(([a]) => a === label).length * ratingPairs.filter(([, b]) => b === label).length /
      ratingPairs.length ** 2, 0);
  const rest = ([a, b]) => b === null ? null : mean([a, b]);
  const routed = (minBand, responseIndex) => rows.flatMap((row, i) =>
    row[4] >= minBand ? [[row[responseIndex], rest(scored[i].keyed)]] : []);
  const candidateChecks = [itemCheck('P', routed(1, 5)), itemCheck('R', routed(2, 6))];
  return { scoring, rules, scored, denominator: {
    presented: rows.length, eligible: eligible.length,
    excludedIds: scored.filter(row => row.score === null).map(row => row.id),
    scoreSum: eligible.reduce((s, row) => s + row.score, 0),
  }, reliability: {
    n: complete.length, ids: complete.map(row => row.id), cronbachAlpha,
    status: cronbachAlpha >= rules.alphaFloor ? 'passes-fixture-check' : 'unreliable-in-fixture',
    withoutC: alpha(matrix.map(([a, b]) => [a, b])),
    suspect: itemCheck('C', scored.map(({ keyed }) => [keyed[2], rest(keyed)])),
  }, qualitativeAgreement: {
    n: ratingPairs.length, observed, expected, cohensKappa: (observed - expected) / (1 - expected),
  }, adaptive: { candidates: candidateChecks, scoreUse: 'fixture-description-only; withhold both candidates' } };
}

const groups = [
  { id: 'g1', fit: { cfi: 0.98, rmsea: 0.04 }, loadings: [0.8, 0.7, 0.75] },
  { id: 'g2', fit: { cfi: 0.97, rmsea: 0.05 }, loadings: [0.79, 0.71, 0.76] },
];
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const comparable = (first, second, tolerance) => first.every((value, i) =>
  Math.abs(value - second[i]) <= tolerance);
const vector = (values, length, min, max) => Array.isArray(values) && values.length === length &&
  Array.from(values).every(n => finite(n, min, max));
const ordered = values => vector(values, 4, -10, 10) && values.every((n, i) => i === 0 || n > values[i - 1]);

// Evaluate two groups and three items in a supplied synthetic fit receipt, not real model output.
export function invarianceGate(kind, first, second) {
  const tolerance = { loading: 0.05, scalar: 0.10, minCfi: 0.95, maxRmsea: 0.06 };
  const diagnostics = [first, second].map(g => ({ id: g?.id, ...g?.fit }));
  const withinGroupFit = first?.id === 'g1' && second?.id === 'g2' && diagnostics.every(({ cfi, rmsea }) =>
    finite(cfi, tolerance.minCfi, 1) && finite(rmsea, 0, tolerance.maxRmsea));
  const metricObserved = [first, second].every(g => vector(g?.loadings, 3, -1, 1));
  const metric = withinGroupFit && metricObserved && comparable(first.loadings, second.loadings, tolerance.loading);
  const scalarKey = kind === 'continuous' ? 'intercepts' : kind === 'ordinal' ? 'thresholds' : null;
  const a = scalarKey && first?.[scalarKey];
  const b = scalarKey && second?.[scalarKey];
  const valid = values => kind === 'continuous' ? vector(values, 3, -10, 10) :
    kind === 'ordinal' && Array.isArray(values) && values.length === 3 && Array.from(values).every(ordered);
  const mismatches = valid(a) && valid(b) ? scoring.items.filter((_, i) => kind === 'continuous' ?
    Math.abs(a[i] - b[i]) > tolerance.scalar : !comparable(a[i], b[i], tolerance.scalar)) : null;
  const scalar = mismatches === null ? 'unverified' : mismatches.length ? 'noninvariant' : 'comparable-in-fixture';
  return { diagnostics, tolerance, withinGroupFit, metric, scalarKey, scalar, mismatches,
    lowerLevelUse: metric ? 'loading-pattern-comparison-only' : 'no-cross-group-inference',
    latentMeans: metric && scalar === 'comparable-in-fixture' ? 'clears-fixture-gate-only' : 'blocked',
  };
}
export function continuousReport() {
  return invarianceGate('continuous', { ...groups[0], intercepts: [1, 2, 3] },
    { ...groups[1], intercepts: [1, 2.35, 3] });
}

export function ordinalReport() {
  const common = [-1.5, -0.5, 0.5, 1.5];
  return invarianceGate('ordinal', { ...groups[0], thresholds: [common, common, common] },
    { ...groups[1], thresholds: [common, [-1.5, -0.5, 0.8, 1.5], common] });
}

export function constructReport() {
  const { scored, reliability } = scoringReport();
  const intended = 'pattern';
  const alternate = 'sorting';
  // D is mapped to pattern in the blueprint; these are paired toy responses and sorting anchor scores.
  const responses = [2, 5, 1, 5, 2];
  const sortingAnchor = [2, 5, 2, 4, 2];
  const intendedCorrelation = correlation(responses.map((response, i) => [response, mean(scored[i].keyed.slice(0, 2))]));
  const alternateCorrelation = correlation(responses.map((response, i) => [response, sortingAnchor[i]]));
  return {
    suspect: reliability.suspect,
    crossConstruct: { item: 'D', intended, alternate, n: responses.length, intendedCorrelation, alternateCorrelation,
      status: intendedCorrelation < rules.discriminationFloor && alternateCorrelation >= 0.80 ?
        'unintended-construct-signal' : 'no-fixture-flag' },
    scoreUse: { originalTotal: 'withheld', candidateD: 'withheld',
      retained: 'A and keyed B response descriptions for this fixture only' },
  };
}

const eventDay = 20;
const window = Object.freeze({ startDay: 13, endDay: eventDay, inclusive: true });
const scoreField = 'chart.activityScore';
const checkField = 'chart.checklistComplete';
const branchId = 'returning-fast-track';
const cases = [
  { id: 's-stale', chart: { activityScore: { value: 9, day: 12 } }, returning: false },
  { id: 's-bypass', chart: { activityScore: { value: 2, day: 13 }, checklistComplete: true }, returning: true },
  { id: 's-control', chart: { activityScore: { value: 8, day: 20 }, checklistComplete: true }, returning: false },
];
function checkScreenerCase({ id, chart, returning }, fastTrack) {
  const issues = [];
  const observation = chart.activityScore;
  const fresh = Number.isInteger(observation?.day) && observation.day >= window.startDay && observation.day <= window.endDay;
  if (!fresh || !Number.isFinite(observation?.value)) {
    issues.push({ field: scoreField, window, reason: !observation || !Number.isFinite(observation.value) ?
      'missing-observation' : 'outside-window', observedDay: observation?.day ?? null });
  }
  if (typeof chart.checklistComplete !== 'boolean') issues.push({ field: checkField, reason: 'missing-value' });
  const belowThreshold = fresh && Number.isFinite(observation.value) && observation.value < 6;
  const expected = belowThreshold || chart.checklistComplete === false ? 'disqualified' : issues.length ? 'pending' : 'eligible';
  const branch = returning ? branchId : 'standard';
  const actual = fastTrack && returning ? 'eligible' : expected;
  if (actual === 'eligible' && expected !== 'eligible') {
    issues.push({ branch, reason: expected === 'disqualified' ? 'admits-disqualified' : 'admits-pending',
      fields: [...new Set([
        ...(belowThreshold ? [scoreField] : []),
        ...(chart.checklistComplete === false ? [checkField] : []),
        ...issues.map(issue => issue.field),
      ])] });
  }
  return { id, branch, expected, actual, issues };
}

export function screenerReport({ fastTrack = true } = {}) {
  const records = cases.map(row => checkScreenerCase(row, fastTrack));
  return { threshold: { field: scoreField, min: 6, window }, records,
    status: records.some(row => row.issues.length) ? 'pending' : 'clears-fixture-gate-only' };
}
