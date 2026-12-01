import { createHash } from 'node:crypto';
import { isDeepStrictEqual as same } from 'node:util';
export { refineRule, freezeBank, scoreBank } from './frozen-rule-bank.mjs';
export { interventionReceipt } from './activation-intervention-controls.mjs';

const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const distinct = xs => new Set(xs).size === xs.length;
const sorted = xs => [...xs].sort();
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

// The toy contract pins an axis-aligned frame, not just determinant sign.
export function scoreImageCohort(rows, geometry, { refit = false } = {}) {
  requireThat(!refit, 'refit is not authorized by the frozen fixture');
  const patients = new Map();
  for (const row of rows) {
    requireThat(same(row.geometry, geometry), `geometry mismatch: ${row.id}`);
    requireThat(!patients.has(row.patient) || patients.get(row.patient) === row.split,
      `cross-split patient: ${row.patient}`);
    patients.set(row.patient, row.split);
  }
  const held = rows.filter(row => row.split === 'held-out');
  const n = geometry.size[0] * geometry.size[1];
  requireThat(held.length > 0 && held.every(row => row.truth.length === n && row.prediction.length === n &&
    [...row.truth, ...row.prediction].every(value => value === 0 || value === 1)), 'invalid held-out arrays');
  const correct = held.reduce((sum, row) => sum + row.truth.filter((value, i) => value === row.prediction[i]).length, 0);
  const denominator = held.length * n;
  return { metric: 'pixel accuracy', ids: held.map(row => row.id), correct, denominator, score: correct / denominator };
}

// A closed phrase grammar; unknown prose is not a match or medical advice.
function meaning(text) {
  const phrase = text.toLowerCase().trim().replace(/[.!]$/, '');
  const direct = /^the (left|right) marker is (not )?visible$/.exec(phrase);
  const inverse = /^(visible|absent) on the (left|right) is the marker$/.exec(phrase);
  return direct ? { side: direct[1], visible: !direct[2] }
    : inverse ? { side: inverse[2], visible: inverse[1] === 'visible' } : null;
}

export function comparePair(first, second) {
  const a = meaning(first), b = meaning(second);
  const changes = a && b ? Object.keys(a).filter(key => a[key] !== b[key]) : [];
  return { status: !a || !b ? 'unresolved' : changes.length ? 'inconsistent' : 'paraphrase', changes,
    limitation: 'Semantic agreement does not establish clinical correctness.' };
}

const inside = ([x, y], [width, height]) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;

export function maskFromPrompts({ size, frame, pixels }, { box: [x0, y0, x1, y1], point }) {
  const [width, height] = size;
  requireThat(width * height === pixels.length && inside([x0, y0], size) && inside([x1, y1], size) &&
    inside(point, size) && point[0] >= x0 && point[0] <= x1 && point[1] >= y0 && point[1] <= y1 &&
    pixels[point[1] * width + point[0]] === 1, 'invalid shape prompt');
  // Exact toy shape: keep binary foreground inside the inclusive box.
  const bits = pixels.map((bit, i) => Number(bit === 1 && i % width >= x0 && i % width <= x1 &&
    Math.floor(i / width) >= y0 && Math.floor(i / width) <= y1));
  return { size: [...size], frame, bits };
}

export function checkMask(source, mask, reference) {
  requireThat([mask, reference].every(candidate => same(candidate.size, source.size) && candidate.frame === source.frame &&
    candidate.bits.length === source.size[0] * source.size[1] && candidate.bits.every(bit => bit === 0 || bit === 1)), 'mask frame or size mismatch');
  const intersection = mask.bits.filter((bit, i) => bit && reference.bits[i]).length;
  const union = mask.bits.filter((bit, i) => bit || reference.bits[i]).length;
  return { intersection, union, iou: union ? intersection / union : null, status: union === 0 ? 'empty' : intersection === union ? 'exact' : 'mismatch' };
}

