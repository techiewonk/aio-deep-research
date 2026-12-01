import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  applicabilityGate, scoreOcr, replayFigures, projectTrace, inspectTraceClaims, compareGenerations,
  scoreGeneration, replayBlindedJudgments, fixedHorizonRoc, auditRepeatedAnswers, compareToyArtifacts,
} from '../../../skills/research-model-evaluation/scripts/check-frozen-output-comparability-and-claim-checks.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('retain the exploration milestone without claiming independent validation', () => {
  const plan = { required: ['marker', 'divider'], externalColumns: ['marker'], exploratoryMilestone: 'score toy shelf layouts' };
  assert.deepEqual(applicabilityGate(plan), {
    exploratoryMilestone: plan.exploratoryMilestone, missing: ['divider'], independentValidation: 'blocked',
  });
  assert.equal(applicabilityGate({ ...plan, externalColumns: plan.required }).independentValidation, 'not-established');
});

test('recompute corpus OCR error with a rejected correction left unapplied', () => {
  const pages = [
    { id: 'a', reference: 'mat', raw: 'mt', proposal: 'mat', decision: 'accept' },
    { id: 'b', reference: 'tray', raw: 'tray', proposal: 'pray', decision: 'reject' },
    { id: 'c', reference: 'blue shelf', raw: 'bleu shelff', proposal: 'blue shelff', decision: 'accept' },
  ];
  const out = scoreOcr(pages);
  assert.equal(out.characters, 17);
  assert.deepEqual(out.rows.map(row => [row.rawEdits, row.correctedEdits]), [[1, 0], [0, 0], [3, 1]]);
  assert.equal(out.rawCer, 4 / 17);
  assert.equal(out.correctedCer, 1 / 17);
  assert.equal(out.rows[1].corrected, pages[1].raw);
});

test('replay stored two-figure retrieval order and flag unsupported caption facts independently', () => {
  const fixture = { modelRevision: 'toy-model-r1', processorRevision: 'toy-processor-r2', figures: [
    { id: 'square', imageRevision: 'square-svg-r1', target: 'caption-square',
      candidates: [{ id: 'caption-circle', score: 0.2 }, { id: 'caption-square', score: 0.9 }],
      visibleFacts: ['shape=square'], generatedFacts: ['shape=square', 'color=blue'] },
    { id: 'circle', imageRevision: 'circle-svg-r3', target: 'caption-circle',
      candidates: [{ id: 'caption-square', score: 0.8 }, { id: 'caption-circle', score: 0.7 }],
      visibleFacts: ['shape=circle'], generatedFacts: ['shape=circle'] },
  ] };
  assert.deepEqual(replayFigures(fixture), [
    { id: 'square', modelRevision: 'toy-model-r1', processorRevision: 'toy-processor-r2', imageRevision: 'square-svg-r1',
      order: ['caption-square', 'caption-circle'], targetRank: 1, unsupportedCaptionFacts: ['color=blue'] },
    { id: 'circle', modelRevision: 'toy-model-r1', processorRevision: 'toy-processor-r2', imageRevision: 'circle-svg-r3',
      order: ['caption-square', 'caption-circle'], targetRank: 2, unsupportedCaptionFacts: [] },
  ]);
  assert.throws(() => replayFigures({ ...fixture, processorRevision: '' }), /missing/);
});

test('retain only exact child feedback in an allowlisted trace projection', () => {
  const parent = { id: 'parent', correlation: 'run-a', exampleRevision: 'card-r2', payload: 'FAKE-SECRET' };
  const valid = { id: 'child', parentId: 'parent', correlation: 'run-a', exampleRevision: 'card-r2', feedback: 'fail', secret: 'FAKE-SECRET' };
  const out = projectTrace({ parent, children: [valid, { ...valid, id: 'wrong-run', correlation: 'run-b' },
    { ...valid, id: 'wrong-revision', exampleRevision: 'card-r1' }] });
  assert.deepEqual(out.parent, { id: 'parent', correlation: 'run-a', exampleRevision: 'card-r2' });
  assert.deepEqual(out.children, [{ spanId: 'child', parentId: 'parent', correlation: 'run-a', exampleRevision: 'card-r2', feedback: 'fail' }]);
  assert.deepEqual(out.gaps, [{ spanId: 'wrong-run', reasons: ['correlation'] }, { spanId: 'wrong-revision', reasons: ['example-revision'] }]);
  assert.doesNotMatch(JSON.stringify(out), /FAKE-SECRET/);
});

