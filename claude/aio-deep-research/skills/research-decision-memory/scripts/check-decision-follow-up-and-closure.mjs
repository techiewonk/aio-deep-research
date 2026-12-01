import { obligationChange } from './check-revision-pinned-decision-records.mjs';
import { draftImprovement, recordFailedHandoff } from './check-scoped-decision-record-drafts.mjs';
import { revisitMinimum } from './check-independent-review-and-evidence-linked-closeout.mjs';

const text = value => typeof value === 'string' && value.trim() !== '';
const date = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const pinned = value => text(value?.id) && text(value?.revision);
const same = (a, b) => pinned(a) && a.id === b?.id && a.revision === b?.revision;
const pin = ({ id, revision }) => ({ id, revision });
const clone = value => structuredClone(value);
const key = value => JSON.stringify([value.id, value.revision]);
const uniquePins = values => values.every(pinned) && new Set(values.map(key)).size === values.length;

export function amendmentRegister({ access, records, amendment, controls, review, closure }) {
  const base = obligationChange({ access, records, amendment });
  if (base.issue) return base;
  const statusOf = pointer => records.find(row => row.project === access.project && same(row, pointer))?.status;
  if (statusOf(base.prior) !== 'superseded' || statusOf(base.amendment) !== 'current') {
    return { ...base, issue: 'unconfirmed-supersession' };
  }
  if (base.internalDate >= base.effectiveDate) return { ...base, issue: 'internal-deadline-not-earlier' };
  const affected = controls.filter(control => control.project === access.project && same(control.study, base.study) &&
    same(control.clause, base.prior));
  if (!affected.length || !uniquePins(affected)) return { ...base, issue: 'missing-or-ambiguous-controls' };
  const controlsForReview = affected.map(pin);
  const matches = receipt => receipt?.project === access.project && same(receipt.clause, base.amendment) &&
    same(receipt.study, base.study) && Array.isArray(receipt.controls) && uniquePins(receipt.controls) &&
    receipt.controls.length === controlsForReview.length &&
    controlsForReview.every(control => receipt.controls.some(entry => same(control, entry)));
  const reviewMatched = matches(review) && review.actor === base.owner && review.authorized === true &&
    review.disposition === 'confirmed' && pinned(review.record);
  const evidenceMatched = matches(closure) && closure.verified === true && closure.result === 'pass' && pinned(closure.evidence);
  return { ...base, controls: controlsForReview, status: reviewMatched && evidenceMatched ? 'fixture-closed' : 'open',
    review: reviewMatched ? pin(review.record) : null, evidence: evidenceMatched ? pin(closure.evidence) : null };
}

export function lensBrief({ owner, dimensions, contributions }) {
  const lenses = clone(contributions.filter(row => dimensions.includes(row.dimension) && pinned(row.evidence) &&
    [row.role, row.canJudge, row.selectionReason, row.assumption, row.reason].every(text) &&
    ['favor', 'object', 'observe'].includes(row.position)).map(({
    dimension, evidence, role, canJudge, selectionReason, assumption, reason, position,
  }) => ({ dimension, evidence: pin(evidence), role, canJudge, selectionReason, assumption, reason, position })));
  const uncovered = dimensions.filter(dimension => !lenses.some(lens => lens.dimension === dimension));
  const objections = lenses.filter(lens => lens.position === 'object');
  return { owner, lenses, uncovered, recommendation: {
    status: objections.length || uncovered.length ? 'conditional' : 'for-owner-review',
    resolve: objections.map(({ dimension, reason, evidence }) => ({ dimension, reason, evidence })),
    obtainCoverageFor: [...uncovered],
  }, approval: null };
}

export function milestoneFollowUp({ target, observed, observations, verification }) {
  if (!date(target?.due) || !date(observed?.completed) || !pinned(target.evidence) || !pinned(observed.evidence) ||
      !date(verification?.dueDate) || verification.dueDate < observed.completed ||
      observations.some(row => !date(row.at) || !pinned(row.evidence) || !text(row.locator) || !text(row.excerpt))) return null;
  const byLocator = new Map(observations.map(event => [event.locator, pin(event.evidence)]));
  if (byLocator.size !== observations.length) return null;
  const followUp = recordFailedHandoff({ observations, hypothesis: 'No explanation selected', verification });
  if (!followUp) return null;
  return { target: clone(target), observed: clone(observed), daysLate: Math.max(0,
    (Date.parse(observed.completed) - Date.parse(target.due)) / 86400000),
    chronology: followUp.timeline.map(row => ({ ...row, evidence: byLocator.get(row.locator) })),
    cause: 'unresolved', actions: [followUp.verification] };
}

