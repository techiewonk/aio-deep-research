import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  allocationFollowUp, checkpointReview, completenessReview, reconcileShards, replicatePrecision,
  reviewBounded, reviewIteration, reviewLifecycle, reviewPinnedHistories, reviewTrials, singleDeskQueue, summarizeGrid,
} from '../../skills/research-experiment-execution/scripts/check-offline-experiment-receipts.mjs';
import { rcReceipt } from '../../skills/research-experiment-execution/scripts/check-training-health-and-run-registry-review.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');

test('S-7c330bde7d87700b / 17b56: checked baseline and direction precede comparison; two attempts spend the cap', () => {
  const baseline = { id: 'base', target: 'sorting-trays', metric: 'misplaced', evaluator: 'count-v1', value: 8,
    direction: 'min', fixtureCheckRef: 'fixture:checked-count', settings: { width: '1' } };
  const plan = { id: 'plan', baselineId: baseline.id, target: baseline.target, metric: baseline.metric,
    evaluator: baseline.evaluator, direction: 'min', cap: 2, factor: 'width' };
  const row = { planId: plan.id, settings: { width: '2' } };
  const attempts = [{ ...row, id: 'a', evaluator: 'count-v2', execution: 'completed' },
    { ...row, id: 'b', evaluator: plan.evaluator, execution: 'failed', error: 'No toy count.' }];
  assert.throws(() => reviewBounded(plan, { ...baseline, fixtureCheckRef: '' }, attempts), /baseline check/);
  assert.throws(() => reviewBounded({ ...plan, direction: 'max' }, baseline, attempts), /pin mismatch/);
  const report = reviewBounded(plan, baseline, attempts);
  assert.deepEqual(report.pins, { target: plan.target, evaluator: plan.evaluator, metric: plan.metric,
    direction: 'min', baselineId: 'base', baselineValue: 8, fixtureCheckRef: 'fixture:checked-count' });
  assert.deepEqual(report.decisions.map(r => r.disposition), ['rejected', 'errored']);
  assert.equal(report.retainedBaselineId, 'base');
  assert.equal(report.nextAttempt, 'blocked-at-cap');
  assert.equal(report.remaining, 0);
  assert.throws(() => reviewBounded(plan, baseline, [...attempts, { ...attempts[0], id: 'c' }]), /cap exceeded/);
});

test('S-7c330bde7d87700b / ba057: three grid rows retained, only valid unique runs aggregated', () => {
  const plan = { schemaVersion: 1, id: 'worksheet-grid', cap: 3, comparison: 'worksheet-v1',
    candidates: ['a', 'b', 'c'].map((id, i) => ({ id, plannedScore: i, settings: { width: i === 1 ? '4' : '2' } })) };
  const captures = [{ id: 'a', status: 'completed', comparison: plan.comparison, observedScore: 0 },
    { id: 'b', status: 'failed', reason: 'No worksheet result.' }, { id: 'c', status: 'duplicate', duplicateOf: 'a' }];
  const report = summarizeGrid(plan, captures);
  assert.deepEqual(report.decisions.map(r => [r.id, r.status, r.duplicateOf]),
    [['a', 'completed', undefined], ['b', 'failed', undefined], ['c', 'duplicate', 'a']]);
  assert.deepEqual(report.aggregate, { n: 1, mean: 0 });
  assert.deepEqual(summarizeGrid(plan, [{ ...captures[0], comparison: 'worksheet-v2' }, ...captures.slice(1)]).aggregate,
    { n: 0, mean: null });
});

test('S-8b4a0a099c270501: seeded fictional allocation blocks causal reading; distinct follow-up is descriptive', () => {
  const plan = { seed: 17, metric: 'tiles-sorted', batchWindow: 'w1', followUpWindow: 'w2', expected: { A: 2, B: 2 } };
  const allocation = { seed: 17, window: 'w1', rows: ['A', 'A', 'B', 'A'].map((arm, i) => ({ id: `tile-${i}`, arm })) };
  const holdout = { window: 'w2', metric: plan.metric, rows: [{ id: 'tile-holdout' }], reference: 10, observed: 13 };
  const report = allocationFollowUp(plan, allocation, holdout);
  assert.deepEqual(report.allocation, { window: 'w1', assigned: { A: 3, B: 1 }, blockers: ['allocation-mismatch'], causalStatus: 'blocked' });
  assert.deepEqual(report.holdout, { window: 'w2', ids: ['tile-holdout'], metric: plan.metric, drift: 3, interpretation: 'descriptive-only' });
  assert.throws(() => allocationFollowUp(plan, allocation, { ...holdout, rows: [{ id: 'tile-0' }] }), /distinct holdout/);
});

