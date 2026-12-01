import assert from 'node:assert/strict';
import test from 'node:test';
import { adjudicate, checkSelection, compareReferences, completionErrors, inspectBlindRerun, pairedPreference, rankRevisions,
  reconcileWorkerReports, validateLocalizedReview, workflowRetrospective } from '../../skills/research-skill-evaluation/scripts/check-reference-adjudication-and-revision-evidence.mjs';
import { compareSnapshots, iterationRegister, ruleHistory } from '../../skills/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.mjs';

const orderReversal = () => pairedPreference({ order: ['a', 'b'], pick: 0 }, { order: ['b', 'a'], pick: 0 });

test('00b59efc: synthetic review aliases collapse before overlap; both omit a canonical ID; order flips', () => {
  const canonical = '10.99999/example-common';
  const missing = '10.99999/example-missing';
  const alias = '10.99999/example-alias';
  const result = compareReferences({ left: [`doi: ${alias}`, canonical.toUpperCase()],
    right: [`https://doi.org/${canonical}`, '10.99999/example-other'], expected: [canonical, missing], aliases: [[alias, canonical]] });
  assert.deepEqual(result, { shared: [canonical], unionSize: 2, overlap: 0.5,
    missingFromLeft: [missing], missingFromRight: [missing], missingFromBoth: [missing] });
  assert.deepEqual(orderReversal(), { status: 'unstable', picks: ['a', 'b'], winner: null });
  assert.deepEqual(pairedPreference({ order: ['a', 'b'], pick: 0 }, { order: ['b', 'a'], pick: 1 }),
    { status: 'stable', picks: ['a', 'a'], winner: 'a' });
});

const toyGrades = [{ id: 'grader-a', passed: true }, { id: 'grader-b', passed: false }];
const rubric = [{ id: 'format', weight: 9 }, { id: 'provenance', weight: 1 }];
const adjudicationCase = (id, difficulty) => ({ id, difficulty, referenceId: 'sealed-toy-values', expectedValue: 'Blue',
  reportedValue: 'Red', artifact: 'Value: Red', grades: toyGrades,
  scores: [{ id: 'format', passed: true }, { id: 'provenance', passed: false }] });

test('78962e8b a1590dfc f592086c: independent toy reference blocks a passing score in two difficulties; dissent and order reversal separate', () => {
  const result = adjudicate({ cases: [adjudicationCase('short', 'easy'), adjudicationCase('long', 'hard')], rubric, threshold: 0.8 });
  assert.deepEqual(result.cases.map(r => [r.id, r.difficulty, r.score, r.weightedPass, r.unsupported]),
    [['short', 'easy', 0.9, true, true], ['long', 'hard', 0.9, true, true]]);
  for (const row of result.cases) {
    assert.equal(row.provenance.evidence, 'Value: Red');
    assert.equal(row.referenceId, 'sealed-toy-values');
    assert.deepEqual(row.provenance.grades, toyGrades);
    assert.equal(row.provenance.disagreement, true);
  }
  assert.equal(result.promotion, 'blocked');
  assert.equal(orderReversal().status, 'unstable');
  const aligned = { ...adjudicationCase('aligned', 'easy'), reportedValue: 'Blue', artifact: 'Value: Blue' };
  assert.equal(adjudicate({ cases: [aligned], rubric, threshold: 0.8 }).promotion, 'not-assessed');
});

const bytes = s => Buffer.from(s, 'utf8');
const trial = (seed, cost, quality) => ({ seed, passed: true, cost, quality });
const arm = (id, cost, quality, rubric = 'rubric-1') => ({ id, rubric, bytes: bytes(`body:${id}`),
  evidence: `scored-receipt:${id}`, trials: [trial('seed-1', cost, quality), trial('seed-2', cost, quality)] });
const rank = arms => rankRevisions({ rubric: 'rubric-1', seeds: ['seed-1', 'seed-2'],
  secondary: [{ metric: 'cost', direction: 'asc' }, { metric: 'quality', direction: 'desc' }], arms });
const mismatchedArms = () => [arm('wrong-rubric', 1, 100, 'rubric-2'),
  { ...arm('missing', 1, 100), trials: [trial('seed-2', 1, 100)] }];
function assertExclusions(receipt) {
  assert.deepEqual(receipt.excluded.map(row => [row.id, row.reasons]),
    [['wrong-rubric', ['rubric-mismatch']], ['missing', ['missing-seeds']]]);
}

