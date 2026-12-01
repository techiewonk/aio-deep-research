import { createHash } from 'node:crypto';
import { followUpAudit, replayExchange } from './check-decision-and-handoff-records.mjs';

// These reducers consume fictional local records only. A byte match is not authority.
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
function requireFields(ok, message) {
  if (!ok) throw new TypeError(message);
}
function uniqueIds(rows) {
  requireFields(rows.every(row => text(row.id)) && new Set(rows.map(row => row.id)).size === rows.length,
    'Require unique record IDs');
}
function matches(pin, artifacts) {
  if (!text(pin?.locator) || !/^[0-9a-f]{64}$/.test(pin.sha256)) return false;
  const found = artifacts.filter(item => item.locator === pin.locator);
  return found.length === 1 && digest(found[0].bytes) === pin.sha256;
}

export function contributionLedger(entries, artifacts) {
  uniqueIds(entries);
  return entries.map(({ id, revision, kind, disputed, evidence }) => {
    requireFields(text(revision), 'Require contribution revision');
    const linked = matches(evidence, artifacts);
    return { id, revision, evidence: evidence ?? null, evidenceStatus: linked ? 'fixture-pin-matched' : 'unverified',
      attribution: linked && disputed === false && ['tool-draft', 'human-revision'].includes(kind) ? kind : 'unknown',
      authorshipCertified: false };
  });
}

export function observationRegister({ scope, taskType, submissions, artifacts }) {
  requireFields([scope, taskType].every(text), 'Require exact project scope and task type');
  const rows = new Map();
  for (const { scope: project, taskType: task, subject, statement, fixtureConsent, evidence } of submissions) {
    if (project !== scope || task !== taskType || fixtureConsent !== true) continue;
    requireFields([subject, statement].every(text), 'Require subject and statement');
    const id = digest(JSON.stringify([scope, taskType, subject, statement]));
    if (!rows.has(id)) rows.set(id, { id, scope, taskType, subject, statement, pointers: [], conflicts: [], status: 'observation', policy: false });
    const row = rows.get(id);
    if (text(evidence?.locator) && !row.pointers.some(pin => pin.locator === evidence.locator && pin.sha256 === evidence.sha256)) {
      row.pointers.push({ ...evidence, status: matches(evidence, artifacts) ? 'fixture-pin-matched' : 'unverified' });
    }
  }
  const records = [...rows.values()];
  // Distinct statements explicitly assigned the same exclusive subject are competing notes.
  for (const row of records) row.conflicts = records.filter(other => other.id !== row.id && other.subject === row.subject).map(other => other.id);
  return records;
}

export function consultation({ revision, roles, replies, reviewPoint, artifacts }) {
  requireFields(text(revision), 'Require exact decision revision');
  uniqueIds(roles);
  uniqueIds(replies);
  requireFields(roles.every(({ role }) => ['owner', 'driver', 'approver', 'contributor', 'steward', 'informed'].includes(role)), 'Unknown role');
  const critical = roles.filter(role => role.critical === true || role.role === 'steward');
  const linked = replies.map(reply => ({ ...reply, linked: roles.some(role => role.id === reply.roleId) &&
    reply.revision === revision && ['supports', 'contradicts', 'neutral'].includes(reply.position) && matches(reply.evidence, artifacts) }));
  const missing = critical.filter(role => !linked.some(reply => reply.linked && reply.roleId === role.id)).map(role => role.id);
  const conflicts = linked.filter(reply => reply.linked && reply.position === 'contradicts').map(reply => reply.id);
  const approvers = roles.filter(role => role.role === 'approver');
  const agreedReview = reviewPoint?.state === 'fixture-agreed' && reviewPoint.revision === revision &&
    text(reviewPoint.point) && matches(reviewPoint.evidence, artifacts);
  const incomplete = missing.length > 0 || conflicts.length > 0 || !agreedReview;
  const consultationByRole = roles.map(({ id }) => ({ id, status:
    linked.some(reply => reply.linked && reply.roleId === id && reply.position === 'contradicts') ? 'contradicts' :
      linked.some(reply => reply.linked && reply.roleId === id) ? 'replied' : 'no-linked-reply' }));
  const roleGaps = approvers.length === 1 ? [] : [approvers.length ? 'ambiguous-approver' : 'missing-approver'];
  return { roles, replies: linked, reviewPoint: agreedReview ? reviewPoint : null, missing, conflicts, consultationByRole, roleGaps,
    approver: approvers.length === 1 ? approvers[0].id : null,
    consultation: incomplete ? 'incomplete' : 'recorded', readyForReview: !incomplete && roleGaps.length === 0,
    approval: null };
}

