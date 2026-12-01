import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  pinBaseline, replayBaseline, compareAdapter, retrievalAudit, rolloutAudit, auditPreference,
  stateCheckpoint, restoreState, trainStep, validateState, chooseCheckpoint, trainingDiagnostic,
  expertAccounting, compareTransfer,
} from '../../../skills/research-model-training/scripts/check-training-baseline-and-validation-replay.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('pinned split, preprocessing, model and score replay', () => {
  const row = (id, value, label) => ({ id, group: id, value, category: 'tile', label });
  const train = [row('t1', 2, 0), row('t2', 6, 1)];
  const evaluation = [row('e1', 3, 0), row('e2', 5, 1)];
  const config = { config: { center: true }, threshold: 0 };
  const pin = pinBaseline(train, evaluation, config);
  const first = replayBaseline(pin, train, evaluation, config);
  assert.deepEqual(replayBaseline(pin, train, evaluation, config, first), first);
  assert.equal(first.finalHoldout.score, 1);
  assert.throws(() => replayBaseline(pin, evaluation, train, config), /pinned split/);
  assert.throws(() => replayBaseline(pin, train, evaluation, config, { ...first, ruleSha256: 'different' }), /receipt mismatch/);
  assert.throws(() => replayBaseline(pin, train, evaluation, config, { ...first, finalHoldout: { score: 0 } }), /receipt mismatch/);
  const overlap = [{ ...evaluation[0], group: 't1' }, evaluation[1]];
  assert.throws(() => replayBaseline(pinBaseline(train, overlap, config), train, overlap, config), /cross-split group/);
  const corrected = { ...config, config: { center: false } };
  assert.throws(() => replayBaseline(pin, train, evaluation, corrected), /pinned configuration/);
  const newPin = pinBaseline(train, evaluation, corrected);
  assert.throws(() => replayBaseline(newPin, train, evaluation, corrected, first), /stale receipt/);
  const next = replayBaseline(newPin, train, evaluation, corrected);
  const expected = [{ id: 'e1', label: 1 }, { id: 'e2', label: 1 }];
  assert.deepEqual(next.predictions, expected);
  assert.equal(next.predictionSha256, digest(expected));
  assert.equal(next.finalHoldout.score, 0.5);
  assert.notEqual(next.featureSha256, first.featureSha256);
  assert.notEqual(next.predictionSha256, first.predictionSha256);
  assert.deepEqual(replayBaseline(newPin, train, evaluation, corrected, next), next);
});

test('adapter checkpoint round trip and matched full-tune comparison', () => {
  const base = { revision: 'base-1', tensors: [{ value: 0, trainable: false }, { value: 3, trainable: false }] };
  const plan = { task: 'tiles', split: 'split-1', budget: 4, baseRevision: base.revision, adapterSlots: [0], prompts: [
    { index: 0, expected: 2, family: 'task' }, { index: 1, expected: 3, family: 'retention' },
  ] };
  const arm = (kind, weights) => {
    const { task, split, budget } = plan;
    const parent = digest(base);
    return { parent, task, split, budget, weights, checkpoint: digest([kind, parent, task, split, budget, weights]) };
  };
  const full = arm('full', [2, 1]);
  const delta = arm('adapter', [2, 0]);
  const adapter = { ...delta, reloadRevision: base.revision,
    serialized: JSON.stringify({ checkpoint: delta.checkpoint, base: delta.parent, deltas: delta.weights }) };
  const trainable = structuredClone(base);
  trainable.tensors[1].trainable = true;
  assert.throws(() => compareAdapter(plan, trainable, full, adapter), /trainable/);
  assert.throws(() => compareAdapter(plan, base, full, { ...adapter, reloadRevision: 'base-2' }), /base revision/);
  assert.throws(() => compareAdapter(plan, base, { ...full, budget: 5 }, adapter), /budget/);
  assert.throws(() => compareAdapter(plan, base, { ...full, checkpoint: adapter.checkpoint }, adapter), /checkpoint lineage/);
  assert.throws(() => compareAdapter(plan, base, full, { ...adapter, serialized: '{}' }), /reload mismatch/);
  assert.deepEqual(compareAdapter(plan, base, full, adapter), {
    full: { predictions: [2, 1], quality: 1, retention: 0, compute: 8 },
    adapter: { predictions: [2, 3], quality: 1, retention: 1, compute: 4 },
    checkpoints: [full.checkpoint, adapter.checkpoint], baseSha256: digest(base),
  });
});

