import { segmentationReview } from './check-denominator-alignment-and-metric-receipts.mjs';
import { treeReceipt } from './check-frozen-prediction-and-comparator-receipts.mjs';

const need = (ok, why) => { if (!ok) throw new Error(why); };
const bounded = (rows, min = 1) => Array.isArray(rows) && rows.length >= min && rows.length <= 32;
const text = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 240;
const ids = values => values.every(text) && new Set(values).size === values.length;
const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const binary = x => x === 0 || x === 1;

export function exposureReceipt({ benchmark, corpus, reviews }) {
  const channels = ['training', 'public-release'];
  need(bounded(benchmark) && bounded(corpus) && bounded(reviews, 0), 'invalid corpus size');
  need(ids(benchmark.map(r => r.id)) && benchmark.every(r => text(r.text) && binary(r.truth) && binary(r.predicted) &&
    bounded(r.checked, 0) && ids(r.checked) && r.checked.every(k => channels.includes(k))), 'invalid benchmark records');
  need(ids(corpus.map(r => r.id)) && corpus.every(r => text(r.text) && channels.includes(r.channel)) &&
    channels.every(k => corpus.some(r => r.channel === k)), 'invalid source records');
  const words = s => s.toLowerCase().trim().split(/\s+/u);
  const candidates = benchmark.flatMap(item => corpus.flatMap(source => {
    const a = words(item.text), b = words(source.text);
    const exact = a.join(' ') === b.join(' ');
    const union = new Set([...a, ...b]);
    const similarity = [...new Set(a)].filter(w => b.includes(w)).length / union.size;
    return exact || similarity >= 0.6 ? [{ itemId: item.id, sourceId: source.id,
      channel: source.channel, match: exact ? 'exact' : 'near', similarity }] : [];
  }));
  const samePair = (a, b) => a.itemId === b.itemId && a.sourceId === b.sourceId;
  need(reviews.every((r, i) => ['confirmed', 'rejected'].includes(r.decision) && text(r.reason) &&
    candidates.some(c => samePair(c, r)) && reviews.findIndex(v => samePair(v, r)) === i), 'invalid review ledger');
  const reviewed = candidates.map(c => {
    const review = reviews.find(r => samePair(c, r));
    return { ...c, decision: review?.decision ?? 'pending', reason: review?.reason ?? null };
  });
  const classified = benchmark.map(item => {
    const matches = reviewed.filter(c => c.itemId === item.id);
    const exposure = matches.some(c => c.decision === 'confirmed') ? 'exposed' :
      channels.every(k => item.checked.includes(k)) && matches.every(c => c.decision === 'rejected') ? 'clean' : 'unknown';
    return { id: item.id, exposure, correct: item.truth === item.predicted };
  });
  const groups = Object.fromEntries(['exposed', 'clean', 'unknown'].map(group => {
    const rows = classified.filter(r => r.exposure === group);
    return [group, { count: rows.length, correct: rows.filter(r => r.correct).length, accuracy: mean(rows.map(r => +r.correct)) }];
  }));
  return { candidates: reviewed, classified, groups };
}

export function subjectMaskReceipt({ grid, labelMap, train, cases }) {
  need(Array.isArray(grid.shape) && grid.shape.length === 3 && grid.shape.every(n => Number.isInteger(n) && n >= 1 && n <= 16) &&
    bounded(labelMap.labels) && ids(labelMap.labels.map(r => r.id)) && bounded(train) && bounded(cases) &&
    ids(cases.map(r => r.subject)), 'invalid toy volume panel');
  const held = cases.map(({ id, subject }) => ({ id, subject }));
  const labelIds = labelMap.labels.map(r => r.id);
  const subjects = cases.map(({ subject, reference, prediction }) => {
    for (const record of [reference, prediction]) {
      need(Object.keys(record.masks).length === labelIds.length && labelIds.every(id => Object.hasOwn(record.masks, id)), 'invalid class ID');
      const size = grid.shape.reduce((a, b) => a * b, 1);
      need(labelIds.every(id => Array.isArray(record.masks[id]) && record.masks[id].length === size &&
        [...record.masks[id]].every(binary)), 'invalid binary mask');
    }
    const matching = segmentationReview({ grid, labelMap }, train, held, reference, prediction);
    const classes = labelIds.map(id => {
      const a = reference.masks[id], b = prediction.masks[id];
      const denominator = a.filter(Boolean).length + b.filter(Boolean).length;
      return { id, dice: denominator ? 2 * a.filter((x, i) => x && b[i]).length / denominator : null };
    });
    return { subject, classes, dice: mean(classes.flatMap(r => r.dice === null ? [] : [r.dice])), matching };
  });
  return { subjects, dice: mean(subjects.flatMap(r => r.dice === null ? [] : [r.dice])),
    policy: 'omit jointly empty masks; one-sided empty scores zero; macro mean of nonempty classes then scored subjects' };
}

