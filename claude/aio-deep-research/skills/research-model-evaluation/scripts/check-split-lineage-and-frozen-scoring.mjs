// Pure checks for small, fictional, in-memory fixtures. No external inputs or runtimes.
import { isDeepStrictEqual as equal } from 'node:util';
import { subgroupAudit } from './check-subgroup-leakage-and-retrieval-evaluation-replays.mjs';

const need = (condition, message) => { if (!condition) throw new Error(message); };
const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const unique = xs => new Set(xs).size === xs.length;
const id = x => typeof x === 'string' && x.length > 0 && x.length <= 64;
const bounded = xs => Array.isArray(xs) && xs.length > 0 && xs.length <= 64;
const numbers = xs => bounded(xs) && xs.every(x => Number.isFinite(x) && Math.abs(x) <= 1e6);
const binary = xs => bounded(xs) && xs.every(x => x === 0 || x === 1);
const index = (i, n) => Number.isSafeInteger(i) && i >= 0 && i < n;
const accuracy = (expected, predicted) => {
  need(binary(expected) && binary(predicted) && expected.length === predicted.length, 'unaligned binary scores');
  return mean(expected.map((value, i) => Number(value === predicted[i])));
};

function splitIndex(partitions) {
  const entries = Object.entries(partitions);
  need(bounded(entries), 'missing splits');
  const assignments = new Map();
  for (const [split, ids] of entries) {
    need(id(split) && bounded(ids) && ids.every(id), 'invalid split');
    for (const key of ids) {
      need(!assignments.has(key), 'repeated split ID');
      assignments.set(key, split);
    }
  }
  return assignments;
}

function disjoint(train, held, message) {
  need(bounded(train) && bounded(held) && [...train, ...held].every(id), 'invalid groups');
  const seen = new Set(train);
  need(!held.some(group => seen.has(group)), message);
}

function edgeWithin(edge, graphIds) {
  need(Array.isArray(edge) && edge.length === 2 && edge.every(i => index(i, graphIds.length)), 'out-of-range node');
  need(graphIds[edge[0]] === graphIds[edge[1]], 'cross-graph adjacency');
}

export function graphBatch({ graphIds, edges, splits, labels, predictions }) {
  need(bounded(graphIds) && graphIds.every(id) && bounded(edges), 'invalid graph batch');
  for (const edge of edges) edgeWithin(edge, graphIds);
  const assignment = splitIndex(splits);
  const graphs = [...new Set(graphIds)];
  need(assignment.size === graphs.length && graphs.every(key => assignment.has(key)) && splits.test, 'misaligned graph splits');
  const align = records => {
    need(bounded(records) && records.length === splits.test.length && unique(records.map(row => row.id)) &&
      records.every(row => assignment.get(row.id) === 'test'), 'misaligned held graph predictions or labels');
    const byId = new Map(records.map(row => [row.id, row.value]));
    return splits.test.map(key => byId.get(key));
  };
  return { policy: 'whole graph IDs', ids: [...splits.test], accuracy: accuracy(align(labels), align(predictions)) };
}

export function nodeTask({ count, edges, masks, labelReads, features, protocol }) {
  need(index(count, 65) && count > 1 && bounded(edges) && bounded(labelReads) && bounded(features) &&
    ['inductive', 'transductive'].includes(protocol), 'invalid node task');
  const graphIds = Array(count).fill('one-graph');
  for (const edge of edges) edgeWithin(edge, graphIds);
  const entries = Object.entries(masks);
  need(bounded(entries) && masks.train && masks.test && entries.every(([, nodes]) => bounded(nodes) && nodes.every(i => index(i, count))), 'invalid node masks');
  const assignments = splitIndex(Object.fromEntries(entries.map(([role, nodes]) => [role, nodes.map(String)])));
  for (const { node, role } of labelReads) {
    need(index(node, count) && typeof role === 'string' && assignments.get(String(node)) === role, 'label in wrong mask');
  }
  const adjacent = new Set(edges.map(([a, b]) => undirected(a, b)));
  for (const { node, neighbors } of features) {
    need(masks.train.includes(node) && bounded(neighbors), 'invalid training feature');
    for (const neighbor of neighbors) {
      need(index(neighbor, count) && adjacent.has(undirected(node, neighbor)), 'invalid feature neighbor');
      need(protocol === 'transductive' || masks.train.includes(neighbor), 'held neighbor in inductive training feature');
    }
  }
  return { policy: `${protocol} node masks; labels stay in role`, heldNodes: [...masks.test] };
}

const undirected = (a, b) => a <= b ? `${a}:${b}` : `${b}:${a}`;
export function linkTask({ count, train, held }) {
  need(index(count, 65) && count > 1 && bounded(train) && bounded(held), 'invalid link task');
  const graphIds = Array(count).fill('one-graph');
  for (const edge of [...train, ...held]) edgeWithin(edge, graphIds);
  const keys = new Set(train.map(([a, b]) => undirected(a, b)));
  need(!held.some(([a, b]) => keys.has(undirected(a, b))), 'held undirected link in training adjacency');
  return { policy: 'hold out undirected edge pairs', trainingAdjacency: train.map(edge => [...edge]) };
}

