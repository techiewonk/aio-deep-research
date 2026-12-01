import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { caseLedger, compareSnapshots, compareTriggers, countCatches, iterationRegister, ruleHistory } from '../../../skills/research-skill-evaluation/scripts/check-revision-evaluation-evidence-register.mjs';

const f1 = 'F-57c61870ef85fd7e';
const first = (name, fn) => test(`${f1} ${name}`, fn);
const digest = text => createHash('sha256').update(text).digest('hex');
const snapshots = () => {
  const snapshot = { runtime: 'synthetic-runtime', rubricRevision: 'rubric-1', fixtureRevision: 'fixtures-1' };
  const row = (id, stratum, expected, activated, extracted) => ({ id, stratum, expected, activated, extracted });
  return [{ ...snapshot, rows: [row('p', 'extract', true, false, true), row('n', 'extract', false, false, true),
    row('other', 'cite', false, true, true)] },
  { ...snapshot, rows: [row('other', 'cite', false, false, true), row('n', 'extract', false, true, true),
    row('p', 'extract', true, true, false)] }];
};
const history = () => ruleHistory([{ eligible: false, outcome: null }, { eligible: true, outcome: 'fail' }]);

first('92a1ae97 original: ineligible period then failing next eligible real-use fixture reopens', () => {
  assert.deepEqual(history(), [{ observation: 'unobserved', reopened: false }, { observation: 'recurrent', reopened: true }]);
  assert.throws(() => ruleHistory([{ eligible: false, outcome: 'fail' }]), /Invalid trigger/);
});

const attempts = [
  { id: 'edit-1', fixtureId: 'tuning-a', rubricItem: 'activation', verdict: 'fail' },
  { id: 'edit-2', fixtureId: 'tuning-b', rubricItem: 'extraction', verdict: 'pass' },
  { id: 'edit-3', fixtureId: 'tuning-c', rubricItem: 'citation', verdict: 'pass' },
];
first('a7fe67d7 original: two attempts exhaust cap; third rejected and reused promotion flagged', () => {
  const result = iterationRegister({ cap: 2, attempts, promotionCase: 'tuning-b' });
  assert.deepEqual(result.entries.map(row => row.status), ['recorded', 'recorded', 'cap-exhausted']);
  assert.deepEqual(result.entries.slice(0, 2).map(row => [row.rubricItem, row.verdict]), [['activation', 'fail'], ['extraction', 'pass']]);
  assert.equal(result.promotion, 'ineligible-revision-reuse');
});
first('a7fe67d7 consolidated: exactly two edits leave zero and a tuned case is ineligible', () => {
  const result = iterationRegister({ cap: 2, attempts: attempts.slice(0, 2), promotionCase: 'tuning-a' });
  assert.equal(result.remaining, 0);
  assert.equal(result.promotion, 'ineligible-revision-reuse');
  assert.equal(iterationRegister({ cap: 2, attempts, promotionCase: 'tuning-c' }).promotion, 'not-assessed');
});
first('dcc3ff5e original: within-stratum false activation rises despite flat aggregate; changed mix inconclusive', () => {
  const [before, after] = snapshots();
  const matched = compareSnapshots(before, after);
  assert.equal(matched.status, 'matched');
  assert.deepEqual(matched.strata.map(s => [s.stratum, s.falseActivationDelta, s.recalibrate]), [['extract', 1, true], ['cite', -1, false]]);
  after.rows[0].stratum = 'different';
  assert.deepEqual(compareSnapshots(before, after), { status: 'inconclusive', strata: [] });
});
first('92a1ae97 and dcc3ff5e consolidated: matched activation gain and extraction regression, mix inconclusive, recurrence reopens', () => {
  const [before, after] = snapshots();
  assert.deepEqual(compareSnapshots(before, after).strata[0], { stratum: 'extract', positives: 1, controls: 1,
    intendedDelta: 1, falseActivationDelta: 1, extractionDelta: -1, recalibrate: true });
  after.rows[0].id = 'substitute-control';
  assert.deepEqual(compareSnapshots(before, after), { status: 'inconclusive', strata: [] });
  assert.deepEqual(history().at(-1), { observation: 'recurrent', reopened: true });
});

