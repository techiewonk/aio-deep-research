// Review caller-supplied planning records and observations without executing a plan.
import { isDeepStrictEqual as equal } from 'node:util';
import { reviewGates, sha256 } from './check-task-intent-and-review-receipts.mjs';
import { createHash } from 'node:crypto';
import { traceCriterionCoverage } from './check-criterion-closure-coverage-trace.mjs';
import { parsePinnedRecord } from './check-revision-bound-slice-evidence.mjs';
import { parseScreeningLedger } from './check-screening-import.mjs';

const id = x => typeof x === 'string' && /^[a-zA-Z0-9][\w.-]{0,79}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const copy = x => structuredClone(x);
function check(ok, message) { if (!ok) throw new TypeError(message); }
function index(rows, valid) {
  check(Array.isArray(rows), 'Expected a row list');
  const byId = new Map();
  for (const row of rows) {
    check(row && id(row.id) && !byId.has(row.id) && valid(row), 'Invalid or duplicate row');
    byId.set(row.id, row);
  }
  return byId;
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value) && value.length === 64;
const boundedText = value => typeof value === 'string' && Boolean(value.trim());
const boundedId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/u.test(value) && !/\s/u.test(value);
function need(condition, message) { if (!condition) throw new TypeError(message); }
function boundedIndex(rows, valid) {
  need(Array.isArray(rows) && rows.length <= 32, 'Expected at most 32 rows.');
  const byId = new Map();
  for (const row of rows) {
    need(boundedId(row?.id) && !byId.has(row.id) && valid(row), 'Invalid or duplicate row.');
    byId.set(row.id, row);
  }
  return byId;
}
function source(row) {
  return boundedId(row?.id) && boundedId(row.revision) && boundedText(row.locator) && boundedText(row.authority);
}
const validHeader = header => Array.isArray(header) && header.length > 0 && header.length <= 32 &&
  header.every(boundedId) && new Set(header).size === header.length;

export function portableBrief({ mode, objective, deliverable, requiredInputs, pins, timeboxMinutes }) {
  if (mode !== 'polish-only') return { status: 'route-to-scope-review', executionAuthority: false };
  check(text(objective) && text(deliverable) && Number.isSafeInteger(timeboxMinutes) && timeboxMinutes > 0,
    'Expected objective, deliverable, and positive timebox');
  check(pins instanceof Map, 'Expected metadata pins by input ID');
  const prerequisites = [...index(requiredInputs, row => text(row.label) && typeof row.restricted === 'boolean').values()]
    .map(({ id, label, restricted }) => ({ id, label, restricted, revision: idRevision(pins.get(id)) }));
  return { status: 'brief-only', objective, deliverable, prerequisites,
    missingPins: prerequisites.filter(row => row.revision === null).map(row => row.id),
    authorizedScope: { editSuppliedRequest: true, readNamedInputs: false, execute: false, contactReceiver: false },
    stop: { afterMinutes: timeboxMinutes, onAccessBoundary: true }, receiverReadiness: 'not-assessed' };
}
const idRevision = value => id(value) ? value : null;

export function verificationMap({ goals, requirements, candidates }) {
  const goalIndex = index(goals, row => text(row.need));
  const reqs = index(requirements, row => goalIndex.has(row.goalId) && text(row.outcome) &&
    ['required', 'optional', 'non-goal'].includes(row.priority));
  const increments = index(candidates, row => reqs.has(row.requirementId) && text(row.change) &&
    Number.isSafeInteger(row.size) && row.size > 0 && ['offline', 'network'].includes(row.access) &&
    ['increment', 'proposed-solution'].includes(row.kind) &&
    (row.kind !== 'increment' || (id(row.criterionId) && id(row.testId) && id(row.fixture?.revision) &&
      Object.hasOwn(row.fixture, 'expected') &&
      (!Object.hasOwn(row.fixture, 'before') || Object.hasOwn(row.fixture, 'preserve')))));
  const assumptions = [...increments.values()].filter(row => row.kind === 'proposed-solution').map(({ id, change }) => ({ id, change }));
  const trace = [], missingRequirements = [], criterionIds = new Set();
  for (const req of reqs.values()) {
    if (req.priority !== 'required') continue;
    const eligible = [...increments.values()].filter(row => row.requirementId === req.id &&
      row.kind === 'increment' && row.access === 'offline');
    const chosen = eligible.reduce((best, row) => !best || row.size < best.size ? row : best, null);
    if (!chosen) { missingRequirements.push(req.id); continue; }
    check(!criterionIds.has(chosen.criterionId), 'Criterion IDs must be unique in the selected trace');
    criterionIds.add(chosen.criterionId);
    const { criterionId, testId, change, fixture } = chosen;
    trace.push({ goalId: req.goalId, need: goalIndex.get(req.goalId).need, requirementId: req.id,
      outcome: req.outcome, criterionId, testId, change, fixture: copy(fixture) });
  }
  return { scope: 'offline-only', assumptions, trace, missingRequirements,
    excluded: [...reqs.values()].filter(row => row.priority !== 'required').map(copy) };
}