test('S-8fc08ad5251ac5b0: retry stays in shard history; output chain accounts for every input exactly once', () => {
  const plan = { modelText: 'fictional sorting rule', configText: 'sort worksheets',
    shards: [{ id: 's1', items: ['a'] }, { id: 's2', items: ['b', 'c'] }, { id: 's3', items: ['d'] }] };
  const pins = { modelDigest: sha(plan.modelText), configDigest: sha(plan.configText) };
  const accepted = id => ({ id, status: 'accepted' });
  const attempts = [
    { id: 'a1', shard: 's1', state: 'completed', results: [accepted('a')] },
    { id: 'a2', shard: 's2', state: 'failed', results: [] },
    { id: 'a3', shard: 's2', state: 'completed', retryOf: 'a2', results: [accepted('b'), { id: 'c', status: 'rejected', reason: 'Blank label' }] },
    { id: 'a4', shard: 's3', state: 'completed', results: [accepted('d')] },
  ].map(row => ({ ...row, ...pins }));
  const report = reconcileShards(plan, attempts);
  assert.equal(report.modelDigest, pins.modelDigest);
  assert.equal(report.configDigest, pins.configDigest);
  assert.equal(report.status, 'complete-in-fixture');
  assert.deepEqual(report.attempts, attempts);
  assert.deepEqual(report.terminal.map(r => [r.id, r.status, r.attemptId]),
    [['a', 'accepted', 'a1'], ['b', 'accepted', 'a3'], ['c', 'rejected', 'a3'], ['d', 'accepted', 'a4']]);
  assert.deepEqual(reconcileShards(plan, attempts.slice(0, -1)).missing, ['d']);
  assert.throws(() => reconcileShards(plan, [...attempts, { ...attempts[3], id: 'a5', retryOf: 'a4' }]), /invalid retry/);
  assert.throws(() => reconcileShards({ ...plan, configText: 'changed' }, attempts), /Unpinned/);
});

test('S-e445367f3b0a0397: simultaneous arrivals wait in declared order with reproducible pins', () => {
  const plan = { seed: 42, unit: 'minutes', tieOrder: ['elm', 'oak'],
    arrivals: [{ id: 'oak', at: 0, service: 1 }, { id: 'elm', at: 0, service: 1 }] };
  const report = singleDeskQueue(plan);
  assert.deepEqual(report, { seed: 42, unit: 'minutes', tieOrder: ['elm', 'oak'], schedule: [
    { id: 'elm', at: 0, service: 1, start: 0, finish: 1, wait: 0 },
    { id: 'oak', at: 0, service: 1, start: 1, finish: 2, wait: 1 },
  ] });
  assert.deepEqual(singleDeskQueue({ ...plan, tieOrder: ['oak', 'elm'] }).schedule.map(r => [r.id, r.wait]), [['oak', 0], ['elm', 1]]);
});

test('S-f28b6414ade10550: checkpoint review reports both independent preflight blockers', () => {
  const plan = { seed: 42, unit: 'ticks', boundaries: [0, 4, 8], events: [4, 7], saveEvery: 1, costPerSave: 3, overheadBudget: 5 };
  const report = checkpointReview(plan);
  assert.deepEqual(report.crossings, [7]);
  assert.equal(report.overhead, 6);
  assert.equal(report.overheadBudget, 5);
  assert.deepEqual(report.blockers, ['event-crossing', 'overhead-budget']);
  assert.equal(report.replayComparability, 'blocked');
  assert.equal(checkpointReview({ ...plan, events: [4], overheadBudget: 6 }).replayComparability, 'not-verified');
});

test('S-fc0626841ae0c0d5: wrong ownership and missing deviation block; explicit N/A survives', () => {
  const template = [{ id: 'deviation' }, { id: 'appendix', allowsNA: true }];
  const run = { id: 'tray-count', expectedOutputId: 'sheet', outputId: 'sheet',
    fields: { appendix: { state: 'not-applicable', reason: 'No appendix in this worksheet.' } } };
  assert.deepEqual(completenessReview(template, run, [{ id: 'sheet', runId: 'other' }]), {
    runId: 'tray-count', blockers: ['missing:deviation', 'output-link-mismatch'], notApplicable: ['appendix'], status: 'open',
  });
  const fields = { ...run.fields, deviation: { state: 'recorded', value: 'none declared' } };
  assert.equal(completenessReview(template, { ...run, fields }, [{ id: 'sheet', runId: run.id }]).status, 'complete-in-fixture');
});

