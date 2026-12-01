import { traceCriterionCoverage } from './check-criterion-closure-coverage-trace.mjs';

// In-memory synthetic records only. No host, worker, filesystem, or network actions.
const stated = v => typeof v === 'string' && v.length <= 512 && Boolean(v.trim());
const pin = v => typeof v === 'string' && /^[0-9a-f]{64}$/u.test(v);
const minutes = v => Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000;
function requireRecord(ok) {
  if (!ok) throw new TypeError('Invalid bounded planning record');
}
function rows(list) {
  requireRecord(Array.isArray(list) && list.length <= 32 &&
    Array.from(list).every(row => row && typeof row === 'object' && !Array.isArray(row)));
  return list;
}
function index(list, key) {
  const result = new Map();
  for (const row of rows(list)) {
    requireRecord(stated(row[key]) && !result.has(row[key]));
    result.set(row[key], row);
  }
  return result;
}

export function reviewRoster({ revision, laneMapSha256, approval, roster, returns }) {
  requireRecord(stated(revision) && pin(laneMapSha256));
  const workers = index(roster, 'workerId');
  const received = index(returns, 'workerId');
  requireRecord(workers.size > 0 && [...received.keys()].every(id => workers.has(id)));
  const approvalState = !approval ? 'missing'
    : approval.laneMapSha256 !== laneMapSha256 || approval.revision !== revision ? 'stale'
      : approval.outcome === 'approved' ? 'recorded' : 'not-approved';
  const workerRows = [...workers.values()].map(({ workerId, preflight }) => {
    const row = received.get(workerId);
    const available = preflight?.revision === revision && preflight.laneMapSha256 === laneMapSha256 &&
      preflight.status === 'available';
    const current = row?.revision === revision && row.laneMapSha256 === laneMapSha256;
    return { workerId, preflight: available ? 'available-in-record' : 'unavailable',
      completion: !row ? 'missing' : !current ? 'stale' : stated(row.receiptId) &&
        row.status === 'completed' ? 'recorded' : 'unsubstantiated', isolation: 'unverified' };
  });
  const positions = [...received.values()].filter(row => row.revision === revision &&
    row.laneMapSha256 === laneMapSha256 && stated(row.position)).map(row => ({
    workerId: row.workerId, position: row.position,
    completion: workerRows.find(worker => worker.workerId === row.workerId).completion,
  }));
  return { approval: approvalState, workers: workerRows, positions,
    differentPositions: new Set(positions.map(row => row.position)).size > 1,
    readiness: approvalState === 'recorded' && workerRows.every(row => row.preflight !== 'unavailable')
      ? 'declared-preflight-only' : 'blocked', dispatch: 'not-performed',
    synthesis: workerRows.some(row => row.preflight === 'unavailable' || row.completion !== 'recorded')
      ? 'incomplete' : 'returns-recorded' };
}

export function assessEscalation({ kind, blocker, scope, alternative }) {
  requireRecord(stated(blocker) && stated(scope) && ['authority', 'knowledge', 'capability'].includes(kind));
  const bounded = kind === 'capability' && alternative?.scope === scope &&
    ['action', 'rationale', 'limit', 'returnCondition'].every(key => stated(alternative[key]));
  return { kind, blocker, scope, disposition: bounded ? 'propose-within-scope' : 'blocked',
    alternative: bounded ? { scope, action: alternative.action, rationale: alternative.rationale,
      limit: alternative.limit, returnCondition: alternative.returnCondition } : null,
    performed: false };
}

export function preflightRunbook({ revision, ownerId, expectedOwnerId, authorId, prerequisites, dryRun }) {
  requireRecord(stated(revision) && stated(expectedOwnerId) && stated(authorId));
  const stableOwner = stated(ownerId) && !/^(?:tbd|todo|owner|placeholder|unassigned|xxx|n\/a)$/iu.test(ownerId.trim()) &&
    !/[<>{}\[\]]/u.test(ownerId);
  const blockers = !stableOwner ? ['unresolved-owner'] : ownerId !== expectedOwnerId ? ['owner-mismatch'] : [];
  const prerequisiteChecks = [...index(prerequisites, 'id').values()].map(row => {
    requireRecord(stated(row.requiredRevision));
    const status = !stated(row.observedRevision) ? 'missing'
      : row.requiredRevision !== row.observedRevision ? 'stale' : 'current';
    return { id: row.id, status };
  });
  const receiptPresent = !blockers.length && prerequisiteChecks.every(row => row.status === 'current') &&
    dryRun?.revision === revision && dryRun.operatorId !== authorId && stated(dryRun.operatorId) &&
    stated(dryRun.receiptId) && stated(dryRun.expected) && stated(dryRun.observed) &&
    ['pass', 'fail'].includes(dryRun.outcome);
  return { blockers, prerequisiteChecks, dryRun: receiptPresent ? `${dryRun.outcome}-recorded` : 'unverified',
    preflight: blockers.length || prerequisiteChecks.some(row => row.status !== 'current') ? 'blocked' : 'declared-ready' };
}

