// Bounded synthetic statistical checks; no model runtime or external inputs.
import { pathToFileURL } from 'node:url';

function requireThat(ok, message) {
  if (!ok) throw new RangeError(message);
}
const finite = Number.isFinite;
const integer = Number.isSafeInteger;
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;

function regular(rows) {
  requireThat(rows.length > 0 && [...rows].every((row, i) => row &&
    integer(row.t) && finite(row.y) && (!i || row.t === rows[i - 1].t + 1)),
  'need finite observations in consecutive timestamp order (no shuffle or missing values)');
}

export function seasonalReceipt(rows, { origin, period, phase, minBase, minRise, minCycles }) {
  regular(rows);
  requireThat(integer(origin) && rows.some(r => r.t === origin)
    && integer(period) && period >= 2 && rows.at(-1).t >= origin + period
    && integer(phase) && phase >= 0 && phase < period
    && finite(minBase) && minBase > 0 && finite(minRise) && minRise > 0
    && integer(minCycles) && minCycles >= 2, 'invalid recurrence declaration or no next window');
  const eligible = rows.slice(1).flatMap(({ t, y }, i) => {
    if (t > origin || ((t % period) + period) % period !== phase) return [];
    const base = rows[i].y;
    return [{ t, base, rise: y - base, status: base < minBase ? 'small-base' :
      y - base >= minRise ? 'peak' : 'below-rise-threshold' }];
  });
  const peaks = eligible.filter(r => r.status === 'peak').map(r => r.t);
  let run = 0;
  const longestRun = peaks.reduce((longest, t, i) => {
    run = i && t - peaks[i - 1] === period ? run + 1 : 1;
    return Math.max(longest, run);
  }, 0);
  return { origin, eligible, peaks, longestRun, supported: longestRun >= minCycles,
    nextWindow: [origin + 1, origin + period] };
}

function nominalCoverage(qLow, qHigh) {
  requireThat(finite(qLow) && finite(qHigh) && qLow >= 0 && qLow < qHigh && qHigh <= 1,
    'invalid quantile levels');
  return qHigh - qLow;
}

export function intervalReceipt(actual, lower, upper, qLow, qHigh) {
  requireThat([actual, lower, upper].every(finite), 'nonfinite actual or interval bounds');
  const crossed = lower > upper;
  return { nominal: nominalCoverage(qLow, qHigh), crossed, covered: crossed ? null : lower <= actual && actual <= upper };
}

export function coverageReceipt(rows, qLow, qHigh) {
  const nominal = nominalCoverage(qLow, qHigh);
  const checks = rows.map(r => intervalReceipt(r.actual, r.lower, r.upper, qLow, qHigh));
  const crossed = checks.filter(r => r.crossed).length;
  const scored = checks.length - crossed;
  const hits = checks.filter(r => r.covered).length;
  return { nominal, hits, scored, crossed, observed: scored ? hits / scored : null };
}

function predict(history, horizon, route, beta) {
  const last = history.at(-1);
  if (route === 'level') return last.y;
  if (route === 'mean') return mean(history.map(r => r.y));
  if (route === 'known-spread') return beta * last.x + mean(history.map(r => r.y - beta * r.x));
  return last.y + horizon * (last.y - history[0].y) / (history.length - 1);
}

export function lagOne(errors) {
  requireThat(errors.every(finite), 'residuals must be finite');
  if (errors.length < 3) return null;
  const center = mean(errors);
  const d = errors.map(x => x - center);
  const denom = d.reduce((sum, x) => sum + x ** 2, 0);
  return denom ? d.slice(1).reduce((sum, x, i) => sum + x * d[i], 0) / denom : null;
}

