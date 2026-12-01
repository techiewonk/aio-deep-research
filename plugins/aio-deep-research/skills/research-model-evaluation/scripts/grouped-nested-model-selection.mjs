// Offline checks over invented fixtures. No providers, external data or side effects.
import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function partition(train, test, key) {
  const keys = new Set(train.map(key));
  if (!train.length || !test.length || test.some(row => keys.has(key(row)))) throw new Error('crossed split');
}

const names = ['tone', 'shade', 'category'];
const groups = ['A', 'B', 'C', 'D'];
const rows = groups.flatMap((group, g) => [0, 1, 2, 3].map(i => ({
  id: `${group}${i}`, group, n: [i + g / 2, 2 * i + (i === g ? 1 : 0)], category: `${group}${i % 2}`,
})));
const labels = rows.map(({ id }, i) => ({ id, y: i % 4 < 2 ? Number(i === 4) : 1 }));
const sigmoid = x => 1 / (1 + Math.exp(-x));
const losses = (ys, ps) => ys.map((y, i) => (y - ps[i]) ** 2);

function prepare(train, ys) {
  const centers = [0, 1].map(j => mean(train.map(row => row.n[j])));
  const scales = centers.map((center, j) => Math.sqrt(mean(train.map(row => (row.n[j] - center) ** 2))) || 1);
  const categories = [...new Set(train.map(row => row.category))].sort();
  const encode = row => [...centers.map((c, j) => (row.n[j] - c) / scales[j]),
    ...categories.map(category => Number(row.category === category))];
  const x = train.map(encode);
  const strengths = names.map((name, j) => [name, (j < 2 ? [j] : categories.map((_, k) => k + 2))
    .reduce((a, k) => a + Math.abs(mean(x.map((v, i) => v[k] * (ys[i] - mean(ys))))), 0)]);
  const ranking = strengths.sort((a, b) => b[1] - a[1] || names.indexOf(a[0]) - names.indexOf(b[0])).map(([n]) => n);
  return { encode, settings: { centers, scales, categories, fitIds: train.map(r => r.id) }, ranking,
    columns: ['tone', 'shade', ...categories.map(c => `category:${c}`)] };
}

function fitAndPredict(train, test, ys, prep, { count, penalty }, mode) {
  const selected = prep.ranking.slice(0, count);
  const indices = prep.columns.map((name, j) => [name, j]).filter(([name]) => selected.includes(name.split(':')[0]));
  const encode = row => {
    const full = prep.encode(row);
    return [1, ...indices.map(([, j]) => full[j])];
  };
  const x = train.map(encode);
  let w = Array(x[0].length).fill(0);
  const predict = features => sigmoid(features.reduce((a, v, j) => a + v * w[j], 0));
  // Fixed-step toy optimizer; not a production solver or convergence demonstration.
  for (let step = 0; step < 120; step++) {
    const residuals = x.map((features, i) => predict(features) - ys[i]);
    w = w.map((weight, j) => {
      const ridge = mode === 'ridge' && j !== 0 ? penalty * weight : 0;
      const next = weight - 0.15 * (mean(x.map((v, i) => v[j] * residuals[i])) + ridge);
      return mode === 'lasso' && j !== 0 ? Math.sign(next) * Math.max(0, Math.abs(next) - 0.15 * penalty) : next;
    });
  }
  return { probabilities: test.map(row => predict(encode(row))), selected,
    coefficients: Object.fromEntries(['intercept', ...indices.map(([name]) => name)].map((name, i) => [name, w[i]])) };
}

export function replayNested({ mode = 'ridge', fault = 'none' } = {}) {
  if (!['ridge', 'lasso'].includes(mode) || !['none', 'selector', 'scaler', 'overlap', 'labels', 'outcome-copy'].includes(fault)) throw new Error('unknown replay setting');
  const inputLabels = fault === 'labels' ? [...labels].reverse() : labels;
  if (!same(rows.map(r => r.id), inputLabels.map(r => r.id))) throw new Error('sample-label ID order mismatch');
  // A perfect label copy is sometimes disguised as a measured feature. Reject by origin,
  // not by strength of association; legitimate predictors may also be strongly correlated.
  const featureOrigins = names.map(name => ({ name, origin: 'before outcome' }));
  if (fault === 'outcome-copy') {
    const leakedColumn = { name: 'outcomeCopy', origin: 'outcome label', values: inputLabels.map(({ y }) => y) };
    featureOrigins.push(leakedColumn);
  }
  if (featureOrigins.some(c => c.origin !== 'before outcome')) throw new Error('outcome-derived predictor');
  const yById = new Map(inputLabels.map(({ id, y }) => [id, y]));
  const targets = set => set.map(row => yById.get(row.id));
  const candidates = [2, 3].flatMap(count => [0.02, 0.4].map(penalty => ({ count, penalty })));
  const foldResults = groups.map(outer => {
    const held = rows.filter(row => row.group === outer);
    const training = fault === 'overlap' ? rows : rows.filter(row => row.group !== outer);
    partition(training, held, row => row.group);
    const runId = digest({ mode, outer, training, labels: targets(training), held, candidates });
    const inner = groups.filter(g => g !== outer).map(validation => {
      const fit = training.filter(row => row.group !== validation);
      const check = training.filter(row => row.group === validation);
      partition(fit, check, row => row.group);
      // Inject claimed fit records (rather than fitting on held-out labels).
      const records = { selector: fault === 'selector' ? [...fit, ...held] : fit, scaler: fault === 'scaler' ? rows : fit };
      for (const [stage, used] of Object.entries(records)) {
        if (!same(used.map(r => r.id), fit.map(r => r.id))) throw new Error(`${stage} not fold-local`);
      }
      return { fit, check, prep: prepare(fit, targets(fit)), validation };
    });
    const curve = candidates.map(candidate => {
      const foldScores = inner.map(({ fit, check, prep, validation }) => ({ validation, validationIds: check.map(r => r.id),
        brier: mean(losses(targets(check), fitAndPredict(fit, check, targets(fit), prep, candidate, mode).probabilities)), settings: prep.settings }));
      return { runId, ...candidate, brier: mean(foldScores.map(f => f.brier)), foldScores };
    });
    const choice = [...curve].sort((a, b) => a.brier - b.brier || a.count - b.count || a.penalty - b.penalty)[0];
    const chosen = { count: choice.count, penalty: choice.penalty };
    const prep = prepare(training, targets(training));
    const fit = fitAndPredict(training, held, targets(training), prep, chosen, mode);
    const predictions = held.map((row, i) => ({ id: row.id, y: yById.get(row.id), p: fit.probabilities[i] }));
    return { runId, outer, tuning: { curve, choice: chosen },
      ranking: { runId, ...chosen, ...prep.settings, order: prep.ranking, selected: fit.selected },
      coefficients: { runId, ...chosen, values: fit.coefficients,
        interpretation: mode === 'ridge' ? 'nonsparse; feature count is from the separate ranker' : 'L1 penalized toy fit' },
      heldOut: { runId, predictions, unseenCategories: held.filter(row => !prep.settings.categories.includes(row.category)).length,
        brier: mean(losses(predictions.map(r => r.y), predictions.map(r => r.p))) } };
  });
  return { folds: foldResults, stability: Object.fromEntries(names.map(name => [name,
    foldResults.filter(f => f.ranking.selected.includes(name)).map(f => f.runId)])), externalValidation: 'not performed' };
}
