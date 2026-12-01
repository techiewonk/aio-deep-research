import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { replayRegistry } from '../../../skills/research-experiment-execution/scripts/check-local-multi-run-registry.mjs';
import * as legacy from '../../../skills/research-experiment-execution/scripts/check-local-multi-run-registry.mjs';

const bundle = new URL('../../../skills/research-experiment-execution/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-local-multi-run-registry.mjs', bundle));
const legacyChecker = fileURLToPath(new URL('scripts/check-local-multi-run-registry.mjs', bundle));
const source = readFileSync(new URL('assets/local-multi-run-registry.md', bundle), 'utf8').replaceAll('\r\n', '\n');
const blocks = [...source.matchAll(/^```json registry-capture\n([\s\S]*?)\n```$/gm)];
assert.equal(blocks.length, 1);
const raw = blocks[0][1];
const fixture = () => JSON.parse(raw);
const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');

const originalHistories = [
  '92675763633f0811473e9955d02076970eff45afca9bfce7e38fad824c72a4ee',
  'cbf07d0c3c6836054d98001977f9037d4b90b55e4ba4eae9b61dc3ac9e69c93b',
];

function checkRefusal(row) {
  assert.deepEqual(row, { id: 'cross-split', leftHistoryId: 'v2-training', rightHistoryId: 'v2-validation',
    status: 'refused', reason: 'split-mismatch', rows: [] });
}

function checkLineage(result) {
  const training = result.runs.find(row => row.id === 'sort-v2');
  const { configChanged, runDigest, ...runRecord } = training;
  assert.equal(runDigest, sha256(JSON.stringify(runRecord)));
  assert.equal(training.modelDigest, sha256('toy-sort-stable-v2'));
  assert.deepEqual(result.evaluations.map(row => [row.id, row.modelDigest, row.status, row.trainingRunId, row.trainingRunDigest]), [
    ['eval-validation', training.modelDigest, 'resolved', training.id, runDigest],
    ['eval-training', training.modelDigest, 'resolved', training.id, runDigest],
    ['eval-orphan', sha256('toy-sort-detached'), 'unresolved-model', null, null],
  ]);
  assert.equal(result.evaluations[2].historyId, 'v2-batch-axis');
  assert.equal(result.histories.find(row => row.id === 'v2-batch-axis').runId, training.id);
}

test('04ab original: failure, null and changed rerun remain distinct; decision and split refusal are exact', () => {
  const capture = fixture();
  const result = replayRegistry(capture);
  const [failed, accepted, rerun] = result.runs;
  assert.deepEqual(result.runs.map(row => [row.id, row.execution, row.outcome, row.rerunOf, row.configChanged]), [
    ['sort-failed', 'failed', 'not-assessed', null, null],
    ['sort-v1', 'completed', 'null', 'sort-failed', false],
    ['sort-v2', 'completed', 'other', 'sort-v1', true],
  ]);
  assert.equal(failed.configDigest, accepted.configDigest);
  assert.notEqual(accepted.configDigest, rerun.configDigest);
  assert.equal(new Set(result.runs.map(row => row.runDigest)).size, 3);
  assert.deepEqual(result.decisions, [{ id: 'accept-width', acceptedRunId: accepted.id, acceptedRunDigest: accepted.runDigest }]);
  checkRefusal(result.comparisons.find(row => row.id === 'cross-split'));
  assert.deepEqual(capture, fixture(), 'Registry should not modify captured records');
});

test('515b original: validation ablation export preserves original history digests and excludes an incompatible axis', () => {
  const result = replayRegistry(fixture());
  const [review] = result.exports;
  assert.deepEqual([review.ablation, review.split, review.axis], ['sort-width', 'validation', 'pass']);
  assert.deepEqual(review.included.map(row => [row.historyId, row.runId, row.historyDigest, row.observations]), [
    ['v1-validation', 'sort-v1', originalHistories[0], [[1, 6], [2, 0]]],
    ['v2-validation', 'sort-v2', originalHistories[1], [[1, 4]]],
  ]);
  assert.deepEqual(result.histories.slice(0, 2).map(row => row.historyDigest), originalHistories);
  assert.deepEqual(review.excluded, [
    { historyId: 'v2-training', reason: 'split-mismatch' },
    { historyId: 'v2-batch-axis', reason: 'axis-mismatch' },
  ]);
  assert.notEqual(sha256(JSON.stringify(review.included[0].observations)), originalHistories[0]);
});

test('5908 original: equal steps stay split-specific and a missing validation value stays missing', () => {
  const result = replayRegistry(fixture());
  const [baseline, validation, training] = result.histories;
  assert.deepEqual([baseline.split, validation.split, training.split], ['validation', 'validation', 'training']);
  assert.deepEqual(validation.observations, [[1, 4]]);
  assert.deepEqual(training.observations, [[1, 3], [2, 2]]);
  const [review, cross] = result.comparisons;
  assert.deepEqual(review, { id: 'validation-only', leftHistoryId: baseline.id, rightHistoryId: validation.id,
    status: 'comparable', split: 'validation', rows: [
      { step: 1, left: 6, right: 4, status: 'paired' },
      { step: 2, left: 0, right: null, status: 'missing-right' },
    ] });
  checkRefusal(cross);
});

test('603e original: two evaluations share exact training provenance and orphan digest stays unresolved', () => {
  checkLineage(replayRegistry(fixture()));
  const duplicate = fixture();
  duplicate.runs[1].model = duplicate.runs[2].model;
  assert.throws(() => replayRegistry(duplicate), /ambiguous training provenance/);
});

test('shared consolidated: resolved evaluations that align in step but differ in split cannot be compared', () => {
  const result = replayRegistry(fixture());
  checkLineage(result);
  const [validationEval, trainingEval] = result.evaluations;
  const [validation, training] = [validationEval, trainingEval].map(evaluation =>
    result.histories.find(history => history.id === evaluation.historyId));
  assert.equal(validation.observations[0][0], training.observations[0][0]);
  assert.notEqual(validation.split, training.split);
  checkRefusal(result.comparisons.find(row => row.leftHistoryId === training.id && row.rightHistoryId === validation.id));
});

test('local CLI returns a complete replay snapshot and fails closed on invalid input', () => {
  assert.deepEqual({ ...legacy }, { replayRegistry });
  for (const script of [checker, legacyChecker]) {
    const run = input => spawnSync(process.execPath, [script], {
      input, encoding: 'utf8', timeout: 5000, maxBuffer: 65536,
    });
    const valid = run(raw);
    assert.ifError(valid.error);
    assert.equal(valid.status, 0, valid.stderr);
    assert.equal(valid.stderr, '');
    assert.equal(valid.stdout, `${JSON.stringify(replayRegistry(fixture()), null, 2)}\n`);

    const invalid = run(JSON.stringify({ ...fixture(), decisions: [{ id: 'guess', acceptedRunId: 'sort-failed' }] }));
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /completed accepted run/);
  }
});
