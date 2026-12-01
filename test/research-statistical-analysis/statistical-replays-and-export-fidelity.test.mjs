import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const total = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => total(xs) / xs.length;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

function normalize(estimate, factor, fx, target) {
  assert.equal(factor.from, estimate.year);
  assert.equal(factor.to, target.year);
  assert.equal(fx.from, estimate.currency);
  assert.equal(fx.to, target.currency);
  assert.equal(fx.year, target.year);
  const rebased = estimate.amount * factor.multiplier;
  return { estimate, factor, fx, rebased, amount: rebased * fx.multiplier };
}

test('price year and currency align but unbridgeable overlapping scopes do not', () => {
  const target = { currency: 'N', year: 2025 };
  const inputs = [
    { amount: 100, currency: 'S', year: 2020, segments: ['reading', 'drawing'] },
    { amount: 200, currency: 'N', year: 2023, segments: ['drawing', 'music'] },
  ]; // all amounts in fictional thousands; no segment-level breakdown
  const firstFactor = { from: 2020, to: 2025, multiplier: 1.25 };
  const firstFx = { from: 'S', to: 'N', year: 2025, multiplier: 2 };
  const records = [
    normalize(inputs[0], firstFactor, firstFx, target),
    normalize(inputs[1], { from: 2023, to: 2025, multiplier: 1.125 },
      { from: 'N', to: 'N', year: 2025, multiplier: 1 }, target),
  ];
  assert.deepEqual(records.map(r => [r.estimate.amount, r.rebased, r.amount]), [[100, 125, 250], [200, 225, 225]]);
  assert.throws(() => normalize(inputs[0], firstFactor, { ...firstFx, from: 'N', to: 'S' }, target));
  const [a, b] = inputs.map(r => r.segments);
  const overlap = a.filter(segment => b.includes(segment));
  const comparable = a.length === b.length && overlap.length === a.length;
  assert.deepEqual({ overlap, status: comparable ? 'comparable' : 'incomparable', gap: comparable ? records[0].amount - records[1].amount : null },
    { overlap: ['drawing'], status: 'incomparable', gap: null });
});

function midranks(xs) {
  return xs.map(x => 1 + xs.filter(y => y < x).length + (xs.filter(y => y === x).length - 1) / 2);
}

function subsetSums(xs, size, start = 0, subtotal = 0) {
  if (size === 0) return [subtotal];
  const result = [];
  for (let i = start; i <= xs.length - size; i++) result.push(...subsetSums(xs, size - 1, i + 1, subtotal + xs[i]));
  return result;
}

function rankSum(x, y) {
  const ranks = midranks([...x, ...y]);
  const observed = total(ranks.slice(0, x.length));
  const center = x.length * mean(ranks);
  const nullSums = subsetSums(ranks, x.length);
  const tail = nullSums.filter(s => Math.abs(s - center) >= Math.abs(observed - center)).length;
  const u = observed - x.length * (x.length + 1) / 2;
  return { method: 'Mann–Whitney U', u, effect: 2 * u / (x.length * y.length) - 1, tail, assignments: nullSums.length };
}

function signedRank(differences) {
  const nonzero = differences.filter(d => d !== 0);
  const ranks = midranks(nonzero.map(Math.abs));
  const w = total(ranks.filter((_, i) => nonzero[i] > 0));
  const all = ranks.reduce((sums, r) => [...sums, ...sums.map(s => s + r)], [0]);
  return { method: 'Wilcoxon signed rank', w, effect: (2 * w - total(ranks)) / total(ranks),
    tail: all.filter(s => Math.abs(2 * s - total(ranks)) >= Math.abs(2 * w - total(ranks))).length, assignments: all.length };
}

function holm(rows) {
  const sorted = [...rows].sort((a, b) => a.raw - b.raw);
  let floor = 0;
  return sorted.map((row, i) => {
    floor = Math.max(floor, Math.min(1, (sorted.length - i) * row.raw));
    return { ...row, adjusted: floor };
  });
}

test('three rank designs reproduce hand-enumerated references and the declared family', () => {
  // Six allocations of labeled observations; four are at least as extreme despite ties.
  assert.deepEqual(rankSum([1, 2], [2, 3]), { method: 'Mann–Whitney U', u: 0.5, effect: -0.75, tail: 4, assignments: 6 });
  // Eight sign assignments on ranks (1, 2.5, 2.5); extreme sums are 0, 1, 5, 6.
  assert.deepEqual(signedRank([-1, 2, 2, 0]), { method: 'Wilcoxon signed rank', w: 5, effect: 2 / 3, tail: 4, assignments: 8 });
  const groups = { A: [1, 2, 3, 4], B: [5, 6, 7, 8], C: [9, 10, 11, 12] };
  const pooled = Object.values(groups).flat();
  const ranks = midranks(pooled);
  assert.equal(new Set(ranks).size, pooled.length);
  const h = 12 / (ranks.length * (ranks.length + 1)) * total([0, 4, 8].map(i => 4 * (mean(ranks.slice(i, i + 4)) - mean(ranks)) ** 2));
  near(h, 128 / 13); // Kruskal–Wallis for rank means 2.5, 6.5, 10.5
  const family = [['A', 'B'], ['A', 'C'], ['B', 'C']];
  const comparisons = holm(family.map(([a, b]) => {
    const { effect, tail, assignments } = rankSum(groups[a], groups[b]);
    return { pair: `${a}:${b}`, effect, raw: tail / assignments };
  }));
  assert.deepEqual(comparisons.map(r => r.pair), ['A:B', 'A:C', 'B:C']);
  for (const result of comparisons) {
    assert.equal(result.effect, -1);
    near(result.raw, 2 / 70); // only the two fully separated allocations out of C(8,4)
    near(result.adjusted, 3 / 35); // three equal p-values: Holm's monotone max
  }
});

