import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { replayHeldHarvest } from '../../../skills/research-scholarly-search/scripts/check-held-harvest-tombstone-replay.mjs';

const metadata = (id, sourceDate, title) => ({ id, kind: 'metadata', sourceDate, title });
const deleted = (id, sourceDate) => ({ id, kind: 'deleted', sourceDate });
const pack = value => {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const source = 'synthetic-catalog';
const overlap = metadata('record-01', '2026-07-01', 'A held metadata row');
const before = metadata('record-02', '2026-07-02', 'Before deletion');
const firstValue = {
  source, page: 1, capturedOn: '2026-07-08', parentSha256: null,
  requestedCursor: null, nextCursor: 'synthetic-page-2', rows: [overlap, before],
};
const first = pack(firstValue);
const secondValue = {
  source, page: 2, capturedOn: '2026-07-10', parentSha256: first.sha256,
  requestedCursor: 'synthetic-page-2', nextCursor: 'synthetic-page-3',
  rows: [overlap, metadata('record-01', '2026-07-09', 'A revised metadata row'),
    deleted('record-02', '2026-07-09'), before,
    metadata('record-020', '2026-07-09', 'A distinct identifier')],
};
const second = pack(secondValue);
const expiryValue = {
  source, afterPage: 2, batchSha256: second.sha256, cursor: 'synthetic-page-3',
  observedOn: '2026-07-11', status: 'expired',
};
const expiry = pack(expiryValue);

const resumeAt = (page, input, cursor, state, expiry = null) => ({
  afterPage: page, lastBatchSha256: input.sha256, savedCursor: cursor, state, expiry,
});

test('saved batches and expiry receipt use stable byte pins', () => {
  assert.deepEqual([first.sha256, second.sha256, expiry.sha256], [
    '30033153916ae4d957d2f149a69bc4d3b6d7d6f692d9cedae12f4c592f18dcf5',
    'd5f878256818cb2e4d55ee14a3a8ae4661a0d54a39a3ad8f2112c34cd1908d28',
    'e3eb974ce639cac12aaf5668f5cc17ce5eb2396c2451cf2915b914e910ab5494',
  ]);
});

test('interruption exposes the exact saved cursor and pinned parent, not completeness', () => {
  const report = replayHeldHarvest({ first });
  assert.equal(report.complete, false);
  assert.deepEqual(report.resume, resumeAt(1, first, 'synthetic-page-2', 'pending'));
  assert.deepEqual(report.records.map(record => record.current.kind), ['metadata', 'metadata']);
});

test('resumed overlap retains dated history, applies one exact deletion, and records expiry', () => {
  const report = replayHeldHarvest({ first, second, expiry });
  assert.equal(report.source, source);
  assert.deepEqual(report.batchSha256s, [first.sha256, second.sha256]);
  assert.equal(report.complete, false);
  assert.deepEqual(report.resume, resumeAt(2, second, 'synthetic-page-3', 'expired', {
    ...expiryValue, sha256: expiry.sha256,
  }));
  const [updated, removed, distinct] = report.records;
  assert.deepEqual(report.records.map(record => [record.source, record.id]),
    [[source, 'record-01'], [source, 'record-02'], [source, 'record-020']]);
  assert.deepEqual(updated.history.map(row => [row.decision, row.sourceDate, row.capturedOn, row.sha256]), [
    ['applied', '2026-07-01', '2026-07-08', first.sha256],
    ['repeat', '2026-07-01', '2026-07-10', second.sha256],
    ['applied', '2026-07-09', '2026-07-10', second.sha256],
  ]);
  assert.equal(updated.current.title, 'A revised metadata row');
  assert.deepEqual(removed.current, { ...deleted('record-02', '2026-07-09'),
    page: 2, capturedOn: '2026-07-10', sha256: second.sha256, decision: 'applied' });
  assert.deepEqual(removed.history.map(row => [row.kind, row.decision, row.sourceDate, row.page]), [
    ['metadata', 'applied', '2026-07-02', 1],
    ['deleted', 'applied', '2026-07-09', 2],
    ['metadata', 'suppressed-by-tombstone', '2026-07-02', 2],
  ]);
  assert.equal(distinct.current.kind, 'metadata');
  assert.deepEqual(replayHeldHarvest({ first, second, expiry }), report);
});

test('a later-dated upsert also cannot clear a held tombstone', () => {
  const rows = [...secondValue.rows, metadata('record-02', '2026-07-10', 'Unconfirmed return')];
  const report = replayHeldHarvest({ first, second: pack({ ...secondValue, rows }) });
  assert.equal(report.records[1].current.kind, 'deleted');
  assert.equal(report.records[1].history.at(-1).decision, 'suppressed-by-tombstone');
});

test('without expiry or terminal receipt, the next cursor remains pending', () => {
  const report = replayHeldHarvest({ first, second });
  assert.equal(report.complete, false);
  assert.deepEqual(report.resume, resumeAt(2, second, 'synthetic-page-3', 'pending'));
  const terminal = pack({ ...secondValue, nextCursor: null });
  assert.deepEqual(replayHeldHarvest({ first, second: terminal }).resume, resumeAt(2, terminal, null, 'terminal'));
  assert.equal(replayHeldHarvest({ first, second: terminal }).complete, true);
  assert.throws(() => replayHeldHarvest({ first, second: terminal, expiry }), /Expiry receipt does not match/);
});

test('rejects an unrelated source, wrong cursor and stale parent even with valid byte pins', () => {
  for (const change of [{ source: 'unrelated-source' }, { requestedCursor: 'wrong' }, { parentSha256: '0'.repeat(64) }]) {
    assert.throws(() => replayHeldHarvest({ first, second: pack({ ...secondValue, ...change }) }), /does not match checkpoint/);
  }
});

test('rejects expiry not bound to the exact last checkpoint and source date', () => {
  for (const change of [{ cursor: 'synthetic-page-2' }, { batchSha256: first.sha256 },
    { source: 'unrelated-source' }, { observedOn: '2026-07-09' }, { afterPage: 1 }]) {
    assert.throws(() => replayHeldHarvest({ first, second, expiry: pack({ ...expiryValue, ...change }) }), /does not match checkpoint/);
  }
});

test('fails closed on changed bytes, oversized data, and malformed tombstones', () => {
  assert.throws(() => replayHeldHarvest({ first, second: { ...second, bytes: Buffer.concat([second.bytes, Buffer.from(' ')]) } }), /Mismatched second batch pin/);
  assert.throws(() => replayHeldHarvest({ first: { ...first, bytes: Buffer.alloc(65537) } }), /Invalid first batch bytes/);
  for (const row of [{ ...deleted('record-02', '2026-07-09'), title: 'unexpected' }, deleted('record-02', '2026-02-29')]) {
    assert.throws(() => replayHeldHarvest({ first, second: pack({ ...secondValue, rows: [row] }) }), /Invalid (row shape|metadata or tombstone row)/);
  }
});
