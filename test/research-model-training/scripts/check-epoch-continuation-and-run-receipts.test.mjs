import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyReceipt, initialState, trainEpoch, verifyContinuation,
} from '../../../skills/research-model-training/scripts/check-epoch-continuation-and-run-receipts.mjs';

const run = { trial: 'toy-trial', parent: 'epoch-one', seed: 0, workers: 1, accumulation: 2, trainerMode: 'automatic' };
const first = trainEpoch(run, initialState(run));
const saved = JSON.stringify({ ...first, trial: run.trial, id: run.parent, mesh: [1],
  conditions: { seed: run.seed, workers: run.workers, accumulation: run.accumulation, trainerMode: run.trainerMode } });
const restore = () => JSON.parse(saved);

function dropOptimizer(checkpoint) {
  delete checkpoint.shards[0].momentum;
  return checkpoint;
}

// A single checkpoint is shared by all the continuation cases.
test('restore the seeded epoch boundary exactly; refuse missing state and changed accumulation', () => {
  const correct = verifyContinuation(run, restore());
  assert.equal(correct.exact, true);
  assert.deepEqual(correct.issues, []);
  assert.deepEqual(correct.comparison.resumed, correct.comparison.uninterrupted);
  assert.equal(correct.comparison.resumed.epoch, 2);
  assert.equal(correct.comparison.resumed.updates, 4);
  assert.deepEqual(correct.comparison.resumed.shards, [{ rank: 0, weight: 2.599609375, momentum: -1.9296875 }]);
  const torn = verifyContinuation(run, dropOptimizer(restore()));
  assert.equal(torn.exact, false);
  assert.equal(torn.comparison, null);
  assert.ok(torn.issues.some(issue => issue.includes('optimizer state')));
  const accumulation = verifyContinuation({ ...run, accumulation: 4 }, restore());
  assert.equal(accumulation.exact, false);
  assert.equal(accumulation.comparison, null);
  assert.deepEqual(accumulation.changes, [{ field: 'accumulation', saved: 2, requested: 4 }]);
  const corrupted = restore();
  corrupted.shards[0].weight += 1;
  assert.deepEqual(verifyContinuation(run, corrupted).issues, ['diverged from uninterrupted reference']);
});

test('report resource substitution even when the optimizer state is also missing', () => {
  const proposed = verifyContinuation({ ...run, workers: 2 }, dropOptimizer(restore()));
  assert.equal(proposed.exact, false);
  assert.deepEqual(proposed.changes, [{ field: 'workers', saved: 1, requested: 2 }]);
  assert.ok(proposed.issues.some(issue => issue.includes('optimizer state')));
  assert.equal(proposed.comparison, null);
  assert.equal(verifyContinuation(run, restore()).exact, true);
});

test('a weights-only restart diverges and changed trainer modes are explicit', () => {
  const [savedShard] = restore().shards;
  const reset = initialState(run);
  const weightsOnly = { ...reset, shards: [{ ...reset.shards[0], weight: savedShard.weight }] };
  const falseResume = trainEpoch(run, weightsOnly);
  const { comparison } = verifyContinuation(run, restore());
  assert.equal(falseResume.epoch, 1);
  assert.equal(falseResume.updates, 2);
  assert.notEqual(falseResume.shards[0].weight, comparison.uninterrupted.shards[0].weight);
  const invalid = verifyContinuation(run, { ...restore(), ...weightsOnly });
  assert.equal(invalid.exact, false);
  assert.ok(invalid.issues.includes('invalid epoch, update counter or RNG state'));
  assert.equal(invalid.comparison, null);
  const changedMode = verifyContinuation({ ...run, trainerMode: 'manual' }, restore());
  assert.deepEqual(changedMode.changes, [{ field: 'trainerMode', saved: 'automatic', requested: 'manual' }]);
  assert.equal(changedMode.exact, false);
  assert.equal(changedMode.comparison, null);
});

test('classify supplied dry-run, start and resume receipts without dispatch', () => {
  const expectedParent = { id: 'toy-checkpoint', revision: 'revision-two' };
  const resume = { intent: 'resume', observedMode: 'resume', status: 'complete', expectedParent,
    checkpoint: { ...expectedParent, confirmed: true } };
  for (const [intent, usableOutput] of [['dry-run', false], ['start', true], ['resume', true]]) {
    const record = { intent, observedMode: intent, status: 'complete' };
    const receipt = Object.freeze(intent === 'resume' ? resume : record);
    assert.deepEqual(classifyReceipt(receipt), { mode: intent, observedMode: intent, status: 'complete', usableOutput, issues: [] });
  }
  const wrongRevision = { ...resume, checkpoint: { ...resume.checkpoint, revision: 'revision-one' } };
  assert.deepEqual(classifyReceipt(wrongRevision).issues, ['checkpoint parent mismatch']);
  assert.equal(classifyReceipt(wrongRevision).usableOutput, false);
  for (const [receipt, issue] of [[wrongRevision, 'checkpoint parent mismatch'],
    [{ ...resume, checkpoint: { ...resume.checkpoint, confirmed: false } }, 'unconfirmed checkpoint']]) {
    const timeout = classifyReceipt({ ...receipt, status: 'timeout' });
    assert.deepEqual(timeout.issues, ['timeout', issue]);
    assert.equal(timeout.usableOutput, false);
  }
  assert.equal(classifyReceipt({ ...resume, observedMode: 'start' }).usableOutput, false);
});
