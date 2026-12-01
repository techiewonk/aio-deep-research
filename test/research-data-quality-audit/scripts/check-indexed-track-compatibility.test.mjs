import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildToyIndex, compareToyTracks, queryToyIndex, summarizeToyTrack,
} from '../../../skills/research-data-quality-audit/scripts/check-indexed-track-compatibility.mjs';

const half = '[start,end)';
const closed = '[first,last]';
const assembly = 'FX-001';
const other = 'FX-002';
const axis = 'slot-strip';
const window = (start, end, endpoints = half, reference = assembly) => ({ reference, axis, start, end, endpoints });
const row = (id, start, end, value, endpoints = half, reference = assembly) => ({
  id, ...window(start, end, endpoints, reference), value,
});
const file = (intervals, { reference = assembly, normalization = 'toy-count', length = 8 } = {}) =>
  JSON.stringify({ reference, axis, length, normalization, intervals });
const compare = (left, right) => compareToyTracks(left, buildToyIndex(left), right, buildToyIndex(right));

test('5545e8d9 original: flag overlaps and mixed assemblies; plot accepted segments only', () => {
  const segments = file([row('alpha', 0, 2, 7), row('beta', 1, 4, 9), row('gamma', 4, 7, 2)]);
  const receipt = summarizeToyTrack(segments, buildToyIndex(segments));
  assert.equal(receipt.status, 'checked');
  assert.deepEqual(receipt.overlaps, [['alpha', 'beta']]);
  assert.deepEqual(receipt.acceptedIds, ['gamma']);
  assert.deepEqual(receipt.plot, [{ id: 'gamma', value: 2, marks: '....###.' }]);
  const mismatch = file([row('delta', 4, 7, 2, half, other)], { reference: other });
  assert.deepEqual(compare(segments, mismatch), { status: 'blocked', comparable: false, mismatches: ['reference'] });
});

test('8fbf1677 original: stale toy index rejected; fresh lookup counts match a direct scan', () => {
  const before = file([row('left', 0, 2, 1), row('right', 2, 4, 2)]);
  const after = file([row('left', 0, 2, 1), row('right', 2, 5, 2)]);
  const query = window(2, 5);
  assert.deepEqual(queryToyIndex(after, buildToyIndex(before), query), { status: 'stale-index' });
  const fresh = buildToyIndex(after);
  const receipt = queryToyIndex(after, fresh, query);
  const directIds = JSON.parse(after).intervals.filter(r => r.end > 2 && r.start < 5).map(r => r.id);
  assert.equal(receipt.status, 'checked');
  assert.deepEqual(receipt.indexedHits, ['right']);
  assert.deepEqual(receipt.indexedHits, directIds);
  assert.deepEqual(receipt.hits, directIds);
  assert.equal(receipt.count, 1);
  assert.equal(receipt.covered, 3);
  assert.equal(queryToyIndex(after, fresh, window(5, 6)).count, 0);
  assert.deepEqual(queryToyIndex(after, { ...fresh, entries: fresh.entries.slice(0, 1) }, query),
    { status: 'index-entry-mismatch' });
});

test('97a2f06c original: block different normalization; render observed zero and absence separately', () => {
  const raw = file([row('first', 0, 1, 0), row('last', 2, 3, 5)], { length: 3 });
  const scaled = file([row('first', 0, 1, 0), row('last', 2, 3, 10)], { length: 3, normalization: 'toy-scaled' });
  assert.deepEqual(compare(raw, scaled), { status: 'blocked', comparable: false, mismatches: ['normalization'] });
  for (const [text, last] of [[raw, 5], [scaled, 10]]) {
    assert.deepEqual(summarizeToyTrack(text, buildToyIndex(text)).coverage, [
      { offset: 0, state: 'observed', value: 0 },
      { offset: 1, state: 'absent', value: null },
      { offset: 2, state: 'observed', value: last },
    ]);
  }
  assert.deepEqual(compare(raw, raw), { status: 'compatible', comparable: true, mismatches: [] });
});

test('b6029b03 original: adjacent intervals do not overlap; incompatible join is blocked', () => {
  const adjacent = file([row('left', 1, 4, 2), row('right', 4, 7, 3)]);
  const result = summarizeToyTrack(adjacent, buildToyIndex(adjacent));
  assert.deepEqual(result.overlaps, []);
  assert.deepEqual(result.acceptedIds, ['left', 'right']);
  assert.equal(compare(adjacent, file([], { reference: other })).comparable, false);
});