// Only whitelisted opaque IDs and rubric values enter this toy projection.
export function adjudicateToyRatings(tasks, judgeIds, minAgreement) {
  requireThat(tasks.length === 12 && distinct(tasks.map(row => row.id)) && judgeIds.length === 2 && distinct(judgeIds) &&
    tasks.every(row => /^T\d\d$/.test(row.id)) && judgeIds.every(id => /^J[12]$/.test(id)), 'invalid toy rating design');
  const dimensions = ['accuracy', 'clarity'];
  return dimensions.map(dimension => {
    const disagree = [];
    for (const { id, ratings } of tasks) {
      const values = judgeIds.map(judge => ratings[judge]?.[dimension]);
      requireThat(values.every(value => value === 0 || value === 1), 'invalid toy rating');
      if (values[0] !== values[1]) disagree.push({ taskId: id, ratings: values });
    }
    const agreement = 1 - disagree.length / tasks.length;
    return { dimension, agreement, adjudication: agreement < minAgreement ? { judgeIds: [...judgeIds], disagree } : null };
  });
}

export function attributionReceipt(input, weights, backgrounds, claim) {
  const values = backgrounds.map(({ id, reference }) => ({ id, reference,
    contributions: weights.map((weight, i) => weight * (input[i] - reference[i])) }));
  return { input, weights, values, secondMinusFirst: values[1].contributions.map((value, i) => value - values[0].contributions[i]),
    flaggedCausalWording: /\b(?:causal|causally|cause[ds]?|causing)\b/i.test(claim), interpretation: 'reference-dependent arithmetic, not causal evidence' };
}

export function annotateCitation(cases, mention) {
  const start = mention.text.indexOf(mention.citation);
  requireThat(start >= 0 && mention.text.lastIndexOf(mention.citation) === start, 'expected one exact mention');
  const matched = cases.filter(row => row.citation === mention.citation && row.jurisdiction === mention.jurisdiction);
  return { span: [start, start + mention.citation.length], caseId: mention.jurisdiction && matched.length === 1 ? matched[0].id : null,
    status: mention.jurisdiction && matched.length === 1 ? 'resolved' : 'unresolved' };
}

// A closed toy excerpt grammar; absence is assessed only for the named marker.
export function annotateClause(excerpt, type, marker) {
  const start = excerpt.indexOf(marker);
  return { type, scope: 'excerpt', status: start < 0 ? 'not present in excerpt' : 'present in excerpt',
    span: start < 0 ? null : [start, start + marker.length] };
}

export function exactAnnotationScore(actual, gold) {
  requireThat(actual.length === gold.length && gold.length > 0, 'annotation count mismatch');
  return actual.filter((row, i) => same(row, gold[i])).length / gold.length;
}

// Train two one-dimensional centroids from declared anchor resamples and predict all IDs.
export function clusterReceipt(samples, runs, order) {
  const x = new Map(samples.map(row => [row.id, row.x]));
  requireThat(samples.length === x.size && distinct(order) && order.length === x.size && order.every(id => x.has(id)), 'consensus axis mismatch');
  requireThat(runs.length > 0 && order.length > 0, 'empty consensus fixture');
  const assignments = runs.map(({ left, right }) => {
    requireThat(left.length && right.length && [...left, ...right].every(id => x.has(id)), 'unknown resample ID');
    const a = mean(left.map(id => x.get(id))), b = mean(right.map(id => x.get(id)));
    requireThat(a < b, 'unordered anchors');
    return order.map(id => Math.abs(x.get(id) - a) <= Math.abs(x.get(id) - b) ? 0 : 1);
  });
  const scores = order.map((id, i) => {
    const rightCount = assignments.filter(row => row[i] === 1).length;
    return { id, stability: Math.max(rightCount, runs.length - rightCount) / runs.length };
  });
  const matrix = order.map((_, i) => order.map((_, j) => mean(assignments.map(row => Number(row[i] === row[j])))));
  const symbol = value => value === 1 ? '#' : value === 0 ? '.' : '~';
  const plot = [`  ${order.join(' ')}`, ...matrix.map((row, i) => `${order[i]} ${row.map(symbol).join(' ')}`)].join('\n');
  return { order, scores, matrix, plot, assignments };
}