export function rollingReceipt(rows, folds, { route, breakRecord, qLow, qHigh, knownBeta }) {
  regular(rows);
  requireThat(['level', 'mean', 'drift', 'known-spread'].includes(route) && folds.length > 0, 'unknown route or no folds');
  nominalCoverage(qLow, qHigh);
  requireThat(route !== 'known-spread' || finite(knownBeta), 'known spread needs a fixed coefficient');
  if (breakRecord !== undefined) {
    requireThat(integer(breakRecord.t) && integer(breakRecord.availableAt) &&
      typeof breakRecord.reason === 'string' && breakRecord.reason.trim() &&
      rows.some(({ t }) => t === breakRecord.t), 'invalid break provenance');
  }
  const byTime = new Map(rows.map(r => [r.t, r]));
  const results = folds.flatMap(({ origin, holdout, covariates = [] }, i) => {
    requireThat(integer(origin) && (!i || origin > folds[i - 1].origin) &&
      byTime.has(origin) && holdout.length > 0 && [...holdout].every((t, j) =>
        t === origin + j + 1 && byTime.has(t)), 'need increasing origins and contiguous future holdout');
    requireThat(covariates.every(c => integer(c.availableAt) && c.availableAt <= origin),
      'future or unknown covariate availability');
    requireThat(!breakRecord || breakRecord.t > origin || breakRecord.availableAt <= origin,
      'break provenance unavailable at origin');
    const post = breakRecord && breakRecord.t <= origin;
    const train = rows.filter(r => r.t <= origin && (!post || r.t >= breakRecord.t));
    requireThat(train.length >= 3, 'insufficient training history in origin regime');
    requireThat(route !== 'known-spread' || train.every(r => finite(r.x)), 'incomplete paired training observations');
    return holdout.map((t, j) => {
      const h = j + 1;
      const estimate = predict(train, h, route, knownBeta);
      const actual = byTime.get(t).y;
      const naive = predict(train, h, 'level');
      // Calibrate with earlier origin/target pairs entirely inside this training regime.
      const errors = [];
      for (let end = 1; end + h < train.length; end++) {
        errors.push(train[end + h].y - predict(train.slice(0, end + 1), h, route, knownBeta));
      }
      requireThat(errors.length >= 3 && errors.every(finite), 'insufficient finite calibration errors');
      const sorted = errors.slice().sort((a, b) => a - b);
      const quantile = q => sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)];
      const lower = estimate + quantile(qLow), upper = estimate + quantile(qHigh);
      return { origin, t, horizon: h, train: [train[0].t, origin],
        regime: post ? 'post-break' : breakRecord ? 'pre-break' : 'unsegmented',
        estimate, actual, naive, naiveError: actual - naive, residual: actual - estimate,
        calibrationCount: errors.length, lower, upper, ...intervalReceipt(actual, lower, upper, qLow, qHigh) };
    });
  });
  const byHorizon = [...new Set(results.map(r => r.horizon))].map(horizon => {
    const group = results.filter(r => r.horizon === horizon);
    const residuals = [...new Set(group.map(r => r.regime))].map(regime => {
      const segment = group.filter(r => r.regime === regime);
      const consecutive = segment.every((r, i) => !i || r.origin === segment[i - 1].origin + 1);
      const rho = consecutive ? lagOne(segment.map(r => r.residual)) : null;
      return { regime, count: segment.length, lagOne: rho, flag: rho === null ? null : Math.abs(rho) >= 0.5 };
    });
    return { horizon, ...coverageReceipt(group, qLow, qHigh), residuals };
  });
  return { route, breakRecord: breakRecord ?? null, rows: results, byHorizon };
}

