import assert from 'node:assert/strict';
import test from 'node:test';
import { coverageReceipt, educationRows, firstFragment, intervalReceipt, mediationReceipt,
  rollingReceipt, seasonalReceipt, secondFragment } from '../../../skills/research-statistical-analysis/scripts/check-forecast-holdouts-and-conditional-effects.mjs';

const first = firstFragment();

function checkTemporal({ rows, folds, options, report, expectedCoverage }) {
  const { qLow, qHigh } = options;
  assert.throws(() => rollingReceipt(rows.toReversed(), folds, options), /timestamp order/);
  if (folds.length > 1) assert.throws(() => rollingReceipt(rows, folds.toReversed(), options), /increasing origins/);
  const last = folds.at(-1);
  assert.throws(() => rollingReceipt(rows, [{ ...last, holdout: last.holdout.toReversed() }], options), /contiguous future/);
  assert.throws(() => rollingReceipt(rows, [{ ...last, holdout: [last.origin] }], options), /contiguous future/);
  for (const covariates of [[{ availableAt: last.origin + 1 }], [{}]]) {
    assert.throws(() => rollingReceipt(rows, [{ ...last, covariates }], options), /future or unknown covariate/);
  }
  const future = rows.map(r => r.t > last.origin ? { ...r, y: r.y + 100 } : r);
  const rescored = rollingReceipt(future, [last], options).rows;
  const forecastFields = ({ estimate, lower, upper, naive, train }) => ({ estimate, lower, upper, naive, train });
  const final = report.rows.filter(r => r.origin === last.origin);
  assert.deepEqual(rescored.map(forecastFields), final.map(forecastFields));
  assert.equal(rescored[0].actual, final[0].actual + 100);
  assert.deepEqual(report.byHorizon.map(({ hits, scored, observed, nominal }) =>
    [hits, scored, observed, nominal]), expectedCoverage);
  const r = report.rows[0];
  const crossed = { ...r, lower: r.upper + 1 };
  assert.deepEqual(intervalReceipt(r.actual, crossed.lower, crossed.upper, qLow, qHigh),
    { nominal: qHigh - qLow, crossed: true, covered: null });
  assert.deepEqual(coverageReceipt([crossed], qLow, qHigh),
    { nominal: qHigh - qLow, hits: 0, scored: 0, crossed: 1, observed: null });
  assert.deepEqual(coverageReceipt([crossed, { actual: 0, lower: 1, upper: 2 }], qLow, qHigh),
    { nominal: qHigh - qLow, hits: 0, scored: 1, crossed: 1, observed: 0 });
}

const temporalFirst = () => checkTemporal({ rows: first.breakRows, folds: first.folds,
  options: first.temporalOptions, report: first.temporal, expectedCoverage: [[3, 4, 0.75, 0.8], [3, 4, 0.75, 0.8]] });

test('fragment 1: recurrence excludes the small-base jump and next window', () => {
  assert.deepEqual(first.season.peaks, [2, 6, 10]);
  assert.equal(first.season.supported, true);
  assert.deepEqual(first.season.nextWindow, [12, 15]);
  assert.deepEqual(first.rival.peaks, []);
  assert.deepEqual(first.rival.eligible[1], { t: 6, base: 0.01, rise: 19.99, status: 'small-base' });
  assert.equal(first.rival.supported, false);
  const rows = Array.from({ length: 16 }, (_, t) => ({ t, y: t === 14 ? 10000 : 10 }));
  const options = { origin: 11, period: 4, phase: 2, minBase: 2, minRise: 5, minCycles: 2 };
  assert.deepEqual(seasonalReceipt(rows, options), seasonalReceipt(rows.map(r => r.t === 14 ? { ...r, y: 0 } : r), options));
  assert.deepEqual(first.seasonalValidation.report.rows.map(r => [r.t, r.train]), [12, 13, 14, 15].map(t => [t, [0, 11]]));
  checkTemporal({ ...first.seasonalValidation, expectedCoverage: Array.from({ length: 4 }, () => [1, 1, 1, 0.8]) });
});

