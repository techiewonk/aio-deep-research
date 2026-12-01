import { reviewAttempts } from './check-campaign-and-attempt-retrospective.mjs';
import { replicatePrecision, singleDeskQueue } from './check-offline-experiment-receipts.mjs';

const need = (condition, message) => { if (!condition) throw new Error(message); };
const token = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(x);
const whole = (x, max = 1_000_000) => Number.isSafeInteger(x) && x >= 0 && x <= max;
const sha = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const timestamp = x => typeof x === 'string' && Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x;
const bounded = (rows, max = 64) => Array.isArray(rows) && rows.length <= max;
function index(rows) {
  need(bounded(rows), 'Expected bounded records.');
  const found = new Map();
  for (const row of rows) {
    need(token(row?.id) && !found.has(row.id), 'Invalid or repeated record ID.');
    found.set(row.id, row);
  }
  return found;
}

// Replay supplied evidence; never release a real artifact or attest to a real reviewer.
export function reviewRecovery(plan, evidence) {
  const { owner, affectedRevision, affectedDigest, correctedDigest, revision, containment, receipts, cause, prevention } = plan;
  const consumers = index(plan.consumers);
  const rebuilds = index(evidence.rebuilds ?? []);
  need(token(owner) && token(affectedRevision) && token(revision) && affectedRevision !== revision &&
    sha(affectedDigest) && sha(correctedDigest) && affectedDigest !== correctedDigest &&
    prevention?.revision === revision && containment?.state === 'hold' && containment.owner === owner &&
    containment.digest === affectedDigest, 'Expected an owned hold and distinct pinned export revisions and digests.');
  const base = reviewAttempts(receipts, cause, prevention);
  need(base.timeline.some(row => row.receiptId === containment.receiptId), 'Hold receipt missing from the timeline.');
  const holdAt = base.timeline.find(row => row.receiptId === containment.receiptId).at;
  const lastIncidentAt = base.timeline.at(-1).at;
  for (const row of consumers.values()) need(sha(row.digest) &&
    (row.inputDigest === null || row.inputDigest === affectedDigest), 'Expected a stale input pin or an explicitly unknown pin.');
  for (const id of rebuilds.keys()) need(consumers.get(id)?.inputDigest === affectedDigest, 'Rebuild is not for a known stale consumer.');

  const passing = (check, digest, checkId, after, accountable) => check?.passed === true &&
    check.revision === revision && check.digest === digest && check.checkId === checkId &&
    token(check.reviewer) && check.reviewer !== accountable && timestamp(check.at) && check.at > after;
  const restored = passing(evidence.exportCheck, correctedDigest, 'export-qc', lastIncidentAt, owner);
  const downstream = [...consumers.values()].map(row => {
    const rebuild = rebuilds.get(row.id);
    const verified = row.inputDigest === affectedDigest;
    const recovered = verified && restored && rebuild?.inputDigest === correctedDigest && sha(rebuild.digest) &&
      rebuild.digest !== row.digest && timestamp(rebuild.at) && rebuild.at > evidence.exportCheck.at &&
      passing(rebuild.check, rebuild.digest, 'consumer-qc', rebuild.at, owner);
    return { id: row.id, affectedDigest: row.digest, impact: verified ? 'verified-stale' : 'suspected',
      state: recovered ? 'recovery-checked' : verified ? 'held' : 'investigate',
      recoveredDigest: recovered ? rebuild.digest : null, checkAt: recovered ? rebuild.check.at : null };
  });
  const verifiedImpact = downstream.filter(x => x.impact === 'verified-stale');
  const impactClear = restored && verifiedImpact.every(x => x.state === 'recovery-checked');
  const retested = restored && passing(evidence.preventionCheck, correctedDigest,
    prevention.id, evidence.exportCheck.at, prevention.owner);
  return { ...base, owner, containment: { ...containment, at: holdAt }, affectedRevision, affectedDigest,
    restoration: restored ? { state: 'checked', revision, digest: correctedDigest, check: { ...evidence.exportCheck } } : { state: 'pending' },
    verifiedImpact, suspectedImpact: downstream.filter(x => x.impact === 'suspected'),
    verifiedImpactStatus: impactClear ? 'recovery-checked' : 'open',
    prevention: { ...base.prevention, status: retested ? 'verified-in-fixture' : base.prevention.status } };
}

