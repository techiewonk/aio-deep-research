import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSequence } from '../../skills/research-algorithm-benchmarking/scripts/check-ablation-planning-and-attempt-budget.mjs';
import {
  resourcePreflight, scalingRegime, encodeIndex, compareRetrieval, compressionReport,
  servingTrace, factorialAblation, tuningView, passAtK, scoreFrozenFirst,
} from '../../skills/research-algorithm-benchmarking/scripts/check-frozen-benchmark-records.mjs';

test('f8ad02f8: seeded preflight preserves partial evidence and rejects only the affected arm', () => {
  const base = { id: 'base', telemetry: { gpuUsedMiB: 80, cpuPct: 15 }, partial: ['queued'] };
  const changed = { id: 'changed', telemetry: { gpuUsedMiB: 81, cpuPct: 22 }, partial: ['planned'] };
  const rows = resourcePreflight([base, changed], 80);
  assert.deepEqual(rows.map(row => row.decision), ['eligible', 'reject-arm']);
  assert.deepEqual(rows[1], { id: 'changed', snapshot: changed.telemetry, partial: ['planned'], limitMiB: 80,
    decision: 'reject-arm', completion: 'unobserved' });
  changed.telemetry.gpuUsedMiB = 0;
  assert.equal(rows[1].snapshot.gpuUsedMiB, 81);
});

test('ba1849d9: within-scale resampling on a piecewise timing trace bounds a grid breakpoint', () => {
  const trace = Array.from({ length: 9 }, (_, i) => {
    const scale = i + 1;
    const ticks = 30 + 2 * scale + 6 * Math.max(0, scale - 5);
    return { scale, ticks: [ticks - 12, ticks, ticks + 12] };
  });
  const result = scalingRegime(trace, 12, 17);
  assert.equal(result.breakpoint, 5);
  assert.deepEqual(result.bounds, [1, 9]);
  assert.equal(result.draws.length, 128);
  assert.ok(result.draws.every(x => Number.isInteger(x) && x >= 3 && x <= 7));
  assert.deepEqual(result.interval, [result.draws[3], result.draws[124]]);
  assert.ok(result.interval[0] < result.interval[1]);
  assert.deepEqual(scalingRegime(trace, 12, 17), result);
  assert.equal(result.forecast, 'outside-measured-scale');
  assert.equal(scalingRegime(trace, 9, 17).forecast, 'within-measured-scale');
});

test('655ebbbe: retrieve against exact tied neighbors and catch a changed ID even with the same recall', () => {
  const index = [{ id: 'b', xy: [1, 0], bucket: 1 }, { id: 'c', xy: [0, 2], bucket: 0 },
    { id: 'a', xy: [0, 1], bucket: 0 }, { id: 'd', xy: [3, 3], bucket: 3 }];
  const replay = compareRetrieval(index, encodeIndex(index), [0, 0], 2);
  assert.deepEqual(replay, { exact: ['a', 'b'], before: ['a', 'c'], after: ['a', 'c'],
    recallBefore: 0.5, recallAfter: 0.5, sameIds: true, sameRecall: true });
  const changed = index.map(row => row.id === 'c' ? { ...row, id: 'e' } : row);
  const mismatch = compareRetrieval(index, encodeIndex(changed), [0, 0], 2);
  assert.deepEqual(mismatch.after, ['a', 'e']);
  assert.equal(mismatch.sameIds, false);
  assert.equal(mismatch.sameRecall, true);
});

test('681775bf: achieved sparsity, bytes, speed, quality and lineage stay separate', () => {
  const base = { weights: [4, 3, 2, 1], bytes: 16, latencyMs: 7, quality: 1 };
  const candidate = { target: 0.5, weights: [4, 0, 2, 1], bytes: 12, latencyMs: 7, quality: 0.75 };
  assert.deepEqual(compressionReport(base, candidate), { target: 0.5, observed: 0.25, baselineSparsity: 0,
    bytesSaved: 4, latencyGainMs: 0, qualityDelta: -0.25, missingLineage: ['calibrationRevision', 'measurementRevision'] });
  assert.deepEqual(compressionReport(base, { ...candidate, calibrationRevision: 'cal-r1', measurementRevision: 'measure-r1' }).missingLineage, []);
});

const manifest = { engine: 'toy-r1', schema: 'response-r1', model: 'model-r1' };
const load = (policy, state, repeat, [first, done, tokens]) => ({ ...manifest, policy, state,
  id: `${policy}-${state}-${repeat}`, precision: 'toy-f32', parallelism: policy === 'serial' ? 1 : 2, windowMs: 100,
  requests: [0, 1].map(i => ({ id: i, sentMs: i * 10, firstMs: i * 10 + first + 2 * i,
    doneMs: i * 10 + done + 5 * i, response: { id: i, text: 'result', tokens } })) });

