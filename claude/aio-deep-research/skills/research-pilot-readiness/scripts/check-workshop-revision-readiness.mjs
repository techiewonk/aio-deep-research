import { isDeepStrictEqual } from 'node:util';
import { reviewDialog } from './check-pilot-change-and-interface-replays.mjs';

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const count = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const unique = values => new Set(values).size === values.length;
const cite = ({ revision, locator }) => {
  requireThat(text(revision) && text(locator), 'Missing evidence revision or locator');
  return { revision, locator };
};

// Check a held manifest and scope listing, not credentials, permissions, or a live export.
export function deploymentReview({ revision, quality, output, scope, mitigation, asOf }) {
  const evidence = [quality, output, scope].map(cite);
  requireThat(evidence.every(ref => ref.revision === revision) && date(asOf) &&
    ['pass', 'fail', 'unknown'].includes(quality.result) &&
    ['restricted-exposed', 'not-seen', 'unknown'].includes(output.state) &&
    [scope.allowed, scope.declared].every(list => Array.isArray(list) && list.every(text) && unique(list)),
  'Invalid or stale deployment record');
  const excess = scope.declared.filter(grant => !scope.allowed.includes(grant));
  const blockers = [
    ...(quality.result !== 'pass' ? ['quality-not-passed'] : []),
    ...(output.state === 'restricted-exposed' ? ['restricted-output'] : []),
    ...(output.state === 'unknown' ? ['output-review-open'] : []),
    ...(excess.length ? ['overbroad-scope'] : []),
  ];
  const { owner, removeRestrictedOutput, targetScopes, rollbackCondition, rollbackRevision, reviewOn } = mitigation;
  requireThat(text(owner) && typeof removeRestrictedOutput === 'boolean' &&
    (output.state !== 'restricted-exposed' || removeRestrictedOutput) && Array.isArray(targetScopes) &&
    unique(targetScopes) && targetScopes.every(grant => scope.allowed.includes(grant) && scope.declared.includes(grant)) &&
    text(rollbackCondition) && text(rollbackRevision) && rollbackRevision !== revision && date(reviewOn) && reviewOn > asOf,
  'Missing scoped remediation, rollback, or future review');
  return { revision, quality: quality.result, blockers, excess, evidence,
    disposition: blockers.length ? 'blocked' : 'local-checks-only',
    remediation: { owner, removeRestrictedOutput, targetScopes: [...targetScopes], rollbackCondition, rollbackRevision, reviewOn },
    liveAccess: 'open', authority: 'open', actualDisclosure: 'open' };
}

// Join only *decision-eligible* IDs to content. A stale signal from a withdrawn ID is never read.
export function feedbackReview({ permissions, signals, choices, followUp, asOf }) {
  requireThat(unique(permissions.map(row => row.id)) && permissions.every(row => text(row.id) &&
    ['consented', 'withdrawn', 'unknown'].includes(row.state)) && choices.every(text) && unique(choices) && choices.length > 0,
  'Invalid feedback permissions or decision choices');
  const permitted = permissions.filter(row => row.state === 'consented').map(row => row.id);
  const evidence = permitted.map(id => {
    const rows = signals.filter(signal => signal.id === id);
    requireThat(rows.length === 1 && choices.includes(rows[0].code), 'Missing, ambiguous, or unmapped permitted signal');
    return { id, code: rows[0].code, ...cite(rows[0]) };
  });
  const totals = choices.map(code => ({ code, count: evidence.filter(row => row.code === code).length }));
  const top = Math.max(...totals.map(row => row.count));
  const leaders = totals.filter(row => row.count === top);
  const { owner, reviewOn, taskId, sampleCap, requiredUnaided } = followUp;
  requireThat(text(owner) && text(taskId) && date(asOf) && date(reviewOn) && reviewOn > asOf &&
    count(sampleCap, 1, 20) && count(requiredUnaided, 1, sampleCap), 'Invalid bounded follow-up');
  return { evidence, excludedCount: permissions.length - permitted.length, totals,
    decision: top > 0 && leaders.length === 1 ? leaders[0].code : 'no-decision',
    followUp: { owner, reviewOn, taskId, sampleCap, requiredUnaided, state: 'proposed' }, actualConsent: 'open' };
}

