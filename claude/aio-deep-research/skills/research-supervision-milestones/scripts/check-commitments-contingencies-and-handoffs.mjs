// Pure planning checks over supplied fictional records. References are labels, not paths to read.
import { reviewPortfolio } from './check-schedule-and-portfolio-snapshot.mjs';

const DAY = 86_400_000;
const text = value => typeof value === 'string' && value.trim().length > 0;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const count = value => Number.isSafeInteger(value) && value >= 0;
const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
const compare = new Map([
  ['>=', (a, b) => a >= b], ['<=', (a, b) => a <= b], ['>', (a, b) => a > b],
  ['<', (a, b) => a < b], ['=', (a, b) => a === b],
]);
function requireField(ok, field) {
  if (!ok) throw new TypeError(`Invalid ${field}`);
}
function index(rows, field) {
  requireField(Array.isArray(rows), field);
  const indexed = new Map();
  for (const row of rows) {
    requireField(text(row?.id) && !indexed.has(row.id), field);
    indexed.set(row.id, row);
  }
  return indexed;
}
function refs(ids, field) {
  requireField(Array.isArray(ids) && [...ids].every(text) && new Set(ids).size === ids.length, field);
  return [...ids];
}
function checkAsOf(asOf) {
  requireField(date(asOf), 'as-of date');
}
function condition(rule, field) {
  requireField(text(rule?.metric) && compare.has(rule.operator) && Number.isFinite(rule.threshold), field);
  return { metric: rule.metric, operator: rule.operator, threshold: rule.threshold };
}
function observation(row, asOf, field) {
  requireField(text(row?.metric) && Number.isFinite(row.value) && text(row.evidence) && date(row.date) && row.date <= asOf, field);
  return { metric: row.metric, value: row.value, evidence: row.evidence, date: row.date };
}
function score(rule, reading) {
  return reading === null ? 'unmeasured' : compare.get(rule.operator)(reading.value, rule.threshold) ? 'met' : 'unmet';
}
function measure(record, asOf, field) {
  const rule = condition(record, field);
  requireField(text(record.unit) && Number.isFinite(record.baseline) && date(record.declaredOn) && record.declaredOn <= asOf, field);
  const reading = record.observation === null ? null : observation(record.observation, asOf, field);
  requireField(reading === null || (reading.metric === rule.metric && reading.date > record.declaredOn), field);
  return { ...rule, unit: record.unit, baseline: record.baseline, declaredOn: record.declaredOn,
    observation: reading, delta: reading === null ? null : reading.value - record.baseline, status: score(rule, reading) };
}

export function reviewCommitments({ asOf, objectives, workstreams }) {
  checkAsOf(asOf);
  const objectiveIndex = index(objectives, 'objective');
  for (const o of objectiveIndex.values()) requireField(text(o.mission) && text(o.outcome), 'objective trace');
  const exactTargets = new Map();
  const rows = [...index(workstreams, 'workstream').values()].map(row => {
    const { id, owner, objectiveId, task, rationale, hypothesis, delivery } = row;
    requireField(text(owner) && text(task) && (objectiveId === null || text(objectiveId)), 'workstream trace');
    requireField((delivery?.status === 'complete' && text(delivery.receipt)) ||
      (delivery?.status === 'pending' && delivery.receipt === null), 'delivery');
    const objective = objectiveIndex.get(objectiveId);
    const primary = row.primary == null ? null : measure(row.primary, asOf, 'primary measure');
    const guardrail = row.guardrail == null ? null : measure(row.guardrail, asOf, 'guardrail');
    requireField(!guardrail || (primary && guardrail.operator === '<=' && guardrail.metric !== primary.metric), 'guardrail link');
    const reasons = [];
    if (!objective) reasons.push('orphan-workstream');
    if (!text(rationale) || normalize(task) === normalize(rationale)) reasons.push('missing-independent-rationale');
    if (!primary || !text(hypothesis?.prediction) || normalize(hypothesis.prediction) === normalize(task) ||
      !text(hypothesis.observationMethod) || hypothesis.metric !== primary.metric || !date(hypothesis.reviewOn) ||
      hypothesis.reviewOn <= primary.declaredOn) reasons.push('missing-testable-review-hypothesis');
    if (objective && row.exactTarget != null) {
      const { scope, metric, unit, value } = row.exactTarget;
      requireField(text(scope) && text(metric) && text(unit) && count(value), 'comparable exact target');
      const key = JSON.stringify([objective.id, scope, metric, unit]);
      if (!exactTargets.has(key)) exactTargets.set(key, { objectiveId, scope, metric, unit, proposals: [] });
      exactTargets.get(key).proposals.push({ id, value });
    }
    const outcome = !objective ? 'unlinked' : primary?.status === 'unmet' || guardrail?.status === 'unmet' ? 'unmet' :
      primary?.status === 'met' && (!guardrail || guardrail.status === 'met') ? 'met' : 'unmeasured';
    return { id, owner, objectiveId, mission: objective?.mission ?? null, objectiveOutcome: objective?.outcome ?? null,
      delivery: { status: delivery.status, receipt: delivery.receipt }, primary, guardrail, outcome,
      readiness: reasons.length ? 'unready' : 'ready', reasons };
  });
  const conflicts = [...exactTargets.values()].filter(group => new Set(group.proposals.map(p => p.value)).size > 1);
  return { rows, conflicts };
}

