import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import test from 'node:test';
import { digest, lowBitPair, samplingReplay } from '../../skills/research-algorithm-benchmarking/scripts/check-leaderboard-low-bit-and-baseline-replays.mjs';

const bytesHash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = (t, value) => t.diagnostic(JSON.stringify(value));

// Uniform masked weights give a closed-form oracle, independent of the traversal.
function maskedMean(values, mask, forcedFallback) {
  if (forcedFallback) {
    const selected = values.filter((_, i) => mask[i]);
    return { route: 'forced-js-fallback', value: selected.reduce((a, b) => a + b, 0) / selected.length };
  }
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (mask[i]) { sum += values[i]; count++; }
  }
  return { route: 'js-reference-candidate', value: sum / count };
}

test('masked parity at short and long lengths, with no native timing claim', t => {
  const rows = [8, 128].map(length => {
    const values = Array.from({ length }, (_, i) => i + 17);
    const mask = values.map((_, i) => i % 2 === 0);
    const reference = 17 + (length / 2 - 1);
    const check = result => assert.equal(result.value, reference, 'masked output diverges');
    const primary = maskedMean(values, mask, false);
    const fallback = maskedMean(values, mask, true);
    check(primary);
    check(fallback);
    assert.notEqual(primary.route, fallback.route);
    assert.throws(() => check(maskedMean(values, mask.map(() => true), false)), /diverges/);
    return { length, reference, primary, fallback };
  });
  report(t, { rows, nativeTiming: 'unobserved' });
});

test('reuse fixed-seed sampling gates; keep modeled ticks separate from elapsed latency', t => {
  const sampling = samplingReplay();
  assert.equal(sampling.greedy.ordinary, sampling.greedy.assisted);
  assert.notEqual(sampling.greedy.proposal, sampling.greedy.ordinary);
  assert.equal(sampling.latency.unit, 'simulated ticks per draw');
  assert.equal(sampling.proposalAcceptance.attempts, 6144);
  assert.ok(sampling.proposalAcceptance.rate > 0 && sampling.proposalAcceptance.rate < 1);
  report(t, { sampling, elapsedLatency: 'unobserved' });
});

