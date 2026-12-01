import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { alignScores, readFixture, replay, surveyAudit } from '../../../skills/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.mjs';
import { replayFirst } from '../../../skills/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.mjs';

const input = readFixture();
const receipt = replay(input);
const near = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-10, `${x} should be near ${y}`);

test('replay preserves a standalone receipt and flags wrong clock and comparator separately', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(receipt)), replay());
  assert.match(receipt.sha256, /^[a-f0-9]{64}$/);
  assert.equal(receipt.sha256, input.sha256);
  const { clean, clock, cohort } = receipt.did;
  assert.equal(clean.recordedContrast, 4);
  assert.deepEqual(clock.mismatches, ['clock']);
  assert.deepEqual(clock.run.periods, [0, 1, 3, 2]);
  assert.equal(clock.recordedContrast, 2);
  assert.deepEqual(cohort.mismatches, ['comparison']);
  assert.equal(cohort.plan.comparison, 'never-treated');
  assert.deepEqual(cohort.ineligible, ['late']);
  assert.equal(cohort.recordedContrast, -1);
  assert.equal(clock.causalWording, 'blocked');
  assert.equal(cohort.causalWording, 'blocked');
});

test('reuse design-specific pretrend, weak-stage and asymmetric-cutoff cases; distinguish new holds', () => {
  const md = readFileSync(new URL('../../../skills/research-study-design/assets/quasi-experimental-identification-and-handoff.md', import.meta.url), 'utf8');
  const { did, iv, rd } = replayFirst(md);
  assert.deepEqual([did.placebo.route, iv.weak.route, rd.manipulated.route], ['did', 'iv', 'rd']);
  for (const [r, b] of [[did.placebo.horizons[0], 'failed-pre-period-placebo'], [iv.weak, 'weak-first-stage'], [rd.manipulated, 'near-cutoff-count-imbalance']]) {
    assert.ok(r.blockers.includes(b));
    assert.equal(r.causalWording, 'blocked');
  }
  assert.equal(iv.weak.routine2SLS, null);
  assert.deepEqual(receipt.iv.exclusion.findings, ['unsupported-exclusion']);
  assert.deepEqual(receipt.rd.counts, [2, 2]);
  assert.deepEqual(receipt.rd.findings, ['missing-density-check']);
  assert.equal(receipt.rd.causalWording, 'blocked');
  const covariance = receipt.iv.covariance;
  assert.deepEqual(covariance.findings, ['unsupported-covariance']);
  assert.equal(covariance.requiredCovariance, 'cluster');
  assert.equal(covariance.clusterUnit, 'branch');
  assert.equal(covariance.designRevision, 'encouragement-plan-r1');
  assert.deepEqual(covariance.covariances, ['iid']);
  near(covariance.firstStage, 0.5);
  near(covariance.reducedForm, 1);
  near(covariance.stageF, 75);
  for (const r of Object.values(receipt.iv)) {
    assert.equal(r.uncertainty, null);
    assert.equal(r.inferentialPoint, null);
    assert.equal(r.causalWording, 'blocked');
  }
});

test('holiday, recovery and low precision make flat weekly counts inconclusive', () => {
  assert.equal(receipt.weekly.estimate, 0);
  assert.deepEqual(receipt.weekly.findings, ['holiday-overlap', 'incomplete-recovery', 'low-precision']);
  assert.deepEqual(receipt.weekly.interval, [-3, 3]);
  assert.equal(receipt.weekly.decision, 'inconclusive');
});

test('calibration keeps observations distinct and refuses extrapolation', () => {
  assert.equal(receipt.proxy.calibrationRevision, 'archive-cal-r1');
  assert.deepEqual(receipt.proxy.support, [1, 5]);
  assert.deepEqual(receipt.proxy.queries, [
    { proxy: 2, referenceTarget: null, estimatedTarget: 10, status: 'interpolated' },
    { proxy: 5, referenceTarget: 4, estimatedTarget: 4, status: 'reference-match' },
    { proxy: 6, referenceTarget: null, estimatedTarget: null, status: 'outside-support' },
  ]);
});

test('fixed quotas are audited before outcomes', () => {
  const a = receipt.allocation;
  assert.deepEqual([a.unit, a.planned, a.observed, a.exclusions], ['registration', [50, 50], [70, 30], ['r101']]);
  assert.deepEqual(a.findings, ['sample-ratio-mismatch']);
  assert.equal(a.outcomeInterpretation, 'held');
});

test('event ledger reconciles and each incompatible background blocks its own fit', () => {
  const e = receipt.events;
  assert.deepEqual([e.input, e.duplicates, e.rejected, e.accepted, e.bins], [4, 1, 1, 2, [1, 1]]);
  assert.equal(e.input, e.duplicates + e.rejected + e.accepted);
  assert.deepEqual(e.comparisons, {
    compatible: { findings: [], fit: 'not-run' },
    edges: { findings: ['bin-boundary-mismatch'], fit: 'blocked' },
    shape: { findings: ['bin-shape-mismatch'], fit: 'blocked' },
  });
});

test('survey weight and external construct failures are independent', () => {
  assert.deepEqual(receipt.survey.wrongWeightCycles, ['c1']);
  assert.deepEqual(receipt.survey.findings, ['weight-or-design-mismatch', 'different-external-construct']);
  assert.equal(receipt.survey.populationConclusion, null);
  const s = structuredClone(input.data.survey);
  s.external = s.construct;
  assert.deepEqual(surveyAudit(s).findings, ['weight-or-design-mismatch']);
  s.cycles[0].applied = s.cycles[0].required;
  s.external = 'different';
  assert.deepEqual(surveyAudit(s).findings, ['different-external-construct']);
});

test('administrative score handoff aligns by ID and rejects stale revisions', () => {
  const s = receipt.scores;
  assert.deepEqual(s.clean.scores.map(r => [r.id, r.label, r.score]), [['b', 'Y', 7], ['a', 'X', 4]]);
  assert.deepEqual(s.clean.contrast, s.clean.render);
  for (const r of s.clean.scores) assert.deepEqual([r.method, r.setRevision, r.scoreRevision], ['weighted-workshop-score', 'rubric-r2', 'score-r4']);
  for (const r of [s.missing, s.mismatched]) {
    assert.deepEqual(r.findings, ['label-id-mismatch']);
    assert.equal(r.scores, null);
  }
  const f = input.data.scores;
  assert.deepEqual(alignScores(f, f.labels.clean, { ...f.render, scoreRevision: 'stale' }).findings, ['revision-mismatch']);
});

test('base-rate scenarios retain denominators and zero-cell LR is undefined', () => {
  const m = receipt.metrics;
  assert.deepEqual([m.positive, m.negative, m.sensitivity, m.specificity, m.lrPositive, m.lrStatus], [10, 10, 0.8, 1, null, 'undefined']);
  assert.deepEqual(m.scenarios.map(r => r.p), [0.2, 0.7]);
  near(m.scenarios[0].denominator, 0.16);
  near(m.scenarios[1].denominator, 0.56);
  assert.deepEqual(m.scenarios.map(r => r.ppv), [1, 1]);
});

test('nonbiological mixture recovers known fractions only when identifiable', () => {
  const { clean, ambiguous } = receipt.mixture;
  assert.equal(clean.determinant, 5);
  near(clean.fractions[0], 0.25);
  near(clean.fractions[1], 0.75);
  near(clean.residual, 0);
  assert.deepEqual(ambiguous, { determinant: 0, fractions: null, residual: null, status: 'not-identifiable' });
});
