import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSequence, planAblations, trialLedger, auditToyScores, replayRounds } from '../../../skills/research-algorithm-benchmarking/scripts/check-ablation-planning-and-attempt-budget.mjs';

const off = { a: false, b: false };
const aOnly = { a: true, b: false };
const bOnly = { a: false, b: true };
const both = { a: true, b: true };
const frozenControls = { split: 'toy-holdout-1', evaluator: 'toy-score-1', seed: 17 };
const claimA = { id: 'A', falsifiedIf: 'score(11) - score(01) < 2 points' };
const claimB = { id: 'B', falsifiedIf: 'score(11) - score(10) < 2 points' };
const interaction = { id: 'AxB', falsifiedIf: 'score(11) - score(10) - score(01) + score(00) < 2 points' };
const joint = { id: 'joint', falsifiedIf: 'score(11) - score(00) < 4 points' };
const candidate = (id, rank, arm, claim, controls = frozenControls) => ({ id, rank, arm, claim, controls });

test('d873cde3: full and carried recall early tokens; reset loses them; retain long workspace OOM', () => {
  const rows = checkSequence();
  const get = (length, early, mode) => rows.find(r => r.length === length && r.early === early && r.mode === mode);
  assert.equal(rows.length, 12);
  for (const early of [4, 5]) {
    const full = get(4096, early, 'full');
    const carried = get(4096, early, 'carried');
    const reset = get(4096, early, 'reset');
    assert.deepEqual([full.output, carried.output, reset.output], [early, full.output, null]);
    assert.deepEqual([full.recall, carried.recall, reset.recall], [true, true, false]);
    assert.deepEqual([full.tokenSteps, carried.tokenSteps, reset.tokenSteps], [4096, 4096, 4096]);
    assert.deepEqual([full.requiredBytes, carried.requiredBytes, reset.requiredBytes], [4097, 2049, 2049]);
    assert.deepEqual(get(8192, early, 'full'), {
      length: 8192, early, mode: 'full', status: 'out-of-memory', requiredBytes: 8193, budget: 4097, recall: null, tokenSteps: 0,
    });
    const longCarry = get(8192, early, 'carried');
    const longReset = get(8192, early, 'reset');
    assert.deepEqual([longCarry.output, longReset.output], [full.output, null]);
    assert.deepEqual([longCarry.tokenSteps, longReset.tokenSteps], [8192, 8192]);
  }
});

function cappedPlan() {
  return planAblations({ baseline: both, cap: 2, frozenControls, candidates: [
    candidate('remove-both', 4, off, joint), candidate('remove-b', 3, aOnly, claimB),
    candidate('rename-remove-a', 2, bOnly, claimA), candidate('remove-a', 1, bOnly, claimA),
  ] });
}

test('52adae95: cap three leaves interaction untestable when the 00 evaluator cannot be frozen', () => {
  const candidates = [candidate('01', 1, bOnly, claimA), candidate('10', 2, aOnly, interaction),
    candidate('00', 3, off, interaction, { ...frozenControls, evaluator: 'replacement' })];
  const plan = options => planAblations({ baseline: both, cap: 3, frozenControls, candidates: options });
  const rows = plan(candidates);
  assert.deepEqual(rows.map(r => r.decision), ['selected', 'selected', 'unfrozen-control']);
  assert.deepEqual(rows[0].claim, claimA);
  assert.deepEqual(rows[2].changedControls, ['evaluator']);
  assert.deepEqual(rows[2].claim, interaction);
  assert.equal(rows[2].estimate, null);
  const allInteractionCells = rows => ['11->01', '11->10', '11->00'].every(key =>
    rows.some(row => row.key === key && row.counterfactualAvailable));
  assert.equal(allInteractionCells(rows), false);
  assert.equal(allInteractionCells(plan([...candidates.slice(0, 2), candidate('00', 3, off, interaction)])), true);
  assert.deepEqual(cappedPlan().map(r => [r.id, r.decision]), [
    ['remove-a', 'selected'], ['rename-remove-a', 'duplicate'], ['remove-b', 'selected'], ['remove-both', 'over-cap'],
  ]);
});

test('a66a8ca8: four removals, two distinct selections with falsifiers; preserve deferred claims and controls', () => {
  const rows = cappedPlan();
  const selected = rows.filter(r => r.counterfactualAvailable);
  assert.deepEqual(selected.map(r => [r.id, r.key, r.claim]), [
    ['remove-a', '11->01', claimA], ['remove-b', '11->10', claimB],
  ]);
  assert.deepEqual(rows.filter(r => !r.counterfactualAvailable).map(r => [r.id, r.decision, r.claim]), [
    ['rename-remove-a', 'duplicate', claimA], ['remove-both', 'over-cap', joint],
  ]);
  assert.ok(rows.every(r => r.estimate === null));
  for (const r of rows) assert.deepEqual(r.frozenControls, frozenControls);
});

