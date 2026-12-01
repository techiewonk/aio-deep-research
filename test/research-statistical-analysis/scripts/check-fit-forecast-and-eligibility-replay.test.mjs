import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileExports, replay, scoreForecasts } from '../../../skills/research-statistical-analysis/scripts/check-fit-forecast-and-eligibility-replay.mjs';

const receipts = replay();
const near = (actual, expected, tol = 1e-10) => assert.ok(Math.abs(actual - expected) < tol, `${actual} != ${expected}`);

test('distinct binary and offset count diagnostics; unequal records block comparison; exports resolve to accepted fit', () => {
  const { binary, overdispersed, incomplete, comparison, accepted, table, appendix, reconciled } = receipts.regression;
  const separated = binary.tileFits[0];
  assert.equal(separated.separation, 'complete');
  assert.equal(separated.coefficient, null);
  assert.equal(separated.dispersion.status, 'not-evaluated-on-failed-fit');
  assert.equal(overdispersed.offset, 'log(exposure)');
  assert.equal(overdispersed.status, 'excess-dispersion');
  assert.equal(overdispersed.pearson / overdispersed.df, 6);
  near(overdispersed.logRateRatio, Math.log(3));
  assert.equal(overdispersed.terms, null);
  assert.deepEqual(incomplete.excludedRowIds, ['ticket-2']);
  assert.deepEqual(comparison, { fitIds: ['count-wide', 'count-trimmed'], leftOnly: ['ticket-2'], rightOnly: [],
    reason: 'unequal-eligible-rows', status: 'blocked' });
  assert.equal(accepted.revision, 'ticket-control-v1');
  near(accepted.pearson, 1);
  const term = accepted.terms.find(r => r.term === 'B-minus-A');
  near(term.estimate, Math.log(3));
  const half = 1.959963984540054 * Math.sqrt(2 / 9);
  near(term.interval[0], Math.log(3) - half);
  near(term.interval[1], Math.log(3) + half);
  assert.ok(reconciled);
  assert.equal(reconcileExports(accepted, { ...table, reference: { ...table.reference, revision: 'stale' } }, appendix), false);
  const wrongBounds = structuredClone(appendix);
  wrongBounds.records['B-minus-A'].lower += 1;
  assert.equal(reconcileExports(accepted, table, wrongBounds), false);
  assert.equal(reconcileExports(overdispersed, table, appendix), false);
});

test('forecast maturity, exact pairing, band counts and refit holdout', () => {
  const { trialGate, original, refit } = receipts.forecasting;
  assert.deepEqual(trialGate.records.map(r => r.reason ?? r.status), ['scorable', 'absent-forecast', 'mismatched-target-or-revision']);
  near(trialGate.records[0].brier, 0.04);
  assert.deepEqual(original.records.map(r => r.reason ?? r.status), ['scorable', 'scorable', 'scorable', 'unresolved-outcome']);
  assert.deepEqual(original.bands.map(r => [r.forecaster, r.n, r.eventFraction]), [['A', 0, null], ['A', 2, 0.5], ['B', 1, 1], ['B', 0, null]]);
  near(refit.shift, 0.5);
  assert.deepEqual(refit.records.map(r => r.reason ?? r.status), ['not-out-of-training', 'not-out-of-training', 'scorable', 'unresolved-outcome']);
  assert.equal(refit.bands[1].n, 1);
  assert.equal(refit.bands[1].eventFraction, 0);
  const key = { id: 'late-issued', due: '2030-05-02', target: 'room', revision: 'v1' };
  assert.equal(scoreForecasts([{ ...key, forecast: { ...key, issued: key.due, p: 0.5 }, outcome: null }], key.due).records[0].reason,
    'invalid-forecast');
});

test('split-adjusted event returns align shared endpoints and reveal benchmark and window sensitivity', () => {
  const { adjustment, rawSplitReturn, adjustedSplitReturn, comparisons } = receipts.market;
  assert.deepEqual(adjustment.adjusted, [50, 50, 51, 51, 54, 54]);
  near(rawSplitReturn, -0.49);
  near(adjustedSplitReturn, 0.02);
  assert.deepEqual(comparisons.map(r => r.alignedDays), [[2, 3], [2, 3], [2, 3], [2, 3, 4]]);
  assert.deepEqual(comparisons[1].rows.slice(-2).map(r => r.excess), [null, null]);
  assert.equal(comparisons[3].rows.at(-1).excess, null);
  near(comparisons[0].cumulativeAbnormalReturn, 0);
  near(comparisons[1].cumulativeAbnormalReturn, 0);
  near(comparisons[2].cumulativeAbnormalReturn, 0.01);
  near(comparisons[3].cumulativeAbnormalReturn, 0.01 + 54 / 51 - 102 / 101);
});

test('retention counts repeat visits once and separates incomplete follow-up from observed non-return', () => {
  const { cohorts, laterMinusEarlier, laterMinusEarlierAllEntrants } = receipts.retention;
  assert.deepEqual(cohorts.map(c => c.retainedIds), [['a1', 'a2'], ['b1']]);
  assert.deepEqual(cohorts.map(c => c.matureIds.length), [4, 2]);
  assert.deepEqual(cohorts[1].immatureIds, ['b3', 'b4']);
  assert.equal(laterMinusEarlier, 0);
  assert.equal(laterMinusEarlierAllEntrants, -0.25);
});

test('both local optima retained; interval and inferential closure withheld', () => {
  const e = receipts.estimation;
  assert.equal(e.fits.length, 2);
  assert.ok(e.fits.every(x => x.converged));
  near(e.fits[0].x, -1, 1e-8);
  near(e.fits[1].x, 1, 1e-8);
  near(e.objectiveGap, 4 / 15);
  assert.deepEqual(e.blockers, ['interval-method-not-reviewed', 'material-optimum-disagreement']);
  assert.equal(e.inference, 'withheld');
  assert.equal(e.interval, null);
});

test('reproducible ranks despite common-cause confounding and no overlap', () => {
  const a = receipts.association;
  assert.deepEqual(a.resamples, replay().association.resamples);
  assert.equal(a.full[0].name, 'reminder');
  assert.ok(a.scorable >= 95 && a.reminderTop >= 0.95 * a.scorable);
  assert.equal(a.commonCause, 'schedule');
  assert.equal(a.treatmentOverlap, false);
  assert.equal(a.causalClaim, 'withheld');
});

test('method routing keeps insufficient and unsupported inputs out of estimation', () => {
  const r = receipts.methodSelection;
  assert.equal(r.durations.status, 'review-time-to-event');
  assert.ok(r.durations.missingChecks.includes('censoring mechanism'));
  assert.equal(r.terminal.status, 'insufficient-for-survival');
  assert.equal(r.staggered.status, 'reject-independent-pooled');
  assert.ok(r.staggered.assumptions.includes('parallel untreated trends'));
  assert.ok(r.staggered.assumptions.includes('dependence-aware uncertainty by unit'));
  assert.deepEqual(r.staggered.dependency, { name: 'fictional-panel-engine', status: 'unverified-unsupported' });
});
