import { createHash } from 'node:crypto';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const mean = values => values.reduce((sum, x) => sum + x, 0) / values.length;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const unique = (ids, name) => {
  if (ids.some(id => typeof id !== 'string' || !id) || new Set(ids).size !== ids.length) {
    throw new Error(`invalid or duplicate ${name} ID`);
  }
};

export function shiftReview({ schedule, queries, windows, k, recallFloor }) {
  unique(schedule, 'window');
  unique(windows.map(w => w.id), 'observed window');
  unique(queries.map(q => q.id), 'query');
  if (!queries.length || !Number.isInteger(k) || k < 1 || windows.some(w => !schedule.includes(w.id))) {
    throw new Error('invalid replay plan');
  }
  const missingWindows = schedule.filter(id => !windows.some(w => w.id === id));
  const observed = schedule.flatMap(id => {
    const w = windows.find(row => row.id === id);
    if (!w) return [];
    if (!w.corpus || !w.index || !w.version || !Number.isFinite(w.cost)) throw new Error('missing window lineage or cost');
    const corpusEntries = Object.entries(w.docs);
    const canonicalIds = new Set(corpusEntries.map(([, canonical]) => canonical));
    const subgroup = new Map();
    for (const { id: queryId, group, gold } of queries) {
      unique(gold, 'relevance');
      if (!gold.length || !Object.hasOwn(w.ranks, queryId)) throw new Error('missing fixed query evidence');
      const top = w.ranks[queryId].slice(0, k);
      unique(top, 'ranked record');
      if (top.some(doc => !Object.hasOwn(w.docs, doc))) throw new Error('unknown ranked record');
      const retrieved = new Set(top.map(doc => w.docs[doc]));
      const totals = subgroup.get(group) ?? { queries: 0, hits: 0, relevant: 0 };
      totals.queries++;
      totals.hits += gold.filter(doc => retrieved.has(doc)).length;
      totals.relevant += gold.length;
      subgroup.set(group, totals);
    }
    return [{ id, corpus: w.corpus, index: w.index, version: w.version, cost: w.cost,
      corpusRecords: corpusEntries.length, uniqueCanonical: canonicalIds.size,
      duplicates: corpusEntries.length - canonicalIds.size,
      extraQueries: Object.keys(w.ranks).filter(q => !queries.some(fixed => fixed.id === q)).length,
      subgroup: Object.fromEntries([...subgroup].map(([group, counts]) => [group, {
        ...counts, recall: counts.hits / counts.relevant,
      }])) }];
  });
  if (observed.length !== 2) throw new Error('expected two observed comparison windows');
  const [before, after] = observed;
  const recallDelta = Object.fromEntries(Object.entries(before.subgroup).map(([group, row]) => [group,
    after.subgroup[group].recall - row.recall]));
  const breached = Object.keys(recallDelta).filter(group => after.subgroup[group].recall < recallFloor);
  return { querySet: digest(queries), k, recallFloor, observed, missingWindows, recallDelta, breached,
    costDelta: after.cost - before.cost,
    recommendation: breached.length ? 'manual re-evaluation and rollback review' : missingWindows.length ? 'manual coverage review' : 'none',
    rollbackCandidate: breached.length ? before.version : null, executedActions: [] };
}

// A receipt over supplied fixture outputs, not an inference engine.
export function batchReceipt(tokenizer, model, inputs, outputs) {
  if (!tokenizer.revision || !model.revision || model.tokenizerRevision !== tokenizer.revision) {
    throw new Error('incompatible tokenizer/model revision');
  }
  unique(inputs.map(row => row.id), 'input row');
  if (!inputs.length || !Number.isInteger(model.maxTokens) || model.maxTokens < 1 ||
      !Number.isInteger(model.width) || model.width < 1 || inputs.some(row => !Number.isInteger(row.tokenCount) || row.tokenCount < 0) ||
      !same(inputs.map(row => row.id), outputs.map(row => row.id)) ||
      outputs.some(row => row.values.length !== model.width || !row.values.every(Number.isFinite))) {
    throw new Error('invalid batch dimensions or row mapping');
  }
  return { tokenizerRevision: tokenizer.revision, modelRevision: model.revision, shape: [outputs.length, model.width],
    rows: inputs.map(({ id, tokenCount }, outputRow) => ({ id, outputRow, tokenCount,
      keptTokens: Math.min(tokenCount, model.maxTokens), truncatedTokens: Math.max(0, tokenCount - model.maxTokens) })) };
}

