import { createHash } from 'node:crypto';
import { buildNoveltyLedger } from '../../research-novelty-challenge/scripts/check-claim-level-novelty-ledger.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const distinct = values => new Set(values).size === values.length;
export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// This state machine models an administrative practice form; it does not drive an interface.
export function replayPracticeForm({ revision, repeatEntry, preserveOnTimeout, correctInPlace }) {
  requireThat(text(revision) && [repeatEntry, preserveOnTimeout, correctInPlace].every(value => typeof value === 'boolean'),
    'Expected a versioned practice form configuration.');
  const issues = [];
  const trace = [];
  const step = (action, outcome) => trace.push({ action, outcome });
  let form = { ageBand: 'practice-band', code: 'INVALID' };
  step('Enter practice age band and a deliberately invalid workshop code', 'draft-entered');
  if (repeatEntry) issues.push('repeated-age-band');
  step('Advance to the code review page', repeatEntry ? 're-enter-same-age-band' : 'age-band-carried-forward');
  step('Submit invalid workshop code', 'validation-error');
  step('Try to correct the code on the review page', correctInPlace ? 'correction-control-available' : 'restart-required');
  if (!correctInPlace) issues.push('correction-requires-restart');
  if (!preserveOnTimeout) form = {};
  step('Wait for modeled expiry and resume the same draft', preserveOnTimeout ? 'draft-retained' : 'draft-lost');
  if (!preserveOnTimeout) issues.push('timeout-loses-input');
  const afterResume = { ...form };
  if (correctInPlace && form.ageBand) form.code = 'PRACTICE';
  const completed = form.ageBand === 'practice-band' && form.code === 'PRACTICE';
  step('Try to correct and submit without redoing the page', completed ? 'completed-in-model' : 'recovery-failed-in-model');
  return { revision, issues, trace, afterResume, completed, actualObservation: 'open' };
}

export function replayIntakeCues({ revision, heading, action, tabOrder }) {
  requireThat(text(revision) && [heading?.appearance, action?.appearance, action?.focusedAppearance].every(text) &&
    typeof heading.activates === 'boolean' && typeof action.activates === 'boolean' &&
    tabOrder.length === 2 && tabOrder[0] === 'help' && tabOrder[1] === 'start', 'Expected the two-stop mock intake screen.');
  const notes = [];
  const visibleKeyboardCue = action.appearance !== action.focusedAppearance;
  if (!visibleKeyboardCue) notes.push({ id: 'keyboard',
    steps: [`Reset ${revision} to initial focus on Help`, 'Tab once to Start',
      'Compare focused and unfocused action styling', 'Wait until the modeled find-by-focus rule stops'],
    expected: 'Primary action focus is distinguishable', recorded: 'Focus indicator matches default styling',
    consequence: 'The modeled find-by-focus route did not identify Start', completedInReplay: false });
  if (heading.appearance === 'link' && !heading.activates) notes.push({ id: 'affordance',
    steps: [`Reset ${revision}`, 'Select the static enrollment heading', 'Then select Start'],
    expected: 'Static heading does not imply activation', recorded: 'Static heading resembles a link but has no action',
    consequence: action.activates ? 'A detour occurred but modeled enrollment started on the next attempt' : 'Neither action started enrollment',
    completedInReplay: action.activates });
  return notes;
}