test('54d66fd8 and da0826bc: compare both policies and repeats without accepting wrong manifests or response schemas', () => {
  const shapes = [[20, 50, 2], [10, 35, 2], [18, 45, 4], [8, 25, 4]];
  const runs = ['serial', 'continuous'].flatMap((policy, p) => ['cold', 'warm'].flatMap((state, s) =>
    [0, 1].map(repeat => load(policy, state, repeat, shapes[2 * p + s].map((x, i) => i < 2 ? x + repeat : x)))));
  runs[0].requests.push({ id: 3, sentMs: 0, firstMs: 0, doneMs: 99, response: { id: 3, text: 'bad token count', tokens: '999' } });
  const rows = servingTrace(manifest, [...runs, { ...runs[0], id: 'wrong-engine', engine: 'toy-r0' }]);
  assert.deepEqual(rows.slice(0, 8).map(({ policy, state, ttftP50Ms, tailP95Ms, tokensPerSecond }) =>
    [policy, state, ttftP50Ms, tailP95Ms, tokensPerSecond]), [
    ['serial', 'cold', 20, 55, 40], ['serial', 'cold', 21, 56, 40],
    ['serial', 'warm', 10, 40, 40], ['serial', 'warm', 11, 41, 40],
    ['continuous', 'cold', 18, 50, 80], ['continuous', 'cold', 19, 51, 80],
    ['continuous', 'warm', 8, 30, 80], ['continuous', 'warm', 9, 31, 80],
  ]);
  assert.deepEqual(rows[0].accepted, [0, 1]);
  assert.deepEqual(rows[0].rejected, [3]);
  assert.deepEqual(rows.slice(0, 8).map(row => [row.precision, row.parallelism]),
    Array.from({ length: 8 }, (_, i) => ['toy-f32', i < 4 ? 1 : 2]));
  assert.equal(rows.at(-1).status, 'incompatible-manifest');
  assert.equal(Object.hasOwn(rows.at(-1), 'tokensPerSecond'), false);
});

test('61c8147f: compute a four-cell interaction but withhold attribution on mismatched capacity', () => {
  const frozen = { capacity: 8, split: 'toy-holdout-r1', tuningBudget: 2 };
  const arms = ['00', '10', '01', '11'].map((cell, i) => ({ cell, score: [3, 5, 6, 11][i], controls: { ...frozen } }));
  assert.deepEqual(factorialAblation(arms, frozen), { contrast: 3, mismatches: [], attributedInteraction: 3 });
  arms[3].controls.capacity = 9;
  assert.deepEqual(factorialAblation(arms, frozen), { contrast: 3, mismatches: [{ cell: '11', field: 'capacity' }], attributedInteraction: null });
  assert.throws(() => factorialAblation(arms.slice(1), frozen), /four distinct/);
});

test('d873cde3: reuse the sequence check without treating work counts or the workspace cap as device metrics', () => {
  const rows = checkSequence().filter(row => row.early === 4);
  const short = rows.filter(row => row.length === 4096);
  assert.deepEqual(short.map(row => [row.mode, row.output, row.recall]), [
    ['full', 4, true], ['carried', 4, true], ['reset', null, false],
  ]);
  const long = rows.filter(row => row.length === 8192);
  assert.deepEqual(long.map(row => [row.mode, row.status, row.recall]), [
    ['full', 'out-of-memory', null], ['carried', 'ok', true], ['reset', 'ok', false],
  ]);
});

const revisions = { suiteRevision: 'arithmetic-r2', generationRevision: 'generator-r1', gradingRevision: 'grader-r3' };
const task = (id, language, grades) => ({ id, language, grades, ...revisions });

test('1197ee40 and 36f3dfeb: recompute pass@2 from booleans and separate language summaries and revisions', () => {
  const tasks = [task('sum', 'toy-A', [true, false, false]), task('product', 'toy-B', [true, true]),
    task('difference', 'toy-B', [true])];
  const { rows, byLanguage } = passAtK(tasks, 2);
  assert.ok(Math.abs(rows[0].pass - 2 / 3) < 1e-12);
  assert.deepEqual(rows[0], { id: 'sum', language: 'toy-A', n: 3, c: 1, ...revisions, status: 'ok', pass: rows[0].pass });
  assert.deepEqual(rows.slice(1).map(r => [r.n, r.status, r.pass]), [[2, 'ok', 1], [1, 'insufficient-samples', null]]);
  assert.deepEqual(byLanguage, [{ language: 'toy-A', included: 1, excluded: 0, mean: rows[0].pass },
    { language: 'toy-B', included: 1, excluded: 1, mean: 1 }]);
  assert.ok(passAtK(tasks, 4).rows.every(row => row.status === 'insufficient-samples'));
  assert.throws(() => passAtK([task('malformed', 'toy-A', ['true'])], 1), /pregraded/);
});

test('ed08798c: score only frozen candidates, retain missingness and expose development scores only', () => {
  const held = [
    { id: 'h1', split: 'held-out', frozenCandidateId: 'a', candidates: [{ id: 'b', correct: true }, { id: 'a', correct: false }] },
    { id: 'h2', split: 'held-out', frozenCandidateId: 'missing', candidates: [] },
  ];
  const development = { id: 'd1', split: 'development', score: 1, raw: 'excluded' };
  assert.deepEqual(scoreFrozenFirst(held), { rows: [
    { id: 'h1', status: 'scored', scored: 1, correct: false },
    { id: 'h2', status: 'missing', scored: 0, correct: null },
  ], missing: 1, correct: 0, total: 2 });
  const tuningInput = records => tuningView([development, ...records]);
  assert.deepEqual(tuningInput(held), [{ id: 'd1', score: 1 }]);
  assert.deepEqual(tuningInput(held.map(row => ({ ...row, score: 99 }))), tuningInput(held));
});