export function embeddingReceipt(expected, output) {
  unique(expected.ids, 'expected row');
  unique(output.ids, 'output row');
  if (!same(expected.ids, output.ids)) throw new Error('embedding row order mismatch');
  for (const field of ['vocabularyDigest', 'checkpointDigest']) {
    if (!/^[0-9a-f]{64}$/.test(expected[field] ?? '') || expected[field] !== output[field]) {
      throw new Error(`${field} mismatch`);
    }
  }
  if (!expected.ids.length || !Number.isInteger(expected.width) || expected.width < 1 ||
      output.vectors.length !== expected.ids.length || output.vectors.some(v => v.length !== expected.width || !v.every(Number.isFinite))) {
    throw new Error('embedding dimension mismatch');
  }
  return { ids: [...output.ids], shape: [output.ids.length, expected.width], vocabularyDigest: output.vocabularyDigest,
    checkpointDigest: output.checkpointDigest, labels: output.ids.flatMap(id => Object.hasOwn(output.labels ?? {}, id)
      ? [{ id, label: output.labels[id], status: 'unverified' }] : []), scope: 'dimensions and provenance only' };
}

export function scenarioReview(plan, pairs) {
  unique(plan.map(row => row.id), 'scenario');
  if (!plan.length || !same(plan.map(row => row.id), pairs.map(row => row.id))) throw new Error('scenario membership mismatch');
  const rows = plan.map(({ id, floor }, i) => {
    const { before, after } = pairs[i];
    if (![floor, before, after].every(x => Number.isFinite(x) && x >= 0 && x <= 1)) throw new Error('noncomparable scale');
    return { id, before, after, floor, breached: after < floor };
  });
  return { before: mean(rows.map(row => row.before)), after: mean(rows.map(row => row.after)), rows };
}

export function binaryCurve(rows) {
  unique(rows.map(r => r.id), 'score row');
  if (rows.some(r => ![0, 1].includes(r.label) || !Number.isFinite(r.score))) throw new Error('invalid binary score row');
  const positives = rows.filter(r => r.label === 1);
  const negatives = rows.filter(r => r.label === 0);
  if (!positives.length || !negatives.length) throw new Error('both label classes required');
  const thresholds = [...new Set(rows.map(r => r.score))].sort((a, b) => b - a);
  const points = [{ threshold: null, fpr: 0, tpr: 0 }, ...thresholds.map(threshold => ({ threshold,
    fpr: negatives.filter(r => r.score >= threshold).length / negatives.length,
    tpr: positives.filter(r => r.score >= threshold).length / positives.length,
  }))];
  const auc = points.slice(1).reduce((sum, p, i) => sum + (p.fpr - points[i].fpr) * (p.tpr + points[i].tpr) / 2, 0);
  let pairCredit = 0;
  for (const p of positives) for (const n of negatives) pairCredit += p.score > n.score ? 1 : p.score === n.score ? 0.5 : 0;
  return { points, auc, pairAuc: pairCredit / (positives.length * negatives.length), tiePolicy: 'equal score: half credit' };
}

export function applicabilityReceipt({ descriptorRevision, range }, rows) {
  unique(rows.map(row => row.id), 'prediction');
  const [min, max] = range;
  if (!descriptorRevision || ![min, max].every(Number.isFinite) || min > max || rows.some(row => !Number.isFinite(row.value))) {
    throw new Error('invalid descriptor record');
  }
  return { descriptorRevision, range: [min, max], rows: rows.map(({ id, value, modelRevision }) => ({ id, value,
    applicability: value < min || value > max ? 'extrapolative' : 'in-range',
    modelRevision: modelRevision ?? null, provenance: modelRevision ? 'recorded' : 'unverified', validated: false })) };
}

function disjoint(train, heldOut, field) {
  const trainGroups = new Set(train.map(row => row[field]));
  if ([...train, ...heldOut].some(row => typeof row[field] !== 'string' || !row[field])) throw new Error(`missing ${field}`);
  const shared = [...new Set(heldOut.map(row => row[field]).filter(id => trainGroups.has(id)))].sort();
  if (shared.length) throw new Error(`${field} overlap: ${shared.join(', ')}`);
  unique([...train, ...heldOut].map(row => row.id), 'split row');
}

export function familyRegression(train, heldOut) {
  disjoint(train, heldOut, 'family');
  if (!train.length || !heldOut.length || [...train, ...heldOut].some(row => !Number.isFinite(row.outcome)) ||
      heldOut.some(row => !Number.isFinite(row.prediction))) throw new Error('missing regression values');
  const membership = { train: train.map(({ id, family }) => ({ id, family })),
    heldOut: heldOut.map(({ id, family }) => ({ id, family })) };
  const baseline = mean(train.map(row => row.outcome));
  return { membership, splitDigest: digest(membership), baseline,
    baselineMae: mean(heldOut.map(row => Math.abs(row.outcome - baseline))),
    predictionMae: mean(heldOut.map(row => Math.abs(row.outcome - row.prediction))) };
}

