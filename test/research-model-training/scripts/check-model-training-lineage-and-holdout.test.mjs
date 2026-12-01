import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  preflight, nextUpdate, recoveryMetrics, throughputCondition,
  fitTransform, tuneFolds, baselineReceipt, checkReuse, assignmentStability,
  saveTable, loadTable, promptScores, compareScores, sampleToken,
  preference, compareFormatting,
} from '../../../skills/research-model-training/scripts/check-model-training-lineage-and-holdout.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('recovery: independent uninterrupted update, failed rank, replay, topology and offload', () => {
  const run = { trial: 'trial-a', parent: 'step-a', mesh: [2, 1], devices: 2, hostBudget: 8, cpuOffload: 4, interconnect: 'route-a' };
  const initial = [{ rank: 0, weight: 4, momentum: 0 }, { rank: 1, weight: 8, momentum: 0 }];
  const state = nextUpdate(initial, [2, -2]);
  const checkpoint = JSON.parse(JSON.stringify({ trial: run.trial, id: run.parent, mesh: run.mesh, shards: [...state].reverse() }));
  const uninterrupted = nextUpdate(state, [1, -1]);
  assert.deepEqual(uninterrupted, [{ rank: 0, weight: 3, momentum: 2 }, { rank: 1, weight: 9, momentum: -2 }]);
  assert.deepEqual(nextUpdate(preflight(run, checkpoint), [1, -1]), uninterrupted);
  assert.throws(() => preflight(run, { ...checkpoint, id: 'older' }), /incompatible parent/);
  assert.throws(() => preflight({ ...run, mesh: [1, 2] }, checkpoint), /incompatible parent/);
  assert.throws(() => preflight(run, { ...checkpoint, shards: [{ ...state[0], momentum: null }, state[1]] }), /optimizer state/);
  const [first, failed] = [[3, 4], [5, null]].map((values, i) => ({ trial: run.trial, step: i + 1, values }));
  assert.deepEqual(recoveryMetrics(run, [first, failed, first]), [
    { ...first, missingRanks: [] }, { ...failed, missingRanks: [1] },
  ]);
  assert.throws(() => recoveryMetrics(run, [first, { ...first, values: [3, 9] }]), /conflicting replay/);
  const four = { ...run, mesh: [2, 2], devices: 4 };
  const complete = { ...checkpoint, mesh: four.mesh, shards: Array.from({ length: 4 }, (_, rank) => ({ rank, weight: rank, momentum: 0 })) };
  assert.throws(() => preflight({ ...four, cpuOffload: 9 }, complete), /offload/);
  assert.throws(() => preflight(four, { ...complete, shards: complete.shards.slice(0, -1) }), /missing or duplicate shard/);
  assert.throws(() => preflight({ ...four, mesh: [3, 2] }, complete), /impossible mesh/);
  const differentRoute = { ...four, interconnect: 'route-b' };
  assert.deepEqual(preflight(four, complete), preflight(differentRoute, complete));
  const rateRecords = [four, differentRoute].map(r => ({ mockRate: 20, condition: throughputCondition(r) }));
  assert.notEqual(rateRecords[0].condition, rateRecords[1].condition);
});

const row = (id, group, value, category, label) => ({ id, group, value, category, label });
const a = [row('a1', 'a', 0, 'red', 0), row('a2', 'a', 2, 'red', 1), row('a3', 'a', null, 'red', 0)];
const b = [row('b1', 'b', 8, 'blue', 0), row('b2', 'b', 10, 'blue', 1), row('b3', 'b', null, 'blue', 0)];
const development = [...a, ...b];
const holdout = [row('h1', 'h', 4, 'gold', 0), row('h2', 'h', 12, 'gold', 1)];

test('fold-local encoder, scaler and imputation; holdout separate from tuning and clustering', () => {
  const folds = [{ training: a, validation: b }, { training: b, validation: a }];
  assert.throws(() => tuneFolds(development, [{ ...folds[0], fit: fitTransform([...development, ...holdout]) }, folds[1]], [0, 1]), /nonlocal fit/);
  const holdoutInFold = [{ ...folds[0], validation: [...b.slice(0, -1), holdout[0]] }, folds[1]];
  assert.throws(() => tuneFolds(development, holdoutInFold, [0, 1]), /outside development/);
  const tuning = tuneFolds(development, folds, [0, 1]);
  assert.deepEqual(tuning.folds, [
    { fitIds: ['a1', 'a2', 'a3'], impute: 1, offset: 1, scale: 1, vocabulary: ['red'] },
    { fitIds: ['b1', 'b2', 'b3'], impute: 9, offset: 9, scale: 1, vocabulary: ['blue'] },
  ]);
  assert.equal(tuning.selected, 1);
  assert.equal(Object.hasOwn(tuning, 'finalHoldout'), false);
  const final = baselineReceipt(development, holdout, { config: { center: true }, threshold: tuning.selected });
  assert.deepEqual(final.finalHoldout, { evaluations: 1, score: 1, fallbackScore: 0.5 });
  assert.equal(assignmentStability([1, 1, 2], [9, 9, 8]), 1);
  assert.equal(assignmentStability([1, 1, 2], [1, 2, 2]), 1 / 3);
});

