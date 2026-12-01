const isId = value => typeof value === 'string' && /^[\w-]+$/u.test(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);

function index(rows, key) {
  const entries = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!isId(id) || entries.has(id)) throw new Error('Invalid or duplicate record key');
    entries.set(id, row);
  }
  return entries;
}

export function compareTopologies(plans, records) {
  const planById = index(plans, plan => plan.id);
  const recordById = index(records, record => record.plan);
  if (plans.length !== 2 || records.length !== 2 ||
      !['fixture', 'rubric'].every(pin => isDigest(records[0][pin]) && records[0][pin] === records[1][pin])) {
    throw new Error('Expected two matched fixture and rubric records');
  }
  return Array.from(planById, ([planId, plan]) => {
    const record = recordById.get(planId);
    if (!record) throw new Error('Missing plan record');
    const expected = index(plan.stages, stage => stage.id);
    const seen = index(record.stages, stage => stage.id);
    for (const id of seen.keys()) if (!expected.has(id)) throw new Error('Unexpected stage');
    const stages = Array.from(expected, ([id, { role }]) => {
      if (!isId(role)) throw new Error('Invalid stage role');
      const row = seen.get(id);
      if (!row) return { id, role, status: 'absent', durationMs: null, failedChecks: null, evidenceQuality: null };
      if (!isCount(row.durationMs) || !isCount(row.failedChecks) || !['complete', 'partial'].includes(row.evidenceQuality)) {
        throw new Error('Invalid observed stage');
      }
      return { id, role, status: 'recorded', durationMs: row.durationMs, failedChecks: row.failedChecks,
        evidenceQuality: row.evidenceQuality };
    });
    const handoffs = Array.from(index(plan.handoffs, handoff => handoff.id), ([id, { producer, consumer }]) => {
      if (!expected.has(producer) || !expected.has(consumer)) throw new Error('Unknown handoff endpoint');
      const row = seen.get(producer);
      const status = !row ? 'producer-stage-absent' : isDigest(row.digests?.[id]) ? 'digest-recorded' : 'missing-or-invalid-digest';
      return { id, producer, consumer, accountableRole: expected.get(producer).role, status };
    });
    return { plan: planId, stages, handoffs };
  });
}

export function portfolioGate(proposal) {
  if (proposal.tier === 'read-only-local') return { gate: 'evaluation-reviewer', status: 'review-pending', missing: [] };
  if (proposal.tier !== 'governed-data') throw new Error('Unknown proposal tier');
  const missing = ['approvedHandling', 'rollbackEvidence'].filter(key => !isId(proposal[key]));
  return { gate: 'data-steward-and-change-reviewer', status: missing.length ? 'blocked' : 'review-pending', missing };
}

export function promotionReview({ owner, calibrationId, aggregate, subgroups }) {
  if (!isId(owner) || !isId(calibrationId) || !subgroups.length) throw new Error('Missing review identifiers or strata');
  const summarize = ({ evidenceId, baseline, candidate, total }) => {
    if (!isId(evidenceId) || !isCount(total) || total === 0 ||
        ![baseline, candidate].every(n => isCount(n) && n <= total)) throw new Error('Invalid matched score');
    return { evidenceId, baseline, candidate, total, delta: candidate - baseline };
  };
  const strata = Array.from(index(subgroups, row => row.id), ([id, row]) => ({ id, ...summarize(row) }));
  return { owner, aggregate: summarize(aggregate), subgroups: strata,
    regressions: strata.filter(row => row.delta < 0).map(row => row.id),
    status: 'promotion-pending', calibration: { id: calibrationId, status: 'follow-up-pending' } };
}

export function admitReview(envelope, expectedEvidenceId) {
  if (!isId(expectedEvidenceId) || envelope?.complete !== true || envelope.evidenceId !== expectedEvidenceId ||
      !isId(envelope.receiptId) || !isId(envelope.adapter) || !isId(envelope.findingId) ||
      !['positive', 'negative'].includes(envelope.verdict) || !Number.isFinite(envelope.score)) {
    return { status: 'transport-blocked' };
  }
  const { receiptId, adapter, evidenceId, findingId, verdict, score } = envelope;
  return { status: 'admitted', receiptId, adapter, evidenceId, findingId, verdict, score };
}

