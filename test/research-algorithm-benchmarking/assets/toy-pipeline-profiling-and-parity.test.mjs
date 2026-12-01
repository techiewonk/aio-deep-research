import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import test from 'node:test';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function scaling() {
  const seeded = [
    { workers: 1, compute: [89, 90, 91], transfer: [10, 10, 10] },
    { workers: 2, compute: [44, 45, 46], transfer: [14, 15, 16] },
    { workers: 4, compute: [21, 22, 23], transfer: [33, 34, 35] },
  ];
  const totals = row => row.compute.map((compute, i) => compute + row.transfer[i]);
  const median = values => [...values].sort((a, b) => a - b)[1];
  const baseline = median(totals(seeded[0]));
  return seeded.map(row => {
    const elapsed = median(totals(row));
    return { workers: row.workers, elapsed, speedup: baseline / elapsed,
      efficiency: baseline / (elapsed * row.workers), transferShare: median(row.transfer) / elapsed };
  });
}

test('F-7df92488bd81ca91 scaling: repeats, one-worker efficiency and transfer saturation', t => {
  const results = scaling();
  assert.deepEqual(results.map(r => r.elapsed), [100, 60, 56]);
  assert.deepEqual(results.map(r => r.efficiency), [1, 5 / 6, 25 / 56]);
  // Predeclared toy rule: transfer dominates and doubling reduces time by <10%.
  const saturation = results.find((r, i) => i && r.transferShare > 0.5 &&
    (results[i - 1].elapsed - r.elapsed) / results[i - 1].elapsed < 0.1);
  assert.equal(saturation?.workers, 4);
  t.diagnostic(JSON.stringify({ results, saturationWorkers: saturation.workers }));
});

const seed = Array.from({ length: 1024 }, (_, i) => `${i},${(17 * i + 13) % 97}`).join('\n');
const canonical = Array.from({ length: 1024 }, (_, i) => [i, (17 * i + 13) % 97]);

function pipeline({ candidate = false, skipParse = false, trace = false, cap = 4096, clock = () => performance.now() } = {}) {
  const passes = candidate ? 1 : 24;
  const records = trace ? [] : null;
  const counters = trace ? { 'parse-row': 0, 'stage-buffer': 0, 'release-buffer': 0 } : null;
  let live = 0;
  let peak = 0;
  const timings = {};
  const measure = (phase, op) => {
    const start = clock();
    const result = op();
    timings[phase] = clock() - start;
    return result;
  };
  const scratch = measure('stage', () => {
    if (cap < 4096) return null;
    const buffer = new Int32Array(1024);
    if (counters) counters['stage-buffer']++;
    live += buffer.byteLength;
    peak = Math.max(peak, live);
    records?.push(['stage', live]);
    return buffer;
  });
  const output = measure('parse', () => {
    if (skipParse) return []; // Deliberately incorrect single-phase shortcut for the decision test.
    let rows;
    for (let pass = 0; pass < passes; pass++) {
      // The fallback uses the same parser but does not allocate the work buffer.
      rows = seed.split('\n').map((line, i) => {
        if (counters) counters['parse-row']++;
        const [id, value] = line.split(',').map(Number);
        if (scratch) scratch[i] = value;
        return [id, scratch ? scratch[i] : value];
      });
    }
    records?.push(['parse', live]);
    return rows;
  });
  measure('release', () => {
    if (scratch) {
      live -= scratch.byteLength; // End of logical work-buffer lifetime, not a GC event.
      if (counters) counters['release-buffer']++;
    }
    records?.push(['release', live]);
  });
  return { output, hash: digest(output), passes, timings, records, counters, peak, live,
    route: scratch ? 'primary' : 'fallback-no-buffer' };
}

const gainTolerance = 1e-12;
const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= gainTolerance,
  `expected ${actual} within ${gainTolerance} of ${expected}`);

