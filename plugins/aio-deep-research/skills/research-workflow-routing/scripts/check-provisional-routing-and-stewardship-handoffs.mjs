import { createHash } from 'node:crypto';

export function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const isSha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;

export function routeHandoff({ goal, choices, prior, confirmedRoute }) {
  if (!isText(goal) || !Array.isArray(choices) || !choices.length || !choices.every(isText) ||
      !isText(prior?.locator) || !isSha(prior.sha256)) throw new Error('Provide a goal, routes and an exact artifact locator.');
  if (confirmedRoute !== undefined && !choices.includes(confirmedRoute)) throw new Error('Route is outside the supplied choices.');
  const needsIntent = choices.length > 1 && confirmedRoute === undefined;
  const state = prior.verification === 'current' && prior.verifiedSha256 === prior.sha256 ? 'current'
    : prior.verification === 'not-verified' ? 'not-verified' : 'unknown';
  const question = needsIntent ? `Which route should be used first: ${choices.join(' or ')}?`
    : state === 'unknown' ? 'Was this exact artifact revision verified?' : null;
  return { goal, evidence: { locator: prior.locator, sha256: prior.sha256, verification: state },
    proposal: question ? null : { route: confirmedRoute ?? choices[0], entry: state === 'current' ? 'resume' : 'check-prerequisite' }, question };
}

export function reviewReceipts(receipts, artifacts) {
  return receipts.map(receipt => {
    const pins = Object.entries(receipt.pins ?? {});
    const current = pins.length > 0 && pins.every(([key, value]) => Object.hasOwn(artifacts, key) &&
      isSha(value) && value === digest(artifacts[key]));
    return { id: receipt.id, disposition: !current ? 'reopen' : receipt.outcome === 'pass' ? 'retain' : 'open', history: receipt };
  });
}

export function transitionHandoff({ route, screeningJudgments, triage, receipts, artifacts }) {
  const judgments = new Set(screeningJudgments.filter(item => isText(item?.reviewer) &&
    isText(item?.decision) && isSha(item.inputSha256) && item.inputSha256 === route.evidence.sha256)
    .map(item => item.reviewer));
  return { route, screening: { state: !route.proposal || route.proposal.route !== 'screening'
    ? 'not-entered' : judgments.size < 2 ? 'pending-second-judgment' : 'judgments-supplied',
  triage: triage == null ? null : { value: triage, final: false } }, reviews: reviewReceipts(receipts, artifacts) };
}

export function dissentHandoff({ before, after, reviews, revisionLimit, revisionsUsed }) {
  if (![revisionLimit, revisionsUsed].every(Number.isSafeInteger) || revisionsUsed < 0 || revisionsUsed > revisionLimit) {
    throw new Error('Require a finite revision cap and a count within it.');
  }
  const beforeSha = digest(before), afterSha = digest(after);
  if (beforeSha !== afterSha && revisionsUsed === 0) throw new Error('Changed bytes require a recorded revision.');
  const current = reviews.filter(review => review.sha256 === afterSha);
  const disagreement = records => new Set(records.map(review => review.finding)).size > 1;
  const previous = reviews.filter(review => review.sha256 === beforeSha);
  // Silence, partial responses and changed reviewer coverage cannot resolve earlier dissent.
  const priorDissent = disagreement(previous);
  const samePanel = new Set(previous.map(review => review.reviewer));
  const successorPanel = new Set(current.map(review => review.reviewer));
  const hasDissent = disagreement(current) || (priorDissent &&
    (samePanel.size < 2 || [...samePanel].some(reviewer => !successorPanel.has(reviewer))));
  return { beforeSha, afterSha, history: reviews, current, dissent: hasDissent ? 'open' : 'not-recorded',
    capReached: revisionsUsed === revisionLimit };
}

export function dayPlan({ capacity, tasks }) {
  if (!Number.isSafeInteger(capacity) || capacity < 0 || tasks.some(task =>
    !Number.isSafeInteger(task.hours) || task.hours < 1 || !Number.isSafeInteger(task.priority))) {
    throw new Error('Provide nonnegative capacity and prioritized positive whole-hour tasks.');
  }
  const blocks = [], carry = [];
  let used = 0;
  for (const task of [...tasks].sort((a, b) => a.priority - b.priority)) {
    const hours = task.blockedBy?.length ? 0 : Math.min(task.hours, capacity - used);
    if (hours) blocks.push({ id: task.id, start: used, end: used + hours });
    used += hours;
    if (hours < task.hours) carry.push({ id: task.id, hours: task.hours - hours,
      reason: task.blockedBy?.length ? 'prerequisite' : 'capacity', blockedBy: task.blockedBy ?? [] });
  }
  return { used, blocks, carry };
}

