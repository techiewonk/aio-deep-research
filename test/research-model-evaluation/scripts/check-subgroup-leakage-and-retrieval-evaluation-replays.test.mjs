import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cohortAudit, replayClauseRetrieval, replayDefinitionChange, replayEventRelease, replayPostOutcome,
  replaySmallSubgroup, replayTokenPerplexity, replayZeroPositives, subgroupAudit,
} from '../../../skills/research-model-evaluation/scripts/check-subgroup-leakage-and-retrieval-evaluation-replays.mjs';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
const groupCounts = row => [row.group, row.n, row.positives, row.negatives, row.truePositives, row.selected];

test('F1 627c3082 original and consolidated: prespecified subgroup floor, counts, definitions and uncertainty', () => {
  const report = replaySmallSubgroup();
  const [a, b] = report.strata;
  assert.equal(report.minPositives, 3);
  assert.deepEqual(report.strata.map(groupCounts), [['A', 6, 4, 2, 3, 4], ['B', 2, 1, 1, 1, 1]]);
  assert.equal(report.definitions.tpr, 'true positives / observed positives');
  assert.equal(report.definitions.tprInterval95, '95% Wilson score interval');
  assert.equal(a.tpr, 3 / 4);
  // Independent reference endpoints for k=3, n=4.
  a.tprInterval95.forEach((bound, i) => close(bound, [0.3006418425824019, 0.9544127391902995][i]));
  assert.deepEqual([b.tpr, b.tprInterval95, b.status, b.reason], [null, null, 'unevaluable', 'positive denominator below floor']);
  assert.equal(report.equalOpportunityDifference, null);
  assert.match(report.interpretation, /no general fairness or deployment verdict/);
});

test('F1 b147f222 original and consolidated: zero positives leave equal-opportunity difference undefined', () => {
  const report = replayZeroPositives();
  const [a, b] = report.strata;
  assert.deepEqual(report.strata.map(groupCounts), [['A', 6, 4, 2, 3, 4], ['B', 3, 0, 3, 0, 1]]);
  assert.deepEqual([a.tpr, b.tpr, b.tprInterval95, b.reason, report.equalOpportunityDifference], [3 / 4, null, null, 'no observed positives', null]);
  assert.match(report.definitions.equalOpportunityDifference, /first group TPR minus second group TPR/);
  assert.match(report.definitions.selectionRateDifference, /predicted positive fraction/);
  close(report.selectionRateDifference, 1 / 3);
  assert.match(report.interpretation, /no general fairness or deployment verdict/);
  const control = subgroupAudit([['A', 1, 1], ['B', 1, 0]], ['A', 'B'], 1);
  assert.equal(control.equalOpportunityDifference, 1);
});

test('F1 420d163b original and consolidated: reject post-outcome predictor; censoring is neither observed label', () => {
  const report = replayPostOutcome();
  assert.deepEqual(report.rows, [
    { id: 'L1', features: ['timely'], label: 'dropout' },
    { id: 'L2', features: [], label: 'censored' },
    { id: 'L3', features: [], label: 'observed non-dropout' },
  ]);
  assert.deepEqual(report.rejected, [{ id: 'post-outcome', learner: 'L1', reason: 'at or after outcome' }]);
  assert.deepEqual(report.counts, { eligible: 3, dropout: 1, 'observed non-dropout': 1, censored: 1 });
});