export function recurringIssue({ issue, reviews, retest }) {
  if (!pinned(issue) || !pinned(issue.threshold) || !text(issue.implementationOwner) || !Number.isFinite(issue.minimum)) return null;
  const relevant = reviews.filter(row => same(row.issue, issue) && same(row.threshold, issue.threshold) &&
    date(row.at) && text(row.actor) && pinned(row.evidence) && Number.isFinite(row.observed));
  const misses = relevant.filter(row => row.observed < issue.minimum).sort((a, b) => a.at.localeCompare(b.at));
  const distinctDates = [...new Set(misses.map(row => row.at))];
  const escalations = distinctDates.length >= 2 ? [{ issue: pin(issue), threshold: pin(issue.threshold), at: distinctDates[1] }] : [];
  const retestMatches = distinctDates.length > 0 && same(retest?.issue, issue) && same(retest?.threshold, issue.threshold) &&
    text(retest.actor) && retest.actor !== issue.implementationOwner && !relevant.some(row => row.actor === retest.actor) &&
    date(retest.at) && retest.at > distinctDates.at(-1) && pinned(retest.evidence) && retest.verified === true &&
    Number.isFinite(retest.observed) && retest.observed >= issue.minimum;
  return { misses: clone(misses), escalations, status: retestMatches ? 'fixture-closed' : 'open',
    retest: retestMatches ? pin(retest.evidence) : null };
}

export function decisionThreshold({ decision, observation }) {
  if (!pinned(decision) || !pinned(decision.criterion) || !text(decision.stopRule) || !date(decision.revisitDate) ||
      !date(observation?.at) || !same(observation.criterion, decision.criterion) || !pinned(observation.evidence)) return null;
  const review = revisitMinimum({ decision, asOf: observation.at, observed: observation.value,
    evidence: observation.evidence, owner: decision.owner, recommendation: 'retain' });
  return { decision: clone(decision), review: review ? { ...review, criterion: pin(decision.criterion),
    stopRule: decision.stopRule, status: 'pending-review' } : null };
}

export function traceChoices({ owner, scope, choices, approvals }) {
  return choices.filter(choice => choice.scope === scope && pinned(choice) && pinned(choice.evidence)).map(choice => {
    const recorded = approvals.filter(row => row.scope === scope && same(row.choice, choice) &&
      row.disposition === 'approved' && row.actor === owner && pinned(row.evidence));
    return { choice: pin(choice), evidence: pin(choice.evidence),
      status: recorded.length === 1 ? 'recorded-approved' : 'pending-owner-review',
      approvalEvidence: recorded.length === 1 ? pin(recorded[0].evidence) : null,
      routeTo: recorded.length === 1 ? null : owner };
  });
}

export function improvementProposal({ scope, topic, recommendation, notes, rules, edit }) {
  const groups = new Map();
  const selected = notes.filter(row => row.scope === scope && row.topic === topic && text(row.caseId) &&
    text(row.locator) && text(row.excerpt) && ['support', 'contrary'].includes(row.kind));
  for (const row of selected) {
    if (!groups.has(row.caseId)) groups.set(row.caseId, []);
    groups.get(row.caseId).push(row);
  }
  const cases = [...groups].map(([id, reports]) => ({ id, reports,
    representative: reports.find(row => row.kind === 'contrary') ?? reports[0] }));
  // The adapter uses only supplied fictional records; the existing field is an input filter, not a consent finding.
  const proposal = draftImprovement({ scope, topic, recommendation, notes: cases.map(({ representative }) =>
    ({ ...representative, consented: true })) });
  if (!proposal) return null;
  const owners = rules.filter(rule => rule.scope === scope);
  if (owners.length !== 1 || !pinned(owners[0]) || !text(owners[0].bytes) || !same(owners[0], edit?.rule) ||
      ![edit.before, edit.after].every(line => text(line) && !/[\r\n]/.test(line)) || edit.before === edit.after) return null;
  const lines = owners[0].bytes.split(/\r?\n/);
  const changed = lines.map((line, i) => line === edit.before ? i : -1).filter(i => i >= 0);
  if (changed.length !== 1) return null;
  return { ...proposal, cases: cases.map(({ id, reports, representative }) => ({ id, kind: representative.kind,
    reports: reports.map(({ locator, excerpt, kind, stale }) => ({ locator, excerpt, kind, stale: stale === true })) })),
    diff: { rule: pin(owners[0]), line: changed[0] + 1, remove: edit.before, add: edit.after },
    requires: ['held-out-evaluation', 'recorded-owner-approval'], applied: false };
}