function tally(categories, outcomes) {
  return Object.fromEntries(categories.map(key => [key, {
    count: outcomes.filter(value => value === key).length, denominator: outcomes.length,
  }]));
}

export function taskReview({ task, attempts, walkthrough, retest }) {
  requireThat([task.id, task.revision, task.prompt, task.requiredStep, task.target].every(text) &&
    attempts.length > 0 && unique(attempts.map(row => row.locator)), 'Missing frozen task or unique attempt locators');
  const observations = attempts.map(row => {
    requireThat(row.taskId === task.id && row.revision === task.revision &&
      [row.opened, row.assisted].every(value => typeof value === 'boolean') && Array.isArray(row.steps) &&
      (row.firstClick === null || text(row.firstClick)) && (row.satisfaction === null || count(row.satisfaction, 1, 5)),
    'Invalid or incomparable attempt');
    const complete = row.steps.includes(task.requiredStep);
    requireThat(!complete || row.opened, 'Completion without opening the form');
    return { ...cite(row), completion: complete ? (row.assisted ? 'assisted' : 'unaided') : 'abandoned',
      firstClick: row.firstClick === null ? 'non-click' : row.firstClick === task.target ? 'hit' : 'miss',
      issue: !complete && row.opened ? 'required-step-missed' : null, satisfaction: row.satisfaction };
  });
  const failures = observations.filter(row => row.issue).map(ref => ({ ...cite(ref), issue: ref.issue }));
  const { labels, beforeBack, afterBack, completionReachable, helpVisible } = walkthrough;
  requireThat(walkthrough.revision === task.revision && labels.length >= 2 && labels.every(text) &&
    [beforeBack.location, beforeBack.focus, afterBack.location, afterBack.focus].every(value => value === null || text(value)) &&
    typeof completionReachable === 'boolean' && typeof helpVisible === 'boolean', 'Invalid expert walkthrough model');
  const reasons = [
    ...(!unique(labels.map(label => label.trim().toLowerCase())) ? ['indistinct-labels'] : []),
    ...(beforeBack.location !== afterBack.location ? ['back-lost-location'] : []),
    ...(beforeBack.focus !== afterBack.focus ? ['back-lost-focus'] : []),
    ...(!completionReachable ? ['completion-path-blocked'] : []),
  ];
  const expert = [
    ...(reasons.length ? [{ ...cite(walkthrough.completion), severity: completionReachable ? 'major' : 'blocker', reasons }] : []),
    ...(!helpVisible ? [{ ...cite(walkthrough.help), severity: 'minor', reasons: ['help-not-discoverable'] }] : []),
  ].map(row => {
    requireThat(row.revision === task.revision, 'Stale walkthrough locator');
    return { ...row, evidenceKind: 'synthetic-expert-walkthrough' };
  });
  requireThat(retest.touchpoint === task.requiredStep && text(retest.taskId) && text(retest.criterion), 'Missing touchpoint retest');
  return { task: { id: task.id, revision: task.revision, prompt: task.prompt, target: task.target, requiredStep: task.requiredStep },
    evidenceKind: 'synthetic-attempt-records', observations, failures, expert,
    completion: tally(['unaided', 'assisted', 'abandoned'], observations.map(row => row.completion)),
    firstClick: tally(['hit', 'miss', 'non-click'], observations.map(row => row.firstClick)),
    retest: { touchpoint: retest.touchpoint, taskId: retest.taskId, criterion: retest.criterion,
      evidence: [...failures, ...expert.filter(row => row.severity !== 'minor')].map(cite),
      state: failures.length || expert.some(row => row.severity !== 'minor') ? 'required' : 'planned' },
    observedParticipants: 'open', browser: 'open' };
}