test('calibrated pair: reuse split/tokenizer gates and pin the toy artifacts and runtime', t => {
  const conditions = { split: 'held-r1', testIds: ['t1', 't2'], seed: 17, threads: 1, runtime: `Node ${process.version}` };
  const config = { bits: 4, backend: 'toy-calibrated', groupSize: 8 };
  const source = [1.125, -0.875, 0.375, -0.25, 0.25, 0, 0, 0];
  // The separate calibration row activates the largest weight only.
  const calibration = { id: 'c1', x: [1, 0, 0, 0, 0, 0, 0, 0] };
  const scale = Math.max(...source.map((weight, i) => Math.abs(weight * calibration.x[i]))) / 7;
  const codes = source.map(weight => Math.round(weight / scale));
  assert.ok(codes.every(code => code >= -7 && code <= 7));
  const packed = Buffer.from(Array.from({ length: codes.length / 2 }, (_, i) =>
    ((codes[2 * i] & 15) << 4) | (codes[2 * i + 1] & 15)));
  const floatBytes = Buffer.alloc(source.length * 4);
  source.forEach((weight, i) => floatBytes.writeFloatLE(weight, i * 4));
  const scaleBytes = Buffer.alloc(8);
  scaleBytes.writeDoubleLE(scale);
  const quantBytes = Buffer.concat([scaleBytes, packed]);
  const floatScore = x => x.reduce((sum, v, i) => sum + v * floatBytes.readFloatLE(i * 4), 0);
  const quantScore = x => x.reduce((sum, v, i) => {
    const pair = quantBytes[8 + (i >> 1)];
    const code = i % 2 ? pair & 15 : pair >> 4;
    return sum + v * (code >= 8 ? code - 16 : code) * quantBytes.readDoubleLE();
  }, 0);
  const held = [{ id: 't1', x: [1, 0, 0, 0, 0, 0, 0, 0], y: 1.125 },
    { id: 't2', x: [0, 1, 0, 0, 0, 0, 0, 0], y: -0.875 }];
  assert.deepEqual(held.map(({ id }) => id), conditions.testIds);
  const evaluate = (score, artifact) => {
    const accuracy = held.filter(({ x, y }) => Math.abs(score(x) - y) <= 0.05).length / held.length;
    let checksum = 0;
    const start = process.hrtime.bigint();
    for (let i = 0; i < 512; i++) for (const { x } of held) checksum += score(x);
    const elapsedNs = Number(process.hrtime.bigint() - start);
    assert.ok(elapsedNs > 0 && Number.isFinite(checksum));
    return { quality: accuracy, peakMiB: artifact.length / 2 ** 20, itemsPerSecond: 512 * held.length * 1e9 / elapsedNs };
  };
  const baseline = { conditions, tokenizer: 'cards-r1', bits: 32 };
  const candidate = { conditions, tokenizer: 'cards-r1', config, calibrationIds: [calibration.id] };
  // The existing gate also checks observations, so exercise the negative paths before taking any.
  assert.throws(() => lowBitPair(baseline, { ...candidate, calibrationIds: ['t2'] }, 'calibrated'), /calibration\/test overlap/);
  assert.throws(() => lowBitPair(baseline, { ...candidate, tokenizer: 'cards-r2' }, 'calibrated'), /tokenizer mismatch/);
  const comparison = lowBitPair({ ...baseline, ...evaluate(floatScore, floatBytes) },
    { ...candidate, ...evaluate(quantScore, quantBytes) }, 'calibrated');
  assert.equal(comparison.reference.quality, 1);
  assert.equal(comparison.candidate.quality, 0.5);
  report(t, { conditions, config, tokenizer: candidate.tokenizer, calibrationIds: candidate.calibrationIds,
    comparison, memoryScope: 'live packed model payload only',
    throughputScope: 'toy synchronous score loop; no serving or stable speed claim',
    artifacts: { float: bytesHash(floatBytes), quantized: bytesHash(quantBytes) } });
});

const regression = { revision: 'cards-observational-r1', model: 'y ~ 1 + x', rows: [[0, 1], [1, 3], [2, 5], [3, 7]], tolerance: 0.01 };
function grade(submission) {
  const { rows, model, tolerance } = regression;
  const n = rows.length;
  const sum = fn => rows.reduce((acc, [x, y]) => acc + fn(x, y), 0);
  const slope = (n * sum((x, y) => x * y) - sum(x => x) * sum((_, y) => y)) /
    (n * sum(x => x * x) - sum(x => x) ** 2);
  const execution = submission.runDigest === undefined ? 'unassessable'
    : submission.runDigest === digest(rows) ? 'pass' : 'fail';
  const validity = submission.model === undefined ? 'unassessable' : submission.model === model ? 'pass' : 'fail';
  const numerical = execution !== 'pass' || validity !== 'pass' || !Number.isFinite(submission.slope)
    ? 'unassessable' : Math.abs(submission.slope - slope) <= tolerance ? 'pass' : 'fail';
  const interpretation = submission.wording === undefined ? 'unassessable'
    : submission.wording === 'x and y are associated' ? 'pass' : 'fail';
  return { execution, validity, numerical, interpretation };
}

test('one frozen synthetic regression grades four axes independently where assessable', t => {
  const valid = { runDigest: digest(regression.rows), model: regression.model, slope: 2,
    wording: 'x and y are associated' };
  assert.deepEqual(Object.values(grade(valid)), ['pass', 'pass', 'pass', 'pass']);
  const cases = {
    missingRun: { ...valid, runDigest: undefined }, wrongModel: { ...valid, model: 'y ~ x without intercept' },
    wrongEstimate: { ...valid, slope: 2.05 }, causalWording: { ...valid, wording: 'x causes y' },
  };
  const scores = Object.fromEntries(Object.entries(cases).map(([id, submission]) => [id, grade(submission)]));
  assert.deepEqual(Object.values(scores).map(Object.values), [
    ['unassessable', 'pass', 'unassessable', 'pass'], ['pass', 'fail', 'unassessable', 'pass'],
    ['pass', 'pass', 'fail', 'pass'], ['pass', 'pass', 'pass', 'fail'],
  ]);
  report(t, { regression, submissions: cases, scores });
});