test('F-7df92488bd81ca91 parse: repeated timing and measured tracked peak with exact output parity', t => {
  pipeline(); pipeline({ candidate: true }); // Warm-up is excluded.
  const samples = { baseline: [], candidate: [] };
  for (let repeat = 0; repeat < 5; repeat++) {
    const order = repeat % 2 ? [true, false] : [false, true];
    for (const candidate of order) {
      const run = pipeline({ candidate });
      assert.deepEqual(run.output, canonical);
      assert.equal(run.hash, digest(canonical));
      assert.equal(run.peak, 4096);
      assert.equal(run.live, 0);
      assert.equal(run.passes, candidate ? 1 : 24);
      assert.ok(Object.values(run.timings).every(n => Number.isFinite(n) && n >= 0));
      samples[candidate ? 'candidate' : 'baseline'].push(run.timings);
    }
  }
  const fallback = pipeline({ candidate: true, cap: 2048 });
  assert.equal(fallback.route, 'fallback-no-buffer');
  assert.equal(fallback.hash, digest(canonical));
  assert.equal(fallback.peak, 0);
  // Replay a censored elapsed observation; do not include it as a completion sample.
  const classify = ({ elapsedMs, limitMs, completed }) => completed && elapsedMs <= limitMs ? 'completed' : 'capped';
  const capped = { elapsedMs: 3, limitMs: 3, completed: false };
  assert.equal(classify(capped), 'capped');
  assert.equal(classify({ ...capped, completed: true }), 'completed');
  t.diagnostic(JSON.stringify({ units: 'ms', samples, trackedPeakBytes: 4096, outputSha256: digest(canonical),
    fallback: { route: fallback.route, trackedPeakBytes: fallback.peak }, capped }));
});

const panelText = 'A0,A,0,1\nA1,A,1,5\nB0,B,0,2\nB1,B,1,4\nC0,C,0,3\nC1,C,1,9';
function panelEstimate(rows) {
  const n = rows.length;
  const xMean = rows.reduce((sum, r) => sum + r.x, 0) / n;
  const yMean = rows.reduce((sum, r) => sum + r.y, 0) / n;
  const xSS = rows.reduce((sum, r) => sum + (r.x - xMean) ** 2, 0);
  const slope = rows.reduce((sum, r) => sum + (r.x - xMean) * (r.y - yMean), 0) / xSS;
  const intercept = yMean - slope * xMean;
  const scores = new Map();
  for (const { group, x, y } of rows) {
    const e = y - intercept - slope * x;
    const [a, b] = scores.get(group) ?? [0, 0];
    scores.set(group, [a + e, b + (x - xMean) * e]);
  }
  const g = scores.size;
  const correction = g / (g - 1) * (n - 1) / (n - 2);
  const variance = index => correction * [...scores.values()].reduce((sum, s) => sum +
    (index === 1 ? s[1] / xSS : s[0] / n - xMean * s[1] / xSS) ** 2, 0);
  return { ids: rows.map(r => r.id), groups: [...scores.keys()], estimates: [intercept, slope],
    clusteredSE: [Math.sqrt(variance(0)), Math.sqrt(variance(1))] };
}

test('F-7df92488bd81ca91 panel: retain row IDs, estimates and clustered errors; reject omitted group', t => {
  const parse = () => panelText.split('\n').map(line => {
    const [id, group, x, y] = line.split(',');
    return { id, group, x: Number(x), y: Number(y) };
  });
  let baseline;
  for (let i = 0; i < 24; i++) baseline = panelEstimate(parse());
  const candidate = panelEstimate(parse());
  assert.deepEqual(baseline.ids, ['A0', 'A1', 'B0', 'B1', 'C0', 'C1']);
  assert.deepEqual(baseline.groups, ['A', 'B', 'C']);
  baseline.estimates.forEach((v, i) => near(v, [2, 4][i]));
  baseline.clusteredSE.forEach((v, i) => near(v, [Math.sqrt(5 / 12), Math.sqrt(5 / 3)][i]));
  const match = result => {
    assert.deepEqual(result.groups, baseline.groups, 'group set must match');
    assert.deepEqual(result.ids, baseline.ids, 'row IDs must match');
    result.estimates.forEach((v, i) => near(v, baseline.estimates[i]));
    result.clusteredSE.forEach((v, i) => near(v, baseline.clusteredSE[i]));
  };
  match(candidate);
  const reducedInput = parse().filter(r => r.group !== 'C');
  const fullInput = parse();
  const measureFit = rows => {
    const start = performance.now();
    const result = panelEstimate(rows);
    return { result, ms: performance.now() - start };
  };
  const pairedFits = Array.from({ length: 5 }, () => ({ full: measureFit(fullInput), reduced: measureFit(reducedInput) }));
  for (const { full, reduced } of pairedFits) {
    match(full.result);
    assert.ok(reduced.result.ids.length < full.result.ids.length, 'shortcut fits fewer rows');
    assert.throws(() => match(reduced.result), /group set must match/);
  }
  t.diagnostic(JSON.stringify({ baseline, candidate, rejectedGroups: pairedFits[0].reduced.result.groups,
    fitTimesMs: pairedFits.map(({ full, reduced }) => [full.ms, reduced.ms]) }));
});

