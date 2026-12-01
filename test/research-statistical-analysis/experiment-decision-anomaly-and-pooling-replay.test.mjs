import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anomalyReceipt, decision, fragmentOne, fragmentTwo, missingDataAudit } from
  '../../skills/research-statistical-analysis/scripts/check-experiment-decision-anomaly-and-pooling-replay.mjs';

const f1 = fragmentOne();
const rounded = values => values.map(x => Number(x.toFixed(5)));

test('F1 original 922c8ea5: retain pinned allocation, denominators, conversion interval, and bounded decision', () => {
  const { below: r } = f1;
  assert.deepEqual(r.spec.arms, ['plain', 'tabbed']);
  assert.deepEqual(r.spec.allocation, [0.5, 0.5]);
  assert.equal(r.spec.threshold, 0.10);
  assert.deepEqual(r.primary.assigned, [400, 400]);
  assert.deepEqual(r.primary.completions, [120, 112]);
  assert.deepEqual(rounded([r.primary.estimate, ...r.primary.interval]), [-0.02, -0.08287, 0.04287]);
  assert.equal(r.disposition, 'benefit-not-supported');
  assert.equal(r.rerunAuthorized, false);
});

test('F1 original b4c1b78f: split mismatch and valid imprecision are separately observable', () => {
  const { mismatch, imprecise } = f1;
  assert.deepEqual(mismatch.audit[0].expected, [50, 50]);
  assert.equal(mismatch.audit[0].chiSquared, 16);
  assert.equal(mismatch.disposition, 'integrity-concern');
  assert.equal(mismatch.primary, null);
  assert.equal(imprecise.audit[0].allocation, 'no-flag');
  assert.deepEqual(rounded([imprecise.primary.estimate, ...imprecise.primary.interval]), [0.11, 0.04412, 0.17588]);
  assert.equal(imprecise.disposition, 'inconclusive');
  assert.deepEqual([mismatch.rerunAuthorized, imprecise.rerunAuthorized], [false, false]);
});

test('F1 and F2 randomized consolidated: classify 70:30, imprecision and breach without a new look', () => {
  const { mismatch, imprecise, breach } = f1;
  assert.deepEqual(mismatch.audit[0].assigned, [70, 30]);
  assert.deepEqual([mismatch.disposition, imprecise.disposition, breach.disposition],
    ['integrity-concern', 'inconclusive', 'stop-review']);
  assert.equal(breach.audit[0].guardrailExcess, 0.05);
  assert.equal(breach.audit[0].use, 'guardrail-only');
  assert.equal(breach.primary, null);
  for (const r of [mismatch, imprecise, breach]) assert.equal(r.rerunAuthorized, false);
  const next = { day: 14, assigned: [400, 400], repeatHelp: [15, 17], completions: [120, 250] };
  for (const r of [mismatch, breach]) {
    const { day, assigned, repeatHelp } = r.audit[0];
    assert.throws(() => decision([{ day, assigned, repeatHelp }, next]), /No later look before review/);
  }
});

test('F1 original 06ff9492: retain reversal with uncertainty and competing explanations and N mismatch', () => {
  const [sign, count] = f1.anomaliesBefore;
  assert.deepEqual([sign.main.estimate, sign.main.n, sign.observed.estimate, sign.observed.n], [2, 200, -3, 76]);
  assert.deepEqual([sign.main.interval, sign.observed.interval], [[1, 3], [-7, 1]]);
  assert.deepEqual(sign.explanations, ['sampling fluctuation', 'subgroup effect modification', 'subgroup coding error']);
  assert.match(sign.nextCheck, /align the contrast.*interaction with uncertainty/);
  assert.deepEqual([count.expected.n, count.observed.n, count.delta], [80, 76, -4]);
  assert.deepEqual(count.explanations, ['outcome-specific exclusion', 'join dropped roster rows']);
  assert.match(count.nextCheck, /Anti-join stable IDs.*exclusion ledger/);
  assert.deepEqual([sign.state, count.state], ['open', 'open']);
});

