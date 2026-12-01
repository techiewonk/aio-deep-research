import assert from 'node:assert/strict';
import test from 'node:test';
import { deploymentReview, feedbackReview, taskReview, recoveryReplay, revisionReview, simulationReview }
  from '../../../skills/research-pilot-readiness/scripts/check-workshop-revision-readiness.mjs';

const ref = (revision, locator) => ({ revision, locator });
const asOf = '2031-05-20';
const reviewOn = '2031-05-27';
const revision = 'enrollment-r2';
const task = Object.freeze({ id: 'confirm-enrollment', revision,
  prompt: 'Use the workshop enrollment form to record whether you meet the entry requirements.',
  requiredStep: 'eligibility-confirmation', target: 'eligibility-link' });
const attempt = (id, firstClick, steps, assisted, opened = true) => ({
  ...ref(revision, `attempts/${id}`), taskId: task.id, firstClick, steps, assisted, opened, satisfaction: 5,
});

const prototype = {
  revision: 'enrollment-r1',
  form: { state: { errorState: true, textWidth: 82, availableWidth: 100, languageSwitch: true,
    expectedDisplay: '١٢٫٥ ر.س', display: '١٢٫٥ ر.س' }, locators: {
    'error-state': 'prototype/enrollment/error', 'mobile-label': 'prototype/enrollment/phone/label',
    'language-switch': 'prototype/notice/en-ar/switch', 'bidi-amount': 'prototype/notice/ar/amount',
  } },
  dialog: { state: { initialFocus: 'dialog-title' }, locators: { 'initial-focus': 'prototype/help/open' } },
  chart: ref('workshop-totals-r1', 'workshop-totals/labels'),
};
const candidate = {
  revision,
  form: { state: { ...prototype.form.state, errorState: false, availableWidth: 70, languageSwitch: false,
    display: 'ر.س ٥٫٢١' }, locators: {
    'error-state': 'build/enrollment/error', 'mobile-label': 'build/enrollment/phone/label',
    'language-switch': 'build/notice/en-ar/switch', 'bidi-amount': 'build/notice/ar/amount',
  } },
  dialog: { state: { initialFocus: null }, locators: { 'initial-focus': 'build/help/open' } },
  chart: { ...prototype.chart },
};
const scan = (id, component, check) => ({ id, component, check, ...ref(revision, candidate[component].locators[check]) });
const errorScan = scan('component-review#3', 'form', 'error-state');
const scans = [errorScan, { ...errorScan }, scan('design-delta#2', 'form', 'error-state'),
  scan('design-delta#3', 'form', 'mobile-label'), scan('locale-review#1', 'form', 'language-switch'),
  scan('locale-review#2', 'form', 'bidi-amount'), scan('dialog-review#1', 'dialog', 'initial-focus'),
  { ...scan('stale-report#1', 'dialog', 'initial-focus'), revision: prototype.revision }];

const simPlan = Object.freeze({ task: 'sort colored cards on a toy tabletop', regime: 'offline-seeded-card-layouts',
  requiredSensor: 'color-grid', maxFailureRate: 0.2 });
const sim = {
  plan: simPlan,
  simulators: [
    { id: 'range-walk', sensor: 'range-grid', availability: 'held', ...ref('range-r1', 'benchmarks/range') },
    { id: 'color-walk', sensor: 'color-grid', availability: 'held', ...ref('color-r1', 'benchmarks/color') },
  ],
  log: { simulatorId: 'color-walk', sensor: 'color-grid', task: simPlan.task, regime: simPlan.regime,
    domainShift: false, trials: 10, failures: 2, ...ref('color-r1', 'offline/cards/batch-1') },
  closestWork: ref('class-example-r1', 'lesson/card-sorting-example'),
  hardware: { available: false, calibrated: false, sensor: 'force-sensor', unmodeledError: 'fictional drift not represented' },
};

