import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reviewPreregistration } from '../../../skills/research-preregistration/scripts/check-frozen-worksheet-and-later-evidence-replay.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const at = day => `2031-03-${String(day).padStart(2, '0')}T12:00:00.000Z`;
const scripts = new URL('../../../skills/research-preregistration/scripts/', import.meta.url);
const check = (script, input) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL(script, scripts))], {
  input: JSON.stringify(input), encoding: 'utf8', timeout: 10_000,
}));

function worksheetFixture() {
  const outcomeId = 'sorting-score';
  const controlId = 'matched-layout';
  const comparison = 'Change the ordering but keep the worksheet layout identical';
  const hypotheses = [
    { id: 'ordering-cue', statement: 'Order alone improves the sorting score.' },
    { id: 'layout-cue', statement: 'Only layout improves the sorting score.' },
  ];
  const frozen = {
    kind: 'grouped-preregistration', version: 1,
    matrix: {
      hypotheses,
      outcomes: [{ id: outcomeId, measure: 'Correctly sorted items per worksheet' }],
      controls: [{ id: controlId, purpose: 'Keep the visual layout fixed to isolate ordering.' }],
      contrasts: hypotheses.map(({ id }, i) => ({ id: `contrast-${i}`, hypothesisId: id, outcomeId,
        controlIds: [controlId], comparison, countsAgainst: i === 0 ? 'No score increase' : 'Score increases' })),
    },
    pilotGate: { primaryOutcomeId: outcomeId, decisiveControlId: controlId, comparison,
      predictions: [{ hypothesisId: 'ordering-cue', direction: 'increase' }, { hypothesisId: 'layout-cue', direction: 'no-increase' }],
      threshold: 3, cap: 8, plannedOutput: 'Pilot sorting-score contrast and gate decision' },
    equivalence: { margin: 2, unit: 'points', confidenceLevel: 0.9,
      justification: 'The worksheet rubric scores in two-point items. A difference of at most one item would not change the toy revision decision.' },
    framing: { question: 'Does worksheet order change the sorting score?', confirmationRecordedAt: at(1),
      allowedPostAccessQuestions: [{ question: 'Does worksheet order change the sorting score among worksheets with a complete header?',
        rationale: 'The header condition and exact fallback question were listed in the frozen toy plan.' }] },
    forecast: { recordedAt: at(1), outcomeId: 'worksheet-requests', interval: [10, 16],
      unknownInputs: ['extra class count', 'printing backlog'] },
  };
  const planText = JSON.stringify(frozen);
  const inputBytes = Buffer.from('fictional worksheet input v1\n');
  const pins = { protocolSha256: sha(planText), inputSha256: sha(inputBytes) };
  const evidence = {
    pilot: { outcomeId, controlId, effect: 1, unitsUsed: 8 },
    intervals: [[-1, 1.5], [-1, 2.5], [-2, 2]].map(interval => ({ unit: 'points', confidenceLevel: 0.9, interval })),
    amendment: { question: 'Does worksheet order change the retry count?', outcomeAccessAt: at(3), recordedAt: at(4),
      reason: 'The toy record notes retry counts after unblinding.' },
    observation: { outcomeId: 'worksheet-requests', recordedAt: at(6), value: 19,
      learnedInputs: [{ id: 'extra class count', value: 'One extra class', learnedAt: at(5) }] },
    runs: [
      { ...pins, id: 'worksheet-run-1', recordedAt: at(3), outcomeLocator: 'toy-record:worksheet-run-1/summary' },
      { ...pins, id: 'worksheet-run-2', recordedAt: at(5), protocolSha256: sha('substituted worksheet protocol'),
        outcomeLocator: 'toy-record:worksheet-run-2/summary' },
    ],
  };
  return { frozen, planText, inputBytes, pins, evidence };
}

