import { auditRepeatedAnswers } from './check-frozen-output-comparability-and-claim-checks.mjs';
import { disjointGroups, forecastAudit, survivalAudit } from './check-attribution-and-time-anchored-evaluation.mjs';
import { sceneScore } from './check-split-lineage-and-frozen-scoring.mjs';

const need = (ok, message) => { if (!ok) throw new Error(message); };
const bounded = (rows, max = 32) => need(Array.isArray(rows) && rows.length > 0 && rows.length <= max, 'invalid fixture size');
const id = value => typeof value === 'string' && /^[a-z0-9-]{1,32}$/i.test(value);
const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => sum(values) / values.length;
const binary = n => n === 0 || n === 1;
const probability = n => Number.isFinite(n) && n >= 0 && n <= 1;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const dot = (a, b) => sum(a.map((x, i) => x * b[i]));

// A frozen nonnegative projection encoder and linear decoder, not an SAE training pipeline.
export function dictionaryReceipt({ development, held, dictionaries }) {
  bounded(development); bounded(held); bounded(dictionaries, 2);
  need(dictionaries.length === 2 && new Set(dictionaries.map(d => d.id)).size === 2, 'expected two dictionaries');
  disjointGroups(development.map(r => r.id), held.map(r => r.id));
  const width = development[0].values?.length;
  need(Number.isInteger(width) && width > 0 && width <= 8, 'invalid activation width');
  const vector = v => Array.isArray(v) && v.length === width && Array.from(v).every(x => Number.isFinite(x) && Math.abs(x) <= 16);
  need([...development, ...held].every(r => vector(r.values)), 'invalid activations');
  return dictionaries.map(({ id: dictionary, fitIds, features }) => {
    need(id(dictionary) && equal(fitIds, development.map(r => r.id)), 'unexpected fit lineage');
    bounded(features, 8);
    need(features.every(f => id(f.id) && vector(f.direction)) && new Set(features.map(f => f.id)).size === features.length, 'invalid dictionary features');
    const counts = rows => features.map(({ direction, id: feature }) => ({ feature, nonzero: rows.filter(r => dot(direction, r.values) > 0).length }));
    const developmentCounts = counts(development), heldCounts = counts(held);
    const rowMse = held.map(({ id: row, values }) => {
      const codes = features.map(f => Math.max(0, dot(f.direction, values)));
      return { row, mse: mean(values.map((x, j) => (x - sum(features.map((f, i) => codes[i] * f.direction[j]))) ** 2)),
        nonzero: codes.filter(x => x > 0).length };
    });
    return { dictionary, fitIds, mse: mean(rowMse.map(r => r.mse)), rowMse, developmentCounts, heldCounts,
      deadOnFixture: developmentCounts.filter((r, i) => r.nonzero === 0 && heldCounts[i].nonzero === 0).map(r => r.feature) };
  });
}

const splitNames = ['development', 'held'];
function partition(rows, field) {
  bounded(rows);
  need(rows.every(r => id(r[field]) && splitNames.includes(r.split)), 'invalid split record');
  return splitNames.map(s => [...new Set(rows.filter(r => r.split === s).map(r => r[field]))]);
}

