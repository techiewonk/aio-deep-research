import { at, reviewPacket } from './protocol-review-helpers.mjs';

const text = value => typeof value === 'string' && value.trim() !== '';
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
function index(rows, name) {
  requireThat(Array.isArray(rows), `Expected ${name} rows`);
  const result = new Map();
  for (const row of rows) {
    requireThat(text(row?.id) && !result.has(row.id), `Missing or duplicate ${name} ID`);
    result.set(row.id, row);
  }
  return result;
}
function located(records, ref) {
  if (!ref) return null;
  try {
    const actual = at(records, ref.record, ref.line);
    return actual.sha256 === ref.sha256 && actual.quote === ref.quote ? actual : null;
  } catch {
    return null;
  }
}

export function documentationCrosswalk({ requirementsRevision, requirements, inventory }) {
  requireThat(text(requirementsRevision), 'Pin the supplied requirements revision');
  const records = index(inventory, 'controlled record');
  const remediation = [];
  const clauses = [...index(requirements, 'clause').values()].map(clause => {
    const { id, applicability, locator, rationale, recordRequirements = [] } = clause;
    requireThat(text(locator) && ['applicable', 'inapplicable', 'unresolved'].includes(applicability), 'Invalid clause');
    const flag = (priority, code, extra = {}) => remediation.push({ priority, code, clauseId: id, locator, ...extra });
    const row = { id, locator, applicability };
    if (applicability === 'unresolved') flag(1, 'applicability-unresolved');
    if (applicability === 'inapplicable') {
      row.rationale = text(rationale) ? rationale : null;
      if (!row.rationale) flag(2, 'exclusion-rationale-missing');
    }
    if (applicability === 'applicable') {
      requireThat(recordRequirements.length > 0, 'Applicable clause needs expected records');
      row.evidence = [...index(recordRequirements, 'expected record').values()].map(expected => {
        requireThat(text(expected.revision), 'Pin the expected record revision');
        const held = records.get(expected.id);
        if (held) requireThat(text(held.revision) && text(held.locator), 'Locate and version the held record');
        const status = !held ? 'record-missing' : held.obsolete === true || held.revision !== expected.revision
          ? 'record-obsolete' : 'record-current';
        const evidence = { recordId: expected.id, expectedRevision: expected.revision,
          heldRevision: held?.revision ?? null, evidenceLocator: held?.locator ?? null, status };
        if (status !== 'record-current') flag(1, status, evidence);
        return evidence;
      });
    }
    return row;
  });
  return { requirementsRevision, clauses, remediation: remediation.sort((a, b) => a.priority - b.priority),
    disposition: 'local-review-only', externalDisposition: 'unverified' };
}

// Render only the supported question type from structured rules; arbitrary prompts are not accepted.
export function comprehensionCheck({ revision, records, rules, questions }) {
  requireThat(text(revision) && Object.hasOwn(records, revision), 'Pin the source text by revision');
  const byRule = index(rules, 'rule');
  const learner = [], key = [], rejected = [];
  for (const { id, ruleId, prompt } of index(questions, 'question').values()) {
    const rule = byRule.get(ruleId);
    const evidence = located(records, rule?.evidence);
    if (prompt !== undefined || !evidence || evidence.record !== revision || !text(rule?.label) || !text(rule?.value) ||
        evidence.quote !== `Exclude records where ${rule.label} is ${rule.value}.`) {
      rejected.push({ id, code: 'unsupported-rule-or-question' });
      continue;
    }
    learner.push({ id, prompt: `What value of ${rule.label} excludes a record?` });
    key.push({ id, answer: rule.value, rationale: evidence.quote, evidence });
  }
  return { revision, learner, key, rejected };
}

function instant(value) {
  const ms = typeof value === 'string' ? Date.parse(value) : NaN;
  requireThat(Number.isFinite(ms) && new Date(ms).toISOString() === value, 'Expected canonical UTC timestamp');
  return ms;
}
export function endpointPreflight({ spec, events }) {
  const { revision, start, end, components } = spec;
  const componentMap = index(components, 'component');
  const from = instant(start), to = instant(end);
  requireThat(text(revision) && from <= to && componentMap.size > 0, 'Pin a nonempty composite and valid window');
  for (const { sources } of componentMap.values()) {
    requireThat(Array.isArray(sources) && sources.length > 0 && sources.every(text) &&
      new Set(sources).size === sources.length, 'Pin distinct capture sources for each component');
  }
  return { spec: structuredClone(spec), events: [...index(events, 'event').values()].map(({ id, reports }) => {
    const observed = new Map([...componentMap.keys()].map(component => [component, []]));
    for (const report of index(reports, 'capture').values()) {
      const component = componentMap.get(report.component);
      requireThat(component?.sources?.includes(report.source) && text(report.locator) &&
        !observed.get(report.component).some(row => row.source === report.source), 'Invalid or duplicate capture source');
      const time = instant(report.timestamp);
      observed.get(report.component).push({ ...report, inWindow: from <= time && time <= to });
    }
    const evidence = [...observed].map(([component, captures]) => {
      const times = new Set(captures.map(row => row.timestamp));
      return { component, captures, status: times.size > 1 ? 'conflicting-timestamps' :
        captures.length !== new Set(componentMap.get(component).sources).size || !captures.length ? 'capture-incomplete' :
          captures[0].inWindow ? 'in-window' : 'outside-window' };
    });
    const ambiguous = evidence.some(row => ['conflicting-timestamps', 'capture-incomplete'].includes(row.status));
    return { id, evidence, status: ambiguous ? 'adjudication-required' : 'window-classified',
      anyComponentInWindow: ambiguous ? null : evidence.some(row => row.status === 'in-window') };
  }) };
}

