import assert from 'node:assert/strict';
import test from 'node:test';
import { digest, discrepancies, headroom, historicalRates, leaderboard, lowBitPair, samplingReplay } from '../../skills/research-algorithm-benchmarking/scripts/check-leaderboard-low-bit-and-baseline-replays.mjs';

function evidence(t, report, rejected = []) {
  const output = { case: t.name, rejected, report };
  t.diagnostic(JSON.stringify(output));
  t.diagnostic(`output SHA-256: ${digest(output)}`);
}

const seed = 17;
const conditions = { split: 'held-out-17', testIds: ['t1', 't2'], workload: 'toy-17', preprocessing: 'p1', evaluator: 'e1', seed };
const baseline = { conditions, tokenizer: 'toy-tokenizer', bits: 32, baseHash: digest([seed, 3]),
  quality: 0.875, peakMiB: 128, itemsPerSecond: 40 };
const observation = { conditions: structuredClone(conditions), tokenizer: baseline.tokenizer,
  quality: 0.75, peakMiB: 32, itemsPerSecond: 60 };
const deltas = { quality: -0.125, peakMiB: -96, itemsPerSecond: 20 };

test('F1 leaderboard: six snapshots, separate protocols and unknown rank', t => {
  const methods = ['a', 'b', 'c'];
  const snapshots = [[30, 20, 10], [24, 20, 16], [23, 19, 17], [8, 7, 6], [9, 6], [6, 6, 5]]
    .map((scores, i) => ({ id: `s${i + 1}`, protocol: i < 3 ? 'p1' : 'p2',
      scores: Object.fromEntries(scores.map((score, j) => [methods[j], score + seed])) }));
  const report = leaderboard(snapshots, methods);
  assert.deepEqual(report.points.map(point => point.spread), [20, 8, 6, 2, null, 1]);
  assert.deepEqual(report.points[4].ranks, { a: 1, b: 2, c: null });
  assert.deepEqual(report.points[5].ranks, { a: 1, b: 1, c: 3 });
  assert.deepEqual(report.transitions.map(row => [row.from, row.to, row.state]), [
    ['s1', 's2', 'compression'], ['s2', 's3', 'compression'], ['s3', 's4', 'protocol-change'],
    ['s4', 's5', 'incomplete-cohort'], ['s5', 's6', 'incomplete-cohort'],
  ]);
  evidence(t, report);
});

test('F1 adapter: rejects wrong base, unsupported config and unmatched split', t => {
  const candidate = { ...observation, adapterBaseHash: baseline.baseHash, config: { bits: 4, backend: 'toy-adapter' } };
  assert.throws(() => lowBitPair(baseline, { ...candidate, adapterBaseHash: digest([seed, 4]) }, 'adapter'), /wrong-base adapter/);
  assert.throws(() => lowBitPair(baseline, { ...candidate, config: { ...candidate.config, bits: 3 } }, 'adapter'), /unsupported quantization/);
  assert.throws(() => lowBitPair(baseline, { ...candidate, conditions: { ...conditions, split: 'other' } }, 'adapter'), /conditions mismatch/);
  const report = lowBitPair(baseline, candidate, 'adapter');
  assert.equal(report.split, 'held-out-17');
  assert.deepEqual(report.delta, deltas);
  evidence(t, report, ['wrong-base adapter', 'unsupported quantization configuration', 'unmatched split']);
});

test('F1 calibrated: rejects group size, overlap and tokenizer mismatch before corrected comparison', t => {
  const candidate = { ...observation, calibrationIds: ['c1'], config: { bits: 4, backend: 'toy-calibrated', groupSize: 8 } };
  assert.throws(() => lowBitPair(baseline, { ...candidate, config: { ...candidate.config, groupSize: 7 } }, 'calibrated'), /unsupported quantization/);
  assert.throws(() => lowBitPair(baseline, { ...candidate, calibrationIds: ['c1', 't2'] }, 'calibrated'), /calibration\/test overlap/);
  assert.throws(() => lowBitPair(baseline, { ...candidate, tokenizer: 'wrong' }, 'calibrated'), /tokenizer mismatch/);
  const report = lowBitPair(baseline, candidate, 'calibrated');
  assert.deepEqual(report.delta, deltas);
  evidence(t, report, ['unsupported group size', 'calibration/test overlap', 'tokenizer mismatch']);
});

