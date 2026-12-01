import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { auditTransitionTrace, checkDiscovery, checkTransfer, fixtureDigest, rankFailureModes, reviewInstrumentModel }
  from '../../skills/research-pilot-readiness/scripts/check-instrument-pilot-replay.mjs';

const baseline = 'toy-workshop-form-r1';
const revised = 'toy-workshop-form-r2';
const cell = (build, input, widthPx, overrides = {}) => ({
  build, task: 'toy-open-summary', theme: 'dark', widthPx, zoom: 100, locale: 'en-XA', input, ...overrides,
});
const model = {
  version: 1, baseline, revised, fidelity: 'Scripted education-form scenarios; no rendered instrument or persistent data',
  omittedSafeguards: ['consent persistence'],
  matrix: [
    cell(baseline, 'keyboard', 320, { zoom: 200, submitRightPx: 360, radioSelected: 'outline', radioUnselected: 'outline',
      focusOccluded: true, focusOrder: ['toy-summary', 'toy-choice'], expectedOrder: ['toy-choice', 'toy-summary'] }),
    cell(baseline, 'touch', 320, { zoom: 200, submitRightPx: 360 }),
    cell(baseline, 'keyboard', 960, { submitRightPx: 910, expectedTarget: 'toy-summary', target: 'toy-top' }),
    cell(baseline, 'touch', 960, { submitRightPx: 910 }),
    cell(baseline, 'keyboard+screen-reader', 960, { expectedTarget: 'toy-summary', target: 'toy-top' }),
    cell(revised, 'keyboard', 960, { expectedTarget: 'toy-summary', target: 'toy-summary' }),
  ],
  untested: [cell(revised, 'keyboard+screen-reader', 960)],
  locale: { build: revised, locale: 'ar-XB', dir: 'rtl', device: '320px model',
    consent: { textWidthPx: 314, availablePx: 280 }, date: { expected: 'toy-date', observed: 'toy-date' }, untested: [] },
};
const scanner = fileURLToPath(new URL('../../skills/research-pilot-readiness/scripts/check-interface-observation-revision-delta.mjs', import.meta.url));
function reportSide(buildId, reportId, observations) {
  const identity = { buildId, reportId, scannerId: 'toy-interface-scan', scannerRevision: 'r1', scopeId: 'toy-workshop-form' };
  const reportJson = JSON.stringify({ ...identity, observations });
  return { pin: { ...identity, sha256: createHash('sha256').update(reportJson).digest('hex') }, reportJson };
}
const observation = (id, kind, locale, locator, expected, observed) => ({ id, kind, locale, locator, expected, observed });
const name = observation('toy-name', 'accessible-name-mismatch', 'en-XA', '#summary', 'Workshop summary', 'Continue');
const status = observation('toy-status', 'unannounced-status', 'en-XA', '#save-status', 'Saved announcement', 'No modeled announcement');
const clip = observation('toy-clip', 'clipped-consent', 'ar-XB', '#consent-note', 'Full note visible', '314px in 280px');
const scan = { schemaVersion: 1, baseline: reportSide(baseline, 'toy-report-r1', [name, status]),
  current: reportSide(revised, 'toy-report-r2', [status, clip]) };

const risk = (id, mode, severity, occurrence, detectability) => ({ id, mode, severity, occurrence, detectability, severityScale: 'toy-severity-v1' });
const risks = [risk('toy-format', 'Truncated heading', 1, 1, 1), risk('toy-submit', 'Submit inaccessible', 3, 3, 2),
  risk('toy-label', 'Ambiguous label', 2, 2, 2), risk('toy-date', 'Date mismatch', 2, 2, null)];

const confirmation = 'Confirm final entry';
const snapshot = (atMs, event, state, visible, extra = {}) => ({ atMs, event, state, visible, announced: visible,
  draft: 'toy-draft-a', commits: 0, reducedMotion: true, decorativeMotionMs: 0, ...extra });