// Deterministic form-state exercise; no clock, rendering, browser, or native behavior is inferred.
export function recoveryReplay({ revision, keepOnError, keepOnTimeout, timeoutWarning, recovery }, steps) {
  requireThat([keepOnError, keepOnTimeout, timeoutWarning, recovery].every(flag => typeof flag === 'boolean'), 'Invalid model rules');
  let answer = null;
  let intended = null;
  let awaitingRecovery = false;
  let instructions = null;
  const trace = steps.map(step => {
    requireThat(step.revision === revision, 'Stale recovery step');
    const { action, value } = step;
    const issues = [];
    if (action === 'enter') {
      requireThat(text(value) && !awaitingRecovery, 'Expected a valid model answer and active session');
      answer = intended = value;
    } else if (action === 'error' || action === 'timeout') {
      requireThat(answer !== null && !awaitingRecovery, 'No active answer to check');
      if (action === 'error' && !keepOnError) { answer = null; issues.push('repeated-entry'); }
      if (action === 'timeout' && !keepOnTimeout) { answer = null; issues.push('timeout-lost-input'); }
      if (action === 'timeout' && !timeoutWarning) issues.push('unexpected-timeout');
      awaitingRecovery = true;
      instructions = recovery ? 'Choose Resume to return to your answer.' : null;
    } else if (action === 'resume') {
      requireThat(awaitingRecovery, 'No failed state to resume');
      awaitingRecovery = false;
      instructions = null;
    } else throw new TypeError('Unknown model action');
    return { ...cite(step), action, retained: intended !== null && answer === intended, instructions, issues };
  });
  return { revision, trace, browser: 'open', native: 'open', observedParticipants: 'open' };
}

const checks = {
  form: ['error-state', 'mobile-label', 'language-switch', 'bidi-amount'],
  dialog: ['initial-focus'],
};

function checkState(check, state, pinnedState) {
  switch (check) {
    case 'error-state': return state.errorState === true;
    case 'mobile-label': return Number.isFinite(state.textWidth) && Number.isFinite(state.availableWidth) && state.textWidth <= state.availableWidth;
    case 'language-switch': return state.languageSwitch === true;
    case 'bidi-amount': return text(pinnedState.expectedDisplay) && state.display === pinnedState.expectedDisplay;
    case 'initial-focus': return reviewDialog({ initial: state.initialFocus }).initialFocus === 'recorded-in-dialog';
    default: throw new TypeError('Unknown component check');
  }
}

export function revisionReview({ baseline, candidate, scans, priorChart }) {
  requireThat(text(baseline.revision) && text(candidate.revision) && baseline.revision !== candidate.revision,
    'Expected distinct prototype and build revisions');
  const selected = Object.entries(checks).filter(([component]) =>
    !isDeepStrictEqual(baseline[component], candidate[component])).flatMap(([component, kinds]) =>
    kinds.map(check => ({ component, check })));
  const missing = [];
  const findings = [];
  for (const { component, check } of selected) {
    const before = baseline[component];
    const after = candidate[component];
    requireThat(before && after && text(before.locators[check]) && text(after.locators[check]), 'Missing authored component locator');
    const baselinePass = checkState(check, before.state, before.state);
    const candidatePass = checkState(check, after.state, before.state);
    const sources = scans.filter(row => row.revision === candidate.revision && row.component === component &&
      row.check === check && row.locator === after.locators[check]);
    if (!sources.length) missing.push({ component, check, ...cite({ revision: candidate.revision, locator: after.locators[check] }) });
    if (!candidatePass) {
      requireThat(sources.every(row => text(row.id)), 'Missing scan report locator');
      findings.push({ component, check, delta: baselinePass ? 'regression' : 'still-failing',
        baseline: { revision: baseline.revision, locator: before.locators[check] },
        candidate: { revision: candidate.revision, locator: after.locators[check] },
        reports: [...new Set(sources.map(row => row.id))], retest: 'required' });
    }
  }
  const retained = baseline.chart && text(baseline.chart.revision) && isDeepStrictEqual(baseline.chart, candidate.chart) &&
    priorChart?.revision === baseline.chart.revision && priorChart.locator === baseline.chart.locator ? cite(priorChart) : null;
  return { baseline: baseline.revision, candidate: candidate.revision, selected, missing, findings, retainedChartEvidence: retained,
    disposition: findings.length || missing.length ? 'withheld' : 'local-comparison-only',
    browserRetest: 'open', approval: 'open' };
}