test('F1 converted: pins both artifacts, computes toy output and blocks wrong tokenizer', t => {
  const source = [1.125, -0.875];
  const converted = source.map(weight => Math.round(weight * 2) / 2);
  const artifacts = { source, converted, input: [seed, 2] };
  const receipt = { source: digest(source), converted: digest(converted) };
  const candidate = { ...observation, receipt, config: { bits: 4, backend: 'toy-converted' } };
  assert.notEqual(receipt.source, receipt.converted);
  assert.throws(() => lowBitPair(baseline, { ...candidate, tokenizer: 'wrong' }, 'converted', artifacts), /tokenizer mismatch/);
  assert.throws(() => lowBitPair(baseline, candidate, 'converted', { ...artifacts, source: [1, -0.875] }), /conversion receipt mismatch/);
  assert.throws(() => lowBitPair(baseline, candidate, 'converted', { ...artifacts, converted: [1, 0] }), /conversion receipt mismatch/);
  const report = lowBitPair(baseline, candidate, 'converted', artifacts);
  assert.deepEqual(report.conversion, { ...receipt, referenceOutput: 17.375, candidateOutput: 15, outputDelta: -2.375 });
  assert.deepEqual(report.delta, deltas);
  evidence(t, report, ['tokenizer mismatch', 'source digest mismatch', 'converted digest mismatch']);
});

test('F2 assisted sampling: per-seed frequency gates precede latency and proposal acceptance', t => {
  const report = samplingReplay();
  assert.deepEqual(report.greedy, { ordinary: 0, proposal: 1, assisted: 0 });
  assert.deepEqual(report.runs.map(run => run.seed), [17, 29, 53]);
  assert.equal(report.tolerance, 0.04);
  assert.equal(report.drawsPerSeed, 2048);
  for (const { ordinary, assisted, accepted } of report.runs) {
    assert.ok(accepted > 0 && accepted < report.drawsPerSeed);
    for (const counts of [ordinary, assisted]) {
      assert.equal(counts.reduce((sum, count) => sum + count, 0), report.drawsPerSeed);
      assert.ok(counts.every((count, i) => Math.abs(count / report.drawsPerSeed - report.target[i]) <= 0.04));
    }
  }
  const { accepted, attempts, rate } = report.proposalAcceptance;
  assert.equal(attempts, 6144);
  assert.equal(rate, accepted / attempts);
  assert.ok(Math.abs(rate - 0.625) <= 0.04);
  assert.equal(report.latency.ordinary, 5);
  assert.equal(report.latency.assisted, 4 + 2 * (attempts - accepted) / attempts);
  evidence(t, report);
});

test('F2 historical baseline: normalizes four records with an explicit missing-denominator exclusion', t => {
  const report = historicalRates([
    { id: 'year-1', count: 51 + seed, duration: 2, unit: 's' },
    { id: 'year-2', count: 1783 + seed, duration: 1, unit: 'min' },
    { id: 'year-3', count: 3 + seed, duration: 500, unit: 'ms' },
    { id: 'year-4', count: seed, unit: 's' },
  ]);
  assert.deepEqual(report, { basis: 'items/s', normalized: [
    { id: 'year-1', itemsPerSecond: 34 }, { id: 'year-2', itemsPerSecond: 30 }, { id: 'year-3', itemsPerSecond: 40 },
  ], excluded: [{ id: 'year-4', reason: 'missing time denominator' }],
  headroom: { status: 'unknown', reason: 'no supported ceiling' } });
  evidence(t, report);
});

test('F2 discrepancies: matched material change and hardware confound remain distinct', t => {
  const conditions = { hardware: 'mock-hw-a', workload: 'toy', split: 'test', metric: 'throughput', unit: 'items/s', timingBoundary: 'completion' };
  const reference = { id: 'reference', value: 60, bounds: [58, 62], conditions };
  const matched = { id: 'matched', value: 75, bounds: [73, 77], conditions: { ...conditions } };
  const confounded = { id: 'changed-hardware', value: 90, bounds: [87, 93], conditions: { ...conditions, hardware: 'mock-hw-b' } };
  const report = discrepancies(reference, [matched, confounded], 10);
  assert.deepEqual(report.reports, [
    { reference: 'reference', candidate: 'matched', value: 15, interval: [11, 19], conditionDifferences: [],
      status: 'matched-material', explanation: 'cause not independently verified' },
    { reference: 'reference', candidate: 'changed-hardware', value: 30, interval: [25, 35], conditionDifferences: ['hardware'],
      status: 'descriptive-confounded', explanation: 'condition differences block causal attribution' },
  ]);
  assert.equal(discrepancies(reference, [matched], 11).reports[0].status, 'materiality-not-established');
  evidence(t, report);
});

test('F2 headroom: demonstrated and theoretical gaps retain separate applicability', t => {
  const report = headroom(60, [
    { kind: 'demonstrated', limit: 80, applicability: 'declared same workload and hardware; repeatability unverified' },
    { kind: 'theoretical', limit: 100, applicability: 'idealized absence of stalls and overhead' },
  ]);
  assert.deepEqual(report, { observed: 60, unit: 'items/s', gaps: [
    { kind: 'demonstrated', limit: 80, gap: 20, applicability: 'declared same workload and hardware; repeatability unverified' },
    { kind: 'theoretical', limit: 100, gap: 40, applicability: 'idealized absence of stalls and overhead' },
  ] });
  evidence(t, report);
});
