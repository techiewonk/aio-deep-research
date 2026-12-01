import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';
import { traceCriterionCoverage } from './check-criterion-closure-coverage-trace.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value), 'utf8');
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value) && !/\s/u.test(value);
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/u.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && !!value.trim();
const bounded = (value, max) => Number.isSafeInteger(value) && value >= 1 && value <= max;

function requireThat(ok, label) {
  if (!ok) throw new TypeError(`Invalid ${label}`);
}

function rows(list, valid, label) {
  requireThat(Array.isArray(list) && list.length <= 32, `${label} list`);
  const byId = new Map();
  for (const row of list) {
    requireThat(id(row?.id) && !byId.has(row.id) && valid(row), `${label} row`);
    byId.set(row.id, row);
  }
  return byId;
}

// Approval is supplied as a record, not created by this operation.
export function assessDesignHandoff(design, approval = null) {
  requireThat(design?.schemaVersion === 1 && id(design.id) && id(design.ownerId) && id(design.selectedId), 'design');
  const options = rows(design.options, row => id(row.revision) && text(row.approach) &&
    text(row.output) && text(row.missingValue), 'design option');
  const selected = options.get(design.selectedId);
  requireThat(selected && [...options.values()].some(row => row.output !== selected.output ||
    row.missingValue !== selected.missingValue), 'incompatible design alternatives');
  const { id: optionId, revision, approach, output, missingValue } = selected;
  const selectedSha256 = sha(json([1, design.id, optionId, revision, approach, output, missingValue]));
  const status = !approval ? 'awaiting-owner-decision'
    : approval.designId !== design.id || approval.ownerId !== design.ownerId || approval.optionId !== optionId ||
      approval.specSha256 !== selectedSha256 ? 'decision-mismatch'
    : approval.decision !== 'approved' ? 'not-approved' : 'approval-recorded';
  return { status, selectedSha256, selected: { id: optionId, revision, approach, output, missingValue },
    rejected: [...options.values()].filter(row => row.id !== optionId).map(row => ({
      id: row.id, revision: row.revision, approach: row.approach, output: row.output, missingValue: row.missingValue,
    })),
    recommendation: status === 'approval-recorded' ? { designId: design.id, optionId, specSha256: selectedSha256 } : null };
}

// Crosswalk declarations, evidence observations, and authorization are separate records.
export function assessSpecification({ behaviors, clauses, cases, candidateBytes, candidateSha256,
  receiptBytes, receiptSha256 }) {
  const paths = ['normal', 'failure', 'boundary'];
  const declared = rows(behaviors, row => ['requirement', 'non-goal'].includes(row.kind) && text(row.definition) &&
    Array.isArray(row.paths) && row.paths.length > 0 && row.paths.length <= paths.length &&
    new Set(row.paths).size === row.paths.length && [...row.paths].every(path => paths.includes(path)) &&
    (row.kind !== 'non-goal' || row.paths.includes('boundary')), 'behavior');
  const spec = rows(clauses, row => declared.has(row.behaviorId) && declared.get(row.behaviorId).paths.includes(row.path) &&
    text(row.definition), 'specification clause');
  const checks = rows(cases, row => spec.has(row.clauseId) && text(row.check), 'case');

  // A pin includes the approved behavior, mapped clauses and their linked checks.
  // Sort by ID so unrelated row ordering cannot stale a receipt.
  const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  const clausesFor = (behaviorId, path) => [...spec.values()]
    .filter(row => row.behaviorId === behaviorId && (path === undefined || row.path === path)).sort(byId);
  const checksFor = clauseId => [...checks.values()].filter(row => row.clauseId === clauseId).sort(byId);
  const criteria = [...declared.values()].map(row => ({ id: row.id, definition: JSON.stringify([
    row.kind, row.definition, [...row.paths].sort(), clausesFor(row.id).map(clause => [
      clause.id, clause.path, clause.definition, checksFor(clause.id).map(check => [check.id, check.check]),
    ]),
  ]) }));
  const planBytes = json({ schemaVersion: 1, criteria, cases: [...checks.values()].map(row => ({
    id: row.id, criterionId: spec.get(row.clauseId).behaviorId,
  })) });
  const trace = traceCriterionCoverage({ planBytes, planSha256: sha(planBytes), candidateBytes, candidateSha256,
    receiptBytes, receiptSha256 });
  const states = new Map(trace.cases.map(row => [row.id, row.status]));
  const crosswalk = [], missingCrosswalk = [], missingEvidence = [];
  for (const behavior of declared.values()) for (const path of behavior.paths) {
    const mapped = clausesFor(behavior.id, path);
    const key = { behaviorId: behavior.id, path };
    crosswalk.push({ ...key, clauses: mapped.map(clause => ({ id: clause.id, caseIds: checksFor(clause.id).map(row => row.id) })) });
    if (!mapped.length) {
      missingCrosswalk.push(key);
      missingEvidence.push({ ...key, reason: 'no-mapped-case' });
    }
    for (const clause of mapped) {
      const linked = checksFor(clause.id);
      if (!linked.length) missingEvidence.push({ ...key, clauseId: clause.id, reason: 'missing-case' });
      for (const check of linked) if (states.get(check.id) !== 'evidenced') {
        missingEvidence.push({ ...key, clauseId: clause.id, caseId: check.id, reason: states.get(check.id) });
      }
    }
  }
  const open = new Set(missingEvidence.map(row => row.behaviorId));
  return { trace, crosswalk, missingCrosswalk, missingEvidence,
    openBehaviorIds: [...declared.keys()].filter(behaviorId => open.has(behaviorId)), approval: 'not-assessed' };
}