function scoreForecast(series, windows, horizon, quantiles) {
  const errors = [], hits = [];
  assert.ok(horizon > 0 && Number.isInteger(horizon));
  assert.ok(0 < quantiles[0] && quantiles[0] < quantiles[1] && quantiles[1] < 1);
  let lastOrigin = -1;
  for (const w of windows) {
    assert.ok(w.origin > lastOrigin, 'origins must be ordered');
    lastOrigin = w.origin;
    assert.equal(w.target, w.origin + horizon);
    assert.ok(w.target < series.length);
    assert.deepEqual(w.train, Array.from({ length: w.origin + 1 }, (_, i) => i), 'nonchronological training');
    assert.ok(w.features.every(f => f.availableAt <= w.origin), 'feature unavailable at origin');
    assert.ok(w.lower <= w.upper, 'crossed quantiles');
    const observed = series[w.target];
    errors.push(Math.abs(series[w.origin] - observed));
    hits.push(Number(w.lower <= observed && observed <= w.upper));
  }
  return { baselineMAE: mean(errors), hits: total(hits), heldOut: hits.length, observed: mean(hits), nominal: quantiles[1] - quantiles[0] };
}

test('ordered forecasts reject leakage, shuffling and crossing; coverage is held-out', () => {
  const series = [10, 12, 11, 13, 15];
  const first = { origin: 1, target: 2, train: [0, 1], features: [{ target: 2, availableAt: 0 }], lower: 10, upper: 12 };
  const second = { origin: 3, target: 4, train: [0, 1, 2, 3], features: [], lower: 10, upper: 14 };
  const run = windows => scoreForecast(series, windows, 1, [0.1, 0.9]);
  assert.deepEqual(run([first, second]), { baselineMAE: 1.5, hits: 1, heldOut: 2, observed: 0.5, nominal: 0.8 });
  assert.throws(() => run([{ ...first, features: [{ target: 2, availableAt: 2 }] }]), /unavailable/);
  assert.throws(() => run([{ ...first, train: [0, 2] }]), /nonchronological/);
  assert.throws(() => run([{ ...first, train: [1, 0] }]), /nonchronological/);
  assert.throws(() => run([second, first]), /ordered/);
  assert.throws(() => run([{ ...first, lower: 13 }]), /crossed/);
});

const adjacentProducts = xs => total(xs.slice(1).map((x, i) => x * xs[i]));
function simpleFit(id, rows, predictor, covariance = 'independent') {
  const xs = rows.map(r => r[predictor]);
  const ys = rows.map(r => r.y);
  const base = { id, rowIds: rows.map(r => r.id), specification: `y ~ 1 + ${predictor}`, family: 'Gaussian linear', covariance };
  const dx = xs.map(x => x - mean(xs));
  const sxx = total(dx.map(d => d ** 2));
  // Fixed fixture guard, relative to the raw design norm, not a general condition estimator.
  if (sxx <= 1e-12 * Math.max(1, total(xs.map(x => x ** 2)))) return { ...base, diagnostic: 'ill-conditioned', effect: null };
  const beta = total(dx.map((x, i) => x * ys[i])) / sxx;
  const intercept = mean(ys) - beta * mean(xs);
  const residuals = xs.map((x, i) => ys[i] - intercept - beta * x);
  const sse = total(residuals.map(r => r ** 2));
  const mse = sse / (xs.length - 2);
  const scores = dx.map((x, i) => x * residuals[i]);
  const se = covariance === 'HAC-lag-1' ? Math.sqrt(total(scores.map(s => s ** 2)) + adjacentProducts(scores)) / sxx : Math.sqrt(mse / sxx);
  const cooks = residuals.map((r, i) => {
    const h = 1 / xs.length + dx[i] ** 2 / sxx;
    return { id: rows[i].id, value: r ** 2 / (2 * mse) * h / (1 - h) ** 2 };
  });
  return { ...base, effect: { beta, se, interval: [beta - 1.96 * se, beta + 1.96 * se], scale: 'points per unit' },
    lagOne: adjacentProducts(residuals) / sse, cooks };
}

