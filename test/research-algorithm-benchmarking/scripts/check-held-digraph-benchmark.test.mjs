import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { measureGraph, compareBridgeRemoval } from '../../../skills/research-algorithm-benchmarking/scripts/check-held-digraph-benchmark.mjs';

const fixture = readFileSync(new URL('../../../skills/research-algorithm-benchmarking/assets/held-digraph-benchmark.md', import.meta.url), 'utf8');
const snapshots = [...fixture.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)];
assert.equal(snapshots.length, 2);
const before = { bytes: Buffer.from(snapshots[0][1]), sha256: '3c2ad6953e8885ef32c500ce2f9368d633abaa252726c17f62532cc6793e6366' };
const after = { bytes: Buffer.from(snapshots[1][1]), sha256: 'd22db409572d19642b9ee79b3c2a4ab18c13fb19d256bdaa577c8e833d615a1b' };
const graph = JSON.parse(before.bytes);
const cut = JSON.parse(after.bytes);
const bridge = ['b', 'c'];
const settings = {
  ingestion: 'explicit-vertices/simple-directed-loopless-unweighted-v1',
  degree: 'count-incoming-and-outgoing-arcs-v1',
  ego: 'one-hop-distinct-predecessors-and-successors-v1',
  connectivity: 'weak-components-by-bfs-on-undirected-projection-v1',
  ordering: 'ascii-ascending-v1',
};
const pin = bytes => ({ bytes, sha256: createHash('sha256').update(bytes).digest('hex') });
const repin = value => pin(Buffer.from(JSON.stringify(value)));
const egoRow = (node, inDegree, outDegree, predecessors, successors) =>
  ({ node, inDegree, outDegree, predecessors, successors });

const baselineRows = [
  egoRow('a', 1, 1, ['b'], ['b']),
  egoRow('b', 1, 2, ['a'], ['a', 'c']),
  egoRow('c', 2, 1, ['b', 'd'], ['d']),
  egoRow('d', 1, 1, ['c'], ['c']),
  egoRow('e', 0, 0, [], []),
];

test('Original: verify pinned ingestion, hand-counted degree and directed ego, isolate and sensitivity', () => {
  assert.ok(fixture.includes(before.sha256) && fixture.includes(after.sha256));
  const result = measureGraph(before.bytes, before.sha256);
  assert.equal(result.revision, 'toy-graph-r1');
  assert.equal(result.sha256, before.sha256);
  assert.deepEqual(result.conditions, settings);
  assert.deepEqual(result.byNode, baselineRows);
  assert.deepEqual(result.isolates, ['e']);
  assert.equal(compareBridgeRemoval(before, after, bridge).weakComponentCount.delta, 1);
});

test('Original: reject stale pin, malformed JSON and graph input, and unsupported settings', () => {
  assert.throws(() => measureGraph(after.bytes, before.sha256), /pin mismatch/);
  assert.throws(() => measureGraph(Buffer.alloc(16 * 1024 + 1), before.sha256), /at most 16 KiB/);
  const duplicateField = pin(Buffer.from(before.bytes.toString().replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1')));
  assert.throws(() => measureGraph(duplicateField.bytes, duplicateField.sha256), /without duplicate keys/);
  for (const [value, error] of [
    [{ ...graph, conditions: { ...settings, ingestion: 'undirected' } }, /pinned settings/],
    [{ ...graph, nodes: [...graph.nodes, 'e'] }, /node or edge inventory/],
    [{ ...graph, edges: [...graph.edges, ['b', 'f']] }, /endpoint/],
    [{ ...graph, edges: [...graph.edges, ['b', 'b']] }, /self-loop/],
    [{ ...graph, edges: [...graph.edges, ['b', 'c']] }, /Duplicate directed edge/],
  ]) {
    const { bytes, sha256 } = repin(value);
    assert.throws(() => measureGraph(bytes, sha256), error);
  }
});

test('Consolidated: removing only the bridge changes its endpoints and splits one component, preserving the isolate', () => {
  const replay = compareBridgeRemoval(before, after, bridge);
  assert.deepEqual(replay.removedArc, bridge);
  assert.deepEqual(replay.before.arcs, ['a:b', 'b:a', 'b:c', 'c:d', 'd:c']);
  assert.deepEqual(replay.after.arcs, ['a:b', 'b:a', 'c:d', 'd:c']);
  assert.deepEqual(replay.before.weakComponents, [['a', 'b', 'c', 'd'], ['e']]);
  assert.deepEqual(replay.after.weakComponents, [['a', 'b'], ['c', 'd'], ['e']]);
  assert.deepEqual(replay.weakComponentCount, { before: 2, after: 3, delta: 1 });
  assert.deepEqual(replay.before.byNode, baselineRows);
  assert.deepEqual(replay.after.byNode, [
    egoRow('a', 1, 1, ['b'], ['b']), egoRow('b', 1, 1, ['a'], ['a']),
    egoRow('c', 1, 1, ['d'], ['d']), egoRow('d', 1, 1, ['c'], ['c']), egoRow('e', 0, 0, [], []),
  ]);
  assert.deepEqual(replay.before.isolates, ['e']);
  assert.deepEqual(replay.after.isolates, ['e']);
  assert.deepEqual(replay.after.conditions, settings);
  assert.equal(replay.after.revision, 'toy-graph-r2');
  assert.equal(replay.after.sha256, after.sha256);
});

test('Consolidated: reject isolate loss, extra arc change, settings drift, reused revision and non-bridge', () => {
  for (const value of [
    { ...cut, nodes: cut.nodes.filter(node => node !== 'e') },
    { ...cut, edges: cut.edges.slice(1) },
    { ...cut, edges: [...cut.edges, ['c', 'b']] },
  ]) {
    assert.throws(() => compareBridgeRemoval(before, repin(value), bridge), /only the named arc removed/);
  }
  const changedAlgorithm = repin({ ...cut, conditions: { ...settings, ego: 'two-hop' } });
  assert.throws(() => compareBridgeRemoval(before, changedAlgorithm, bridge), /pinned settings/);
  assert.throws(() => compareBridgeRemoval(before, repin({ ...cut, revision: graph.revision }), bridge), /distinct revision/);
  const removedNonBridge = repin({ ...cut, edges: graph.edges.slice(1) });
  assert.throws(() => compareBridgeRemoval(before, removedNonBridge, ['a', 'b']), /not a weak bridge/);
});
