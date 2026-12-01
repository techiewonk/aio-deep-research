import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Fictional administrative and classroom records only; arithmetic references, not empirical evidence.
const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const dot = (xs, ys) => sum(xs.map((x, i) => x * ys[i]));
const center = xs => xs.map(x => x - mean(xs));
const squares = xs => dot(xs, xs);
const near = (actual, expected, tol = 1e-9) => assert.ok(Math.abs(actual - expected) < tol, `${actual} != ${expected}`);

function area(rows) {
  const units = rows[0].units;
  let observed = 0;
  const segments = [];
  for (const [i, row] of rows.entries()) {
    assert.equal(row.units, units, 'mixed units');
    assert.ok(Number.isFinite(row.t) && (row.value === null || Number.isFinite(row.value)));
    if (!i) continue;
    const previous = rows[i - 1];
    assert.ok(row.t > previous.t, 'duplicate or out-of-order time');
    if (row.value !== null && previous.value !== null) {
      segments.push([previous.t, row.t]);
      observed += (row.value + previous.value) * (row.t - previous.t) / 2;
    }
  }
  return { units, window: [rows[0].t, rows.at(-1).t], observed, segments,
    full: segments.length === rows.length - 1 ? observed : null };
}

function compareArea(a, b) {
  assert.equal(a.units, b.units, 'incompatible units');
  assert.deepEqual(a.window, b.window);
  return a.full === null || b.full === null ? null : a.full - b.full;
}

test('area uses observed adjacent segments only', () => {
  const units = 'hours and task-equivalents/hour';
  const rows = [0, 1, 3].map((t, i) => ({ t, value: [2, 4, 0][i], units }));
  const replace = (i, fields) => rows.map((row, j) => i === j ? { ...row, ...fields } : row);
  const clean = area(rows);
  assert.equal(clean.full, 7);
  assert.throws(() => area(replace(2, { t: 1 })), /duplicate/);
  assert.throws(() => area(replace(2, { units: 'minutes and task-equivalents/minute' })), /mixed/);
  assert.throws(() => compareArea(clean, area(rows.map(r => ({ ...r, units: 'minutes and task-equivalents/minute' })))), /incompatible/);
  const terminal = area(replace(2, { value: null }));
  assert.deepEqual(terminal, { units, window: [0, 3], observed: 3, segments: [[0, 1]], full: null });
  assert.equal(compareArea(clean, terminal), null);
  assert.deepEqual(area(replace(1, { value: null })).segments, []);
});

const orderedPairs = rows => [...new Set(rows.map(pair => JSON.stringify(pair)))].sort();
function degrees(vertices, ledger, imported) {
  assert.deepEqual(orderedPairs(imported), orderedPairs(ledger), 'ordered-pair mismatch');
  const scores = Object.fromEntries(vertices.map(id => [id, [0, 0]]));
  for (const pair of orderedPairs(imported)) {
    const [from, to] = JSON.parse(pair);
    assert.ok(vertices.includes(from) && vertices.includes(to));
    scores[from][1]++;
    scores[to][0]++;
  }
  return { scores, ties: orderedPairs(imported).length, layoutSeed: 42, inference: null };
}

test('directed referrals retain isolates and compare a missing-tie scenario', () => {
  const vertices = ['A', 'B', 'C', 'D'];
  const ledger = [['A', 'B'], ['A', 'B'], ['A', 'C'], ['B', 'C']];
  const full = degrees(vertices, ledger, ledger.slice().reverse());
  assert.deepEqual(full, { scores: { A: [0, 2], B: [1, 1], C: [2, 0], D: [0, 0] }, ties: 3, layoutSeed: 42, inference: null });
  const missing = ledger.filter(([a, b]) => a !== 'A' || b !== 'C');
  assert.throws(() => degrees(vertices, ledger, missing), /ordered-pair/);
  assert.deepEqual(degrees(vertices, missing, missing).scores, { A: [0, 1], B: [1, 1], C: [1, 0], D: [0, 0] });
  assert.throws(() => degrees(vertices, ledger, ledger.flatMap(([a, b]) => [[a, b], [b, a]])), /ordered-pair/);
});

