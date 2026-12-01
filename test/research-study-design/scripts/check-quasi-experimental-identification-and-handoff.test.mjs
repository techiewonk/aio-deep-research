import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const skill = new URL('../../../skills/research-study-design/', import.meta.url);
const code = new URL('scripts/check-quasi-experimental-identification-and-handoff.mjs', skill);
const asset = new URL('assets/quasi-experimental-identification-and-handoff.md', skill);
const markdown = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(asset));
const codeSha256 = createHash('sha256').update(readFileSync(code, 'utf8').replaceAll('\r\n', '\n')).digest('hex');
assert.equal(codeSha256, 'a098b80bc1a97564f1d71b60cf9da4ea8b1a4f20d0c2e637cc251d8564107aec');
const { replayFirst, replaySecond } = await import(code);
const first = () => replayFirst(markdown);
const second = () => replaySecond(markdown);
const close = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10,
  `Expected ${actual} ≈ ${expected}`);

function held(receipt, ...blockers) {
  assert.equal(receipt.designReview, 'held');
  assert.equal(receipt.causalWording, 'blocked');
  for (const blocker of blockers) assert.ok(receipt.blockers.includes(blocker), `${blocker} not in ${receipt.blockers}`);
}

function consolidated({ clean, missingComparison, failedPlacebo }) {
  held(missingComparison, 'no-eligible-comparison-cohort');
  held(failedPlacebo, 'failed-pre-period-placebo');
  assert.equal(clean.review.designReview, 'clean-toy-specification');
  assert.equal(clean.review.causalWording, 'blocked');
  assert.deepEqual(clean.review.blockers, []);
  for (const key of ['estimand', 'estimator', 'uncertainty']) assert.ok(clean.spec[key]?.length > 20, key);
  assert.ok(Number.isFinite(clean.se));
}

function didConsolidated(did) {
  consolidated({
    clean: { spec: did.clean, review: did.clean.horizons[0], se: did.clean.horizons[0].pairSE },
    missingComparison: did.invalid.horizons[0], failedPlacebo: did.placebo.horizons[0],
  });
  assert.equal(did.invalid.horizons[0].placebo.statistic, null);
  assert.equal(did.placebo.horizons[0].placebo.statistic, 2);
}

test('v0.2.0 module and fixture paths preserve both replays and pin errors', async () => {
  const legacy = await import(new URL('scripts/check-quasi-experimental-identification-and-handoff.mjs', skill));
  const legacyAsset = readFileSync(new URL('assets/quasi-experimental-identification-and-handoff.md', skill));
  assert.deepEqual(legacyAsset, readFileSync(asset));
  const legacyMarkdown = new TextDecoder('utf-8', { fatal: true }).decode(legacyAsset);
  assert.deepEqual(Object.keys(legacy), ['replayFirst', 'replaySecond']);
  assert.deepEqual(Object.keys(await import(code)), Object.keys(legacy));
  assert.deepEqual(legacy.replayFirst(legacyMarkdown), first());
  assert.deepEqual(legacy.replaySecond(legacyMarkdown), second());
  for (const replay of [replayFirst, legacy.replayFirst]) {
    assert.throws(() => replay(legacyMarkdown.replace('counter-replay-r1', 'counter-replay-r9')),
      { message: 'Pinned quasi-experimental-review-v1 fixture digest mismatch' });
  }
  for (const replay of [replaySecond, legacy.replaySecond]) {
    assert.throws(() => replay(legacyMarkdown.replace('counter-handoff-r2', 'counter-handoff-r3')),
      { message: 'Pinned quasi-experimental-handoff-v1 fixture digest mismatch' });
  }
});

test('F1 7c6e original: reproduce pinned DiD, IV and RD points and precision; same point does not rescue invalid revisions', () => {
  const result = first();
  assert.equal(result.revision, 'counter-replay-r1');
  assert.deepEqual(result, first());
  const [did] = result.did.clean.horizons;
  // Subtract control change 1 from adopter changes 2, 3, 4, 5.
  assert.deepEqual(did.pairContrasts, [1, 2, 3, 4]);
  assert.equal(did.matchedPoint, 2.5);
  close(did.pairSE, Math.sqrt(5 / 12));
  const [invalid] = result.did.invalid.horizons;
  assert.equal(invalid.naivePoint, did.matchedPoint);
  assert.equal(invalid.matchedPoint, null);
  held(invalid, 'no-eligible-comparison-cohort');
  // Average uptake gaps 4/10, 6/10, 4/10, 6/10 and outcome gaps 1, 1, 0.6, 1.4.
  const { strong, weak } = result.iv;
  close(strong.firstStage, 0.5);
  close(strong.reducedForm, 1);
  close(strong.routine2SLS.point, 2);
  close(strong.routine2SLS.deltaSE, Math.sqrt(0.64 / 12));
  close(weak.diagnosticPoint, strong.routine2SLS.point);
  assert.equal(weak.routine2SLS, null);
  held(weak, 'weak-first-stage');
  // Per-block sharp side-mean jumps are 3, 4, 4 and 5.
  close(result.rd.sharp.main.point, 4);
  close(result.rd.sharp.main.blockSE, Math.sqrt(2 / 12));
  assert.deepEqual(result.rd.sharp.main.counts, [2, 2]);
});