function countFit(id, ys) {
  const rate = mean(ys);
  const dispersion = total(ys.map(y => (y - rate) ** 2 / rate)) / (ys.length - 1);
  const logRate = Math.log(rate);
  const se = Math.sqrt(dispersion / total(ys));
  const logInterval = [logRate - 1.96 * se, logRate + 1.96 * se];
  return { id, workingFamily: 'Poisson', family: dispersion > 1 ? 'quasi-Poisson' : 'Poisson', dispersion, logRate, se,
    logInterval, rateInterval: logInterval.map(Math.exp) };
}

const fingerprint = fit => createHash('sha256').update(JSON.stringify(fit)).digest('hex');
function renderValues(fit) {
  assert.ok(fit.effect, 'no export from blocked fit');
  const { beta, se, interval, scale } = fit.effect;
  return { fitId: fit.id, fitFingerprint: fingerprint(fit), beta, se, interval, scale };
}
function checkFresh(figure, fit) {
  assert.equal(figure.fitFingerprint, fingerprint(fit), 'stale figure data');
}

test('fit-specific diagnostics preserve uncertainty and block incomparable or stale exports', () => {
  const rows = [-2, -1, 0, 1, 2, 8].map((x, i) => ({ id: `s${i}`, x, alt: x ** 2, y: i === 5 ? 20 : x + 2 }));
  const fit = simpleFit('class-linear-v1', rows, 'x');
  near(fit.effect.beta, 39 / 19);
  assert.ok(fit.cooks.at(-1).value > 1);
  assert.equal([...fit.cooks].sort((a, b) => b.value - a.value)[0].id, 's5');
  const singular = simpleFit('class-singular', rows.map((r, i) => ({ ...r, x: 1 + i * 1e-14 })), 'x');
  assert.equal(singular.diagnostic, 'ill-conditioned');
  assert.throws(() => renderValues(singular), /blocked/);

  // Apply the existing binary separation rule to a two-level predictor positive case and mixed negative control.
  const binaryFit = outcomes => {
    const byLevel = [[outcomes[0], outcomes[1]], [outcomes[2], outcomes[3]]];
    const separated = byLevel.every(group => new Set(group).size === 1) && byLevel[0][0] !== byLevel[1][0];
    return { id: 'class-logit', family: 'binomial-logit', diagnostic: separated ? 'complete separation' : 'not separated', export: !separated };
  };
  assert.deepEqual(binaryFit([0, 0, 1, 1]), { id: 'class-logit', family: 'binomial-logit', diagnostic: 'complete separation', export: false });
  assert.equal(binaryFit([0, 1, 0, 1]).diagnostic, 'not separated');

  const count = countFit('library-count', [1, 1, 9, 9]);
  assert.equal(count.family, 'quasi-Poisson');
  near(count.dispersion, 64 / 15);
  near(count.se, Math.sqrt(16 / 75));
  near(Math.exp(count.logRate), 5);
  near(count.rateInterval[0], 5 * Math.exp(-1.96 * Math.sqrt(16 / 75)));
  near(count.rateInterval[1], 5 * Math.exp(1.96 * Math.sqrt(16 / 75)));

  const ordered = [-1, 1, -2, 2, -3, 3, -4, 4].map((x, i) => ({ id: `t${i}`, x, y: 10 + 2 * x + (i < 4 ? 2 : -2) }));
  const nominal = simpleFit('series-ols', ordered, 'x');
  const revised = simpleFit('series-hac', ordered, 'x', 'HAC-lag-1');
  near(nominal.lagOne, 20 / 32);
  assert.ok(nominal.lagOne > 0.5);
  near(nominal.effect.beta, revised.effect.beta);
  near(nominal.effect.se, Math.sqrt(32 / 360));
  near(revised.effect.se, Math.sqrt(88) / 60);
  assert.notEqual(fingerprint(nominal), fingerprint(revised));

  // A planned nested expansion adds alt; s2 has no eligible alt value.
  const nestedRows = rows.map(r => r.id === 's2' ? { ...r, alt: null } : r).filter(r => r.alt !== null);
  const nested = { id: 'class-linear-plus-alt', specification: 'y ~ 1 + x + alt', rowIds: nestedRows.map(r => r.id) };
  const comparison = (a, b) => ({ ids: [a.id, b.id], allowed: [...a.rowIds].sort().join(',') === [...b.rowIds].sort().join(',') });
  assert.deepEqual(comparison(fit, nested), { ids: ['class-linear-v1', 'class-linear-plus-alt'], allowed: false });
  assert.equal(comparison(fit, { ...nested, rowIds: [...fit.rowIds].reverse() }).allowed, true);
  const table = { ...renderValues(fit), format: 'table-row' };
  const figure = { ...renderValues(fit), mark: 'interval' };
  const { format, ...tableValues } = table;
  const { mark, ...figureValues } = figure;
  assert.deepEqual(tableValues, figureValues);
  const revisedSpec = simpleFit('class-linear-v2', rows, 'alt');
  assert.throws(() => checkFresh(figure, revisedSpec), /stale/);
  const fresh = { ...renderValues(revisedSpec), mark };
  checkFresh(fresh, revisedSpec);
  near(fresh.beta, revisedSpec.effect.beta);
  near(fresh.se, revisedSpec.effect.se);
});

