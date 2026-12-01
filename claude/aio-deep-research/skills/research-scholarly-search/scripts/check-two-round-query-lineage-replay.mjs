import { isDeepStrictEqual } from 'node:util';

const branchKeys = ['id', 'family', 'round', 'query', 'parent', 'expansionReason'];
const text = value => typeof value === 'string' && value.length <= 300 && Boolean(value.trim());
const hasKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

// Inputs are small, JSON-shaped offline records. The caller pins the original bytes.
export function replayLineage(plan, captures) {
  const { roundCap, attemptLimits, families, branches } = plan;
  requireThat(roundCap === 2 && Array.isArray(attemptLimits) && attemptLimits.length === 2 &&
    attemptLimits.every(n => Number.isInteger(n) && n >= 0 && n <= 3), 'Invalid two-round budget');
  requireThat(Array.isArray(families) && families.length === 3 && families.every(text) &&
    new Set(families).size === 3, 'Expected three distinct question families');
  requireThat(Array.isArray(branches) && branches.length <= 12, 'Invalid branch list');

  const byId = new Map();
  const roots = new Set();
  for (const branch of branches) {
    requireThat(hasKeys(branch, branchKeys) && text(branch.id) && text(branch.query) &&
      families.includes(branch.family) && !byId.has(branch.id), 'Invalid or duplicate branch');
    if (branch.round === 1) {
      requireThat(branch.parent === null && branch.expansionReason === null && !roots.has(branch.family),
        `Invalid root: ${branch.id}`);
      roots.add(branch.family);
    } else {
      const parent = byId.get(branch.parent);
      requireThat(branch.round === 2 && parent?.round === 1 && parent.family === branch.family &&
        text(branch.expansionReason), `Invalid expansion lineage: ${branch.id}`);
    }
    byId.set(branch.id, branch);
  }
  requireThat(roots.size === families.length, 'A question family is missing its root');

  requireThat(Array.isArray(captures) && captures.length <= attemptLimits[0] + attemptLimits[1],
    'Invalid capture list or capture count exceeds budget');
  const remaining = new Map();
  for (const capture of captures) {
    requireThat(hasKeys(capture, ['id', 'query', 'recordIds']) && !remaining.has(capture.id) &&
      byId.get(capture.id)?.query === capture.query && text(capture.query) &&
      Array.isArray(capture.recordIds) && capture.recordIds.length <= 20 && capture.recordIds.every(text),
    'Invalid, duplicate, or mismatched capture');
    remaining.set(capture.id, capture);
  }

  const receipt = { branches: [], attemptsByRound: [0, 0], stop: { afterRound: roundCap, reason: 'round-cap' } };
  const probed = new Set();
  for (const round of [1, 2]) {
    for (const branch of branches.filter(branch => branch.round === round)) {
      const index = round - 1;
      const notRunReason = round === 2 && !probed.has(branch.parent) ? 'parent-not-probed' :
        receipt.attemptsByRound[index] >= attemptLimits[index] ? 'round-attempt-limit' : null;
      if (notRunReason) {
        receipt.branches.push({ ...branch, status: 'not-run', notRunReason });
        continue;
      }
      const capture = remaining.get(branch.id);
      requireThat(capture, `Missing capture for scheduled probe: ${branch.id}`);
      remaining.delete(branch.id);
      probed.add(branch.id);
      receipt.attemptsByRound[index]++;
      receipt.branches.push({ ...branch, status: 'probed', hitCount: capture.recordIds.length,
        recordIds: [...capture.recordIds] });
    }
  }
  requireThat(remaining.size === 0, 'Capture supplied for a not-run branch');
  return receipt;
}

export function checkLineageReceipt(plan, captures, receipt) {
  requireThat(isDeepStrictEqual(receipt, replayLineage(plan, captures)),
    'Receipt does not match the planned branches, exact lineage, attempts, or stop');
}
