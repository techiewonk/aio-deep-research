import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { auditPulseClock, auditImageMetadata, reconcileExports } from '../../skills/research-data-quality-audit/scripts/check-pulse-clock-imaging-and-export-reconciliation.mjs';
import { auditSnapshots } from '../../skills/research-data-quality-audit/scripts/check-archive-recording-tile-and-snapshot-audits.mjs';

const pin = value => {
  const bytes = JSON.stringify(value);
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};

test('F-4683e6c0d3f66daa: pulse clock does not bridge a gap or use the wrong declared rate', () => {
  const samples = [0, 2000].flatMap(start => Array.from({ length: 11 }, (_, i) => ({
    atMs: start + i * 100, level: i % 5 === 0 ? 1 : 0
  })));
  const settings = { tickMs: 100, declaredHz: 8, samples, events: [
    { id: 'before', atMs: 1000 }, { id: 'gap', atMs: 1500 }, { id: 'after', atMs: 2000 }, { id: 'outside', atMs: 3100 }
  ] };
  const result = auditPulseClock(settings);
  assert.equal(result.measuredHz, 10);
  assert.deepEqual(result.issues, ['sampling-rate-mismatch']);
  assert.deepEqual(result.alignments, [
    { id: 'before', status: 'in-segment', segment: 0 }, { id: 'gap', status: 'gap', segment: null },
    { id: 'after', status: 'in-segment', segment: 1 }, { id: 'outside', status: 'outside', segment: null }
  ]);
  assert.deepEqual(result.features, [
    { startMs: 0, endMs: 1000, pulseRate: { value: 2, unit: 'Hz' } },
    { startMs: 2000, endMs: 3000, pulseRate: { value: 2, unit: 'Hz' } }
  ]);
  assert.deepEqual(auditPulseClock({ ...settings, declaredHz: 10 }).issues, []);
  const isolated = auditPulseClock({ ...settings, samples: [samples[0], samples.at(-1)] });
  assert.deepEqual(isolated.issues, ['sampling-rate-unassessed']);
  assert.deepEqual(isolated.features.map(item => item.pulseRate), [null, null]);
  assert.throws(() => auditPulseClock({ ...settings, samples: [samples[0], { atMs: 110, level: 1 }] }), /sample grid/);
});

test('F-4683e6c0d3f66daa: derived metadata blocks comparison and subject-level validation', () => {
  const contract = { space: 'grid-a', preprocessingRevision: 'prep-1', maxReferenceLagDays: 4 };
  const train = { id: 'scan-a', subject: 'toy-a', split: 'train', space: 'grid-a', preprocessingRevision: 'prep-1',
    acquisitionDay: 5, referenceDay: 9 };
  const affected = { id: 'scan-b', subject: 'toy-a', split: 'validation', space: 'grid-b', acquisitionDay: 10, referenceDay: 15 };
  const result = auditImageMetadata(contract, [train, affected]);
  assert.equal(result.splitUnit, 'subject');
  assert.equal(result.timeOrigin, 'acquisitionDay');
  assert.deepEqual(result.provenanceGaps, [
    { id: 'scan-b', field: 'space', reason: 'incompatible-space', expected: 'grid-a', observed: 'grid-b' },
    { id: 'scan-b', field: 'preprocessingRevision', reason: 'missing' }
  ]);
  assert.deepEqual(result.issues, [
    { subject: 'toy-a', scans: ['scan-a', 'scan-b'], field: 'subject', reason: 'split-overlap' },
    { id: 'scan-b', field: 'referenceDay', reason: 'late-reference', lagDays: 5 }
  ]);
  assert.equal(result.comparisonAllowed, false);
  assert.equal(result.validationAllowed, false);
  const sameSpace = { ...affected, space: 'grid-a', preprocessingRevision: 'prep-1' };
  const splitOnly = auditImageMetadata(contract, [train, { ...sameSpace, referenceDay: 14 }]);
  assert.deepEqual(splitOnly.issues.map(issue => issue.reason), ['split-overlap']);
  assert.equal(splitOnly.comparisonAllowed, true);
  assert.equal(splitOnly.validationAllowed, false);
  const timeOnly = auditImageMetadata(contract, [train, { ...sameSpace, subject: 'toy-b' }]);
  assert.deepEqual(timeOnly.issues.map(issue => issue.reason), ['late-reference']);
  assert.equal(timeOnly.validationAllowed, false);
  assert.equal(auditImageMetadata(contract, [train, { ...sameSpace, subject: 'toy-b', referenceDay: 14 }]).validationAllowed, true);
});