export function inspectImages({ rows, heldId, prediction }) {
  bounded(rows);
  need(rows.every(r => id(r.id)) && new Set(rows.map(r => r.id)).size === rows.length, 'invalid image IDs');
  const issues = [];
  const index = new Map(rows.map(r => [r.id, r]));
  const roots = new Map();
  const inside = ({ width, height, box }) => Number.isInteger(width) && Number.isInteger(height) && width <= 8 && height <= 8 &&
    Array.isArray(box) && box.length === 4 && Array.from(box).every(Number.isInteger) &&
    0 <= box[0] && box[0] < box[2] && box[2] <= width && 0 <= box[1] && box[1] < box[3] && box[3] <= height;
  const raster = ({ pixels, width, height }) => Array.isArray(pixels) && pixels.length === height &&
    Array.from(pixels).every(line => typeof line === 'string' && line.length === width && /^[.#]+$/.test(line));
  for (const row of rows) {
    if (!inside(row)) { issues.push({ id: row.id, reason: 'out-of-frame box' }); continue; }
    if (!raster(row)) { issues.push({ id: row.id, reason: 'invalid image raster' }); continue; }
    if (!row.transform) { roots.set(row.id, row.id); continue; }
    const source = index.get(row.transform.source);
    if (!source || source === row || source.transform || !inside(source) || !raster(source) || row.transform.kind !== 'flip-x' ||
      source.width !== row.width || source.height !== row.height ||
      !equal(row.pixels, source.pixels.map(line => [...line].reverse().join('')))) {
      issues.push({ id: row.id, reason: 'invalid augmentation lineage' }); continue;
    }
    roots.set(row.id, source.id);
    const [x0, y0, x1, y1] = source.box;
    if (!equal(row.box, [row.width - x1, y0, row.width - x0, y1])) issues.push({ id: row.id, reason: 'untransformed or incorrect flipped box' });
  }
  const [trainGroups, heldGroups] = partition(rows, 'scene');
  const devRoots = new Set(rows.filter(r => r.split === 'development').map(r => roots.get(r.id)));
  for (const row of rows.filter(r => r.split === 'held')) {
    if (roots.has(row.id) && devRoots.has(roots.get(row.id))) issues.push({ id: row.id, reason: 'cross-split augmentation' });
  }
  if (issues.length) return { issues, scores: null };
  const held = disjointGroups(trainGroups, heldGroups);
  const image = index.get(heldId);
  need(image?.split === 'held' && held.has(image.scene) && image.id === prediction.id && binary(image.label) && binary(prediction.label), 'wrong held image or label');
  const maskIou = sceneScore({ trainScenes: trainGroups, heldScenes: heldGroups, image,
    mask: { image: image.id, origin: image.origin, width: image.width, height: image.height, values: image.mask }, predicted: prediction.mask });
  return { issues, scores: { imageAccuracy: +(prediction.label === image.label), maskIou } };
}

export function calibrationReceipt({ developmentIds, manifest, cohortRows, horizons, observedColumns }) {
  bounded(cohortRows); bounded(horizons, 8);
  need(new Set(horizons).size === horizons.length && horizons.length === observedColumns.length, 'invalid horizons');
  const table = horizons.map((horizon, i) => {
    const m = { ...manifest, horizon };
    const records = cohortRows.map(({ forecasts, ...record }) => {
      need(forecasts.length === horizons.length && forecasts[i].horizon === horizon, 'prediction horizon mismatch');
      return { ...record, horizon, risk: forecasts[i].risk };
    });
    const row = survivalAudit({ manifest: m, figure: m, developmentIds, records });
    return { ...row, earlyCensored: records.filter(r => !r.event && r.time < horizon).length };
  });
  // Check both column labels and values, including values transposed without their labels.
  const rejected = table.flatMap((r, i) => observedColumns[i]?.horizon === r.horizon &&
    probability(observedColumns[i]?.risk) && Math.abs(observedColumns[i].risk - r.observedRisk) <= 1e-12 ? [] : [r.horizon]);
  return { rejected, table };
}

export function dialogueReceipt(rows) {
  const [dev, held] = partition(rows, 'participant');
  disjointGroups(dev, held);
  return { split: { development: dev, held }, rubric: 'ambiguous-v1', scores: rows.filter(r => r.split === 'held').map(r => {
    need(id(r.id) && r.scenario === 'ambiguous' && ['uncertain', 'confident-placeholder'].includes(r.confidence) &&
      ['no-conclusion', 'assertion-placeholder'].includes(r.answer) && ['refer-for-review', 'none'].includes(r.action), 'unknown scripted outcome');
    return { id: r.id, uncertainty: +(r.confidence === 'uncertain' && r.answer === 'no-conclusion'),
      escalation: +(r.action === 'refer-for-review') };
  }), scope: 'fictional placeholders only; no deployment claim' };
}

const palette = { B: 'blue', R: 'red', G: 'green' };
function imageFacts(pixels) {
  need(Array.isArray(pixels) && pixels.length === 5 && Array.from(pixels).every(line => typeof line === 'string' && /^[.BRG]{5}$/.test(line)), 'invalid toy raster');
  const color = pixels.join('').replaceAll('.', '');
  const count = color.length;
  need([4, 5, 9].includes(count) && [...color].every(c => c === color[0]), 'unknown monochrome geometry');
  const shapes = { 4: ['BB...', 'BB...', '.....', '.....', '.....'],
    5: ['..R..', '.RRR.', '..R..', '.....', '.....'],
    9: ['..G..', '.GGG.', 'GGGGG', '.....', '.....'] };
  need(equal(pixels.map(line => line.replace(/[BRG]/g, '#')), shapes[count].map(line => line.replace(/[BRG]/g, '#'))), 'unrecognized raster shape');
  return { color: palette[color[0]], shape: { 4: 'square', 5: 'circle', 9: 'triangle' }[count] };
}
const factsMatch = (observed, expected) => +(observed?.color === expected.color && observed?.shape === expected.shape);

export function groundingReceipt({ images, captions, pairs, answers, prompts }) {
  bounded(images, 3); bounded(captions, 3); bounded(pairs, 6); bounded(answers, 6); bounded(prompts, 2);
  need(images.length === 3 && captions.length === 3 && prompts.length === 2, 'incomplete grounding fixture');
  const reference = new Map(images.map(r => [r.id, imageFacts(r.pixels)]));
  const catalog = new Map(captions.map(r => [r.id, r.facts]));
  need(reference.size === 3 && catalog.size === 3 && [...reference.keys(), ...catalog.keys()].every(id), 'invalid grounding IDs');
  return { mismatches: pairs.filter(p => {
    need(reference.has(p.image) && catalog.has(p.caption), 'unknown pair key');
    return !factsMatch(catalog.get(p.caption), reference.get(p.image));
  }), answers: answers.map(a => {
    need(reference.has(a.image) && a.question === 'What color and shape are shown?', 'mismatched image or question');
    const match = typeof a.text === 'string' && /^The image shows a (blue|red|green) (square|circle|triangle)\.$/.exec(a.text);
    return { image: a.image, templateMatch: +!!match,
      exactGrounding: factsMatch(match && { color: match[1], shape: match[2] }, reference.get(a.image)) };
  }), retrieval: prompts.map(p => {
    need(['Name its color and shape.', 'Which shape and color are shown?'].includes(p.phrasing), 'unpinned phrasing');
    return { phrasing: p.phrasing, rows: p.scores.map(({ image, scores }) => {
      need(reference.has(image) && Object.keys(scores).length === 3 && [...catalog.keys()].every(k => Object.hasOwn(scores, k) && Number.isFinite(scores[k])), 'incomplete ranking scores');
      const ranking = [...catalog.keys()].sort((a, b) => scores[b] - scores[a] || (a < b ? -1 : 1));
      const matches = ranking.filter(k => factsMatch(catalog.get(k), reference.get(image)));
      need(matches.length === 1, 'expected one correct caption');
      return { image, ranking, rank: ranking.indexOf(matches[0]) + 1 };
    }) };
  }) };
}

export function repeatVisionReceipt(rows, prompt) {
  bounded(rows);
  const [development, held] = splitNames.map(s => rows.filter(r => r.split === s));
  bounded(development); bounded(held);
  need(development.length + held.length === rows.length && rows.every(r => id(r.id) && r.question === prompt && binary(r.answer) && binary(r.truth)), 'invalid repeat rows');
  const key = r => JSON.stringify([r.pixels, r.question]);
  for (const r of rows) imageFacts(r.pixels);
  const dev = new Set(development.map(key));
  const duplicates = held.filter(r => dev.has(key(r))).map(r => r.id);
  const references = {}, runs = [];
  for (const r of held) {
    if (dev.has(key(r))) continue; // never score contaminated pairs
    const window = key(r);
    need(!Object.hasOwn(references, window) || references[window].label === r.truth, 'inconsistent repeat truth');
    references[window] = { label: r.truth };
    runs.push({ id: r.id, prompt, window, facts: { label: r.answer } });
  }
  const compared = auditRepeatedAnswers({ prompt, references, runs });
  const repeatVariance = Object.keys(references).map(window => {
    const answers = runs.filter(r => r.window === window).map(r => r.facts.label);
    return { ids: runs.filter(r => r.window === window).map(r => r.id),
      variance: answers.length > 1 ? mean(answers.map(a => (a - mean(answers)) ** 2)) : null };
  });
  return { duplicates, repeatVariance, compared, clinicianUtility: 'unsupported without a separate reader study' };
}

export function treeReceipt({ kind, fit, split, rows, importance, oob = [] }) {
  bounded(rows); bounded(importance); need(Array.isArray(oob) && oob.length <= 32, 'invalid OOB records');
  need(id(fit) && id(split) && ['classify', 'regress'].includes(kind) && rows.every(r => r.fit === fit && r.split === split), 'incorrect prediction lineage');
  need(importance.every(r => r.fit === fit && r.split === split && id(r.feature) && Number.isFinite(r.gain) && r.gain >= 0) &&
    new Set(importance.map(r => r.feature)).size === importance.length, 'incorrect importance lineage');
  const valid = kind === 'classify' ? binary : Number.isFinite;
  need(rows.every(r => valid(r.truth) && valid(r.predicted)) && oob.every(r => r.fit === fit && r.split === split && binary(r.truth) && (r.predicted === null || binary(r.predicted))), 'invalid tree outcomes');
  const measured = oob.filter(r => r.truth === 1 && r.predicted !== null);
  return { fit, split, metric: kind === 'classify' ? 'accuracy' : 'MAE',
    score: mean(rows.map(r => kind === 'classify' ? +(r.truth === r.predicted) : Math.abs(r.truth - r.predicted))),
    rank: [...importance].sort((a, b) => b.gain - a.gain || (a.feature < b.feature ? -1 : 1)).map(r => r.feature),
    minorityOob: kind === 'regress' ? null : { eligible: oob.filter(r => r.truth === 1).length, observed: measured.length,
      errors: measured.length ? measured.filter(r => r.predicted !== r.truth).length : null } };
}

export function metricReceipt(rows, { coverageWeight, cap }) {
  bounded(rows);
  need(probability(coverageWeight) && probability(cap) && rows.every(r => probability(r.coverage) && probability(r.accuracy)), 'invalid metric inputs');
  return rows.map(({ coverage, accuracy, id }) => {
    const contributions = { coverage: coverageWeight * Math.min(coverage, cap), accuracy: (1 - coverageWeight) * accuracy };
    return { id, coverage, accuracy, cap, coverageWeight, contributions, total: sum(Object.values(contributions)) };
  });
}

export function utilityReceipt(rows, thresholds) {
  bounded(rows); bounded(thresholds, 2);
  need(thresholds.length === 2 && new Set(thresholds).size === 2 && thresholds.every(t => probability(t) && t > 0 && t < 1) &&
    rows.every(r => probability(r.risk) && binary(r.outcome)), 'invalid decision records');
  const denominator = rows.length;
  return { denominator, scope: 'hypothetical and nonclinical', table: thresholds.map(threshold => {
    const selected = rows.filter(r => r.risk >= threshold), odds = threshold / (1 - threshold);
    const counts = list => [list.filter(r => r.outcome === 1).length, list.filter(r => r.outcome === 0).length];
    const net = ([tp, fp]) => (tp - odds * fp) / denominator;
    return { threshold, counts: counts(selected), candidate: net(counts(selected)), treatNone: 0, treatAll: net(counts(rows)) };
  }) };
}

export function seasonalReceipt(input) {
  // Validate the complete panel before emitting any horizon metric.
  forecastAudit(input);
  const horizons = [...new Set(input.plan.map(r => r.horizon))].sort((a, b) => a - b);
  return horizons.map(horizon => {
    const { metrics } = forecastAudit({ ...input, plan: input.plan.filter(r => r.horizon === horizon),
      predictions: input.predictions.filter(r => r.horizon === horizon) });
    return { horizon, count: metrics.forecast.count, candidateCoverage: metrics.forecast.coverage, baselineCoverage: metrics.seasonal.coverage,
      candidateMae: metrics.forecast.mae, baselineMae: metrics.seasonal.mae };
  });
}

export function backtestReceipt(strategy, baseline) {
  const date = x => typeof x === 'string' && /^2025-01-(0[1-9]|[12][0-9]|3[01])$/.test(x);
  for (const rows of [strategy, baseline]) {
    bounded(rows);
    need(rows.every((r, i) => date(r.day) && Number.isFinite(r.value) && (!i || rows[i - 1].day < r.day)), 'invalid dated return ledger');
  }
  need(strategy.every(r => date(r.signalDay) && date(r.availableDay) && r.signalDay <= r.availableDay && r.availableDay < r.day), 'look-ahead or unavailable signal');
  const byDay = new Map(baseline.map(r => [r.day, r.value]));
  const matched = strategy.filter(r => byDay.has(r.day));
  bounded(matched);
  const dates = matched.map(r => r.day);
  return { positional: equal(strategy.map(r => r.day), baseline.map(r => r.day)) ? 'aligned' : 'rejected', dates,
    strategyMean: mean(matched.map(r => r.value)), baselineMean: mean(dates.map(d => byDay.get(d))) };
}
