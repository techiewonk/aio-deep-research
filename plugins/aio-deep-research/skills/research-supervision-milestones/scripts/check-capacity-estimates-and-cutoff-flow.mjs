// Pure calculations on caller-supplied fictional records; no I/O or dispatch.
const nonblank = value => typeof value === 'string' && value.trim().length > 0;
const minutes = value => Number.isSafeInteger(value) && value >= 0;
const ref = (value, label) => {
  if (!nonblank(value)) throw new Error(`Missing ${label}`);
};

export function estimateBatchWork({ basis, batches, remainingUnits, approval, actual }) {
  ref(basis, 'measurement basis');
  if (!Number.isSafeInteger(remainingUnits) || remainingUnits < 1) throw new Error('Invalid remaining units');
  const ids = new Set();
  const calibration = batches.map(({ id, evidence, basis: measuredBasis, units, activeMinutes }) => {
    ref(id, 'batch ID');
    ref(evidence, 'batch evidence');
    if (ids.has(id) || measuredBasis !== basis || !Number.isSafeInteger(units) || units < 1 ||
        !minutes(activeMinutes) || activeMinutes === 0) throw new Error('Invalid or incomparable batch');
    ids.add(id);
    return { id, evidence, units, activeMinutes, minutesPerUnit: activeMinutes / units };
  });
  const projections = calibration.map(b => (b.activeMinutes / b.units) * remainingUnits);
  const bounds = calibration.length >= 2 ? {
    min: Math.floor(projections.reduce((a, b) => Math.min(a, b))),
    max: Math.ceil(projections.reduce((a, b) => Math.max(a, b))),
  } : null;
  if (bounds && !minutes(bounds.max)) throw new Error('Projected minutes exceed supported range');
  ref(approval.id, 'approval ID');
  ref(approval.owner, 'approval owner');
  if (!['pending', 'resolved'].includes(approval.status) ||
      (approval.waitMinutes != null && !minutes(approval.waitMinutes))) throw new Error('Invalid approval record');
  let comparison = { state: 'pending' };
  if (actual != null) {
    ref(actual.evidence, 'completion evidence');
    if (!minutes(actual.activeMinutes)) throw new Error('Invalid actual minutes');
    comparison = { evidence: actual.evidence, activeMinutes: actual.activeMinutes, state: 'not-comparable' };
    if (bounds && actual.basis === basis && actual.units === remainingUnits) {
      comparison.state = actual.activeMinutes < bounds.min ? 'below-range' :
        actual.activeMinutes > bounds.max ? 'above-range' : 'within-range';
    }
  }
  return { basis, remainingUnits, calibration, activeMinutesRange: bounds,
    approval: { id: approval.id, owner: approval.owner, status: approval.status, waitMinutes: approval.waitMinutes ?? null },
    novelWork: 'unknown', comparison };
}