const band = (effect, se) => [effect - 1.96 * se, effect + 1.96 * se];
function pool(ledger) {
  assert.equal(new Set(ledger.map(r => r.id)).size, ledger.length);
  const accepted = ledger.filter(r => !r.reason);
  assert.ok(accepted.length >= 2);
  const { endpoint, direction, scale } = accepted[0];
  for (const r of accepted) {
    assert.deepEqual([r.endpoint, r.direction, r.scale], [endpoint, direction, scale]);
    assert.ok(r.independent && Number.isFinite(r.effect) && Number.isFinite(r.se) && r.se > 0);
  }
  const weights = accepted.map(r => 1 / r.se ** 2);
  const effect = dot(weights, accepted.map(r => r.effect)) / sum(weights);
  const se = 1 / Math.sqrt(sum(weights));
  const summary = { effect, interval: band(effect, se), q: dot(weights, accepted.map(r => (r.effect - effect) ** 2)), df: accepted.length - 1 };
  return { summary, forest: { studies: accepted.map(r => ({ id: r.id, effect: r.effect, interval: band(r.effect, r.se) })),
    pooled: { effect, interval: band(effect, se) } }, excluded: ledger.filter(r => r.reason) };
}
const ledgerRow = (id, effect, overrides = {}) => ({ id, effect, se: 1, independent: true, endpoint: 'workshop arithmetic', direction: 'new minus standard', instrument: 'score A', scale: 'points', ...overrides });
const checkPool = (receipt, effect, q, k) => {
  near(receipt.summary.effect, effect);
  near(receipt.summary.q, q);
  assert.equal(receipt.summary.df, k - 1);
  near(receipt.summary.interval[0], effect - 1.96 / Math.sqrt(k));
  near(receipt.summary.interval[1], effect + 1.96 / Math.sqrt(k));
  assert.deepEqual(receipt.forest.pooled.interval, receipt.summary.interval);
};

test('pool, all omissions, and forest use one study ledger', () => {
  const ledger = [0, 0, 0, 5].map((d, i) => ledgerRow(`study-${i + 1}`, d));
  ledger.push(ledgerRow('incompatible', 10, { endpoint: 'attendance', reason: 'incompatible endpoint' }));
  assert.throws(() => pool(ledger.map(r => ({ ...r, reason: undefined }))));
  const full = pool(ledger);
  checkPool(full, 1.25, 18.75, 4);
  assert.deepEqual(full.excluded, [ledger[4]]);
  const omissions = full.forest.studies.map(({ id }) => ({ id, ...pool(ledger.filter(r => r.id !== id)) }));
  assert.deepEqual(omissions.map(r => r.id), ledger.slice(0, 4).map(r => r.id));
  omissions.forEach((r, i) => {
    checkPool(r, i === 3 ? 0 : 5 / 3, i === 3 ? 0 : 50 / 3, 3);
    assert.deepEqual(r.forest.studies.map(s => s.id), ledger.slice(0, 4).filter(s => s.id !== r.id).map(s => s.id));
  });
  assert.deepEqual(omissions.map(r => r.summary.interval[0] > 0), [true, true, true, false]);
  checkPool(pool(ledger.filter(r => !['study-1', 'study-2'].includes(r.id))), 2.5, 12.5, 2);
});

function instrumentEffect(id, instrument, delta, sd) {
  const common = { instrument, scale: 'pooled SD', n1: 100, n0: 100, sd1: sd, sd0: sd };
  if (sd === null) return ledgerRow(id, null, { ...common, se: null, reason: 'missing group SD' });
  const s = Math.sqrt(((common.n1 - 1) * common.sd1 ** 2 + (common.n0 - 1) * common.sd0 ** 2) / (common.n1 + common.n0 - 2));
  const d = delta / s;
  return ledgerRow(id, d, { ...common, se: Math.sqrt((common.n1 + common.n0) / (common.n1 * common.n0) + d ** 2 / (2 * (common.n1 + common.n0))) });
}

test('different instruments for one declared endpoint share a justified scale', () => {
  const ledger = [instrumentEffect('A', 'score A', 2, 2), instrumentEffect('B', 'score B', 4, 4), instrumentEffect('C', 'score C', 3, null)];
  const r = pool(ledger);
  near(r.summary.effect, 1);
  near(r.summary.q, 0);
  near(r.summary.interval[1], 1.2078893936698077);
  near(r.summary.interval[0], 0.7921106063301923);
  for (const [i, study] of r.forest.studies.entries()) {
    assert.equal(study.id, ledger[i].id);
    assert.equal(study.effect, 1);
    near(study.interval[0], 0.706);
    near(study.interval[1], 1.294);
  }
  assert.deepEqual(r.forest.pooled.interval, r.summary.interval);
  assert.deepEqual(r.excluded, [ledger[2]]);
});

function rank(matrix) {
  const x = matrix.map(row => [...row]);
  let r = 0;
  for (let c = 0; c < x[0].length && r < x.length; c++) {
    const pivot = x.findIndex((row, i) => i >= r && Math.abs(row[c]) > 1e-10);
    if (pivot < 0) continue;
    [x[r], x[pivot]] = [x[pivot], x[r]];
    for (let i = r + 1; i < x.length; i++) {
      const f = x[i][c] / x[r][c];
      x[i] = x[i].map((v, j) => v - f * x[r][j]);
    }
    r++;
  }
  return r;
}