test('e263c8ff original: fictional plant-reference label, original coordinates, boundary and reference gate', () => {
  const reference = 'FX-PLANT-LABEL-01';
  const left = row('left', 0, 3, 4, half, reference);
  const right = row('right', 3, 5, 0, half, reference);
  const text = file([left, right], { reference });
  const query = window(3, 5, half, reference);
  const receipt = queryToyIndex(text, buildToyIndex(text), query);
  assert.deepEqual(receipt.pairs, []);
  assert.deepEqual(receipt.indexedHits, ['right']);
  assert.deepEqual(receipt.original, [right]);
  assert.deepEqual(receipt.originalWindow, query);
  assert.deepEqual(compare(text, file([])).mismatches, ['reference']);
});

test('5545e8d9 / 8fbf1677 / 97a2f06c / b6029b03 consolidated: conversion, touching boundaries, mixed assemblies', () => {
  const halfFile = file([row('base', 0, 3, 1), row('touch', 3, 5, 2), row('inside', 1, 2, 3)]);
  const closedFile = file([row('base', 1, 3, 1, closed), row('touch', 4, 5, 2, closed), row('inside', 2, 2, 3, closed)]);
  const a = queryToyIndex(halfFile, buildToyIndex(halfFile), window(0, 5));
  const b = queryToyIndex(closedFile, buildToyIndex(closedFile), window(1, 5, closed));
  const expected = [{ id: 'base', start: 0, end: 3 }, { id: 'touch', start: 3, end: 5 }, { id: 'inside', start: 1, end: 2 }];
  assert.deepEqual(a.clipped, expected);
  assert.deepEqual(b.clipped, expected);
  assert.deepEqual(a.pairs, [['base', 'inside']]);
  assert.deepEqual(b.pairs, a.pairs);
  assert.equal(b.covered, 5);
  assert.equal(compare(halfFile, closedFile).comparable, true);
  assert.deepEqual(compare(halfFile, file([], { reference: other })),
    { status: 'blocked', comparable: false, mismatches: ['reference'] });
});

test('e263c8ff consolidated: reject wrong reference index and retain both original conventions', () => {
  const preceding = row('previous', 0, 2, 1);
  const next = row('next', 3, 4, 2, closed);
  const text = file([preceding, next]);
  const query = window(2, 4);
  const index = buildToyIndex(text);
  assert.deepEqual(queryToyIndex(text, { ...index, reference: other }, query), { status: 'reference-mismatch' });
  const receipt = queryToyIndex(text, index, query);
  assert.deepEqual(receipt.indexedHits, ['next']);
  assert.deepEqual(receipt.pairs, []);
  assert.deepEqual(receipt.original, [next]);
  assert.deepEqual(receipt.originalWindow, query);
  assert.deepEqual(queryToyIndex(text, index, window(0, 4)).original, [preceding, next]);
});

test('both indexed span bindings are the canonical functions', async () => {
  const [canonical, legacySpans, legacyInterval] = await Promise.all([
    import('../../../skills/research-data-quality-audit/scripts/check-indexed-track-compatibility.mjs'),
    import('../../../skills/research-data-quality-audit/scripts/check-mask-tree-label-clock-and-index-receipts.mjs'),
    import('../../../skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs'),
  ]);
  assert.equal(canonical.auditIndexedSpans, legacySpans.auditIndexedSpans);
  assert.equal(canonical.intervalReceipt, legacyInterval.intervalReceipt);
});

test('require compact JSON and re-derive ordered index tuples from its exact bytes', () => {
  const text = file([row('left', 0, 2, 1), row('right', 3, 4, 0, closed)]);
  const index = buildToyIndex(text);
  const query = window(0, 4);
  assert.throws(() => buildToyIndex(`${text}\n`), { name: 'TypeError', message: 'Invalid toy file' });
  assert.deepEqual(queryToyIndex(` ${text}`, index, query), { status: 'invalid-toy-file' });
  assert.deepEqual(queryToyIndex(text, { ...index, entries: [...index.entries].reverse() }, query),
    { status: 'index-entry-mismatch' });
  assert.deepEqual(queryToyIndex(text, { ...index, entries: [['left', 0, 2], ['right', 3, 4]] }, query),
    { status: 'index-entry-mismatch' });
});