export function replaySorting(expected, actual, episodes) {
  for (const config of [expected, actual]) {
    need(id(config.environment) && id(config.policy) && Number.isFinite(config.center), 'invalid replay config');
  }
  const changed = ['environment', 'policy', 'center'].filter(key => expected[key] !== actual[key]);
  if (changed.length) return { status: 'noncomparable', changed };
  need(actual.environment === 'tray-v1' && actual.policy === 'threshold-v1', 'unknown toy environment or policy');
  need(bounded(episodes) && unique(episodes.map(row => row.seed)), 'invalid replay episodes');
  return { status: 'toy-replay', episodes: episodes.map(({ seed, budget }) => {
    need(index(seed, 1000) && index(budget, 65), 'invalid sorting episode');
    const values = String(seed).padStart(3, '0').split('').map(Number);
    if (budget < values.length) return { seed, status: 'timeout', return: null };
    const reward = value => Number((value >= 4) === (value - actual.center >= 0));
    return { seed, status: 'complete', return: sum(values.map(reward)) };
  }) };
}

export function waveformScores(train, held, threshold) {
  disjoint(train.map(row => row.group), held.map(row => row.group), 'leaked machine ID');
  need(Number.isFinite(threshold) && threshold >= 0, 'invalid amplitude threshold');
  for (const row of [...train, ...held]) need(numbers(row.wave) && binary([row.label]), 'invalid waveform');
  const scores = [...new Set(held.map(row => row.group))].map(group => {
    const rows = held.filter(row => row.group === group);
    const rate = label => {
      const subset = rows.filter(row => row.label === label);
      need(subset.length > 0, 'group needs both labels');
      return mean(subset.map(row => Number(Number(Math.max(...row.wave.map(Math.abs)) >= threshold) === label)));
    };
    return { group, balancedAccuracy: mean([rate(0), rate(1)]) };
  });
  return { scores, macro: mean(scores.map(row => row.balancedAccuracy)) };
}

export function adaptation({ source, unlabeledTarget, held, tuningReads }) {
  need(numbers(source.x) && binary(source.labels) && source.x.length === source.labels.length &&
    numbers(unlabeledTarget) && numbers(held.x) && bounded(tuningReads), 'invalid adaptation fixture');
  const center = label => {
    const xs = source.x.filter((_, i) => source.labels[i] === label);
    need(xs.length > 0, 'source needs both labels');
    return mean(xs);
  };
  const fixed = mean([center(0), center(1)]);
  const score = threshold => accuracy(held.labels, held.x.map(x => Number(x >= threshold)));
  const sourceOnly = score(fixed);
  if (tuningReads.some(field => !['source.x', 'source.labels', 'target.unlabeled'].includes(field))) {
    return { sourceOnly, adapted: null, status: 'invalid tuning provenance' };
  }
  need(tuningReads.includes('target.unlabeled'), 'missing adaptation input lineage');
  const shifted = fixed + mean(unlabeledTarget) - mean(source.x);
  return { sourceOnly, adapted: score(shifted), status: 'toy-evaluation' };
}

export function familySeeds({ partitions, pinned, families, seeds, truth, outcomes, subgroupRows }) {
  const assignment = splitIndex(partitions);
  need(bounded(families) && families.length === assignment.size && unique(families.map(row => row.id)), 'invalid family manifest');
  const familyRoles = new Map();
  for (const row of families) {
    const role = assignment.get(row.id);
    need(role && id(row.family), 'invalid family member');
    need(!familyRoles.has(row.family) || familyRoles.get(row.family) === role, 'near-duplicate family crosses splits');
    familyRoles.set(row.family, role);
  }
  need(equal(partitions, pinned), 'changed pinned split IDs');
  need(seeds.length === 3 && unique(seeds) && seeds.every(Number.isSafeInteger) && equal(outcomes.map(row => row.seed), seeds), 'changed pinned seed IDs');
  need(partitions.test && equal(Object.keys(truth).sort(), [...partitions.test].sort()), 'unaligned held truth IDs');
  const scores = outcomes.map(row => {
    need(equal(Object.keys(row.predicted).sort(), [...partitions.test].sort()), 'unaligned held prediction IDs');
    return { seed: row.seed, score: accuracy(partitions.test.map(key => truth[key]), partitions.test.map(key => row.predicted[key])) };
  });
  const values = scores.map(row => row.score);
  return { splits: Object.fromEntries(Object.entries(partitions).map(([role, keys]) => [role, [...keys]])), scores,
    mean: mean(values), spread: Math.max(...values) - Math.min(...values), subgroup: subgroupAudit(subgroupRows, ['A', 'B'], 2) };
}

