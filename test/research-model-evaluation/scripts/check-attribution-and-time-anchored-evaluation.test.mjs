import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attributionAudit, forecastAudit, choiceAudit, survivalAudit } from '../../../skills/research-model-evaluation/scripts/check-attribution-and-time-anchored-evaluation.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);

test('logit reconstruction and separate background summaries', () => {
  const spec = { intercept: 1, weights: [2, 1], background: [[-1, 0], [1, 0]], reference: [0, 0],
    masker: 'mean-reference', scale: 'logit', rows: [{ features: [3, 2], declared: 9 }, { features: [4, 3], declared: 12 }] };
  assert.throws(() => attributionAudit({ ...spec, reference: [1, 0] }), /reconstruction mismatch/);
  assert.throws(() => attributionAudit({ ...spec, scale: 'probability', rows: spec.rows.map(r => ({ ...r, declared: 1 / (1 + Math.exp(-r.declared)) })) }), /output scale/);
  const a = attributionAudit(spec);
  const b = attributionAudit({ ...spec, background: [[2, 1], [4, 1]], reference: [3, 1] });
  assert.equal(a.baseline, 1);
  assert.equal(b.baseline, 8);
  assert.equal(a.scale, 'logit');
  assert.deepEqual(a.local, [{ contributions: [6, 2], reconstructed: 9 }, { contributions: [8, 3], reconstructed: 12 }]);
  assert.deepEqual(b.local, [{ contributions: [0, 1], reconstructed: 9 }, { contributions: [2, 2], reconstructed: 12 }]);
  assert.deepEqual(a.meanAbsolute, [7, 2.5]);
  assert.deepEqual(b.meanAbsolute, [1, 1.5]);
  assert.match(a.backgroundSha256, /^[0-9a-f]{64}$/);
  assert.match(b.backgroundSha256, /^[0-9a-f]{64}$/);
  assert.notEqual(a.backgroundSha256, b.backgroundSha256);
});

const panel = (seriesId, category, start, values) => ({ seriesId, category, unit: 'item', history: values.map((value, i) => ({ time: start + i, value })) });
const series = [panel('A', 'large', 0, [1, 2, 3, 4, 5, 6, 7]), panel('B', 'large', 0, [2, 4, 6, 8, 10, 12]),
  panel('C', 'small', 1, [2, 4, 6, 8, null])];
const predictions = [['A', 3, 1, 5], ['A', 3, 2, 5], ['A', 4, 1, 5], ['A', 4, 2, 5], ['B', 3, 1, 10], ['C', 3, 1, 5], ['C', 3, 2, 7]].map(
  ([seriesId, origin, horizon, point]) => ({ seriesId, origin, horizon, point, unit: 'item', targetTime: origin + horizon,
    fittedThrough: origin, inputs: [{ field: 'calendar', time: origin + horizon, available: 0, kind: 'scheduled' }],
    lower: point - 1, upper: point + 1, samples: [point - 1, point + 1] }));
const plan = predictions.map(({ seriesId, origin, horizon }) => ({ seriesId, origin, horizon }));
const forecastFixture = { series, plan, predictions, period: 2, scheduledFields: ['calendar'] };

test('fixed rolling-origin keys, training-only comparators, and aligned interval scores', () => {
  const changed = patch => forecastAudit({ ...forecastFixture, predictions: [{ ...predictions[0], ...patch }, ...predictions.slice(1)] });
  assert.throws(() => changed({ fittedThrough: 4 }), /future scaler fit/);
  assert.throws(() => changed({ origin: 4 }), /alignment/);
  assert.throws(() => changed({ lower: 7 }), /crossed quantiles/);
  assert.throws(() => changed({ unit: 'box' }), /unit mismatch/);
  assert.throws(() => changed({ inputs: [{ field: 'realized', time: 4, available: 4, kind: 'observed' }] }), /future or unavailable/);
  assert.throws(() => changed({ inputs: [{ field: 'realized', time: 4, available: 0, kind: 'scheduled' }] }), /future or unavailable/);
  assert.throws(() => forecastAudit({ ...forecastFixture, predictions: predictions.slice(1) }), /incomplete scoring panel/);
  const out = forecastAudit({ ...forecastFixture, predictions: [...predictions].reverse() });
  assert.deepEqual(out.rows.map(row => [...JSON.parse(row.key), row.targetTime, row.point]), [
    ['A', 3, 1, 4, 5], ['A', 3, 2, 5, 5], ['A', 4, 1, 5, 5], ['A', 4, 2, 6, 5], ['B', 3, 1, 4, 10], ['C', 3, 1, 4, 5]]);
  assert.deepEqual(out.missing.map(k => JSON.parse(k)), [['C', 3, 2]]);
  const { forecast, seasonal, persistence, climatology } = out.metrics;
  assert.ok(Object.values(out.metrics).every(arm => arm.count === 6));
  close(forecast.mae, 7 / 6);
  close(forecast.coverage, 4 / 6);
  close(forecast.categoryBalancedMae, 1.9);
  close(forecast.crps, 1);
  close(forecast.mase, 2.75 / 6);
  close(seasonal.mae, 16 / 6);
  close(seasonal.mase, 1);
  close(persistence.mae, 10 / 6);
  close(persistence.categoryBalancedMae, 1.8);
  close(climatology.crps, (1.875 + 2.875 + 2.2 + 3.2 + 3.75 + 28 / 9) / 6);
  assert.equal(climatology.coverage, 0);
});

