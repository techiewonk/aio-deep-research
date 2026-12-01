import { createHash } from 'node:crypto';

const require = (ok, reason) => { if (!ok) throw new Error(reason); };
const bounded = (rows, cap = 64) => require(Array.isArray(rows) && rows.length > 0 && rows.length <= cap, 'invalid fixture size');
const tick = x => Number.isSafeInteger(x) && x >= 0;
const id = x => typeof x === 'string' && x.length > 0 && x.length <= 64;
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const key = (...parts) => JSON.stringify(parts);

export function attributionAudit({ intercept, weights, background, reference, masker, scale, rows }) {
  bounded(weights); bounded(background); bounded(rows);
  const vector = v => Array.isArray(v) && v.length === weights.length && v.every(Number.isFinite);
  require(scale === 'logit', 'output scale mismatch');
  require(masker === 'mean-reference' && Number.isFinite(intercept) && vector(weights) && background.every(vector) && vector(reference), 'invalid attribution provenance');
  const expectedReference = weights.map((_, i) => mean(background.map(row => row[i])));
  const baseline = intercept + weights.reduce((sum, w, i) => sum + w * reference[i], 0);
  const local = rows.map(({ features, declared }) => {
    require(vector(features) && Number.isFinite(declared), 'invalid attribution row');
    const contributions = weights.map((w, i) => w * (features[i] - expectedReference[i]));
    const reconstructed = baseline + contributions.reduce((a, b) => a + b, 0);
    require(Number.isFinite(reconstructed) && Math.abs(reconstructed - declared) <= 1e-9, 'reconstruction mismatch');
    return { contributions, reconstructed };
  });
  require(reference.every((v, i) => v === expectedReference[i]), 'reference does not match background');
  return { baseline, scale, masker, backgroundSha256: createHash('sha256').update(JSON.stringify(background)).digest('hex'), local,
    meanAbsolute: weights.map((_, i) => mean(local.map(row => Math.abs(row.contributions[i])))) };
}

const crps = (samples, y) => mean(samples.map(x => Math.abs(x - y))) -
  mean(samples.map(x => mean(samples.map(z => Math.abs(x - z))))) / 2;
const summarize = rows => ({ count: rows.length, mae: mean(rows.map(r => r.error)),
  coverage: mean(rows.map(r => +r.covered)), crps: mean(rows.map(r => r.crps)),
  mase: rows.every(r => r.scaled !== null) ? mean(rows.map(r => r.scaled)) : null });

export function forecastAudit({ series, plan, predictions, period, scheduledFields = [] }) {
  bounded(series); bounded(plan); bounded(predictions);
  require(tick(period) && period > 0, 'invalid season');
  require(Array.isArray(scheduledFields) && scheduledFields.length <= 16 && scheduledFields.every(id), 'invalid scheduled fields');
  const scheduled = new Set(scheduledFields);
  const panels = new Map();
  for (const { seriesId, category, unit, history } of series) {
    bounded(history);
    require(id(seriesId) && id(category) && id(unit) && !panels.has(seriesId), 'invalid panel');
    const times = new Map();
    for (const { time, value } of history) {
      require(tick(time) && !times.has(time) && (value === null || Number.isFinite(value)), 'invalid observation');
      times.set(time, value);
    }
    panels.set(seriesId, { category, unit, times });
  }
  const expected = new Map();
  for (const { seriesId, origin, horizon } of plan) {
    const k = key(seriesId, origin, horizon);
    require(panels.has(seriesId) && tick(origin) && tick(horizon) && horizon > 0 && tick(origin + horizon) && !expected.has(k), 'invalid forecast plan');
    expected.set(k, panels.get(seriesId));
  }
  const seen = new Set(), scored = [], missing = [];
  for (const { seriesId, origin, horizon, targetTime, unit, fittedThrough, inputs, point, lower, upper, samples } of predictions) {
    const k = key(seriesId, origin, horizon);
    require(expected.has(k) && !seen.has(k) && targetTime === origin + horizon, 'forecast alignment');
    seen.add(k);
    const { category, unit: expectedUnit, times } = expected.get(k);
    require(unit === expectedUnit, 'unit mismatch');
    require(tick(fittedThrough) && fittedThrough <= origin, 'future scaler fit');
    require(Array.isArray(inputs) && inputs.length <= 64 && inputs.every(({ field, time, available, kind }) =>
      id(field) && tick(time) && tick(available) && available <= origin &&
      ((kind === 'scheduled' && scheduled.has(field)) || (kind === 'observed' && time <= origin && available >= time))), 'future or unavailable input');
    bounded(samples, 16);
    require([point, lower, upper, ...samples].every(Number.isFinite) && lower <= upper, 'invalid or crossed quantiles');
    require(times.has(targetTime), 'undeclared outcome');
    const y = times.get(targetTime);
    if (y === null) { missing.push(k); continue; }
    const train = [...times].filter(([t, v]) => t <= origin && v !== null).sort(([a], [b]) => a - b);
    const seasonal = train.filter(([t]) => (targetTime - t) % period === 0).map(([, v]) => v);
    require(seasonal.length > 0, 'missing seasonal baseline');
    const differences = train.filter(([t]) => t >= period && Number.isFinite(times.get(t - period))).map(([t, v]) => Math.abs(v - times.get(t - period)));
    const scale = differences.length ? mean(differences) : 0;
    const score = (p, lo, hi, draws) => {
      const error = Math.abs(p - y);
      return { error, covered: lo <= y && y <= hi, crps: crps(draws, y), scaled: scale > 0 ? error / scale : null };
    };
    const naive = seasonal.at(-1), persistence = train.at(-1)[1];
    scored.push({ k, category, point, targetTime, forecast: score(point, lower, upper, samples),
      seasonal: score(naive, naive, naive, [naive]), persistence: score(persistence, persistence, persistence, [persistence]),
      climatology: score(mean(train.map(([, v]) => v)), Math.min(...train.map(([, v]) => v)), Math.max(...train.map(([, v]) => v)), train.map(([, v]) => v)) });
  }
  require(seen.size === expected.size && scored.length > 0, 'incomplete scoring panel');
  const categories = [...new Set(scored.map(row => row.category))];
  const metrics = Object.fromEntries(['forecast', 'seasonal', 'persistence', 'climatology'].map(arm => {
    const select = rows => summarize(rows.map(row => row[arm]));
    const byCategory = Object.fromEntries(categories.map(c => [c, select(scored.filter(row => row.category === c))]));
    return [arm, { ...select(scored), byCategory, categoryBalancedMae: mean(Object.values(byCategory).map(m => m.mae)) }];
  }));
  return { rows: scored.map(({ k, point, targetTime }) => ({ key: k, point, targetTime })).sort((a, b) => a.key < b.key ? -1 : Number(a.key > b.key)), missing: missing.sort(), metrics };
}