test('a recorded edit does not support a claimed pass with missing or stale receipts', () => {
  const edit = { digest: digest('toy desk edit') };
  const claim = { edit, claim: 'pass', proposedCause: 'The checker may have read an old card.' };
  const invocation = { id: 'test-a', digest: edit.digest };
  const result = { invocationId: 'test-a', digest: edit.digest, outcome: 'pass' };
  const expected = { observedEdit: edit, claimedPass: 'unverified', cause: { text: claim.proposedCause, status: 'inferred' } };
  assert.deepEqual(inspectTraceClaims(claim), expected);
  assert.deepEqual(inspectTraceClaims({ ...claim, invocation }), expected);
  assert.deepEqual(inspectTraceClaims({ ...claim, invocation, result: { ...result, digest: digest('old card') } }), expected);
  assert.equal(inspectTraceClaims({ ...claim, invocation, result }).claimedPass, 'supported-in-fixture');
});

test('compare held-out outputs only within frozen task, prompt, rubric and decode settings', () => {
  const base = { task: 'short-text', split: 'held-out', promptRevision: 'prompts-r1', prompt: 'State the shelf color in four words.',
    rubricRevision: 'color-r1', decode: { temperature: 0, maxTokens: 8, seed: 3 } };
  const caption = { ...base, task: 'caption', prompt: 'Describe the visible shape.', rubricRevision: 'visible-shape-r1' };
  assert.deepEqual(compareGenerations(base, { ...base }), { comparable: true, mismatches: [] });
  assert.deepEqual(compareGenerations(caption, { ...caption }), { comparable: true, mismatches: [] });
  assert.deepEqual(compareGenerations(base, { ...base, decode: { ...base.decode, temperature: 0.4 } }).mismatches, ['temperature']);
  assert.deepEqual(compareGenerations(caption, { ...caption, promptRevision: 'prompts-r2' }).mismatches, ['promptRevision']);
  assert.equal(compareGenerations(base, caption).comparable, false);
  const textScore = (text, proposedFacts) => scoreGeneration({ reference: 'The shelf is blue', text, requiredFacts: ['shelf=blue'], proposedFacts });
  const paraphrases = ['A blue shelf', 'Blue is the shelf color'].map(text => textScore(text, ['shelf=blue']));
  const contradiction = textScore('The shelf is red', ['shelf=red']);
  assert.deepEqual(paraphrases.map(row => row.missing), [[], []]);
  assert.ok(contradiction.lexicalJaccard > paraphrases[0].lexicalJaccard);
  assert.deepEqual(contradiction.missing, ['shelf=blue']);
  assert.deepEqual(contradiction.unsupported, ['shelf=red']);
  assert.deepEqual(scoreGeneration({ reference: 'A circle', text: 'A round circle', requiredFacts: ['shape=circle'], proposedFacts: ['shape=circle'] }).unsupported, []);
});

test('separate toy calibration from held-out blinded disagreements', () => {
  const calibration = [{ id: 'cal-a', expected: 'supported', judgments: ['supported', 'supported'] }];
  const heldOut = [
    { id: 'pair-x', texts: ['Blue tray.', 'Blue tray.'], judgments: ['same', 'same'] },
    { id: 'pair-y', texts: ['Blue tray.', 'Red tray.'], judgments: ['reversal', 'unclear'] },
    { id: 'pair-z', texts: ['Blue tray.', 'Tray.'], judgments: ['omission', 'supported'] },
  ];
  assert.equal(heldOut[0].texts[0], heldOut[0].texts[1]);
  const out = replayBlindedJudgments({ calibration, heldOut });
  assert.deepEqual(out.calibration, [{ id: 'cal-a', judgments: ['supported', 'supported'], disagreement: false, fixtureAgreement: true }]);
  assert.deepEqual(out.heldOut.filter(row => row.disagreement), heldOut.slice(1).map(({ id, judgments }) => ({ id, judgments, disagreement: true })));
});