export function simulationReview({ plan, simulators, log, closestWork, hardware }) {
  const { requiredSensor, maxFailureRate, task, regime } = plan;
  requireThat([task, regime, requiredSensor].every(text) && Number.isFinite(maxFailureRate) && maxFailureRate >= 0 &&
    maxFailureRate <= 1 && simulators.length > 0 && unique(simulators.map(row => row.id)) &&
    simulators.every(row => text(row.id) && text(row.sensor) && ['held', 'unavailable'].includes(row.availability)),
  'Invalid toy benchmark plan');
  const ranked = simulators.map(row => ({ id: row.id, sensor: row.sensor, availability: row.availability,
    fits: row.sensor === requiredSensor, ...cite(row) })).sort((a, b) => Number(b.fits) - Number(a.fits));
  const selected = ranked.find(row => row.fits && row.availability === 'held') ?? null;
  const blockers = [];
  if (!selected) blockers.push('no-held-fitting-simulator');
  let offline = null;
  if (log !== null) {
    const simulator = ranked.find(row => row.id === log.simulatorId);
    requireThat(simulator?.revision === log.revision && log.task === task && log.regime === regime && text(log.sensor) &&
      typeof log.domainShift === 'boolean' && count(log.trials, 1, Number.MAX_SAFE_INTEGER) && count(log.failures, 0, log.trials),
    'Invalid or stale held log');
    const failureRate = log.failures / log.trials;
    const comparable = simulator.id === selected?.id && log.sensor === requiredSensor && !log.domainShift;
    if (!comparable) blockers.push('offline-log-not-comparable');
    if (comparable && failureRate > maxFailureRate) blockers.push('simulation-threshold-failed');
    offline = { ...cite(log), simulatorId: simulator.id, sensor: log.sensor, domainShift: log.domainShift,
      failures: log.failures, trials: log.trials, failureRate, score: comparable ? (failureRate <= maxFailureRate ? 'pass' : 'fail') : 'descriptive-only' };
  } else blockers.push('no-held-log');
  requireThat(typeof hardware.available === 'boolean' && typeof hardware.calibrated === 'boolean' && text(hardware.sensor),
    'Invalid hardware constraints');
  const transferBlockers = [
    ...(!hardware.available ? ['hardware-unavailable'] : []),
    ...(!hardware.calibrated ? ['calibration-missing'] : []),
    ...(hardware.sensor !== requiredSensor ? ['sensor-mismatch'] : []),
    ...(!text(hardware.unmodeledError) ? [] : ['unmodeled-sensor-error']),
    'separate-authorization-and-evidence-required',
  ];
  return { task, regime, metric: 'failed-trials / held-trials', maxFailureRate, ranked, selected: selected?.id ?? null,
    closestWork: cite(closestWork), offline, blockers, disposition: blockers.length ? 'limited-offline-evidence' : 'simulation-only',
    transferBlockers, sensorLimitation: text(hardware.unmodeledError) ? hardware.unmodeledError : null,
    hardwareValidation: 'blocked', realWorldPerformance: 'unverified', liveSimulation: 'open', actualAccess: 'open', authority: 'open' };
}