const conditionFields = ['taskRevision', 'rubric', 'prompt', 'shots', 'exampleOrder', 'scorer', 'dataset',
  'split', 'preprocessing', 'metric', 'claimScope', 'backend', 'backendVersion', 'hardware', 'seed'];
const filled = value => typeof value === 'string' ? value.trim().length > 0
  : Array.isArray(value) ? value.every(filled) : Number.isFinite(value);
function compareRuns(left, right) {
  const ids = [...new Set([...Object.keys(left.tasks), ...Object.keys(right.tasks)])].sort();
  const tasks = ids.map(id => {
    const a = left.tasks[id];
    const b = right.tasks[id];
    const differences = !a || !b ? ['missing task'] : conditionFields.filter(field =>
      !filled(a.condition[field]) || !filled(b.condition[field]) || !isDeepStrictEqual(a.condition[field], b.condition[field]));
    return { id, differences, pool: differences.length === 0,
      predictions: [a?.predictions ?? null, b?.predictions ?? null] };
  });
  const compatible = tasks.filter(task => task.pool);
  const exactMatches = [0, 1].map(arm => compatible.reduce((sum, task) =>
    sum + task.predictions[arm].filter((p, i) => p === left.tasks[task.id].reference[i]).length, 0));
  return { manifests: [left.manifest, right.manifest], tasks, pooled: compatible.map(task => task.id),
    pooledScore: { exactMatches, itemCount: compatible.reduce((n, task) => n + left.tasks[task.id].reference.length, 0) } };
}

test('two-run result contract preserves exact predictions and pools only matched tasks', t => {
  const condition = { taskRevision: 'r1', rubric: 'exact-r1', prompt: 'Name the card color.', shots: ['example-1', 'example-2'],
    exampleOrder: ['card-1', 'card-2'], scorer: 'scorer-r1', dataset: 'cards-r1', split: 'locked-r1',
    preprocessing: 'raw-r1', metric: 'exact match', claimScope: 'short completion only', backend: 'toy-interpreter',
    backendVersion: 'runtime-r1', hardware: 'toy-cpu', seed: 17 };
  const left = { manifest: { checkpoint: 'tile-model-a-r1', runner: 'runner-a-r1', suite: 'cards-suite-r1' },
    tasks: { color: { condition, reference: ['blue', 'red'], predictions: ['blue ', 'red'] },
      shape: { condition, reference: ['square', 'circle'], predictions: ['square', 'circle'] } } };
  const right = { manifest: { checkpoint: 'tile-model-b-r1', runner: 'runner-b-r1', suite: 'cards-suite-r2' },
    tasks: { color: { ...left.tasks.color, condition: structuredClone(condition), predictions: ['blue', 'red'] },
      shape: { ...left.tasks.shape, condition: { ...condition, scorer: 'scorer-r2' }, predictions: ['square', 'circle\n'] } } };
  const result = compareRuns(left, right);
  assert.deepEqual(result.manifests, [left.manifest, right.manifest]);
  assert.deepEqual(result.pooled, ['color']);
  assert.deepEqual(result.pooledScore, { exactMatches: [1, 2], itemCount: 2 });
  assert.deepEqual(result.tasks[1].differences, ['scorer']);
  assert.deepEqual(result.tasks.map(x => x.predictions), [[['blue ', 'red'], ['blue', 'red']],
    [['square', 'circle'], ['square', 'circle\n']]]);
  const changes = [
    [{ claimScope: 'broad planning', shots: ['replacement'] }, ['shots', 'claimScope']],
    [{ exampleOrder: ['card-2', 'card-1'] }, ['exampleOrder', 'scorer']],
    [{ rubric: 'exact-r2' }, ['rubric', 'scorer']],
    [{ taskRevision: 'r2', prompt: 'Give just the answer.' }, ['taskRevision', 'prompt', 'scorer']],
    [{ backend: 'toy-accelerator', backendVersion: undefined, hardware: 'toy-device' }, ['scorer', 'backend', 'backendVersion', 'hardware']],
  ];
  const mutationResults = changes.map(([patch, expected], i) => {
    const changed = structuredClone(right);
    const id = i === 0 ? 'color' : 'shape';
    Object.assign(changed.tasks[id].condition, patch);
    const comparison = compareRuns(left, changed);
    assert.deepEqual(comparison.tasks.find(row => row.id === id).differences, expected);
    assert.deepEqual(comparison.pooled, i === 0 ? [] : ['color']);
    return { patch, comparison };
  });
  const matched = structuredClone(right);
  matched.tasks.shape.condition = structuredClone(condition);
  assert.deepEqual(compareRuns(left, matched).pooled, ['color', 'shape']);
  report(t, { lineage: [left, right], result, mutationResults, matched: compareRuns(left, matched).pooled });
});