export function reviewCloseout(traceInput, { ownerId, revision, behaviorLinks, observations,
  estimatedMinutes, observedMinutes }) {
  requireRecord(stated(ownerId) && stated(revision) && minutes(estimatedMinutes) && minutes(observedMinutes));
  // The existing trace validates exact plan, candidate, and receipt pins before parsing.
  // Supplemental declarations cannot turn a stale or unrun case into a pass.
  const trace = traceCriterionCoverage(traceInput);
  const criteria = new Map(trace.criteria.map(row => [row.id, row]));
  const evidence = index(observations, 'caseId');
  requireRecord([...evidence.keys()].every(id => trace.cases.some(row => row.id === id)));
  const unmappedBehaviorIds = [];
  for (const row of index(behaviorLinks, 'id').values()) {
    requireRecord(Array.isArray(row.criterionIds) && row.criterionIds.length <= 32 &&
      Array.from(row.criterionIds).every(stated));
    if (!row.criterionIds.length || row.criterionIds.some(id => !criteria.has(id))) unmappedBehaviorIds.push(row.id);
  }
  const caseReviews = trace.cases.map(row => {
    const note = evidence.get(row.id);
    const matchingNote = row.status === 'evidenced' && note?.revision === revision &&
      note.planSha256 === trace.planSha256 && note.receiptSha256 === trace.receiptSha256 &&
      note.candidateSha256 === trace.candidateSha256 &&
      note.criterionSha256 === criteria.get(row.criterionId).criterionSha256 && stated(note.producerId) &&
      stated(note.reviewerId) && note.reviewerId !== note.producerId && stated(note.evidenceRef) &&
      stated(note.expected) && stated(note.observed) && note.disposition === 'pass';
    return { ...row, review: matchingNote ? 'pass-recorded' : 'open', observation: note ?? null };
  });
  const openCriterionIds = trace.criteria.filter(criterion => criterion.status !== 'evidenced' ||
    caseReviews.some(row => row.criterionId === criterion.id && row.review !== 'pass-recorded')).map(row => row.id);
  return { ownerId, revision, trace, caseReviews, openCriterionIds, unmappedBehaviorIds,
    closure: openCriterionIds.length || unmappedBehaviorIds.length ? 'blocked' : 'awaiting-owner-decision',
    timing: { estimatedMinutes, observedMinutes, deviationMinutes: observedMinutes - estimatedMinutes } };
}

export function reconcileFixtureReferences(producers, steps) {
  const upstream = index(producers, 'id');
  const exported = new Map([...upstream].map(([id, row]) => {
    requireRecord(stated(row.revision) && ['pass', 'fail'].includes(row.outcome));
    const outputs = index(row.outputs, 'fixtureId');
    requireRecord([...outputs.values()].every(output => stated(output.value)));
    return [id, outputs];
  }));
  const cases = [];
  for (const step of index(steps, 'id').values()) {
    requireRecord(['pass', 'fail', 'unrun'].includes(step.outcome));
    const refs = [...index(step.references, 'id').values()].map(ref => {
      requireRecord(stated(ref.producerId) && stated(ref.revision) && stated(ref.fixtureId));
      const source = upstream.get(ref.producerId);
      const result = exported.get(ref.producerId)?.get(ref.fixtureId);
      const status = !source ? 'missing-producer' : source.revision !== ref.revision ? 'stale-producer'
        : source.outcome !== 'pass' ? 'upstream-failed' : !result ? 'missing-fixture' : 'resolved';
      return { ...ref, status, value: status === 'resolved' ? result.value : null };
    });
    cases.push({ id: step.id, recordedOutcome: step.outcome,
      status: refs.some(ref => ref.status !== 'resolved') ? 'blocked' : step.outcome, references: refs });
  }
  return cases;
}

