import { createHash } from 'node:crypto';

export const sha256 = value => createHash('sha256').update(value).digest('hex');

const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const points = value => Array.from(value);

export function at(records, record, line) {
  const body = Object.hasOwn(records, record) && records[record];
  requireThat(nonempty(body) && Number.isSafeInteger(line) && line > 0, 'Missing record or invalid line');
  const quote = body.split(/\r?\n/u)[line - 1];
  requireThat(nonempty(quote), 'No evidence at line');
  return { record, sha256: sha256(body), line, quote };
}

// Pure projections of supplied local records. No verification or authority is created here.
export function reviewPacket({ comparisonOpenedAt, reviews, amendments, dissent }) {
  const frozenReviews = reviews.map(review => ({
    ...structuredClone(review),
    label: review.sawOtherReview === false && Number.isFinite(review.submittedAt) &&
      Number.isFinite(comparisonOpenedAt) && review.submittedAt < comparisonOpenedAt
      ? 'independent' : 'non-independent',
  }));
  return {
    frozenReviews,
    amendments: amendments.map(amendment => ({ ...structuredClone(amendment), label: 'post-discussion' })),
    dissent: structuredClone(dissent),
    disposition: 'pending-authority',
  };
}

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