export function auditMetric({ claimId, metricId, predictions, reference, eligibleIds }) {
  const p = new Map(predictions.map(row => [row.id, row.value]));
  const ids = reference.rows.map(row => row.id);
  requireThat(p.size === predictions.length && distinct(eligibleIds) && ids.length > 0 && distinct(ids) && ids.every(id => p.has(id)),
    'invalid reference cohort');
  const correct = reference.rows.filter(row => p.get(row.id) === row.value).length;
  return { claimId, metricId, referenceId: reference.id, referenceParents: reference.parents,
    score: correct / ids.length, correct, denominator: ids.length, ids, expectedIds: eligibleIds,
    findings: [reference.parents.includes('predictions') ? 'reference depends on predictions' : null,
      !same(sorted(ids), sorted(eligibleIds)) ? 'eligible denominator mismatch' : null].filter(Boolean) };
}

export function batchHandoff(bundle, reloaded, heldOut) {
  const { featureIds, raw, corrected } = bundle;
  requireThat(distinct(featureIds) && same(reloaded.featureIds, featureIds), 'feature axis mismatch');
  for (const layer of ['raw', 'corrected']) {
    const rows = reloaded[layer];
    requireThat(distinct(bundle[layer].map(row => row.id)) && distinct(rows.map(row => row.id)) &&
      rows.length === bundle[layer].length && bundle[layer].every(row => same(row, rows.find(r => r.id === row.id)) &&
      row.values.length === featureIds.length), `layer mismatch: ${layer}`);
  }
  requireThat(same(sorted(raw.map(row => row.id)), sorted(corrected.map(row => row.id))), 'layer ID mismatch');
  const paired = reloaded.raw.filter(row => row.batch === heldOut).map(row => ({ raw: row, corrected: reloaded.corrected.find(r => r.id === row.id) }));
  requireThat(paired.length > 0, 'unknown held-out batch');
  const labelled = paired.filter(row => row.raw.label !== null);
  const groupA = mean(paired.filter(row => row.corrected.group === 'A').map(row => row.corrected.values[0]));
  const groupB = mean(paired.filter(row => row.corrected.group === 'B').map(row => row.corrected.values[0]));
  return { heldOut, ids: paired.map(row => row.raw.id), featureIds,
    layers: { rawDigest: digest(raw), correctedDigest: digest(corrected) },
    labelError: { denominator: labelled.length, rate: mean(labelled.map(row => Number(row.raw.label !== row.corrected.transfer))) },
    groupPreservation: mean(paired.map(row => Number(row.raw.group === row.corrected.group))),
    uncertain: paired.filter(row => row.raw.label === null).map(row => ({ id: row.raw.id, transfer: row.corrected.transfer, status: 'unverified' })),
    exploratory: { status: 'descriptive only', featureId: featureIds[0], comparison: 'B minus A',
      meanDifference: groupA === null || groupB === null ? null : groupB - groupA } };
}

export function compositionReceipt(rows, { unit, heldOutFamily }) {
  const strata = { inDistribution: [], shifted: [] };
  const rejected = [];
  for (const row of rows) {
    if (row.unit !== unit) { rejected.push({ id: row.id, reason: 'target unit mismatch' }); continue; }
    requireThat(row.parts.length > 0 && distinct(row.parts.map(([name]) => name)) &&
      row.parts.every(([name, count]) => /^[A-Z][a-z]?$/.test(name) && Number.isSafeInteger(count) && count > 0) &&
      [row.prediction, row.target].every(Number.isFinite), 'invalid toy composition record');
    const composition = [...row.parts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, n]) => `${name}:${n}`).join('|');
    strata[row.family === heldOutFamily ? 'shifted' : 'inDistribution'].push({ id: row.id, composition, absoluteError: Math.abs(row.prediction - row.target) });
  }
  return { rejected, strata: Object.fromEntries(Object.entries(strata).map(([key, values]) => [key,
    { values, mae: mean(values.map(row => row.absoluteError)) }])) };
}
