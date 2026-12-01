import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  reviewRecovery, reconcileRunCost, reviewPrecision, traceDesk, deskReplicationPrecision,
} from '../../../skills/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.mjs';

const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
const at = minute => `2031-04-01T00:${String(minute).padStart(2, '0')}:00.000Z`;
const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12);

test('held export, stale consumers and preventive retest advance on separate evidence', () => {
  const bad = digest('item,count\nclip,wrong\n');
  const corrected = digest('item,count\nclip,4\n');
  const plan = {
    owner: 'desk-owner', affectedRevision: 'worksheet-r1', revision: 'worksheet-r2', affectedDigest: bad, correctedDigest: corrected,
    containment: { owner: 'desk-owner', digest: bad, state: 'hold', receiptId: 'hold-note' },
    receipts: [
      { id: 'hold-note', at: at(7), claims: ['summary'], summary: 'Review note: hold the affected export and known derivatives.' },
      { id: 'worker-log', at: at(2), claims: ['summary'], summary: 'Worker log: processing interrupted during the export.' },
    ],
    cause: { hypothesis: 'A partial worksheet may have escaped the export check.' },
    prevention: { id: 'partial-export-test', owner: 'fixture-maintainer', revision: 'worksheet-r2', independentCheck: 'Reject the partial export on the corrected revision.' },
    consumers: [
      { id: 'derived-table', inputDigest: bad, digest: digest('table r1') },
      { id: 'draft-totals', inputDigest: bad, digest: digest('totals r1') },
      { id: 'scratch-note', inputDigest: null, digest: digest('scratch note') },
    ],
  };
  const qc = (checkId, target, time) => ({ passed: true, revision: plan.revision, digest: target,
    checkId, reviewer: 'fixture-checker', at: at(time) });
  const exportCheck = qc('export-qc', corrected, 10);
  const preventionCheck = qc('partial-export-test', corrected, 11);
  const rebuild = (id, text, time) => ({ id, inputDigest: corrected, digest: digest(text), at: at(time),
    check: qc('consumer-qc', digest(text), time + 1) });
  const table = rebuild('derived-table', 'table r2', 12);
  const totals = rebuild('draft-totals', 'totals r2', 14);

  const held = reviewRecovery(plan, {});
  assert.deepEqual(held.timeline.map(row => [row.receiptId, row.at]), [['worker-log', at(2)], ['hold-note', at(7)]]);
  assert.equal(held.cause.status, 'unverified');
  assert.deepEqual(held.containment, { ...plan.containment, at: at(7) });
  assert.equal(held.affectedDigest, bad);
  assert.equal(held.restoration.state, 'pending');
  assert.equal(reviewRecovery(plan, { exportCheck: { ...exportCheck, digest: bad } }).restoration.state, 'pending');
  assert.equal(reviewRecovery(plan, { exportCheck: { ...exportCheck, at: at(7) } }).restoration.state, 'pending');

  const restored = reviewRecovery(plan, { exportCheck, preventionCheck: { ...preventionCheck, revision: 'worksheet-r1' } });
  assert.deepEqual(restored.restoration, { state: 'checked', revision: plan.revision, digest: corrected, check: exportCheck });
  assert.deepEqual(restored.verifiedImpact.map(row => [row.id, row.state]), [['derived-table', 'held'], ['draft-totals', 'held']]);
  assert.deepEqual(restored.suspectedImpact.map(row => [row.id, row.state]), [['scratch-note', 'investigate']]);
  assert.equal(restored.prevention.status, 'open-pending-independent-retest');
  assert.equal(restored.verifiedImpactStatus, 'open');
  const partial = reviewRecovery(plan, { exportCheck, rebuilds: [table, { ...totals, check: { ...totals.check, at: totals.at } }] });
  assert.deepEqual(partial.verifiedImpact.map(row => row.state), ['recovery-checked', 'held']);
  assert.equal(partial.verifiedImpactStatus, 'open');
  const rebuilt = reviewRecovery(plan, { exportCheck, rebuilds: [table, totals] });
  assert.deepEqual(rebuilt.verifiedImpact.map(row => row.recoveredDigest), [table.digest, totals.digest]);
  assert.equal(rebuilt.verifiedImpactStatus, 'recovery-checked');
  assert.equal(rebuilt.prevention.status, 'open-pending-independent-retest');
  const retested = reviewRecovery(plan, { exportCheck, rebuilds: [table, totals], preventionCheck });
  assert.equal(retested.prevention.status, 'verified-in-fixture');
  assert.equal(retested.suspectedImpact[0].state, 'investigate');
});