function countFit(counts, metadata, contrast, reference = 'standard') {
  assert.equal(new Set(counts.map(r => r.id)).size, counts.length);
  assert.deepEqual(counts.map(r => r.id), metadata.map(r => r.id), 'sample order');
  assert.equal(reference, contrast.reference, 'reference metadata');
  const x = metadata.map(r => [1, +(r.arm === contrast.comparison), r.block]);
  assert.ok(metadata.every(r => [reference, contrast.comparison].includes(r.arm) && [0, 1].includes(r.block)));
  assert.equal(rank(x), 3, 'aliased design');
  for (const block of [0, 1]) {
    assert.deepEqual(metadata.filter(r => r.block === block).map(r => r.arm).sort(), ['new', 'standard']);
  }
  assert.ok(counts.every(r => Number.isInteger(r.value) && r.value > 0));
  const totals = [0, 0];
  counts.forEach((r, i) => { totals[x[i][1]] += r.value; });
  const [standard, comparison] = totals;
  const effect = Math.log(comparison / standard);
  const variance = 1 / comparison + 1 / standard;
  return { adjusted: { ...contrast, effect }, shrunk: { ...contrast, effect: effect * 0.25 / (0.25 + variance) } };
}

function reconcileContrast(contrast, ...rows) {
  for (const { id, comparison, reference, effect } of rows) {
    assert.deepEqual({ id, comparison, reference }, contrast, 'contrast direction or ID');
    assert.ok(Number.isFinite(effect));
  }
}

test('balanced block Poisson count handoff rejects reordering, aliasing, and contrast drift', () => {
  const counts = [10, 20, 15, 30].map((value, i) => ({ id: `library-week-${i}`, value }));
  const metadata = counts.map(({ id }, i) => ({ id, arm: i % 2 ? 'new' : 'standard', block: Math.floor(i / 2) }));
  const contrast = { id: 'new-minus-standard', comparison: 'new', reference: 'standard' };
  assert.throws(() => countFit(counts, metadata.slice().reverse(), contrast), /sample order/);
  assert.throws(() => countFit(counts, metadata, contrast, 'new'), /reference metadata/);
  assert.throws(() => countFit(counts, metadata.map((r, i) => ({ ...r, block: i % 2 })), contrast), /aliased/);
  const { adjusted, shrunk } = countFit(counts, metadata, contrast);
  reconcileContrast(contrast, adjusted, shrunk);
  near(adjusted.effect, Math.log(2));
  near(shrunk.effect, Math.log(2) * 25 / 31);
  assert.throws(() => reconcileContrast(contrast, adjusted, { ...shrunk, id: 'different' }), /contrast/);
  assert.throws(() => reconcileContrast(contrast, adjusted, { ...shrunk, reference: 'new', comparison: 'standard' }), /contrast/);
});

function line(x, y) {
  const xc = center(x);
  assert.ok(squares(xc) > 0);
  const slope = dot(xc, center(y)) / squares(xc);
  const intercept = mean(y) - slope * mean(x);
  return { slope, intercept, rss: squares(y.map((v, i) => v - intercept - slope * x[i])) };
}

function schoolFit(schools) {
  const n = schools[0].x.length;
  assert.ok(schools.every(s => s.x.length === n && s.y.length === n));
  const within = line(schools.flatMap(s => center(s.x)), schools.flatMap(s => center(s.y)));
  const between = line(schools.map(s => mean(s.x)), schools.map(s => mean(s.y)));
  const residualVariance = within.rss / (schools.length * (n - 1) - 1);
  const raw = between.rss / (schools.length - 2) - residualVariance / n;
  const schoolVariance = Math.max(0, raw);
  return { within: within.slope, between: between.slope, residualVariance, schoolVariance,
    icc: schoolVariance + residualVariance > 0 ? schoolVariance / (schoolVariance + residualVariance) : null,
    singular: raw <= 0 };
}

test('school centering separates slopes and flags the variance boundary', () => {
  const schools = withOffset => [2, 3, 4].map((xMean, i) => ({
    x: [-1, 0, 1].map(v => xMean + v),
    y: [-1, 0, 1].map((v, j) => 12 + 3 * (xMean - 3) + 2 * v + [1, -2, 1][j] + (withOffset ? [1, -2, 1][i] : 0))
  }));
  const fit = schoolFit(schools(true));
  assert.equal(fit.within, 2);
  assert.equal(fit.between, 3);
  near(fit.residualVariance, 18 / 5);
  near(fit.schoolVariance, 24 / 5);
  near(fit.icc, 4 / 7);
  assert.equal(fit.singular, false);
  const boundary = schoolFit(schools(false));
  assert.equal(boundary.schoolVariance, 0);
  assert.equal(boundary.icc, 0);
  assert.equal(boundary.singular, true);
});

