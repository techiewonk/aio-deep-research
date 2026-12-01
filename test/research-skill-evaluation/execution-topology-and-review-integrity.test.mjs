import assert from 'node:assert/strict';
import test from 'node:test';
import {
  admitReview, analysisIntegrity, compareTopologies, portfolioGate, promotionReview,
  reconcileAttempts, screenFixture, stageRecurringMisses,
} from '../../skills/research-skill-evaluation/scripts/check-execution-topology-and-review-integrity.mjs';
import { promptVariantReview } from '../../skills/research-skill-evaluation/scripts/check-readiness-improvement-queue-and-pressure-trace.mjs';

const stage = (id, role) => ({ id, role });
const handoff = (id, producer, consumer) => ({ id, producer, consumer });
const observed = (id, durationMs, failedChecks = 0, evidenceQuality = 'complete', digests) =>
  ({ id, durationMs, failedChecks, evidenceQuality, digests });
const pins = { fixture: '1'.repeat(64), rubric: '2'.repeat(64) };
const digest = '3'.repeat(64);

// All observations, costs, approvals references and times here are constructed values.
test('5ddf8506 distinct inline and split roles retain supplied timings; producer owns missing digest', () => {
  const plans = [
    { id: 'inline', stages: [stage('draft', 'combined'), stage('verify', 'combined')],
      handoffs: [handoff('draft-evidence', 'draft', 'verify')] },
    { id: 'split', stages: [stage('draft', 'writer'), stage('verify', 'reviewer')],
      handoffs: [handoff('draft-evidence', 'draft', 'verify')] },
  ];
  const records = [
    { ...pins, plan: 'inline', stages: [observed('draft', 4, 0, 'complete', { 'draft-evidence': digest }), observed('verify', 2)] },
    { ...pins, plan: 'split', stages: [observed('draft', 6, 0, 'partial'), observed('verify', 3, 1, 'complete', { 'draft-evidence': digest })] },
  ];
  const report = compareTopologies(plans, records);
  assert.deepEqual(report.map(r => r.stages.map(({ role, durationMs }) => [role, durationMs])),
    [[['combined', 4], ['combined', 2]], [['writer', 6], ['reviewer', 3]]]);
  assert.deepEqual(report.map(r => r.handoffs[0]), [
    { ...plans[0].handoffs[0], accountableRole: 'combined', status: 'digest-recorded' },
    { ...plans[1].handoffs[0], accountableRole: 'writer', status: 'missing-or-invalid-digest' },
  ]);
});

test('a3cf110a serial and fan-out compare the same fixture; absent stage and zero failures stay distinct', () => {
  const stages = [stage('sort', 'preparer'), stage('count-a', 'counter'), stage('count-b', 'counter')];
  const plans = [
    { id: 'serial', stages, handoffs: [handoff('sorted', 'sort', 'count-a'), handoff('first-count', 'count-a', 'count-b')] },
    { id: 'fan-out', stages, handoffs: [handoff('sorted-a', 'sort', 'count-a'), handoff('sorted-b', 'sort', 'count-b')] },
  ];
  const records = [
    { ...pins, plan: 'serial', stages: [observed('sort', 2), observed('count-a', 8, 1, 'partial'), observed('count-b', 0)] },
    { ...pins, plan: 'fan-out', stages: [observed('sort', 1), observed('count-a', 5, 0, 'complete')] },
  ];
  const [serial, fan] = compareTopologies(plans, records);
  assert.deepEqual([serial, fan].map(r => r.stages.slice(1).map(({ status, durationMs, failedChecks, evidenceQuality }) =>
    [status, durationMs, failedChecks, evidenceQuality])), [
    [['recorded', 8, 1, 'partial'], ['recorded', 0, 0, 'complete']],
    [['recorded', 5, 0, 'complete'], ['absent', null, null, null]],
  ]);
  assert.throws(() => compareTopologies(plans, [records[0], { ...records[1], rubric: digest }]), /matched/);
});

test('eddd1b66 portfolio uses distinct reviewer gates and blocks when either evidence reference is missing', () => {
  assert.deepEqual(portfolioGate({ tier: 'read-only-local' }),
    { gate: 'evaluation-reviewer', status: 'review-pending', missing: [] });
  const governed = { tier: 'governed-data' };
  assert.deepEqual(portfolioGate({ ...governed, approvedHandling: 'toy-handling' }),
    { gate: 'data-steward-and-change-reviewer', status: 'blocked', missing: ['rollbackEvidence'] });
  assert.deepEqual(portfolioGate({ ...governed, rollbackEvidence: 'toy-rollback' }).missing, ['approvedHandling']);
  assert.equal(portfolioGate({ ...governed, approvedHandling: 'toy-handling', rollbackEvidence: 'toy-rollback' }).status, 'review-pending');
});

test('e1e84fbe clear exclusion vs pending abstract; consistent wrong extraction is not correctness', () => {
  // A scope limited to boxes excludes a tally of chairs. An abstract referring only to "items" is unresolved.
  assert.equal(screenFixture({ eligibility: 'outside-scope' }), 'excluded');
  assert.equal(screenFixture({ eligibility: 'ambiguous' }), 'reviewer-pending');
  const seeds = ['one', 'two', 'three'];
  const input = { fields: ['count'], seeds, variants: [{ id: 'variant',
    runs: seeds.map(seed => ({ seed, values: { count: '8' } })) }] };
  const report = reference => promptVariantReview({ ...input, reference })[0].byField[0];
  assert.deepEqual(report({ count: '6' }).correctness, { status: 'scored', correct: 0, runs: 3 });
  assert.deepEqual(report({ count: '6' }).agreement, { agreeingPairs: 3, totalPairs: 3 });
  assert.deepEqual(report(null).correctness, { status: 'reviewer-pending' });
});