test('shared workshop pilot fixture: scope and consent, task and recovery, revision deltas, and offline evidence', () => {
  const audit = {
    revision, asOf, quality: { ...ref(revision, 'quality/check-1'), result: 'pass' },
    output: { ...ref(revision, 'manifest/listing-4'), state: 'restricted-exposed' },
    scope: { ...ref(revision, 'scope/review-2'), allowed: ['workshop:read'], declared: ['workshop:read', 'workshop:write'] },
    mitigation: { owner: 'pilot-maintainer', removeRestrictedOutput: true, targetScopes: ['workshop:read'],
      rollbackCondition: 'Revert to the pinned offline baseline if a restricted listing recurs or the scope check fails.',
      rollbackRevision: prototype.revision, reviewOn },
  };
  const gate = deploymentReview(audit);
  assert.equal(gate.quality, 'pass');
  assert.deepEqual(gate.blockers, ['restricted-output', 'overbroad-scope']);
  assert.deepEqual(gate.excess, ['workshop:write']);
  assert.deepEqual(gate.evidence.map(row => row.locator), ['quality/check-1', 'manifest/listing-4', 'scope/review-2']);
  assert.deepEqual(gate.remediation, audit.mitigation);
  assert.equal(gate.disposition, 'blocked');
  assert.deepEqual([gate.liveAccess, gate.authority, gate.actualDisclosure], ['open', 'open', 'open']);
  assert.throws(() => deploymentReview({ ...audit, mitigation: { ...audit.mitigation, targetScopes: ['workshop:write'] } }), /remediation/);

  const feedback = {
    permissions: [{ id: 'f1', state: 'consented' }, { id: 'f2', state: 'consented' }, { id: 'f3', state: 'withdrawn' }],
    signals: [{ id: 'f1', code: 'clarify', ...ref(revision, 'feedback/1') },
      { id: 'f2', code: 'retain', ...ref(revision, 'feedback/2') }],
    choices: ['clarify', 'retain'], asOf,
    followUp: { owner: 'pilot-maintainer', reviewOn, taskId: 'retest-eligibility', sampleCap: 5, requiredUnaided: 4 },
  };
  const permittedOnly = feedbackReview(feedback);
  const withWithdrawn = feedbackReview({ ...feedback,
    signals: [...feedback.signals, { id: 'f3', code: 'clarify', ...ref(revision, 'feedback/withdrawn') }] });
  assert.deepEqual(withWithdrawn, permittedOnly); // The withdrawn vote would break the tie if counted.
  assert.equal(permittedOnly.decision, 'no-decision');
  assert.deepEqual(permittedOnly.evidence.map(row => row.id), ['f1', 'f2']);
  assert.equal(permittedOnly.excludedCount, 1);
  assert.deepEqual(permittedOnly.followUp, { ...feedback.followUp, state: 'proposed' });
  assert.equal(permittedOnly.actualConsent, 'open');

  const usability = taskReview({ task,
    attempts: [attempt('A1', task.target, [task.requiredStep], false),
      attempt('A2', 'help', [task.requiredStep], true), attempt('A3', null, [], false)],
    walkthrough: { revision, labels: ['Continue', 'Continue'], beforeBack: { location: 'eligibility', focus: 'confirm' },
      afterBack: { location: null, focus: null }, completionReachable: false, helpVisible: false,
      completion: ref(revision, 'walkthrough/step-2/back-and-submit'), help: ref(revision, 'walkthrough/step-1/help') },
    retest: { touchpoint: task.requiredStep, taskId: feedback.followUp.taskId,
      criterion: 'Confirm eligibility unaided and return with location and focus restored.' },
  });
  assert.deepEqual(usability.task, task);
  const oneOfThree = { count: 1, denominator: 3 };
  assert.deepEqual(usability.completion, { unaided: oneOfThree, assisted: oneOfThree, abandoned: oneOfThree });
  assert.deepEqual(usability.firstClick, { hit: oneOfThree, miss: oneOfThree, 'non-click': oneOfThree });
  assert.deepEqual(usability.failures, [{ ...ref(revision, 'attempts/A3'), issue: 'required-step-missed' }]);
  assert.ok(usability.observations.every(row => row.satisfaction === 5));
  assert.deepEqual(usability.expert.map(({ locator, severity, reasons, evidenceKind }) => ({ locator, severity, reasons, evidenceKind })), [
    { locator: 'walkthrough/step-2/back-and-submit', severity: 'blocker', evidenceKind: 'synthetic-expert-walkthrough',
      reasons: ['indistinct-labels', 'back-lost-location', 'back-lost-focus', 'completion-path-blocked'] },
    { locator: 'walkthrough/step-1/help', severity: 'minor', evidenceKind: 'synthetic-expert-walkthrough', reasons: ['help-not-discoverable'] },
  ]);
  assert.equal(usability.retest.state, 'required');
  assert.equal(usability.retest.touchpoint, task.requiredStep);
  assert.equal(usability.retest.taskId, permittedOnly.followUp.taskId);
  assert.deepEqual(usability.retest.evidence.map(row => row.locator), ['attempts/A3', 'walkthrough/step-2/back-and-submit']);
  assert.deepEqual([usability.observedParticipants, usability.browser], ['open', 'open']);

  const steps = rev => ['enter', 'error', 'resume', 'enter', 'timeout', 'resume'].map((action, i) =>
    ({ action, value: action === 'enter' ? 'paper workshop' : null, ...ref(rev, `model/step-${i + 1}`) }));
  const impaired = recoveryReplay({ revision, keepOnError: false, keepOnTimeout: false, timeoutWarning: false, recovery: false }, steps(revision));
  assert.deepEqual(impaired.trace.flatMap(row => row.issues), ['repeated-entry', 'timeout-lost-input', 'unexpected-timeout']);
  assert.deepEqual([impaired.trace[1].retained, impaired.trace[4].retained], [false, false]);
  const next = 'enrollment-r3';
  const repaired = recoveryReplay({ revision: next, keepOnError: true, keepOnTimeout: true, timeoutWarning: true, recovery: true }, steps(next));
  assert.deepEqual(repaired.trace.flatMap(row => row.issues), []);
  assert.ok(repaired.trace.every(row => row.retained));
  assert.equal(repaired.trace[1].instructions, 'Choose Resume to return to your answer.');
  assert.equal(repaired.trace[4].instructions, repaired.trace[1].instructions);
  assert.deepEqual([repaired.browser, repaired.native, repaired.observedParticipants], ['open', 'open', 'open']);

  const revisions = { baseline: prototype, candidate, scans, priorChart: prototype.chart };
  const comparison = revisionReview(revisions);
  assert.deepEqual(comparison.findings.map(row => [row.check, row.delta, row.candidate.locator]), [
    ['error-state', 'regression', 'build/enrollment/error'], ['mobile-label', 'regression', 'build/enrollment/phone/label'],
    ['language-switch', 'regression', 'build/notice/en-ar/switch'], ['bidi-amount', 'regression', 'build/notice/ar/amount'],
    ['initial-focus', 'regression', 'build/help/open'],
  ]);
  assert.equal(comparison.selected.length, 5);
  assert.deepEqual(comparison.findings[0].reports, ['component-review#3', 'design-delta#2']);
  assert.deepEqual(comparison.findings[4].reports, ['dialog-review#1']);
  assert.deepEqual(comparison.retainedChartEvidence, prototype.chart);
  assert.equal(candidate.form.state.expectedDisplay, prototype.form.state.expectedDisplay);
  const changedExpectation = { ...candidate, form: { ...candidate.form,
    state: { ...candidate.form.state, expectedDisplay: candidate.form.state.display } } };
  assert.ok(revisionReview({ ...revisions, candidate: changedExpectation }).findings.some(row => row.check === 'bidi-amount'));
  assert.equal(comparison.disposition, 'withheld');
  assert.deepEqual([comparison.approval, comparison.browserRetest], ['open', 'open']);
  assert.equal(revisionReview({ ...revisions, candidate: { ...candidate, chart: { ...candidate.chart, revision: 'unrelated' } } }).retainedChartEvidence, null);
  assert.equal(revisionReview({ ...revisions, scans: [] }).missing.length, 5);

  const scores = simulationReview(sim);
  assert.equal(scores.selected, 'color-walk');
  assert.deepEqual(scores.ranked.map(row => [row.id, row.fits]), [['color-walk', true], ['range-walk', false]]);
  assert.deepEqual(scores.closestWork, sim.closestWork);
  assert.equal(scores.regime, simPlan.regime);
  assert.equal(scores.metric, 'failed-trials / held-trials');
  assert.equal(scores.maxFailureRate, 0.2);
  assert.deepEqual([scores.offline.failureRate, scores.offline.score, scores.disposition], [0.2, 'pass', 'simulation-only']);
  const failed = simulationReview({ ...sim, log: { ...sim.log, failures: 3 } });
  assert.equal(failed.offline.score, 'fail');
  assert.deepEqual(failed.blockers, ['simulation-threshold-failed']);
  assert.deepEqual(scores.transferBlockers, ['hardware-unavailable', 'calibration-missing', 'sensor-mismatch',
    'unmodeled-sensor-error', 'separate-authorization-and-evidence-required']);
  assert.equal(scores.sensorLimitation, sim.hardware.unmodeledError);
  assert.deepEqual([scores.hardwareValidation, scores.realWorldPerformance, scores.actualAccess, scores.authority],
    ['blocked', 'unverified', 'open', 'open']);
  const offlineOnly = simulationReview({ ...sim,
    simulators: [sim.simulators[0], { ...sim.simulators[1], availability: 'unavailable' }],
    log: { ...sim.log, domainShift: true, sensor: 'legacy-color-grid' } });
  assert.equal(offlineOnly.selected, null);
  assert.deepEqual(offlineOnly.blockers, ['no-held-fitting-simulator', 'offline-log-not-comparable']);
  assert.deepEqual([offlineOnly.offline.failureRate, offlineOnly.offline.score, offlineOnly.disposition, offlineOnly.liveSimulation],
    [0.2, 'descriptive-only', 'limited-offline-evidence', 'open']);
});