export function assessSliceProofs(slices) {
  const byId = index(slices, 'id');
  const evidenceReady = new Set();
  return [...byId.values()].map(slice => {
    requireRecord(['dependencies', 'fixtureProducers'].every(key => Array.isArray(slice[key]) &&
      slice[key].length <= 32 && Array.from(slice[key]).every(stated) &&
      new Set(slice[key]).size === slice[key].length));
    const hiddenFixtureDependencies = slice.fixtureProducers.filter(id => id !== slice.id && !slice.dependencies.includes(id));
    const waitingOn = slice.dependencies.filter(id => !evidenceReady.has(id));
    const blockers = [...(hiddenFixtureDependencies.length ? ['hidden-fixture-dependency'] : []),
      ...(waitingOn.length ? ['prerequisite-not-evidenced-in-earlier-slice'] : []),
      ...(!stated(slice.fixtureId) ? ['fixture-not-named'] : []),
      ...(!stated(slice.independentReviewerId) || !stated(slice.ownerId) || slice.independentReviewerId === slice.ownerId ||
        slice.reviewerAvailable !== true ? ['reviewer-unavailable'] : []),
      ...(slice.requiresBaselineFailure === true && slice.baselineOutcome !== 'fail' ? ['baseline-failure-not-recorded'] : [])];
    const observed = !blockers.length && slice.candidateOutcome === 'pass' && stated(slice.candidateReceiptId);
    if (observed) evidenceReady.add(slice.id);
    return { id: slice.id, hiddenFixtureDependencies, waitingOn, blockers,
      status: blockers.length ? 'deferred' : observed ? 'pass-recorded' : 'ready-for-local-check' };
  });
}

// A fixed benign vertical slice, not a general CSV parser or a runner for supplied commands.
export function sampleFinding({ useImporter = true } = {}) {
  const fixture = 'label,count\nfern,0\nmoss,2';
  const expected = ['fern: zero count'];
  const observed = useImporter ? fixture.split('\n').slice(1).flatMap(row => {
    const [label, count] = row.split(',');
    return Number(count) === 0 ? [`${label}: zero count`] : [];
  }) : [];
  return { fixture, expected, observed, outcome: JSON.stringify(expected) === JSON.stringify(observed) ? 'pass' : 'fail' };
}

export function reconcileTopicBranches(branches, returns) {
  const assigned = index(branches, 'id');
  const supplied = index(returns, 'id');
  requireRecord(assigned.size > 0 && [...supplied.keys()].every(id => assigned.has(id)));
  const citations = new Map();
  const branchRows = [...assigned.values()].map(({ id, revision, budget }) => {
    requireRecord(stated(revision) && Number.isSafeInteger(budget) && budget > 0 && budget <= 32);
    const row = supplied.get(id);
    if (!row || row.revision !== revision) return { id, budget, status: row ? 'stale' : 'missing' };
    requireRecord(Number.isSafeInteger(row.examined) && row.examined >= 0 &&
      ['budget-exhausted', 'empty', 'completed'].includes(row.stop));
    const records = index(row.records, 'citationId');
    const consistent = records.size <= row.examined && row.examined <= budget &&
      (row.stop !== 'budget-exhausted' || row.examined === budget) &&
      (row.stop !== 'empty' || (records.size === 0 && row.examined > 0 && stated(row.coverageRef))) &&
      (row.stop !== 'completed' || (records.size > 0 && stated(row.coverageRef)));
    if (!consistent) return { id, budget, status: 'invalid-return' };
    for (const citationId of records.keys()) {
      if (!citations.has(citationId)) citations.set(citationId, []);
      citations.get(citationId).push(id);
    }
    return { id, budget, status: row.stop, examined: row.examined, returned: records.size,
      exhaustiveClaim: row.stop === 'completed' || row.stop === 'empty' ? 'declared-only' : 'none' };
  });
  return { branches: branchRows, citations: [...citations].map(([id, branchIds]) => ({ id, branchIds })),
    synthesis: branchRows.some(row => ['missing', 'stale', 'invalid-return'].includes(row.status))
      ? 'incomplete' : 'returns-reconciled', dispatch: 'not-performed' };
}