test('reject subject overlap, withhold an unsupported horizon, and reproduce toy rank-only ROC', () => {
  const rows = [
    { subject: 'a', split: 'hold-a', event: 'interest', time: 2, score: 8 },
    { subject: 'b', split: 'hold-a', event: 'interest', time: 3, score: 4 },
    { subject: 'c', split: 'hold-b', event: 'competing', time: 3, score: 6 },
    { subject: 'd', split: 'hold-b', event: 'censored', time: 7, score: 4 },
  ];
  assert.equal(fixedHorizonRoc([...rows, { ...rows[0], split: 'hold-b' }], 5).reason, 'repeated-subject');
  const early = fixedHorizonRoc(rows, 5);
  assert.equal(early.status, 'toy-rank-only');
  assert.deepEqual(early.endpoints.map(row => [row.event, row.label]), [
    ['interest', 'case'], ['interest', 'case'], ['competing', 'competing'], ['censored', 'observed-negative'],
  ]);
  assert.deepEqual(early.roc, [{ fpr: 0, tpr: 0 }, { threshold: 8, fpr: 0, tpr: 0.5 },
    { threshold: 6, fpr: 0.5, tpr: 0.5 }, { threshold: 4, fpr: 1, tpr: 1 }]);
  assert.equal(early.auc, 0.625);
  const late = fixedHorizonRoc(rows, 8);
  assert.equal(late.status, 'withheld');
  assert.equal(late.endpoints.at(-1).label, 'unknown');
  assert.equal(late.auc, null);
});

test('retain window-specific references and exclude a changed prompt from rates', () => {
  const prompt = 'Summarize the direction and caveat.';
  const references = { early: { direction: 'up', caveat: 'toy only' }, late: { direction: 'down', caveat: 'toy only' } };
  const out = auditRepeatedAnswers({ prompt, references, runs: [
    { id: 'a', window: 'early', prompt, facts: { direction: 'up', reason: 'unsubstantiated' } },
    { id: 'b', window: 'late', prompt, facts: { direction: 'up' } },
    { id: 'c', window: 'late', prompt, facts: { direction: 'down', caveat: 'toy only' } },
    { id: 'd', window: 'late', prompt: 'Omit the caveat.', facts: {} },
  ] });
  assert.equal(out.details.length, 3);
  assert.deepEqual(out.excluded, [{ id: 'd', reason: 'changed-prompt' }]);
  assert.deepEqual(out.references, references);
  assert.equal(out.prompt, prompt);
  assert.deepEqual(out.details[0].unsupported, ['reason']);
  assert.deepEqual(out.windows, { early: { compared: 1, factCount: 2, supported: 1, omissions: 1, reversals: 0 },
    late: { compared: 2, factCount: 4, supported: 2, omissions: 1, reversals: 1 } });
  assert.equal(out.omissionRate, 2 / 3);
  assert.equal(out.reversalRate, 1 / 3);
  assert.equal(out.attribution, 'not-established');
});

test('compare frozen reference and low-bit fixture bytes on identical cases', () => {
  const cases = [{ id: 'a', expected: 'blue' }, { id: 'b', expected: 'gray' }];
  const reference = { bytes: Uint8Array.of(1, 0, 3, 0), settings: { bits: 16, layout: 'toy-le', backend: 'fixture' },
    predictions: { a: 'blue', b: 'gray' }, backendAvailable: true };
  const candidate = { bytes: Uint8Array.of(0x31), settings: { bits: 4, layout: 'toy-nibbles', backend: 'fixture' },
    predictions: { a: 'blue', b: 'blue' }, backendAvailable: true };
  assert.deepEqual(compareToyArtifacts(reference, candidate, cases), [
    { digest: digest(reference.bytes), storedBytes: 4, settings: reference.settings, caseIds: ['a', 'b'], quality: 1, runtimeMemory: 'not-measured' },
    { digest: digest(candidate.bytes), storedBytes: 1, settings: candidate.settings, caseIds: ['a', 'b'], quality: 0.5, runtimeMemory: 'not-measured' },
  ]);
  const [, missing] = compareToyArtifacts(reference, { ...candidate, backendAvailable: false, settings: { ...candidate.settings, backend: 'absent' } }, cases);
  assert.equal(missing.quality, 'untested');
  assert.equal(missing.runtimeMemory, 'untested');
  assert.throws(() => compareToyArtifacts(reference, { ...candidate, predictions: { a: 'blue' } }, cases), /case mismatch/);
});