const waiting = { progress: 'indeterminate' };
const rollback = { optimistic: false, rollback: true, recovery: { action: 'retry', keyboard: true } };
const trace = { build: revised, confirmation, steps: [
  snapshot(0, 'initial', 'empty', 'No entry', { draft: null }),
  snapshot(10, 'edit', 'editing', 'Editing'),
  snapshot(20, 'upload', 'waiting', 'Waiting', waiting),
  snapshot(5000, 'stall', 'waiting', 'Waiting', waiting),
  snapshot(5100, 'cancel', 'editing', 'Editing'),
  snapshot(5200, 'save', 'waiting', 'Waiting', { ...waiting, optimistic: true }),
  snapshot(5400, 'reject', 'failed', 'Save failed', rollback),
  snapshot(5500, 'retry', 'waiting', 'Waiting', waiting),
  snapshot(5700, 'interrupt', 'failed', 'Save failed', rollback),
  snapshot(5800, 'retry', 'waiting', 'Waiting', waiting),
  snapshot(6100, 'save-ack', 'saved', 'Saved'),
  snapshot(6200, 'submit', 'saved', 'Saved', { consent: false, confirmed: confirmation }),
  snapshot(6300, 'submit', 'saved', 'Saved', { consent: true, confirmed: 'Other copy' }),
  snapshot(6400, 'submit', 'waiting', 'Waiting', { ...waiting, consent: true, confirmed: confirmation }),
  snapshot(6401, 'duplicate-submit', 'waiting', 'Waiting', waiting),
  snapshot(6500, 'submit-ack', 'submitted', 'Submitted', { commits: 1 }),
] };

const transferPlan = { id: 'toy-transfer-plan', calibration: 'toy-indoor-calibration-r1', margin: 1, maxRange: 2,
  sites: ['toy-indoor', 'toy-outdoor'] };
const readings = (reference, ...readings) => ({ reference, readings, unit: 'degC' });
const transfer = { plan: transferPlan, planSha256: fixtureDigest(transferPlan), sites: [
  { id: 'toy-indoor', context: 'indoor', paired: [readings(17, 16, 18), readings(20, 19, 21), readings(23, 22, 24)] },
  { id: 'toy-outdoor', context: 'outdoor', paired: [readings(20, 22, 24)] },
] };
const discoveryPlan = { id: 'toy-router-probe', nonGoal: 'judging-eligibility', cutoff: 10 };
const discovery = { plan: discoveryPlan, planSha256: fixtureDigest(discoveryPlan), records:
  ['Workshop: Catalog', 'Notice: Closures', 'Workshop: Labels', 'Memo: Room maps', 'Workshop: Calendars',
    'Notice: Hours', 'Workshop: Shelf numbers', 'Memo: Seating', 'Workshop: Signs', 'Notice: Deliveries']
    .map((title, index) => ({ id: `toy-title-${index}`, title, routed: index % 2 === 0 && index !== 8 ? 'queue' : 'defer' })) };