function align(rows, metadata) {
  const byId = new Map(metadata.map(r => [r.id, r]));
  const ids = new Set(rows.map(r => r.id));
  assert.equal(ids.size, rows.length, 'duplicate observation');
  assert.equal(byId.size, metadata.length, 'duplicate metadata');
  assert.ok(ids.size === byId.size && rows.every(r => byId.has(r.id)), 'metadata IDs differ');
  return rows.map(r => ({ ...r, room: byId.get(r.id).room }));
}

function partitionDisagreement(ids, a, b) {
  assert.ok(ids.every(id => Object.hasOwn(a.labels, id) && Object.hasOwn(b.labels, id)));
  let pairs = 0, changes = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    pairs++;
    changes += Number((a.labels[ids[i]] === a.labels[ids[j]]) !== (b.labels[ids[i]] === b.labels[ids[j]]));
  }
  return changes / pairs;
}

test('embedding receipts align shuffled metadata; unstable co-membership survives label renaming', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const points = [[0, 0], [0, 1], [10, 10], [9, 10]].map(([x, y], i) => ({ id: ids[i], x, y }));
  const shuffled = [{ id: 'd', room: 2 }, { id: 'b', room: 1 }, { id: 'c', room: 2 }, { id: 'a', room: 1 }];
  assert.deepEqual(align(points, shuffled).map(r => r.room), [1, 1, 2, 2]);
  assert.throws(() => align(points, shuffled.slice(1)), /IDs differ/);
  const receipt = (seed, neighbors, splits) => ({ method: 'fictional embedding receipt', preprocessing: 'raw toy points',
    partitionRule: 'recorded two memberships', seed, neighbors, labels: Object.fromEntries(ids.map((id, i) => [id, splits[i]])) });
  const reference = receipt(19, 2, [0, 0, 1, 1]);
  const seedOnly = receipt(20, 2, [8, 8, 3, 3]);
  const neighborhoodOnly = receipt(19, 3, [2, 3, 2, 3]);
  assert.equal(partitionDisagreement(ids, reference, seedOnly), 0);
  near(partitionDisagreement(ids, reference, neighborhoodOnly), 4 / 6);
  assert.ok(partitionDisagreement(ids, reference, neighborhoodOnly) > 0.25);
});

function attainedJourneyStages(events, cutoff) {
  const unique = new Map();
  for (const event of events) {
    if (unique.has(event[0])) assert.deepEqual(event, unique.get(event[0]), 'conflicting event replay');
    unique.set(event[0], event);
  }
  const stages = new Map();
  for (const [, journey, at, stage] of [...unique.values()].sort((a, b) => a[2] - b[2])) {
    if (at > cutoff) continue;
    if (!stages.has(journey)) stages.set(journey, {});
    const s = stages.get(journey);
    if (stage === 'visit' || (stage === 'start' && s.visit < at) ||
      (['complete', 'withdraw'].includes(stage) && s.start < at && s.complete === undefined && s.withdraw === undefined)) {
      s[stage] ??= at;
    }
  }
  return stages;
}

function reconcileEvents(events, incomplete, cutoff) {
  const stages = attainedJourneyStages(events, cutoff);
  const starts = [...stages.values()].filter(s => s.start !== undefined).length;
  const results = { visited: [...stages.values()].filter(s => s.visit !== undefined).length, starts,
    completed: 0, abandoned: 0, incomplete: 0, coveredUnfinished: 0 };
  for (const [id, s] of stages) if (s.start !== undefined) {
    if (s.complete !== undefined) results.completed++;
    else if (s.withdraw !== undefined) results.abandoned++;
    else if (incomplete.has(id)) results.incomplete++;
    else results.coveredUnfinished++;
  }
  return results;
}

const onboardingEvents = () => [
  ['3', 'a', 3, 'complete'], ['2', 'a', 2, 'start'], ['2', 'a', 2, 'start'], ['1', 'a', 1, 'visit'],
  ['6', 'b', 4, 'withdraw'], ['4', 'b', 1, 'visit'], ['5', 'b', 2, 'start'],
  ['8', 'c', 2, 'start'], ['7', 'c', 1, 'visit'], ['9', 'd', 1, 'visit'],
  ['12', 'e', 4, 'start'], ['10', 'e', 1, 'visit'], ['11', 'e', 2, 'complete'], ['13', 'e', 8, 'complete'],
];

test('onboarding replay keeps explicit abandonment separate from incomplete observation', () => {
  const events = onboardingEvents();
  const replay = rows => reconcileEvents(rows, new Set(['c']), 5);
  const expected = { visited: 5, starts: 4, completed: 1, abandoned: 1, incomplete: 1, coveredUnfinished: 1 };
  assert.deepEqual(replay(events), expected);
  assert.deepEqual(replay([...events].reverse()), expected);
  assert.throws(() => replay([...events, ['2', 'a', 3, 'start']]), /conflicting/);
});

