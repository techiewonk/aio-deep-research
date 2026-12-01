import { nonempty, points, sha256 } from './structured-evidence-primitives.mjs';

// Only exact claims in the declared fixture format are eligible for support.
export function inspectProposal(raw, source) {
  let proposal;
  try { proposal = JSON.parse(raw); }
  catch { return { state: 'malformed-json' }; }
  if (!proposal || !nonempty(proposal.field) || !Number.isFinite(proposal.value) ||
      (proposal.unit !== undefined && !nonempty(proposal.unit)) ||
      (proposal.condition !== undefined && !nonempty(proposal.condition))) {
    return { state: 'invalid-schema' };
  }
  const { field, value, unit, condition, locator } = proposal;
  if (unit === undefined) return { state: 'missing-unit', field };
  const excerpt = `${field}: ${value} ${unit}${condition === undefined ? '' : ` at ${condition}`}.`;
  const { sourceId, sha256: pin, start, end } = locator ?? {};
  const chars = points(source.text);
  if (sourceId !== source.id || pin !== sha256(source.text) || !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) || start < 0 || end <= start || end > chars.length ||
      (start > 0 && chars[start - 1] !== '\n') || (end < chars.length && chars[end] !== '\n') ||
      chars.slice(start, end).join('') !== excerpt) {
    return { state: 'unsupported', field };
  }
  return { state: 'verified-literal', field, value, unit, ...(condition === undefined ? {} : { condition }),
    locator: { sourceId, sha256: pin, start, end }, excerpt };
}

export function replayProposals(proposals, source) {
  const attempts = [];
  for (let i = 0; i < Math.min(proposals.length, 2); i++) {
    const check = inspectProposal(proposals[i], source);
    attempts.push(check);
    if (check.state === 'verified-literal') return { state: 'verified-literal', attempts, accepted: check };
  }
  return { state: 'unresolved', exhausted: attempts.length === 2, attempts, accepted: null };
}

export function compareField(field, documents) {
  return documents.map(({ source, proposals }) => {
    const candidates = proposals.map(raw => inspectProposal(raw, source))
      .filter(check => check.state === 'verified-literal' && check.field === field);
    const distinct = [...new Map(candidates.map(check => [JSON.stringify(check.locator), check])).values()];
    const selected = distinct.length === 1 ? distinct[0] : null;
    return { sourceId: source.id, field, value: selected?.value ?? null, locator: selected?.locator ?? null,
      reviewerState: selected ? 'source-matched' : proposals.length ? 'needs-review' : 'not-found',
      candidates: distinct.map(({ locator }) => locator) };
  });
}
