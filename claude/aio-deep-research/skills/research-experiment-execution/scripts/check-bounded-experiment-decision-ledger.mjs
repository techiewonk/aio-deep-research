import { createHash } from 'node:crypto';

// Pure replay of fictional records. No execution, scheduling, or authorization.
const token = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(x);
const note = x => typeof x === 'string' && x.length <= 240 && x.trim().length > 0;
const whole = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
const bounded = (x, max = 32) => Array.isArray(x) && x.length <= max &&
  Array.from(x).every((_, i) => Object.hasOwn(x, i));
const improves = (direction, value, previous) => direction === 'min' ? value < previous : value > previous;
const directionOK = x => x === 'min' || x === 'max';

export function replayDecisions(plan, attempts, review = null) {
  const { baseline, cap, metric, ordinaryCost, reviewAt, minComparable, proposals } = plan;
  if (![baseline?.id, baseline?.evaluator, baseline?.scope, metric?.id].every(token) ||
      !directionOK(metric.direction) || !Number.isFinite(baseline.value) || !whole(cap, 1, 32) ||
      !whole(ordinaryCost, 1, 32) || !whole(reviewAt, 1, cap) ||
      !whole(minComparable, 1, reviewAt) || !bounded(proposals) || !bounded(attempts)) {
    throw new Error('Invalid bounded decision plan or attempt list.');
  }
  if (attempts.length > cap) throw new Error('Attempt cap exceeded.');

  const admitted = new Map();
  const admissions = proposals.map(p => {
    if (!token(p?.id) || p.id === baseline.id || admitted.has(p.id) ||
        !whole(p.cost, 1, 32) || (p.nearDuplicate !== undefined && p.nearDuplicate !== baseline.id)) {
      throw new Error('Invalid or repeated proposal.');
    }
    const [allowed, reason] = p.nearDuplicate && !note(p.distinctRationale)
      ? [false, 'unsupported-near-duplicate']
      : p.cost > ordinaryCost
        ? note(p.costRationale) ? [true, p.costRationale] : [false, 'unjustified-cost']
        : [true, 'within-ordinary-cost'];
    admitted.set(p.id, allowed);
    return { id: p.id, cost: p.cost, admitted: allowed, reason };
  });

  const seen = new Set();
  const counts = { kept: 0, rejected: 0, failed: 0, noncomparable: 0, absent: 0, unknown: 0 };
  let accepted = { id: baseline.id, value: baseline.value }, last = null, best = null;
  const decisions = attempts.map(a => {
    if (admitted.get(a?.id) !== true || seen.has(a.id) || !token(a.evaluator) ||
        !token(a.scope) || !token(a.metric)) throw new Error('Invalid, unadmitted or repeated attempt.');
    seen.add(a.id);
    function record(status, reason) {
      counts[status]++;
      return { id: a.id, status, reason, acceptedId: accepted.id };
    }
    if (a.state === 'failed') {
      if (!note(a.error) || Object.hasOwn(a, 'value')) throw new Error('Invalid error record.');
      return record('failed', a.error);
    }
    if (Object.hasOwn(a, 'error')) throw new Error('Error must be recorded as failed.');
    if (a.state === 'unknown' || a.state === 'absent') {
      if (Object.hasOwn(a, 'value')) throw new Error('Unobserved result cannot have a value.');
      return record(a.state, a.state === 'absent' ? 'confirmed-no-observation' : 'observation-status-unknown');
    }
    if (a.state !== 'observed' || !Number.isFinite(a.value)) throw new Error('Invalid observation.');
    if (a.evaluator !== baseline.evaluator) return record('noncomparable', 'evaluator-mismatch');
    if (a.scope !== baseline.scope) return record('noncomparable', 'scope-mismatch');
    if (a.metric !== metric.id) return record('noncomparable', 'metric-mismatch');
    last = { id: a.id, value: a.value };
    if (!best || improves(metric.direction, last.value, best.value)) best = last;
    if (!improves(metric.direction, last.value, accepted.value)) return record('rejected', 'no-strict-improvement');
    accepted = last;
    return record('kept', 'strict-improvement');
  });

  if (review !== null && (!['continue', 'pivot', 'conclude'].includes(review.decision) || !note(review.rationale))) {
    throw new Error('Review requires a decision and rationale.');
  }
  const due = attempts.length >= reviewAt;
  const comparable = decisions.slice(0, reviewAt).filter(row => row.status === 'kept' || row.status === 'rejected').length;
  if (review && (!due || (review.decision === 'continue' && (comparable < minComparable || reviewAt === cap)))) {
    throw new Error('Cannot continue before review, at cap, or with insufficient comparable evidence.');
  }
  if (attempts.length > reviewAt && review?.decision !== 'continue') {
    throw new Error('Post-checkpoint records require an explicit continue decision.');
  }
  return {
    metric: { ...metric }, admissions, decisions, counts, accepted, last, best,
    attempts: attempts.length, remaining: cap - attempts.length,
    review: { status: review ? 'recorded' : due ? 'review-required' : 'not-due', record: review },
    nextAttempt: attempts.length === cap ? 'blocked-at-cap' : 'not-authorized-by-replay',
    exploratory: decisions.filter(row => row.status === 'kept' || row.status === 'rejected').map(row => row.id),
    novelty: { status: 'not-assessed', verifiedClaims: [] },
  };
}

