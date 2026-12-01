import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  fixtureUrl, replayInstrumentDesign,
} from '../../../skills/research-instrument-design/scripts/check-instrument-tradeoff-and-pilot-replay.mjs';

const receipt = replayInstrumentDesign();
const testStates = rows => Object.fromEntries(rows.map(({ id, status }) => [id, status]));

test('R16 design tradeoffs: preserve criteria, compatible changes, exclusions and open evidence', () => {
  assert.equal(receipt.version, 'instrument-design-1-v1');
  assert.equal(receipt.fixtureSha256, createHash('sha256').update(readFileSync(fixtureUrl)).digest('hex'));
  const { holder, storageCase } = receipt.design;
  assert.match(holder.conflict.classification, /mass–stiffness/);
  assert.equal(holder.candidates.length, 3);
  const [byTime, bySpace, untested] = holder.candidates;
  assert.equal(byTime.principle, 'separate by time');
  assert.match(byTime.change, /measurement.*packing/);
  assert.equal(byTime.decision, 'compatible-in-fixture');
  assert.deepEqual(testStates(byTime.tests), { stiffness: 'pass', flexibility: 'pass', mass: 'pass' });
  assert.deepEqual(byTime.tests.map(row => [row.id, row.condition, row.value]), [
    ['stiffness', 'measuring', 9], ['flexibility', 'packing', 7], ['mass', 'assembled', 93],
  ]);
  assert.equal(bySpace.principle, 'separate by space');
  assert.equal(bySpace.decision, 'reject');
  assert.deepEqual(testStates(bySpace.tests), { stiffness: 'fail', flexibility: 'pass', mass: 'pass' });
  assert.match(bySpace.incompatibility.constraint, /30 cm/);
  assert.match(bySpace.incompatibility.reason, /33 cm/);
  assert.equal(untested.decision, 'open');
  assert.deepEqual(testStates(untested.tests), { stiffness: 'open', flexibility: 'open', mass: 'open' });
  assert.match(storageCase.request, /lever latch/);
  assert.match(storageCase.functionStatement, /12 N.*4 and 7 N.*without specifying the mechanism/);
  assert.deepEqual(testStates(storageCase.inherited), { 'hold-load': 'pass', 'release-force': 'pass', 'wet-transfer': 'open' });
  assert.deepEqual(storageCase.inherited.map(row => [row.condition, row.bounds.min, row.bounds.max, row.value]), [
    ['dry', 12, undefined, 13], ['dry', 4, 7, 5], ['wet', 4, 7, undefined],
  ]);
});

test('R16 alignment: distinguish learning assessment from exposure and permission', () => {
  const [unmeasured, classified] = receipt.learning;
  assert.equal(unmeasured.objective, 'justify');
  assert.equal(unmeasured.missingAssessment, true);
  assert.deepEqual(unmeasured.assessments, []);
  assert.deepEqual(unmeasured.evidence, []);
  assert.equal(unmeasured.inference, 'no learning inference');
  assert.deepEqual(unmeasured.logs, [
    { kind: 'login', use: 'excluded', learningEvidence: false },
    { kind: 'attendance', use: 'exposure-only', learningEvidence: false },
  ]);
  assert.equal(classified.missingAssessment, false);
  assert.deepEqual(classified.assessments, [
    { id: 'printed-key', reasons: ['answer-cue', 'ceiling'], supportsOutcome: false },
    { id: 'new-shapes', reasons: [], supportsOutcome: true },
  ]);
  assert.deepEqual(classified.evidence, ['new-shapes']);
  assert.equal(classified.inference, 'demonstration on aligned task only; gain not measured');
  assert.deepEqual(classified.logs, [{ kind: 'click', use: 'excluded', learningEvidence: false }]);
});

test('R16 elicitation: link risk prompts and payout fidelity to separate offer estimates', () => {
  const { states, assumptions, tasks, crossModeInference, discordanceLimit, demandForecast } = receipt.choices;
  const [stated, points, defective] = tasks;
  assert.deepEqual(states, ['tails', 'heads']);
  assert.match(assumptions.join(' '), /1\/2.*simulated draw.*imagined, not paid/);
  assert.notEqual(stated.frame, points.frame);
  assert.match(stated.prompt, /Imagine/);
  assert.match(points.prompt, /give up/);
  assert.equal(stated.promised, undefined);
  assert.deepEqual(points.promised, points.choice);
  assert.deepEqual(points.observed, points.promised);
  assert.deepEqual(stated.check, { type: 'state-payout', optionIndex: 1, stateIndex: 0, key: 0 });
  assert.deepEqual(points.check, { type: 'state-payout', optionIndex: 1, stateIndex: 1, key: 10 });
  assert.match(stated.estimand, /^hypothetical share choosing the variable option over the fixed option/);
  assert.match(points.estimand, /^incentivized share choosing the variable option over the fixed option/);
  for (const [row, selected, share, expectedInterval] of [[stated, 3, 0.6, [0.23, 0.88]], [points, 1, 0.2, [0.04, 0.62]]]) {
    assert.deepEqual(row.findings, []);
    assert.equal(row.estimate.selected, selected);
    assert.equal(row.estimate.n, 5);
    assert.equal(row.estimate.share, share);
    assert.deepEqual(row.estimate.interval95.map(value => Number(value.toFixed(2))), expectedInterval);
  }
  assert.deepEqual(defective.findings, ['defective-comprehension-check', 'dominated-attention-check', 'payout-mismatch']);
  assert.equal(defective.estimate, null);
  assert.match(crossModeInference, /^withheld/);
  assert.match(discordanceLimit, /do not isolate framing, incentives, or individual preference changes/);
  assert.equal(demandForecast, 'withheld');
});

test('R16 construct validity: retain matched rival correlation and withhold claim', () => {
  const { convergent, discriminant, strongerCue, claim, reason, controlledComparison } = receipt.validity;
  assert.deepEqual(convergent, { source: 'expected-proxy', n: 5, r: 0.8 });
  assert.deepEqual(discriminant, { source: 'formatting-cue', n: 5, r: 1 });
  assert.equal(strongerCue, true);
  assert.equal(claim, 'withheld');
  assert.match(reason, /controlled comparison pending/);
  assert.match(controlledComparison.plan, /independently vary formatting/);
  assert.equal(controlledComparison.status, 'not-run');
});

test('R16 pilot: reconcile viewport-stage burden, recovery and exits without disclosure', () => {
  const { scope, sessionStarts, stages } = receipt.pilot;
  assert.equal(scope, 'fictional aggregate only');
  assert.equal(sessionStarts, 3);
  const summary = stages.map(({ viewport, stage, reached, completed, exits, validationFailures, recovered, meanElapsedSeconds }) =>
    [viewport, stage, reached, completed, exits, validationFailures, recovered, meanElapsedSeconds]);
  assert.deepEqual(summary, [
    ['compact', 'instructions', 2, 2, 0, 0, 0, 11],
    ['compact', 'exercise', 2, 1, 1, 1, 1, 25],
    ['compact', 'review', 1, 1, 0, 0, 0, 8],
    ['wide', 'instructions', 1, 1, 0, 0, 0, 8],
    ['wide', 'exercise', 1, 1, 0, 0, 0, 14],
    ['wide', 'review', 1, 1, 0, 0, 0, 6],
  ]);
  assert.doesNotMatch(JSON.stringify(receipt.pilot), /response|events|fictional-response-not-for-receipt/);
});