export function disjointGroups(trainingIds, heldOutIds) {
  bounded(trainingIds); bounded(heldOutIds);
  const train = new Set(trainingIds), held = new Set(heldOutIds);
  require([...train, ...held].every(id) && trainingIds.length === train.size && heldOutIds.length === held.size &&
    heldOutIds.every(group => !train.has(group)), 'group split overlap or invalid IDs');
  return held;
}

export function choiceAudit({ trainingIds, heldOutIds, trials, utilityVersion }) {
  const held = disjointGroups(trainingIds, heldOutIds);
  require(utilityVersion === 'choice-exact-v1', 'unknown choice utility');
  bounded(trials);
  const byGroup = new Map(heldOutIds.map(group => [group, { correct: 0, count: 0 }]));
  const seen = new Set();
  for (const { group, trial, cutoff, visible, offered, predicted, prefixPrediction, truth } of trials) {
    const k = key(group, trial);
    require(held.has(group) && id(trial) && !seen.has(k) && tick(cutoff), 'invalid choice trial');
    seen.add(k);
    bounded(offered, 16);
    require(offered.every(id) && new Set(offered).size === offered.length && [predicted, prefixPrediction, truth].every(v => offered.includes(v)), 'unoffered key');
    require(Array.isArray(visible) && visible.length <= 64 && visible.every(({ time, available }) => tick(time) && tick(available) && time <= available && available <= cutoff), 'future-visible event');
    require(predicted === prefixPrediction, 'prediction changed on prefix');
    const subtotal = byGroup.get(group);
    subtotal.count++;
    subtotal.correct += +(predicted === truth);
  }
  require([...byGroup.values()].every(row => row.count > 0), 'missing choice group');
  return { utilityVersion, byGroup: Object.fromEntries(byGroup), microAccuracy: [...byGroup.values()].reduce((sum, row) => sum + row.correct, 0) / trials.length };
}

export function survivalAudit({ manifest, figure, developmentIds, records }) {
  bounded(records);
  const { horizon, cohort, run, model } = manifest;
  require(tick(horizon) && horizon > 0 && [cohort, run, model].every(id), 'invalid survival manifest');
  require(figure.horizon === horizon, 'figure horizon mismatch');
  require(figure.cohort === cohort && figure.run === run && figure.model === model, 'figure lineage mismatch');
  disjointGroups(developmentIds, records.map(row => row.id));
  for (const row of records) {
    require(row.horizon === horizon, 'score horizon mismatch');
    require(row.cohort === cohort && row.run === run && row.model === model, 'score lineage mismatch');
    require(tick(row.time) && typeof row.event === 'boolean' && Number.isFinite(row.risk) && row.risk >= 0 && row.risk <= 1, 'invalid survival record');
  }
  const atRisk = t => records.filter(r => r.time >= t).length;
  let survival = 1, greenwood = 0;
  const times = [...new Set(records.filter(r => r.event && r.time <= horizon).map(r => r.time))].sort((a, b) => a - b);
  for (const time of times) {
    const n = atRisk(time), d = records.filter(r => r.time === time && r.event).length;
    survival *= 1 - d / n;
    greenwood += n === d ? Infinity : d / (n * (n - d));
  }
  const countAtRisk = atRisk(horizon);
  require(countAtRisk > 0 || survival === 0, 'horizon beyond observed support');
  const observedRisk = 1 - survival, predictedRisk = mean(records.map(r => r.risk));
  return { horizon, cohort, model, run, estimator: 'Kaplan–Meier 1-S(t)', uncertainty: 'Greenwood standard error',
    observedRisk, predictedRisk, observedMinusPredicted: observedRisk - predictedRisk,
    atRiskImmediatelyBeforeHorizon: countAtRisk, standardError: Number.isFinite(greenwood) ? survival * Math.sqrt(greenwood) : null };
}
