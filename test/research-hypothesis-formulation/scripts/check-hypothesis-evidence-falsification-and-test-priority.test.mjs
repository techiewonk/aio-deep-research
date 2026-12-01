import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkRecord, parseFixture } from '../../../skills/research-hypothesis-formulation/scripts/check-hypothesis-evidence-falsification-and-test-priority.mjs';

const markdown = readFileSync(new URL('../../../skills/research-hypothesis-formulation/assets/hypothesis-evidence-falsification-and-test-priority.md', import.meta.url), 'utf8');
const fixture = () => parseFixture(markdown);

function change(edit) {
  const record = fixture();
  edit(record);
  return checkRecord(record);
}

test('bounded handoff retains evidence grades and only links the supported plan', () => {
  const { review, hypotheses } = checkRecord(fixture()).handoff;
  assert.deepEqual({ id: review.id, cap: review.examined, pending: review.remaining, code: review.stopCode,
    complete: review.evidenceComplete }, { id: 'review-desk', cap: 2, pending: 2, code: 'source-cap', complete: false });
  assert.match(review.stopReason, /two queued sources remain/);
  assert.deepEqual(hypotheses.map(row => [row.id, row.reviewId, row.status, row.support[0].verification, row.test?.id]), [
    ['h-transition', 'review-desk', 'provisional', 'metadata-only', undefined],
    ['h-rubric', 'review-desk', 'planned-test-linked', 'content-checked', 'test-rubric'],
  ]);
  assert.equal(hypotheses[1].test.status, 'planned');
  assert.throws(() => change(r => { r.hypotheses[0].testId = 'test-rubric'; }), /Metadata-only/);
  assert.throws(() => change(r => { r.tests[0].hypothesisId = 'h-transition'; }), /linked planned test/);
  assert.throws(() => change(r => { r.review.stopReason = ''; }), /source-cap stop/);
  assert.throws(() => change(r => { r.review.remaining = 0; }), /source-cap stop/);
});

test('universal countercase is existential in the original batch; selected positives never close the gate', () => {
  const { falsification } = checkRecord(fixture());
  assert.deepEqual(falsification.countercase, {
    quantifier: 'exists', scope: { batch: 'batch-a', population: 'calibrated classroom instruments' },
    observable: 'absolute reference deviation', unit: 'units', operator: '>', threshold: 2,
  });
  assert.equal(falsification.plannedTest.id, 'batch-check');
  assert.equal(falsification.plannedTest.status, 'planned');
  assert.equal(falsification.status, 'test-ready');
  const { falsification: open } = change(r => { r.adverseTest = null; });
  assert.equal(open.supportingExamples.length, 2);
  assert.equal(open.status, 'open');
  assert.equal(open.plannedTest, null);
  assert.match(open.reason, /selected positive cases cannot close/);
  assert.equal(change(r => { r.adverseTest.availability = 'unavailable'; }).falsification.status, 'open');
  assert.throws(() => change(r => { r.adverseTest.batch = 'batch-b'; }), /changes the scope/);
  assert.throws(() => change(r => { r.adverseTest.operator = '>='; }), /changes the scope/);
  assert.throws(() => change(r => { r.adverseTest.observable = ''; }), /countercondition/);
  assert.throws(() => change(r => { r.adverseTest.method = ''; }), /observable method/);
});

test('frozen rival outcomes and later exploratory accommodation are distinct', () => {
  const { predictions } = checkRecord(fixture());
  assert.equal(predictions.freeze.locator, 'scoring-plan@r1#frozen-contrasts');
  assert.deepEqual(predictions.original.map(row => [row.id, row.operator, row.bound, row.status]), [
    ['predict-rubric', '>=', 3, 'supported'], ['predict-repetition', '<=', 1, 'failed'],
  ]);
  assert.deepEqual(predictions.amendments.map(row => [row.predictionId, row.bound, row.matchesSeenObservation, row.status]), [
    ['predict-repetition', 4, true, 'exploratory'],
  ]);
  assert.throws(() => change(r => { r.amendments[0].sequence = r.observation.sequence; }), /post-observation/);
  assert.throws(() => change(r => { r.amendments[0].id = 'predict-repetition'; }), /distinct ID/);
  assert.throws(() => change(r => { r.observation.unit = 'percent'; }), /match the measure and unit/);
  assert.throws(() => change(r => { r.freeze.predictions[1].bound = 4; }), /disjoint support ranges/);
});

test('criterion-level evidence and policy keep a high-scoring untestable rival visible but ineligible', () => {
  const { comparison } = checkRecord(fixture());
  assert.deepEqual(comparison.criteria.map(row => [row.id, row.weight]), [['mechanism', 3], ['feasibility', 1], ['impact', 3]]);
  assert.deepEqual(comparison.ranked.map(row => [row.id, row.score, row.eligible]), [
    ['rubric', 19, true], ['repetition', 15, true], ['facilitator', 24, false],
  ]);
  assert.equal(comparison.recommended, 'rubric');
  assert.equal(comparison.ranked[2].readiness, 'untestable');
  assert.match(comparison.ranked[2].readinessReason, /not retained/);
  for (const rival of comparison.ranked) {
    assert.deepEqual(rival.judgments.map(row => row.id), comparison.criteria.map(row => row.id));
    for (const row of rival.judgments) {
      assert.match(row.locator, new RegExp(`^rival-notes@r1#${rival.id}-${row.id}$`));
      assert.ok(row.rationale);
    }
  }
  assert.throws(() => change(r => { r.rivals[2].judgments[2].locator = 'rival-notes'; }), /locator and rationale/);
  assert.throws(() => change(r => { r.rivals[2].judgments.pop(); }), /per declared criterion/);
  assert.equal(change(r => { r.rivals.forEach(row => { row.readiness = 'untestable'; }); }).comparison.recommended, null);
});