// Aggregate original integer minor units before any division. Unallocated money is never spread by inference.
export function reconcileRunCost({ rule, statementTotal, runs, charges }) {
  const runIndex = index(runs), chargeIndex = index(charges);
  need(rule === 'equal-by-run-id-remainder-first' && whole(statementTotal, 64_000_000), 'Missing allocation rule or statement total.');
  const outputs = new Set();
  const totals = new Map();
  for (const run of runIndex.values()) {
    const usable = index(run.usableOutputs);
    for (const id of usable.keys()) {
      need(!outputs.has(id), 'Usable output appears in more than one run.');
      outputs.add(id);
    }
    totals.set(run.id, { id: run.id, allocated: 0, usableCount: usable.size });
  }
  let observedTotal = 0;
  const unallocated = [];
  const allocations = [];
  for (const charge of chargeIndex.values()) {
    need(whole(charge.amount), 'Expected a nonnegative integral charge.');
    observedTotal += charge.amount;
    if (charge.kind === 'unallocated') {
      need(token(charge.reason), 'Unallocated line needs a reason.');
      unallocated.push({ id: charge.id, amount: charge.amount, reason: charge.reason });
      continue;
    }
    const targets = charge.kind === 'direct' ? [charge.run] : charge.runs;
    need(['direct', 'shared'].includes(charge.kind) && bounded(targets) &&
      targets.length >= (charge.kind === 'shared' ? 2 : 1) && new Set(targets).size === targets.length &&
      targets.every(id => totals.has(id)), 'Invalid charge targets.');
    const ordered = [...targets].sort();
    const base = Math.floor(charge.amount / ordered.length);
    const remainder = charge.amount % ordered.length;
    const shares = ordered.map((id, i) => {
      const amount = base + (i < remainder ? 1 : 0);
      totals.get(id).allocated += amount;
      return { id, amount };
    });
    allocations.push({ id: charge.id, shares });
  }
  const allocated = [...totals.values()].reduce((sum, run) => sum + run.allocated, 0);
  const unallocatedTotal = unallocated.reduce((sum, line) => sum + line.amount, 0);
  const reconciled = observedTotal === statementTotal && allocated + unallocatedTotal === observedTotal;
  return { rule, statementTotal, observedTotal, allocated, unallocated, unallocatedTotal, allocations, reconciled,
    rates: reconciled ? { runs: [...totals.values()].map(run => ({ ...run,
      allocatedPerUsable: run.usableCount ? run.allocated / run.usableCount : null })),
    usableCount: outputs.size, allocatedPerUsable: outputs.size ? allocated / outputs.size : null } : null };
}

export function reviewPrecision(plan, observations) {
  const points = index(plan.points), slots = index(plan.slots), captures = index(observations);
  need(whole(plan.designSeed) && Number.isSafeInteger(plan.limit) && plan.limit > 0 && plan.limit <= 100 &&
    points.size > 0 && slots.size > 0, 'Expected a bounded frozen design.');
  const seeds = new Set();
  const datasets = new Map();
  const design = [...points.values()].map(point => {
    need(Number.isSafeInteger(point.setting) && ['calibration', 'independent-test'].includes(point.split) &&
      token(point.dataset), 'Invalid design point.');
    need(!datasets.has(point.dataset) || datasets.get(point.dataset) === point.split, 'Calibration and test datasets overlap.');
    datasets.set(point.dataset, point.split);
    return { ...point, feasible: point.setting >= 1 && point.setting <= plan.limit };
  });
  const designById = index(design);
  const plannedCells = new Set();
  for (const slot of slots.values()) {
    need(designById.has(slot.cell) && whole(slot.seed) && !seeds.has(slot.seed), 'Unpinned point or repeated seed.');
    plannedCells.add(slot.cell);
    seeds.add(slot.seed);
  }
  need(plannedCells.size === designById.size, 'Each point needs a planned slot.');
  for (const row of captures.values()) {
    const slot = slots.get(row.id);
    const point = designById.get(slot?.cell);
    need(point?.feasible && row.seed === slot.seed && row.dataset === point.dataset, 'Observation is infeasible or mismatched to its slot.');
  }
  const summary = replicatePrecision(plan, observations).map(cell => {
    const point = designById.get(cell.cell);
    return { ...cell, split: point.split, dataset: point.dataset, repeats: point.feasible ? cell.repeats :
      cell.repeats.map(slot => ({ ...slot, state: 'infeasible', reason: 'outside-setting-range' })) };
  });
  return { designSeed: plan.designSeed, design, calibrationFits: summary.filter(cell => cell.split === 'calibration'),
    independentTests: summary.filter(cell => cell.split === 'independent-test') };
}