test('known positives cannot be hard negatives; fixed holdout compares two rankings', () => {
  const positive = { query: 'train-q', doc: 'tile-1', term: 'blue', docTerm: 'azure', label: 'positive', origin: 'authored-label' };
  const negative = { query: 'train-q', doc: 'tile-2', term: 'blue', docTerm: 'blue', label: 'hard-negative', origin: 'lexical-candidate' };
  const heldOut = [{ query: 'eval-q', term: 'blue', candidates: [{ id: 'a', term: 'blue' }, { id: 'b', term: 'azure' }] }];
  const plan = { task: 'query-document', objective: 'positive-over-hard-negative', positives: [positive], candidates: structuredClone(heldOut) };
  assert.throws(() => retrievalAudit([{ ...positive, label: 'hard-negative' }, negative], plan, heldOut), /known positives/);
  assert.throws(() => retrievalAudit([positive, { ...negative, origin: '' }], plan, heldOut), /provenance/);
  assert.throws(() => retrievalAudit([positive, negative], plan, [{ ...heldOut[0], candidates: [] }]), /candidate set/);
  assert.deepEqual(retrievalAudit([positive, negative], plan, heldOut), [{ query: 'eval-q',
    candidateSha256: digest(heldOut[0].candidates), lexical: ['a', 'b'], learned: ['b', 'a'] }]);
});

test('rollouts retain revisions, exclude stale samples and keep variant metrics separate', () => {
  const row = (id, policy, window, output, reward) => ({ id, policy, window, output, reward, generator: 'toy-generator-1', rewardRevision: 'reward-1' });
  const stale = row('old', 1, 'after', 'stale', 100);
  const p2 = row('recent', 2, 'after', 'square', 2);
  const rows = [stale, p2, row('current', 3, 'after', 'square', 4), row('b1', 2, 'before', 'circle', 0), row('b2', 2, 'before', 'triangle', 2)];
  const plan = { update: 3, maxLag: 1, diversityFloor: 0.75 };
  const records = rolloutAudit(plan, [{ variant: 'PPO', rewardRevision: 'reward-1', rows }, { variant: 'GRPO', rows: [] }]);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0].issues, ['missing value-model lineage']);
  assert.deepEqual(records[1].issues, ['missing grouping lineage', 'missing reward lineage']);
  assert.deepEqual(records[0].retained, rows.slice(1));
  assert.deepEqual(records[0].excluded, [{ ...stale, reason: 'outside policy lag' }]);
  assert.deepEqual(records[0].before, { count: 2, reward: 1, diversity: 1 });
  assert.deepEqual(records[0].after, { count: 2, reward: 3, diversity: 0.5 });
  assert.equal(records[0].diversityWarning, true);
  assert.equal(records[1].after, null);
  assert.equal(Object.hasOwn(records, 'pooled'), false);
  const valid = rolloutAudit(plan, [{ variant: 'PPO', valueModel: 'value-1', rewardRevision: 'reward-1', rows },
    { variant: 'GRPO', grouping: 'group-by-question', rewardRevision: 'reward-1', rows: [p2] }]);
  assert.deepEqual(valid.map(record => record.issues), [[], []]);
  assert.deepEqual(valid.map(record => record.after.reward), [3, 2]);
});

test('keep ambiguous pairs on hold; reject stage lineage before scoring formatting', () => {
  const pairs = [{ id: 'tie', first: 'circle', second: 'square', votes: [1, 1] }];
  const frozen = { parent: 'checkpoint-1', policy: 'policy-1' };
  const baseline = { answer: 'square' };
  const candidate = { parent: frozen.parent, rolloutPolicy: frozen.policy, loss: 1, answer: '## circle' };
  const run = input => auditPreference(pairs, 'square', baseline, input, frozen);
  for (const [patch, error] of [[{ parent: 'checkpoint-0' }, 'wrong parent'], [{ rolloutPolicy: 'policy-0' }, 'wrong rollout policy']]) {
    const blocked = run({ ...candidate, ...patch });
    assert.deepEqual(blocked.dispositions, [{ id: 'tie', disposition: 'hold-tie' }]);
    assert.deepEqual(blocked.issues, [error]);
    assert.equal(Object.hasOwn(blocked, 'after'), false);
  }
  const valid = run(candidate);
  assert.deepEqual(valid.before, { reward: 0, correct: true });
  assert.deepEqual(valid.after, { reward: 2, correct: false });
  assert.equal(valid.improved, false);
});

const condition = { accumulation: 2, device: 'toy-cpu', precision: 'number', strategy: 'serial', split: 'tiles-v1' };
const start = { weight: 2, optimizer: { momentum: 0 }, schedule: { step: 0, lr: null }, grad: 0, parent: 'genesis' };