test('F1 81d24286 original and consolidated: reject temporal leaks and reconcile the revised eligibility window', () => {
  const { baseline, revised } = replayDefinitionChange();
  assert.deepEqual(baseline.window, { cutoff: 5, horizon: 10, earliestEnrollment: 0 });
  assert.deepEqual(revised.window, { cutoff: 5, horizon: 10, earliestEnrollment: 1 });
  assert.deepEqual(baseline.rejected, [
    { id: 'post-outcome', learner: 'L1', reason: 'at or after outcome' },
    { id: 'post-cutoff', learner: 'L2', reason: 'after cutoff' },
    { id: 'out-of-order', learner: 'L2', reason: 'out of order' },
    { id: 'late-availability', learner: 'L2', reason: 'unavailable at cutoff' },
  ]);
  assert.deepEqual(revised.rejected, [...baseline.rejected, { id: 'on-cutoff', learner: 'L3', reason: 'learner excluded' }]);
  assert.deepEqual(baseline.rows.map(r => [r.id, r.label, r.features]), [
    ['L1', 'dropout', ['timely']], ['L2', 'censored', []], ['L3', 'observed non-dropout', ['on-cutoff']],
  ]);
  assert.deepEqual(revised.rows, baseline.rows.slice(0, 2));
  assert.deepEqual(baseline.counts, { eligible: 3, dropout: 1, 'observed non-dropout': 1, censored: 1 });
  assert.deepEqual(revised.counts, { eligible: 2, dropout: 1, 'observed non-dropout': 0, censored: 1 });
  assert.deepEqual(baseline.excluded, [{ id: 'L4', reason: 'not yet enrolled' }]);
  assert.deepEqual(revised.excluded, [{ id: 'L3', reason: 'before enrollment window' }, ...baseline.excluded]);
  for (const report of [baseline, revised]) {
    const { eligible, dropout, censored, 'observed non-dropout': observed } = report.counts;
    assert.equal(eligible + report.excluded.length, report.totalEnrolledRecords);
    assert.equal(eligible, dropout + censored + observed);
  }
  assert.throws(() => cohortAudit([], [{ id: 'x', learner: 'missing', occurred: 1, available: 1 }], baseline.window), /Invalid interaction/);
});

test('F2 8596ddec original and consolidated: event-release checks and unverified hypothesis ranking', () => {
  const { verification, hypothesisRanking } = replayEventRelease();
  const { baseline, revised, totalEnrollmentRecords } = verification;
  assert.deepEqual([baseline.release, revised.release, verification.definitionChange], ['v1', 'v2', ['preview']]);
  assert.deepEqual(baseline.rows, [
    { id: 'L1', features: ['timely'], label: 'dropout' },
    { id: 'L2', features: [], label: 'censored' },
    { id: 'L3', features: ['on-cutoff'], label: 'observed non-dropout' },
  ]);
  assert.deepEqual(revised.rows, baseline.rows.slice(0, 2));
  assert.deepEqual(baseline.counts, { eligible: 3, dropout: 1, 'observed non-dropout': 1, censored: 1 });
  assert.deepEqual(revised.counts, { eligible: 2, dropout: 1, 'observed non-dropout': 0, censored: 1 });
  assert.deepEqual(revised.excluded, [...baseline.excluded, { id: 'L3', reason: 'preview does not define enrollment' }]);
  for (const report of [baseline, revised]) {
    assert.equal(report.counts.eligible + report.excluded.length, totalEnrollmentRecords);
    assert.deepEqual(report.rejected.filter(r => ['swapped', 'out-of-order', 'post-cutoff'].includes(r.id)), [
      { id: 'post-cutoff', learner: 'L2', reason: 'after cutoff' },
      { id: 'out-of-order', learner: 'L2', reason: 'out of order' },
      { id: 'swapped', learner: 'L2', reason: 'out of order' },
    ]);
  }
  assert.match(hypothesisRanking.basis, /not causal evidence/);
  assert.deepEqual(hypothesisRanking.ranked.map(r => [r.id, r.checksToAttempt, r.status]), [
    ['instrumentation reorder', 1, 'not verified'], ['late delivery', 2, 'not verified'],
  ]);
});

