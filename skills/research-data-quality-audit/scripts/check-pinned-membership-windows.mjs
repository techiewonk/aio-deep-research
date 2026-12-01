import { unpack, indexRows, integer, list, id, counts } from './synthetic-integrity-fixture-guards.mjs';

export function auditSnapshots(expected, observed, scope) {
  const { cutoff, rows } = unpack(expected);
  const left = indexRows(rows), right = indexRows(unpack(observed));
  const cohorts = [...indexRows(unpack(scope)).values()];
  if (!integer(cutoff) || !left.size || !cohorts.length) throw new TypeError('Invalid snapshot window or scope');
  for (const row of right.values()) {
    if (row.kind !== 'closed-no-match' && (row.kind !== 'observed' || !integer(row.at))) throw new TypeError('Invalid observation');
  }
  const membership = [];
  for (const { members, window } of cohorts) {
    if (!['finalized', 'pending', 'unknown', 'failed'].includes(window) || !list(members).length ||
        members.some(key => !id(key))) throw new TypeError('Invalid cohort');
    membership.push(...members);
  }
  const uses = counts(membership);
  const byId = new Map();
  for (const key of new Set([...left.keys(), ...right.keys(), ...uses.keys()])) {
    const row = right.get(key);
    const disposition = !left.has(key) ? 'unexpected' : !row ? 'unresolved' :
      row.kind === 'closed-no-match' ? 'closed-no-match' : row.at > cutoff ? 'timing' : 'on-time';
    byId.set(key, { id: key, disposition, observation: row ? 'present' : 'absent' });
  }
  const blockers = [];
  for (const [key, item] of byId) {
    if ((uses.get(key) ?? 0) > 1) blockers.push({ id: key, reason: 'overlap' });
    if (left.has(key) && !uses.has(key)) blockers.push({ id: key, reason: 'out-of-scope' });
    if (['unexpected', 'unresolved'].includes(item.disposition)) blockers.push({ id: key, reason: item.disposition });
  }
  for (const { id: key, window } of cohorts) {
    if (window !== 'finalized') blockers.push({ cohort: key, reason: window });
  }
  const result = { pins: { expected: expected.sha256, observed: observed.sha256, scope: scope.sha256 },
    byId: [...byId.values()], blockers };
  if (blockers.length) return { ...result, state: blockers.some(item =>
    ['overlap', 'out-of-scope', 'unexpected', 'failed'].includes(item.reason)) ? 'failed' : 'unknown', total: null };
  const parts = cohorts.map(({ id: key, members }) => ({ id: key,
    numerator: members.filter(member => byId.get(member).disposition === 'on-time').length, denominator: members.length }));
  const numerator = parts.reduce((sum, part) => sum + part.numerator, 0);
  const denominator = left.size;
  return { ...result, state: 'verified', parts, total: { numerator, denominator, residual: denominator - numerator } };
}
