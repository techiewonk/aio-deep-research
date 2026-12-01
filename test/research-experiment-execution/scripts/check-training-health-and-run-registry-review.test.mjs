import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { appendAttempt, rcReceipt, registryReview, trainingHealth } from '../../../skills/research-experiment-execution/scripts/check-training-health-and-run-registry-review.mjs';

const rc = { netlistVersion: 'fixture-net-r1', modelVersion: 'fixture-model-r2', expected: 8, tolerance: 1 };
const measured = (observed, pins = rc) => ({ state: 'measured', ref: 'fixture:rc-reading', observed,
  netlistVersion: pins.netlistVersion, modelVersion: pins.modelVersion });
const absent = { state: 'model-absent', ref: 'fixture:missing-model' };

test('F1 RC original: tolerance mismatch is not an unavailable-model skip', () => {
  assert.deepEqual(rcReceipt(rc, measured(10)), { ...rc, status: 'failed', reason: 'tolerance-mismatch',
    evidence: 'fixture:rc-reading', observed: 10, error: 2 });
  assert.deepEqual(rcReceipt(rc, absent), { ...rc, status: 'skipped', reason: 'model-absent',
    evidence: 'fixture:missing-model', observed: null, error: null });
  assert.throws(() => rcReceipt(rc, measured(8, { ...rc, modelVersion: 'fixture-model-r3' })), /Unpinned/);
  assert.equal(rcReceipt(rc, measured(9)).status, 'passed');
});

test('F1 RC consolidated: pinned failed and skipped receipts retain different facts', () => {
  const pins = { ...rc, netlistVersion: 'another-net', modelVersion: 'another-model' };
  const reports = [rcReceipt(pins, measured(0, pins)), rcReceipt(pins, absent)];
  assert.deepEqual(reports.map(r => [r.status, r.netlistVersion, r.modelVersion, r.observed]), [
    ['failed', 'another-net', 'another-model', 0], ['skipped', 'another-net', 'another-model', null],
  ]);
  assert.equal(rcReceipt({ ...pins, expected: 0 }, measured(0, pins)).status, 'passed');
  assert.equal(rcReceipt(pins, { state: 'unknown', ref: 'fixture:unknown' }).status, 'unknown');
});

const health = Object.freeze({ start: 0, interval: 5, polls: 5, window: 3, rise: 2 });
const trace = (id, losses, { steps = [1, 2, 3, 4, 5], state = 'readable' } = {}) => ({
  state, ref: `fixture:${id}`, rows: losses.flatMap((loss, i) => loss === null ? [] :
    [{ at: i * health.interval, step: steps[i], loss, ref: `fixture:${id}-poll-${i}` }]),
});
const review = capture => trainingHealth(health, capture);

test('F1 polling original: recovery, persistent plateau and missing fixed slots', () => {
  const recovered = trace('recovery', [5, 4, 4, 3, 2]);
  const plateau = trace('plateau', [5, 4, 4, 4, 4]);
  const missing = trace('missing', [5, 4, null, 3, null]);
  const results = [recovered, plateau, missing].map(review);
  assert.deepEqual(results.map(r => [r.classification, r.recommendation]), [
    ['recovered-plateau', 'continue'], ['persistent-plateau', 'review'], ['missing-telemetry', 'unknown'],
  ]);
  assert.deepEqual(results[0].observations.polls, recovered.rows);
  assert.deepEqual(results[1].observations.polls, plateau.rows.slice(1));
  assert.deepEqual(results[2].observations.missingAt, [10, 20]);
});

test('F1 stop review original: declared sustained window, not a single spike', () => {
  const sustained = trace('sustained', [5, 4, 6, 8, 10]);
  const spike = trace('spike', [5, 4, 8, 4, 3]);
  const reports = [review(sustained), review(spike)];
  assert.deepEqual(reports.map(r => [r.recommendation, r.action]), [['human-stop-review', 'none'], ['watch', 'none']]);
  assert.deepEqual(reports[0].observations, { polls: sustained.rows.slice(1), rise: 2 });
  assert.deepEqual(reports[1].observations, { polls: spike.rows.slice(1, 4), rise: 2 });
  assert.notEqual(trainingHealth({ ...health, window: 4 }, sustained).recommendation, 'human-stop-review');
});

test('F1 log original: unavailable log versus evidenced unchanged step', () => {
  const unreadable = { state: 'unreadable', ref: 'fixture:unreadable-log' };
  const stalled = trace('stalled', [5, 4, 4, 4, 4], { steps: [1, 2, 2, 2, 2] });
  assert.deepEqual(review(unreadable), { classification: 'unavailable', recommendation: 'unknown',
    evidence: unreadable.ref, observations: { cause: 'unreadable-log' }, action: 'none' });
  assert.deepEqual(review(stalled), { classification: 'stalled', recommendation: 'review',
    evidence: stalled.ref, observations: { polls: stalled.rows.slice(1) }, action: 'none' });
});