// Does not run the underlying system. Compare supplied fixture observations without changing expected results.
export function compareFixture(fixture, observation) {
  if (fixture.revision !== observation?.revision) return { status: 'unbound' };
  const regression = Object.hasOwn(fixture, 'before');
  const baseline = regression ? Object.hasOwn(observation, 'before') && equal(fixture.before, observation.before) &&
    !equal(fixture.before, fixture.expected) : null;
  const target = Object.hasOwn(observation, 'after') && equal(fixture.expected, observation.after);
  const preserved = regression ? equal(fixture.preserve, observation.beforeInvariant) &&
    equal(fixture.preserve, observation.afterInvariant) : null;
  return { status: target && (!regression || (baseline && preserved)) ? 'matches' : 'mismatch', baseline, target, preserved };
}

export function resourceBaseline({ observed, limits, current }) {
  const pins = ['inputRevision', 'runnerRevision', 'configRevision', 'method'];
  check(pins.every(key => text(observed[key]) && text(current[key])) && Number.isFinite(observed.peakMiB) &&
    observed.peakMiB >= 0 && Number.isFinite(limits.capMiB) && limits.capMiB > 0 &&
    Number.isFinite(limits.targetP95Ms) && limits.targetP95Ms > 0, 'Incomplete resource baseline');
  const changed = pins.filter(key => observed[key] !== current[key]);
  return { observed: { ...Object.fromEntries(pins.map(key => [key, observed[key]])), peakMiB: observed.peakMiB },
    hardLimit: { capMiB: limits.capMiB }, target: { p95Ms: limits.targetP95Ms },
    measurement: changed.length ? 'stale' : 'current', changed, reviewRequired: changed.length > 0 };
}

export function revisionGatePlan({ units, ownerReceipts, observedBytes, pieces, dispositions, replies }) {
  const baseline = reviewGates(units, ownerReceipts, observedBytes);
  const unitById = new Map(units.map(unit => [unit.id, unit]));
  const stages = ['spec', 'quality'];
  const planned = index(pieces, row => unitById.has(row.unitId) && id(row.specReviewer) && id(row.qualityReviewer) &&
    (!row.feedback || (id(row.feedback.questionId) && text(row.feedback.question) && id(row.feedback.responder))));
  const reviews = [...planned.values()].map(piece => {
    const { revision } = unitById.get(piece.unitId);
    const bound = row => row.pieceId === piece.id && row.revision === revision;
    let specPassOrder;
    const review = stages.map(stage => {
      const rows = dispositions.filter(row => row.pieceId === piece.id && row.stage === stage);
      const boundRows = rows.filter(row => bound(row) && row.reviewer === piece[`${stage}Reviewer`] &&
        ['passed', 'pending', 'failed'].includes(row.outcome) && Number.isSafeInteger(row.order) && row.order >= 0);
      const [current] = boundRows;
      const outcome = boundRows.length > 1 ? 'ambiguous' : current?.outcome ?? 'pending';
      const state = stage === 'quality' && (specPassOrder === undefined || (current && current.order <= specPassOrder))
        ? 'held-for-spec' : outcome;
      if (stage === 'spec' && state === 'passed') specPassOrder = current.order;
      return { stage, state, superseded: rows.filter(row => row.revision !== revision).map(row => ({ revision: row.revision, outcome: row.outcome })) };
    });
    const matchingReplies = piece.feedback ? replies.filter(row => bound(row) && row.questionId === piece.feedback.questionId &&
      row.question === piece.feedback.question && row.responder === piece.feedback.responder) : [];
    const feedback = !piece.feedback ? 'not-required' : matchingReplies.length === 1 && id(matchingReplies[0].replyId) &&
      matchingReplies[0].outcome === 'satisfactory' && text(matchingReplies[0].answer) ? 'recorded' : 'awaiting-exact-reply';
    return { pieceId: piece.id, unitId: piece.unitId, revision, review, feedback };
  });
  return { ...baseline, reviews, nextBatch: baseline.nextBatch === 'review-only' && reviews.every(row =>
    row.review.every(stage => stage.state === 'passed') && row.feedback !== 'awaiting-exact-reply') ? 'review-only' : 'blocked' };
}