export function handoff(events, artifacts) {
  const offers = new Map(), notes = new Map();
  const dispositions = [];
  const eligible = [];
  const noteKey = ({ output, revision }) => JSON.stringify([output, revision]);
  uniqueIds(events);
  for (const event of events) {
    if (event.kind === 'note') notes.set(noteKey(event), event.pin);
    if (event.kind === 'offer') {
      const pin = notes.get(noteKey(event));
      const valid = matches(event.pin, artifacts) && pin?.locator === event.pin.locator && pin?.sha256 === event.pin.sha256;
      dispositions.push({ id: event.id, status: valid ? 'proposed' : 'unverified-pin', pin: event.pin });
      if (!valid) continue;
      offers.set(event.id, event);
    }
    if (event.kind === 'ack') {
      const offer = offers.get(event.offerId);
      if (!offer || offer.to !== event.actor || event.decision !== 'fixture-accept' ||
          event.pin?.locator !== offer.pin.locator || event.pin?.sha256 !== offer.pin.sha256) {
        dispositions.push({ id: event.id, offerId: event.offerId, status: 'unverified-receipt' });
        continue;
      }
      offers.delete(event.offerId);
      dispositions.push({ id: event.id, offerId: event.offerId, status: 'acknowledged', pin: event.pin });
    }
    eligible.push(event);
  }
  return { ...replayExchange(eligible), dispositions, authorization: null };
}

export function designReview({ scope, alternatives, selected, prior, rationale, check, reopenRule, legacyNote }, artifacts) {
  uniqueIds(alternatives);
  requireFields([scope, rationale, prior, reopenRule, selected].every(text) && alternatives.length >= 2 &&
    alternatives.some(option => option.id === selected) && alternatives.every(option => [option.tradeoff, option.consequence].every(text)),
  'Require scope, alternatives, rationale, supersession pointer and review rule');
  const review = check?.rule === reopenRule && check?.result === 'fail' && matches(check.evidence, artifacts);
  return { scope, rationale, supersedes: prior, alternatives: alternatives.map(option => ({ ...option,
    disposition: option.id === selected ? 'selected' : 'rejected', evidenceMatched: matches(option.evidence, artifacts) })),
    reopenRule, status: review ? 'review-needed' : 'recorded', approval: null,
    conversion: legacyNote ? { scope: legacyNote.scope, rejected: legacyNote.rejected, evidence: legacyNote.evidence,
      status: matches(legacyNote.evidence, artifacts) ? 'recorded' : 'unverified', approval: null } : null };
}

export function pivotReview({ scope, asOf, prior, alternative, parked, change, artifacts }) {
  requireFields([prior.objective, alternative.scope, alternative.rationale, alternative.successCriterion,
    parked.test, parked.requiredCondition, parked.accessScope, parked.expectedEvidenceLocator].every(text), 'Require objective, fallback and falsifiable parked test');
  const [record] = followUpAudit({ scope, asOf, decisions: [prior], actions: [] }).localReview.retainedDecisions;
  const expired = record?.reviewState === 'expired';
  const reopen = expired && change?.condition === parked.requiredCondition && change.scope === parked.accessScope &&
    change.state === 'fixture-authorized' && change.evidence?.locator === parked.expectedEvidenceLocator && matches(change.evidence, artifacts);
  return { objective: prior.objective, originalScope: prior.scope, prior: record ?? null,
    alternative, changedScope: alternative.scope !== prior.scope, pivot: expired ? 'proposed' : 'not-triggered',
    parked, revisit: reopen ? 'review-needed' : 'parked', authorization: null };
}

const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().replace('.000Z', 'Z') === value;
const validRate = ({ errors, attempts } = {}) => Number.isSafeInteger(errors) && Number.isSafeInteger(attempts) &&
  attempts > 0 && errors >= 0 && errors <= attempts;
export function forecastLog(rows) {
  uniqueIds(rows);
  const scored = [], exclusions = [];
  for (const { id, registeredAt, editedAt, predicted, denominator, baseline, outcome } of rows) {
    const reason = !outcome ? 'unresolved' :
      predicted !== 'fewer-errors' || !timestamp(registeredAt) || !timestamp(outcome.at) || registeredAt >= outcome.at ? 'not-prospectively-recorded' :
      editedAt != null ? timestamp(editedAt) && editedAt >= outcome.at ? 'edited-after-outcome' : 'not-original' :
      !text(denominator) || denominator !== outcome.denominator ? 'unmatched-denominator' :
      !validRate(baseline) || !validRate(outcome) ? 'invalid-rate' : null;
    if (reason) { exclusions.push({ id, reason }); continue; }
    const difference = BigInt(outcome.errors) * BigInt(baseline.attempts) - BigInt(baseline.errors) * BigInt(outcome.attempts);
    scored.push({ id, predicted: 'fewer-errors', baseline, observed: { errors: outcome.errors, attempts: outcome.attempts },
      correct: difference < 0n, reconsideration: difference > 0n ? 'review-needed' : 'not-triggered' });
  }
  return { scored, exclusions, denominator: scored.length, correct: scored.filter(row => row.correct).length, approval: null };
}

export function issueIntake({ scope, reports, artifacts }) {
  uniqueIds(reports);
  const first = new Map();
  return reports.map(({ id, scope: reportedScope, reproducer }) => {
    let proposal = 'needs-evidence', duplicateOf = null;
    if (reportedScope !== scope) proposal = 'out-of-scope';
    else if (matches(reproducer, artifacts)) {
      const key = JSON.stringify([reproducer.locator, reproducer.sha256]);
      duplicateOf = first.get(key) ?? null;
      proposal = duplicateOf ? 'duplicate' : 'investigate';
      if (!duplicateOf) first.set(key, id);
    }
    return { id, reproducer: reproducer ?? null, proposal, duplicateOf, status: 'pending-owner-confirmation' };
  });
}
