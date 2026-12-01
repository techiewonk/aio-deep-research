import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  auditToyInventory, readToySlice, writeToyArray,
} from '../../skills/research-data-quality-audit/scripts/check-toy-chunked-array.mjs';
import {
  auditCrosswalk, auditCuration, compatibilityReceipt,
} from '../../skills/research-data-quality-audit/scripts/check-declared-compatibility-and-lineage.mjs';

const layout = {
  shape: [2, 2, 5], chunks: [2, 1, 2],
  axes: [
    { name: 'room', coordinates: ['room-a', 'room-b'] },
    { name: 'shift', coordinates: ['am', 'pm'] },
    { name: 'slot', coordinates: [10, 20, 30, 40, 50] },
  ],
  units: 'minutes', codec: 'json-number-array', fill: -1,
};
const arrayFixture = () => writeToyArray(layout, Array.from({ length: 20 }, (_, i) =>
  i === 9 || i === 19 ? -1 : i));

function tracingReader(store, reads) {
  return id => { reads.push(id); return store.get(id); };
}

test('selective three-dimensional slice binds coordinates, units and integrity across a boundary', () => {
  const { manifest, store } = arrayFixture();
  const observed = structuredClone(layout);
  const reads = [];
  const read = tracingReader(store, reads);
  const slice = () => readToySlice(manifest, observed, read, [0, 0, 1], [2, 1, 3]);
  store.delete('0,1,0'); // Unrelated loss must not affect the slice.
  assert.deepEqual(slice(), {
    units: 'minutes', values: [1, 2, 11, 12], axes: [layout.axes[0],
      { name: 'shift', coordinates: ['am'] }, { name: 'slot', coordinates: [20, 30] }],
  });
  assert.deepEqual(reads, ['0,0,0', '0,0,1']);
  reads.length = 0;
  const required = store.get('0,0,1');
  store.set('0,0,1', '[2,3,12,99]'); // Still decodes and has the expected shape.
  assert.throws(slice, /corrupt chunk 0,0,1/);
  assert.deepEqual(reads, ['0,0,0', '0,0,1']);
  reads.length = 0;
  store.delete('0,0,1');
  assert.throws(slice, /missing chunk 0,0,1/);
  assert.deepEqual(reads, ['0,0,0', '0,0,1']);
  store.set('0,0,1', required);
  reads.length = 0;
  [observed.axes[0], observed.axes[1]] = [observed.axes[1], observed.axes[0]];
  assert.deepEqual(observed.shape, manifest.layout.shape);
  assert.equal(observed.codec, manifest.layout.codec);
  assert.throws(slice, /layout mismatch/);
  assert.deepEqual(reads, []);
});

test('inventory distinguishes a missing chunk from a present all-fill edge chunk among six', () => {
  const { manifest, store } = arrayFixture();
  const observed = structuredClone(layout);
  store.delete('0,1,0');
  const reads = [];
  const read = tracingReader(store, reads);
  assert.deepEqual(auditToyInventory(manifest, observed, read), [
    { id: '0,0,0', status: 'present' }, { id: '0,0,1', status: 'present' }, { id: '0,0,2', status: 'present' },
    { id: '0,1,0', status: 'missing' }, { id: '0,1,1', status: 'present' }, { id: '0,1,2', status: 'all-fill' },
  ]);
  assert.equal(reads.length, 6);
  observed.axes[0].name = 'zone';
  assert.throws(() => auditToyInventory(manifest, observed, read), /layout mismatch/);
  assert.equal(reads.length, 6);
});

const plan = {
  build: 'schedule-v2', interval: 'half-open', expectedBatches: ['sheet-a', 'sheet-b', 'sheet-c'],
  definition: 'filled seats', scope: 'all workshops',
  families: new Map([['allocation', ['morning', 'noon', 'evening']]]),
};
const rows = [
  { ...planRow(), endpoint: 'morning', status: 'reported', value: 0 },
  { ...planRow(), endpoint: 'noon', status: 'suppressed-low-coverage' },
  { ...planRow(), endpoint: 'evening', status: 'reported', value: 4, build: 'schedule-v1' },
];
function planRow() {
  return { build: plan.build, interval: plan.interval, definition: plan.definition, scope: plan.scope,
    family: 'allocation', units: 'seats' };
}