export function procedureRevision({ draft, predecessor = null, decisions = [] }) {
  const { revision, owner, reviewerRole, steps } = draft;
  requireThat(text(revision) && text(owner), 'Draft must name revision and owner');
  const current = index(steps, 'step');
  const previous = index(predecessor?.steps ?? [], 'predecessor step');
  if (predecessor) requireThat(draft.predecessor === predecessor.revision && text(draft.predecessor) &&
    revision !== draft.predecessor && text(draft.changeRationale) && text(draft.effectiveDate), 'Missing revision history');
  else requireThat(draft.predecessor == null, 'Supply the referenced predecessor');
  const controls = new Map(), deviations = [];
  const positions = map => new Map([...map.keys()].map((id, i) => [id, i + 1]));
  const oldPositions = positions(previous), newPositions = positions(current);
  for (const id of new Set([...previous.keys(), ...current.keys()])) {
    const before = previous.get(id), after = current.get(id);
    for (const row of [before, after].filter(Boolean)) {
      requireThat(text(row.note) && text(row.locator) && text(row.control), 'Locate each note and identify its control');
    }
    const fromOrder = oldPositions.get(id) ?? null, toOrder = newPositions.get(id) ?? null;
    const changed = predecessor && (!before || !after || before.note !== after.note || before.control !== after.control || fromOrder !== toOrder);
    if (changed) {
      deviations.push({ step: id, fromOrder, toOrder, before: before ?? null, after: after ?? null, revision, owner });
      for (const row of [before, after].filter(Boolean)) controls.set(row.control, 'recheck-required');
    }
    if (after && !controls.has(after.control)) controls.set(after.control, 'check-pending');
  }
  const blockers = [];
  if (!text(reviewerRole)) blockers.push('reviewer-role-undefined');
  const currentApproval = text(reviewerRole) && decisions.some(decision => decision.revision === revision &&
    decision.status === 'approved' && decision.role === reviewerRole && text(decision.locator));
  if (!currentApproval) blockers.push('current-revision-approval-not-recorded');
  if ([...controls.values()].includes('recheck-required')) blockers.push('changed-control-recheck-pending');
  return structuredClone({ draft, deviations, controls: [...controls].map(([id, status]) => ({ id, revision, status })),
    decisions, blockers, approvalRecord: currentApproval ? 'current-record-unverified' : 'unapproved', activation: 'withheld' });
}

export function challengeLedger({ records, sourceRevisions, comparisonOpenedAt, findings, rounds,
  recommendation, blockingAssumption, predeclaredTests }) {
  const [prior, current] = sourceRevisions;
  requireThat(sourceRevisions.length === 2 && text(prior) && text(current) && prior !== current &&
    Object.hasOwn(records, prior) && Object.hasOwn(records, current), 'Pin two source revisions');
  const history = [...index(rounds, 'round').values()].map(round => {
    const reviews = [...index(round.reviews, 'reviewer role').values()].map(review => {
      requireThat(text(review.recommendation) && text(review.judgment), 'Keep the submitted position');
      return { id: review.id, recommendation: review.recommendation, judgment: review.judgment,
        submittedAt: review.submittedAt, sawOtherReview: review.sawOtherReview, kind: 'synthetic-role' };
    });
    return { id: round.id, reviews };
  });
  const initial = history[0]?.reviews ?? [];
  requireThat(initial.length >= 2 && initial.some(review => review.recommendation === recommendation), 'Select a supplied position');
  const dissent = history.flatMap(round => round.reviews.filter(review => review.recommendation !== recommendation)
    .map(review => ({ round: round.id, role: review.id, recommendation: review.recommendation, judgment: review.judgment })));
  const staged = reviewPacket({ comparisonOpenedAt, reviews: initial,
    amendments: history.slice(1).flatMap(round => round.reviews.map(review => ({ ...review, round: round.id }))), dissent });
  // Timing and isolation are declared by the toy record, not observed.
  const firstLooks = staged.frozenReviews.map(({ label, ...review }) => ({ ...review, staging: `declared-${label}` }));
  const revisions = [...index(findings, 'finding').values()].map(finding => {
    const origin = located(records, finding.origin);
    requireThat(origin?.record === prior && text(finding.judgment), 'Locate the original finding on the prior revision');
    const request = finding.request;
    const rebuttal = located(records, request?.evidence);
    const supported = request?.revision === current && request.change === 'retract' && text(request.reason) &&
      rebuttal?.record === current && rebuttal.sha256 !== origin.sha256 && rebuttal.quote !== origin.quote;
    return { id: finding.id, judgment: finding.judgment, origin, request: structuredClone(request ?? null),
      status: supported ? 'evidenced-change-proposed' : 'open',
      rebuttal: supported ? { reason: request.reason, evidence: rebuttal } : null };
  });
  requireThat(text(blockingAssumption), 'Identify the blocking assumption before selecting a test');
  const tests = [...index(predeclaredTests, 'predeclared test').values()];
  for (const test of tests) requireThat(text(test.assumption) && Number.isFinite(test.cost) && test.cost >= 0 &&
    text(test.changesVerdictIf), 'Predeclare scope, cost and verdict-changing outcome');
  const nextTest = tests.filter(test => test.assumption === blockingAssumption).sort((a, b) => a.cost - b.cost)[0];
  return { sourceRevisions: [...sourceRevisions], rounds: history, firstLooks, amendments: staged.amendments,
    recommendation, dissent: staged.dissent, findings: revisions, blockingAssumption,
    nextTest: nextTest ? { id: nextTest.id, assumption: nextTest.assumption, cost: nextTest.cost,
      changesVerdictIf: nextTest.changesVerdictIf, status: 'not-performed' } : null,
    ownerDisposition: staged.disposition, actualAccess: 'unverified', humanSignOff: 'unverified' };
}