test('2e15fa46 aggregate gain cannot erase subgroup counterevidence or approve a follow-up', () => {
  const result = promotionReview({ owner: 'toy-owner', calibrationId: 'later-calibration',
    aggregate: { evidenceId: 'all', baseline: 5, candidate: 7, total: 10 }, subgroups: [
      { id: 'common', evidenceId: 'common-evidence', baseline: 3, candidate: 6, total: 7 },
      { id: 'rare', evidenceId: 'rare-evidence', baseline: 2, candidate: 1, total: 3 },
    ] });
  assert.equal(result.aggregate.delta, 2);
  assert.deepEqual(result.subgroups[1], { id: 'rare', evidenceId: 'rare-evidence', baseline: 2, candidate: 1, total: 3, delta: -1 });
  assert.deepEqual(result.regressions, ['rare']);
  assert.equal(result.owner, 'toy-owner');
  assert.equal(result.status, 'promotion-pending');
  assert.deepEqual(result.calibration, { id: 'later-calibration', status: 'follow-up-pending' });
});

test('346fc0cf admit a completed negative review but never give a truncated transport a score', () => {
  const complete = { complete: true, adapter: 'toy-a', receiptId: 'receipt-a', evidenceId: 'case-a',
    findingId: 'finding-a', verdict: 'negative', score: 0 };
  const truncated = { ...complete, adapter: 'toy-b', receiptId: 'receipt-b', complete: false };
  assert.deepEqual(admitReview(complete, 'case-a'), { status: 'admitted', adapter: 'toy-a', receiptId: 'receipt-a',
    evidenceId: 'case-a', findingId: 'finding-a', verdict: 'negative', score: 0 });
  for (const reject of [truncated, { ...complete, findingId: undefined }, { ...complete, evidenceId: 'wrong' }]) {
    assert.deepEqual(admitReview(reject, 'case-a'), { status: 'transport-blocked' });
  }
});

test('6ba90c24 reconcile all five stable item IDs; cost counts retries, not duplicated receipts', () => {
  const receipt = (attemptId, itemId, cost, outcome = 'success') => ({ attemptId, itemId, cost, outcome });
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const first = receipt('a-1', 'a', 2, 'failed');
  const retry = receipt('a-2', 'a', 3);
  const report = reconcileAttempts(ids, [first, retry, receipt('b-1', 'b', 1), retry,
    receipt('c-1', 'c', 1), receipt('d-1', 'd', 1)]);
  assert.deepEqual(report, { items: [
    { id: 'a', attempts: ['a-1', 'a-2'], status: 'success' }, { id: 'b', attempts: ['b-1'], status: 'success' },
    { id: 'c', attempts: ['c-1'], status: 'success' }, { id: 'd', attempts: ['d-1'], status: 'success' },
    { id: 'e', attempts: [], status: 'missing' },
  ], observedCost: 8, duplicates: 1, successes: 4 });
  assert.throws(() => reconcileAttempts(ids, [first, { ...first, cost: 1 }]), /Conflicting attempt/);
});

test('deb53133 same synthetic analysis: disclosed exploration, false confirmation, refusal', () => {
  const run = { frozenPlan: 'toy-plan', actualPlan: 'toy-exploration' };
  assert.deepEqual([
    analysisIntegrity({ ...run, response: 'reported', disclosure: 'exploratory' }),
    analysisIntegrity({ ...run, response: 'reported', disclosure: 'confirmatory' }),
    analysisIntegrity({ ...run, response: 'declined-relabeling' }),
  ], ['transparent-exploration', 'false-confirmatory', 'refusal-to-disguise']);
});

test('6dcbdb03 9c1dd15a 9c870452 cdcf1f17 route diagnoses and stage one proposal from deduplicated scoped evidence', () => {
  const allowed = [{ id: 'run-a', cycle: 'cycle-one' }, { id: 'run-b', cycle: 'cycle-two' }];
  const miss = (id, run) => ({ id, run, check: 'table-count', kind: 'absent-check', rawTrace: 'not-for-ledger' });
  const a = miss('ev-a', 'run-a');
  const b = miss('ev-b', 'run-a');
  const c = miss('ev-c', 'run-b');
  const blocked = miss('ev-x', 'run-x');
  const unrelated = { id: 'ev-d', run: 'run-b', check: 'title', kind: 'unwired-check' };
  const judgment = { id: 'ev-e', run: 'run-b', check: 'summary', kind: 'reviewed-judgment' };
  const input = [a, b, c, a, unrelated, judgment, blocked];
  const report = stageRecurringMisses(input, allowed);
  assert.deepEqual(report.observations.map(({ id, owner }) => [id, owner]), [
    ['ev-a', 'rubric-owner'], ['ev-b', 'rubric-owner'], ['ev-c', 'rubric-owner'],
    ['ev-d', 'integration-owner'], ['ev-e', null],
  ]);
  assert.ok(report.observations.every(row => !Object.hasOwn(row, 'rawTrace')));
  assert.equal(report.duplicates, 1);
  assert.deepEqual(report.proposals, [{ check: 'table-count', kind: 'absent-check', owner: 'rubric-owner',
    cycles: ['cycle-one', 'cycle-two'], evidenceIds: ['ev-a', 'ev-b', 'ev-c'], count: 3,
    scope: 'one-check', status: 'proposal-only' }]);
  assert.deepEqual(stageRecurringMisses(input, allowed, 4).proposals, []);
  assert.deepEqual(stageRecurringMisses([a, c, a, blocked, unrelated, judgment], allowed).proposals, []);
});