function pcaTwoColumns(rows, names) {
  const columns = names.map((name, index) => {
    const data = rows.map(row => row[index]);
    return { name, mean: mean(data), sd: Math.sqrt(squares(center(data)) / (data.length - 1)), data };
  });
  const active = columns.filter(c => c.sd > 0);
  assert.equal(active.length, 2);
  const z = active.map(c => c.data.map(x => (x - c.mean) / c.sd));
  const [a, b, d] = [dot(z[0], z[0]), dot(z[0], z[1]), dot(z[1], z[1])].map(v => v / (rows.length - 1));
  const radius = Math.hypot(a - d, 2 * b);
  const eigenvalues = [(a + d + radius) / 2, (a + d - radius) / 2];
  const theta = Math.atan2(2 * b, a - d) / 2;
  const loading = [Math.cos(theta), Math.sin(theta)];
  const scores = rows.map((_, i) => dot(loading, z.map(col => col[i])));
  return { columns: columns.map(({ name, mean, sd }) => ({ name, mean, sd, excluded: sd === 0 })),
    loading, eigenvalues, explainedShare: eigenvalues.map(v => v / sum(eigenvalues)), scores, z };
}

test('rank-one standardized transform reproduces scores and loadings up to joint sign', () => {
  const r = pcaTwoColumns([[1, 6, 8], [2, 4, 8], [3, 2, 8]], ['practice', 'minutes', 'room-capacity']);
  assert.deepEqual(r.columns, [{ name: 'practice', mean: 2, sd: 1, excluded: false },
    { name: 'minutes', mean: 4, sd: 2, excluded: false }, { name: 'room-capacity', mean: 8, sd: 0, excluded: true }]);
  assert.equal(r.eigenvalues.filter(v => v > 1e-10).length, 1);
  near(r.eigenvalues[0], 2);
  near(r.eigenvalues[1], 0);
  near(r.explainedShare[0], 1);
  near(r.explainedShare[1], 0);
  const sign = Math.sign(r.loading[0]);
  r.loading.forEach((v, i) => near(sign * v, [1, -1][i] / Math.sqrt(2)));
  r.scores.forEach((v, i) => near(sign * v, [-Math.sqrt(2), 0, Math.sqrt(2)][i]));
  r.z.forEach((col, j) => col.forEach((v, i) => near(r.scores[i] * r.loading[j], v)));
});

function staggered(panel, target, cells, proposedComparatorIds) {
  const early = panel.find(c => c.id === 'early');
  assert.ok(cells.every(c => c.eventTime === c.period - early.adoption), 'invalid event time');
  const comparators = panel.filter(c => c !== early && (c.adoption === null || c.adoption > target));
  assert.deepEqual(proposedComparatorIds, comparators.map(c => c.id), 'invalid comparison');
  if (!comparators.length) return { estimate: null, preGap: null, wording: 'descriptive only', blocker: 'no untreated comparison' };
  const change = (c, t, ref) => c.points[t] - c.points[ref];
  const preGap = change(early, 1, 0) - mean(comparators.map(c => change(c, 1, 0)));
  const estimate = change(early, target, 1) - mean(comparators.map(c => change(c, target, 1)));
  return { estimate, preGap, wording: 'descriptive only', blocker: preGap !== 0 ? 'pre-period divergence' : null };
}

function cutoff(scores, bandwidths, sorting) {
  const windows = bandwidths.map(bandwidth => {
    const sides = [scores.filter(x => x < 0 && x >= -bandwidth), scores.filter(x => x >= 0 && x <= bandwidth)];
    const fits = sides.map((xs, side) => new Set(xs).size < 2 ? null : line(xs, xs.map(x => x + [10, 16][side])));
    return { counts: sides.map(xs => xs.length), jump: fits.some(f => f === null) ? null : fits[1].intercept - fits[0].intercept };
  });
  return { windows, blocker: sorting ? 'sorting evidence' : windows.some(w => w.jump === null) ? 'insufficient bandwidth support' : null, wording: 'descriptive only' };
}

