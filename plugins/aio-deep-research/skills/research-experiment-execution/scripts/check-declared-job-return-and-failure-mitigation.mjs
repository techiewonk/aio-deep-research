import { createHash } from 'node:crypto';

const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const resources = ['slots', 'memoryUnits'];

// Reconcile declarations and inert UTF-8 content, never remote state.
export function reconcileReturn(plan, snapshots, content) {
  if (typeof plan.jobId !== 'string' || !plan.jobId || !isDigest(plan.imageDigest) ||
      !resources.every(key => positive(plan.resources?.[key])) || !Array.isArray(plan.outputs) ||
      !plan.outputs.length || plan.outputs.some(name => typeof name !== 'string' || !name) ||
      new Set(plan.outputs).size !== plan.outputs.length || !(content instanceof Map) ||
      !Array.isArray(snapshots) || snapshots.some(row => row?.jobId !== plan.jobId)) {
    throw new Error('Expected a pinned plan and ordered snapshots for its job ID');
  }
  const current = snapshots.at(-1);
  const reportedStatus = current?.status ?? 'unknown';
  const discrepancies = [];
  if (current && current.imageDigest !== plan.imageDigest) discrepancies.push('image-digest');
  if (current && !resources.every(key => current.resources?.[key] === plan.resources[key])) {
    discrepancies.push('resources');
  }
  const outputs = plan.outputs.map(name => {
    const digest = current?.outputDigests && Object.hasOwn(current.outputDigests, name)
      ? current.outputDigests[name] : undefined;
    const bytes = content.get(name);
    const identity = !isDigest(digest) ? 'missing-or-invalid-digest'
      : !content.has(name) ? 'absent'
      : typeof bytes !== 'string' || createHash('sha256').update(bytes, 'utf8').digest('hex') !== digest
        ? 'mismatch' : 'matched';
    if (identity !== 'matched') discrepancies.push(`output:${name}:${identity}`);
    return { name, present: content.has(name), identity };
  });
  const closure = reportedStatus === 'completed' ? (discrepancies.length ? 'discrepant' : 'reviewable')
    : reportedStatus === 'failed' ? 'reported-failed' : 'incomplete';
  const cost = current?.declaredCostReceipt?.units;
  const usableCost = Number.isSafeInteger(cost) && cost >= 0;
  const budget = current?.budgetReview;
  const teardown = current?.teardownEvidence;
  return {
    observations: structuredClone(snapshots), reportedStatus, closure, discrepancies, outputs,
    teardown: teardown?.note && ['reported-completed', 'reported-failed'].includes(teardown.status)
      ? teardown.status : 'unknown',
    cost: usableCost ? { status: 'declared', units: cost } : { status: 'unresolved', units: null },
    budgetReview: ['declared-pass', 'declared-fail'].includes(budget) ? budget : 'unverified',
    deployment: 'not-established',
  };
}

export const anchors = Object.freeze({
  impact: Object.freeze({ display: 1, mislabeled: 2, lost: 3 }),
  detection: Object.freeze({ obvious: 1, comparison: 2, silent: 3 }),
});

// Grade declared effects, not reviewer scores; keep evidence and hypotheses distinct.
export function rankFailures(observations, plansByEffect = new Map()) {
  return observations.map(observation => {
    const { impact, detection, causalEvidence = [], hypothesis = null } = observation;
    if (!Object.hasOwn(anchors.impact, impact) || !Object.hasOwn(anchors.detection, detection)) {
      throw new Error('Effect does not match the frozen anchors');
    }
    const mitigation = plansByEffect.has(observation.id) ? planMitigation(plansByEffect.get(observation.id)) : null;
    return { observation: structuredClone(observation), mitigation, disposition: mitigation?.disposition ?? 'open',
      score: anchors.impact[impact] * anchors.detection[detection],
      cause: { evidence: structuredClone(causalEvidence),
        hypothesis: hypothesis === null ? null : { status: 'hypothesized', description: hypothesis } } };
  }).sort((a, b) => b.score - a.score);
}

export function planMitigation({ affectedRows, controls, budget, retests = [] }) {
  const affected = [...new Set(affectedRows)];
  if (!Number.isSafeInteger(budget) || budget < 0 || !affected.length ||
      new Set(controls.map(control => control.id)).size !== controls.length ||
      controls.some(control => !positive(control.cost) || !control.retest?.owner ||
        !control.retest?.id || !control.retest?.check)) {
    throw new Error('Expected unique controls, a budget and assigned retest checks');
  }
  const candidates = controls.map(control => ({ ...control, covered: affected.filter(row => control.covers.includes(row)) }));
  const selected = candidates.filter(control => control.cost <= budget && control.covered.length)
    .sort((a, b) => b.covered.length - a.covered.length || a.cost - b.cost)[0];
  const residualRows = affected.filter(row => !selected?.covered.includes(row));
  const receipt = selected && retests.findLast(retest => retest.controlId === selected.id &&
    retest.id === selected.retest.id);
  const retestStatus = typeof receipt?.evidence === 'string' && receipt.evidence.trim() &&
    ['passed', 'failed'].includes(receipt.status) ? receipt.status : 'unverified';
  return {
    selected: selected?.id ?? null, retest: selected ? { ...selected.retest } : null, retestStatus,
    justification: selected ? `Covers ${selected.covered.length}/${affected.length} rows at ${selected.cost}/${budget} units; maximize affordable coverage, then minimize cost.`
      : 'No affordable control covers an affected row.',
    excludedOverBudget: candidates.filter(control => control.cost > budget).map(control => control.id),
    residualRows,
    disposition: retestStatus === 'passed' && residualRows.length === 0 ? 'closed' : 'open',
  };
}