export function preparePortableBrief(draft, receiverPins = []) {
  requireThat(draft?.schemaVersion === 1 && id(draft.id) && text(draft.objective) && text(draft.output) &&
    text(draft.authorizedScope) && bounded(draft.stopAfterMinutes, 10_080), 'portable task draft');
  const inputs = rows(draft.inputs, row => digest(row.sha256), 'required input pin');
  const receiver = rows(receiverPins, row => digest(row.sha256), 'reported receiver pin');
  const dependencies = [...inputs.values()].map(({ id, sha256 }) => ({ id, sha256,
    status: !receiver.has(id) ? 'missing-pin' : receiver.get(id).sha256 !== sha256 ? 'wrong-pin' : 'matching-reported-pin',
  }));
  return { schemaVersion: 1, id: draft.id, objective: draft.objective, output: draft.output,
    authorizedScope: draft.authorizedScope, stop: { kind: 'elapsed-minutes', limit: draft.stopAfterMinutes },
    dependencies, status: dependencies.some(row => row.status !== 'matching-reported-pin') ? 'blocked-dependencies' : 'brief-only',
    receiverReadiness: 'not-assessed', action: null };
}

function readSource({ bytes, sha256 }) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 16 * 1024 && digest(sha256) &&
    sha(bytes) === sha256, 'tutorial source pin');
  const sourceText = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const source = JSON.parse(sourceText);
  requireThat(JSON.stringify(source) === sourceText && source?.schemaVersion === 1, 'compact tutorial source');
  return { ...source, sha256 };
}

export function draftTutorialSeed({ moduleId, sourceRecords, requestedExampleId = null }) {
  requireThat(id(moduleId) && (requestedExampleId === null || id(requestedExampleId)) &&
    Array.isArray(sourceRecords) && sourceRecords.length > 0 && sourceRecords.length <= 16, 'tutorial request');
  const sources = rows(sourceRecords.map(readSource), () => true, 'tutorial source');
  const objectives = [], prerequisites = [], examples = [];
  for (const source of sources.values()) {
    const passages = rows(source.passages, row => ['objective', 'prerequisite', 'running-example'].includes(row.kind) &&
      text(row.statement) && text(row.locator), 'tutorial passage');
    for (const passage of passages.values()) {
      const cited = { id: passage.id, statement: passage.statement,
        citation: { sourceId: source.id, sha256: source.sha256, locator: passage.locator } };
      if (passage.kind === 'objective') objectives.push(cited);
      else if (passage.kind === 'prerequisite') prerequisites.push(cited);
      else if (passage.id === requestedExampleId) examples.push(cited);
    }
  }
  const runningExample = requestedExampleId === null ? null : { id: requestedExampleId,
    status: examples.length ? 'supported-by-records' : 'omitted-unsupported', passages: examples };
  const moduleSeed = objectives.length ? { id: moduleId, objectives, prerequisites,
    sourceScope: [...sources.values()].map(({ id, sha256 }) => ({ id, sha256 })),
    runningExample: examples.length ? runningExample : null } : null;
  return { status: moduleSeed ? 'draft-seed' : 'no-supported-objectives', moduleSeed, runningExample };
}

export function assessReviewLoop({ baselineBytes, currentBytes, priorCorrections, corrections, maxReviews,
  stopAfterMinutes, ownerId, handoffOutput }) {
  const snapshot = bytes => Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 16 * 1024;
  requireThat(snapshot(baselineBytes) && snapshot(currentBytes), 'review snapshots');
  requireThat(id(ownerId) && text(handoffOutput) && bounded(maxReviews, 32) &&
    bounded(stopAfterMinutes, 10_080), 'loop bounds and handoff');
  const validateCorrection = row => digest(row.evidenceSha256) && text(row.reviewQuestion);
  const prior = rows(priorCorrections, validateCorrection, 'prior correction');
  const seenEvidence = new Set([...prior.values()].map(row => row.evidenceSha256));
  const current = rows(corrections, validateCorrection, 'current correction');
  const fresh = [];
  for (const row of current.values()) {
    if (!seenEvidence.has(row.evidenceSha256)) {
      fresh.push({ id: row.id, evidenceSha256: row.evidenceSha256, reviewQuestion: row.reviewQuestion });
      seenEvidence.add(row.evidenceSha256);
    }
  }
  if (baselineBytes.equals(currentBytes)) return { status: 'ineligible', reason: 'unchanged-bytes', plan: null };
  if (!fresh.length) return { status: 'ineligible', reason: 'no-new-correction-evidence', plan: null };
  return { status: 'eligible-for-planning', plan: {
    snapshotSha256: sha(currentBytes), trigger: 'new-correction-evidence', queue: fresh,
    stopOnAny: [
      { kind: 'queue-drained' }, { kind: 'reviews-completed', limit: Math.min(maxReviews, fresh.length) },
      { kind: 'elapsed-minutes', limit: stopAfterMinutes },
    ],
    handoff: { when: 'on-stop', ownerId, output: handoffOutput, includeUnreviewed: true },
  } };
}