export function passageBenchmark({ corpus, judgments, rankings, k, caveat, answer }) {
  const ids = Object.keys(corpus);
  const rankers = Object.entries(rankings);
  need(bounded(ids) && ids.every(key => id(key) && id(corpus[key])) && rankers.length === 2 &&
    Object.keys(judgments).length === ids.length && ids.every(key => [0, 1].includes(judgments[key])) &&
    judgments[caveat] === 1 && ids.includes(caveat) && index(k, ids.length + 1) && k > 0 && id(answer.proposition), 'invalid frozen passage fixture');
  const relevant = ids.filter(key => judgments[key] === 1);
  const rows = rankers.map(([ranker, ranks]) => {
    need(bounded(ranks) && ranks.length >= k && unique(ranks) && ranks.every(key => ids.includes(key)), 'invalid recorded ranking');
    const top = ranks.slice(0, k);
    const hits = top.filter(key => judgments[key] === 1).length;
    const citedRetrieved = top.includes(answer.cite);
    return { ranker, recall: hits / relevant.length, precision: hits / k, missedCaveat: !top.includes(caveat),
      citedRetrieved, supported: citedRetrieved && corpus[answer.cite] === answer.proposition };
  });
  return { k, rows, missedByBoth: rows.every(row => row.missedCaveat) };
}

function temporal(training, cutoff) {
  need(bounded(training) && Number.isSafeInteger(cutoff), 'invalid toy time boundary');
  for (const row of training) {
    need(Number.isSafeInteger(row.observed) && Number.isSafeInteger(row.available) && row.available >= row.observed, 'invalid observation clock');
    need(row.observed <= cutoff && row.available <= cutoff, 'future training data');
  }
}

export function historyReceipt({ training, cutoff, kind, expected, predicted }) {
  temporal(training, cutoff);
  if (kind === 'description') return { status: 'unperformed', score: null };
  need(kind === 'toy-predictions', 'unknown run evidence');
  return { status: 'recomputed from toy predictions', score: accuracy(expected, predicted) };
}

export function forecastLoss({ training, cutoff, heldTime, forecast, truth, weights }) {
  temporal(training, cutoff);
  need(Number.isSafeInteger(heldTime) && heldTime > cutoff, 'invalid held time');
  const axes = ['latitude', 'longitude'];
  const { lat, lon } = truth;
  need(equal(forecast.axes, axes) && equal(truth.axes, axes) && numbers(lat) && numbers(lon) && unique(lat) && unique(lon) &&
    equal(forecast.lat, lat) && equal(forecast.lon, lon) && id(truth.units) && forecast.units === truth.units &&
    forecast.time === heldTime && truth.time === heldTime, 'misaligned grid axes, coordinates, units or time');
  const good = grid => bounded(grid) && grid.length === lat.length && grid.every(row => numbers(row) && row.length === lon.length);
  need(good(forecast.values) && good(truth.values) && numbers(weights) && weights.length === lat.length && weights.every(w => w > 0), 'invalid grid shape or weights');
  return sum(truth.values.map((row, i) => weights[i] * sum(row.map((x, j) => (x - forecast.values[i][j]) ** 2)))) /
    (lon.length * sum(weights));
}

function overlap(expected, predicted) {
  need(binary(expected) && binary(predicted) && expected.length === predicted.length, 'unaligned masks');
  const union = sum(expected.map((value, i) => Number(!!(value || predicted[i]))));
  need(union > 0, 'undefined overlap');
  return sum(expected.map((value, i) => value * predicted[i])) / union;
}

export function sceneScore({ trainScenes, heldScenes, image, mask, predicted }) {
  disjoint(trainScenes, heldScenes, 'duplicate scene crosses splits');
  need(heldScenes.includes(image.scene) && id(image.id) && mask.image === image.id &&
    equal(mask.origin, image.origin) && numbers(image.origin) && image.origin.length === 2 &&
    index(image.width, 9) && index(image.height, 9) && image.width * image.height > 0 &&
    mask.width === image.width && mask.height === image.height && mask.values.length === image.width * image.height, 'misplaced mask');
  return overlap(mask.values, predicted);
}

export function volumeScore({ trainPatients, heldPatients, image, label, normalizer, use }) {
  disjoint(trainPatients, heldPatients, 'patient crosses splits');
  need(heldPatients.includes(image.patient) && id(image.id) && label.image === image.id && numbers(image.affine) &&
    image.affine.length === 6 && equal(image.affine, label.affine) && equal(image.shape, label.shape) &&
    bounded(image.shape) && image.shape.length === 2 && image.shape.every(n => index(n, 9) && n > 0) &&
    numbers(image.values) && binary(label.values) && image.values.length === image.shape[0] * image.shape[1] &&
    image.values.length === label.values.length, 'geometry or label mismatch');
  need(use.mode === 'frozen' && id(normalizer.version) && use.version === normalizer.version &&
    equal(normalizer.fitPatients, trainPatients), 'refit or normalizer lineage not allowed');
  const [min, max] = normalizer.range;
  need(numbers(normalizer.range) && normalizer.range.length === 2 && max > min && image.domain === normalizer.domain &&
    image.values.every(value => value >= min && value <= max), 'outside frozen normalization domain');
  return overlap(label.values, image.values.map(value => Number((value - min) / (max - min) >= 0.5)));
}