export function reviewContingencies({ asOf, dependencies, milestones, branches, actions, observations, enrollment }) {
  checkAsOf(asOf);
  const dependencyIndex = index(dependencies, 'dependency');
  const affected = new Map([...dependencyIndex.keys()].map(id => [id, []]));
  for (const m of index(milestones, 'milestone').values()) {
    for (const id of refs(m.dependencies, 'milestone dependencies')) {
      requireField(affected.has(id), 'milestone dependency link');
      affected.get(id).push(m.id);
    }
  }
  const readingIndex = new Map();
  requireField(Array.isArray(observations), 'contingency observations');
  for (const input of observations) {
    const reading = observation(input, asOf, 'contingency observation');
    requireField(!readingIndex.has(reading.metric), 'duplicate contingency metric');
    readingIndex.set(reading.metric, reading);
  }
  const actionIndex = index(actions, 'contingency action');
  const dependencyBranches = new Set();
  const uses = new Map();
  function evaluate(rule, field) {
    const check = condition(rule, field);
    const reading = readingIndex.get(check.metric) ?? null;
    return { ...check, observation: reading, status: score(check, reading) };
  }
  const register = [...index(branches, 'contingency branch').values()].map(branch => {
    const { id, dependencyId, state, evidence, owner, actionId, consequence, respondWithinDays, reviewOn } = branch;
    requireField(['suspected', 'confirmed', 'unresolved'].includes(state) && text(evidence) && text(owner) &&
      text(consequence) && count(respondWithinDays) && respondWithinDays <= 365 && date(reviewOn) &&
      actionIndex.has(actionId), 'contingency branch fields');
    if (dependencyId !== null) {
      requireField(affected.get(dependencyId)?.length && !dependencyBranches.has(dependencyId), 'one branch per dependency');
      dependencyBranches.add(dependencyId);
    }
    const trigger = evaluate(branch.trigger, 'branch trigger');
    const closure = evaluate(branch.closure, 'closure check');
    const { action, owner: responseOwner } = actionIndex.get(actionId);
    requireField(text(action) && text(responseOwner), 'owned response');
    if (!uses.has(actionId)) uses.set(actionId, []);
    uses.get(actionId).push(id);
    const due = trigger.status === 'met'
      ? new Date(Date.parse(trigger.observation.date) + DAY * respondWithinDays).toISOString().slice(0, 10) : null;
    return { id, dependencyId, affectedMilestones: [...(affected.get(dependencyId) ?? [])], state, evidence, owner,
      consequence, trigger, closure, reviewOn, escalation: { actionId, action, owner: responseOwner, respondWithinDays, due } };
  });
  const sharedActions = [...uses].filter(([, ids]) => ids.length > 1).map(([id, branchIds]) => ({
    id, action: actionIndex.get(id).action, owner: actionIndex.get(id).owner, branches: branchIds,
  }));
  let capacity = null;
  if (enrollment != null) {
    const { low, high, seats, reviewAt, tally, owner } = enrollment;
    requireField([low, high, seats, reviewAt].every(count) && low <= high && reviewAt <= seats && text(owner), 'enrollment bounds');
    const reading = tally?.confirmed === true ? observation(tally, asOf, 'confirmed signup tally') : null;
    requireField(!reading || (reading.metric === 'signups' && count(reading.value)), 'signup count');
    capacity = { low, high, seats, realizedDemand: null, owner, reviewAt, tally: reading,
      status: !reading ? 'awaiting-confirmed-count' : reading.value >= reviewAt ? 'review-due' : 'below-trigger' };
  }
  return { register, sharedActions, capacity };
}

