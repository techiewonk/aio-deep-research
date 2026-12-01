import { createHash } from 'node:crypto';
import { checkAttempts } from './check-attempts.mjs';

const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);
const note = value => typeof value === 'string' && value.length <= 240 && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bounded = value => Array.isArray(value) && value.length <= 128;
const compareId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const rank = (rows, key) => [...rows].sort((a, b) => b[key] - a[key] || compareId(a, b)).map(row => row.id);

// Reconcile recorded observations only; never invoke a candidate or authorize execution.
export function replayCampaign(plan, additions, checkpoint = null) {
  if (plan?.schemaVersion !== 1 || !id(plan.id) || !Number.isSafeInteger(plan.cap) || plan.cap < 1 || plan.cap > 128 ||
      !id(plan.comparison) || !bounded(plan.candidates) || !plan.candidates.length || !bounded(additions)) {
    throw new Error('Expected a bounded version 1 campaign, frozen comparison and recorded dispositions.');
  }
  const candidates = new Map();
  for (const row of plan.candidates) {
    if (!id(row?.id) || candidates.has(row.id) || !Number.isFinite(row.plannedScore) || !record(row.settings)) {
      throw new Error('Invalid planned candidate.');
    }
    const settings = Object.entries(row.settings).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    if (!settings.length || settings.length > 16 || settings.some(([key, value]) => !id(key) || !id(value))) {
      throw new Error('Expected bounded configuration tokens.');
    }
    candidates.set(row.id, { id: row.id, plannedScore: row.plannedScore, settings });
  }
  const planSha256 = createHash('sha256').update(JSON.stringify([plan.schemaVersion, plan.id, plan.cap,
    plan.comparison, [...candidates.values()].sort(compareId)])).digest('hex');
  if (checkpoint !== null && (checkpoint?.planSha256 !== planSha256 || !bounded(checkpoint.captures))) {
    throw new Error('Resume requires the original frozen plan and retained captures.');
  }
  const captures = [...(checkpoint?.captures ?? []), ...additions];
  if (!bounded(captures)) throw new Error('Too many dispositions.');
  const seen = new Set();
  const configs = new Map();
  const attempts = [];
  const observed = [];
  const decisions = [];
  for (const row of captures) {
    const candidate = candidates.get(row?.id);
    if (!candidate || seen.has(row.id)) throw new Error('Unplanned or repeated candidate disposition.');
    seen.add(row.id);
    const config = JSON.stringify(candidate.settings);
    const existing = configs.get(config);
    if (existing ? row.status !== 'duplicate' || row.duplicateOf !== existing : row.status === 'duplicate') {
      throw new Error('A duplicate must link to the first disposition for the same configuration.');
    }
    if (!existing) configs.set(config, row.id);
    const decision = { id: row.id, status: row.status };
    if (row.status === 'duplicate') decision.duplicateOf = existing;
    if (['infeasible', 'pruned', 'failed'].includes(row.status)) {
      if (!note(row.reason)) throw new Error('Missing disposition reason.');
      decision.reason = row.reason;
    }
    if (row.status === 'failed' || row.status === 'completed') {
      if (attempts.length >= plan.cap) throw new Error('Attempt cap exceeded.');
      const completed = row.status === 'completed';
      if (completed && (!id(row.comparison) || !Number.isFinite(row.observedScore))) {
        throw new Error('Completed feasible candidates require a comparison key and observed score.');
      }
      const comparable = completed && row.comparison === plan.comparison;
      attempts.push({ id: row.id, condition: 'campaign', repeat: attempts.length + 1,
        execution: row.status, qc: comparable ? 'passed' : completed ? 'failed' : 'not-checked', outcome: 'not-assessed' });
      if (completed) {
        decision.comparable = comparable;
        if (comparable) observed.push(row);
      }
    } else if (!['duplicate', 'infeasible', 'pruned'].includes(row.status)) {
      throw new Error('Unknown disposition.');
    }
    decisions.push(decision);
  }
  const budget = checkAttempts({ schemaVersion: 1, kind: 'computational-attempt-ledger', cap: plan.cap,
    conditions: [{ id: 'campaign', repeats: plan.cap }], attempts });
  return { checkpoint: { planSha256, captures: structuredClone(captures) }, decisions,
    cap: budget.cap, attempts: budget.attempts, remaining: budget.remaining, status: budget.status,
    plannedRanking: rank([...candidates.values()], 'plannedScore'), observedRanking: rank(observed, 'observedScore') };
}

const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

// A pending handoff, not a mechanism to attest to receipts or close an action.
export function reviewAttempts(receipts, cause, prevention) {
  if (!bounded(receipts) || !receipts.length || !note(cause?.hypothesis) || !id(prevention?.id) ||
      !id(prevention.owner) || !id(prevention.revision) || !note(prevention.independentCheck)) {
    throw new Error('Expected held receipts, a cause hypothesis and a revision-bound independent retest plan.');
  }
  const seen = new Set();
  for (const row of receipts) {
    if (!id(row?.id) || seen.has(row.id) || !timestamp(row.at) || !note(row.summary) || !bounded(row.claims) ||
        !row.claims.length || row.claims.some(claim => !id(claim)) || new Set(row.claims).size !== row.claims.length) {
      throw new Error('Invalid held receipt or claim link.');
    }
    seen.add(row.id);
    if (Object.hasOwn(row, 'safeguard') && (!record(row.safeguard) || !id(row.safeguard.id) ||
        !id(row.safeguard.expected) || !id(row.safeguard.observed))) throw new Error('Invalid safeguard observation.');
  }
  const timeline = [...receipts].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : compareId(a, b));
  return {
    timeline: timeline.map(({ id: receiptId, at, summary, claims }) => ({ receiptId, at, summary, claims: [...claims] })),
    cause: { hypothesis: cause.hypothesis, status: 'unverified' },
    effectiveSafeguards: timeline.filter(row => row.safeguard && row.safeguard.expected === row.safeguard.observed)
      .map(({ id: receiptId, safeguard }) => ({ receiptId, id: safeguard.id, observed: safeguard.observed })),
    prevention: { id: prevention.id, owner: prevention.owner, revision: prevention.revision,
      independentCheck: prevention.independentCheck, status: 'open-pending-independent-retest' },
  };
}