test('fragment 1: known break, trend and rolling residuals are recorded', () => {
  assert.deepEqual(first.temporal.rows.map(r => [r.train, r.regime]), [
    [[0, 7], 'pre-break'], [[0, 7], 'pre-break'], [[10, 17], 'post-break'], [[10, 17], 'post-break'],
    [[10, 18], 'post-break'], [[10, 18], 'post-break'], [[10, 19], 'post-break'], [[10, 19], 'post-break']]);
  assert.deepEqual(first.temporal.rows.map(r => r.residual), [0, 0, 0, 0, 0, 1, 1, 0]);
  assert.equal(first.temporal.byHorizon[0].residuals[0].lagOne, null);
  assert.ok(Math.abs(first.temporal.byHorizon[0].residuals[1].lagOne + 1 / 6) < 1e-12);
  assert.throws(() => rollingReceipt(first.breakRows, first.folds, { ...first.temporalOptions,
    breakRecord: { ...first.temporalOptions.breakRecord, availableAt: 18 } }), /break provenance unavailable/);
  temporalFirst();
});

const options = { levels: [0, 1], seed: 42, replicates: 400, confoundingChallenged: true };
const components = ['a', 'b', 'indirect', 'direct', 'total'];
const references = [
  [[1, 0.5, 1.5], [3, 2.7261904761904763, 3.250493096646943], [3, 1.3654458598726116, 4.4843096234309625],
    [2, 1.4305283757338554, 2.554916829745597], [5, 3.3125, 6.625]],
  [[2, 1.5, 2.4375], [2, 1.7589641434262948, 2.25], [4, 2.912581699346405, 5.059736842105263],
    [3, 2.211113963039015, 3.719758064516129], [7, 5.875, 8.0625]],
];
function checkMediation() {
  assert.equal(first.mediation.nominal, 0.95);
  assert.equal(first.mediation.method, 'stratified pairs percentile bootstrap');
  assert.deepEqual(first.mediation.fits.map(f => [f.w, ...f.counts]), [[0, 32, 32], [1, 32, 32]]);
  first.mediation.fits.forEach(({ estimates }, i) => components.forEach((key, j) => {
    const { value, interval } = estimates[key];
    [value, ...interval].forEach((v, k) => assert.ok(Math.abs(v - references[i][j][k]) < 1e-12, key));
  }));
  assert.throws(() => mediationReceipt(educationRows(), { ...options, levels: [0, 2] }), /outside observed support/);
  const unchallenged = mediationReceipt(educationRows(), { ...options, confoundingChallenged: false });
  assert.deepEqual(unchallenged.fits, first.mediation.fits);
  assert.match(unchallenged.wording, /identification not established/);
  assert.match(first.mediation.wording, /^Descriptive decomposition only/);
}

test('fragment 1: conditional education contrasts refuse extrapolation', checkMediation);

test('fragment 1: component estimates survive the confounding wording downgrade', () => {
  checkMediation();
  assert.throws(() => mediationReceipt(educationRows().map(r => ({ ...r, m: null })), options), /invalid data/);
  assert.throws(() => mediationReceipt(educationRows().map(r => ({ ...r, m: r.x })), options), /singular mediator/);
  for (const { estimates: { indirect, direct, total } } of first.mediation.fits) {
    assert.equal(indirect.value + direct.value, total.value);
  }
});