export function reviewMethods({ asOf, learner, module, recall, transfer, knownExercises, recheckOn }) {
  checkAsOf(asOf);
  requireField(text(learner) && text(module), 'methods learner and dependent module');
  const seen = refs(knownExercises, 'known exercises');
  const attempt = (a, field) => {
    requireField(text(a?.exercise) && text(a.evidence) && date(a.date) && a.date <= asOf &&
      ['pass', 'fail'].includes(a.result), field);
    return { exercise: a.exercise, evidence: a.evidence, date: a.date, result: a.result };
  };
  const recalled = attempt(recall, 'recall attempt');
  const applied = attempt(transfer, 'transfer attempt');
  const fresh = applied.exercise !== recalled.exercise && !seen.includes(applied.exercise) && applied.date >= recalled.date;
  const mastered = recalled.result === 'pass' && fresh && applied.result === 'pass';
  if (applied.result === 'fail') requireField(text(transfer.misconception), 'transfer misconception');
  if (!mastered) requireField(date(recheckOn) && recheckOn > asOf, 'future transfer recheck');
  return { learner, module, recall: recalled, transfer: { ...applied, fresh, misconception: transfer.misconception ?? null },
    mastery: mastered ? 'demonstrated' : 'not-demonstrated', moduleStatus: mastered ? 'eligible' : 'blocked',
    recheck: mastered ? null : { date: recheckOn, kind: 'fresh-transfer', status: 'proposed' } };
}

export function reviewPortfolioWeeks({ inventory, weeks }) {
  const inventoryIndex = index(inventory, 'inventory initiatives');
  requireField(inventoryIndex.size > 0 && Array.isArray(weeks) && weeks.length > 0, 'weekly portfolio');
  const scope = [...inventoryIndex.values()].map(initiative => ({
    id: initiative.id, items: refs(initiative.items, 'fixed commitment inventory'),
  }));
  const sightings = new Map();
  const unknownCoverage = [];
  let previous = '';
  const snapshots = weeks.map(week => {
    requireField(date(week?.asOf) && previous < week.asOf, 'ascending unique review dates');
    previous = week.asOf;
    const actual = index(week.initiatives, 'review initiatives');
    requireField(actual.size === scope.length && scope.every(({ id, items }) => {
      const rows = index(actual.get(id)?.items, 'weekly inventory items');
      return rows.size === items.length && items.every(item => rows.has(item));
    }), 'fixed inventory coverage');
    const snapshot = reviewPortfolio(week);
    for (const row of snapshot.initiatives) {
      for (const item of row.notReviewed) unknownCoverage.push({ asOf: week.asOf, initiative: row.id, item: item.id });
    }
    for (const { initiative, item, blocker } of snapshot.blockers) {
      const key = JSON.stringify([initiative, item, blocker]);
      if (!sightings.has(key)) sightings.set(key, { initiative, item, blocker, observedWeeks: [] });
      sightings.get(key).observedWeeks.push(week.asOf);
    }
    return snapshot;
  });
  const pendingFollowUps = snapshots.at(-1).initiatives.flatMap(({ id, notReviewed }) =>
    notReviewed.map(item => ({ initiative: id, ...item })));
  return { snapshots, pendingFollowUps, unknownCoverage,
    repeatedBlockers: [...sightings.values()].filter(row => row.observedWeeks.length > 1) };
}

