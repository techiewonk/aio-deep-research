import { createHash } from 'node:crypto';
import { checkAttempts } from './check-attempts.mjs';
import { reconcileReturn } from './check-declared-job-return-and-failure-mitigation.mjs';
import { reconcileResults, iterationReceipt } from './check-synthetic-experiment-receipts.mjs';

const token = x => typeof x === 'string' && /^[a-z0-9][a-z0-9._:/#-]{0,95}$/i.test(x);
const count = x => Number.isSafeInteger(x) && x >= 0;
const positive = x => count(x) && x > 0;
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const sha = x => createHash('sha256').update(x, 'utf8').digest('hex');
const list = x => Array.isArray(x) && x.length <= 64;
const need = (ok, msg) => { if (!ok) throw new Error(msg); };
function index(rows) {
  need(list(rows), 'Expected a bounded record list');
  const map = new Map();
  for (const row of rows) {
    need(token(row?.id) && !map.has(row.id), 'Invalid or duplicate record ID');
    map.set(row.id, row);
  }
  return map;
}

// Inspect append-only, already-captured attempts and separate retry intents. Never schedule.
export function inspectBatch({ cap, conditions, attempts, intents, observations = [] }) {
  const plan = index(conditions), seen = index(attempts), pending = index(intents);
  const resolutions = new Map();
  for (const row of index(observations).values()) {
    const attempt = seen.get(row.attempt);
    need(attempt?.state === 'unconfirmed' && attempt.condition === row.condition && attempt.seed === row.seed &&
      !resolutions.has(row.attempt) && ['completed', 'resource-failed'].includes(row.state) && token(row.ref),
    'Unbound or duplicate terminal observation');
    resolutions.set(row.attempt, row);
  }
  const wave = new Map();
  for (const condition of plan.values()) {
    const { id, wave: n, seeds, needs } = condition;
    need(positive(n) && list(seeds) && seeds.length && seeds.every(count) && new Set(seeds).size === seeds.length &&
      list(needs) && new Set(needs).size === needs.length &&
      needs.every(dep => plan.has(dep) && plan.get(dep).wave < n), 'Invalid condition seeds or wave dependencies');
    if (!wave.has(n)) wave.set(n, []);
    wave.get(n).push(id);
  }
  const slot = (row) => {
    const condition = plan.get(row.condition);
    need(condition?.seeds.includes(row.seed), 'Unplanned condition or seed');
    return [JSON.stringify([row.condition, row.seed]), condition.seeds.indexOf(row.seed) + 1];
  };
  const terminal = [], latest = new Map(), inflight = [], resourceFailures = [];
  for (const row of seen.values()) {
    const [key, repeat] = slot(row);
    const prior = latest.get(key);
    const prereq = resolutions.get(prior?.id);
    need(prior ? prior.state === 'resource-failed' && row.retryOf === prior.id && row.retryAfter === prereq?.id
      : row.retryOf === undefined && row.retryAfter === undefined, 'Attempt overlaps or does not reference the preceding resource failure');
    need(['completed', 'resource-failed', 'unconfirmed'].includes(row.state) && token(row.ref), 'Invalid attempt evidence');
    const resolved = resolutions.get(row.id);
    const state = resolved?.state ?? row.state;
    latest.set(key, { ...row, state });
    if (state === 'unconfirmed') inflight.push(row.id);
    else {
      const pass = state === 'completed';
      if (!pass) resourceFailures.push(row.id);
      terminal.push({ id: row.id, repeat, condition: row.condition, execution: pass ? 'completed' : 'failed',
        qc: pass ? 'passed' : 'not-checked', outcome: pass ? (resolved ?? row).outcome : 'not-assessed' });
    }
  }
  // An unconfirmed attempt reserves capacity but is not relabeled a terminal failure or success.
  const ledger = checkAttempts({ schemaVersion: 1, kind: 'computational-attempt-ledger', cap,
    conditions: conditions.map(row => ({ id: row.id, repeats: row.seeds.length })), attempts: terminal });
  const complete = id => plan.get(id).seeds.every(seed => latest.get(JSON.stringify([id, seed]))?.state === 'completed');
  const states = conditions.map(({ id, wave: n, needs, seeds }) => {
    const blockedBy = [...new Set([...needs, ...[...wave].filter(([k]) => k < n).flatMap(([, ids]) => ids)])]
      .filter(dep => !complete(dep));
    return { id, wave: n, blockedBy, complete: complete(id), seeds: seeds.map(seed => {
      const row = latest.get(JSON.stringify([id, seed]));
      return { seed, attempt: row?.id ?? null, state: row?.state ?? (blockedBy.length ? 'blocked' : 'unrun') };
    }) };
  });
  const retryIntents = [...pending.values()].map(intent => {
    const [key] = slot(intent);
    const sameConditionInFlight = [...latest.values()].some(row => row.condition === intent.condition && row.state === 'unconfirmed');
    const current = latest.get(key);
    return { id: intent.id, current: current?.id ?? null,
      disposition: sameConditionInFlight ? 'ambiguous/in-flight' : current?.state === 'completed' ? 'already-completed' : 'held-for-review' };
  });
  return { attempts: structuredClone(attempts), observations: structuredClone(observations), conditions: states, retryIntents, resourceFailures,
    charged: ledger.attempts, reserved: inflight.length, unconfirmed: inflight, cap,
    remaining: Math.max(0, cap - ledger.attempts - inflight.length),
    capExceeded: ledger.attempts + inflight.length > cap, proposedActions: [] };
}

// The underlying return checker checks image, resources and bytes. Also bind each output to its own job record.
export function inspectReturn(plan, snapshots, outputs) {
  need(list(snapshots) && list(plan.outputs) && list(outputs), 'Expected bounded return records');
  const byName = index(outputs);
  need(outputs.every(row => plan.outputs.includes(row.id) && token(row.jobId) &&
    typeof row.content === 'string' && row.content.length <= 65536), 'Invalid returned output record');
  const mismatched = outputs.filter(row => row.jobId !== plan.jobId).map(row => `output:${row.id}:job-id`);
  if (snapshots.some(row => row?.jobId !== plan.jobId)) {
    return { reportedStatus: snapshots.at(-1)?.status ?? 'unknown', closure: 'discrepant',
      discrepancies: ['status:job-id', ...mismatched], deployment: 'not-established' };
  }
  const bound = new Map([...byName.values()].filter(row => row.jobId === plan.jobId).map(row => [row.id, row.content]));
  const receipt = reconcileReturn(plan, snapshots, bound);
  return { ...receipt, discrepancies: [...receipt.discrepancies, ...mismatched] };
}

export function reviewRecovery({ revision, asOfDay, recovery, consumers, prevention }) {
  need(token(revision) && count(asOfDay) && token(recovery?.owner) && token(recovery?.incidentRef) &&
    token(prevention?.id) && token(prevention.owner) && token(prevention.check) && positive(prevention.dueDay),
  'Invalid recovery or preventive action declaration');
  const checked = row => row?.revision === revision && row.status === 'passed' && token(row.ref);
  const restored = checked(recovery.check);
  const downstream = [...index(consumers).values()].map(row => ({ id: row.id,
    status: restored && row.exportRevision === revision && checked(row.rebuild) ? 'rebuilt-in-fixture' : 'held' }));
  const verified = prevention.implementedRevision === revision && checked(prevention.verification) &&
    prevention.verification.check === prevention.check;
  return { revision, incidentRef: recovery.incidentRef, responseOwner: recovery.owner,
    service: restored ? 'temporarily-restored-in-fixture' : 'recovery-unverified', downstream,
    prevention: { id: prevention.id, owner: prevention.owner, check: prevention.check, dueDay: prevention.dueDay,
      status: verified ? 'verified-in-fixture' : asOfDay > prevention.dueDay ? 'open-overdue' : 'open' } };
}

export function reviewAnalysis({ plan, runs, claims, revision, reruns, figures }) {
  need(token(revision), 'Expected a current analysis revision');
  const core = reconcileResults({ plan, runs, claims });
  const byRun = index(runs);
  const reproductions = [...index(reruns).values()].map(rerun => {
    const run = byRun.get(rerun.test);
    need(run?.execution === 'completed' && rerun.output === run.locator && token(rerun.ref) &&
      token(rerun.interpretationRevision) && Number.isFinite(rerun.value) &&
      Number.isFinite(rerun.tolerance) && rerun.tolerance >= 0, 'Invalid reproduction evidence');
    const error = Math.abs(rerun.value - run.value);
    return { id: rerun.id, test: rerun.test, error, withinTolerance: error <= rerun.tolerance,
      ref: rerun.ref, stale: rerun.interpretationRevision !== revision };
  });
  const figureChecks = [...index(figures).values()].map(figure => {
    const run = byRun.get(figure.test);
    const pValue = x => Number.isFinite(x) && x >= 0 && x <= 1;
    need(run?.execution === 'completed' && positive(run.independentN) && positive(figure.displayN) &&
      token(run.unit) && token(figure.unit) && token(figure.nRef) && token(figure.pRef) &&
      pValue(run.adjustedP) && pValue(figure.p) && ['adjusted', 'unadjusted'].includes(figure.pKind), 'Invalid figure evidence');
    return { id: figure.id, test: figure.test, blockers: [
      ...(figure.displayN !== run.independentN || figure.unit !== run.unit ? [{ code: 'independent-n-mismatch', locator: figure.nRef }] : []),
      ...(figure.pKind !== 'adjusted' || figure.p !== run.adjustedP ? [{ code: 'adjusted-p-mismatch', locator: figure.pRef }] : []),
    ] };
  });
  const claimById = index(claims);
  return { ...core, reproductions, figures: figureChecks, claims: core.claims.map(claim => {
    const test = claimById.get(claim.id).test;
    const held = reproductions.some(row => row.test === test && (row.stale || !row.withinTolerance)) ||
      figureChecks.some(row => row.test === test && row.blockers.length);
    return { ...claim, status: held && claim.status === 'confirmed-in-fixture' ? 'descriptive-only' : claim.status };
  }) };
}

export function reviewAmendment(input) {
  const base = iterationReceipt(input);
  const { revision } = input;
  const design = revision?.design, outcome = revision?.ablation;
  // Ordinals compare declared record order; they are not observations of a real clock or approvals.
  const ordered = positive(design?.order) && positive(revision?.changeOrder) && positive(outcome?.order) &&
    design.order < revision.changeOrder && revision.changeOrder < outcome.order;
  const blockers = [...base.pending,
    ...(design?.approval !== 'declared-approved' ? ['amendment-approval-not-recorded'] : []),
    ...(outcome?.review !== 'checked' || !token(outcome?.outcomeRef) ? ['outcome-review-not-recorded'] : []),
    ...(!ordered ? ['record-order-unbound'] : []),
    ...(!token(revision?.proposal) || design?.proposal !== revision.proposal || outcome?.proposal !== revision.proposal ? ['proposal-mismatch'] : [])];
  return { ...base, pending: blockers, architecture: blockers.length ? 'pending' : 'ready-for-owner-review',
    nextDecision: blockers.length ? null : { disposition: 'review-continue-or-exit', revision: base.revision,
      proposal: revision.proposal, design: base.design, outcome: outcome.outcomeRef }, action: 'none' };
}

export function reconcileCost({ unit, manifests, charges }) {
  need(token(unit), 'Expected a declared billing unit');
  const runs = index(manifests), totals = new Map(), unallocated = [], allocations = [];
  for (const row of runs.values()) {
    need(count(row.usableOutputs), 'Expected an explicit usable output count');
    totals.set(row.id, 0);
  }
  const add = (a, b) => { const total = a + b; need(count(total), 'Billing total out of range'); return total; };
  let observed = 0, allocated = 0;
  for (const charge of index(charges).values()) {
    need(charge.unit === unit && count(charge.amount), 'Invalid charge units or amount');
    observed = add(observed, charge.amount);
    if (charge.run === undefined && charge.split === undefined) {
      unallocated.push({ id: charge.id, amount: charge.amount, reason: 'untagged' });
      continue;
    }
    need(charge.run === undefined || charge.split === undefined, 'Direct and split tags conflict');
    const entries = charge.split ?? [{ id: charge.run, amount: charge.amount }];
    const parts = index(entries);
    need(parts.size && entries.every(part => runs.has(part.id) && count(part.amount)) &&
      entries.reduce((sum, part) => add(sum, part.amount), 0) === charge.amount, 'Invalid allocation or allocation does not conserve the charge');
    for (const { id, amount } of parts.values()) totals.set(id, add(totals.get(id), amount));
    allocations.push({ id: charge.id, parts: entries.map(({ id, amount }) => ({ run: id, amount })) });
    allocated = add(allocated, charge.amount);
  }
  return { unit, observed, allocated, unallocatedTotal: observed - allocated, unallocated, allocations,
    runs: [...runs.values()].map(({ id, usableOutputs }) => ({ id, usableOutputs, allocated: totals.get(id),
      costPerUsableOutput: usableOutputs > 0 ? totals.get(id) / usableOutputs : null,
      rateUnit: `${unit}/usable-output` })) };
}

export function coverGrid({ exposures, outcomes, receipts }) {
  const axis = x => list(x) && x.length > 0 && x.every(token) && new Set(x).size === x.length;
  need(axis(exposures) && axis(outcomes) && exposures.length * outcomes.length <= 64 && list(receipts), 'Expected a bounded declared grid');
  const observed = new Map();
  for (const row of receipts) {
    const key = JSON.stringify([row.exposure, row.outcome]);
    need(exposures.includes(row.exposure) && outcomes.includes(row.outcome) && !observed.has(key) && token(row.ref) &&
      (row.state === 'pass' ? ['null', 'other'].includes(row.finding) :
        ['failed', 'blocked'].includes(row.state) && row.finding === undefined), 'Invalid or repeated grid receipt');
    observed.set(key, row);
  }
  return exposures.flatMap(exposure => outcomes.map(outcome => {
    const r = observed.get(JSON.stringify([exposure, outcome]));
    return { exposure, outcome, state: r?.state ?? 'missing', finding: r?.finding ?? 'not-assessed', ref: r?.ref ?? null };
  }));
}

// Status never advances on a report alone. Limit counts captures, not elapsed time.
export function inspectStatus({ plan, observations, baseline }) {
  const { jobId, baselineJobId, metric, comparison, observationCap } = plan;
  need([jobId, baselineJobId, metric, comparison].every(token) && jobId !== baselineJobId &&
    positive(observationCap) && observationCap <= 64 &&
    list(observations) && observations.length <= observationCap, 'Invalid status plan or observation cap');
  const matches = row => {
    if (!row || row.metric !== metric || row.comparison !== comparison || !count(row.step) ||
        !Number.isFinite(row.value) || !token(row.ref) || !digest(row.digest) || typeof row.content !== 'string' ||
        row.content.length > 65536 || sha(row.content) !== row.digest) return false;
    try {
      const local = JSON.parse(row.content);
      return local?.metric === metric && local.comparison === comparison && local.step === row.step &&
        local.value === row.value && local.jobId === row.jobId && token(row.jobId);
    } catch { return false; }
  };
  const baselineMatched = baseline?.jobId === baselineJobId && matches(baseline);
  const matched = [], reviewed = [];
  for (const observation of index(observations).values()) {
    need(observation.jobId === jobId && ['running', 'completed', 'unreadable'].includes(observation.status), 'Invalid observation');
    const result = observation.result;
    const verified = observation.status !== 'unreadable' && matches(result) && result.jobId === jobId;
    const summary = { id: observation.id, status: observation.status, result: !verified ? null :
      { step: result.step, value: result.value, ref: result.ref, digest: result.digest },
    unreconciled: verified || !result || observation.status === 'unreadable' ? null :
      { ref: token(result.ref) ? result.ref : null, declaredDigest: digest(result.digest) ? result.digest : null } };
    if (verified) matched.push(summary);
    reviewed.push(summary);
  }
  const latest = reviewed.at(-1), previous = reviewed.at(-2);
  const latestMatched = latest?.result;
  const disposition = !latest || latest.status === 'unreadable' ? 'unknown' : !latestMatched ? 'unreconciled' :
    latest.status === 'completed' ? 'completed-in-fixture' : previous?.status === 'running' &&
      previous.result?.step === latestMatched.step ? 'stalled' : 'observed';
  const difference = baselineMatched && latestMatched && baseline.step === latestMatched.step ? latestMatched.value - baseline.value : null;
  return { disposition, reportedStatus: latest?.status ?? 'unknown', observations: reviewed, matched,
    verifiedCompletion: disposition === 'completed-in-fixture', delta: Number.isFinite(difference) ? difference : null,
    continuation: reviewed.length === observationCap ? 'blocked-at-cap' : 'not-authorized', action: 'none' };
}