test('candidate handoff detects preprocessing drift and verifies exact rollback bytes', t => {
  const baselineBytes = Buffer.from('toy-cards\ntransform=identity\n');
  const variantBytes = Buffer.from('toy-cards\ntransform=trim\n');
  const preprocessingFrom = bytes => bytes.toString('utf8').split('\n')[1].split('=')[1];
  const baseline = { source: 'fictional baseline tile record r1', artifact: bytesHash(baselineBytes), preprocessing: preprocessingFrom(baselineBytes) };
  const variant = { source: 'fictional candidate tile record r1', artifact: bytesHash(variantBytes), preprocessing: baseline.preprocessing };
  assert.notEqual(baseline.artifact, variant.artifact);
  assert.equal(variant.preprocessing, baseline.preprocessing, 'receipt hides the changed field');
  const actualPreprocessing = preprocessingFrom(variantBytes);
  assert.notEqual(variant.preprocessing, actualPreprocessing);
  const rollbackBytes = Buffer.from('toy-cards\ntransform=identity\n');
  const verify = bytes => assert.equal(bytesHash(bytes), baseline.artifact, 'rollback digest mismatch');
  assert.throws(() => verify(Buffer.concat([rollbackBytes, Buffer.from('\n')])), /rollback digest mismatch/);
  verify(rollbackBytes);
  report(t, { baseline, variant, actualPreprocessing, comparable: false, rollbackArtifact: bytesHash(rollbackBytes) });
});

function runBatch(cache, requests) {
  const start = process.hrtime.bigint();
  const rows = requests.map(({ id, prefix, invalid }) => {
    const hit = cache.has(prefix);
    if (!hit) {
      let fingerprint = 0;
      for (let i = 0; i < 64; i++) for (const char of prefix) fingerprint = (33 * fingerprint + char.charCodeAt(0)) >>> 0;
      cache.set(prefix, fingerprint);
    }
    const first = cache.get(prefix) % 2 === 0 ? 'red' : 'blue';
    const firstTokenNs = Number(process.hrtime.bigint() - start);
    const response = invalid ? { tokens: [first], extra: true } : { tokens: [first, 'tile'] };
    const valid = Object.keys(response).length === 1 && Array.isArray(response.tokens) && response.tokens.length === 2 &&
      ['red', 'blue'].includes(response.tokens[0]) && response.tokens[1] === 'tile';
    return { id, hit, firstTokenNs, response, valid };
  });
  return { elapsedNs: Number(process.hrtime.bigint() - start), rows };
}