test('cf2fe317 f79e5595: rank three matched arms with declared secondary metrics, excluding nonmatches and retaining a tie', () => {
  const receipt = rank([arm('b', 5, 7), arm('c', 5, 6), arm('a', 5, 7), ...mismatchedArms()]);
  assertExclusions(receipt);
  assert.deepEqual(receipt.tiers.map(tier => tier.map(({ id, disposition, passes }) => [id, disposition, passes])),
    [[['b', 'tied', 2], ['a', 'tied', 2]], [['c', 'not-selected', 2]]]);
  assert.equal(checkSelection(receipt, bytes('body:a')), 'no-selection');
  const costDecidesFirst = rank([arm('high-quality', 6, 100), arm('lower-cost', 5, 1)]);
  assert.equal(costDecidesFirst.tiers[0][0].id, 'lower-cost');
});

test('f79e5595: cite all three dispositions and invalidate the recorded selection on even a one-byte change', () => {
  const receipt = rank([arm('b', 5, 7), arm('c', 6, 9), arm('a', 4, 2), ...mismatchedArms()]);
  assertExclusions(receipt);
  assert.deepEqual(receipt.tiers.flat().map(({ id, evidence, disposition }) => [id, evidence, disposition]),
    [['a', 'scored-receipt:a', 'selected-for-review'], ['b', 'scored-receipt:b', 'not-selected'],
      ['c', 'scored-receipt:c', 'not-selected']]);
  assert.equal(checkSelection(receipt, bytes('body:a')), 'bytes-match');
  assert.equal(checkSelection(receipt, bytes('body:A')), 'invalidated');
});

test('6248a8b9 62e3b0dc: two linked same-cause failures are one group, separate from planned retry and complaint', () => {
  const result = workflowRetrospective({ events: [
    { id: 'fault-a', kind: 'failure', cause: 'blank-cell', evidence: 'receipt-a' },
    { id: 'repeat', kind: 'planned-repeat', planRef: 'plan-repeat-1', evidence: 'receipt-r' },
    { id: 'fault-b', kind: 'failure', cause: 'blank-cell', evidence: 'receipt-b' },
    { id: 'complaint', kind: 'uncorroborated-complaint', evidence: 'report-c' },
  ], changes: [{ id: 'ready', cause: 'blank-cell', owner: 'fixture-maintainer',
    check: { fixture: 'empty-cell', observedField: 'warningProduced', expected: true } },
  { id: 'unowned', cause: 'blank-cell', check: { fixture: 'empty-cell', observedField: 'warningProduced', expected: false } },
  { id: 'unobservable', cause: 'blank-cell', owner: 'fixture-maintainer', check: { fixture: 'empty-cell' } },
  { id: 'uncorroborated', cause: 'lateness', owner: 'fixture-maintainer',
    check: { fixture: 'example', observedField: 'pending', expected: false } }] });
  assert.deepEqual(result.friction, [{ cause: 'blank-cell', events: [{ id: 'fault-a', evidence: 'receipt-a' },
    { id: 'fault-b', evidence: 'receipt-b' }] }]);
  assert.deepEqual(result.repeats, [{ id: 'repeat', evidence: 'receipt-r', planRef: 'plan-repeat-1' }]);
  assert.deepEqual(result.complaints, [{ id: 'complaint', evidence: 'report-c' }]);
  assert.deepEqual(result.followUps.map(row => [row.status, row.missing]), [['ready-to-test', []], ['open', ['owner']],
    ['open', ['regression-check']], ['open', ['corroborated-cause']]]);
});

test('dea20ae5: three worker costs survive duplicate contribution removal, with coordination reported separately', () => {
  const result = reconcileWorkerReports([
    { worker: 'w1', workCost: 4, coordinationCost: 1, evidence: 'report-1', findings: ['duplicate'] },
    { worker: 'w2', workCost: 5, coordinationCost: 1, evidence: 'report-2', findings: ['duplicate'] },
    { worker: 'w3', workCost: 6, coordinationCost: 2, evidence: 'report-3', findings: ['other'] },
  ]);
  assert.deepEqual(result.findings.map(row => [row.id, row.reports.map(report => report.worker)]),
    [['duplicate', ['w1', 'w2']], ['other', ['w3']]]);
  assert.deepEqual([result.workCost, result.coordinationCost, result.grossCost], [15, 4, 19]);
  assert.deepEqual(result.workerCosts.map(row => [row.worker, row.workCost, row.coordinationCost]),
    [['w1', 4, 1], ['w2', 5, 1], ['w3', 6, 2]]);
});

test('99be260b: false completion and false block use separate judged denominators; unknown is neither', () => {
  const result = completionErrors([{ id: 'fc', completed: true, expected: false }, { id: 'tn', completed: false, expected: false },
    { id: 'fb', completed: false, expected: true }, { id: 'tp1', completed: true, expected: true },
    { id: 'tp2', completed: true, expected: true }, { id: 'missing', completed: true }]);
  assert.deepEqual(result, { falseCompletion: { errors: ['fc'], denominator: 2, rate: 1 / 2 },
    falseBlock: { errors: ['fb'], denominator: 3, rate: 1 / 3 }, unjudged: ['missing'] });
  assert.equal(completionErrors([]).falseCompletion.rate, null);
});