// This graph is an authored planning record, not a runtime or a worklist mutation.
export function dependencyPlan({ units, cap }) {
  if (!Array.isArray(units) || units.length > 128 || !Number.isSafeInteger(cap) || cap < 1 || cap > 128 ||
      units.some(unit => !isText(unit.id) || !isText(unit.outputType) || !Array.isArray(unit.inputs) ||
        unit.inputs.length > 128 || !['pending', 'unavailable', 'timeout', 'recorded'].includes(unit.state)) ||
      new Set(units.map(unit => unit.id)).size !== units.length) throw new Error('Invalid bounded dependency plan.');
  const index = new Map(units.map(unit => [unit.id, unit]));
  const errors = [], invalid = new Set(), cyclic = new Set();
  for (const unit of units) {
    for (const { from, type } of unit.inputs) if (!isText(type) || index.get(from)?.outputType !== type) {
      errors.push({ id: unit.id, problem: 'incompatible-handoff', from });
      invalid.add(unit.id);
    }
    if (unit.retry && (!Number.isSafeInteger(unit.retry.maxAttempts) || unit.retry.maxAttempts < 1)) {
      errors.push({ id: unit.id, problem: 'uncapped-retry' });
      invalid.add(unit.id);
    }
  }
  for (const { id } of units) {
    const seen = new Set([id]);
    function reachesSelf(key) {
      return index.get(key).inputs.some(({ from }) => {
        if (from === id) return true;
        if (!index.has(from) || seen.has(from)) return false;
        seen.add(from);
        return reachesSelf(from);
      });
    }
    if (reachesSelf(id)) cyclic.add(id);
  }
  for (const id of cyclic) errors.push({ id, problem: 'cycle' });
  const states = new Map();
  function state(id) {
    if (states.has(id)) return states.get(id);
    const unit = index.get(id);
    let value;
    if (cyclic.has(id) || invalid.has(id)) value = 'invalid';
    else if (['unavailable', 'timeout'].includes(unit.state)) value = unit.state;
    else if (unit.inputs.some(({ from }) => state(from) !== 'complete')) value = 'blocked';
    else if (unit.state === 'recorded') {
      const expected = Object.fromEntries(unit.inputs.map(({ from }) => [from, index.get(from).result.sha256]));
      const pins = Object.entries(unit.result?.inputs ?? {});
      value = isSha(unit.result?.sha256) && (typeof unit.result.bytes === 'string' || Buffer.isBuffer(unit.result.bytes)) &&
        digest(unit.result.bytes) === unit.result.sha256 && pins.length === Object.keys(expected).length &&
        pins.every(([from, sha]) => Object.hasOwn(expected, from) && expected[from] === sha) ? 'complete' : 'stale-completion';
    } else value = 'eligible';
    states.set(id, value);
    return value;
  }
  const rows = units.map(unit => ({ id: unit.id, state: state(unit.id),
    waitingOn: unit.inputs.filter(({ from }) => index.has(from) && state(from) !== 'complete').map(({ from }) => from) }));
  const eligible = rows.filter(row => row.state === 'eligible').map(row => row.id);
  if (eligible.length > cap) errors.push({ problem: 'over-cap', eligible: eligible.length, cap });
  return { rows, errors, eligible, proposed: errors.length ? [] : eligible,
    synthesisInputs: units.filter(unit => state(unit.id) === 'complete')
      .map(unit => ({ id: unit.id, sha256: unit.result.sha256, inputs: unit.result.inputs ?? {} })) };
}

export function progression(outputs, correctness, rerun) {
  const pins = Object.entries(outputs);
  const current = (receipt, kind) => pins.length > 0 && receipt?.kind === kind && receipt.outcome === 'pass' &&
    Object.keys(receipt.pins ?? {}).length === pins.length && pins.every(([id, bytes]) =>
      Object.hasOwn(receipt.pins, id) && receipt.pins[id] === digest(bytes));
  const gates = { correctness: current(correctness, 'per-task-correctness'), rerun: current(rerun, 'independent-rerun') };
  return { gates, disposition: gates.correctness && gates.rerun ? 'recorded-gates-current' : 'hold' };
}

