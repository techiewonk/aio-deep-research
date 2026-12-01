import { id, keys } from './bounded-keyed-receipt-guards.mjs';

export function auditLabelEvidence(rows, { minConfidence, minMargin } = {}) {
  const probability = n => Number.isFinite(n) && n >= 0 && n <= 1;
  if (!keys(rows) || !rows.length || !probability(minConfidence) || !probability(minMargin) || !rows.every(r =>
    id(r.batch) && id(r.condition) && id(r.reference) && keys(r.markers) && r.markers.length &&
    r.markers.every(m => id(m.source) && Number.isFinite(m.value)) && keys(r.posterior) && r.posterior.length >= 2 &&
    r.posterior.every(p => probability(p.probability)) && Math.abs(r.posterior.reduce((sum, p) => sum + p.probability, 0) - 1) < 1e-9)) {
    return { status: 'unassessed' };
  }
  const batches = new Set(rows.map(r => r.batch));
  const conditions = [...new Set(rows.map(r => r.condition))];
  const conditionSupport = conditions.map(condition => ({ condition, batches: [...new Set(rows.filter(r => r.condition === condition).map(r => r.batch))] }));
  const confounded = conditionSupport.filter(r => batches.size > 1 && r.batches.length === 1).map(r => r.condition);
  const assignments = rows.map(r => {
    const [first, second] = [...r.posterior].sort((a, b) => b.probability - a.probability);
    const supported = first.probability >= minConfidence && first.probability > second.probability && first.probability - second.probability >= minMargin;
    return { ...r, status: supported ? 'supported' : 'uncertain', label: supported ? first.id : null,
      alternatives: r.posterior.filter(p => !supported || p.id !== first.id).map(p => p.id) };
  });
  return { status: 'descriptive', conditionSupport, confounded, assignments, harmonization: 'not-established' };
}
