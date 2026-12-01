import { createHash } from 'node:crypto';

const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const distinct = xs => new Set(xs).size === xs.length;
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

// Rules are deliberately limited to integer thresholds over one invented feature.
export function refineRule(candidate, cutoff, development, evidence) {
  requireThat(development.length > 0 && development.every(row => row.split === 'dev'), 'refine on development only');
  const loss = min => development.filter(row => Number(row.x >= min) !== row.label).length;
  requireThat(Number.isInteger(cutoff) && loss(cutoff) < loss(candidate.min), 'no development improvement');
  return { ...candidate, min: cutoff, lineage: [...candidate.lineage, { from: candidate.min, developmentIds: development.map(row => row.id) }],
    evidence: [...candidate.evidence, evidence] };
}

export function freezeBank(revision, candidates, held) {
  requireThat(distinct(candidates.map(row => row.id)), 'duplicate candidate ID');
  requireThat(held.length > 0 && distinct(held.map(row => row.id)) && held.every(row => row.split === 'held-out'), 'invalid held-out split');
  const byMin = new Map();
  for (const { id, min, evidence, lineage } of candidates) {
    requireThat(Number.isInteger(min) && evidence.length > 0, 'invalid rule');
    if (!byMin.has(min)) byMin.set(min, { id, min, paths: [] });
    byMin.get(min).paths.push({ candidateId: id, evidence, lineage });
  }
  // Round-trip to sever mutable references before freezing and scoring.
  const bank = JSON.parse(JSON.stringify({ revision, rules: [...byMin.values()] }));
  const split = held.map(({ id, split, x, label }) => ({ id, split, x, label }));
  return { bank, split, bankDigest: digest(bank), splitDigest: digest(split) };
}

export function scoreBank({ bank, split, bankDigest, splitDigest }, cache) {
  requireThat(digest(bank) === bankDigest && digest(split) === splitDigest, 'frozen inputs changed');
  if (cache) requireThat(cache.bankDigest === bankDigest && cache.splitDigest === splitDigest, 'stale score cache');
  // Recompute even when the cache is current; the receipt binds predictions to IDs.
  return { bankDigest, splitDigest, rules: bank.rules.map(({ id, min, paths }) => {
    const predictions = split.map(row => ({ id: row.id, predicted: Number(row.x >= min), observed: row.label }));
    return { id, paths, predictions, accuracy: mean(predictions.map(p => Number(p.predicted === p.observed))) };
  }) };
}