test('F-7df92488bd81ca91 hotspot: paired phase traces and parity after instrumentation removal', t => {
  // Deterministic synthetic CPU ticks, not scheduler or profiler measurements.
  const cpu = { baseline: [['stage', 4], ['parse', 240], ['release', 1]],
    candidate: [['stage', 4], ['parse', 10], ['release', 1]] };
  const sample = (trace, candidate) => {
    const phases = candidate ? cpu.candidate : cpu.baseline;
    let now = 0;
    const ticks = phases.flatMap(([, duration]) => [now, now += duration]);
    return pipeline({ trace, candidate, clock: () => ticks.shift() });
  };
  const baseline = sample(true, false);
  const candidate = sample(true, true);
  const removed = sample(false, true);
  const memory = [['stage', 4096], ['parse', 4096], ['release', 0]];
  assert.deepEqual(baseline.records, memory);
  assert.deepEqual(candidate.records, memory);
  assert.deepEqual(Object.entries(baseline.timings), cpu.baseline);
  assert.deepEqual(Object.entries(candidate.timings), cpu.candidate);
  assert.deepEqual(cpu.baseline.filter(([, ticks]) => ticks >= 10 * cpu.baseline[0][1]).map(([phase]) => phase), ['parse']);
  assert.equal(candidate.passes, 1);
  assert.equal(baseline.passes, 24);
  assert.equal(removed.records, null);
  for (const run of [baseline, candidate, removed]) assert.equal(run.hash, digest(canonical));
  t.diagnostic(JSON.stringify({ cpuTicks: cpu, trackedLiveBytes: { baseline: baseline.records, candidate: candidate.records },
    outputSha256: removed.hash }));
});

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const elapsed = ({ timings }) => Object.values(timings).reduce((a, b) => a + b, 0);

test('F-a542a1c3e28f2756 loop: route-specific seeded visits and parity', t => {
  const routes = [pipeline({ trace: true }), pipeline({ trace: true, candidate: true }),
    pipeline({ trace: true, candidate: true, cap: 2048 })];
  assert.deepEqual(routes.map(r => r.route), ['primary', 'primary', 'fallback-no-buffer']);
  const traces = routes.map((r, i) => ({ route: r.route, variant: i ? 'candidate' : 'baseline',
    counters: r.counters, phaseMs: r.timings, outputSha256: r.hash }));
  assert.deepEqual(traces.map(r => r.counters['parse-row']), [24576, 1024, 1024]);
  assert.deepEqual(traces.map(r => r.counters['stage-buffer']), [1, 1, 0]);
  const hottest = Object.entries(traces[0].counters).sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(hottest, 'parse-row');
  assert.ok(traces.every(r => r.outputSha256 === digest(canonical)));
  t.diagnostic(JSON.stringify({ hottestByVisits: hottest, traces }));
});

function instrumentationOverhead(run, oracle, verifyTrace) {
  run(false); run(true); // Warm-up, excluded.
  const pairs = [];
  for (let i = 0; i < 5; i++) {
    const pair = {};
    for (const enabled of i % 2 ? [true, false] : [false, true]) {
      const start = performance.now();
      const { output, records } = run(enabled);
      const ms = performance.now() - start;
      assert.ok(Number.isFinite(ms) && ms >= 0);
      assert.deepEqual(output, oracle);
      if (enabled) verifyTrace(records);
      else assert.equal(records, null);
      pair[enabled ? 'tracedMs' : 'plainMs'] = ms;
    }
    pairs.push(pair);
  }
  const removed = run(false);
  assert.equal(removed.records, null);
  assert.equal(digest(removed.output), digest(oracle));
  return { pairs, medianPairedDeltaMs: median(pairs.map(p => p.tracedMs - p.plainMs)),
    restoredArtifactSha256: digest(removed.output) };
}