export function summarizeFrozenTask(plan, expectedSha256, log, expertNotes) {
  const { task, revision, target, hesitateAtMs, windowMs } = plan;
  requireThat(digest(plan) === expectedSha256 && log.taskSha256 === expectedSha256 && text(task) && text(revision) &&
    ['left', 'right', 'top', 'bottom'].every(key => Number.isFinite(target?.[key])) &&
    target.right > target.left && target.bottom > target.top && count(hesitateAtMs) && count(windowMs) &&
    hesitateAtMs > 0 && hesitateAtMs < windowMs, 'Expected matching frozen task, target and timing rule.');
  requireThat(Array.isArray(log.trials) && log.trials.length > 0 && distinct(log.trials.map(row => row.id)), 'Expected unique trials.');
  const totals = { hit: 0, miss: 0, 'non-click': 0, hesitatedBeforeClick: 0 };
  const trials = log.trials.map(({ id, click, observedMs }) => {
    requireThat(text(id) && count(observedMs) && observedMs <= windowMs, 'Invalid trial window.');
    let outcome = 'non-click';
    let hesitated = null;
    if (click === null) requireThat(observedMs === windowMs, 'Non-click requires the full observation window.');
    else {
      const { x, y, atMs } = click;
      requireThat(Number.isFinite(x) && Number.isFinite(y) && count(atMs) && atMs <= observedMs && atMs < windowMs,
        'Invalid first-click coordinates or time.');
      outcome = x >= target.left && x < target.right && y >= target.top && y < target.bottom ? 'hit' : 'miss';
      hesitated = atMs >= hesitateAtMs;
      totals.hesitatedBeforeClick += Number(hesitated);
    }
    totals[outcome]++;
    return { id, click, observedMs, outcome, hesitated };
  });
  requireThat(Array.isArray(expertNotes) && distinct(expertNotes.map(row => row.id)), 'Expected unique expert notes.');
  const notes = expertNotes.map(row => {
    requireThat([row.id, row.expected, row.recorded, row.consequence].every(text) && Array.isArray(row.steps) &&
      row.steps.length > 0 && row.steps.every(text) && typeof row.completedInReplay === 'boolean',
    'Expected exact steps and modeled task consequence.');
    return { ...row, classification: row.completedInReplay ? 'minor-expert-observation' : 'modeled-completion-blocker' };
  });
  return { plan, taskSha256: expectedSha256, totals, trials, notes, provenance: 'fictional-replay', actualObservation: 'open' };
}

export function reviewIdeaStage({ novelty, candidates, slots }) {
  const { claims } = buildNoveltyLedger(novelty);
  const byClaim = new Map(claims.map(claim => [claim.id, claim]));
  requireThat(count(slots) && candidates.length > 0 && distinct(candidates.map(row => row.id)), 'Invalid candidate roster or slot budget.');
  const rows = candidates.map(candidate => {
    const { id, ideaSha256, inputRevision, objectiveExclusion, access, pilot, probe } = candidate;
    const claim = byClaim.get(id);
    requireThat(claim?.revisionSha256 === ideaSha256 && text(inputRevision) &&
      (objectiveExclusion === null || text(objectiveExclusion)) && ['held-in-fixture', 'blocked-in-fixture'].includes(access) &&
      text(probe?.question) && text(probe.rationale) && count(probe.information), 'Invalid candidate or current claim pin.');
    const latest = claim.snapshots.at(-1);
    const duplicate = latest.noveltyVerdict?.status === 'direct-duplication-located';
    const differentiation = latest.noveltyVerdict?.status === 'no-direct-duplication-located' &&
      latest.coverage.status === 'no-recorded-exceptions' ? 'current-bounded-review' : 'not-established';
    if (pilot !== null) {
      requireThat(text(pilot.id) && text(pilot.ideaSha256) && text(pilot.inputRevision) && text(pilot.metric) &&
        text(pilot.population) && count(pilot.sample) && pilot.sample > 0 && Number.isFinite(pilot.plannedPower) &&
        pilot.plannedPower > 0 && pilot.plannedPower <= 1 && ['positive', 'negative', 'incomplete'].includes(pilot.outcome),
      'Invalid fictional pilot receipt.');
    }
    const pilotState = pilot === null ? 'unpiloted' : pilot.ideaSha256 !== ideaSha256 || pilot.inputRevision !== inputRevision ? 'stale' : pilot.outcome;
    const disposition = objectiveExclusion ? 'objective-exclusion' : duplicate ? 'near-duplicate' :
      access === 'blocked-in-fixture' ? 'access-blocked' : pilotState === 'negative' ? 'negative-pilot' :
        pilotState === 'positive' && differentiation === 'current-bounded-review' ? 'positive-with-current-review-in-fixture' : 'provisional';
    return { ...candidate, disposition, pilotState, differentiation, critique: claim.snapshots };
  });
  const comparable = [];
  for (const [index, a] of rows.entries()) for (const b of rows.slice(index + 1)) {
    if (![a, b].every(row => ['positive', 'negative'].includes(row.pilotState))) continue;
    const differences = ['metric', 'population', 'sample', 'plannedPower'].filter(field => a.pilot[field] !== b.pilot[field]);
    comparable.push({ ids: [a.id, b.id], status: differences.length ? 'noncomparable' : 'matched-declarations', differences });
  }
  const pool = rows.filter(row => row.disposition === 'provisional' && row.probe.information > 0);
  const ordered = [...pool].sort((a, b) => b.probe.information - a.probe.information);
  // Do not conceal a tie at the budget boundary or rank candidates by incomparable pilot results.
  const selected = ordered.slice(0, slots).filter(row => !ordered.slice(slots).some(other => row.probe.information === other.probe.information));
  const proposals = selected.map(({ id, ideaSha256, inputRevision, probe }) => ({
    id, ideaSha256, inputRevision, probe, state: 'proposed-only', experimentContract: 'not-cleared',
  }));
  return { rows, comparable, proposals,
    pastPilotRanking: 'not-produced',
    budget: { slots, selected: proposals.map(row => row.id),
      deferred: pool.filter(row => !selected.includes(row)).map(row => ({ id: row.id, reason:
        selected.length < slots ? 'unresolved-cutoff-tie' : 'budget-not-run' })) },
    boundedEvidence: rows.filter(row => row.disposition === 'positive-with-current-review-in-fixture').map(row => row.id),
    verifiedRanking: [], actualAccess: 'open', authorization: 'none' };
}