// These exports use a deliberately restricted CSV grammar (no quoted cells).
const coefficientColumns = ['fitId', 'fitFingerprint', 'eligibleIds', 'term', 'scale', 'intervalMethod', 'estimate', 'se', 'lower', 'upper'];
const fixtureInterval = 'normal-1.96-fixture';
const exportBinding = fit => ({ fitId: fit.id, fitFingerprint: fingerprint(fit), eligibleIds: fit.rowIds.join('|') });
const coefficientRow = (fit, term, scale, estimate, se, [lower, upper], intervalMethod = fixtureInterval) => ({
  ...exportBinding(fit), term, scale, intervalMethod, estimate, se, lower, upper,
});
function coefficientCsv(rows) {
  assert.ok(rows.every(row => coefficientColumns.every(key => /^[^,\r\n"]+$/.test(String(row[key])) && row[key] != null)));
  return [coefficientColumns.join(','), ...rows.map(row => coefficientColumns.map(key => row[key]).join(',')), ''].join('\n');
}

function readCoefficientCsv(csv) {
  const [header, ...lines] = csv.trimEnd().split('\n');
  assert.equal(header, coefficientColumns.join(','));
  return lines.map(line => {
    const cells = line.split(',');
    assert.equal(cells.length, coefficientColumns.length);
    assert.ok(cells.every(cell => /^[^,\r\n"]+$/.test(cell)));
    return Object.fromEntries(coefficientColumns.map((key, i) => [key, i < 6 ? cells[i] : Number(cells[i])]));
  });
}

function checkCoefficientRows(csv, fit, expected) {
  const rows = readCoefficientCsv(csv);
  assert.equal(rows.length, expected.length);
  for (const [i, row] of rows.entries()) {
    const { term, scale, estimate, se, lower, upper, intervalMethod = fixtureInterval } = expected[i];
    assert.equal(row.fitId, fit.id, 'fit ID');
    assert.equal(row.fitFingerprint, fingerprint(fit), 'fit fingerprint');
    assert.equal(row.eligibleIds, fit.rowIds.join('|'), 'eligible IDs');
    assert.equal(row.term, term, 'coefficient term');
    assert.equal(row.scale, scale, 'coefficient scale');
    assert.equal(row.intervalMethod, intervalMethod, 'interval convention');
    for (const [key, value] of Object.entries({ estimate, se, lower, upper })) {
      assert.ok(Math.abs(row[key] - value) < 1e-10, `${term} ${scale} ${key}: ${row[key]} != ${value}`);
    }
  }
  return rows;
}

function fixtureExportDirectory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'analysis-07-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function exportReadback(dir, name, content) {
  const path = join(dir, name);
  writeFileSync(path, content, 'utf8');
  return readFileSync(path, 'utf8');
}

const normalBounds = (estimate, se) => [estimate - 1.96 * se, estimate + 1.96 * se];

test('positive counts retain dispersion and reconcile exported log-rate and rate intervals', t => {
  const dir = fixtureExportDirectory(t);
  const freezeCount = (id, counts) => {
    const fit = countFit(id, counts);
    return Object.freeze({ ...fit, rowIds: Object.freeze(['c1', 'c2', 'c3', 'c4']), exposure: 1,
      counts: Object.freeze([...counts]), logInterval: Object.freeze(fit.logInterval), rateInterval: Object.freeze(fit.rateInterval),
      diagnostic: fit.family === 'quasi-Poisson' ? 'excess dispersion' : 'no excess dispersion',
      uncertaintyMethod: 'Pearson-dispersion log-rate SE; delta-method rate SE; exponentiated log-rate bounds',
    });
  };
  const fit = freezeCount('library-count-export', [1, 1, 9, 9]);
  const diagnostic = JSON.parse(exportReadback(dir, 'count-fit.json', JSON.stringify(fit)));
  assert.deepEqual(diagnostic, fit);
  assert.deepEqual(diagnostic.rowIds, ['c1', 'c2', 'c3', 'c4']);
  assert.equal(diagnostic.exposure, 1);
  assert.equal(diagnostic.workingFamily, 'Poisson');
  assert.equal(diagnostic.family, 'quasi-Poisson');
  assert.equal(diagnostic.diagnostic, 'excess dispersion');
  near(diagnostic.dispersion, 64 / 15);
  const rate = Math.exp(fit.logRate);
  const rows = [coefficientRow(fit, 'intercept', 'log-rate', fit.logRate, fit.se, fit.logInterval),
    coefficientRow(fit, 'intercept', 'rate', rate, rate * fit.se, fit.rateInterval, 'exp-log-rate-bounds')];
  const se = Math.sqrt(16 / 75);
  const expected = [
    { term: 'intercept', scale: 'log-rate', estimate: Math.log(5), se, lower: Math.log(5) - 1.96 * se, upper: Math.log(5) + 1.96 * se },
    { term: 'intercept', scale: 'rate', intervalMethod: 'exp-log-rate-bounds', estimate: 5, se: 5 * se,
      lower: 5 * Math.exp(-1.96 * se), upper: 5 * Math.exp(1.96 * se) },
  ];
  const check = csv => checkCoefficientRows(csv, diagnostic, expected);
  const [logRow, rateRow] = check(exportReadback(dir, 'count-coefficients.csv', coefficientCsv(rows)));
  assert.throws(() => check(coefficientCsv([logRow, { ...rateRow, lower: logRow.lower }])), /rate lower/);
  assert.throws(() => check(coefficientCsv([logRow, { ...rateRow, scale: 'log-rate' }])), /coefficient scale/);

  const control = freezeCount('library-count-no-excess', [4, 5, 5, 6]);
  assert.equal(control.exposure, diagnostic.exposure);
  near(control.logRate, Math.log(5));
  near(control.dispersion, 2 / 15);
  assert.equal(control.workingFamily, 'Poisson');
  assert.equal(control.family, control.workingFamily);
  assert.equal(control.diagnostic, 'no excess dispersion');
});

// Centered normal equations for the two-predictor, full-rank toy design only.
function fitNestedExpansion(id, rows) {
  const eligible = rows.filter(row => row.alt !== null);
  const center = key => {
    const values = eligible.map(row => row[key]);
    const average = mean(values);
    return values.map(value => value - average);
  };
  const dot = (a, b) => total(a.map((value, i) => value * b[i]));
  const x = center('x'), alt = center('alt'), y = center('y');
  const xx = dot(x, x), aa = dot(alt, alt), xa = dot(x, alt);
  const xy = dot(x, y), ay = dot(alt, y), determinant = xx * aa - xa ** 2;
  const residualDf = eligible.length - 3;
  assert.ok(determinant > 0 && residualDf > 0);
  const betaX = (aa * xy - xa * ay) / determinant;
  const betaAlt = (xx * ay - xa * xy) / determinant;
  const intercept = mean(eligible.map(row => row.y - betaX * row.x - betaAlt * row.alt));
  const mse = total(eligible.map(row => (row.y - intercept - betaX * row.x - betaAlt * row.alt) ** 2)) / residualDf;
  // Both predictors in this fixture have mean zero, so intercept variance is MSE/n.
  assert.equal(total(eligible.map(row => row.x)), 0);
  assert.equal(total(eligible.map(row => row.alt)), 0);
  return Object.freeze({ id, specification: 'y ~ 1 + x + alt', family: 'Gaussian linear', covariance: 'independent', residualDf,
    rowIds: Object.freeze(eligible.map(row => row.id)),
    exclusions: Object.freeze(rows.filter(row => row.alt === null).map(row => Object.freeze({ id: row.id, reason: 'missing alt' }))),
    terms: Object.freeze([
      Object.freeze({ term: 'intercept', scale: 'points', estimate: intercept, se: Math.sqrt(mse / eligible.length) }),
      Object.freeze({ term: 'x', scale: 'points per unit', estimate: betaX, se: Math.sqrt(mse * aa / determinant) }),
      Object.freeze({ term: 'alt', scale: 'points per unit', estimate: betaAlt, se: Math.sqrt(mse * xx / determinant) }),
    ]),
  });
}

function compareEligibleFits(a, b) {
  const left = new Set(a.rowIds), right = new Set(b.rowIds);
  assert.equal(left.size, a.rowIds.length, 'duplicate eligible row ID');
  assert.equal(right.size, b.rowIds.length, 'duplicate eligible row ID');
  return { ids: [a.id, b.id], allowed: left.size === right.size && [...left].every(id => right.has(id)) };
}

test('nested fits pin changed eligible rows and reconcile the expanded coefficient export', t => {
  const rows = [['a', -1, -2, 6], ['b', -1, 0, 10], ['c', 1, 0, 8], ['d', 1, 2, 16], ['e', 0, null, 12]]
    .map(([id, x, alt, y]) => ({ id, x, alt, y }));
  const fullReduced = simpleFit('nested-full-reduced', rows, 'x');
  const expanded = fitNestedExpansion('nested-expanded', rows);
  const sharedReduced = simpleFit('nested-shared-reduced', rows.filter(row => expanded.rowIds.includes(row.id)), 'x');
  assert.equal(new Set([fullReduced.id, expanded.id, sharedReduced.id]).size, 3);
  assert.deepEqual(fullReduced.rowIds, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(expanded.rowIds, ['a', 'b', 'c', 'd']);
  assert.deepEqual(expanded.exclusions, [{ id: 'e', reason: 'missing alt' }]);
  assert.equal(expanded.residualDf, 1);
  assert.deepEqual(compareEligibleFits(fullReduced, expanded), { ids: ['nested-full-reduced', 'nested-expanded'], allowed: false });
  assert.deepEqual(compareEligibleFits(sharedReduced, expanded), { ids: ['nested-shared-reduced', 'nested-expanded'], allowed: true });
  assert.equal(compareEligibleFits(sharedReduced, { ...expanded, rowIds: ['a', 'b', 'c', 'e'] }).allowed, false);
  near(sharedReduced.effect.beta, 2);
  near(sharedReduced.effect.se, Math.sqrt(5));

  const expected = [
    { term: 'intercept', scale: 'points', estimate: 10, se: 1, lower: 8.04, upper: 11.96 },
    { term: 'x', scale: 'points per unit', estimate: -1, se: Math.sqrt(2), lower: -1 - 1.96 * Math.sqrt(2), upper: -1 + 1.96 * Math.sqrt(2) },
    { term: 'alt', scale: 'points per unit', estimate: 3, se: 1, lower: 1.04, upper: 4.96 },
  ];
  const rowsForCsv = expanded.terms.map(({ term, scale, estimate, se }) =>
    coefficientRow(expanded, term, scale, estimate, se, normalBounds(estimate, se)));
  const check = csv => checkCoefficientRows(csv, expanded, expected);
  const [intercept, x, alt] = check(exportReadback(fixtureExportDirectory(t), 'expanded-coefficients.csv', coefficientCsv(rowsForCsv)));
  assert.throws(() => check(coefficientCsv([intercept, { ...x, estimate: sharedReduced.effect.beta }, alt])), /x points per unit estimate/);
  assert.throws(() => check(coefficientCsv([intercept, { ...x, fitFingerprint: fingerprint(fullReduced) }, alt])), /fit fingerprint/);
});

const intervalElement = /^<line id="interval" x1="([\d.]+)" y1="54" x2="([\d.]+)" y2="54" stroke="#111" stroke-width="2"\/>$/m;
const dotElement = /^<circle id="estimate" cx="([\d.]+)" cy="42" r="4" fill="#111"\/>$/m;
const coefficientAxis = '<path d="M100 72H180 M100 72v4 M140 72v4 M180 72v4" stroke="#555" fill="none"/>';
const axisLabels = '<text x="100" y="89" text-anchor="middle">0</text><text x="140" y="89" text-anchor="middle">2</text><text x="180" y="89" text-anchor="middle">4</text>';

function coefficientSvg(fit) {
  const { fitId, fitFingerprint, beta, interval: [lower, upper], scale } = renderValues(fit);
  const project = value => 100 + 20 * value;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="122" viewBox="0 0 280 122" data-fit-fingerprint="${fitFingerprint}">`,
    '<rect width="280" height="122" fill="#fff"/>',
    `<text x="12" y="20" fill="#111">Fit: ${fitId}</text>`,
    `<line id="interval" x1="${project(lower)}" y1="54" x2="${project(upper)}" y2="54" stroke="#111" stroke-width="2"/>`,
    `<circle id="estimate" cx="${project(beta)}" cy="42" r="4" fill="#111"/>`,
    coefficientAxis,
    axisLabels,
    `<text x="140" y="111" text-anchor="middle">Coefficient (${scale})</text>`,
    '</svg>',
  ].join('\n');
}

function checkVisibleCoefficient(svg, table, expected) {
  // Demand the fixture's complete flat grammar: drawable primitives, no hidden containers,
  // overriding styles, transforms, or later layers that can cover the marks.
  const [root, background, label, line, dot, axis, ticks, units, end, ...extra] = svg.split('\n');
  const binding = root.match(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="280" height="122" viewBox="0 0 280 122" data-fit-fingerprint="([a-f0-9]{64})">$/);
  assert.ok(binding, 'standalone SVG root');
  assert.equal(binding[1], table.fitFingerprint, 'stale SVG fingerprint');
  assert.equal(background, '<rect width="280" height="122" fill="#fff"/>');
  assert.equal(label, `<text x="12" y="20" fill="#111">Fit: ${table.fitId}</text>`, 'visible fit ID');
  const lineMark = intervalElement.exec(line), dotMark = dotElement.exec(dot);
  assert.ok(lineMark, 'visible interval line');
  assert.ok(dotMark, 'visible coefficient dot');
  assert.equal(axis, coefficientAxis, 'coefficient axis');
  assert.equal(ticks, axisLabels, 'coefficient ticks');
  assert.equal(units, `<text x="140" y="111" text-anchor="middle">Coefficient (${table.scale})</text>`);
  assert.equal(end, '</svg>');
  assert.deepEqual(extra, []);
  const [left, right, center] = [lineMark[1], lineMark[2], dotMark[1]].map(Number);
  for (const [key, at] of Object.entries({ lower: left, upper: right, estimate: center })) {
    assert.ok(Math.abs(at - (100 + 20 * expected[key])) < 1e-10, `stale ${key} geometry`);
    near((at - 100) / 20, table[key]);
  }
  assert.ok(100 <= left && left < center && center < right && right <= 180, 'marks within axis');
}

test('influential row diagnostics bind the regenerated table to visible standalone SVG geometry', t => {
  const rows = [-2, -1, 0, 1, 2, 8].map((x, i) => ({ id: `s${i}`, x, alt: x ** 2, y: i === 5 ? 20 : x + 2 }));
  const fit = simpleFit('class-linear-v1', rows, 'x');
  const revisedFit = simpleFit('class-linear-v2', rows, 'alt');
  const dir = fixtureExportDirectory(t);
  const diagnostic = JSON.parse(exportReadback(dir, 'influence-fit.json', JSON.stringify(fit)));
  assert.equal(diagnostic.id, fit.id);
  assert.equal(fingerprint(diagnostic), fingerprint(fit));
  assert.deepEqual(diagnostic.cooks.map(row => row.id), ['s0', 's1', 's2', 's3', 's4', 's5']);
  const highest = [...diagnostic.cooks].sort((a, b) => b.value - a.value)[0];
  assert.equal(highest.id, 's5');
  assert.ok(highest.value > 1, 'high influence recorded');

  function generate(record, term, estimate, se) {
    const { beta, se: fittedSe, interval, scale } = record.effect;
    const expected = { term, scale: 'points per unit', estimate, se, lower: estimate - 1.96 * se, upper: estimate + 1.96 * se };
    const csv = coefficientCsv([coefficientRow(record, term, scale, beta, fittedSe, interval)]);
    const [table] = checkCoefficientRows(exportReadback(dir, `${record.id}.csv`, csv), record, [expected]);
    const svg = exportReadback(dir, `${record.id}.svg`, coefficientSvg(record));
    checkVisibleCoefficient(svg, table, expected);
    return { svg, table, expected };
  }
  const old = generate(fit, 'x', 39 / 19, Math.sqrt(75) / 38);
  // Independent centered sums for alt: Sxx=9652/3, Sxy=930, Syy=280, df=4.
  const revisedEstimate = 1395 / 4826;
  const fresh = generate(revisedFit, 'alt', revisedEstimate, Math.sqrt((280 - 930 * revisedEstimate) / 4 / (9652 / 3)));
  const check = svg => checkVisibleCoefficient(svg, fresh.table, fresh.expected);
  assert.throws(() => check(old.svg), /stale SVG fingerprint/);
  const oldLine = old.svg.match(intervalElement)[0];
  assert.throws(() => check(fresh.svg.replace(intervalElement, oldLine)), /stale lower geometry/);
  assert.throws(() => check(fresh.svg.replace(dotElement, '')), /visible coefficient dot/);
});

function reconcileDistinctUsers(events, usersByJourney, incomplete, cutoff) {
  const users = { visit: new Set(), start: new Set(), complete: new Set() };
  const outcomes = { completed: new Set(), abandoned: new Set(), incomplete: new Set(), coveredUnfinished: new Set() };
  for (const [journey, stages] of attainedJourneyStages(events, cutoff)) {
    const user = usersByJourney.get(journey);
    assert.ok(user, 'missing journey-to-user binding');
    for (const stage of Object.keys(users)) if (stages[stage] !== undefined) users[stage].add(user);
    if (stages.start !== undefined) {
      const outcome = stages.complete !== undefined ? 'completed' : stages.withdraw !== undefined ? 'abandoned' :
        incomplete.has(journey) ? 'incomplete' : 'coveredUnfinished';
      outcomes[outcome].add(journey);
    }
  }
  return { users, outcomes };
}

test('timestamped onboarding replay deduplicates users only after validating each journey', () => {
  const events = onboardingEvents();
  const usersByJourney = new Map([['a', 'u1'], ['e', 'u1'], ['b', 'u2'], ['c', 'u3'], ['d', 'u4'], ['f', 'u4']]);
  const incomplete = new Set(['c']);
  const cutoff = 5;
  const replay = rows => reconcileDistinctUsers(rows, usersByJourney, incomplete, cutoff);
  const expected = {
    users: { visit: new Set(['u1', 'u2', 'u3', 'u4']), start: new Set(['u1', 'u2', 'u3']), complete: new Set(['u1']) },
    outcomes: { completed: new Set(['a']), abandoned: new Set(['b']), incomplete: new Set(['c']), coveredUnfinished: new Set(['e']) },
  };
  assert.deepEqual(replay(events), expected);
  assert.deepEqual(replay([...events].reverse()), expected);
  assert.deepEqual(reconcileEvents(events, incomplete, cutoff),
    { visited: 5, starts: 4, completed: 1, abandoned: 1, incomplete: 1, coveredUnfinished: 1 });

  const secondCompletion = events.map(event => event[0] === '13' ? ['13', 'e', cutoff, 'complete'] : event);
  assert.deepEqual(replay(secondCompletion), { users: expected.users, outcomes: {
    ...expected.outcomes, completed: new Set(['a', 'e']), coveredUnfinished: new Set(),
  } });
  assert.equal(reconcileEvents(secondCompletion, incomplete, cutoff).completed, 2);
  assert.deepEqual(replay([...events, ['14', 'f', 3, 'start']]), expected, 'another journey cannot supply a visit');
  assert.throws(() => replay([...events, ['2', 'a', 3, 'start']]), /conflicting/);
});