function seededShuffle(seed) {
  if (!whole(seed, 0, 0xffffffff)) throw new Error('Expected a uint32 seed.');
  let state = seed;
  return items => {
    const order = [...items];
    for (let i = order.length - 1; i > 0; i--) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const j = Math.floor((state / 0x100000000) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  };
}

export function replayNeutralSharing({ seed, participants, rounds }, reference) {
  if (!bounded(participants, 8) || participants.length < 2 ||
      !participants.every(token) || new Set(participants).size !== participants.length ||
      !whole(rounds, 1, 1024) || !bounded(reference?.shares, 8) ||
      reference.shares.length !== participants.length ||
      reference.shares.some(p => !Number.isFinite(p) || p < 0 || p > 1) ||
      Math.abs(reference.shares.reduce((sum, p) => sum + p, 0) - 1) > 1e-12 ||
      !Number.isFinite(reference.maxDistance) || reference.maxDistance < 0 || reference.maxDistance > 1) {
    throw new Error('Invalid sharing plan or frozen reference.');
  }
  const shuffle = seededShuffle(seed);
  const counts = participants.map(() => 0);
  const trace = Array.from({ length: rounds }, (_, round) => {
    const order = shuffle(participants);
    // One token in a shared pool each round; first activated takes it. No group or location attributes.
    counts[participants.indexOf(order[0])]++;
    return { round: round + 1, order, recipient: order[0] };
  });
  const shares = counts.map(n => n / rounds);
  const distance = shares.reduce((sum, p, i) => sum + Math.abs(p - reference.shares[i]), 0) / 2;
  return { trace, counts, shares, distance, withinReference: distance <= reference.maxDistance };
}

export function replaySweep({ seed, arms, cap, maxCost, direction }, additions, checkpoint = null) {
  if (!bounded(arms) || !arms.every(token) || new Set(arms).size !== arms.length ||
      !whole(cap, 1, arms.length) || !Number.isFinite(maxCost) || maxCost < 0 ||
      !directionOK(direction) || !bounded(additions)) throw new Error('Invalid discrete sweep plan.');
  const order = seededShuffle(seed)(arms);
  const planSha256 = createHash('sha256').update(JSON.stringify([1, seed, arms, cap, maxCost, direction])).digest('hex');
  if (checkpoint !== null && (checkpoint?.planSha256 !== planSha256 || !bounded(checkpoint.observations))) {
    throw new Error('Resume requires the original sweep plan and recorded prefix.');
  }
  const held = [...(checkpoint?.observations ?? []), ...additions];
  if (held.length > cap) throw new Error('Sweep cap exceeded.');
  const observations = held.map((row, i) => {
    if (row?.id !== order[i] || !Number.isFinite(row.score) || !Number.isFinite(row.cost) || row.cost < 0) {
      throw new Error('Expected a fresh arm in seeded order with a recorded score and cost.');
    }
    return { id: row.id, score: row.score, cost: row.cost };
  });
  const points = observations.map(p => ({ ...p, feasible: p.cost <= maxCost }));
  const feasible = points.filter(p => p.feasible);
  const frontier = feasible.filter(p => !feasible.some(q => q.cost <= p.cost &&
    (q.score === p.score ? q.cost < p.cost : improves(direction, q.score, p.score))));
  const best = feasible.reduce((previous, p) => !previous || improves(direction, p.score, previous.score) ||
    (p.score === previous.score && p.cost < previous.cost) ? p : previous, null);
  const remaining = cap - points.length;
  return { checkpoint: { planSha256, observations }, points, frontier, best, remaining,
    next: remaining ? { trial: points.length + 1, arm: order[points.length] } : null,
    stopReason: remaining ? null : 'budget-exhausted' };
}