export function toolingBrief({ designId, owner, options, selectedId, selectionReason, signoff }) {
  const choices = index(options, row => text(row.privacy) && text(row.reproducibility));
  check(id(designId) && id(owner) && choices.size >= 2 && choices.has(selectedId) && text(selectionReason), 'Incomplete design tradeoff');
  const selected = copy(choices.get(selectedId));
  const rejected = [...choices.values()].filter(row => row.id !== selectedId).map(copy);
  const scope = 'screening-importer-implementation-plan';
  const requirements = { goal: 'deduplicate-by-stable-id', nonGoal: 'automated-exclusion', malformedInput: 'ledger-unchanged' };
  const revision = sha256(JSON.stringify([designId, owner, scope, selected, rejected, selectionReason, requirements]));
  const matches = signoff?.designId === designId && signoff.owner === owner && signoff.revision === revision &&
    signoff.scope === scope && signoff.decision === 'approved';
  return { designId, owner, revision, scope, selected, rejected, selectionReason, requirements,
    planning: matches ? 'eligible-for-review-by-record' : 'stop-before-implementation-planning', executionAuthority: false };
}

export function reviewReadiness(steps) {
  return [...boundedIndex(steps, row => boundedId(row.owner) && ['schema', 'retention', 'quality'].includes(row.kind)).values()]
    .map(({ id: stepId, owner, kind, contract, observation = null }) => {
      const blockers = [];
      const block = (code, condition, sources) => blockers.push({ code, condition, sources, owner });
      if (kind === 'schema') {
        need(source(contract?.source) && validHeader(contract.expectedHeader), 'Invalid schema dependency.');
        const { source: expected, expectedHeader, sha256: pin } = contract;
        const sources = [expected];
        if (!digest(pin) || !Buffer.isBuffer(observation?.bytes) || observation.bytes.length > 16 * 1024 ||
            observation.sourceId !== expected.id || observation.revision !== expected.revision || sha(observation.bytes) !== pin) {
          block('schema-unpinned', { check: 'match-schema-source-revision-and-sha256', expectedSha256: pin ?? null }, sources);
        } else {
          let schemaHeader;
          try { schemaHeader = parsePinnedRecord(observation.bytes, pin)?.header; } catch { /* malformed schema stays blocked */ }
          if (!equal(schemaHeader, expectedHeader) || !equal(observation.inputHeader, expectedHeader)) {
            block('schema-header-mismatch', { check: 'match-pinned-schema-and-input-headers', expectedHeader }, sources);
          }
        }
      } else if (kind === 'retention') {
        const rules = [...boundedIndex(contract?.rules, rule => source(rule.source) && Number.isSafeInteger(rule.days) && rule.days >= 0).values()];
        need(rules.length > 0, 'Expected sourced retention rules.');
        if (new Set(rules.map(rule => rule.days)).size > 1) {
          block('retention-conflict', { check: 'reconcile-retention-days-across-authorities', rules }, rules.map(rule => rule.source));
        }
      } else {
        need(source(contract?.source) && ['high', 'normal'].includes(contract.risk), 'Invalid quality requirement.');
        const oracle = contract.oracle;
        if (!boundedId(oracle?.metric) || !Number.isFinite(oracle.minimum)) {
          block('missing-quality-oracle', { check: 'define-metric-and-finite-minimum', risk: contract.risk }, [contract.source]);
        } else if (observation?.metric !== oracle.metric || !Number.isFinite(observation.value) || observation.value < oracle.minimum) {
          block('quality-unverified', { check: 'meet-minimum', ...oracle }, [contract.source]);
        }
      }
      return { id: stepId, status: blockers.length ? 'blocked' : 'checks-match', blockers };
    });
}