test('F-a542a1c3e28f2756 component: reversible trace, overhead and baseline artifact restoration', t => {
  const seeded = [['stage', 4], ['parse', 240], ['release', 1]];
  const hottest = [...seeded].sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(hottest, 'parse');
  const overhead = instrumentationOverhead(trace => pipeline({ trace }), canonical, records =>
    assert.deepEqual(records, [['stage', 4096], ['parse', 4096], ['release', 0]]));
  t.diagnostic(JSON.stringify({ seeded, hottest, ...overhead }));
});

test('F-a542a1c3e28f2756 retention: 10% measured threshold and correctness gate', t => {
  const minimumGain = 0.10; // Predeclared, using medians of completed stage/parse/release times.
  const plans = [['baseline', {}], ['parse-once', { candidate: true }], ['skip-parse', { skipParse: true }]];
  const observations = plans.map(([name]) => ({ name, times: [], hashes: [] }));
  for (const [, options] of plans) pipeline(options); // Warm-up, excluded.
  for (let repeat = 0; repeat < 5; repeat++) {
    for (let step = 0; step < plans.length; step++) {
      const i = (step + repeat) % plans.length;
      const result = pipeline(plans[i][1]);
      observations[i].times.push(elapsed(result));
      observations[i].hashes.push(result.hash);
    }
  }
  const baseMs = median(observations[0].times);
  assert.ok(baseMs > 0 && observations[0].hashes.every(h => h === digest(canonical)));
  const decision = (correct, gain) => !correct ? 'reject-wrong-output' :
    gain >= minimumGain ? 'retain' : 'reject-below-threshold';
  const decisions = observations.slice(1).map(({ name, times, hashes }) => {
    assert.ok(times.every(n => Number.isFinite(n) && n >= 0));
    const gain = 1 - median(times) / baseMs;
    return { name, times, hashes, gain, decision: decision(hashes.every(h => h === digest(canonical)), gain) };
  });
  assert.equal(decision(true, 0.099), 'reject-below-threshold');
  assert.equal(decision(true, 0.10), 'retain');
  assert.deepEqual(decisions.map(d => d.decision), ['retain', 'reject-wrong-output']);
  t.diagnostic(JSON.stringify({ minimumGain, baseline: observations[0], decisions }));
});

const transferTrace = {
  revision: 'toy-transfer-r1',
  phaseTicks: [['stage', 2], ['transfer', 31], ['parse', 5], ['release', 2]],
  byteCount: 32,
};

function transferPipeline(trace) {
  const records = trace ? [] : null;
  const phase = (name, work) => {
    const value = work();
    if (records) records.push([name, name === 'transfer' ? value.byteLength : 0]);
    return value;
  };
  const staged = phase('stage', () => Uint8Array.from({ length: transferTrace.byteCount }, (_, i) => i));
  const copied = phase('transfer', () => staged.slice());
  const output = phase('parse', () => Array.from(copied, n => n * 2));
  phase('release', () => undefined);
  return { output, records };
}

test('F-a542a1c3e28f2756 transfer: pin trace revision, identify dominance and remove instrumentation', t => {
  const revisionSha256 = digest(transferTrace);
  assert.equal(revisionSha256, '3bea1f148d6f5a43f67d6e284bc72f4071d0dd532f1cb9c16453b0a29e00b46a');
  const total = transferTrace.phaseTicks.reduce((sum, [, ticks]) => sum + ticks, 0);
  const [hotPhase, hotTicks] = [...transferTrace.phaseTicks].sort((a, b) => b[1] - a[1])[0];
  assert.equal(hotPhase, 'transfer');
  assert.equal(hotTicks / total, 0.775);
  const oracle = Array.from({ length: 32 }, (_, i) => i * 2);
  const overhead = instrumentationOverhead(transferPipeline, oracle, records =>
    assert.deepEqual(records, [['stage', 0], ['transfer', 32], ['parse', 0], ['release', 0]]));
  t.diagnostic(JSON.stringify({ ...transferTrace, revisionSha256, hotPhase, share: hotTicks / total, ...overhead }));
});