test('F2 4e85635f original and consolidated: token denominators, perplexities and comparability', () => {
  const { corpus, normalization, scores: [pairs, characters], comparison } = replayTokenPerplexity();
  assert.equal(corpus, 'abab');
  assert.match(normalization, /identity; no boundary tokens; exp\(total natural-log loss \/ scored tokens\)/);
  assert.deepEqual(pairs.vocabulary, ['ab', 'ba']);
  assert.deepEqual(characters.vocabulary, ['a', 'b']);
  assert.deepEqual(pairs.tokens, ['ab', 'ab']);
  assert.deepEqual(characters.tokens, ['a', 'b', 'a', 'b']);
  for (const score of [pairs, characters]) {
    assert.equal(score.tokens.join(''), corpus);
    // Independent reference: products of token probabilities both give 1/16.
    assert.equal(score.probabilities.reduce((a, b) => a * b, 1), 1 / 16);
    close(score.totalNll, Math.log(16));
  }
  assert.deepEqual([pairs.denominator, characters.denominator], [2, 4]);
  close(pairs.perplexity, 4);
  close(characters.perplexity, 2);
  assert.deepEqual(comparison, { claim: 'fixed-tokenization performance comparison', status: 'rejected',
    reason: 'different tokenizers and scored-token denominators' });
});

function assertRetrieval(report) {
  assert.equal(report.k, 2);
  assert.deepEqual(report.retrieval.map(r => [r.id, r.top, r.gold, r.missing, r.recallAtK]), [
    ['q-lantern', ['L1', 'T2'], ['L1', 'L2'], ['L2'], 1 / 2],
    ['q-tray', ['T1', 'L1'], ['T1'], [], 1],
    ['q-mat', ['M1', 'M2'], ['M1'], [], 1],
  ]);
}

function assertSupport(report) {
  assert.equal(report.answerSupport.supported, 2);
  assert.equal(report.answerSupport.total, 3);
  assert.deepEqual(report.answerSupport.rows.map(r => [r.id, r.answer.cite, r.supported, r.reason]), [
    ['q-lantern', 'L1', true, null], ['q-tray', 'T1', false, 'answer text not supported by cited clause'],
    ['q-mat', 'M1', true, null],
  ]);
}

test('F2 5a2b59d6 original and consolidated: labeled passage recall and faithful answers are scored separately', () => {
  const report = replayClauseRetrieval();
  assertRetrieval(report);
  assertSupport(report);
  assert.equal(report.answerSupport.rows[2].answer.text, report.split.heldOut[2].clauses.M1);
  assert.notEqual(report.answerSupport.rows[1].answer.text, report.split.heldOut[1].clauses.T1);
  assert.match(report.answerSupport.rule, /support is not completeness/);
});

test('F2 5bae141e original and consolidated: entire agreements held out, per-query misses and separate answer judgments', () => {
  const report = replayClauseRetrieval();
  assert.equal(report.split.unit, 'whole document');
  assert.deepEqual(report.split.heldOut.map(d => [d.id, Object.keys(d.clauses)]), [
    ['lantern', ['L1', 'L2']], ['tray', ['T1', 'T2']], ['mat', ['M1', 'M2']],
  ]);
  const developmentDocs = new Set(report.split.development.map(d => d.id));
  const developmentClauses = new Set(report.split.development.flatMap(d => Object.keys(d.clauses)));
  const heldClauses = new Set(report.split.heldOut.flatMap(d => Object.keys(d.clauses)));
  for (const held of report.split.heldOut) {
    assert.equal(developmentDocs.has(held.id), false);
    assert.ok(Object.keys(held.clauses).every(c => !developmentClauses.has(c)));
  }
  for (const row of report.retrieval) {
    const held = report.split.heldOut.find(d => d.id === row.document);
    assert.ok(row.gold.every(c => Object.hasOwn(held.clauses, c)));
    assert.ok(row.top.every(c => heldClauses.has(c)));
    assert.equal(row.recallAtK, row.gold.filter(c => row.top.includes(c)).length / row.gold.length);
    assert.equal(Object.hasOwn(row, 'supported'), false);
  }
  assertRetrieval(report);
  assertSupport(report);
});