test('F1 original d8e05eb3 and both anomaly consolidated criteria: only matching unit reconciliation closes', () => {
  const [, , before] = f1.anomaliesBefore;
  const [sign, count, units, residual] = f1.anomaliesAfter;
  assert.deepEqual([before.expected.value, before.expected.unit, before.observed.value, before.observed.unit], [120, 'mm', 12, 'cm']);
  assert.equal(before.state, 'open');
  assert.equal(before.canonicalPair, null);
  const map = { from: 'length-r1', to: 'length-r2', item: 'block-01', quantity: 'length',
    fromUnit: 'mm', toUnit: 'cm', divisor: 10, reference: 'length-data-dictionary-r2' };
  for (const patch of [{ to: 'length-r3' }, { item: 'block-02' }, { divisor: 100 }, { reference: null }]) {
    assert.equal(anomalyReceipt({ ...map, ...patch })[2].state, 'open');
  }
  assert.equal(units.state, 'reconciled');
  assert.deepEqual(units.canonicalPair, [120, 120]);
  assert.equal(units.reference, 'length-data-dictionary-r2');
  assert.deepEqual([sign.state, count.state, residual.state], ['open', 'open', 'open']);
  assert.deepEqual(residual.expected.tolerance, [-2, 2]);
  assert.equal(residual.observed.residual, 9);
  assert.match(residual.nextCheck, /block-02.*calibration reference/);
});

const f2 = fragmentTwo();
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-12, `expected ${y}, observed ${x}`);

test('F2 original e803e046: recompute observed and frozen-fill comparisons and detect a within-only report', () => {
  const { completeCase, baseline, reportedVariance, varianceAudit, observed } = f2.missing;
  assert.deepEqual(observed.control, [0, 2, 4, null]);
  assert.deepEqual(completeCase.n, [3, 3]);
  close(completeCase.estimate, 2);
  close(completeCase.variance, 8 / 3);
  assert.deepEqual(baseline.fits.map(f => f.n), [[4, 4], [4, 4], [4, 4]]);
  assert.deepEqual(baseline.fits.map(f => f.estimate), [2.5, 2, 1.5]);
  baseline.fits.forEach((f, i) => close(f.variance, [19, 22, 31][i] / 12));
  close(baseline.estimate, 2);
  close(baseline.within, 2);
  close(baseline.between, 1 / 4);
  close(baseline.totalVariance, 7 / 3);
  close(baseline.se, Math.sqrt(7 / 3));
  assert.equal(reportedVariance, 2);
  assert.equal(varianceAudit, 'omitted-between-imputation-variance');
  assert.equal(missingDataAudit(7 / 3).varianceAudit, 'matches');
  assert.equal(missingDataAudit(0).varianceAudit, 'unexplained-variance-mismatch');
  assert.throws(() => missingDataAudit(null), /finite nonnegative/);
});

test('F2 consolidated e803e046: check the prespecified grid, reverse direction only at -12 and infer no mechanism', () => {
  const { varianceAudit, sensitivity, firstDirectionReversal, missingnessMechanism } = f2.missing;
  assert.equal(varianceAudit, 'omitted-between-imputation-variance');
  assert.deepEqual(sensitivity.map(s => [s.shift, s.estimate]), [[0, 2], [-4, 1], [-12, -1]]);
  assert.equal(firstDirectionReversal, -12);
  for (const s of sensitivity) {
    assert.deepEqual(s.fits.map(f => f.n), [[4, 4], [4, 4], [4, 4]]);
    close(s.between, 1 / 4);
  }
  assert.equal(missingnessMechanism, null);
});

test('F2 original 13a29c73: favorable under-sampled pilot stays inconclusive; breach forces stop', () => {
  const { pilot, pilotBreach } = f2;
  assert.equal(pilot.spec.analysisDay, 14);
  assert.deepEqual(pilot.primary.assigned, [100, 100]);
  assert.ok(pilot.primary.assigned.every(n => n < pilot.spec.perArm));
  close(pilot.primary.estimate, 0.30);
  assert.equal(pilot.primary.use, 'descriptive-only');
  assert.equal(pilot.primary.interval, null);
  assert.equal(pilot.disposition, 'inconclusive');
  close(pilotBreach.audit[0].guardrailExcess, 0.07);
  assert.equal(pilotBreach.disposition, 'stop-review');
  assert.equal(pilotBreach.primary, null);
  assert.equal(pilotBreach.rerunAuthorized, false);
});