const second = secondFragment();
const comparisonCoverage = [[15, 20, 0.75, 0.75], [14, 20, 0.7, 0.75]];
const lastH1 = ({ report }) => report.rows.at(-2);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} versus ${b}`);

test('fragment 2: stationary and integrated fixtures use different level-forecast routes', () => {
  const { stationary, integrated } = second;
  assert.equal(second.seed, 1776);
  assert.equal(stationary.report.route, 'mean');
  assert.match(stationary.rationale, /stationary MA\(7\)/);
  assert.equal(integrated.report.route, 'known-spread');
  assert.match(integrated.rationale, /shared random walk/);
  assert.ok(integrated.rows.slice(1).every((r, i) => Math.abs(r.x - integrated.rows[i].x) === 1));
  for (const scenario of [stationary, integrated]) {
    checkTemporal({ ...scenario, expectedCoverage: comparisonCoverage });
    assert.deepEqual(lastH1(scenario).train, [0, 37]);
    assert.equal(lastH1(scenario).t, 38);
  }
  const s = lastH1(stationary), r = lastH1(integrated);
  close(s.estimate, 40 / 38);
  close(s.residual, 4 - 40 / 38);
  close(r.estimate, 12 + 4 / 38);
  close(r.residual, 9 - (12 + 4 / 38));
});

test('fragment 2: known cointegration and consecutive out-of-time residual flags', () => {
  const { stationary, integrated } = second;
  assert.ok(integrated.rows.every(r => Math.abs(r.y - 2 * r.x) === 1));
  for (const scenario of [stationary, integrated]) checkTemporal({ ...scenario, expectedCoverage: comparisonCoverage });
  assert.deepEqual(stationary.report.byHorizon.map(h => h.residuals[0].flag), [true, true]);
  assert.deepEqual(integrated.report.byHorizon.map(h => h.residuals[0].flag), [false, false]);
  close(stationary.report.byHorizon[0].residuals[0].lagOne, 0.8328757238347244);
  close(integrated.report.byHorizon[0].residuals[0].lagOne, 0.03441684487090224);
  const final = integrated.folds.at(-1);
  const noFutureX = integrated.rows.map(r => r.t > final.origin ? { ...r, x: undefined } : r);
  const lonely = rollingReceipt(noFutureX, [final], integrated.options);
  assert.deepEqual(lonely.rows, integrated.report.rows.slice(-2));
  assert.throws(() => rollingReceipt(noFutureX.map(r => r.t === final.origin ? { ...r, x: null } : r),
    [final], integrated.options), /incomplete paired training/);
});

test('fragment 2: measurement revision is documented and held-out horizons stay labeled', () => {
  const { revised } = second;
  assert.deepEqual(revised.report.breakRecord, { t: 9, availableAt: 9, reason: 'fictional instrument revision' });
  assert.equal(revised.rows[9].y - revised.rows[8].y, 3 + 15);
  assert.deepEqual(revised.report.rows.filter(r => r.horizon === 1).map(r => r.train),
    [[0, 6], [9, 17], [9, 18], [9, 19]]);
  assert.deepEqual(revised.report.rows.slice(-2).map(r => [r.t, r.horizon, r.estimate, r.actual]),
    [[20, 1, 75, 73], [21, 2, 78, 78]]);
  checkTemporal({ ...revised, expectedCoverage: [[3, 4, 0.75, 0.75], [3, 4, 0.75, 0.75]] });
});

test('fragment 2: naive baseline, horizon, availability and coverage remain distinct', () => {
  const { naive } = second;
  assert.deepEqual(naive.report.byHorizon.map(h => h.horizon), [1, 2]);
  assert.ok(naive.report.rows.every(r => r.estimate === naive.rows[r.origin].y && r.estimate === r.naive));
  const last = naive.folds.at(-1);
  const missing = naive.rows.map(r => r.t === last.holdout[0] ? { ...r, y: null } : r);
  assert.throws(() => rollingReceipt(missing, [last], naive.options), /missing values/);
  const zero = missing.map(r => r.y === null ? { ...r, y: 0 } : r);
  assert.equal(rollingReceipt(zero, [last], naive.options).rows[0].residual, -4);
  checkTemporal({ ...naive, expectedCoverage: [[4, 4, 1, 0.75], [4, 4, 1, 0.75]] });
});