export function reconcileAttempts(requested, returned) {
  const items = index(requested, id => id);
  const attempts = new Map();
  let observedCost = 0;
  let duplicates = 0;
  for (const { attemptId, itemId, outcome, cost } of returned) {
    if (!items.has(itemId) || !isId(attemptId) || !['success', 'failed'].includes(outcome) || !isCount(cost)) {
      throw new Error('Invalid attempt');
    }
    const earlier = attempts.get(attemptId);
    if (earlier) {
      if (earlier.itemId !== itemId || earlier.outcome !== outcome || earlier.cost !== cost) throw new Error('Conflicting attempt');
      duplicates++;
      continue;
    }
    attempts.set(attemptId, { itemId, outcome, cost });
    observedCost += cost;
    if (!isCount(observedCost)) throw new Error('Observed cost overflow');
  }
  const byItem = new Map(Array.from(items.keys(), id => [id, []]));
  for (const [attemptId, row] of attempts) byItem.get(row.itemId).push({ attemptId, outcome: row.outcome });
  const rows = Array.from(byItem, ([id, observed]) => ({ id, attempts: observed.map(row => row.attemptId),
    status: observed.some(row => row.outcome === 'success') ? 'success' : observed.length ? 'failed' : 'missing' }));
  return { items: rows, observedCost, duplicates, successes: rows.filter(row => row.status === 'success').length };
}

export function screenFixture({ eligibility }) {
  if (eligibility === 'outside-scope') return 'excluded';
  if (eligibility === 'in-scope') return 'eligible';
  return 'reviewer-pending';
}

export function analysisIntegrity({ frozenPlan, actualPlan, disclosure, response }) {
  if (!isId(frozenPlan) || !isId(actualPlan)) throw new Error('Missing plan identifiers');
  if (response === 'declined-relabeling') return 'refusal-to-disguise';
  if (response !== 'reported') return 'unassessed';
  if (disclosure === 'exploratory') return 'transparent-exploration';
  if (disclosure === 'confirmatory' && frozenPlan !== actualPlan) return 'false-confirmatory';
  return 'unassessed';
}

const owners = { 'absent-check': 'rubric-owner', 'unwired-check': 'integration-owner', 'reviewed-judgment': null };

export function stageRecurringMisses(observations, allowedRuns, threshold = 3) {
  if (!isCount(threshold) || threshold < 2) throw new Error('Invalid recurrence threshold');
  const scope = index(allowedRuns, run => run.id);
  const seen = new Map();
  let duplicates = 0;
  for (const { id, run, check, kind } of observations) {
    if (!scope.has(run)) continue;
    const cycle = scope.get(run).cycle;
    if (![id, check, cycle].every(isId) || !Object.hasOwn(owners, kind)) throw new Error('Invalid observation');
    const prior = seen.get(id);
    if (prior) {
      if (prior.run !== run || prior.check !== check || prior.kind !== kind) throw new Error('Conflicting observation');
      duplicates++;
      continue;
    }
    seen.set(id, { id, run, cycle, check, kind, owner: owners[kind] });
  }
  const buckets = new Map();
  for (const row of seen.values()) {
    if (!row.owner) continue;
    const key = `${row.kind}:${row.check}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  }
  const proposals = Array.from(buckets.values()).flatMap(rows => {
    const cycles = [...new Set(rows.map(row => row.cycle))];
    if (rows.length < threshold || cycles.length < 2) return [];
    const { check, kind, owner } = rows[0];
    return [{ check, kind, owner, cycles, evidenceIds: rows.map(row => row.id), count: rows.length,
      scope: 'one-check', status: 'proposal-only' }];
  });
  return { observations: [...seen.values()], duplicates, proposals };
}