test('grouped pilot-readiness replay: fictional records only', async t => {
  await t.test('prototype scope, modeled friction and held scanner revision delta', () => {
    const sha256 = fixtureDigest(model);
    const outcome = reviewInstrumentModel({ fixture: model, sha256 });
    assert.equal(outcome.disposable, true);
    assert.deepEqual(outcome.omittedSafeguards, ['consent persistence']);
    assert.equal(outcome.uncontrolledUse, 'blocked');
    assert.equal(outcome.observedKeyboard, 'not-observed');
    assert.equal(outcome.observedScreenReader, 'not-observed');
    assert.deepEqual(outcome.untested, model.untested);
    assert.deepEqual(outcome.navigation.map(row => [row.original.input, row.modelRetest, row.disposition]), [
      ['keyboard', 'passed-in-model', 'open-awaiting-observed-task-pass-on-revised-build'],
      ['keyboard+screen-reader', 'not-run', 'open-awaiting-observed-task-pass-on-revised-build'],
    ]);
    assert.deepEqual(outcome.modeled.map(({ scope, findings }) => [scope.theme, scope.widthPx, scope.zoom, scope.input, findings]), [
      ['dark', 320, 200, 'keyboard', ['indistinguishable-selected-radio', 'focus-hidden-by-scrim', 'clipped-submit', 'reordered-focus']],
      ['dark', 320, 200, 'touch', ['clipped-submit']],
      ['dark', 960, 100, 'keyboard', ['wrong-navigation-target']],
      ['dark', 960, 100, 'touch', []],
      ['dark', 960, 100, 'keyboard+screen-reader', ['wrong-navigation-target']],
      ['dark', 960, 100, 'keyboard', []],
    ]);
    assert.equal(outcome.locale.consent, 'clipped-consent');
    assert.throws(() => reviewInstrumentModel({ sha256, fixture: { ...model, omittedSafeguards: [] } }), /pin mismatch/);
    assert.throws(() => reviewInstrumentModel({ sha256: fixtureDigest({ ...model, untested: [model.matrix[0]] }),
      fixture: { ...model, untested: [model.matrix[0]] } }), /overlapping/);

    const result = spawnSync(process.execPath, [scanner], { encoding: 'utf8', input: JSON.stringify(scan), timeout: 5000 });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    const delta = JSON.parse(result.stdout);
    assert.equal(delta.current.pin.buildId, revised);
    assert.deepEqual(delta.observations.map(row => [(row.current ?? row.baseline).kind, row.status]), [
      ['clipped-consent', 'newly-observed'], ['accessible-name-mismatch', 'no-longer-observed'], ['unannounced-status', 'persistent'],
    ]);
  });

  await t.test('three anchored ratings, pending detectability and incompatible scale', () => {
    const result = rankFailureModes(risks);
    assert.deepEqual(result.ranked.map(row => [row.id, row.priority]), [['toy-submit', 18], ['toy-label', 8], ['toy-format', 1]]);
    assert.deepEqual(result.pending, [{ id: 'toy-date', reason: 'missing-detectability' }]);
    assert.deepEqual(Object.values(result.scales).map(scale => scale.anchors.length), [3, 3, 3]);
    assert.throws(() => rankFailureModes([...risks, { ...risks[0], id: 'toy-other', severityScale: 'toy-other-scale' }]), /Incompatible severity/);
  });

  await t.test('guarded state trace with rollback, recovery and one acknowledged commit', () => {
    const clean = auditTransitionTrace(trace);
    assert.equal(clean.verifiedOneCommitInTrace, true);
    assert.ok(clean.reports.every(step => step.flags.length === 0));
    const bad = structuredClone(trace);
    Object.assign(bad.steps[3], { visible: 'Saved', announced: '', progress: '100%' });
    bad.steps[4].draft = 'toy-lost-input';
    Object.assign(bad.steps[6], { announced: '', rollback: false, recovery: null, decorativeMotionMs: 200 });
    bad.steps[11].state = 'waiting';
    bad.steps[14].commits = 2;
    const findings = auditTransitionTrace(bad);
    assert.deepEqual(findings.reports[3].flags, ['dishonest-progress', 'incorrect-or-unannounced-status', 'premature-success']);
    assert.deepEqual(findings.reports[4].flags, ['lost-input-on-cancel']);
    assert.deepEqual(findings.reports[6].flags, ['missing-rollback', 'incorrect-or-unannounced-status', 'inaccessible-recovery', 'motion-not-reduced']);
    assert.ok(findings.reports[11].flags.includes('unguarded-submit'));
    assert.ok(findings.reports[14].flags.includes('invalid-duplicate-activation'));
    assert.equal(findings.verifiedOneCommitInTrace, false);
    const doubleAck = structuredClone(trace);
    doubleAck.steps.push({ ...doubleAck.steps.at(-1), atMs: 6600, commits: 2 });
    assert.ok(auditTransitionTrace(doubleAck).reports.at(-1).flags.includes('invalid-submit-ack'));
  });

  await t.test('repeatability does not repair a local transfer failure', () => {
    const result = checkTransfer(transfer);
    assert.deepEqual(result.results.map(row => [row.meanOffset, row.repeatabilityRange, row.passesLocalLimits]),
      [[0, 2, true], [3, 2, false]]);
    assert.equal(result.pooledMeanOffset, 0.75);
    assert.equal(result.calibrationTransfer, 'held');
    assert.equal(result.invariant, 'retain-degC-reporting-unit-in-fixture');
    assert.deepEqual(result.retestSites, ['toy-outdoor']);
    assert.match(result.retest, /paired reference readings/);
    assert.throws(() => checkTransfer({ ...transfer, plan: { ...transferPlan, margin: 3 } }), /plan pin/);
  });

  await t.test('ten mechanical title routes do not judge eligibility', () => {
    const result = checkDiscovery(discovery);
    assert.equal(result.rows.length, 10);
    assert.deepEqual(result.rows.filter(row => !row.match).map(row => row.id), ['toy-title-8']);
    assert.equal(result.matched, 9);
    assert.equal(result.cutoff, 10);
    assert.equal(result.disposition, 'reshape');
    assert.equal(result.productionPromotion, false);
    assert.equal(result.eligibilityDecisions, 0);
    assert.throws(() => checkDiscovery({ ...discovery, plan: { ...discoveryPlan, cutoff: 9 } }), /Invalid discovery plan/);
  });
});
