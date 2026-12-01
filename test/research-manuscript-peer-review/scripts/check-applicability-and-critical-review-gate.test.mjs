import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { draftRevision, evaluateReview, rubric } from '../../../skills/research-manuscript-peer-review/scripts/check-applicability-and-critical-review-gate.mjs';

const empiricalLines = [
  'We compare two fold guides rather than timing just one guide.',
  'Question: do the two guides differ in completion time for these twelve practice sheets?',
  'Alternate guides within pairs and compare paired times; assume no carryover within each pair.',
  'Table 1 records all twelve times and the six paired differences.',
  'The bench setting may limit transfer.',
  'Completion time means seconds from first fold to final crease; see Table 1.',
  'Six matched pairs of practice sheets were timed by the same stopwatch procedure.',
  'The complete set of timings is transcribed in Appendix A, rows 1–12.',
];
const theoreticalLines = [
  'We extend the single-step parity claim to a sequence of flips.',
  'The question is whether cumulative parity determines return to the initial two-state position.',
  'Each flip reverses the state; an even number of flips restores it by pairing adjacent flips.',
  'Lemma 1 establishes the even-parity direction by the adjacent-pair argument.',
  'The argument is limited to two-state systems with no operations other than flips.',
  'A flip exchanges states 0 and 1; the initial state is denoted s.',
  'The theorem asserts an equivalence, but no argument for the odd-parity direction is given.',
];
const empiricalRevision = '4263bd5c2a8f846df68723664fa6da145879a584a28f8730e241d047d99288be';
const theoreticalRevision = 'b477dd42deb3c1df6afb591b370daf5085e7d01abf79b16d0d39fa07907bf407';
const rubricPin = '89b1080fe78a808f8644f896b1a4231782f95f826d0a90fb37aeb1b5ab47fb43';
const version = 'manuscript-review-v1';
const ids = ['contribution', 'framing', 'reasoning', 'support', 'limitations', 'reporting', 'empirical-methods', 'data-access'];
const locator = (revision, line, quote) => ({ revision, line, quote });
const critical = {
  id: 'missing-converse', severity: 'critical', state: 'open',
  closureCheck: 'Verify that the revised theorem states only the proved direction or supplies a proof of the converse.',
  evidence: locator(theoreticalRevision, 7, theoreticalLines[6]),
};

function empirical() {
  return {
    rubricVersion: version, draft: { kind: 'empirical', revision: empiricalRevision, lines: [...empiricalLines] },
    assessments: ids.map((id, i) => ({ id, score: i === 4 ? 1 : 2, evidence: locator(empiricalRevision, i + 1, empiricalLines[i]) })),
    findings: [{ id: 'transfer-detail', severity: 'minor', state: 'open',
      closureCheck: 'State which property of the bench setting limits transfer.', evidence: locator(empiricalRevision, 5, empiricalLines[4]) }],
  };
}

function theoretical() {
  return {
    rubricVersion: version, draft: { kind: 'theoretical', revision: theoreticalRevision, lines: [...theoreticalLines] },
    assessments: ids.slice(0, 6).map((id, i) => ({ id, score: i === 2 ? 1 : 2, evidence: locator(theoreticalRevision, i + 1, theoreticalLines[i]) })),
    findings: [structuredClone(critical)],
  };
}

function scores({ criteria }) {
  return criteria.map(({ id, status, score }) => [id, status, score]);
}

const decision = ({ blockers, overallDisposition, readiness }) => ({ blockers, overallDisposition, readiness });
const totals = ({ eligibleWeight, weightedPoints, availablePoints, scorePercent }) => [eligibleWeight, weightedPoints, availablePoints, scorePercent];

const theoreticalExpected = [
  ['contribution', 'applicable', 2], ['framing', 'applicable', 2], ['reasoning', 'applicable', 1],
  ['support', 'applicable', 2], ['limitations', 'applicable', 2], ['reporting', 'applicable', 2],
  ['empirical-methods', 'inapplicable', null], ['data-access', 'inapplicable', null],
];
const held = { blockers: ['missing-converse'], overallDisposition: 'revision-required', readiness: 'withheld' };
const ready = { blockers: [], overallDisposition: 'high', readiness: 'ready' };