test('baseline lineage: split rejection, stale configuration, and exact rebuilt prediction digest', () => {
  const plan = { config: { center: true }, threshold: 0 };
  assert.throws(() => baselineReceipt(development, [{ ...holdout[0], group: 'a' }, holdout[1]], plan), /cross-split group/);
  const receipt = baselineReceipt(development, holdout, plan);
  checkReuse(receipt, development, holdout, plan);
  assert.deepEqual(baselineReceipt(development, holdout, plan), receipt);
  assert.equal(receipt.status, 'fixture-complete');
  assert.equal(receipt.predictionSha256, hash([{ id: 'h1', label: 0 }, { id: 'h2', label: 1 }]));
  const changed = { ...plan, config: { center: false } };
  assert.throws(() => checkReuse(receipt, development, holdout, changed), /stale receipt/);
  const rebuilt = baselineReceipt(development, holdout, changed);
  assert.notEqual(rebuilt.featureSha256, receipt.featureSha256);
  assert.equal(rebuilt.ruleSha256, receipt.ruleSha256);
  assert.equal(rebuilt.predictionSha256, hash([{ id: 'h1', label: 1 }, { id: 'h2', label: 1 }]));
  assert.deepEqual(rebuilt.finalHoldout, { evaluations: 1, score: 0.5, fallbackScore: 0.5 });
});

test('symbolic decoder reload: split and tokenizer binding, tolerance and seeded token', () => {
  const training = [['a', 'b']], holdout = [['b', 'b']], vocabulary = ['a', 'b'];
  const prompt = ['a', 'b'], split = [training, holdout];
  const state = { training, holdout, vocabulary, mask: 'last', table: [[0, 2], [2, 0]] };
  assert.throws(() => saveTable({ ...state, holdout: [['a', 'b']] }), /sequence overlap/);
  const saved = saveTable(state);
  assert.throws(() => loadTable(saved, ['b', 'a'], split), /tokenizer mismatch/);
  assert.throws(() => loadTable(saved, vocabulary, [holdout, training]), /split mismatch/);
  const reloaded = loadTable(saved, vocabulary, split);
  const fresh = promptScores(state, prompt), restored = promptScores(reloaded, prompt);
  assert.deepEqual(restored, [2, 0]);
  assert.equal(compareScores(fresh, restored, 1e-6), true);
  assert.equal(compareScores(fresh, [2 + 0.5e-6, 0], 1e-6), true);
  assert.equal(compareScores(fresh, [2.01, 0], 1e-6), false);
  assert.equal(sampleToken(reloaded, prompt, 11), 'a');
  assert.equal(sampleToken(reloaded, prompt, 11), sampleToken(state, prompt, 11));
  const alternate = loadTable(saveTable({ ...state, mask: 'first' }), vocabulary, split);
  assert.deepEqual({ ...alternate, mask: 'last' }, reloaded);
  assert.notEqual(alternate.mask, reloaded.mask);
  assert.equal(compareScores(fresh, promptScores(alternate, prompt), 1e-6), false);
});

test('preference handoff: reject bad pairs and stale inputs; compare only frozen held-out scores', () => {
  const train = [{ id: 'p1', group: 'group-a', chosen: 'red box', rejected: 'blue box' }];
  const held = [{ id: 'p2', group: 'group-b', chosen: 'round box', rejected: 'square box' },
    { id: 'p3', group: 'group-c', chosen: 'small box', rejected: 'large box' }];
  const splitSha256 = hash([train, held]);
  const baseline = { id: 'base', parent: 'supervised', splitSha256, objective: 'rule-a', perRank: 2, accumulation: 2, ranks: 1,
    scores: [{ id: 'p2', chosen: 2, rejected: 1 }, { id: 'p3', chosen: 0, rejected: 1 }] };
  const frozen = { splitSha256, parent: baseline.parent, baseline: baseline.id, baselineScoresSha256: hash(baseline.scores) };
  const candidate = { ...baseline, id: 'candidate', objective: 'rule-b', ranks: 2, accumulation: 3,
    scores: [...baseline.scores.slice(0, 1), { id: 'p3', chosen: 2, rejected: 1 }] };
  assert.throws(() => preference([{ ...train[0], chosen: train[0].rejected }], held, frozen, baseline, candidate), /identical/);
  assert.throws(() => preference(train, [{ ...held[0], group: train[0].group }, held[1]], frozen, baseline, candidate), /cross-split group/);
  assert.throws(() => preference(train, held, frozen, baseline, { ...candidate, parent: 'wrong' }), /stale checkpoint/);
  assert.throws(() => preference(train, held, frozen, { ...baseline, scores: candidate.scores }, candidate), /changed split or baseline/);
  assert.deepEqual(preference(train, held, frozen, baseline, candidate),
    { baseline: 0.5, candidate: 1, effectiveBatch: [4, 12], objectiveChanged: true, confounded: true });
  assert.equal(preference(train, held, frozen, baseline, { ...candidate, accumulation: 1 }).confounded, false);
});

test('format reward and throughput cannot replace correct task outcomes or valid lineage', () => {
  const frozen = { parent: 'checkpoint-a', policy: 'policy-a' };
  const baseline = { answer: 'oak #' };
  const candidate = { ...frozen, rolloutPolicy: frozen.policy, loss: 0.5, answer: 'elm ####', throughput: 42 };
  assert.deepEqual(compareFormatting('oak', baseline, { ...candidate, parent: 'old', rolloutPolicy: 'old', loss: Infinity }, frozen),
    { issues: ['wrong parent', 'wrong rollout policy', 'nonfinite loss'], throughput: 42, improved: false });
  assert.deepEqual(compareFormatting('oak', baseline, candidate, frozen),
    { issues: [], throughput: 42, before: { reward: 1, correct: true }, after: { reward: 4, correct: false }, improved: false });
});