export function summarizeSyntheticVariants({ taskId, itemIds, variants }) {
  requireThat(text(taskId) && itemIds.length > 0 && itemIds.every(text) && distinct(itemIds) &&
    variants.length >= 2 && distinct(variants.map(variant => variant.id)), 'Invalid matched simulation.');
  const coverage = variants.map(({ id, provenance, answers }) => {
    requireThat(text(id) && provenance === 'synthetic' && Object.keys(answers).length === itemIds.length &&
      itemIds.every(item => Object.hasOwn(answers, item) && (answers[item] === null || text(answers[item]))),
    'Each synthetic variant must account for every item, with null for missing answers.');
    const missing = itemIds.filter(item => answers[item] === null);
    return { id, answered: itemIds.length - missing.length, expected: itemIds.length, missing };
  });
  return { taskId, coverage, participantSampleAdded: 0, evidenceSynthesisAdded: 0, scope: 'simulation-coverage-only' };
}

export function assessCohortCloseout({ revision, built, plan, recruits, feedback }) {
  requireThat(text(revision) && typeof built === 'boolean' && recruits.length > 0 && distinct(recruits.map(row => row.id)) &&
    plan.revision === revision && count(plan.minCompleters) && plan.minCompleters > 0 && count(plan.maxLosses) &&
    count(plan.maxOpenBlockers) && plan.requiredRoles.length > 0 && plan.requiredRoles.every(text) &&
    distinct(plan.requiredRoles) && distinct(feedback.map(row => row.id)), 'Invalid cohort thresholds or roster.');
  requireThat(recruits.every(row => text(row.id) && text(row.role) && ['complete', 'lost'].includes(row.status)), 'Invalid fictional recruit.');
  const byFeedback = new Map(feedback.map(row => [row.id, row]));
  requireThat(feedback.every(row => text(row.id) && /^\d{4}-\d\d-\d\d$/.test(row.date) &&
    [row.topic, row.note, row.nextAction].every(text) && ['blocker', 'minor'].includes(row.severity) &&
    ['open', 'resolved'].includes(row.state) && (row.conflictsWith === null ||
      row.conflictsWith !== row.id && byFeedback.get(row.conflictsWith)?.topic === row.topic)), 'Invalid feedback triage.');
  const complete = recruits.filter(row => row.status === 'complete');
  const losses = recruits.length - complete.length;
  const unfilledRoles = plan.requiredRoles.filter(role => !complete.some(row => row.role === role));
  const blockers = feedback.filter(row => row.severity === 'blocker' && row.state === 'open').map(row => row.id);
  const failures = [];
  if (complete.length < plan.minCompleters) failures.push('minimum-completers');
  if (losses > plan.maxLosses) failures.push('loss-ceiling');
  if (unfilledRoles.length) failures.push('required-role-coverage');
  if (blockers.length > plan.maxOpenBlockers) failures.push('open-blocker-ceiling');
  return { revision, built, plan, recruited: recruits.length, completed: complete.length, losses, unfilledRoles,
    feedback, blockers, failures, recommendation: failures.length ? 'extend' : 'consider-closeout',
    notice: { state: 'pending-scoped-human-approval', scope: 'review recipient scope and extension notice', sent: false },
    graduation: { state: 'pending-scoped-human-approval', scope: 'review thresholds and cohort disposition', performed: false } };
}