test('reconcile three integer charges before emitting cost per usable output', () => {
  const sheet = {
    rule: 'equal-by-run-id-remainder-first', statementTotal: 216,
    runs: [{ id: 'run-a', usableOutputs: [{ id: 'a-1' }, { id: 'a-2' }] },
      { id: 'run-b', usableOutputs: [{ id: 'b-1' }] }],
    charges: [{ id: 'direct', kind: 'direct', amount: 90, run: 'run-a' },
      { id: 'shared', kind: 'shared', amount: 101, runs: ['run-b', 'run-a'] },
      { id: 'unknown', kind: 'unallocated', amount: 25, reason: 'run-reference-missing' }],
  };
  const joined = reconcileRunCost(sheet);
  assert.equal(joined.reconciled, true);
  assert.equal(joined.observedTotal, 216);
  assert.equal(joined.allocated, 191);
  assert.equal(joined.unallocatedTotal, 25);
  assert.deepEqual(joined.unallocated, [{ id: 'unknown', amount: 25, reason: 'run-reference-missing' }]);
  assert.deepEqual(joined.allocations[1].shares, [{ id: 'run-a', amount: 51 }, { id: 'run-b', amount: 50 }]);
  assert.deepEqual(joined.rates, { runs: [
    { id: 'run-a', allocated: 141, usableCount: 2, allocatedPerUsable: 70.5 },
    { id: 'run-b', allocated: 50, usableCount: 1, allocatedPerUsable: 50 },
  ], usableCount: 3, allocatedPerUsable: 191 / 3 });
  const mismatched = reconcileRunCost({ ...sheet, statementTotal: 215 });
  assert.equal(mismatched.reconciled, false);
  assert.equal(mismatched.rates, null);
});

test('retain four simulation cells, including missing and infeasible slots; split calibration and test', () => {
  const plan = {
    designSeed: 991, limit: 3, denominator: 'valid-binary-repeats',
    points: [{ id: 'p1', setting: 1, split: 'calibration', dataset: 'practice' },
      { id: 'p2', setting: 2, split: 'independent-test', dataset: 'frozen-test' },
      { id: 'p3', setting: 3, split: 'independent-test', dataset: 'frozen-test' },
      { id: 'p4', setting: 4, split: 'independent-test', dataset: 'frozen-test' }],
    slots: [['a', 'p1', 21], ['b', 'p1', 22], ['c', 'p2', 23], ['d', 'p2', 24], ['e', 'p2', 25],
      ['f', 'p3', 26], ['g', 'p3', 27], ['h', 'p4', 28]].map(([id, cell, seed]) => ({ id, cell, seed })),
  };
  const observations = [['a', 21, 'practice', 1], ['b', 22, 'practice', 1], ['c', 23, 'frozen-test', 0],
    ['d', 24, 'frozen-test', 1], ['f', 26, 'frozen-test', 0], ['g', 27, 'frozen-test', 0]]
    .map(([id, seed, dataset, value]) => ({ id, seed, dataset, value, state: 'valid' }));
  const report = reviewPrecision(plan, observations);
  assert.deepEqual(reviewPrecision(plan, [...observations].reverse()), report);
  assert.equal(report.designSeed, 991);
  assert.deepEqual(report.design.map(row => [row.id, row.feasible]), [['p1', true], ['p2', true], ['p3', true], ['p4', false]]);
  assert.deepEqual(report.calibrationFits.map(row => row.cell), ['p1']);
  assert.deepEqual(report.independentTests.map(row => row.cell), ['p2', 'p3', 'p4']);
  const all = [...report.calibrationFits, ...report.independentTests];
  assert.deepEqual(all.flatMap(row => row.repeats.map(({ id, cell, seed }) => ({ id, cell, seed }))), plan.slots);
  const [test2, , rejected] = report.independentTests;
  assert.equal(test2.planned, 3);
  assert.equal(test2.repeats[2].state, 'missing');
  assert.equal(test2.denominator, 'valid-binary-repeats');
  assert.equal(test2.n, 2);
  assert.equal(test2.rate, 0.5);
  near(test2.mcse, Math.sqrt(1 / 8));
  assert.equal(rejected.repeats[0].state, 'infeasible');
  assert.equal(rejected.mcse, null);
  assert.throws(() => reviewPrecision(plan, [...observations, { id: 'h', seed: 28, dataset: 'frozen-test', state: 'valid', value: 1 }]), /infeasible/);
  const leakage = { ...plan, points: plan.points.map(row => ({ ...row, dataset: 'same' })) };
  assert.throws(() => reviewPrecision(leakage, observations), /overlap/);
});

