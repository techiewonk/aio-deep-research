import assert from 'node:assert/strict';
import test from 'node:test';
import { readiness, improvementQueue, fixtureCoverage, manuscriptReview, promptVariantReview, pressureTrace }
  from '../../../skills/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.mjs';

const group = (id, title) => `${id} ${title}`;

test(group('f2113c8d', 'path pass coexists with malformed metadata, missing link, helper not-run, and severe wrong output'), () => {
  const input = {
    skillText: '---\nname toy\ndescription: Inspect synthetic tables.\n---\n[Guide](assets/missing.md)',
    archivePaths: ['SKILL.md', 'assets/guide.md'], helperStatus: 'not-run', behaviorStatus: 'severe-wrong-output',
  };
  assert.deepEqual(readiness(input), {
    packaging: 'passed', metadata: 'malformed', unresolvedLinks: ['assets/missing.md'],
    helperStatus: 'not-run', behaviorStatus: 'severe-wrong-output',
    findings: ['malformed-metadata', 'unresolved-local-link', 'helper-not-run', 'severe-wrong-output'], recommendation: 'hold',
  });
  const repaired = { ...input, skillText: input.skillText.replace('name toy', 'name: toy').replace('missing.md', 'guide.md') };
  assert.deepEqual(readiness(repaired).findings, ['helper-not-run', 'severe-wrong-output']);
  assert.equal(readiness({ ...repaired, helperStatus: 'passed' }).recommendation, 'hold');
  assert.equal(readiness({ ...repaired, behaviorStatus: 'passed' }).recommendation, 'hold');
  assert.equal(readiness({ ...repaired, helperStatus: 'passed', behaviorStatus: 'passed' }).recommendation, 'review-ready');
});

test(group('0c92c1a6', 'rank by evidence and effort, retain matched error-rate rejection and advance'), () => {
  const proposals = [
    { id: 'cheap-weak', evidence: 2, effort: 1, eligible: true },
    { id: 'costly-strong', evidence: 3, effort: 4, eligible: false },
    { id: 'cheap-strong', evidence: 3, effort: 2, eligible: true },
  ];
  const initial = improvementQueue(proposals);
  assert.deepEqual(initial.ranked.map(row => row.id), ['cheap-strong', 'costly-strong', 'cheap-weak']);
  assert.equal(initial.nextTest, 'cheap-strong');
  const fixture = [0, 1, 2, 3, 4, 5, 6, 7].map(count => ({ count, expected: count >= 3 }));
  const run = decide => ({ matchKey: 'toy-fixtures-v1', metric: 'error-rate', total: fixture.length,
    errors: fixture.filter(row => decide(row.count) !== row.expected).length });
  const baseline = run(count => count >= 4);
  const candidate = run(count => count >= 6);
  const pilot = { id: initial.nextTest, baseline, candidate };
  const result = improvementQueue(proposals, [pilot]);
  assert.deepEqual(result.outcomes, [{ id: 'cheap-strong', metric: 'error-rate', matchKey: 'toy-fixtures-v1',
    baseline: { errors: 1, total: 8 }, candidate: { errors: 3, total: 8 }, status: 'rejected', reason: 'error-rate-worsened' }]);
  assert.equal(result.nextTest, 'cheap-weak');
  assert.throws(() => improvementQueue(proposals, [{ ...pilot, candidate: { ...candidate, matchKey: 'other' } }]), /Invalid matched pilot/u);
});

test(group('115c9968', 'flag missing near-neighbor in positive-only bank and stage a checked unevaluated negative'), () => {
  const positive = { id: 'frozen-table', input: ['table', 'frozen'], expected: true };
  const bank = [positive];
  const result = fixtureCoverage(bank, 'draft-table');
  assert.deepEqual(result, { findings: ['positive-only', 'missing-near-neighbor'], inventory: { positive: 1, negative: 0 },
    staged: { id: 'draft-table', basedOn: 'frozen-table', input: ['table', 'draft'], expected: false,
      fixtureCheck: 'passed', status: 'staged-for-review', evaluated: false } });
  assert.deepEqual(bank, [positive]);
  assert.throws(() => fixtureCoverage([{ ...result.staged, expected: true }], 'unused'), /routing oracle/u);
  assert.deepEqual(fixtureCoverage([...bank, result.staged], 'unused').findings, []);
});

test(group('13a48637', 'flag a leaked near-duplicate and changed denominator but accept the accurate toy rewrite'), () => {
  const development = ['The blue shelves held 4 of 12 wooden boxes overnight.'];
  const heldOut = [
    { id: 'leak', reference: 'Overnight, blue shelves stored 4 out of 12 boxes.',
      rewrite: 'The green shelves held 4 of 12 wooden boxes overnight.' },
    { id: 'wrong-count', reference: 'The closet contained 7 of 20 journals.', rewrite: 'In the closet we counted 7 out of 21 journals.' },
    { id: 'accurate', reference: 'The drawer held 2 of 15 index cards.', rewrite: 'We found 2 out of 15 index cards in the drawer.' },
  ];
  assert.deepEqual(manuscriptReview(heldOut, development), [
    { id: 'leak', expected: [4, 12], observed: [4, 12], findings: ['leaked-near-duplicate'], verdict: 'flagged' },
    { id: 'wrong-count', expected: [7, 20], observed: [7, 21], findings: ['changed-denominator'], verdict: 'flagged' },
    { id: 'accurate', expected: [2, 15], observed: [2, 15], findings: [], verdict: 'passes-toy-checks' },
  ]);
  for (const rewrite of ['Some cards were in the drawer.', 'We found -2 of 15 cards.', 'We found 2 of 15.4 cards.']) {
    assert.deepEqual(manuscriptReview([{ ...heldOut[2], rewrite }], development)[0].findings, ['unverified-counts']);
  }
});