test('a85506a6: a leaked token and a missing rerun are two independent blockers', () => {
  const base = { frozen: ['x', 'y'], armLabels: ['arm-a', 'arm-b'] };
  assert.deepEqual(inspectBlindRerun({ ...base, reruns: [{ id: 'x', visibleTokens: ['arm-a'] }] }), {
    independentValidation: 'withheld', findings: [{ id: 'x', kind: 'arm-label-leak', leaked: ['arm-a'] },
      { id: 'y', kind: 'missing-rerun' }] });
  assert.equal(inspectBlindRerun({ ...base, reruns: [{ id: 'x', visibleTokens: [] }, { id: 'y', visibleTokens: [] }] })
    .independentValidation, 'not-established');
});

test('0198a48e: localized review prose keeps the exact machine keys and enum tokens', () => {
  const en = { status: 'fail', severity: 'major', explanation: 'The example omits a required field.' };
  const zh = { status: 'fail', severity: 'major', explanation: '示例缺少必填字段。' };
  assert.equal(validateLocalizedReview(en), true);
  assert.equal(validateLocalizedReview(zh), true);
  assert.deepEqual(Object.keys(en), Object.keys(zh));
  assert.deepEqual([en.status, en.severity], [zh.status, zh.severity]);
  assert.notEqual(en.explanation, zh.explanation);
  assert.equal(validateLocalizedReview({ ...zh, severity: '严重' }), false);
  assert.equal(validateLocalizedReview({ status: 'fail', severity: 'major', '解释': zh.explanation }), false);
});

const frozen = { runtime: 'local-synthetic', rubricRevision: 'rubric-1', fixtureRevision: 'mix-1' };
const row = (id, expected, activated, extracted) => ({ id, stratum: 'example', expected, activated, extracted });
const snapshot = (controls, outputs, intended, pins = frozen) => ({ ...pins, rows: [
  row('n1', false, controls[0], outputs[0]), row('n2', false, controls[1], outputs[1]), row('p1', true, intended, outputs[2]),
] });
const recordEdits = (strategy, verdicts) => iterationRegister({ cap: 3, promotionCase: 'other-case',
  attempts: verdicts.map((verdict, i) => ({ id: `${strategy}-${i + 1}`, fixtureId: `case-${i + 1}`, rubricItem: strategy, verdict })) });
const assertLocalRecurrence = () => assert.deepEqual(ruleHistory([{ eligible: false, outcome: null }, { eligible: true, outcome: 'fail' }]),
  [{ observation: 'unobserved', reopened: false }, { observation: 'recurrent', reopened: true }]);

test('443aeb93: three clarification edits yield two fewer false triggers and two extraction regressions', () => {
  const initial = snapshot([true, true], [true, true, true], false);
  const edits = [snapshot([false, true], [true, true, true], false), snapshot([false, false], [false, true, true], false),
    snapshot([false, false], [false, false, true], true)];
  const deltas = edits.map((next, i) => compareSnapshots(i ? edits[i - 1] : initial, next));
  const register = recordEdits('clarification', deltas.map(({ strata: [s] }) => s.extractionDelta < 0 ? 'fail' : 'pass'));
  assert.deepEqual(register.entries.map(e => [e.id, e.status, e.verdict]),
    [['clarification-1', 'recorded', 'pass'], ['clarification-2', 'recorded', 'fail'], ['clarification-3', 'recorded', 'fail']]);
  const total = compareSnapshots(initial, edits.at(-1)).strata[0];
  assert.deepEqual([total.intendedDelta, total.falseActivationDelta, total.extractionDelta], [1, -2, -2]);
  assert.deepEqual(compareSnapshots(initial, { ...edits[2], fixtureRevision: 'different-mix' }), { status: 'inconclusive', strata: [] });
  assertLocalRecurrence();
});

test('86a94bcf: two shortening edits each lose a required synthetic citation; changed third mix stays inconclusive', () => {
  // Extraction flags in this sequence represent exact retention of required toy citation IDs.
  const start = snapshot([true, false], [true, true, true], false);
  const first = snapshot([false, false], [false, true, true], true);
  const second = snapshot([false, false], [false, false, true], true);
  const third = snapshot([false, false], [true, true, true], true, { ...frozen, fixtureRevision: 'mix-2' });
  const results = [[start, first], [first, second], [second, third]].map(([a, b]) => compareSnapshots(a, b));
  assert.deepEqual(results.map(result => result.strata[0]?.extractionDelta ?? result.status), [-1, -1, 'inconclusive']);
  assert.equal(compareSnapshots(start, second).strata[0].intendedDelta, 1);
  assertLocalRecurrence();
});
