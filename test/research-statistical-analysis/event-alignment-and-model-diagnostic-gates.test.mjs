import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replay, structural } from '../../skills/research-statistical-analysis/scripts/check-event-alignment-and-model-diagnostic-gates.mjs';
import { replaySecond } from '../../skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs';
import { replayClusteredBinarySeparation } from '../../skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs';

const report = replay();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);

test('accounting aligns firm-specific event dates and binds both coefficients to eligible firm-years', () => {
  const { aligned, exclusionWindow, exclusions, coefficientTable } = report.accounting;
  assert.deepEqual(exclusionWindow, [-1, 1]);
  assert.deepEqual(aligned.slice(0, 2).map(row => row.days.map(d => d.day)), [[18, 19, 20, 21, 22], [23, 24, 25, 26, 27]]);
  assert.deepEqual(Object.fromEntries(exclusions), {
    'C:2031': 'missing-prior-year', 'D:2031': 'undersized-industry-year',
    'E:2031': 'conflicting-event', 'F:2030': 'undersized-industry-year',
  });
  assert.deepEqual(coefficientTable.map(fit => fit.window), [[-2, 2], [-1, 1]]);
  assert.deepEqual(coefficientTable.map(fit => fit.coefficient), [4, 3]);
  assert.deepEqual(coefficientTable.map(fit => fit.changes.map(row => row.change)), [[7, 3], [5, 2]]);
  for (const fit of coefficientTable) {
    assert.deepEqual(fit.eligibleRowIds, ['A:2031', 'B:2031']);
    assert.deepEqual(fit.changes.map(row => row.rowId), fit.eligibleRowIds);
    assert.equal(fit.clusterUnit, 'firm');
    assert.equal(fit.clusteredSE, null);
  }
});

test('first-stage warning stays on the optional ratio record', () => {
  const { rows, estimate } = report.weakIV;
  assert.equal(rows.length, 8);
  assert.equal(new Set(rows.map(r => `${r.firm}:${r.year}`)).size, 8);
  assert.equal(estimate.firstStage.slope, 1);
  assert.equal(estimate.firstStage.df, 2);
  assert.equal(estimate.firstStage.statistic, 0.125);
  assert.ok(estimate.firstStage.statistic < estimate.firstStage.minimum);
  assert.equal(estimate.warning, 'weak-first-stage-fixture');
  assert.equal(estimate.ratio, 2);
  assert.equal(estimate.causalConclusion, null);
});

test('prior and sampling failures block interpretation; influential cases and predictive failure stay visible', () => {
  const bayes = replaySecond();
  assert.deepEqual(bayes.dualFailure.blockers, ['implausible-prior-predictive', 'poor-mixing']);
  assert.equal(bayes.dualFailure.posterior, null);
  assert.equal(bayes.dualFailure.comparison.modelRanking, 'blocked');
  assert.ok(bayes.schoolGood.posterior);
  assert.equal(bayes.schoolSlow.posterior, null);
  const influence = report.predictiveInfluence;
  assert.ok(influence.gap > 0 && influence.gap < influence.closeLimit);
  for (const fit of influence.models) {
    assert.deepEqual(fit.flaggedCases.map(row => row.rowId), ['score-8']);
    assert.ok(fit.flaggedCases[0].shift > influence.influenceLimit);
  }
  assert.equal(influence.warning, 'influential-case');
  assert.equal(influence.rankingStatus, 'blocked');
  assert.equal(influence.rank, null);
  const calibration = report.holdoutCalibration;
  const [regular, tight] = calibration.fits;
  assert.equal(calibration.previousFitId, regular.fitId);
  for (const fit of calibration.fits) {
    assert.equal(fit.n, 64);
    assert.ok(fit.rationale);
    assert.equal(fit.coverage, fit.hits / fit.n);
  }
  assert.ok(regular.coverage >= calibration.minimumCoverage);
  assert.equal(regular.warning, null);
  assert.ok(tight.coverage < calibration.minimumCoverage);
  assert.equal(tight.warning, 'failed-holdout-coverage');
  assert.equal(tight.interpretation, 'diagnostic-only');
});