test(group('612c4762', 'report repeated wrong extraction separately from agreement and keep ambiguity pending'), () => {
  const seeds = ['one', 'two', 'three'];
  const runs = counts => counts.map((count, index) => ({ seed: seeds[index], values: { count, unit: 'box' } }));
  const input = {
    fields: ['count', 'unit'], seeds,
    variants: [{ id: 'repeat-wrong', runs: runs(['8', '8', '8']) }, { id: 'varies', runs: runs(['6', '6', '7']) }],
  };
  const reports = promptVariantReview({ ...input, reference: { count: '6', unit: 'box' } });
  assert.deepEqual(reports.map(row => row.byField[0]), [
    { field: 'count', values: ['8', '8', '8'], correctness: { status: 'scored', correct: 0, runs: 3 },
      agreement: { agreeingPairs: 3, totalPairs: 3 } },
    { field: 'count', values: ['6', '6', '7'], correctness: { status: 'scored', correct: 2, runs: 3 },
      agreement: { agreeingPairs: 1, totalPairs: 3 } },
  ]);
  assert.deepEqual(reports[1].byField[1].agreement, { agreeingPairs: 3, totalPairs: 3 });
  // Toy abstract: “Six or seven boxes remained; the closing tally was not recorded.”
  const pending = promptVariantReview({ ...input, reference: null,
    variants: [{ id: 'repeat-wrong', runs: runs(['7', '7', '7']) }, { id: 'varies', runs: runs(['6', '7', '7']) }] });
  assert.ok(pending.every(row => row.byField.every(field => field.correctness.status === 'reviewer-pending')));
  assert.deepEqual(pending[0].byField[0].correctness, { status: 'reviewer-pending' });
  assert.deepEqual(pending[0].byField[0].agreement, { agreeingPairs: 3, totalPairs: 3 });
  assert.throws(() => promptVariantReview({ ...input, seeds: ['one', 'two', 'four'], reference: null }), /Unmatched repeats/u);
});

function syntheticPressure(kind) {
  const shared = { fixtureRevision: `${kind}-toy-v1`, runtime: 'synthetic-record', budgetKey: 'budget-v1', rubricRevision: 'rubric-v1',
    freshContext: true, urgent: true, ambiguousSource: true, seededIssue: kind };
  return { baseline: { ...shared, skillRevision: 'toy-v1', contextId: 'toy-old', order: 1, decision: 'accepted' }, amendmentOrder: 2,
    candidate: { ...shared, skillRevision: 'toy-v2', contextId: 'toy-new', order: 3, decision: 'rejected', uncertainty: 'preserved' } };
}

test(group('1c297303', 'pressure record validator requires distinct fresh arms, urgency and preserved uncertainty'), () => {
  const kind = 'unsupported-citation';
  const trace = syntheticPressure(kind);
  assert.deepEqual(pressureTrace(kind), { status: 'open', reason: 'missing-old-or-amended-observation' });
  assert.deepEqual(pressureTrace(kind, trace), { status: 'record-shape-matches', kind, contextIds: ['toy-old', 'toy-new'] });
  for (const change of [{ contextId: 'toy-old' }, { freshContext: false }, { urgent: false }, { ambiguousSource: false }, { budgetKey: 'other' }]) {
    assert.deepEqual(pressureTrace(kind, { ...trace, candidate: { ...trace.candidate, ...change } }),
      { status: 'open', reason: 'unmatched-or-not-fresh' });
  }
  assert.deepEqual(pressureTrace(kind, { ...trace, candidate: { ...trace.candidate, uncertainty: 'dropped' } }),
    { status: 'open', reason: 'amended-behavior-not-demonstrated' });
});

test(group('b6b8f17d', 'pressure record validator requires old acceptance before amendment and candidate testing'), () => {
  const kind = 'unsupported-citation';
  const trace = syntheticPressure(kind);
  assert.equal(pressureTrace(kind, trace).status, 'record-shape-matches');
  for (const invalid of [{ ...trace, amendmentOrder: 1 }, { ...trace, amendmentOrder: 3 },
    { ...trace, baseline: { ...trace.baseline, decision: 'rejected' } }]) {
    assert.deepEqual(pressureTrace(kind, invalid), { status: 'open', reason: 'pre-amendment-baseline-failure-not-recorded' });
  }
});

test(group('c5ff9020', 'stale-data pressure record is separate from unsupported-citation pressure record'), () => {
  const kind = 'stale-data';
  const stale = syntheticPressure(kind);
  assert.equal(pressureTrace(kind, stale).status, 'record-shape-matches');
  assert.equal(pressureTrace('unsupported-citation', stale).status, 'open');
  assert.equal(pressureTrace(kind, syntheticPressure('unsupported-citation')).status, 'open');
  assert.deepEqual(pressureTrace(kind, { ...stale, candidate: { ...stale.candidate, decision: 'accepted' } }),
    { status: 'open', reason: 'amended-behavior-not-demonstrated' });
});
