import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activationDigest, replayCohort, replayGrid, replayIntervention, replayNested,
  replayOrdering, replaySpatial, reviewPair,
} from '../../skills/research-model-evaluation/scripts/check-grouped-selection-and-evaluation-receipts.mjs';
import { createHash } from 'node:crypto';
import * as nestedSelection from '../../skills/research-model-evaluation/scripts/grouped-nested-model-selection.mjs';
import * as activationControls from '../../skills/research-model-evaluation/scripts/activation-intervention-controls.mjs';

test('legacy and canonical method exports are identical', () => {
  assert.strictEqual(replayNested, nestedSelection.replayNested);
  assert.strictEqual(replayIntervention, activationControls.replayIntervention);
  assert.strictEqual(activationDigest, activationControls.activationDigest);
});

const avg = values => values.reduce((a, b) => a + b, 0) / values.length;

test('grouped nesting rejects wrong fit receipts and label order before scoring', () => {
  const { replayNested } = nestedSelection;
  for (const [fault, message] of [['selector', /selector not fold-local/], ['scaler', /scaler not fold-local/],
    ['labels', /sample-label ID order mismatch/], ['overlap', /crossed split/], ['outcome-copy', /outcome-derived predictor/]]) {
    assert.throws(() => replayNested({ fault }), message);
  }
});

test('rankings, fits and scores follow the same grouped fold and chosen settings', () => {
  const { replayNested } = nestedSelection;
  for (const mode of ['ridge', 'lasso']) {
    const report = replayNested({ mode });
    assert.equal(report.externalValidation, 'not performed');
    assert.equal(new Set(report.folds.map(f => f.runId)).size, 4);
    for (const { outer, runId, tuning, ranking, coefficients, heldOut } of report.folds) {
      for (const record of [ranking, coefficients, heldOut, ...tuning.curve]) assert.equal(record.runId, runId);
      assert.equal(tuning.curve.length, 4);
      const ranked = [...tuning.curve].sort((a, b) => a.brier - b.brier || a.count - b.count || a.penalty - b.penalty);
      assert.deepEqual(tuning.choice, { count: ranked[0].count, penalty: ranked[0].penalty });
      for (const candidate of tuning.curve) {
        assert.equal(candidate.foldScores.length, 3);
        assert.equal(candidate.brier, avg(candidate.foldScores.map(f => f.brier)));
        for (const { validation, validationIds, settings } of candidate.foldScores) {
          assert.equal(settings.fitIds.length, 8);
          assert.ok(settings.fitIds.every(id => !id.startsWith(outer) && !id.startsWith(validation)));
          assert.ok(settings.categories.every(cat => !cat.startsWith(outer) && !cat.startsWith(validation)));
          assert.ok(validationIds.every(id => id.startsWith(validation) && !id.startsWith(outer)));
        }
      }
      for (const record of [ranking, coefficients]) {
        assert.equal(record.count, tuning.choice.count);
        assert.equal(record.penalty, tuning.choice.penalty);
      }
      assert.equal(ranking.fitIds.length, 12);
      assert.ok(ranking.fitIds.every(id => !id.startsWith(outer)));
      assert.deepEqual(ranking.selected, ranking.order.slice(0, tuning.choice.count));
      if (mode === 'ridge') assert.match(coefficients.interpretation, /^nonsparse/);
      assert.ok(Object.values(coefficients.values).every(Number.isFinite));
      assert.equal(heldOut.unseenCategories, 4);
      assert.equal(heldOut.predictions.length, 4);
      assert.ok(heldOut.predictions.every(({ id, p }) => id.startsWith(outer) && p > 0 && p < 1));
      assert.equal(heldOut.brier, avg(heldOut.predictions.map(({ y, p }) => (y - p) ** 2)));
    }
    for (const [name, foldIds] of Object.entries(report.stability)) {
      assert.deepEqual(foldIds, report.folds.filter(f => f.ranking.selected.includes(name)).map(f => f.runId));
    }
  }
});

