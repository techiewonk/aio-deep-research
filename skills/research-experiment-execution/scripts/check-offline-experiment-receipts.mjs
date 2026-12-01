import { createHash } from 'node:crypto';
import { checkCappedLedger } from './check-capped-one-factor-result-ledger.mjs';
import { replayCampaign } from './check-campaign-and-attempt-retrospective.mjs';
import { replayRegistry } from './check-local-multi-run-registry.mjs';
import { reconcileReturn } from './check-declared-job-return-and-failure-mitigation.mjs';

const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const integer = Number.isSafeInteger;
const finite = Number.isFinite;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
function byId(rows) {
  requireThat(Array.isArray(rows), 'Expected record rows.');
  const map = new Map();
  for (const row of rows) {
    requireThat(text(row?.id) && !map.has(row.id), 'Invalid or duplicate ID.');
    map.set(row.id, row);
  }
  return map;
}

// These helpers reconcile supplied fictional records. They do not attest to provenance or authorize action.
export function reviewBounded(plan, baseline, attempts) {
  requireThat(text(baseline?.fixtureCheckRef) && text(plan?.target) && plan.target === baseline.target &&
    text(plan.metric) && plan.metric === baseline.metric && finite(baseline.value) &&
    plan.evaluator === baseline.evaluator && ['min', 'max'].includes(plan.direction) &&
    plan.direction === baseline.direction, 'Missing baseline check or comparison pin mismatch.');
  return { pins: { target: plan.target, evaluator: plan.evaluator, metric: plan.metric, direction: plan.direction,
    baselineId: baseline.id, baselineValue: baseline.value, fixtureCheckRef: baseline.fixtureCheckRef },
  ...checkCappedLedger(plan, baseline, attempts) };
}

export function summarizeGrid(plan, captures) {
  const receipt = replayCampaign(plan, captures);
  const eligible = captures.filter(x => receipt.observedRanking.includes(x.id));
  return { ...receipt, aggregate: { n: eligible.length, mean: eligible.length ?
    eligible.reduce((mean, x) => mean + x.observedScore / eligible.length, 0) : null } };
}

export function allocationFollowUp(plan, allocation, followUp) {
  requireThat(integer(plan.seed) && allocation.seed === plan.seed && text(plan.metric) &&
    text(plan.batchWindow) && text(plan.followUpWindow) && plan.batchWindow !== plan.followUpWindow &&
    allocation.window === plan.batchWindow && followUp.window === plan.followUpWindow &&
    followUp.metric === plan.metric && finite(followUp.reference) && finite(followUp.observed), 'Mismatched allocation or follow-up pins.');
  const rows = byId(allocation.rows), holdout = byId(followUp.rows);
  requireThat(holdout.size > 0 && [...holdout.keys()].every(id => !rows.has(id)), 'Follow-up is not a distinct holdout.');
  const assigned = { A: 0, B: 0 };
  for (const row of rows.values()) {
    requireThat(Object.hasOwn(assigned, row.arm), 'Unknown allocation arm.');
    assigned[row.arm]++;
  }
  requireThat(['A', 'B'].every(k => integer(plan.expected?.[k]) && plan.expected[k] > 0), 'Expected exact planned arm counts.');
  const blockers = ['A', 'B'].some(k => plan.expected[k] !== assigned[k]) ? ['allocation-mismatch'] : [];
  return { seed: plan.seed, allocation: { window: allocation.window, assigned, blockers,
    causalStatus: blockers.length ? 'blocked' : 'not-assessed' }, holdout: { window: followUp.window,
    ids: [...holdout.keys()], metric: plan.metric, drift: followUp.observed - followUp.reference,
    interpretation: 'descriptive-only' } };
}