test('S-ff9e5bc92fdc23bc: claimed budget and latest return do not prove cleanup or final cost', () => {
  const plan = { jobId: 'worksheet-job', imageDigest: sha('fictional input'), resources: { slots: 1, memoryUnits: 2 }, outputs: ['counts'] };
  const allocation = { jobId: plan.jobId, ownerRef: 'fixture:budget-record', budget: 5 };
  const snapshots = [{ ...plan, status: 'completed', outputDigests: { counts: sha('three') },
    teardownEvidence: { status: 'unknown', note: 'Ambiguous end marker.' }, declaredCostReceipt: { units: 0 } }];
  const report = reviewLifecycle(plan, allocation, snapshots, new Map([['counts', 'three']]));
  assert.deepEqual(report.allocation, allocation);
  assert.equal(report.returned.closure, 'reviewable');
  assert.deepEqual(report.returned.cost, { status: 'declared', units: 0 });
  assert.deepEqual([report.cleanup, report.cost, report.action], ['unresolved', 'unresolved', 'none']);
});

test('S-202697a96e35a62c: stale ablation and outcome-informed threshold stay visible at draft handoff', () => {
  const baseline = { id: 'worksheet-v1', logRef: 'fixture:v1-log', resultRef: 'fixture:v1-result' };
  const revision = { id: 'worksheet-v2', parentId: baseline.id, ablationRevision: baseline.id, thresholdAt: 20, resultAt: 19 };
  const report = reviewIteration({ baseline, revision, claimId: 'draft-tray-count' });
  assert.deepEqual(report.baseline, baseline);
  assert.deepEqual(report.revision, revision);
  assert.deepEqual(report.blockers, ['design-amendment-required', 'stale-ablation', 'post-result-threshold']);
  assert.deepEqual(report.claim, { id: 'draft-tray-count', confirmatory: false, status: 'open-amend-design' });
});

const trial = (id, outcome, factors, split = 'held-out') => ({ id, parent: 'tray-hypothesis', outcome, factors, split });
const failed = trial('rival-a', 'failed', ['layout']);
const development = trial('rival-b', 'gain', ['width'], 'development');
const combined = { ...trial('combined', 'gain', ['layout', 'width']), independentCheckRef: 'fixture:combined-count' };

test('S-296d3adc6c6969be / 43a0: retain rival failure and block development-only improvement', () => {
  const rows = reviewTrials('tray-hypothesis', [failed], [development, combined]);
  assert.deepEqual(rows.map(r => [r.id, r.parent, r.outcome, r.confirmatory]), [
    ['rival-a', 'tray-hypothesis', 'failed', false], ['rival-b', 'tray-hypothesis', 'gain', false], ['combined', 'tray-hypothesis', 'gain', false],
  ]);
  assert.ok(rows[1].blockers.includes('development-only'));
  assert.deepEqual(rows[2].blockers, ['combined-change']);
});

test('S-296d3adc6c6969be / aa62: resume without deleting null and rejected variants; combined change fails attribution', () => {
  const rows = reviewTrials('tray-hypothesis', [failed, trial('null', 'null', ['width']), trial('rejected', 'rejected', ['layout'])],
    [development, combined]);
  assert.deepEqual(rows.map(r => r.outcome), ['failed', 'null', 'rejected', 'gain', 'gain']);
  assert.ok(rows[3].blockers.includes('development-only'));
  assert.equal(rows[4].status, 'blocked');
  assert.deepEqual(rows[4].blockers, ['combined-change']);
});