const arrivals = rows => rows.map(([id, at, service]) => ({ id, at, service }));
test('capacity-one event trace matches an independently calculated three-arrival example', () => {
  const seed = 73;
  const gap = seed % 3;
  const fixture = { seed, unit: 'tick', tieOrder: ['a', 'b', 'c'], arrivals: arrivals([
    ['a', 0, 4], ['b', gap, 2], ['c', gap + 2, 1],
  ]), eventCap: 12, timeCap: 12 };
  const result = traceDesk(fixture);
  assert.equal(result.state, 'complete');
  assert.deepEqual(result.events.map(row => [row.at, row.kind, row.id]), [
    [0, 'arrive', 'a'], [0, 'start', 'a'], [1, 'arrive', 'b'], [3, 'arrive', 'c'], [4, 'depart', 'a'],
    [4, 'start', 'b'], [6, 'depart', 'b'], [6, 'start', 'c'], [7, 'depart', 'c'],
  ]);
  assert.deepEqual(result.summary.departures, [
    { id: 'a', at: 4, wait: 0, timeInSystem: 4 }, { id: 'b', at: 6, wait: 3, timeInSystem: 5 },
    { id: 'c', at: 7, wait: 3, timeInSystem: 4 },
  ]);
  assert.equal(result.summary.maximumOccupancy, 3);
  assert.equal(result.summary.maximumWaiting, 2);
  assert.equal(traceDesk({ ...fixture, eventCap: 9 }).state, 'complete');
  assert.equal(traceDesk({ ...fixture, eventCap: 8 }).summary, null);
  const horizon = traceDesk({ ...fixture, timeCap: 7 });
  assert.equal(horizon.state, 'time-cap');
  assert.equal(horizon.summary, null);
});

test('zero-time cycle stops without summary; four warm-up-excluded replication means set precision', () => {
  const runs = [301, 302, 303, 304].map(seed => ({ seed, unit: 'tick', tieOrder: ['warm', 'a', 'b'],
    arrivals: arrivals([['warm', 0, 1], ['a', 2, seed % 4 || 4], ['b', 3, 1]]), eventCap: 12, timeCap: 12, warmup: 2 }));
  const loop = { ...runs[0], zeroTimeCycle: true, eventCap: 5 };
  const stopped = traceDesk(loop);
  assert.equal(stopped.state, 'event-cap');
  assert.equal(stopped.summary, null);
  assert.deepEqual(stopped.events, Array.from({ length: 5 }, () => ({ at: 0, kind: 'self-loop' })));
  const series = deskReplicationPrecision(runs);
  assert.deepEqual(series.traces.map(row => row.seed), [301, 302, 303, 304]);
  assert.ok(series.traces.every(row => row.state === 'complete'));
  assert.deepEqual(series.traces.map(row => row.summary.includedIds), Array.from({ length: 4 }, () => ['a', 'b']));
  assert.deepEqual(series.means, [0, 0.5, 1, 1.5]);
  assert.equal(series.denominator, 'replication-means');
  assert.equal(series.n, 4);
  assert.equal(series.mean, 0.75);
  near(series.se, Math.sqrt(5 / 48));
  const incomplete = deskReplicationPrecision([loop, ...runs.slice(1)]);
  assert.equal(incomplete.means[0], null);
  assert.equal(incomplete.se, null);
});