// Fixed seed for deterministic replay, not a cryptographic or external random source.
export function uniform(seed) {
  requireThat(integer(seed) && seed > 0 && seed <= 0xffffffff, 'invalid seed');
  let state = seed;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function components(rows) {
  const groups = [0, 1].map(x => rows.filter(r => r.x === x));
  requireThat(groups.every(g => g.length >= 2), 'need both exposure strata');
  const [m0, m1] = groups.map(g => mean(g.map(r => r.m)));
  const [y0, y1] = groups.map(g => mean(g.map(r => r.y)));
  let ss = 0, cross = 0;
  groups.forEach((g, x) => g.forEach(r => {
    const d = r.m - [m0, m1][x];
    ss += d * d;
    cross += d * (r.y - [y0, y1][x]);
  }));
  requireThat(finite(ss) && ss > 0, 'singular mediator design');
  const a = m1 - m0, b = cross / ss, total = y1 - y0;
  const indirect = a * b, direct = total - indirect;
  const values = { a, b, indirect, direct, total };
  requireThat(Object.values(values).every(finite), 'nonfinite fit');
  return values;
}

export function mediationReceipt(rows, { levels, seed, replicates, confoundingChallenged }) {
  requireThat(rows.every(r => [r.w, r.x, r.m, r.y].every(finite) && [0, 1].includes(r.x)) &&
    levels.length === 2 && levels.every(finite) && levels[0] !== levels[1] &&
    integer(replicates) && replicates >= 200 && replicates <= 10000 &&
    typeof confoundingChallenged === 'boolean', 'invalid data or mediation declaration');
  const rng = uniform(seed);
  const fits = levels.map(w => {
    const stratum = rows.filter(r => r.w === w);
    requireThat(stratum.length > 0, 'moderator outside observed support');
    const point = components(stratum);
    const groups = [0, 1].map(x => stratum.filter(r => r.x === x));
    const draws = Array.from({ length: replicates }, () => components(groups.flatMap(g =>
      g.map(() => g[Math.floor(rng() * g.length)]))));
    const estimates = Object.fromEntries(Object.entries(point).map(([key, value]) => {
      const sorted = draws.map(d => d[key]).sort((a, b) => a - b);
      return [key, { value, interval: [sorted[Math.ceil(0.025 * replicates) - 1],
        sorted[Math.ceil(0.975 * replicates) - 1]] }];
    }));
    return { w, counts: groups.map(g => g.length), estimates };
  });
  return { wording: confoundingChallenged ? 'Descriptive decomposition only; challenged confounding assumption rules out causal interpretation.' :
    'Model-based conditional associations; causal identification not established.',
  nominal: 0.95, method: 'stratified pairs percentile bootstrap', seed, replicates, fits };
}

export function educationRows() {
  // Balanced orthogonal within-stratum errors give exact OLS point references.
  return [0, 1].flatMap(w => [0, 1].flatMap(x => Array.from({ length: 32 }, (_, i) => {
    const u = i % 2 ? 1 : -1, v = i % 4 < 2 ? 1 : -1;
    const m = (1 + w) * x + u;
    return { w, x, m, y: (2 + w) * x + (3 - w) * m + v };
  })));
}

export function firstFragment() {
  const season = Array.from({ length: 16 }, (_, t) => ({ t, y: t % 4 === 2 ? 20 : 10 }));
  const rival = season.map(({ t }) => ({ t, y: t === 5 ? 0.01 : t === 6 || t === 14 ? 20 : 10 }));
  const breakRows = Array.from({ length: 24 }, (_, t) => ({ t, y: 2 * t + (t >= 10 ? 20 : 0) }));
  breakRows[20].y += 1;
  const seasonOptions = { origin: 11, period: 4, phase: 2, minBase: 2, minRise: 5, minCycles: 2 };
  const temporalOptions = { route: 'drift', breakRecord: { t: 10, availableAt: 10, reason: 'fictional counter revision' },
    qLow: 0.1, qHigh: 0.9 };
  const folds = [7, 17, 18, 19].map(origin => ({ origin, holdout: [origin + 1, origin + 2] }));
  const medOptions = { levels: [0, 1], seed: 42, replicates: 400, confoundingChallenged: true };
  const seasonalFolds = [{ origin: 11, holdout: [12, 13, 14, 15] }];
  const seasonalOptions = { route: 'level', qLow: 0.1, qHigh: 0.9 };
  return { season: seasonalReceipt(season, seasonOptions), rival: seasonalReceipt(rival, seasonOptions),
    seasonalValidation: { rows: season, folds: seasonalFolds, options: seasonalOptions,
      report: rollingReceipt(season, seasonalFolds, seasonalOptions) },
    temporal: rollingReceipt(breakRows, folds, temporalOptions),
    mediation: mediationReceipt(educationRows(), medOptions), breakRows, folds, temporalOptions };
}

export function secondFragment() {
  const seed = 1776;
  const rng = uniform(seed);
  const shock = () => rng() < 0.5 ? -1 : 1;
  const stationaryInnovations = Array.from({ length: 47 }, shock);
  const stationary = Array.from({ length: 40 }, (_, t) => ({ t,
    y: stationaryInnovations.slice(t, t + 8).reduce((a, b) => a + b, 0) }));
  let walk = 0;
  const integrated = Array.from({ length: 40 }, (_, t) => {
    walk += shock();
    return { t, x: walk, y: 2 * walk + shock() };
  });
  const revised = Array.from({ length: 24 }, (_, t) => ({ t, y: 3 * t + (t >= 9 ? 15 : 0) }));
  revised[20].y -= 2;
  const foldAt = origins => origins.map(origin => ({ origin, holdout: [origin + 1, origin + 2] }));
  const quantiles = { qLow: 0.125, qHigh: 0.875 };
  const make = (rows, folds, options, rationale) => ({ rows, folds, options, rationale,
    report: rollingReceipt(rows, folds, options) });
  const folds = foldAt(Array.from({ length: 20 }, (_, i) => 18 + i));
  return { seed,
    stationary: make(stationary, folds, { ...quantiles, route: 'mean' },
      'Known stationary MA(7) construction; estimate its level mean from each prefix, without differencing.'),
    integrated: make(integrated, folds, { ...quantiles, route: 'known-spread', knownBeta: 2 },
      'Known shared random walk: use the latest X and training mean of stationary Y−2X to forecast Y levels.'),
    revised: make(revised, foldAt([6, 17, 18, 19]), { ...quantiles, route: 'drift',
      breakRecord: { t: 9, availableAt: 9, reason: 'fictional instrument revision' } },
      'Known slope 3 and level revision at t=9; refit drift within the current regime.'),
    naive: make(stationary, foldAt([18, 19, 20, 21]), { ...quantiles, route: 'level' },
      'Persistence is the explicit naive forecast at horizons 1 and 2.') };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ first: firstFragment(), second: secondFragment() }, null, 2));
}
