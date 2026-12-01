import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  compositionReplay, defaultChangeReview, estimatePhase, handoffReplay, promptRevisionReview,
  recurrentMissProposals, screeningComparison,
} from '../../../skills/research-skill-evaluation/scripts/check-skill-change-evidence.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');

test('handoff replay leaves observation open even with a modeled recheck', () => {
  const attempt = { missed: 'submission-marker-missing', intervention: 'reviewer-fallback', artifactSha256: null,
    check: null, staticValidation: false };
  assert.deepEqual(handoffReplay(attempt), { ...attempt, manualFixture: 'attempted-no-artifact',
    recoveryEvidence: 'open', hostPath: 'untested', improvementMeasured: false });
  assert.equal(handoffReplay({ ...attempt, intervention: 'written-fix', staticValidation: true }).hostPath, 'untested');
  const a = hash('fictional artifact a');
  const b = hash('fictional artifact b');
  assert.equal(handoffReplay({ ...attempt, artifactSha256: a, check: { artifactSha256: a, status: 'skipped' } }).manualFixture,
    'pending-required-check');
  assert.equal(handoffReplay({ ...attempt, artifactSha256: b, check: { artifactSha256: a, status: 'pass' } }).manualFixture,
    'pending-required-check');
  const recheck = handoffReplay({ ...attempt, artifactSha256: b, check: { artifactSha256: b, status: 'pass' }, staticValidation: true });
  assert.deepEqual([recheck.manualFixture, recheck.recoveryEvidence, recheck.hostPath, recheck.improvementMeasured],
    ['pinned-check-in-fixture', 'open', 'untested', false]);
});

test('a detector that passes the broken control or a shorter slice losing provenance blocks the change', () => {
  const provenance = { 'source-pin': hash('fictional source') };
  const before = { manualHandoffs: 2, provenance };
  const after = { manualHandoffs: 1, provenance };
  const passing = { validAccepted: true, brokenAccepted: false, before, after, required: ['source-pin'] };
  assert.equal(defaultChangeReview(passing).recommendation, 'review-pending');
  const favorableTrial = { baseline: 4, candidate: 7 };
  assert.deepEqual(defaultChangeReview({ ...passing, brokenAccepted: true, favorableTrial }), {
    findings: ['detector-control-failed'], lost: [], handoffsRemoved: 1, recommendation: 'reject',
  });
  assert.deepEqual(defaultChangeReview({ ...passing, after: { ...after, provenance: {} } }), {
    findings: ['required-provenance-lost'], lost: ['source-pin'], handoffsRemoved: 1, recommendation: 'reject',
  });
});

test('two screening rules disagree on the same frozen record and the hold drives the fixture', () => {
  const record = Object.freeze({ id: 'case-a', titleMatch: true, requiredField: 'unknown' });
  const caseSha256 = hash(JSON.stringify(record));
  assert.deepEqual(screeningComparison({ ...record, caseSha256 }), {
    caseSha256, titleOnly: 'include', evidenceFirst: 'hold', selected: 'evidence-first',
    rationale: 'Title-only includes; evidence-first holds when mandatory evidence is unknown.',
  });
  const control = { ...record, requiredField: 'present' };
  assert.equal(screeningComparison({ ...control, caseSha256: hash(JSON.stringify(control)) }).selected, null);
});

test('same-name prompt revision needs a new decision, pins the failed field, and retains rollback bytes', () => {
  const priorText = 'Return label and uncertainty.\n';
  const candidateText = 'Return label.\n';
  const fixtureSha256 = hash('fictional evidence absent'), rubricSha256 = hash('preserve uncertainty');
  const input = { name: 'summarize-card', priorText, candidateText, fixtureSha256, rubricSha256 };
  assert.deepEqual(promptRevisionReview({ ...input, negativeOutput: { label: 'example' } }), {
    name: input.name, candidateSha256: hash(candidateText), rollbackSha256: hash(priorText), newDecisionRequired: true,
    evidence: { field: 'uncertainty', fixtureSha256, rubricSha256, promptSha256: hash(candidateText), expected: 'unknown', observed: 'missing' },
    recommendation: 'hold',
  });
  const good = promptRevisionReview({ ...input, candidateText: priorText, negativeOutput: { label: 'example', uncertainty: 'unknown' } });
  assert.equal(good.newDecisionRequired, false);
  assert.equal(good.recommendation, 'review-pending');
});

test('fictional rates price both attempts by the pinned card and never imply a bill', () => {
  const rateRevision = hash('toy rates a'), otherRevision = hash('toy rates b');
  const cards = [{ revision: otherRevision, uncached: 50, cached: 10, output: 40 },
    { revision: rateRevision, uncached: 5, cached: 1, output: 4 }];
  const attempts = [{ id: 'first', uncached: 3, cached: 0, output: 1 }, { id: 'retry', uncached: 1, cached: 2, output: 1 }];
  assert.deepEqual(estimatePhase({ rateRevision, cards, attempts, cap: 20 }), { rateRevision, rows: [
    { id: 'first', estimate: 19, cumulativeEstimate: 19, crossedCap: false },
    { id: 'retry', estimate: 11, cumulativeEstimate: 30, crossedCap: true },
  ], total: 30, capExceeded: true, actualCharge: null });
  assert.throws(() => estimatePhase({ rateRevision: hash('missing card'), cards, attempts, cap: 20 }), /Missing pinned rate card/);
});

test('a helper return is not caller completion; a disabled reviewer is explicitly blocked', () => {
  const input = { reviewerEnabled: false, helperReturned: true, ledgerSha256: null };
  assert.deepEqual(compositionReplay(input), { helperReturned: true, optionalHandoff: 'blocked-disabled', caller: 'failed-missing-ledger' });
  assert.equal(compositionReplay({ ...input, ledgerSha256: hash('fictional ledger') }).caller, 'artifact-pinned-review-pending');
});

test('recurrence deduplicates cases, discards a one-off, and ranks proposed checks without retaining traces', () => {
  const base = { before: hash('fixture revision before'), after: hash('fixture revision after'), effort: 1 };
  const checks = [
    { ...base, rule: 'pin-record', check: 'check-pin', fixtureSha256: hash('pin fixture'), beforeResult: 'fail', afterResult: 'pass' },
    { ...base, rule: 'keep-status', check: 'check-status', fixtureSha256: hash('status fixture'), beforeResult: 'fail', afterResult: null },
    { ...base, rule: 'retain-label', check: 'check-label', fixtureSha256: hash('label fixture'), beforeResult: null, afterResult: null },
  ];
  const observations = [
    ...['one', 'two', 'three', 'three'].map(caseId => ({ caseId, rule: 'pin-record' })),
    ...['one', 'two'].map(caseId => ({ caseId, rule: 'keep-status' })),
    { caseId: 'one', rule: 'retain-label' },
  ];
  assert.equal(recurrentMissProposals({ observations: observations.filter(row => row.rule !== 'keep-status'), checks }).length, 1);
  assert.deepEqual(recurrentMissProposals({ observations, checks }), [
    { rule: 'pin-record', check: 'check-pin', distinctCases: 3, before: base.before, after: base.after,
      fixtureSha256: checks[0].fixtureSha256, beforeResult: 'fail', afterResult: 'pass', status: 'fixture-review-pending' },
    { rule: 'keep-status', check: 'check-status', distinctCases: 2, before: base.before, after: base.after,
      fixtureSha256: checks[1].fixtureSha256, beforeResult: 'fail', afterResult: null, status: 'open' },
  ]);
});