export function reviewSourceHandoff({ asOf, decision, access, validation }) {
  checkAsOf(asOf);
  requireField(text(decision?.id) && text(decision.source) && text(decision.evidence) && date(decision.date) &&
    decision.date <= asOf && text(access?.owner) && text(validation?.owner), 'owned source decision');
  const threshold = condition(validation.threshold, 'held coverage threshold');
  requireField(threshold.operator === '>=' && threshold.threshold >= 0 && threshold.threshold <= 1, 'coverage minimum');
  const accessReceipt = access.receipt;
  requireField(accessReceipt === null || (text(accessReceipt?.evidence) && date(accessReceipt.date) &&
    accessReceipt.date >= decision.date && accessReceipt.date <= asOf), 'access receipt');
  const reading = !accessReceipt || validation.observation === null ? null :
    observation(validation.observation, asOf, 'coverage observation');
  requireField(!reading || (reading.metric === threshold.metric && reading.value >= 0 && reading.value <= 1 &&
    reading.date >= accessReceipt.date), 'post-access coverage');
  const coverage = score(threshold, reading);
  return { decision: { id: decision.id, source: decision.source, evidence: decision.evidence, date: decision.date,
    status: coverage === 'unmet' ? 'reopen' : 'held' }, access: { owner: access.owner,
    status: accessReceipt ? 'complete' : 'pending', receipt: accessReceipt ? { evidence: accessReceipt.evidence, date: accessReceipt.date } : null },
  validation: { owner: validation.owner, requires: 'access', threshold, observation: reading, coverage,
    status: !accessReceipt ? 'blocked' : reading ? 'evaluated' : 'ready' } };
}

export function compareSupervisorFit({ asOf, topics, candidates, draftFor = null }) {
  checkAsOf(asOf);
  const topicSet = refs(topics, 'requested topics');
  requireField(topicSet.length > 0, 'requested topics');
  const rows = [...index(candidates, 'fictional supervisor').values()].map(candidate => {
    const { id, name, publications, availability, capacity } = candidate;
    requireField(text(name) && Array.isArray(publications), 'supervisor evidence');
    const topicalEvidence = publications.map(p => {
      requireField(text(p?.ref) && date(p.date) && p.date <= asOf, 'publication reference');
      const covered = new Set(refs(p.topics, 'publication topics'));
      return { ref: p.ref, date: p.date, matchedTopics: topicSet.filter(topic => covered.has(topic)) };
    }).filter(p => p.matchedTopics.length);
    const matchedTopics = topicSet.filter(topic => topicalEvidence.some(p => p.matchedTopics.includes(topic)));
    const datedEvidence = (entry, field) => {
      requireField(text(entry?.ref) && date(entry.date) && entry.date <= asOf, field);
      return { ref: entry.ref, date: entry.date };
    };
    if (availability !== null) requireField(availability?.sourceKind === 'official-program' &&
      ['accepting-inquiries', 'not-accepting-inquiries'].includes(availability.status), 'official availability statement');
    if (capacity !== null) requireField(count(capacity?.slots), 'separately reported capacity');
    return { id, name, fit: { matchedTopics, totalRequested: topicSet.length, evidence: topicalEvidence },
      availability: availability === null ? { status: 'unknown' } :
        { status: availability.status, sourceKind: availability.sourceKind, ...datedEvidence(availability, 'dated availability') },
      capacity: capacity === null ? { status: 'unknown' } :
        { status: 'reported', slots: capacity.slots, ...datedEvidence(capacity, 'dated capacity') } };
  });
  const candidate = rows.find(row => row.id === draftFor);
  requireField(draftFor === null || (candidate?.fit.matchedTopics.length &&
    candidate.availability.status === 'accepting-inquiries'), 'draft candidate with fit and stated availability');
  const draft = candidate ? { candidate: candidate.id, state: 'local-unsent-draft',
    subject: 'Research supervision inquiry',
    body: `Hello ${candidate.name}, I am exploring ${candidate.fit.matchedTopics.join(', ')} and would like to ask about possible supervision and current capacity.` } : null;
  return { candidates: rows, draft };
}