test('reuse separate binary and continuous fits and refuse unequal-row binary comparison', () => {
  const binary = replayClusteredBinarySeparation(readFileSync(new URL(
    '../../skills/research-statistical-analysis/assets/clustered-binary-separation-replay.md', import.meta.url)));
  const [all, left, right] = binary.tileFits;
  assert.equal(all.family, 'binomial');
  assert.equal(all.separation, 'complete');
  assert.equal(all.coefficient, null);
  assert.equal(all.standardError, null);
  assert.equal(all.dispersion.status, 'not-evaluated-on-failed-fit');
  assert.equal(binary.control.dispersion.status, 'excess-variation');
  assert.equal(binary.control.dispersion.pearson, 20);
  const comparison = binary.comparisons[1];
  assert.deepEqual(comparison.fitIds, [left.fitId, right.fitId]);
  assert.deepEqual(comparison.rowCounts, [11, 11]);
  assert.equal(comparison.leftOnly.length, 1);
  assert.equal(comparison.rightOnly.length, 1);
  assert.equal(comparison.reason, 'unequal-eligible-rows');
  const continuous = replaySecond().groupedOls;
  assert.notEqual(continuous.fitId, all.fitId);
  near(continuous.cluster.slope, 2.25);
});

test('support and fold hygiene are independent gates', () => {
  const { valid, leaking } = report.heterogeneity;
  assert.equal(valid.foldFailure, false);
  assert.deepEqual(valid.subgroups.map(g => [g.group, g.counts, g.status]), [
    ['north', [2, 2], 'eligible-not-fitted'], ['south', [2, 0], 'blocked'],
  ]);
  assert.equal(leaking.foldFailure, true);
  assert.deepEqual(leaking.repeated, ['A0']);
  assert.deepEqual(leaking.folds[1].overlap, ['A0']);
  assert.ok(leaking.subgroups.every(g => g.status === 'blocked' && g.effect === null && g.interval === null));
});

test('detectability does not validate a scale or establish practical importance', () => {
  const m = report.measurement;
  near(m.estimate, 0.2);
  assert.ok(m.interval95[0] > 0 && m.interval95[1] < m.practicalThreshold);
  assert.equal(m.detectable, true);
  assert.equal(m.practicalEstablished, false);
  assert.equal(m.measurementValidated, false);
  assert.equal(m.scale.validationEvidence, null);
});

test('structural entry, uncertainty, sensitivity, and failed-run receipts are separate', () => {
  const { missingMemo, withMemo } = report.structural;
  assert.equal(missingMemo.estimation, 'blocked-missing-memo');
  assert.deepEqual(missingMemo.runs, []);
  assert.equal(structural({ id: 'incomplete' }).estimation, 'blocked-missing-memo');
  assert.equal(withMemo.estimation, 'diagnostic-only');
  assert.equal(withMemo.inference, 'pending');
  assert.equal(withMemo.uncertainty, null);
  assert.deepEqual(withMemo.runs.slice(0, 2).map(r => [r.loss, r.counterfactual]), [[0, 90], [0, 70]]);
  assert.equal(withMemo.runs[2].status, 'iteration-budget-exhausted');
  assert.equal(withMemo.runs[2].loss, null);
  assert.deepEqual(withMemo.reasons, ['competing-counterfactuals', 'failed-run', 'missing-uncertainty']);
  assert.equal(withMemo.policy, null);
});

test('ordination preserves sample identity and distances without permuting repeated visits freely', () => {
  const o = report.ordination;
  near(o.distances[0][2], 0.6);
  near(o.diversity[0].giniSimpson, 0.32);
  assert.deepEqual(o.points.map(p => [p.id, p.site, p.visit]), o.samples.map(p => [p.id, p.site, p.visit]));
  o.points.forEach((a, i) => o.points.forEach((b, j) => near(Math.abs(a.axis1 - b.axis1), o.distances[i][j])));
  assert.equal(o.permutation, 'blocked-repeated-sites');
});

test('Monte Carlo error applies to the iid reference, not a stuck chain', () => {
  const m = report.monteCarlo;
  assert.equal(m.target.mean, 0);
  assert.equal(m.reference.exactIidMCSE, 1 / 16);
  assert.equal(m.reference.chainId, m.chains[0].id);
  assert.ok(Math.abs(m.reference.mean) < 4 * m.reference.exactIidMCSE);
  assert.deepEqual(m.chains.map(c => c.stuck), [false, true]);
  assert.equal(m.pooled, null);
  assert.equal(m.convergence, 'blocked');
});

test('different observation windows and meaning codes block a shared timing cutoff', () => {
  const t = report.temporal;
  const [east, west, proxy] = t.summaries;
  assert.deepEqual([east.peak, west.peak, proxy.peak], [3, 5, 4]);
  assert.deepEqual(east.surges, [{ cycle: 2, month: 5, value: 23 }]);
  assert.equal(east.allCycleMeanPeak, 5);
  assert.deepEqual(east.sensitivityRange, [3, 5]);
  assert.deepEqual(west.sensitivityRange, [4, 5]);
  assert.deepEqual(t.reasons, ['unequal-windows', 'different-measurement-meaning']);
  assert.equal(t.commonCutoff, null);
});