function maskPair(reference, prediction, grid) {
  const size = grid.shape.reduce((n, side) => n * side, 1);
  if (!grid.shape.length || grid.shape.some(side => !Number.isInteger(side) || side < 1) ||
      grid.origin.length !== grid.shape.length || !grid.origin.every(Number.isFinite) ||
      [reference, prediction].some(m => !same(m.shape, grid.shape) || !same(m.origin, grid.origin))) {
    throw new Error('mask geometry mismatch');
  }
  return mask => {
    if (mask?.length !== size || [...mask].some(x => x !== 0 && x !== 1)) throw new Error('invalid binary mask');
    return mask;
  };
}

function overlap(a, b) {
  return { a: a.filter(v => v).length, b: b.filter(v => v).length,
    intersection: a.filter((v, i) => v && b[i]).length };
}

export function segmentationReview({ grid, labelMap }, train, heldOut, reference, prediction) {
  disjoint(train, heldOut, 'subject');
  const validateMask = maskPair(reference, prediction, grid);
  const { revision, labels } = labelMap;
  unique(labels.map(row => row.id), 'label');
  if (!revision || !labels.length) throw new Error('missing label map');
  const rows = labels.map(({ id, parent }) => {
    for (const record of [reference, prediction]) {
      const child = validateMask(record.masks[id]);
      if (parent) {
        if (labels.find(row => row.id === parent)?.parent !== null) throw new Error('expected one-level label hierarchy');
        const parentMask = validateMask(record.masks[parent]);
        if (child.some((v, i) => v && !parentMask[i])) throw new Error('child outside parent');
      }
    }
    const counts = overlap(reference.masks[id], prediction.masks[id]);
    const union = counts.a + counts.b - counts.intersection;
    const iou = union ? counts.intersection / union : null;
    const matched = iou !== null && iou > 0.5;
    const denominator = matched ? 1 : (Number(counts.a > 0) + Number(counts.b > 0)) / 2;
    return { id, iou, matched, score: denominator ? (matched ? iou : 0) / denominator : null };
  });
  const scored = rows.filter(row => row.score !== null);
  return { labelMapRevision: revision, labelMapDigest: digest(labelMap), rows,
    score: scored.length ? mean(scored.map(row => row.score)) : null,
    policy: 'one instance per class; IoU > 0.5; omit jointly empty classes; equal class weights' };
}

export function volumeReview({ grid, train, heldOut, reference, prediction, scores, explanation, randomized }) {
  disjoint(train, heldOut, 'subject');
  const validateMask = maskPair(reference, prediction, grid);
  const counts = overlap(validateMask(reference.mask), validateMask(prediction.mask));
  if (!same(heldOut.map(row => row.id), scores.map(row => row.id)) || scores.some(row => row.score < 0 || row.score > 1)) {
    throw new Error('invalid held-out probability mapping');
  }
  const { auc } = binaryCurve(scores);
  if (!explanation.length || explanation.length !== randomized.length ||
      [...explanation, ...randomized].some(x => !Number.isFinite(x))) throw new Error('invalid explanation comparison');
  const lowBin = scores.filter(row => row.score < 0.25);
  return { grid, dice: counts.a + counts.b ? 2 * counts.intersection / (counts.a + counts.b) : null,
    discriminationAuc: auc, calibrationBrier: mean(scores.map(row => (row.score - row.label) ** 2)),
    lowProbabilityBin: { upperExclusive: 0.25, count: lowBin.length,
      meanProbability: lowBin.length ? mean(lowBin.map(row => row.score)) : null,
      observedRate: lowBin.length ? mean(lowBin.map(row => row.label)) : null },
    explanationSanity: same(explanation, randomized) ? 'failed-unchanged' : 'not-unchanged',
    independentValidation: 'unavailable' };
}

export function attachmentReview(tokens, gold, prediction) {
  const ids = tokens.map(row => row.id);
  unique(ids, 'token');
  if (ids.includes('root')) throw new Error('reserved root ID');
  for (const parse of [gold, prediction]) {
    if (!same(ids, parse.map(row => row.id))) throw new Error('parse/token alignment mismatch');
    const heads = new Map(parse.map(({ id, head }) => [id, head]));
    for (const id of ids) {
      const visited = new Set();
      for (let cursor = id; cursor !== 'root'; cursor = heads.get(cursor)) {
        if (!heads.has(cursor)) throw new Error('unknown head');
        if (visited.has(cursor)) throw new Error('attachment cycle');
        visited.add(cursor);
      }
    }
    if (parse.filter(row => row.head === 'root').length !== 1) throw new Error('expected exactly one root attachment');
  }
  let total = 0, labeled = 0, unlabeled = 0;
  tokens.forEach((token, i) => {
    if (token.punctuation) return;
    total++;
    if (gold[i].head === prediction[i].head) {
      unlabeled++;
      if (gold[i].label === prediction[i].label) labeled++;
    }
  });
  return { policy: 'validate all nodes; exclude flagged punctuation from scoring', total, unlabeled, labeled,
    uas: total ? unlabeled / total : null, las: total ? labeled / total : null };
}
