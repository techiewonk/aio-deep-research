import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { jointFixture, jointReceipt } from '../../skills/research-sensitivity-analysis/scripts/check-joint-sensitivity-envelope-and-experiment-gates.mjs';
import {
  auditSearchRoster, decisionMeasurementReceipt, replayKnownNull,
} from '../../skills/research-sensitivity-analysis/scripts/check-paired-uncertainty-and-search-integrity.mjs';

test('joint sensitivity receipt: compare paired tails, recover the missed interaction and rank measurements by decision loss', () => {
  const { weights, scenarios } = jointFixture();
  const existing = jointReceipt(weights, scenarios);
  assert.equal(existing.design.sampling, 'deterministic full factorial; no seed');
  assert.equal(existing.designSha256, createHash('sha256').update(JSON.stringify(existing.design)).digest('hex'));
  assert.deepEqual(existing.design.cells, [[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  assert.deepEqual(existing.design.jointWeights, [480, 20, 20, 480]);
  assert.deepEqual(existing.design.independenceWeights, [250, 250, 250, 250]);
  assert.deepEqual(existing.design.quantiles, [0.05, 0.95]);
  assert.deepEqual(existing.tailIntervals, { joint: [2, 4], independent: [-4, 4] });
  assert.equal(existing.interactionVariance, 9);
  assert.match(existing.limits, /Balanced-design decomposition only/);

  const receipt = decisionMeasurementReceipt(weights);
  assert.equal(receipt.joint.designSha256, existing.designSha256);
  assert.deepEqual(receipt.local, { center: [0, 0], xSlope: 4, ySlope: 1, additivePredictionAt11: 5, pairedResponseAt11: 8 });
  assert.deepEqual(receipt.joint.coefficients, { intercept: 0, x: 4, y: 1, interaction: 3 });
  assert.deepEqual(receipt.joint.tailIntervals, { joint: [-2, 8], independent: [-6, 8] });
  assert.deepEqual(receipt.estimates, [
    { id: 'nominal', unmeasured: 500, errorAfter: { x: 0, y: 40 }, gains: { x: 500, y: 460 }, rank: { x: [1, 1], y: [2, 2] } },
    { id: 'alternate', unmeasured: 500, errorAfter: { x: 40, y: 0 }, gains: { x: 460, y: 500 }, rank: { x: [2, 2], y: [1, 1] } },
  ]);
  assert.deepEqual(receipt.rankRange, { x: [1, 2], y: [1, 2] });
  assert.deepEqual(receipt.measurementPriority, {
    rule: 'Take a unique first choice shared by all scenarios; otherwise measure both.', factors: ['x', 'y'],
  });
  assert.ok(decisionMeasurementReceipt([500, 0, 0, 500]).estimates.every(row => row.gains.x === row.gains.y));
  assert.throws(() => decisionMeasurementReceipt([480, 20, 0, 500]), /balanced marginals/);
});

function rosterFixture() {
  const plan = ['registered', 'window-a', 'window-b', 'window-c', 'window-d', 'window-e'].map((id, i) => ({
    id, admissible: true, primary: i === 0, estimand: 'cart-delay-contrast', source: `toy-plan-v1:${id}`,
  }));
  const completeRuns = plan.map(({ id, estimand }, i) => ({
    id, estimand, source: `toy-runs-v1:${id}`, status: 'completed', estimate: i ? 5 : 0,
    ...(i === 0 ? { decision: 'do-not-reject' } : {}),
  }));
  return { plan, completeRuns, runs: [0, 1, 3, 4].map(i => completeRuns[i]) };
}

test('specification audit: withhold on omissions and keep the registered null separate from calibrated search', () => {
  const { plan, runs, completeRuns } = rosterFixture();
  const audit = auditSearchRoster(plan, runs);
  assert.equal(audit.eligible, 6);
  assert.equal(audit.recorded, 4);
  assert.deepEqual(audit.omissions, ['window-b', 'window-e']);
  assert.equal(audit.auditVerdict, 'withheld');
  assert.deepEqual(audit.paths.map(({ id, status }) => [id, status]), [
    ['registered', 'completed'], ['window-a', 'completed'], ['window-b', 'missing'],
    ['window-c', 'completed'], ['window-d', 'completed'], ['window-e', 'missing'],
  ]);
  assert.deepEqual(audit.registeredPrimary, {
    id: 'registered', role: 'primary', planSource: 'toy-plan-v1:registered', estimand: 'cart-delay-contrast',
    runSource: 'toy-runs-v1:registered', status: 'completed', estimate: 0, decision: 'do-not-reject',
  });
  const rule = { order: ['first-look', 'fallback'], cutoffTick: 1 };
  const setup = { rule, seed: 202701, replicates: 1024 };
  const replay = replayKnownNull(setup);
  assert.deepEqual(replay, replayKnownNull(setup));
  assert.equal(replay.trials.length, setup.replicates);
  assert.deepEqual(replay.selectionAdjustedBenchmark, {
    pairCount: 1600, fixedPrimary: 80, selectedSearch: 156, firstStops: 80,
    fixedPrimaryRate: 0.05, selectedSearchRate: 0.0975,
  });
  let fixedPrimary = 0, selectedSearch = 0, fallbackOnly = 0;
  for (const trial of replay.trials) {
    assert.deepEqual(trial.branches.map(row => row.id), rule.order);
    const [first, second] = trial.branches;
    assert.deepEqual(trial.fixedPrimary, first);
    for (const row of trial.branches.filter(row => row.status === 'run')) {
      assert.equal(row.tick, 21 - Math.abs(row.estimate));
      assert.equal(row.rejected, row.tick <= rule.cutoffTick);
    }
    if (first.rejected) {
      fixedPrimary++;
      assert.equal(trial.stop, 'first-threshold-hit');
      assert.deepEqual(second, { id: 'fallback', status: 'not-run-after-stop' });
    } else {
      assert.equal(trial.stop, 'limits-exhausted');
      assert.equal(second.status, 'run');
      if (second.rejected) fallbackOnly++;
    }
    assert.equal(trial.searchRejected, first.rejected || second.rejected);
    if (trial.searchRejected) selectedSearch++;
  }
  assert.ok(fixedPrimary > 0 && fallbackOnly > 0);
  assert.equal(selectedSearch, fixedPrimary + fallbackOnly);
  assert.deepEqual(replay.modeledCounts, { fixedPrimary, selectedSearch, firstStops: fixedPrimary });
  assert.equal(replayKnownNull({ ...setup, rule: { ...rule, cutoffTick: 2 }, replicates: 1 }).selectionAdjustedBenchmark.selectedSearchRate, 0.19);
  assert.equal(auditSearchRoster(plan, completeRuns).auditVerdict, 'roster-complete-only');
  assert.deepEqual(auditSearchRoster(plan, runs), audit);
  const failed = completeRuns.map(row => row.id === 'window-b' ? { ...row, status: 'failed', estimate: null, reason: 'fixture failure' } : row);
  assert.equal(auditSearchRoster(plan, failed).auditVerdict, 'withheld');
  assert.deepEqual(auditSearchRoster(plan, failed).failed, ['window-b']);
  assert.throws(() => auditSearchRoster(plan, [...runs, runs[1]]), /duplicate/);
  assert.throws(() => auditSearchRoster(plan, runs.slice(1)), /primary decision/);
  assert.throws(() => auditSearchRoster(plan, [...runs, { ...runs[1], id: 'unregistered' }]), /unregistered runs/);
});