export function resourceSchedule(tasks) {
  if (!Array.isArray(tasks) || tasks.length > 128 || new Set(tasks.map(task => task.id)).size !== tasks.length ||
      tasks.some(task => !isText(task.id) || !Array.isArray(task.after) || !Number.isSafeInteger(task.hours) ||
        task.hours < 1 || task.hours > 10000 || (task.resource != null && !isText(task.resource)))) throw new Error('Invalid schedule input.');
  const left = [...tasks], finished = new Map(), resources = new Map(), schedule = [], waits = [];
  while (left.length) {
    const candidates = left.filter(task => task.after.every(dep => finished.has(dep))).map(task => {
      const ready = Math.max(0, ...task.after.map(dep => finished.get(dep)));
      return { task, ready, start: Math.max(ready, resources.get(task.resource)?.end ?? 0) };
    }).sort((a, b) => a.start - b.start);
    if (!candidates.length) throw new Error('Unknown or cyclic schedule dependency.');
    const { task, ready, start } = candidates[0];
    const end = start + task.hours;
    if (start > ready) waits.push({ id: task.id, bottleneck: task.resource, predecessor: resources.get(task.resource).id, hours: start - ready });
    schedule.push({ id: task.id, start, end });
    finished.set(task.id, end);
    if (task.resource != null) resources.set(task.resource, { id: task.id, end });
    left.splice(left.indexOf(task), 1);
  }
  return { finish: Math.max(0, ...finished.values()), schedule, waits };
}

export function pivotProposal(rule, observations) {
  if (!isSha(rule.sha256) || !Number.isSafeInteger(rule.stallLimit) || rule.stallLimit < 1 ||
      observations.some(item => !isSha(item.sha256) ||
        !['tool-failure', 'valid-null', 'premise-failed', 'milestone-met'].includes(item.kind)) ||
      new Set(observations.map(item => item.sha256)).size !== observations.length) throw new Error('Require a pinned rule and distinct classified observations.');
  let stalls = 0, premiseFailures = 0, toolFailures = 0;
  for (const { kind } of observations) {
    if (kind === 'tool-failure') { toolFailures++; continue; }
    if (kind === 'milestone-met') { stalls = 0; premiseFailures = 0; continue; }
    stalls++;
    if (kind === 'premise-failed') premiseFailures++;
  }
  const thresholdMet = stalls >= rule.stallLimit;
  const recommendation = thresholdMet ? (premiseFailures >= 2 ? 'pivot' : 'pause') : toolFailures ? 'pause' : 'continue';
  return { ruleSha256: rule.sha256, observations, stalls, premiseFailures, toolFailures, thresholdMet, recommendation,
    decision: 'awaiting-owner-review' };
}

export function readinessRollup({ graph, records, connectors }) {
  return { items: records.map(({ id, supplied, owner, history, activity }) => {
    const row = graph.rows.find(item => item.id === id);
    const state = !supplied ? 'unknown' : row?.state === 'eligible' &&
      ['awaiting-owner', 'reported-in-progress-unverified'].includes(activity) ? activity : row?.state ?? 'unknown';
    return { id, owner, history, state, waitingOn: supplied ? row?.waitingOn ?? [] : [] };
  }), connectors: connectors.map(({ id, configured, access }) => ({ id, configured, access, reachability: 'unknown' })) };
}

export function manuscriptStage({ manuscript, locator, reviews }) {
  const hints = new Map([['摘要', 'draft'], ['方法', 'methods-review'], ['结果', 'results-review'], ['讨论', 'draft-review']]);
  const candidates = manuscript.toString('utf8').split(/\r?\n/).flatMap((line, index) => {
    const heading = /^(?:#{1,6}\s+)?(摘要|方法|结果|讨论)\s*[：:]?\s*$/.exec(line.trim())?.[1];
    return heading ? [{ stage: hints.get(heading), heading, locator: `${locator}:${index + 1}` }] : [];
  });
  const sha256 = digest(manuscript);
  return { sha256, candidates, reviews: reviews.map(({ locator: reviewLocator, manuscriptSha256 }) => ({
    locator: reviewLocator, manuscriptSha256, state: manuscriptSha256 === sha256 ? 'current-record' : 'stale',
  })), proposal: candidates.at(-1)?.stage ?? null,
    question: 'Can you confirm the intended stage and review revision?', ready: false };
}