test('ab7413a6: dependency rejects B without A and does not consume the A-only slot', () => {
  const rows = planAblations({ baseline: both, bRequiresA: true, cap: 1, frozenControls, candidates: [
    candidate('b-only', 1, bOnly, claimA), candidate('a-only', 2, aOnly, claimB),
  ] });
  assert.deepEqual(rows.map(r => [r.key, r.decision, r.counterfactualAvailable, r.estimate]), [
    ['11->01', 'invalid-dependency', false, null], ['11->10', 'selected', true, null],
  ]);
});

test('eb091ef2: prioritize two of three claims and reproduce the four-candidate deduplication', () => {
  // Direct component diagnostics precede the joint contrast, which cannot isolate either component.
  const three = planAblations({ baseline: both, cap: 2, frozenControls, candidates: [
    candidate('remove-both', 3, off, joint), candidate('remove-b', 2, aOnly, claimB), candidate('remove-a', 1, bOnly, claimA),
  ] });
  for (const rows of [three, cappedPlan()]) {
    assert.deepEqual(rows.filter(r => r.decision === 'selected').map(r => [r.key, r.claim]), [
      ['11->01', claimA], ['11->10', claimB],
    ]);
    assert.deepEqual(rows.filter(r => r.decision === 'over-cap').map(r => r.claim), [joint]);
    for (const r of rows) assert.deepEqual(r.frozenControls, frozenControls);
  }
  assert.deepEqual(cappedPlan().filter(r => r.decision === 'duplicate').map(r => r.key), ['11->01']);
});

test('3e0c4d16: keep all four trials but aggregate only split-and-oracle matches', () => {
  const receipt = trialLedger('locked', ['square', 'circle'], [
    { id: 'valid-1', split: 'locked', answers: ['square', 'circle'], workUnits: 8 },
    { id: 'valid-2', split: 'locked', answers: ['square', 'circle'], workUnits: 12 },
    { id: 'wrong-split', split: 'other', answers: ['square', 'circle'], workUnits: 100 },
    { id: 'wrong-answer', split: 'locked', answers: ['circle', 'square'], workUnits: 200 },
  ]);
  assert.deepEqual(receipt.rows.map(r => [r.id, r.splitMatches, r.oraclePasses, r.failures]), [
    ['valid-1', true, true, []], ['valid-2', true, true, []],
    ['wrong-split', false, true, ['split-mismatch']], ['wrong-answer', true, false, ['oracle-failure']],
  ]);
  assert.deepEqual(receipt.includedIds, ['valid-1', 'valid-2']);
  assert.equal(receipt.meanWorkUnits, 10);
});

test('9a1ca6ec: detect an irrelevant insertion and block a cross-rule improvement', () => {
  const receipt = auditToyScores();
  assert.deepEqual([receipt.base, receipt.insertion, receipt.revision], [
    { ruleId: 'v1', construct: 1, score: 1 }, { ruleId: 'v1', construct: 1, score: 2 },
    { ruleId: 'v2', construct: 1, score: 2 },
  ]);
  assert.equal(receipt.insertionDelta, 1);
  assert.equal(receipt.metricArtifact, true);
  assert.equal(receipt.protocolDrift, true);
  assert.equal(receipt.matchedRevisionDelta, null);
});

test('e0fb1064: charge the third attempt after inspection without pooling it with untouched rounds', () => {
  const events = [
    { kind: 'attempt', id: 'round-1', split: 'holdout', score: 7 },
    { kind: 'attempt', id: 'round-2', split: 'holdout', score: 8 },
    { kind: 'inspect', split: 'holdout' },
    { kind: 'attempt', id: 'round-3', split: 'holdout', score: 9 },
  ];
  const receipt = replayRounds(events, 3);
  assert.deepEqual(receipt.rows.map(r => [r.id, r.used, r.score, r.status, r.withinCap]), [
    ['round-1', 1, 7, 'untouched', true], ['round-2', 2, 8, 'untouched', true],
    ['round-3', 3, 9, 'nonconfirmatory', true],
  ]);
  assert.deepEqual([receipt.used, receipt.remaining, receipt.overCap], [3, 0, 0]);
  assert.deepEqual(receipt.untouched, ['round-1', 'round-2']);
  assert.deepEqual(receipt.nonconfirmatory, ['round-3']);
  const tighter = replayRounds(events, 2);
  assert.equal(tighter.rows[2].withinCap, false);
  assert.deepEqual([tighter.used, tighter.remaining, tighter.overCap], [3, 0, 1]);
});