test('the paired-record gate assigns both defects and can clear independently', () => {
  const card = { id: 'card', datasetRevision: 'v2' };
  const sheet = { id: 'sheet', revision: 'v1' };
  assert.deepEqual(reviewPair(card, sheet), { status: 'blocked', findings: [
    { owner: 'card', field: 'datasetRevision' }, { owner: 'sheet', field: 'reuseTerms' },
  ] });
  assert.deepEqual(reviewPair(card, { ...sheet, revision: 'v2' }).findings, [{ owner: 'sheet', field: 'reuseTerms' }]);
  assert.deepEqual(reviewPair(card, { ...sheet, revision: 'v2', reuseTerms: 'fictional classroom reuse' }),
    { status: 'pair-fields-complete', findings: [] });
});

test('activation digest and matched position pin distinct patch and sham readouts', () => {
  const { activationDigest, replayIntervention } = activationControls;
  const expected = createHash('sha256').update(JSON.stringify([[1, 2], [3, 4]])).digest('hex');
  assert.equal(activationDigest, expected);
  assert.deepEqual(replayIntervention(), replayIntervention(expected));
  assert.throws(() => replayIntervention('0'.repeat(64)), /activation digest mismatch/);
  const report = replayIntervention(activationDigest);
  assert.equal(report.activationDigest, activationDigest);
  assert.deepEqual(report.baseline, { proxy: 3, downstream: -3 });
  assert.deepEqual(report.arms.map(({ arm, layer, token, deltas }) => [arm, layer, token, deltas]), [
    ['patch', 0, 1, { proxy: 2, downstream: 0 }], ['sham', 0, 1, { proxy: 0, downstream: 0 }],
  ]);
  assert.equal(report.generalMechanism, 'unsupported');
});

test('mock grid refuses changed action scale and keeps task denominators distinct', () => {
  assert.throws(() => replayGrid(2), /action scale mismatch/);
  assert.deepEqual(replayGrid(), [{ id: 'east', successes: 1, trials: 2, rate: 1 / 2 },
    { id: 'west', successes: 2, trials: 3, rate: 2 / 3 }]);
});

test('spatial replay blocks crossed locations and misaligned cells before comparison', () => {
  const invalid = replaySpatial({ crossed: true, shifted: true });
  assert.deepEqual(invalid, { problems: ['crossed split location or block', 'misaligned predictor cells'],
    heldOut: null, scenario: null, extrapolation: 'withheld' });
  const valid = replaySpatial();
  assert.deepEqual(valid.problems, []);
  assert.deepEqual(valid.heldOut, { rows: [
    { id: 'B1', observed: 1, current: 1, alternate: 0 }, { id: 'B2', observed: 0, current: 1, alternate: 1 },
  ], accuracy: 0.5 });
  assert.deepEqual(valid.scenario, { scope: 'aligned held-out toy cells only', changed: ['B1'] });
  assert.equal(valid.extrapolation, 'withheld');
});

test('aligned ordering layers still do not imply a direction under rival roots', () => {
  assert.throws(() => replayOrdering(['b', 'a', 'c', 'd']), /layer ID order mismatch/);
  assert.deepEqual(replayOrdering(), { orders: [{ root: 'a', order: ['a', 'b', 'c', 'd'] },
    { root: 'd', order: ['d', 'c', 'b', 'a'] }], reversedPairs: 6, comparablePairs: 6, direction: 'withheld' });
});

test('cohort cache, entity split and feature availability gates precede calibration', () => {
  assert.deepEqual(replayCohort({ cachedRevision: 'v1', overlap: true, late: true }), {
    problems: ['stale cache', 'group overlap', 'late predictor'], heldOut: null,
  });
  const report = replayCohort();
  assert.deepEqual(report.problems, []);
  assert.equal(report.heldOut.cachedRevision, 'v2');
  assert.equal(report.heldOut.brier, 0.125);
  assert.deepEqual(report.heldOut.calibration, [
    { bin: '[0,0.5)', n: 1, meanPrediction: 0.25, observedRate: 0 },
    { bin: '[0.5,1]', n: 2, meanPrediction: 0.625, observedRate: 0.5 },
  ]);
});
