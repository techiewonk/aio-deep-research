import { id, count, keys } from './bounded-keyed-receipt-guards.mjs';

export function reconcilePairReceipts(files, expectedReference, classifier, stages) {
  if (!keys(files) || !files.length || !id(expectedReference) || !id(classifier?.reference) || !keys(stages) || stages.length < 2 ||
      !stages.every(r => count(r.count)) || !files.every(r => id(r.pair) && ['left', 'right'].includes(r.side))) return { status: 'unassessed' };
  const pairs = new Map();
  const findings = [];
  for (const { id: fileId, pair, side } of files) {
    const entry = pairs.get(pair) ?? new Map();
    if (entry.has(side)) findings.push({ id: fileId, reason: 'duplicate-side' });
    entry.set(side, fileId);
    pairs.set(pair, entry);
  }
  for (const [pair, entry] of pairs) if (entry.size !== 2) findings.push({ id: pair, reason: 'missing-mate' });
  if (classifier.reference !== expectedReference) findings.push({ reason: 'reference-mismatch', expectedReference, observed: classifier.reference });
  const attrition = stages.slice(1).map((stage, i) => ({ from: stages[i].id, to: stage.id, lost: stages[i].count - stage.count }));
  if (attrition.some(step => step.lost < 0)) findings.push({ reason: 'non-monotonic-counts' });
  return { status: findings.length ? 'flagged' : 'checked', findings, stages, attrition,
    totalLost: attrition.some(step => step.lost < 0) ? null : stages[0].count - stages.at(-1).count };
}