function approvedProfile(batches) {
  const rows = batches.flatMap(batch => batch.rows);
  const approved = rows.filter(row => row.valid);
  const elapsedNs = batches.reduce((acc, batch) => acc + batch.elapsedNs, 0);
  assert.ok(elapsedNs > 0 && batches.every(batch => batch.rows.every(row =>
    row.firstTokenNs >= 0 && row.firstTokenNs <= batch.elapsedNs)));
  return { accepted: approved.length, hits: approved.filter(row => row.hit).length,
    firstTokenNs: approved.map(row => row.firstTokenNs), elapsedNs,
    tokensPerSecond: approved.reduce((acc, row) => acc + row.response.tokens.length, 0) * 1e9 / elapsedNs,
    rejected: rows.filter(row => !row.valid).map(row => ({ id: row.id, reason: 'schema violation' })) };
}

test('toy serving separates cold/warm, batch policy and prefix reuse; invalid output is not counted', t => {
  const cells = [];
  for (const batchSize of [1, 4]) for (const pattern of ['repeated', 'unique']) for (const state of ['cold', 'warm']) {
    const cache = new Map();
    const requests = Array.from({ length: 4 }, (_, i) => ({ id: `card-${i}`, prefix: pattern === 'repeated' ? 'tile' : `tile-${i}` }));
    if (state === 'warm') runBatch(cache, requests);
    const batches = [];
    for (let i = 0; i < requests.length; i += batchSize) batches.push(runBatch(cache, requests.slice(i, i + batchSize)));
    const profile = approvedProfile(batches);
    assert.equal(profile.accepted, 4);
    assert.equal(profile.hits, state === 'warm' ? 4 : pattern === 'repeated' ? 3 : 0);
    assert.deepEqual(profile.rejected, []);
    cells.push({ batchSize, pattern, state, ...profile });
  }
  assert.equal(cells.length, 8);
  const mixed = approvedProfile([runBatch(new Map(), [{ id: 'valid', prefix: 'tile' },
    { id: 'out-of-schema', prefix: 'tile', invalid: true }])]);
  assert.equal(mixed.accepted, 1);
  assert.equal(mixed.firstTokenNs.length, 1);
  assert.equal(mixed.tokensPerSecond, 2e9 / mixed.elapsedNs);
  assert.deepEqual(mixed.rejected, [{ id: 'out-of-schema', reason: 'schema violation' }]);
  report(t, { runtime: process.version, scope: 'in-process toy; no native or real server timing', cells, mixed });
});

test('profile trace guard rejects workload and evaluator drift before ranking', t => {
  // Same frozen workload and 24-to-1 parse change as the separate measured parse replay.
  const input = Array.from({ length: 1024 }, (_, i) => `${i},${(17 * i + 13) % 97}`).join('\n');
  const expected = Array.from({ length: 1024 }, (_, i) => [i, (17 * i + 13) % 97]);
  const workload = bytesHash(input);
  const evaluator = 'canonical-ordered-numeric-rows-r1';
  const trace = { workload, evaluator, passes: 24, unit: 'seeded ticks',
    components: [['stage', 4], ['parse', 240], ['release', 1]], output: digest(expected) };
  const variant = { ...trace, passes: 1, components: [['stage', 4], ['parse', 10], ['release', 1]] };
  const compare = candidate => {
    assert.equal(candidate.workload, trace.workload, 'workload revision mismatch');
    assert.equal(candidate.evaluator, trace.evaluator, 'evaluator revision mismatch');
    assert.equal(candidate.output, trace.output, 'output digest mismatch');
    const rank = observation => [...observation.components].sort((a, b) => b[1] - a[1]).map(([name]) => name);
    return { baseline: rank(trace), candidate: rank(candidate), change: 'parse passes 24 to 1' };
  };
  assert.throws(() => compare({ ...variant, workload: bytesHash(input + '\n') }), /workload revision mismatch/);
  assert.throws(() => compare({ ...variant, evaluator: 'other' }), /evaluator revision mismatch/);
  assert.throws(() => compare({ ...variant, output: digest([]) }), /output digest mismatch/);
  const ranking = compare(variant);
  assert.deepEqual(ranking.baseline, ['parse', 'stage', 'release']);
  assert.deepEqual(ranking.candidate, ranking.baseline);
  report(t, { trace, variant, ranking, instrumentationDiff: 'trace on emits per-phase records; trace off emits none' });
});