test('resume exact state; reject lost optimizer, stale gradients and changed conditions', () => {
  const first = trainStep(condition, start, 4);
  const second = trainStep(condition, first, 2);
  const checkpoint = stateCheckpoint(condition, first);
  const restored = restoreState(JSON.parse(JSON.stringify(checkpoint)), condition, checkpoint.sha256);
  const resumed = trainStep(condition, restored, 2);
  assert.deepEqual(resumed, { weight: 1.25, optimizer: { momentum: 2 }, schedule: { step: 2, lr: 0.125 }, grad: 0, parent: checkpoint.sha256 });
  assert.deepEqual(stateCheckpoint(condition, resumed), stateCheckpoint(condition, second));
  assert.throws(() => restoreState(checkpoint, { ...condition, accumulation: 1 }, checkpoint.sha256), /changed continuation/);
  const { optimizer, ...missing } = first;
  const omitted = stateCheckpoint(condition, missing);
  assert.throws(() => restoreState(omitted, condition, omitted.sha256), /optimizer state/);
  assert.throws(() => restoreState(omitted, condition, checkpoint.sha256), /checkpoint lineage/);
  const stale = stateCheckpoint(condition, { ...first, grad: 4 });
  assert.throws(() => restoreState(stale, condition, stale.sha256), /stale gradient/);
  assert.throws(() => trainStep(condition, { ...first, grad: 4 }, 2), /stale gradient/);
  assert.throws(() => trainStep(condition, start, Infinity), /nonfinite update/);
});

test('mode and device guard validation, and test data cannot select a checkpoint', () => {
  const first = trainStep(condition, start, 4);
  const second = trainStep(condition, first, 2);
  const val = { mode: 'eval', device: 'toy-cpu', split: 'validation', target: 1.5 };
  assert.equal(validateState(condition, first, val), 1.5);
  assert.throws(() => chooseCheckpoint(condition, [first, second], { ...val, mode: 'train' }), /train-mode validation/);
  assert.throws(() => validateState(condition, first, { ...val, device: 'toy-other' }), /inconsistent device/);
  assert.throws(() => chooseCheckpoint(condition, [first, second], { ...val, split: 'test', target: 1.25 }), /requires validation split/);
  const best = chooseCheckpoint(condition, [first, second], val);
  assert.deepEqual(best, { checkpoint: stateCheckpoint(condition, first), error: 0 });
  const receipt = JSON.parse(best.checkpoint.payload);
  assert.deepEqual(receipt.condition, condition);
  assert.deepEqual(receipt.state.schedule, { step: 1, lr: 0.25 });
  assert.equal(validateState(condition, receipt.state, { ...val, split: 'test', target: 1.25 }), 1.5);
});

test('diagnostic routes distinguish bad features, overfit, bad updates, stuck rate and flat holdout', () => {
  let state = start;
  const steps = [4, 2].map(gradient => (state = trainStep(condition, state, gradient)));
  const trace = { features: [1, 2], updates: steps.map(s => s.weight), lr: steps.map(s => s.schedule.lr), expectedLr: [0.25, 0.125],
    training: steps.map(s => Math.abs(s.weight - 1)), heldOut: steps.map(s => Number(s.weight >= 1)),
    completed: true, validationSplit: 'val-fixed', testSplit: 'test-frozen' };
  assert.deepEqual(trainingDiagnostic({ ...trace, features: [1, NaN], training: [3, Infinity] }), { route: 'input-validation' });
  assert.deepEqual(trainingDiagnostic({ ...trace, heldOut: [2, 4] }), { route: 'regularization-comparison', tuneOn: 'val-fixed', keepFrozen: 'test-frozen' });
  assert.deepEqual(trainingDiagnostic({ ...trace, updates: [2, Infinity] }), { route: 'nonfinite-update' });
  assert.deepEqual(trainingDiagnostic({ ...trace, lr: [0.25, 0.25] }), { route: 'learning-rate-mismatch', observed: [0.25, 0.25] });
  assert.deepEqual(trainingDiagnostic(trace), { route: 'completed-flat', heldOut: [1, 1] });
});

test('expert capacity preserves offered and processed denominators', () => {
  assert.deepEqual(expertAccounting(['a', 'a', 'b', 'a', 'a', 'a', 'b', 'a'], ['a', 'b'], 3, 0.25), {
    loads: [{ id: 'a', offered: 6, processed: 3 }, { id: 'b', offered: 2, processed: 2 }],
    offered: 8, processed: 5, dropped: 3, dropRate: 3 / 8, exceeded: true,
  });
});

test('teacher lineage and matched controls gate student quality and toy inference cost', () => {
  const conditions = { student: 'student-1', budget: 4, split: 'holdout-1', metric: 'exact', inference: 'serial' };
  const plan = { conditions, expected: ['square', 'circle'], teacherRevision: 'fictional-1', targetsSha256: digest(['triangle', 'hexagon']) };
  const control = { conditions, teacherRevision: null, targetsSha256: null, predictions: ['square', 'square'], inferenceOps: 6 };
  const transfer = { ...control, teacherRevision: plan.teacherRevision, targetsSha256: plan.targetsSha256, predictions: ['square', 'circle'] };
  assert.throws(() => compareTransfer(plan, { ...transfer, teacherRevision: null }, control), /unpinned teacher/);
  assert.throws(() => compareTransfer(plan, transfer, { ...control, conditions: { ...conditions, budget: 8 } }), /unmatched student/);
  assert.deepEqual(compareTransfer(plan, transfer, control), {
    transfer: { quality: 1, inferenceOps: 6 }, control: { quality: 0.5, inferenceOps: 6 },
  });
});