export function reviewSpecification({ traceInput, effects, nonGoals, request }) {
  const trace = traceCriterionCoverage(traceInput);
  const criteria = new Set(trace.criteria.map(row => row.id));
  const scope = boundedIndex(nonGoals, row => boundedId(row.prohibits));
  need(scope.size && [...scope.values()].some(row => row.prohibits === 'network'), 'Missing no-network scope.');
  const byCriterion = boundedIndex(effects, row => criteria.has(row.id) && Array.isArray(row.effects) && row.effects.every(boundedId));
  need(byCriterion.size === criteria.size, 'Missing criterion effects.');
  const conflicts = [...byCriterion.values()].flatMap(row => [...scope.values()]
    .filter(nonGoal => row.effects.includes(nonGoal.prohibits))
    .map(nonGoal => ({ criterionId: row.id, nonGoalId: nonGoal.id, effect: nonGoal.prohibits })));
  need(boundedId(request?.id) && request.feature === 'dashboard' && request.need === 'inspect-screening-counts', 'Unsupported feature-to-need mapping.');
  need(!criteria.has(request.id), 'Requested feature must not be a criterion.');
  // Build a verifiable smaller increment for the supported need, not another UI requirement.
  const out = { pending: 0, include: 0, exclude: 0 };
  for (const { decision } of parseScreeningLedger(request.ledgerBytes, request.ledgerSha256)) out[decision]++;
  const oracleValid = Object.keys(out).every(key => Number.isSafeInteger(request.expectedCounts?.[key]) && request.expectedCounts[key] >= 0);
  const incrementStatus = oracleValid && equal(out, request.expectedCounts) ? 'matches-fixture' : 'unverified';
  return { status: conflicts.length || trace.openCriterionIds.length || incrementStatus === 'unverified' ? 'blocked' : 'checks-match',
    conflicts, unverifiedCriterionIds: trace.openCriterionIds,
    increment: { requestId: request.id, need: request.need, deliverable: 'local-count-summary', effects: [],
      preservesNonGoalIds: [...scope.keys()], status: incrementStatus, observed: out, ledgerSha256: request.ledgerSha256 } };
}

export function comparePredictionOptions({ comparisonBytes, comparisonSha256, holdoutBytes, holdoutSha256, verificationBytes, verificationSha256 }) {
  const plan = parsePinnedRecord(comparisonBytes, comparisonSha256);
  need(boundedId(plan?.author) && boundedText(plan.prediction) && Number.isSafeInteger(plan.minimumCorrect) && plan.minimumCorrect > 0 &&
    digest(plan.holdoutSha256), 'Invalid prediction contract.');
  const holdout = parsePinnedRecord(holdoutBytes, holdoutSha256);
  need(plan.holdoutSha256 === holdoutSha256 && boundedId(holdout?.preparedBy) && holdout.preparedBy !== plan.author, 'Holdout binding must be independent.');
  const cases = boundedIndex(holdout.cases, row => typeof row.expected === 'boolean');
  const options = boundedIndex(plan.options, row => ['baseline', 'complex'].includes(row.kind) && boundedText(row.tradeoff) &&
    Array.isArray(row.impactedResults) && row.impactedResults.length > 0 && row.impactedResults.every(boundedId));
  need(cases.size >= plan.minimumCorrect && options.size === 2 && new Set([...options.values()].map(row => row.kind)).size === 2,
    'Expected paired options and enough holdout cases.');
  const results = [...options.values()].map(({ id: optionId, kind, tradeoff, impactedResults, predictions }) => {
    const values = boundedIndex(predictions, row => cases.has(row.id) && typeof row.predicted === 'boolean');
    need(values.size === cases.size, 'Incomplete paired predictions.');
    const mismatches = [...cases].filter(([key, row]) => values.get(key).predicted !== row.expected).map(([key]) => key);
    return { id: optionId, kind, tradeoff, impactedResults: [...impactedResults], mismatches,
      correct: cases.size - mismatches.length, total: cases.size };
  });
  let verified = false;
  if (verificationBytes !== undefined) {
    const verification = parsePinnedRecord(verificationBytes, verificationSha256);
    const scores = results.map(({ id: optionId, correct, mismatches }) => ({ id: optionId, correct, mismatches }));
    verified = boundedId(verification?.reviewer) && verification.reviewer !== plan.author && verification.reviewer !== holdout.preparedBy &&
      verification.comparisonSha256 === comparisonSha256 && verification.holdoutSha256 === holdoutSha256 &&
      equal(verification.scores, scores);
  }
  const baseline = results.find(row => row.kind === 'baseline');
  const complex = results.find(row => row.kind === 'complex');
  const preferred = baseline.correct >= plan.minimumCorrect ? baseline : complex.correct >= plan.minimumCorrect ? complex : null;
  return { prediction: plan.prediction, minimumCorrect: plan.minimumCorrect, results,
    verification: verified ? 'matching-independent-fixture-record' : 'unverified',
    proposedOptionId: verified ? preferred?.id ?? null : null };
}