// Bounded capacity-one desk fixture, not a native simulator. A built-in loop is the only synthetic fault.
export function traceDesk({ seed, unit, tieOrder, arrivals, eventCap, timeCap, warmup = 0, zeroTimeCycle = false }) {
  need(bounded(arrivals, 32) && whole(eventCap, 128) && eventCap > 0 &&
    whole(timeCap) && timeCap > 0 && whole(warmup) && warmup < timeCap &&
    typeof zeroTimeCycle === 'boolean', 'Invalid event budget or window.');
  const { schedule } = singleDeskQueue({ seed, unit, tieOrder, arrivals });
  const events = [];
  if (zeroTimeCycle) {
    while (events.length < eventCap) events.push({ at: 0, kind: 'self-loop' });
    return { seed, unit, state: 'event-cap', events, summary: null };
  }
  const pending = schedule.flatMap(({ id, at, start, finish }) => [
    { at, kind: 'arrive', id }, { at: start, kind: 'start', id }, { at: finish, kind: 'depart', id },
  ]);
  const priority = { depart: 0, arrive: 1, start: 2 };
  pending.sort((a, b) => a.at - b.at || priority[a.kind] - priority[b.kind]);
  let occupancy = 0, maximumOccupancy = 0, waiting = 0, maximumWaiting = 0;
  for (const event of pending) {
    const stop = event.at >= timeCap ? 'time-cap' : events.length >= eventCap ? 'event-cap' : null;
    if (stop) return { seed, unit, state: stop, events, summary: null };
    if (event.kind === 'arrive') { occupancy++; waiting++; }
    if (event.kind === 'depart') occupancy--;
    if (event.kind === 'start') waiting--;
    // Same-tick starts are settled before measuring the number actually queued.
    if (event === pending.at(-1) || pending[events.length + 1].at !== event.at) {
      maximumOccupancy = Math.max(maximumOccupancy, occupancy);
      maximumWaiting = Math.max(maximumWaiting, waiting);
    }
    events.push({ ...event, occupancy, waiting });
  }
  const departures = schedule.map(row => ({ id: row.id, at: row.finish, wait: row.wait, timeInSystem: row.finish - row.at }));
  const included = schedule.filter(row => row.at >= warmup);
  return { seed, unit, state: 'complete', events, summary: { departures, maximumOccupancy, maximumWaiting,
    warmup, timeCap, includedIds: included.map(row => row.id),
    meanWait: included.length ? included.reduce((sum, row) => sum + row.wait, 0) / included.length : null } };
}

export function deskReplicationPrecision(runs) {
  need(bounded(runs, 32) && runs.length > 1, 'Expected multiple bounded planned runs.');
  const first = runs[0];
  const seeds = new Set();
  const traces = runs.map(run => {
    need(!seeds.has(run.seed) && run.unit === first.unit && (run.warmup ?? 0) === (first.warmup ?? 0) &&
      run.timeCap === first.timeCap, 'Repeat seed or incomparable measurement window.');
    seeds.add(run.seed);
    return traceDesk(run);
  });
  const means = traces.map(trace => trace.summary?.meanWait ?? null);
  const denominator = 'replication-means';
  if (means.includes(null)) return { traces, means, denominator, n: null, mean: null, se: null };
  const n = means.length;
  const mean = means.reduce((sum, value) => sum + value, 0) / n;
  const variance = means.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
  return { traces, means, denominator, n, mean, se: Math.sqrt(variance / n) };
}