test('compatibility receipt withholds totals and retains denominator, suppression and family distinctions', () => {
  const manifests = [
    { batch: 'sheet-a', build: plan.build, interval: plan.interval, sampleIds: ['ticket-1', 'ticket-2'] },
    { batch: 'sheet-b', build: plan.build, interval: 'closed', sampleIds: ['ticket-2', 'ticket-3'] },
  ];
  const receipt = compatibilityReceipt(plan, manifests, rows);
  assert.equal(receipt.manifestCompatible, false);
  assert.deepEqual(receipt.repeatedSamples, ['ticket-2']);
  assert.deepEqual(receipt.missingBatches, ['sheet-c']);
  assert.deepEqual(receipt.incompatibleBatches, [
    { batch: 'sheet-b', build: 'schedule-v2', interval: 'closed', issues: ['incompatible-interval'] },
  ]);
  assert.equal(receipt.pooledCount, null);
  assert.equal(receipt.completeReadVerified, false);
  assert.equal(receipt.roundTripVerified, false);
  assert.deepEqual(receipt.results.map(({ eligible, units, family, status, value, issues }) =>
    ({ eligible, units, family, status, value, issues })), [
    { eligible: true, units: 'seats', family: 'allocation', status: 'reported', value: 0, issues: [] },
    { eligible: false, units: 'seats', family: 'allocation', status: 'suppressed-low-coverage', value: null, issues: ['not-reported'] },
    { eligible: false, units: 'seats', family: 'allocation', status: 'reported', value: 4, issues: ['incompatible-build'] },
  ]);
  assert.deepEqual(receipt.familyAccounting, [{ family: 'allocation', members: [
    { endpoint: 'morning', eligibleRows: 1, excludedRows: 0 },
    { endpoint: 'noon', eligibleRows: 0, excludedRows: 1 },
    { endpoint: 'evening', eligibleRows: 0, excludedRows: 1 },
  ] }]);
  const aligned = compatibilityReceipt(plan, plan.expectedBatches.map(batch => ({
    batch, build: plan.build, interval: plan.interval, sampleIds: [batch],
  })), [rows[0], { ...rows[0], definition: 'reserved seats', scope: 'selected workshops' }]);
  assert.equal(aligned.manifestCompatible, true);
  assert.equal(aligned.completeReadVerified, false);
  assert.equal(aligned.roundTripVerified, false);
  assert.equal(aligned.pooledEffect, null);
  assert.equal(aligned.results[1].definition, 'reserved seats');
  assert.equal(aligned.results[1].scope, 'selected workshops');
  assert.deepEqual(aligned.results[1].issues, ['unverified-alignment']);
});

test('classroom simulator curation detects equal-count ID replacement, drift, and export divergence', () => {
  const acquired = [
    { id: 'trace-12', channel: 'board-left', samples: [2, -2, 3, -1] },
    { id: 'trace-25', channel: 'board-right', samples: [1, -1, 1, -1] },
  ];
  const drift = ([a, b, c, d]) => (c + d - a - b) / 2;
  const reviewed = acquired.map(({ id, channel, samples }, i) => ({
    id, channel, decision: i === 0 ? 'keep' : 'exclude', drift: drift(samples),
  }));
  const clean = [{ id: 'trace-12', channel: 'board-left' }];
  const accepted = auditCuration(acquired, reviewed, clean, 0.5);
  assert.deepEqual(accepted, { acquired: 2, reviewed: 2, exported: 1, expectedExport: 1,
    keptIds: ['trace-12'], driftingIds: ['trace-12'], issues: [], accepted: true });
  const renumbered = auditCuration(acquired, reviewed, [{ ...clean[0], id: 'trace-1' }], 0.5);
  assert.equal(renumbered.exported, renumbered.expectedExport);
  assert.equal(renumbered.accepted, false);
  assert.deepEqual(renumbered.issues, [
    { code: 'unexpected-export-id', id: 'trace-1' }, { code: 'missing-kept-id', id: 'trace-12' },
  ]);
  const misaligned = auditCuration(acquired, reviewed, [
    { ...clean[0], channel: 'board-right' }, { id: 'trace-25', channel: 'board-right' },
  ], 0.5);
  assert.equal(misaligned.accepted, false);
  assert.deepEqual(misaligned.issues, [
    { code: 'misaligned-export-channel', id: 'trace-12' }, { code: 'excluded-id-reappeared', id: 'trace-25' },
  ]);
});

test('fictional dialect crosswalk keeps distinct identities and locators even with an unmatched feature', () => {
  const labels = new Map([['Marsh Fictional', 'dialect-1'], ['Hill Fictional', 'dialect-2']]);
  const features = new Map([['word-order', 'feature-1']]);
  const corpus = [
    { dialect: 'Marsh Fictional', feature: 'word-order', locator: 'class-reader:p2:l5' },
    { dialect: 'Hill Fictional', feature: 'word-order', locator: 'class-reader:p3:l4' },
    { dialect: 'Marsh Fictional', feature: 'unmapped', locator: 'class-reader:p2:l8' },
  ];
  const audit = auditCrosswalk(labels, features, corpus);
  assert.deepEqual(audit.dialectIds, ['dialect-1', 'dialect-2']);
  assert.deepEqual(audit.mapped.map(row => [row.dialectId, row.locator]), [
    ['dialect-1', 'class-reader:p2:l5'], ['dialect-2', 'class-reader:p3:l4'], ['dialect-1', 'class-reader:p2:l8'],
  ]);
  assert.deepEqual(audit.unmatched, [{ ...corpus[2], dialectId: 'dialect-1', featureId: null }]);
  assert.equal(audit.pooledAllowed, false);
  assert.equal(auditCrosswalk(labels, features, corpus.slice(0, 2)).pooledAllowed, false);
  assert.equal(auditCrosswalk(labels, features, corpus.slice(0, 1)).pooledAllowed, true);
});
