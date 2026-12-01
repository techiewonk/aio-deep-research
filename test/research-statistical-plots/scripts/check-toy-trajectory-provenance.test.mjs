import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { reviewToyTrajectory } from '../../../skills/research-statistical-plots/scripts/check-toy-trajectory-provenance.mjs';

const observations = [
  { id: 'tile-C', branchId: 'branch-Y', vector: [4, -6] },
  { id: 'tile-A', branchId: 'branch-X', vector: [-2, 9] },
  { id: 'tile-D', branchId: 'branch-Y', vector: [10, 2] },
  { id: 'tile-B', branchId: 'branch-X', vector: [1, 3] },
];

const cases = [
  { runId: 'fixture-forward', rootId: 'tile-A', order: ['tile-A', 'tile-B', 'tile-C', 'tile-D'], offsets: [0, 3, 6, 12], x: [300, 369, 438, 576] },
  { runId: 'fixture-reverse', rootId: 'tile-D', order: ['tile-D', 'tile-C', 'tile-B', 'tile-A'], offsets: [0, 6, 9, 12], x: [300, 438, 507, 576] },
];

test('endpoint reversal reorders observations without changing branch identity, and binds each mark to its run', () => {
  const exports = cases.map(({ runId, rootId, order, offsets, x }) => {
    const result = reviewToyTrajectory({ runId, rootId, observations });
    const { ledger, digest, svg } = result;
    assert.deepEqual(JSON.parse(ledger), {
      schemaVersion: 1,
      kind: 'synthetic-trajectory',
      runId,
      rootId,
      method: 'absolute-first-coordinate-offset-from-endpoint-v1',
      branchSource: 'declared-fixture-labels',
      extent: 12,
      rows: order.map((id, index) => ({ ...observations.find(row => row.id === id), offset: offsets[index] })),
    });
    assert.equal(digest, createHash('sha256').update(ledger, 'utf8').digest('hex'));
    const svgTag = svg.match(/^<svg\b[^>]*>/u)?.[0];
    assert.ok(svgTag?.includes(`data-run-id="${runId}" data-root-id="${rootId}" data-ledger-sha256="${digest}"`));
    const marks = [...svg.matchAll(/<circle\b([^>]+)>/gu)].map(match => {
      const fields = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/gu)].map(([, key, value]) => [key, value]));
      return [fields['data-observation-id'], fields['data-run-id'], fields['data-branch-id'], fields['data-offset'], fields.cx];
    });
    assert.deepEqual(marks, order.map((id, i) => [id, runId, observations.find(row => row.id === id).branchId, String(offsets[i]), String(x[i])]));
    assert.deepEqual(reviewToyTrajectory({ runId, rootId, observations: [...observations].reverse() }), result);
    return result;
  });
  assert.notEqual(exports[0].digest, exports[1].digest);
  assert.ok(!exports[0].svg.includes(exports[1].digest));
  assert.ok(!exports[1].svg.includes(exports[0].digest));
});

test('rejects ambiguous roots and coordinates, duplicate observation IDs, and invalid labels', () => {
  const run = { runId: 'fixture-forward', rootId: 'tile-A', observations };
  for (const rootId of ['tile-B', 'missing']) {
    assert.throws(() => reviewToyTrajectory({ ...run, rootId }), /endpoint/u);
  }
  const changed = patch => ({ ...run, observations: [{ ...observations[0], ...patch }, ...observations.slice(1)] });
  for (const patch of [{ id: 'tile-A' }, { vector: [-2, 40] }, { branchId: 'not<an-id' }]) {
    assert.throws(() => reviewToyTrajectory(changed(patch)), /valid branch IDs/u);
  }
});