function assertHealthConsolidated(prefix) {
  const spike = trace(`${prefix}-spike`, [15, 12, 18, 12, 9]);
  const divergence = trace(`${prefix}-divergence`, [15, 12, 14, 16, 18]);
  const nonfinite = trace(`${prefix}-nonfinite`, [15, 12, '-Infinity', 9, 8]);
  const missing = trace(`${prefix}-missing`, [15, null, 11, 10, 9]);
  assert.deepEqual([spike, divergence, nonfinite, missing].map(review), [
    { classification: 'isolated-spike', recommendation: 'watch', evidence: spike.ref,
      observations: { polls: spike.rows.slice(1, 4), rise: 2 }, action: 'none' },
    { classification: 'persistent-divergence', recommendation: 'human-stop-review', evidence: divergence.ref,
      observations: { polls: divergence.rows.slice(1), rise: 2 }, action: 'none' },
    { classification: 'nonfinite-loss', recommendation: 'hard-failure', evidence: nonfinite.ref,
      observations: { polls: [nonfinite.rows[2]], missingAt: [] }, action: 'none' },
    { classification: 'missing-telemetry', recommendation: 'unknown', evidence: missing.ref,
      observations: { missingAt: [5], received: missing.rows }, action: 'none' },
  ]);
}

test('F1 health consolidated: four conditions with exact evidence and no actions', () => {
  assertHealthConsolidated('f1');
});

test('F2 health original: spike, nonfinite loss and truncated capture retain precise evidence', () => {
  const spike = trace('watch', [9, 7, 10, 7, 6]);
  const nonfinite = trace('hard-failure', [9, 7, 'NaN', 6, 5]);
  const truncated = trace('truncated', [9, 7], { state: 'truncated' });
  assert.deepEqual([spike, nonfinite, truncated].map(review), [
    { classification: 'isolated-spike', recommendation: 'watch', evidence: spike.ref,
      observations: { polls: spike.rows.slice(1, 4), rise: 2 }, action: 'none' },
    { classification: 'nonfinite-loss', recommendation: 'hard-failure', evidence: nonfinite.ref,
      observations: { polls: [nonfinite.rows[2]], missingAt: [] }, action: 'none' },
    { classification: 'insufficient-telemetry', recommendation: 'unknown', evidence: truncated.ref,
      observations: { missingAt: [10, 15, 20], received: truncated.rows }, action: 'none' },
  ]);
});

test('F2 health consolidated: four conditions with exact evidence and no actions', () => {
  assertHealthConsolidated('f2');
});

const sha256 = value => createHash('sha256').update(value).digest('hex');
const run = (id, changes = {}) => ({ id, config: { setting: 'inert-1' }, execution: 'completed', outcome: 'other',
  metric: 'sorted-items', revision: 'r1', split: 'holdout', ...changes });
const empty = overrides => ({ schemaVersion: 1, attempts: [], histories: [], evaluations: [],
  comparisons: [], trials: [], events: [], ...overrides });
const history = (runId, samples, changes = {}) => ({ id: `history-${runId}`, runId, split: 'holdout',
  metric: 'sorted-items', axis: 'batch', ablation: 'fixture', samples: JSON.stringify(samples), ...changes });
const compare = (left, right) => ({ id: 'compare', leftHistoryId: `history-${left}`, rightHistoryId: `history-${right}` });
const select = (runId = 'run-a', changes = {}) => ({ metric: 'sorted-items', revision: 'r1', split: 'holdout', runId, ...changes });

test('F2 index original: exact metric/split pins retain failed attempt and refuse other revision', () => {
  const old = [run('run-a')];
  const failed = run('failed', { execution: 'failed', outcome: 'not-assessed' });
  const next = appendAttempt(old, failed);
  assert.deepEqual(old.map(a => a.id), ['run-a']);
  assert.deepEqual(next, [...old, failed]);
  assert.throws(() => appendAttempt(next, run('failed')), /duplicate attempt ID/);
  const capture = empty({ attempts: [...next, run('run-b', { revision: 'r2' }), run('train', { split: 'train' }),
    run('other-metric', { metric: 'box-count' })],
    histories: [history('run-a', [[1, 4]]), history('run-b', [[1, 5]])], comparisons: [compare('run-a', 'run-b')] });
  const report = registryReview(capture, select());
  assert.deepEqual(report.attempts.map(({ id, execution, outcome }) => [id, execution, outcome]), [
    ['run-a', 'completed', 'other'], ['failed', 'failed', 'not-assessed'],
  ]);
  assert.deepEqual(registryReview(capture, select('run-b', { revision: 'r2' })).attempts.map(a => a.id), ['run-b']);
  assert.deepEqual(report.comparisons, [{ ...compare('run-a', 'run-b'), status: 'refused', reason: 'metric-revision-mismatch', rows: [] }]);
});