test('F-4683e6c0d3f66daa: pinned exports partition all IDs; only finished disjoint coverage publishes a combined fraction', () => {
  const row = (id, value = 'blue', effectiveDay = 4, inScope = true) => ({ id, value, effectiveDay, inScope });
  const left = pin(['a', 'b', 'c', 'd', 'e'].map(id => row(id)));
  const right = pin([row('a'), row('b', 'blue', 5), row('c', 'blue', 4, false), row('e', 'red')]);
  const ledger = reconcileExports(left, right);
  assert.deepEqual(ledger.pins, { left: left.sha256, right: right.sha256 });
  assert.deepEqual(ledger.rows, [
    { id: 'a', disposition: 'matched', presentIn: 'both' }, { id: 'b', disposition: 'timing', presentIn: 'both' },
    { id: 'c', disposition: 'scope', presentIn: 'both' }, { id: 'd', disposition: 'missing', presentIn: 'left' },
    { id: 'e', disposition: 'unexplained', presentIn: 'both' }
  ]);
  assert.deepEqual(ledger.counts, { matched: 1, timing: 1, scope: 1, missing: 1, unexplained: 1 });
  assert.deepEqual(ledger.totals, { left: 5, right: 4, union: 5 });
  assert.equal(Object.values(ledger.counts).reduce((a, b) => a + b), ledger.totals.union);
  assert.throws(() => reconcileExports(left, { ...right, bytes: `${right.bytes} ` }), /export pin/);
  assert.throws(() => reconcileExports(pin([row('a'), row('a')]), right), /duplicate/);
  assert.deepEqual(reconcileExports(right, left).rows.at(-1), { id: 'd', disposition: 'missing', presentIn: 'right' });

  const ids = Array.from({ length: 12 }, (_, i) => `record-${i}`);
  const expected = pin({ cutoff: 4, rows: ids.map(id => ({ id })) });
  const observed = pin(ids.map((id, i) => i === 1 ? { id, kind: 'closed-no-match' } :
    { id, kind: 'observed', at: i === 11 ? 5 : 4 }));
  const cohorts = [
    { id: 'first', members: ids.slice(0, 2), window: 'finalized' },
    { id: 'second', members: ids.slice(2), window: 'finalized' }
  ];
  const final = auditSnapshots(expected, observed, pin(cohorts));
  assert.deepEqual(final.parts.map(({ numerator, denominator }) => [numerator, denominator]), [[1, 2], [9, 10]]);
  assert.deepEqual(final.total, { numerator: 10, denominator: 12, residual: 2 });
  const overlap = auditSnapshots(expected, observed, pin([cohorts[0], { ...cohorts[1], members: [ids[0], ...ids.slice(2)] }]));
  assert.deepEqual(overlap.blockers, [{ id: ids[0], reason: 'overlap' }]);
  assert.equal(overlap.total, null);
  const pending = auditSnapshots(expected, observed, pin([cohorts[0], { ...cohorts[1], window: 'pending' }]));
  assert.deepEqual(pending.blockers, [{ cohort: 'second', reason: 'pending' }]);
  assert.equal(pending.total, null);
  const partial = auditSnapshots(expected, observed, pin([cohorts[0]]));
  assert.equal(partial.blockers.length, 10);
  assert.ok(partial.blockers.every(({ reason }) => reason === 'out-of-scope'));
  assert.equal(partial.total, null);
});