test('original acceptance: apply frozen anchors to both drafts and block a high disposition', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(rubric)).digest('hex'), rubricPin);
  const empiricalReview = evaluateReview(empirical());
  const theoryReview = evaluateReview(theoretical());
  assert.deepEqual([empiricalReview.rubricVersion, theoryReview.rubricVersion], [version, version]);
  assert.deepEqual([empiricalReview.draftRevision, theoryReview.draftRevision], [empiricalRevision, theoreticalRevision]);
  assert.deepEqual(scores(empiricalReview), [
    ['contribution', 'applicable', 2], ['framing', 'applicable', 2], ['reasoning', 'applicable', 2],
    ['support', 'applicable', 2], ['limitations', 'applicable', 1], ['reporting', 'applicable', 2],
    ['empirical-methods', 'applicable', 2], ['data-access', 'applicable', 2],
  ]);
  assert.deepEqual(scores(theoryReview), theoreticalExpected);
  assert.deepEqual(empiricalReview.criteria[7].evidence, locator(empiricalRevision, 8,
    'The complete set of timings is transcribed in Appendix A, rows 1–12.'));
  assert.deepEqual(totals(empiricalReview), [100, 190, 200, 95]);
  assert.deepEqual(totals(theoryReview), [85, 150, 170, 15000 / 170]);
  assert.deepEqual(decision(empiricalReview), ready);
  assert.deepEqual(decision(theoryReview), held);
});

test('consolidated acceptance: both empirical-only criteria are inapplicable and readiness is withheld', () => {
  const review = evaluateReview(theoretical());
  assert.deepEqual(review.criteria.slice(6), [
    { id: 'empirical-methods', status: 'inapplicable', reason: 'empirical-only', score: null },
    { id: 'data-access', status: 'inapplicable', reason: 'empirical-only', score: null },
  ]);
  assert.deepEqual(review.findings, [{ ...critical, closureEvidence: null }]);
  assert.deepEqual(decision(review), held);

  // Counterfactual control isolates the critical gate from the numeric scoring.
  const noFinding = theoretical();
  noFinding.findings = [];
  const ungated = evaluateReview(noFinding);
  assert.deepEqual(totals(ungated), totals(review));
  assert.deepEqual(decision(ungated), ready);
});

test('a closed finding needs a closure locator on the assessed revision', () => {
  const review = theoretical();
  review.findings[0].state = 'closed';
  assert.throws(() => evaluateReview(review), { message: 'missing-converse closure: stale evidence revision' });
  review.findings[0].closureEvidence = locator(empiricalRevision, 1, empiricalLines[0]);
  assert.throws(() => evaluateReview(review), { message: 'missing-converse closure: stale evidence revision' });

  const revised = theoretical();
  revised.draft.lines[6] = 'The theorem claims only that an even number of flips suffices for return to the initial state.';
  const revision = draftRevision('theoretical', revised.draft.lines);
  revised.draft.revision = revision;
  for (const row of revised.assessments) row.evidence.revision = revision;
  const narrowedClaim = locator(revision, 7, revised.draft.lines[6]);
  revised.findings[0] = { ...critical, state: 'closed', evidence: narrowedClaim, closureEvidence: narrowedClaim };
  const evaluated = evaluateReview(revised);
  assert.deepEqual(evaluated.findings[0].closureEvidence, narrowedClaim);
  assert.deepEqual(decision(evaluated), ready);
});

test('missing empirical assessments, inapplicable scores and unpinned inputs fail closed', () => {
  const omitted = empirical();
  omitted.assessments.pop();
  assert.throws(() => evaluateReview(omitted), { message: 'data-access: missing applicable assessment' });
  const wrongKind = theoretical();
  wrongKind.assessments.push({ id: 'data-access', score: 0, evidence: locator(theoreticalRevision, 7, theoreticalLines[6]) });
  assert.throws(() => evaluateReview(wrongKind), { message: 'data-access: cannot score an inapplicable criterion' });
  const unpinned = theoretical();
  unpinned.draft.lines[0] += ' Revised.';
  assert.throws(() => evaluateReview(unpinned), { message: 'Draft revision mismatch' });
  unpinned.draft.revision = draftRevision('theoretical', unpinned.draft.lines);
  assert.throws(() => evaluateReview(unpinned), { message: 'contribution: stale evidence revision' });
  const relocated = theoretical();
  relocated.findings[0].evidence.line = 6;
  assert.throws(() => evaluateReview(relocated), { message: 'missing-converse: invalid evidence line or quote' });
});

test('bundled checker distinguishes ready, withheld and invalid worklists', () => {
  const script = fileURLToPath(new URL('../../../skills/research-manuscript-peer-review/scripts/check-applicability-and-critical-review-gate.mjs', import.meta.url));
  const run = input => spawnSync(process.execPath, [script], { input: JSON.stringify(input), encoding: 'utf8' });
  for (const [input, status, expected] of [[empirical(), 0, ready], [theoretical(), 1, held]]) {
    const result = run(input);
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr);
    assert.deepEqual(decision(JSON.parse(result.stdout)), expected);
  }
  const invalid = run({ ...empirical(), rubricVersion: 'unfrozen' });
  assert.ifError(invalid.error);
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, '');
  assert.equal(invalid.stderr.trim(), 'Unknown rubric version');
});