export function planCapacity({ capacityMinutes, tasks, gates = [] }) {
  if (!minutes(capacityMinutes)) throw new Error('Invalid capacity');
  const gateMap = new Map();
  const rows = new Map();
  for (const { id, state, evidence } of gates) {
    ref(id, 'gate ID');
    ref(evidence, 'gate evidence');
    if (gateMap.has(id) || !['pass', 'fail', 'unknown'].includes(state)) throw new Error('Invalid gate');
    gateMap.set(id, { state, evidence });
  }
  let remainingMinutes = capacityMinutes;
  for (const { id, owner, estimateMinutes, after = [], requires = [], completionEvidence } of tasks) {
    ref(id, 'task ID');
    ref(owner, 'task owner');
    if (rows.has(id) || (estimateMinutes !== null && (!minutes(estimateMinutes) || estimateMinutes === 0)) ||
        !Array.isArray(after) || !Array.isArray(requires)) throw new Error('Invalid task');
    if (after.some(dep => !rows.has(dep))) throw new Error('List all task dependencies first');
    const basis = { id, owner, estimateMinutes, after: [...after], requires: [...requires] };
    const blockers = [
      ...requires.flatMap(gate => {
        ref(gate, 'required gate ID');
        const record = gateMap.get(gate);
        return record?.state === 'pass' ? [] : [{ gate, state: record?.state ?? 'unknown', evidence: record?.evidence ?? null }];
      }),
      ...after.filter(dep => !['complete', 'ready', 'scheduled-after-prerequisite'].includes(rows.get(dep).state))
        .map(dep => ({ task: dep, state: rows.get(dep).state })),
    ];
    let result;
    if (completionEvidence != null) {
      ref(completionEvidence, 'completion evidence');
      result = { state: 'complete', completionEvidence };
    } else if (blockers.length) {
      result = { state: 'blocked', reason: 'prerequisite', blockers };
    } else if (estimateMinutes === null) {
      result = { state: 'deferred', reason: 'unknown-estimate' };
    } else if (estimateMinutes > remainingMinutes) {
      result = { state: 'deferred', reason: 'insufficient-capacity', availableMinutes: remainingMinutes };
    } else {
      remainingMinutes -= estimateMinutes;
      result = { state: after.every(dep => rows.get(dep).state === 'complete') ? 'ready' : 'scheduled-after-prerequisite' };
    }
    rows.set(id, { ...basis, ...result });
  }
  return { capacityMinutes, usedMinutes: capacityMinutes - remainingMinutes, remainingMinutes, tasks: [...rows.values()] };
}

export function replanCapacity(previous, revisedInput, change) {
  ref(change, 'dated capacity or estimate change record');
  const revised = planCapacity(revisedInput);
  const prior = new Map(previous.tasks.map(({ id, state }) => [id, state]));
  const next = new Map(revised.tasks.map(({ id, state }) => [id, state]));
  return { change, previous, revised, transitions: [...new Set([...prior.keys(), ...next.keys()])]
    .filter(id => prior.get(id) !== next.get(id))
    .map(id => ({ id, from: prior.get(id) ?? null, to: next.get(id) ?? null })) };
}

const day = 86_400_000;
function utcDay(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Expected a UTC date');
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) throw new Error('Invalid UTC date');
  return ms / day;
}

export function reviewFlow({ from, asOf, histories }) {
  const cutoff = utcDay(asOf);
  const start = utcDay(from);
  if (start > cutoff) throw new Error('Invalid reporting window');
  const current = [], completed = [], blocked = [], ids = new Set();
  for (const { id, events } of histories) {
    ref(id, 'history ID');
    if (ids.has(id)) throw new Error('Duplicate history');
    ids.add(id);
    let latest, firstActive, finish, blockedSince, priorDay = -Infinity;
    for (const { date, state, evidence, blocker } of events) {
      const at = utcDay(date);
      if (at < priorDay) throw new Error('List transition dates in order');
      priorDay = at;
      if (at > cutoff) continue;
      ref(evidence, 'transition evidence');
      if (!['ready', 'active', 'blocked', 'done', 'superseded'].includes(state) ||
          (latest?.state === 'done' && state !== 'superseded') || latest?.state === 'superseded') {
        throw new Error('Invalid history before cutoff');
      }
      if (state === 'active' && firstActive === undefined) firstActive = at;
      if (state === 'done') finish = { date, evidence, at };
      if (state === 'blocked') {
        ref(blocker, 'blocker ID');
        if (latest?.state !== 'blocked' || latest.blocker !== blocker) blockedSince = { date, at };
      }
      latest = { id, date, state, evidence, ...(state === 'blocked' && { blocker }) };
    }
    if (finish && finish.at >= start) completed.push({ id, date: finish.date, evidence: finish.evidence,
      cycleDays: firstActive === undefined ? null : finish.at - firstActive });
    if (latest && !['done', 'superseded'].includes(latest.state)) current.push(latest);
    if (latest?.state === 'blocked') blocked.push({ ...latest, since: blockedSince.date, ageDays: cutoff - blockedSince.at });
  }
  const measured = completed.filter(row => row.cycleDays !== null);
  return { from, asOf, throughput: completed.length, cycleCount: measured.length,
    meanCycleDays: measured.length ? measured.reduce((sum, row) => sum + row.cycleDays, 0) / measured.length : null,
    completed, blocked, current };
}