export function spatialHandoff({ regions, rows, model }) {
  need(bounded(regions) && bounded(rows) && ids(regions.map(r => r.id)) && ids(rows.map(r => r.id)) &&
    text(model.revision) && text(model.licenseRevision), 'invalid handoff manifest');
  const bounds = new Map(regions.map(r => {
    need(Array.isArray(r.xy) && r.xy.length === 2 && r.xy.every(x => Number.isSafeInteger(x) && x >= 0), 'invalid slide coordinate');
    return [r.id, r.xy];
  }));
  const records = rows.map(({ id, region, origin, label, value }) => {
    need(bounds.has(region) && ['model', 'independent-count'].includes(origin) && Number.isFinite(value), 'invalid spatial evidence');
    const predicted = origin === 'model';
    const observedLabel = predicted ? 'predicted' : 'measured';
    return { id, region, xy: [...bounds.get(region)], origin, declaredLabel: label, evidenceType: observedLabel, value,
      provenance: predicted ? { revision: model.revision, licenseRevision: model.licenseRevision } : null,
      issue: label === observedLabel ? null : 'label disagrees with origin' };
  });
  return { model: { revision: model.revision, licenseRevision: model.licenseRevision }, records };
}

export function stagedValidation({ development, discrimination, externalCalibration = null }) {
  need(bounded(development) && ids(development) && bounded(discrimination.ids) && ids(discrimination.ids) &&
    Number.isFinite(discrimination.auc) && discrimination.auc >= 0 && discrimination.auc <= 1, 'invalid evidence record');
  const independent = discrimination.ids.every(id => !development.includes(id));
  return { stages: [
    { stage: 'internal-development', status: 'recorded', count: development.length },
    { stage: 'independent-discrimination', status: independent ? 'recorded' : 'overlap', auc: independent ? discrimination.auc : null },
    { stage: 'external-calibration', status: externalCalibration === null ? 'missing' : 'requires-review',
      next: 'Reserve a separate target-cohort ledger and check agreement of predicted and observed frequencies.' },
    { stage: 'validated-use', status: 'withheld' },
  ], validatedUse: false };
}

export function tabularDiagnostics(input, plottedRank, oobCheckpoints = []) {
  const receipt = treeReceipt(input);
  need(bounded(plottedRank) && plottedRank.length === receipt.rank.length &&
    plottedRank.every(({ feature, rank }, i) => rank === i + 1 && feature === receipt.rank[i]), 'plotted rank mismatch');
  need(bounded(oobCheckpoints, 0) && (input.kind === 'classify' || oobCheckpoints.length === 0), 'invalid OOB checkpoints');
  const oob = oobCheckpoints.map(({ trees, rows }, i) => {
    need(Number.isSafeInteger(trees) && trees > (oobCheckpoints[i - 1]?.trees ?? 0) && bounded(rows) && ids(rows.map(r => r.id)), 'invalid OOB panel');
    if (i) {
      const prior = new Map(oobCheckpoints[0].rows.map(r => [r.id, r.truth]));
      need(rows.length === prior.size && rows.every(r => prior.get(r.id) === r.truth), 'changed OOB cohort');
    }
    const { minorityOob } = treeReceipt({ ...input, oob: rows });
    const majority = rows.filter(r => r.truth === 0);
    const observed = majority.filter(r => r.predicted !== null);
    const classes = [minorityOob, { eligible: majority.length, observed: observed.length,
      errors: observed.length ? observed.filter(r => r.predicted !== r.truth).length : null }];
    return { trees, groups: classes.map(({ eligible, observed, errors }, j) => ({
      group: j === 0 ? 'minority' : 'majority', eligible, observed, errors, rate: observed ? errors / observed : null,
    })) };
  });
  return { ...receipt, importanceType: 'gain', interpretation: 'Not causal; correlated inputs can share or displace importance.', oob };
}

export function moderationReceipt(rows) {
  need(bounded(rows) && ids(rows.map(r => r.id)), 'invalid screen panel');
  return Object.fromEntries(['prompt', 'output'].map(stage => {
    const relevant = stage === 'prompt' ? 'prompt-review' : 'output-review';
    const labels = ['clear', relevant];
    const records = rows.map(row => {
      const { policyLabel, screenLabel } = row[stage];
      need(labels.includes(policyLabel) && (screenLabel === null || labels.includes(screenLabel)), 'invalid stage policy label');
      return { id: row.id, policyLabel, screenLabel, disposition: screenLabel ?? 'unavailable' };
    });
    const scored = records.filter(r => r.screenLabel !== null);
    return [stage, { records, eligible: rows.length, observed: scored.length,
      accuracy: mean(scored.map(r => +(r.policyLabel === r.screenLabel))) }];
  }));
}
