import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const asset = new URL('../../../skills/research-algorithm-benchmarking/assets/completed-work-performance-evidence.md', import.meta.url);
const pins = new Map([
  ['Reference', ['toy-reference-r1', '40b86e59b7b2e250819f07b146d26c4fa5cdbc35752c91f6c17f49d2f502bf80']],
  ['Candidate', ['toy-candidate-r1', '4de1738aa329262ca44bc2d1b6b3d5393df0860745f05fd0cf4f8d6b56660cfb']],
]);

function loadSnapshots(markdown) {
  const sections = [...markdown.matchAll(/^### (\w+) snapshot\r?\n\r?\n```json\r?\n([^\r\n]+)\r?\n```$/gm)];
  assert.deepEqual(sections.map(([, arm]) => arm), [...pins.keys()]);
  return sections.map(([, arm, line]) => {
    const [revision, sha256] = pins.get(arm);
    assert.equal(createHash('sha256').update(`${line}\n`).digest('hex'), sha256, `${arm}: snapshot pin`);
    assert.ok(markdown.split(/\r?\n/).includes(`| ${arm} | \`${revision}\` | \`${sha256}\` |`));
    const snapshot = JSON.parse(line);
    assert.equal(snapshot.revision, revision);
    return { ...snapshot, arm };
  });
}

function summarize(trial, oracle) {
  const { state, completedWarmups, events, output, peakBytes } = trial;
  assert.deepEqual(output, oracle, 'output must match the exact oracle');
  assert.equal(completedWarmups, state === 'cold' ? 0 : 1);
  const boundaries = state === 'cold'
    ? ['start', 'setup-complete', 'submit', 'enqueue-return', 'synchronized', 'results-ready']
    : ['start', 'submit', 'enqueue-return', 'synchronized', 'results-ready'];
  assert.deepEqual(events.filter(([, name]) => !['alloc', 'free'].includes(name)).map(([, name]) => name),
    boundaries, 'must synchronize before output is ready');
  const times = new Map();
  let previous = -1;
  let live = 0;
  let peak = 0;
  for (const [tick, name, bytes] of events) {
    assert.ok(Number.isSafeInteger(tick) && tick >= 0 && tick >= previous, 'clock must be monotonic');
    previous = tick;
    if (name === 'alloc' || name === 'free') {
      assert.ok(times.has('start'), 'memory event before start');
      assert.ok(Number.isSafeInteger(bytes) && bytes > 0, 'memory event must be measured in bytes');
      live += name === 'alloc' ? bytes : -bytes;
      assert.ok(live >= 0, 'cannot free more than is live');
      if (!times.has('results-ready')) peak = Math.max(peak, live);
    } else {
      times.set(name, tick);
    }
  }
  assert.equal(live, 0, 'all tracked buffers released');
  assert.ok(peak > 0, 'nonempty peak measurement required');
  assert.equal(peakBytes, peak, 'reported peak must match the measured high-water mark');
  const enqueue = times.get('enqueue-return') - times.get('start');
  const elapsed = times.get('results-ready') - times.get('start');
  assert.ok(times.get('submit') < times.get('enqueue-return'));
  assert.ok(times.get('enqueue-return') < times.get('synchronized'));
  assert.ok(times.get('synchronized') < times.get('results-ready'));
  if (state === 'cold') {
    assert.ok(times.get('start') < times.get('setup-complete'));
    assert.ok(times.get('setup-complete') < times.get('submit'));
  }
  return { state, output, enqueue, elapsed, peak };
}

function replay(snapshots) {
  const conditions = {
    runtime: 'synthetic-single-queue-v1', input: [3, -1, 3, 0], operation: 'ascending integer sort',
    tolerance: 'exact', clock: 'synthetic ticks', memoryScope: 'live host and simulated device work buffers',
    memoryUnit: 'bytes',
  };
  // A fixed oracle independent of either snapshot.
  const oracle = [-1, 0, 3, 3];
  return snapshots.map(({ arm, conditions: observed, trials }) => {
    assert.deepEqual(observed, conditions, 'matched workload and measurement conditions required');
    assert.deepEqual(trials.map(({ state }) => state), ['cold', 'warm']);
    return { arm, trials: trials.map(trial => summarize(trial, oracle)) };
  });
}

function assessWarmClaim(evidence, candidateEndpoint) {
  const [, reference] = evidence[0].trials;
  const [, candidate] = evidence[1].trials;
  if (candidateEndpoint !== 'results-ready') return { decision: 'reject-unmatched-endpoint', evidence };
  return { decision: candidate.elapsed < reference.elapsed ? 'faster-in-replay' : 'no-speedup', evidence };
}

const markdown = readFileSync(asset, 'utf8');

test('pins the two first-party snapshots separately and rejects substituted bytes', () => {
  assert.equal(loadSnapshots(markdown).length, 2);
  assert.throws(() => loadSnapshots(markdown.replace('"peakBytes":32', '"peakBytes":33')), /Reference: snapshot pin/);
  assert.throws(() => loadSnapshots(markdown.replace('"peakBytes":48', '"peakBytes":49')), /Candidate: snapshot pin/);
});

test('original acceptance: rejects the enqueue-only claim without dropping correctness, times, or peaks', () => {
  const evidence = replay(loadSnapshots(markdown));
  assert.equal(evidence[0].trials[1].elapsed / evidence[1].trials[1].enqueue, 4, 'the misleading ratio');
  const rejected = assessWarmClaim(evidence, 'enqueue-return');
  assert.equal(rejected.decision, 'reject-unmatched-endpoint');
  assert.deepEqual(rejected.evidence.flatMap(({ trials }) => trials.map(({ state, output, elapsed, peak }) =>
    [state, output, elapsed, peak])), [
    ['cold', [-1, 0, 3, 3], 13, 32], ['warm', [-1, 0, 3, 3], 8, 32],
    ['cold', [-1, 0, 3, 3], 17, 48], ['warm', [-1, 0, 3, 3], 10, 40],
  ]);
});

test('consolidated acceptance: reports matched output, synchronized cold/warm durations and measured peaks', () => {
  const evidence = replay(loadSnapshots(markdown));
  const lines = markdown.split(/\r?\n/);
  for (const { arm, trials } of evidence) {
    for (const { state, enqueue, elapsed, peak } of trials) {
      assert.ok(lines.includes(`| ${arm} | ${state === 'cold' ? 'Cold' : 'Warm'} | Yes | ${enqueue} | ${elapsed} | ${peak} |`));
    }
  }
  assert.equal(assessWarmClaim(evidence, 'enqueue-return').decision, 'reject-unmatched-endpoint');
  assert.equal(assessWarmClaim(evidence, 'results-ready').decision, 'no-speedup');
});

test('fails closed on wrong output, missing synchronization, missing peak, or a changed workload', () => {
  const snapshots = loadSnapshots(markdown);
  const { trials: [, warm] } = snapshots[1];
  const oracle = [-1, 0, 3, 3];
  assert.throws(() => summarize({ ...warm, output: [0, -1, 3, 3] }, oracle), /exact oracle/);
  assert.throws(() => summarize({ ...warm, events: warm.events.filter(([, name]) => name !== 'synchronized') }, oracle),
    /must synchronize/);
  assert.throws(() => summarize({ ...warm, peakBytes: undefined }, oracle), /measured high-water mark/);
  snapshots[1].conditions.input = [4, -1, 3, 0];
  assert.throws(() => replay(snapshots), /matched workload/);
});