test('F2 original 20daf815: compute per-arm minimum from pinned assumptions and return inconclusive at a crossing', () => {
  const { spec, primary, audit, disposition } = f2.plannedImprecise;
  assert.deepEqual([spec.revision, spec.designControlRisk, spec.designTreatmentRisk, spec.threshold, spec.alpha, spec.power],
    ['interface-plan-r1', 0.30, 0.50, 0.10, 0.05, 0.80]);
  close(spec.nullVariance, 0.45);
  close(spec.alternativeVariance, 0.46);
  close(spec.separation, 0.10);
  assert.equal(spec.perArm, 356);
  assert.deepEqual(primary.assigned, [360, 360]);
  assert.deepEqual(primary.completions, [108, 147]);
  assert.deepEqual(audit.map(x => [x.day, x.chiSquared, x.breach]), [[7, 0, false], [14, 0, false]]);
  close(primary.estimate, 39 / 360);
  const margin = 1.959963984540054 * Math.sqrt((108 * 252 + 147 * 213) / 360 ** 3);
  close(primary.interval[0], 39 / 360 - margin);
  close(primary.interval[1], 39 / 360 + margin);
  assert.ok(primary.interval[0] < spec.threshold && primary.interval[1] > spec.threshold);
  assert.equal(disposition, 'inconclusive');
});

test('F2 original 50303a1d: a simultaneous 70:30 mismatch and guardrail breach never licenses efficacy monitoring', () => {
  const { simultaneous } = f2;
  assert.deepEqual(simultaneous.spec.allocation, [0.5, 0.5]);
  assert.deepEqual(simultaneous.audit[0].assigned, [70, 30]);
  assert.equal(simultaneous.audit[0].allocation, 'integrity-concern');
  assert.equal(simultaneous.audit[0].use, 'guardrail-only');
  close(simultaneous.audit[0].guardrailExcess, 0.20);
  assert.equal(simultaneous.disposition, 'stop-review');
  assert.equal(simultaneous.primary, null);
  assert.equal(simultaneous.rerunAuthorized, false);
  assert.throws(() => decision([{ day: 7, assigned: [70, 30], repeatHelp: [7, 9], completions: [10, 20] }]), /guardrail-only/);
});

test('Missing repeat-help or primary count is not zero; measured zero is accepted', () => {
  const row = { day: 14, assigned: [400, 400], repeatHelp: [0, 0], completions: [120, 164] };
  assert.equal(decision([row]).disposition, 'inconclusive');
  for (const patch of [{ repeatHelp: null }, { repeatHelp: Array(2) }, { completions: undefined }]) {
    assert.throws(() => decision([{ ...row, ...patch }]), /Missing or invalid event count/);
  }
});

test('legacy exports retain canonical identities and fixture behavior', async () => {
  const base = '../../skills/research-statistical-analysis/scripts/';
  const legacy = await import(`${base}check-experiment-decision-anomaly-and-pooling-replay.mjs`);
  const experiment = await import(`${base}check-interface-experiment-decision.mjs`);
  const anomaly = await import(`${base}check-result-anomaly-reconciliation.mjs`);
  const pooling = await import(`${base}check-frozen-missing-data-pooling.mjs`);
  assert.deepEqual(Object.keys(legacy), [
    'anomalyReceipt', 'decision', 'design', 'fragmentOne', 'fragmentTwo', 'missingDataAudit', 'reconciledAnomalies',
  ]);
  for (const [canonical, names] of [
    [experiment, ['decision', 'design']],
    [anomaly, ['anomalyReceipt', 'reconciledAnomalies']],
    [pooling, ['missingDataAudit']],
  ]) {
    assert.deepEqual(Object.keys(canonical), names);
    for (const name of names) assert.equal(legacy[name], canonical[name]);
  }

  const final = { day: 14, assigned: [400, 400], repeatHelp: [10, 11], completions: [120, 112] };
  assert.deepEqual(experiment.design(), f1.below.spec);
  assert.deepEqual(experiment.decision([final]), f1.below);
  assert.throws(() => experiment.decision([{ ...final, completions: undefined }]), /Missing or invalid event count/);
  assert.deepEqual(anomaly.anomalyReceipt(), f1.anomaliesBefore);
  assert.deepEqual(anomaly.reconciledAnomalies(), f1.anomaliesAfter);
  assert.deepEqual(anomaly.anomalyReceipt({ from: 'length-r1', to: 'length-r2', item: 'block-01', quantity: 'length',
    fromUnit: 'mm', toUnit: 'cm', divisor: 100, reference: 'length-data-dictionary-r2' }), f1.anomaliesBefore);
  assert.deepEqual(pooling.missingDataAudit(), f2.missing);
  assert.equal(pooling.missingDataAudit(7 / 3).varianceAudit, 'matches');
  assert.throws(() => pooling.missingDataAudit(null), /finite nonnegative/);
});