test('F1 825b original: identify three routes by assignment and separately observe their planted falsifiers', () => {
  const { did, iv, rd } = first();
  assert.deepEqual([did.placebo.route, iv.weak.route, rd.manipulated.route], ['did', 'iv', 'rd']);
  held(did.placebo.horizons[0], 'failed-pre-period-placebo');
  assert.equal(did.placebo.horizons[0].placebo.statistic, 2);
  held(iv.weak, 'weak-first-stage');
  close(iv.weak.stageF, 1);
  held(rd.manipulated, 'near-cutoff-count-imbalance', 'baseline-covariate-imbalance');
});

test('F1 88e7 original: sharp and fuzzy cutoff targets, bandwidth, comparable placebo and compromised fuzzy branch', () => {
  const { rd } = first();
  for (const [mode, report, uptake, point] of [['sharp', rd.sharp, 1, 4], ['fuzzy', rd.fuzzy, 0.5, 8]]) {
    assert.equal(report.mode, mode);
    assert.match(report.estimand, /Local .*effect at the cutoff/);
    assert.deepEqual([report.main.cutoff, report.main.bandwidth, report.sensitivity.bandwidth], [0, 2, 1]);
    assert.equal(report.main.uptakeJump, uptake);
    assert.equal(report.main.point, point);
    assert.equal(report.sensitivity.point, point);
    assert.deepEqual([report.placebo.cutoff, report.placebo.bandwidth, report.placebo.outcomeJump], [-5, 2, 0]);
  }
  for (const [compromised, clean] of [[rd.manipulated, rd.fuzzy], [rd.manipulatedSharp, rd.sharp]]) {
    assert.deepEqual(compromised.main.counts, [2, 3]);
    assert.equal(compromised.main.covariateJump, 1);
    assert.equal(compromised.main.point, clean.main.point);
    assert.deepEqual(compromised.placebo, clean.placebo);
    held(compromised, 'near-cutoff-count-imbalance', 'baseline-covariate-imbalance');
  }
});

test('F1 89b5 original: two-period and staggered adoption contrasts respect comparator timing and cluster precision', () => {
  const { did } = first();
  const [clean] = did.clean.horizons;
  const [supported, late] = did.staggered.horizons;
  assert.equal(did.clean.baselinePeriod, 0);
  assert.equal(clean.eventTime, 0);
  assert.equal(did.staggered.anticipation, 1);
  assert.deepEqual(supported.eligible, ['p2', 'p3', 'p4']);
  assert.equal(supported.comparisonTiming[0].status, 'already-treated');
  assert.deepEqual(supported.pairContrasts, [2, 3, 4]);
  assert.equal(supported.matchedPoint, 3);
  close(supported.pairSE, Math.sqrt(1 / 3));
  assert.deepEqual(supported.placebo, { statistic: 0, tolerance: 0.5, threat: 'pretrend or anticipation', baselineEventTime: -1, fromEventTime: -2 });
  assert.equal(late.eventTime, 1);
  assert.equal(late.comparisonTiming[1].status, 'anticipation-window');
  assert.equal(late.naivePoint, 2); // The three not-yet-treated comparisons each shift by +2.
  assert.deepEqual(late.eligible, []);
  assert.equal(late.matchedPoint, null);
  assert.equal(late.pairSE, null);
  held(late, 'no-eligible-comparison-cohort');
});

for (const criterion of ['7c6e', '825b', '88e7', '89b5']) {
  test(`F1 ${criterion} consolidated: missing comparison and failed placebo block; clean specification is complete`, () => didConsolidated(first().did));
}

test('F1 fixture pin rejects altered payload and duplicate blocks', () => {
  assert.throws(() => replayFirst(markdown.replace('counter-replay-r1', 'counter-replay-r9')), /digest mismatch/);
  assert.throws(() => replayFirst(`${markdown}\n${markdown}`), /Expected one closed/);
});

test('F2 1836 original: separate DiD, cutoff and donor routes issue a provider-neutral, blocked handoff for unsupported data', () => {
  const { source, review, handoffs: { did, cutoff, donor } } = second();
  assert.deepEqual([source.designRevision, review.handoffRevision], ['counter-replay-r1', 'counter-handoff-r2']);
  assert.deepEqual([did.method, cutoff.method, donor.method], ['did', 'rd', 'donor-fit']);
  assert.equal(did.inputs.pairs.length, 4);
  assert.deepEqual(did.inputs.variants.incomplete.comparisonAdoptions, [null, null, null]);
  assert.equal(did.result.comparisonTiming[3].status, 'missing-adoption');
  assert.equal(did.result.matchedPoint, null);
  held(did, 'incomplete-adoption-cohorts');
  assert.deepEqual(cutoff.inputs.rows.map(row => row[0]), [1, 2]);
  assert.deepEqual(cutoff.result.counts, [0, 2]);
  assert.equal(cutoff.result.point, null);
  held(cutoff, 'missing-cutoff-side');
  assert.deepEqual(donor.inputs.periods, [0, 1, 2, 3, 4, 5]);
  assert.equal(donor.result.selected, null);
  held(donor, 'no-donor-with-pre-treatment-support');
  for (const handoff of [did, cutoff, donor]) {
    assert.deepEqual(Object.keys(handoff).sort(), ['blockers', 'causalWording', 'designReview', 'inputs', 'method', 'result', 'spec']);
    assert.deepEqual(Object.keys(handoff.spec), ['estimand', 'estimator', 'uncertainty']);
    assert.deepEqual(JSON.parse(JSON.stringify(handoff)), handoff);
  }
});