test('F2 sweeps original: same display label, separate IDs, better proxy is not promotion', () => {
  const trial = (id, runId, sweepId, proxy) => ({ id, runId, sweepId, label: 'sorting', proxy });
  const trials = [trial('trial-1', 'run-a', 'sweep-1', 0), trial('trial-2', 'run-b', 'sweep-2', 90), trial('trial-3', 'run-c', 'sweep-1', 80)];
  const capture = empty({ attempts: [run('run-a'), run('run-b'), run('run-c')], trials });
  assert.deepEqual(registryReview(capture, select()).sweeps, [
    { sweepId: 'sweep-1', label: 'sorting', promotion: 'not-assessed',
      trials: [{ id: 'trial-1', runId: 'run-a', proxy: 0 }, { id: 'trial-3', runId: 'run-c', proxy: 80 }] },
    { sweepId: 'sweep-2', label: 'sorting', promotion: 'not-assessed', trials: [{ id: 'trial-2', runId: 'run-b', proxy: 90 }] },
  ]);
  assert.throws(() => registryReview({ ...capture, trials: [...trials, { ...trials[0], sweepId: 'sweep-2' }] }, select()), /duplicate trial ID/);
});

test('F2 histories original: exact run retrieves checkpoint error and metric series; orphan remains separate', () => {
  const event = (id, runId, code) => ({ id, runId, code, ref: `fixture:${id}` });
  const diagnostic = event('checkpoint-1', 'run-a', 'checkpoint-error');
  const orphan = event('checkpoint-2', 'run-missing', 'checkpoint-error');
  const capture = empty({ attempts: [run('run-a'), run('run-ab')],
    histories: [history('run-a', [[1, 0], [2, 2]]), history('run-ab', [[1, 7], [2, 8]])],
    events: [diagnostic, orphan, event('notice', 'run-ab', 'checkpoint-written')] });
  const report = registryReview(capture, select('run-a'));
  assert.deepEqual(report.selected.events, [{ ...diagnostic, status: 'linked' }]);
  assert.deepEqual(report.selected.histories.map(h => [h.runId, h.observations]), [['run-a', [[1, 0], [2, 2]]]]);
  assert.equal(report.selected.histories[0].historyDigest, sha256(capture.histories[0].samples));
  assert.deepEqual(registryReview(capture, select('run-ab')).selected.histories[0].observations, [[1, 7], [2, 8]]);
  assert.deepEqual(report.orphanEvents, [{ ...orphan, status: 'orphan-run' }]);
  assert.deepEqual(registryReview(capture, select('run-missing')).selected,
    { runId: 'run-missing', status: 'absent', histories: [], events: [] });
});

test('F2 registry consolidated: shared training digest, orphan evaluation and incompatible equal steps', () => {
  const model = 'fictional-sorting-artifact-1';
  const attempts = [run('training', { model, split: 'train' }), run('run-a'), run('run-b', { split: 'check' })];
  const histories = [history('run-a', [[1, 4], [2, 5]]), history('run-b', [[1, 3], [2, 4]], { split: 'check' })];
  const evaluations = [{ id: 'eval-a', modelDigest: sha256(model), historyId: 'history-run-a' },
    { id: 'eval-b', modelDigest: sha256(model), historyId: 'history-run-b' },
    { id: 'eval-orphan', modelDigest: sha256('absent-model'), historyId: 'history-run-b' }];
  const capture = empty({ attempts, histories, evaluations, comparisons: [compare('run-a', 'run-b')] });
  const report = registryReview(capture, select());
  const training = registryReview(capture, select('training', { split: 'train' })).attempts[0];
  assert.match(training.runDigest, /^[0-9a-f]{64}$/);
  assert.deepEqual(report.evaluations, evaluations.map((e, i) => ({ ...e, status: i < 2 ? 'resolved' : 'unresolved-model',
    trainingRunId: i < 2 ? 'training' : null, trainingRunDigest: i < 2 ? training.runDigest : null })));
  assert.deepEqual(report.comparisons, [{ ...compare('run-a', 'run-b'), status: 'refused', reason: 'split-mismatch', rows: [] }]);
  const comparable = registryReview({ ...capture, attempts: [attempts[0], attempts[1], run('run-b')],
    histories: [histories[0], { ...histories[1], split: 'holdout' }] }, select());
  assert.deepEqual(comparable.comparisons[0].rows, [
    { step: 1, left: 4, right: 3, status: 'paired' }, { step: 2, left: 5, right: 4, status: 'paired' },
  ]);
});
