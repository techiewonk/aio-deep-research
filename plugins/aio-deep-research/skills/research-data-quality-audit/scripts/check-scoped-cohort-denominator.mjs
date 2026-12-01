import { unique } from './toy-round-trip-comparison-helpers.mjs';

export function cohortReceipt(profile, lists) {
  const incompatible = lists.filter(list => list.study !== profile.study);
  const compatible = lists.filter(list => list.study === profile.study);
  const eligible = new Set(profile.eligibleIds);
  const denominator = unique(compatible.flatMap(list => list.sampleIds).filter(id => eligible.has(id))).length;
  return { rejectedLists: incompatible.map(list => list.id), eligibleDenominator: denominator,
    denominatorStatus: compatible.length ? 'compatible-only' : 'unassessed' };
}