export function reconcileShards(plan, attempts) {
  requireThat(typeof plan.modelText === 'string' && typeof plan.configText === 'string', 'Expected frozen inert model and config text.');
  const modelDigest = hash(plan.modelText), configDigest = hash(plan.configText);
  const shards = byId(plan.shards), rows = byId(attempts), all = new Set(), terminal = new Map(), last = new Map();
  for (const shard of shards.values()) {
    requireThat(Array.isArray(shard.items) && shard.items.length > 0, 'Invalid shard manifest.');
    for (const id of shard.items) {
      requireThat(text(id) && !all.has(id), 'Repeated manifest item.');
      all.add(id);
    }
  }
  for (const row of rows.values()) {
    const shard = shards.get(row.shard), prior = last.get(row.shard);
    requireThat(shard && row.modelDigest === modelDigest && row.configDigest === configDigest &&
      (!prior ? row.retryOf === undefined : prior.state === 'failed' && row.retryOf === prior.id), 'Unpinned shard or invalid retry.');
    requireThat(['failed', 'completed'].includes(row.state), 'Unknown shard attempt state.');
    const results = byId(row.results);
    requireThat(row.state === 'failed' ? results.size === 0 : results.size === shard.items.length,
      'Incomplete or inconsistent shard results.');
    for (const item of results.values()) {
      requireThat(shard.items.includes(item.id) && !terminal.has(item.id) &&
        ['accepted', 'rejected'].includes(item.status) && (item.status !== 'rejected' || text(item.reason)), 'Invalid terminal outcome.');
      terminal.set(item.id, { ...item, attemptId: row.id });
    }
    last.set(row.shard, row);
  }
  const missing = [...all].filter(id => !terminal.has(id));
  return { modelDigest, configDigest, attempts: structuredClone(attempts), terminal: [...terminal.values()], missing,
    status: missing.length ? 'incomplete' : 'complete-in-fixture' };
}

export function singleDeskQueue({ seed, unit, tieOrder, arrivals }) {
  const rows = byId(arrivals);
  requireThat(integer(seed) && text(unit) && Array.isArray(tieOrder) && new Set(tieOrder).size === rows.size &&
    tieOrder.length === rows.size && tieOrder.every(id => rows.has(id)), 'Expected seed, units and exact tie order.');
  for (const row of rows.values()) requireThat(integer(row.at) && row.at >= 0 && integer(row.service) && row.service > 0,
    'Invalid arrival or service time.');
  let available = 0;
  const schedule = tieOrder.map(id => rows.get(id)).sort((a, b) => a.at - b.at).map(row => {
    const start = Math.max(row.at, available);
    available = start + row.service;
    requireThat(integer(available), 'Schedule exceeds safe integer range.');
    return { id: row.id, at: row.at, service: row.service, start, finish: available, wait: start - row.at };
  });
  return { seed, unit, tieOrder: [...tieOrder], schedule };
}

export function checkpointReview({ seed, unit, boundaries, events, saveEvery, costPerSave, overheadBudget }) {
  requireThat(integer(seed) && text(unit) && Array.isArray(boundaries) && boundaries.length >= 2 &&
    boundaries.every((x, i) => integer(x) && x >= 0 && (!i || x > boundaries[i - 1])) && Array.isArray(events) &&
    integer(saveEvery) && saveEvery > 0 && [costPerSave, overheadBudget].every(x => finite(x) && x >= 0), 'Invalid checkpoint plan.');
  const start = boundaries[0], end = boundaries.at(-1);
  requireThat(events.every(x => integer(x) && x >= start && x <= end), 'Event outside planned schedule.');
  const crossings = events.filter(x => !boundaries.includes(x));
  const saves = Math.floor((boundaries.length - 1) / saveEvery), overhead = saves * costPerSave;
  const blockers = [...(crossings.length ? ['event-crossing'] : []), ...(overhead > overheadBudget ? ['overhead-budget'] : [])];
  return { seed, unit, boundaries: [...boundaries], crossings, saves, overhead, overheadBudget, blockers,
    replayComparability: blockers.length ? 'blocked' : 'not-verified' };
}

export function completenessReview(template, run, outputs) {
  const artifact = byId(outputs).get(run.outputId);
  const blockers = [], notApplicable = [];
  for (const field of byId(template).values()) {
    const entry = Object.hasOwn(run.fields, field.id) ? run.fields[field.id] : null;
    if (entry?.state === 'not-applicable' && field.allowsNA && text(entry.reason)) notApplicable.push(field.id);
    else if (entry?.state !== 'recorded' || !text(entry.value)) blockers.push(`missing:${field.id}`);
  }
  if (!text(run.id) || !artifact || artifact.id !== run.expectedOutputId || artifact.runId !== run.id) blockers.push('output-link-mismatch');
  return { runId: run.id, blockers, notApplicable, status: blockers.length ? 'open' : 'complete-in-fixture' };
}

export function reviewLifecycle(plan, allocation, snapshots, content) {
  const returned = reconcileReturn(plan, snapshots, content);
  requireThat(allocation.jobId === plan.jobId && text(allocation.ownerRef) && finite(allocation.budget) && allocation.budget >= 0,
    'Missing declared allocation owner or budget.');
  // The held return can declare a cost or teardown, not independently verify either.
  return { allocation: structuredClone(allocation), returned, cleanup: 'unresolved', cost: 'unresolved', action: 'none' };
}