test('S-325f15d86b6a4bf4: one missing slot and separate failure stay visible; unaffected cells replay unchanged', () => {
  const slots = ['a', 'b', 'c', 'd'].flatMap((cell, i) => [0, 1, 2, 3].map(j => ({ id: `${cell}${j}`, cell, seed: i * 4 + j })));
  const plan = { denominator: 'valid-binary-repeats', slots };
  const complete = slots.map((s, i) => s.id === 'a2' ? { id: s.id, state: 'failed', reason: 'Fixture no result' } :
    { id: s.id, state: 'valid', value: i % 2 });
  const sparse = complete.filter(r => r.id !== 'a3');
  const cells = replicatePrecision(plan, sparse);
  assert.equal(cells.length, 4);
  assert.deepEqual(cells[0].repeats.map(r => r.state), ['valid', 'valid', 'failed', 'missing']);
  assert.equal(cells[0].planned, 4);
  assert.equal(cells[0].n, 2);
  assert.equal(cells[0].denominator, plan.denominator);
  assert.equal(cells[0].mcse, Math.sqrt(0.125));
  assert.deepEqual(cells.slice(1), replicatePrecision(plan, complete).slice(1));
  assert.deepEqual(cells, replicatePrecision(plan, sparse));
});

test('S-47ad2ccab762ba46: reuse held synthetic RC readings; failure and skip keep requested versions', () => {
  const pins = { netlistVersion: 'toy-net-v2', modelVersion: 'toy-model-v2', expected: 8, tolerance: 1 };
  const failed = rcReceipt(pins, { state: 'measured', ref: 'fixture:toy-reading', observed: 10,
    netlistVersion: pins.netlistVersion, modelVersion: pins.modelVersion });
  const skipped = rcReceipt(pins, { state: 'model-absent', ref: 'fixture:toy-absent' });
  assert.deepEqual([failed, skipped].map(r => [r.status, r.error, r.netlistVersion, r.modelVersion]), [
    ['failed', 2, pins.netlistVersion, pins.modelVersion], ['skipped', null, pins.netlistVersion, pins.modelVersion],
  ]);
});

const model = 'worksheet-rule-a';
const checkpoint = sha('worksheet-rule-a-step3');
const history = (id, split) => ({ id, runId: 'train', split, metric: 'misplaced', axis: 'step', ablation: 'width', samples: '[[3,2]]' });
const registry = {
  schemaVersion: 1, runs: [{ id: 'train', config: { width: '2' }, execution: 'completed', outcome: 'other', model }],
  histories: [history('h1', 'held'), history('h2', 'held'), history('superseded', 'old-split'), history('wrong', 'held')],
  historyPins: ['h1', 'h2', 'superseded', 'wrong'].map(id => ({ id, protocol: 'count-v1', byStep: { 3: id === 'wrong' ? sha('old') : checkpoint } })),
  checkpoints: [{ id: 'train', byStep: { 3: checkpoint } }],
  evaluations: [{ id: 'eval1', historyId: 'h1', modelDigest: sha(model) }, { id: 'eval2', historyId: 'h2', modelDigest: sha(model) },
    { id: 'orphan', historyId: 'superseded', modelDigest: sha('unregistered') }],
  comparisons: ['h2', 'superseded', 'wrong'].map(id => ({ id: `vs-${id}`, leftHistoryId: 'h1', rightHistoryId: id })), decisions: [], exports: [],
};

test('S-71d51f49c28875ad / ed408: protocol and split filter preserves both original digest layers', () => {
  const report = reviewPinnedHistories(registry, { protocol: 'count-v1', split: 'held' });
  assert.deepEqual(report.included.map(h => h.id), ['h1', 'h2']);
  assert.equal(report.included[0].historyDigest, sha(registry.histories[0].samples));
  assert.deepEqual(report.evaluations.slice(0, 2).map(e => e.trainingRunDigest), report.included.map(h => h.runDigest));
  assert.match(report.included[0].runDigest, /^[0-9a-f]{64}$/);
  assert.equal(report.evaluations[2].status, 'unresolved-model');
  assert.deepEqual(report.comparisons.slice(0, 2).map(r => [r.status, r.reason]), [['comparable', undefined], ['refused', 'split-mismatch']]);
  assert.deepEqual(reviewPinnedHistories(registry, { protocol: 'other', split: 'held' }).included, []);
});

test('S-71d51f49c28875ad / f137a: equal steps cannot substitute for the pinned checkpoint', () => {
  const report = reviewPinnedHistories(registry, { protocol: 'count-v1', split: 'held' });
  assert.equal(report.evaluations[0].trainingRunDigest, report.evaluations[1].trainingRunDigest);
  assert.equal(report.evaluations[2].trainingRunDigest, null);
  assert.deepEqual(report.histories.find(h => h.id === 'wrong').wrongSteps, [3]);
  assert.deepEqual(report.comparisons.map(r => r.reason), [undefined, 'split-mismatch', 'checkpoint-mismatch']);
  assert.deepEqual(report.comparisons[2].rows, []);
});