test('choice replay on three whole held-out groups, separate from rolling splits', () => {
  const cutoff = 2;
  const timeline = [{ time: 1, available: 1, value: 'left' }, { time: 2, available: 3, value: 'right' }];
  const prefix = timeline.filter(event => event.available <= cutoff);
  const score = events => events.at(-1).value;
  const trials = [['A', '1', 'left'], ['A', '2', 'left'], ['B', '1', 'right'], ['C', '1', 'right']].map(([group, trial, truth]) =>
    ({ group, trial, truth, cutoff, visible: prefix, offered: ['left', 'right'], predicted: score(prefix), prefixPrediction: score(prefix) }));
  const spec = { trainingIds: ['D'], heldOutIds: series.map(row => row.seriesId), trials, utilityVersion: 'choice-exact-v1' };
  const changed = patch => choiceAudit({ ...spec, trials: [{ ...trials[0], ...patch }, ...trials.slice(1)] });
  assert.throws(() => changed({ visible: timeline }), /future-visible event/);
  assert.throws(() => changed({ predicted: 'other' }), /unoffered key/);
  assert.throws(() => changed({ predicted: score(timeline) }), /changed on prefix/);
  assert.throws(() => choiceAudit({ ...spec, trainingIds: ['C'] }), /group split overlap/);
  assert.throws(() => choiceAudit({ ...spec, utilityVersion: 'unknown' }), /unknown choice utility/);
  assert.deepEqual(choiceAudit(spec), { utilityVersion: 'choice-exact-v1', byGroup: { A: { correct: 2, count: 2 }, B: { correct: 0, count: 1 }, C: { correct: 0, count: 1 } }, microAccuracy: 0.5 });
});

test('censored horizon calibration is bound to score and figure lineage', () => {
  const manifest = { horizon: 2, cohort: 'external', model: 'toy-linear', run: 'toy-run' };
  const records = [[1, true, 0.25], [1, false, 0.25], [2, true, 0.75], [3, false, 0.75]].map(([time, event, risk], i) =>
    ({ ...manifest, id: `E${i}`, time, event, risk }));
  const spec = { manifest, figure: { ...manifest }, developmentIds: ['D0'], records };
  const changed = patch => survivalAudit({ ...spec, records: [{ ...records[0], ...patch }, ...records.slice(1)] });
  assert.throws(() => changed({ horizon: 4 }), /score horizon mismatch/);
  assert.throws(() => changed({ id: 'D0' }), /group split overlap/);
  assert.throws(() => changed({ cohort: 'elsewhere' }), /score lineage mismatch/);
  assert.throws(() => survivalAudit({ ...spec, figure: { ...manifest, horizon: 4 } }), /figure horizon mismatch/);
  assert.throws(() => survivalAudit({ ...spec, figure: { ...manifest, run: 'other-run' } }), /figure lineage mismatch/);
  const out = survivalAudit(spec);
  assert.equal(out.horizon, 2);
  assert.equal(out.estimator, 'Kaplan–Meier 1-S(t)');
  assert.equal(out.uncertainty, 'Greenwood standard error');
  assert.equal(out.atRiskImmediatelyBeforeHorizon, 2);
  close(out.observedRisk, 0.625);
  close(out.predictedRisk, 0.5);
  close(out.observedMinusPredicted, 0.125);
  close(out.standardError, 0.375 * Math.sqrt(7 / 12));
});