export function reviewIteration({ baseline, revision, claimId }) {
  const blockers = [];
  requireThat(text(baseline.id) && text(baseline.logRef) && text(baseline.resultRef) && text(claimId), 'Missing baseline or claim link.');
  if (!text(revision.designRef) || revision.parentId !== baseline.id) blockers.push('design-amendment-required');
  if (!text(revision.id) || revision.ablationRevision !== revision.id) blockers.push('stale-ablation');
  if (!integer(revision.thresholdAt) || !integer(revision.resultAt)) blockers.push('missing-timing');
  else if (revision.thresholdAt >= revision.resultAt) blockers.push('post-result-threshold');
  return { baseline: structuredClone(baseline), revision: structuredClone(revision), blockers,
    claim: { id: claimId, confirmatory: false, status: blockers.length ? 'open-amend-design' : 'pending-independent-review' } };
}

export function reviewTrials(parent, earlier, additions) {
  requireThat(text(parent) && Array.isArray(earlier) && Array.isArray(additions), 'Expected pinned parent and ordered trial history.');
  return [...byId([...earlier, ...additions]).values()].map(row => {
    requireThat(row.parent === parent && ['failed', 'rejected', 'null', 'gain'].includes(row.outcome) &&
      Array.isArray(row.factors) && row.factors.length > 0 && new Set(row.factors).size === row.factors.length &&
      row.factors.every(text) && ['development', 'held-out'].includes(row.split), 'Invalid parent, outcome or trial scope.');
    const blockers = [...(row.outcome !== 'gain' ? ['no-eligible-gain'] : []),
      ...(row.factors.length !== 1 ? ['combined-change'] : []), ...(row.split !== 'held-out' ? ['development-only'] : []),
      ...(!text(row.independentCheckRef) ? ['independent-check-missing'] : [])];
    return { ...structuredClone(row), blockers, confirmatory: false, status: blockers.length ? 'blocked' : 'ready-for-review' };
  });
}

export function replicatePrecision(plan, observations) {
  const slots = byId(plan.slots), results = byId(observations), cells = new Map();
  requireThat(plan.denominator === 'valid-binary-repeats' && results.size <= slots.size, 'Unsupported denominator or excess repeats.');
  for (const id of results.keys()) requireThat(slots.has(id), 'Unplanned repeat.');
  for (const slot of slots.values()) {
    requireThat(text(slot.cell) && integer(slot.seed), 'Missing cell or seed.');
    if (!cells.has(slot.cell)) cells.set(slot.cell, []);
    const row = results.get(slot.id);
    requireThat(!row || (row.state === 'failed' && text(row.reason)) ||
      (row.state === 'valid' && [0, 1].includes(row.value)), 'Invalid repeat result.');
    cells.get(slot.cell).push({ ...slot, state: row?.state ?? 'missing', value: row?.state === 'valid' ? row.value : null,
      reason: row?.state === 'failed' ? row.reason : null });
  }
  return [...cells].map(([cell, repeats]) => {
    const valid = repeats.filter(x => x.state === 'valid'), n = valid.length;
    const rate = n ? valid.reduce((sum, x) => sum + x.value, 0) / n : null;
    return { cell, repeats, planned: repeats.length, denominator: plan.denominator, n, rate,
      mcse: n > 1 ? Math.sqrt(rate * (1 - rate) / n) : null };
  });
}

export function reviewPinnedHistories(capture, query) {
  const registry = replayRegistry(capture);
  const historyPins = byId(capture.historyPins), trainings = byId(capture.checkpoints);
  const histories = registry.histories.map(history => {
    const pin = historyPins.get(history.id), training = trainings.get(history.runId);
    const checkpoint = training?.byStep ?? {};
    const wrongSteps = history.observations.map(([step]) => step).filter(step =>
      !digest(checkpoint[step]) || checkpoint[step] !== pin?.byStep?.[step]);
    return { ...history, protocol: pin?.protocol ?? null, runDigest: registry.runs.find(r => r.id === history.runId).runDigest, wrongSteps };
  });
  const included = histories.filter(h => h.protocol === query.protocol && h.split === query.split && !h.wrongSteps.length);
  const comparisons = registry.comparisons.map(row => {
    if (row.status === 'refused') return row;
    const [left, right] = [row.leftHistoryId, row.rightHistoryId].map(id => histories.find(h => h.id === id));
    const reason = left.wrongSteps.length || right.wrongSteps.length ? 'checkpoint-mismatch' :
      !text(left.protocol) || left.protocol !== right.protocol ? 'protocol-mismatch' : null;
    return reason ? { ...row, status: 'refused', reason, rows: [] } : row;
  });
  return { histories, included, comparisons, evaluations: registry.evaluations };
}