test('F2 344b original: first stage, reduced form and ratio share a revision; weak case retains evidence but no routine conclusion', () => {
  const { source, iv } = second();
  const expected = { strong: [0.5, 1, 75], weak: [0.05, 0.1, 1] };
  for (const [variant, ledger] of Object.entries(iv)) {
    const [stage, reduced, stageF] = expected[variant];
    for (const record of Object.values(ledger.trace)) assert.deepEqual(record.origin, { ...source, variant });
    close(ledger.trace.firstStage.value, stage);
    close(ledger.trace.reducedForm.value, reduced);
    close(ledger.trace.twoStageLeastSquares.diagnosticPoint, 2);
    close(ledger.stageF, stageF);
    assert.equal(ledger.minimumStageF, 10);
  }
  assert.ok(iv.strong.trace.twoStageLeastSquares.routine.deltaSE > 0);
  assert.equal(iv.weak.trace.twoStageLeastSquares.routine, null);
  held(iv.weak, 'weak-first-stage');
});

test('F2 4916 original: reproducible pre-period placebo and supported sensitivity retain the same identifying threat', () => {
  const result = second();
  assert.deepEqual(result, second());
  const { source, review, primary, sensitivity } = result.robustness;
  assert.deepEqual(source, result.source);
  assert.deepEqual(review, result.review);
  assert.equal(primary.placebo.statistic, 2);
  assert.equal(primary.placebo.threat, 'pretrend or anticipation');
  assert.equal(primary.matchedPoint, 2.5);
  assert.equal(sensitivity.omittedPair, 'p4');
  assert.deepEqual(sensitivity.result.eligible, ['p1', 'p2', 'p3']);
  assert.equal(sensitivity.result.matchedPoint, 2);
  assert.deepEqual(sensitivity.result.placebo, primary.placebo);
  for (const receipt of [primary, sensitivity.result]) held(receipt, 'failed-pre-period-placebo');
});

test('F2 572b original: donor fit uses pretreatment support and identical placebo rules; no support means no gap', () => {
  const { supported, held: unsupported } = second().donor;
  const compact = ({ candidates }) => candidates.map(row => [row.id, row.eligible, row.preRMSE, row.weight, row.reason]);
  assert.deepEqual(compact(supported.main), [
    ['early', false, null, 0, 'exposure-in-fit-or-score-window'], ['poor', true, 6, 0, 'poor-pre-fit'], ['matched', true, 0, 1, null],
  ]);
  assert.deepEqual(compact(supported.placebo), compact(supported.main));
  assert.deepEqual([supported.main.pre, supported.main.post], [[2, 3], [4, 5]]);
  assert.deepEqual([supported.placebo.pre, supported.placebo.post], [[0, 1], [2, 3]]);
  for (const window of [supported.main, supported.placebo]) {
    assert.equal(window.fitMetric, 'pre-period RMSE');
    assert.equal(window.maxRMSE, 0.5);
    assert.equal(window.candidates[1].scoreGaps, null);
  }
  assert.deepEqual(supported.placebo.scoreGaps, [0, 0]);
  assert.deepEqual(supported.descriptiveGaps, [3, 3]);
  assert.equal(supported.causalGap, null);
  assert.deepEqual(unsupported.main.candidates.map(row => row.weight), [0, 0, 0]);
  assert.equal(unsupported.main.candidates[2].eligible, false);
  assert.equal(unsupported.descriptiveGaps, null);
  assert.equal(unsupported.causalGap, null);
  held(unsupported, 'no-donor-with-pre-treatment-support');
});

for (const criterion of ['1836', '344b', '4916', '572b']) {
  test(`F2 ${criterion} consolidated: missing comparison and failed placebo block; clean specification is complete`, () => {
    const { did } = first();
    const { robustness } = second();
    consolidated({
      clean: { spec: did.clean, review: did.clean.horizons[0], se: did.clean.horizons[0].pairSE },
      missingComparison: did.staggered.horizons[1], failedPlacebo: robustness.primary,
    });
    assert.equal(robustness.primary.placebo.statistic, 2);
  });
}

test('F2 both fixture revisions are required; CRLF is equivalent to LF', () => {
  assert.throws(() => replaySecond(markdown.replace('counter-handoff-r2', 'counter-handoff-r3')), /handoff-v1 fixture digest/);
  assert.throws(() => replaySecond(markdown.replace('counter-replay-r1', 'counter-replay-r9')), /review-v1 fixture digest/);
  assert.deepEqual(replaySecond(markdown.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')), second());
});