const artifactCase = (id, assertion, evidence, options = {}) => ({ id, fixture: `Frozen trigger: ${id}`, expected: true,
  activated: true, usedForRevision: options.revised ?? true, artifact: `Synthetic output\n${evidence}\n`,
  assertions: [{ id: assertion, passed: false, evidence, grades: [{ id: 'grader-a', passed: false }, { id: 'grader-b', passed: true }],
    correction: { reviewerId: 'grader-a', note: options.correction ?? 'Use the fixture reference value.' } }] });
const extractionCases = () => [artifactCase('extract-id', 'preserve-id', 'Result: Z9'),
  artifactCase('extract-label', 'preserve-label', 'Result: unknown', { revised: false })];
const holdouts = row => [{ id: 'renamed-revision-case', fixture: row.fixture }, { id: 'new-holdout', fixture: 'Frozen trigger: new' }];
first('08fa4314 original: retain exact artifacts and grader disagreement for two trigger cases; block reused holdout', () => {
  const cases = extractionCases();
  const result = caseLedger({ cases, holdout: holdouts(cases[0]) });
  assert.equal(result.cases.length, 2);
  for (const [i, row] of result.cases.entries()) {
    assert.equal(row.artifact, cases[i].artifact);
    assert.equal(row.artifactSha256, digest(cases[i].artifact));
    assert.equal(row.assertions[0].artifactSha256, row.artifactSha256);
    assert.deepEqual(row.assertions[0].grades, cases[i].assertions[0].grades);
    assert.equal(row.assertions[0].disagreement, true);
  }
  assert.equal(result.holdout[0].status, 'ineligible-revision-reuse');
  assert.equal(result.freshHoldoutRequired, true);
});
function assertLedgerSeparation(result) {
  assert.equal(result.cases[0].activationCorrect, true);
  assert.equal(result.cases[0].outputPassed, false);
  assert.equal(result.cases[0].assertions[0].disagreement, true);
  assert.equal(result.holdout[0].status, 'ineligible-revision-reuse');
  assert.equal(result.holdout[1].status, 'freshness-not-disproven');
  assert.equal(result.freshHoldoutRequired, true);
}
first('08fa4314 consolidated: separate good activation and bad output; preserve dissent and require fresh holdout', () => {
  const cases = extractionCases();
  assertLedgerSeparation(caseLedger({ cases, holdout: holdouts(cases[0]) }));
});

const f2 = 'F-6e089d0fc6800f41';
const second = (name, fn) => test(`${f2} ${name}`, fn);
const triggerRecord = () => ({ fixtureRevision: 'frozen-prompts-1', baselineRevision: 'trigger-old', candidateRevision: 'trigger-new', cases: [
  { id: 'yes', kind: 'positive', fixture: 'Reconcile unmatched rows', baseline: false, candidate: true },
  { id: 'near', kind: 'near-miss', fixture: 'Format unmatched rows in a note', baseline: true, candidate: false },
  { id: 'unknown', kind: 'near-miss', fixture: 'Define the words unmatched rows', baseline: false },
] });
second('4aded6a9 original: frozen positives and near misses compared; missing telemetry stays unknown', () => {
  const input = triggerRecord();
  const result = compareTriggers(input);
  assert.equal(result.fixtureRevision, input.fixtureRevision);
  assert.deepEqual([result.baselineRevision, result.candidateRevision], ['trigger-old', 'trigger-new']);
  assert.deepEqual(result.cases.map(row => [row.kind, row.baseline, row.candidate]), [
    ['positive', 'incorrect', 'correct'], ['near-miss', 'incorrect', 'correct'], ['near-miss', 'correct', 'unknown'],
  ]);
  assert.deepEqual(result.cases.map(row => row.fixtureSha256), input.cases.map(row => digest(row.fixture)));
  assert.throws(() => compareTriggers({ ...input, cases: input.cases.slice(0, 1) }), /near misses/);
});

