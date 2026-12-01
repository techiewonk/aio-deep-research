import assert from 'node:assert/strict';
import test from 'node:test';
import {
  branchReview, calibrationReview, designTradeoff, operationsReview, preferenceReview, surveyReview, validityReview,
} from '../../../skills/research-instrument-design/scripts/check-instrument-calibration-and-administration-gates.mjs';

const close = (observed, expected, tolerance = 1e-12) =>
  assert.ok(Math.abs(observed - expected) < tolerance, `${observed} should be near ${expected}`);

// f0622d58: linked review of separate synthetic evidence, not a model fit or interview.
test('validity retains contradictory evidence and blocks unsupported uses at both gates', () => {
  const r = validityReview();
  close(r.reliability.alpha, 225 / 227);
  assert.equal(r.reliability.completeCases, 5);
  assert.equal(r.reliability.passes, true);
  assert.equal(r.responseProcess.status, 'mismatch');
  assert.match(r.responseProcess.locator, /@1\/B#1$/);
  assert.match(r.responseProcess.intended, /after filing/);
  assert.match(r.responseProcess.interpreted, /before filing/);
  assert.equal(r.scoreUse, 'withheld');
  assert.deepEqual(r.required, ['structural evidence for the intended total', 'new response-process evidence for B']);
  assert.deepEqual(r.keyedRows[0].keyed, [1, 1, 5]);
  assert.equal(r.keyedRows[0].rawReverse, 5);
  assert.deepEqual(r.keyedRows.find(row => row.id === 'p7').keyed, [2, 2, null]);
  assert.equal(r.keyedRows.find(row => row.id === 'p7').score, 2);
  assert.deepEqual(r.denominator.excludedIds, ['p8']);
  assert.equal(r.denominator.eligible, 7);
  assert.equal(r.denominator.eligible + r.denominator.excludedIds.length, r.denominator.presented);
  assert.equal(r.invariance.metric, true);
  assert.equal(r.invariance.scalarKey, 'intercepts');
  assert.deepEqual(r.invariance.mismatches, ['B']);
  assert.equal(r.invariance.latentMeans, 'blocked');
});

// fec36672: gate against the as-of date, not today's clock.
test('calibration record linkage, boundary dates and unknown provenance', () => {
  const { register, readiness } = calibrationReview();
  assert.equal(register.length, 2);
  assert.deepEqual(readiness.map(row => row.status), ['in-date', 'overdue', 'unknown']);
  assert.deepEqual(readiness.map(row => row.daysUntilDue), [0, -1, null]);
  assert.equal(readiness[1].id, 'cards-2');
  assert.equal(readiness[1].calibrationRecord, register[1].record);
  assert.equal(readiness[1].readiness, 'blocked');
  assert.equal(readiness[2].calibrationRecord, null);
  assert.equal(readiness[2].readiness, 'blocked');
  assert.equal(calibrationReview('2031-05-21').readiness[0].status, 'overdue');
  assert.equal(calibrationReview('2031-04-19').readiness[0].status, 'unknown');
  assert.throws(() => calibrationReview('2031-02-29'), RangeError);
});

// 0227efb9, 041d7506: choice and stated endpoints are never pooled.
test('preference reports distinct denominators, price contrasts and incentive defects', () => {
  const r = preferenceReview();
  assert.deepEqual(r.arms.map(a => [a.price, a.assigned, a.stated.yes, a.choice.yes]),
    [[2, 50, 44, 30], [4, 50, 37, 15]]);
  assert.match(r.prompts.stated, /No points change/);
  assert.match(r.prompts.choice, /P points/);
  assert.match(r.estimands.choice, /assigned-price/);
  assert.deepEqual(r.arms.map(a => [a.expectedAcceptBalance, a.rejectBalance]), [[4, 6], [2, 6]]);
  assert.equal(r.arms.every(a => a.stated.estimate > a.choice.estimate), true);
  close(r.contrasts.stated.estimate, -0.14);
  close(r.contrasts.choice.estimate, -0.30);
  const [lo, hi] = r.contrasts.choice.interval95;
  assert.ok(lo < -0.30 && hi > -0.30 && hi < 0);
  assert.ok(r.contrasts.stated.interval95[1] > 0);
  assert.notDeepEqual(r.contrasts.stated.interval95, r.contrasts.choice.interval95);
  assert.deepEqual(r.issues, [{ issue: 'payout-mismatch', price: 4, expected: 2, recorded: 3 },
    { issue: 'comprehension-check-omits-payout-consequences' }]);
  assert.match(r.inference, /descriptive-only/);
  assert.equal(r.statedDemandForecast, 'prohibited');
  assert.deepEqual(preferenceReview({ weakCheck: false, wrongPayout: false }).issues, []);
});

// 020b7f5a: state, progress, retention and aggregate telemetry share a single replay.
test('branch recovery erases stale fields and denies reuse independently on expiry and missing permission', () => {
  const r = branchReview();
  assert.deepEqual(r.before, { completed: 2, total: 3, next: 'review' });
  assert.deepEqual(r.afterSwitch, { completed: 1, total: 4, next: 'folderStyle' });
  assert.deepEqual(r.removedFields, ['labels']);
  assert.deepEqual(r.currentFields, ['choose']);
  assert.deepEqual(r.resume, { status: 'denied', reasons: ['expired-or-missing-expiry', 'no-retention-permission'] });
  assert.deepEqual(branchReview({ retentionPermission: true }).resume.reasons, ['expired-or-missing-expiry']);
  assert.deepEqual(branchReview({ expiresOn: '2031-05-21' }).resume.reasons, ['no-retention-permission']);
  assert.deepEqual(r.retainedTelemetry, {
    completedStepEvents: { choose: 2, labels: 1, folderStyle: 0, folderSize: 0, review: 0 },
  });
  assert.ok(!JSON.stringify(r).includes('alphabetical'));
});

// 19075bfe, 77aa9601: prefer measured function, without extrapolating conditions.
test('dry design evidence keeps load and release criteria without clearing wet reuse', () => {
  const r = designTradeoff();
  assert.equal(r.analogs.length, 2);
  const selected = r.analogs.find(row => row.id === r.selected);
  assert.equal(selected.id, 'burr-card');
  assert.equal(selected.condition, 'dry');
  assert.ok(Number.isFinite(selected.measurement.releaseN));
  assert.match(selected.locator, /@1\/burr$/);
  assert.deepEqual(r.rejected, [{ id: 'ripple-card', reason: 'visual resemblance without measured function' }]);
  assert.deepEqual(r.criteria, { minLoadN: 12, releaseRangeN: [4, 8] });
  assert.deepEqual(r.target.dry, { loadN: 14, releaseN: 6 });
  assert.match(r.target.locator, /@1\/panel-dry$/);
  assert.equal(r.dryPass, true);
  assert.equal(r.target.wet, null);
  assert.match(r.reuseMismatch, /wet cleaning/);
  assert.equal(r.wetTransfer, 'unverified');
});

// 3e184147, 44b76671, dfca0c83: freshness and ownership independent of threshold.
test('shared indicators expose their denominators, thresholds, ages and unresolved responsibilities', () => {
  const { indicators: [screening, disagreement], attribution } = operationsReview();
  assert.deepEqual([screening.count, screening.n, screening.observed], [28, 40, 0.7]);
  assert.deepEqual([disagreement.count, disagreement.n, disagreement.observed], [12, 30, 0.4]);
  assert.deepEqual([screening.maxAgeDays, disagreement.maxAgeDays], [2, 7]);
  assert.deepEqual([screening.cadence, disagreement.cadence], ['daily', 'weekly']);
  assert.deepEqual([screening.minimum, disagreement.maximum], [0.9, 0.15]);
  assert.deepEqual([screening.ageDays, disagreement.ageDays], [1, 10]);
  for (const row of [screening, disagreement]) {
    assert.ok(row.unit && row.denominator && row.dataOwner && row.escalation);
  }
  assert.equal(screening.status, 'escalate');
  assert.equal(disagreement.current, null);
  assert.equal(disagreement.freshness, 'unknown');
  assert.equal(disagreement.ownership, 'unresolved');
  assert.equal(disagreement.status, 'not-scored');
  assert.equal(operationsReview('2031-05-17').indicators[1].status, 'not-scored'); // fresh, still unowned
  assert.equal(screening.checkOwner, 'review desk');
  assert.deepEqual(screening.contributors, ['sorting team', 'review team']);
  assert.deepEqual(attribution, { sharedMetric: screening.id, identificationEvidence: null, causalCredit: 'withheld' });
});

// 0a088ba6: separately assigned order arms and their logistics denominators.
test('survey separates constructs, normalizes reversed anchors and counts a failed invitation', () => {
  const r = surveyReview();
  assert.deepEqual(r.items.map(item => item.construct), ['finding', 'sorting']);
  assert.doesNotMatch(r.items[0].wording, /sort/);
  assert.doesNotMatch(r.items[1].wording, /find/);
  assert.deepEqual(r.originalPositionToScore, [5, 4, 3, 2, 1]);
  assert.equal(r.anchors[0].label, 'Very difficult');
  assert.equal(r.anchors[4].label, 'Very easy');
  assert.deepEqual(r.pilot.map(row => [row.order, row.assigned, row.delivered, row.completed]),
    [[['find', 'sort'], 3, 2, 2], [['sort', 'find'], 3, 3, 2]]);
  assert.match(r.pooling, /withheld/);
  assert.deepEqual(r.logistics, { attempted: 6, failedDelivery: 1, delivered: 5,
    completed: 4, deliveredNotCompleted: 1, completionOverAttempted: 4 / 6 });
});

// b7ee74cc remains open; assertions here cannot observe keyboard or screen-reader behavior.