test('grouped worksheet preregistration: frozen decisions, later evidence, and negative controls', () => {
  const { frozen, planText, inputBytes, pins, evidence } = worksheetFixture();
  const matrix = check('check-design-matrix.mjs', { kind: 'preregistration-design-matrix', schemaVersion: 1,
    ...frozen.matrix, protocolSha256: pins.protocolSha256 });
  assert.equal(matrix.status, 'links-recorded');
  assert.equal(matrix.hypotheses, 2);
  assert.equal(matrix.protocolSha256, pins.protocolSha256);

  const baselineEvidence = structuredClone(evidence);
  const review = candidate => reviewPreregistration(planText, inputBytes, pins, candidate);
  const result = review(evidence);
  assert.deepEqual(result.pilot, { gate: frozen.pilotGate, observation: evidence.pilot,
    reasons: ['pilot-below-threshold'], expensiveStage: 'blocked' });
  const atGate = { ...evidence, pilot: { ...evidence.pilot, effect: 3 } };
  assert.equal(review(atGate).pilot.expensiveStage, 'candidate-for-separate-review');
  assert.deepEqual(review({ ...atGate, pilot: { ...atGate.pilot, unitsUsed: 9 } }).pilot.reasons, ['pilot-over-cap']);
  const noDecisiveControl = structuredClone(frozen);
  noDecisiveControl.pilotGate.predictions[1].direction = 'increase';
  const revised = JSON.stringify(noDecisiveControl);
  assert.throws(() => reviewPreregistration(revised, inputBytes, { ...pins, protocolSha256: sha(revised) }, evidence), /decisive control/);

  assert.deepEqual(result.equivalence.rule, frozen.equivalence);
  assert.ok(result.equivalence.results.every(({ interval: [lo, hi] }) => lo <= 0 && hi >= 0));
  assert.deepEqual(result.equivalence.results.map(row => row.decision), ['practically-equivalent', 'inconclusive', 'practically-equivalent']);
  assert.throws(() => review({ ...evidence, intervals: [{ ...evidence.intervals[0], confidenceLevel: 0.95 }] }), /frozen rule/);

  const chronology = check('check-chronology.mjs', { kind: 'preregistration-chronology', schemaVersion: 1,
    frozenOriginalSha256: pins.protocolSha256,
    original: { protocolSha256: pins.protocolSha256, recordedAt: frozen.framing.confirmationRecordedAt, outcomes: frozen.matrix.outcomes },
    amendment: { protocolSha256: sha(JSON.stringify(evidence.amendment)), recordedAt: evidence.amendment.recordedAt,
      reason: evidence.amendment.reason, outcomes: frozen.matrix.outcomes }, outcomeAccessAt: evidence.amendment.outcomeAccessAt });
  assert.equal(chronology.amendmentTiming, result.framing.timing);
  assert.deepEqual(chronology.confirmatoryCandidates, ['sorting-score']);
  assert.deepEqual(result.framing.original, frozen.framing);
  assert.deepEqual(result.framing.amendment, evidence.amendment);
  assert.equal(result.framing.disposition, 'exploratory-only');
  const allowed = frozen.framing.allowedPostAccessQuestions[0];
  const predeclared = review({ ...evidence, amendment: { ...evidence.amendment, question: allowed.question } }).framing;
  assert.equal(predeclared.disposition, 'predeclared-variant-candidate');
  assert.deepEqual(predeclared.matchingFrozenException, allowed);
  assert.equal(review({ ...evidence, amendment: { ...evidence.amendment, outcomeAccessAt: 'unknown' } }).framing.disposition,
    'confirmatory-withheld');

  assert.deepEqual(result.forecast.original, frozen.forecast);
  assert.equal(result.forecast.assessment, 'miss');
  assert.deepEqual(result.forecast.later, evidence.observation);
  assert.deepEqual(result.forecast.stillUnknown, ['printing backlog']);
  assert.throws(() => review({ ...evidence, observation: { ...evidence.observation,
    learnedInputs: [{ ...evidence.observation.learnedInputs[0], learnedAt: at(1) }] } }), /later input chronology/);

  assert.deepEqual(result.runBinding.pins, pins);
  assert.deepEqual(result.runBinding.decisions.map(row => [row.status, row.reasons]), [
    ['matches-recorded-pins', []], ['rejected', ['protocol-digest-mismatch']],
  ]);
  assert.deepEqual(result.runBinding.firstRecordedOutcome, result.runBinding.decisions[0]);
  assert.equal(result.runBinding.firstRecordedOutcome.outcomeLocator, evidence.runs[0].outcomeLocator);
  assert.match(result.runBinding.accessHistory, /unrecorded access is not ruled out/);
  assert.throws(() => reviewPreregistration(`${planText} `, inputBytes, pins, evidence), /Frozen protocol digest mismatch/);
  assert.throws(() => reviewPreregistration(planText, Buffer.from('another input'), pins, evidence), /Frozen input digest mismatch/);
  assert.deepEqual(evidence, baselineEvidence);
  assert.equal(JSON.stringify(frozen), planText);
});