const citationCase = () => ({ ...artifactCase('citation-case', 'citation-matches-fixture', 'Citation: [fixture-B]',
  { correction: 'Replace fixture-B with fixture-A, the reference assigned to this statement.' }),
  fixture: 'Report the synthetic observation and cite its assigned reference, fixture-A.' });
const master = [1, 2];
const using = [2, 3];
const stataCase = () => ({ ...artifactCase('stata-merge-case', 'merge-counts-unmatched', 'Unmatched rows: 0',
  { correction: 'Report 2 unmatched rows, one master-only and one using-only.' }),
  fixture: `Stata merge 1:1 by id; master ids ${master}; using ids ${using}; report unmatched rows.` });
const oneCaseLedger = row => caseLedger({ cases: [row], holdout: holdouts(row) });
second('5e660386 original: correct activation, failed citation assertion, exact artifact and reviewer correction', () => {
  const source = citationCase();
  const [row] = oneCaseLedger(source).cases;
  const [assertion] = row.assertions;
  assert.equal(row.activationCorrect, true);
  assert.equal(assertion.id, 'citation-matches-fixture');
  assert.equal(assertion.passed, false);
  assert.equal(row.artifact, 'Synthetic output\nCitation: [fixture-B]\n');
  assert.equal(assertion.artifactSha256, digest(row.artifact));
  assert.deepEqual(assertion.correction, { reviewerId: 'grader-a', note: 'Replace fixture-B with fixture-A, the reference assigned to this statement.' });
});
second('7fc7610b original: Stata activation and misstated unmatched rows linked to exact artifact and rubric item', () => {
  const [row] = oneCaseLedger(stataCase()).cases;
  const [assertion] = row.assertions;
  assert.equal(row.activationCorrect, true);
  assert.equal(assertion.id, 'merge-counts-unmatched');
  assert.equal(assertion.passed, false);
  assert.equal(row.artifact, 'Synthetic output\nUnmatched rows: 0\n');
  assert.equal(assertion.evidence, 'Unmatched rows: 0');
  assert.equal(assertion.artifactSha256, digest(row.artifact));
  const actual = Number(/Unmatched rows: (\d+)/.exec(assertion.evidence)[1]);
  const expected = master.filter(id => !using.includes(id)).length + using.filter(id => !master.includes(id)).length;
  assert.notEqual(actual, expected);
  assert.match(assertion.correction.note, new RegExp(`${expected} unmatched rows`));
});
second('4aded6a9 consolidated: positive activation matches but output fails; dissent and fresh holdout retained', () => {
  const record = triggerRecord();
  const trigger = record.cases[0];
  const row = { ...stataCase(), id: trigger.id, fixture: trigger.fixture, activated: trigger.candidate };
  assert.equal(compareTriggers(record).cases[0].fixtureSha256, digest(row.fixture));
  assertLedgerSeparation(oneCaseLedger(row));
});
second('5e660386 consolidated: separate citation output failure from activation and retain dissent and holdout requirement', () => {
  assertLedgerSeparation(oneCaseLedger(citationCase()));
});
second('7fc7610b consolidated: separate Stata output failure from activation and retain dissent and holdout requirement', () => {
  assertLedgerSeparation(oneCaseLedger(stataCase()));
});

const duplicate = { id: 'finding-duplicate', kind: 'duplicate-row', source: 'producer' };
const omission = { id: 'finding-omission', kind: 'missing-row', source: 'independent-reviewer' };
second('aba0d9d3 original: producer duplicate counted once and new reviewer-only omission separate', () => {
  const report = countCatches([duplicate, duplicate, { ...duplicate, source: 'independent-reviewer' }, omission]);
  assert.deepEqual(report.selfDetected, [duplicate]);
  assert.deepEqual(report.independentReview, [omission]);
});
second('aba0d9d3 consolidated: exactly one self-detected finding and one independent-review catch', () => {
  const report = countCatches([{ ...duplicate, source: 'independent-reviewer' }, omission, duplicate, omission]);
  assert.deepEqual(report.counts, { selfDetected: 1, independentReview: 1 });
  assert.throws(() => countCatches([duplicate, { ...duplicate, kind: 'conflicting-finding' }]), /Inconsistent/);
});