const identification = {
  staggered, cutoff,
  instrument(z, x, y, directPath) {
    const f = line(z, x);
    const a = line(z, y);
    const zss = squares(center(z));
    const df = z.length - 2;
    const firstStageSE = Math.sqrt(f.rss / (df * zss));
    // For this four-row fixture use the exact form of the two-sided df=2 t quantile.
    assert.equal(df, 2);
    const criticalSq = 2 * 0.95 ** 2 / (1 - 0.95 ** 2);
    const residuals = (fit, values) => values.map((v, i) => v - fit.intercept - fit.slope * z[i]);
    const cross = dot(residuals(a, y), residuals(f, x));
    // Invert z-slope t² <= criticalSq in the transformed response y - beta*x.
    const A = df * zss * f.slope ** 2 - criticalSq * f.rss;
    const B = -2 * df * zss * a.slope * f.slope + 2 * criticalSq * cross;
    const C = df * zss * a.slope ** 2 - criticalSq * a.rss;
    const discriminant = B ** 2 - 4 * A * C;
    assert.ok(A < 0 && discriminant > 0, 'toy inversion expects two unbounded tails');
    const bounds = [-1, 1].map(sign => (-B + sign * Math.sqrt(discriminant)) / (2 * A)).sort((l, r) => l - r);
    return { firstStage: f.slope, firstStageSE, confidenceSet: [[null, bounds[0]], [bounds[1], null]],
      blocker: directPath ? 'exclusion unresolved' : null, wording: 'descriptive only' };
  }
};

test('design router rejects timing, pre-period, and cutoff faults separately', () => {
  const prior = readFileSync(new URL('../../../skills/research-statistical-analysis/assets/design-specific-causal-blockers.md', import.meta.url), 'utf8');
  const data = JSON.parse(prior.match(/```design-specific-causal-blockers-v1\r?\n([\s\S]*?)\r?\n```/)[1]);
  const run = (design, ...args) => identification[design](...args);
  const cells = [{ period: 3, eventTime: 1 }, { period: 4, eventTime: 2 }];
  assert.throws(() => run('staggered', data.panel, 4, [{ period: 4, eventTime: 1 }], ['never']), /event time/);
  assert.throws(() => run('staggered', data.panel, 4, cells, ['late']), /comparison/);
  assert.equal(run('staggered', data.panel, 3, cells, ['late', 'never']).estimate, 6);
  assert.deepEqual(run('staggered', data.panel.slice(0, 2), 4, cells, []), { estimate: null, preGap: null, blocker: 'no untreated comparison', wording: 'descriptive only' });
  assert.deepEqual(run('staggered', data.panel, 4, cells, ['never']), { estimate: 6, preGap: 0, blocker: null, wording: 'descriptive only' });
  const divergent = data.panel.map(c => c.id === 'early' ? { ...c, points: [data.divergentEarlyPeriod0, ...c.points.slice(1)] } : c);
  assert.deepEqual(run('staggered', divergent, 4, cells, ['never']), { estimate: 6, preGap: 4, blocker: 'pre-period divergence', wording: 'descriptive only' });
  assert.deepEqual(run('cutoff', data.cutoffScores, [1, 4], false), { windows: [{ counts: [1, 1], jump: null }, { counts: [4, 4], jump: 6 }], blocker: 'insufficient bandwidth support', wording: 'descriptive only' });
  assert.deepEqual(run('cutoff', data.sortedCutoffScores, [4], true), { windows: [{ counts: [2, 6], jump: 6 }], blocker: 'sorting evidence', wording: 'descriptive only' });
});

test('weak instrument reports the complete conditional confidence set, not a causal interval', () => {
  const z = [-1, -1, 1, 1];
  const x = z.map((v, i) => 0.1 * v + [-1, 1, -1, 1][i]);
  const y = z.map((v, i) => 4 * v + [-1, 1, 1, -1][i]);
  const r = identification.instrument(z, x, y, true);
  near(r.firstStage, 0.1);
  near(r.firstStageSE, Math.sqrt(0.5));
  assert.ok((r.firstStage / r.firstStageSE) ** 2 < 1);
  const [[lower, left], [right, upper]] = r.confidenceSet;
  assert.equal(lower, null);
  assert.equal(upper, null);
  assert.ok(left < 0 && right > 0);
  const t2Reference = beta => 2 * (4 - 0.1 * beta) ** 2 / (1 + beta ** 2);
  const t2Critical = 18.51282051282051;
  near(t2Reference(left), t2Critical);
  near(t2Reference(right), t2Critical);
  assert.ok(t2Reference(0) > t2Critical && t2Reference(-10) < t2Critical && t2Reference(10) < t2Critical);
  assert.equal(r.blocker, 'exclusion unresolved');
  assert.equal(r.wording, 'descriptive only');
});
