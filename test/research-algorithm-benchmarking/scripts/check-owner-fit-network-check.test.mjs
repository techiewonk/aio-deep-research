import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeGraph, measureGraph } from '../../../skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-check.mjs';
import { graphReceipt } from '../../../skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs';

const singleTie = {
  directed: true, parallel: true,
  nodes: [{ id: 'z', label: 'standalone' }, { id: 'a', label: 'start' }, { id: 'b', label: 'end' }],
  edges: [{ id: 'ab', from: 'a', to: 'b', weight: 4 }],
};
const path = {
  directed: true, parallel: true,
  nodes: [
    { id: 'z', label: 'standalone' }, { id: 'f', label: 'end' }, { id: 'a', label: 'start' },
    { id: 'b', label: 'step' }, { id: 'c', label: 'step' }, { id: 'd', label: 'step' }, { id: 'e', label: 'step' },
  ],
  edges: [
    { id: 'ab-strong', from: 'a', to: 'b', weight: 4 }, { id: 'ab-weak', from: 'a', to: 'b', weight: 2 },
    { id: 'bc', from: 'b', to: 'c', weight: 2 }, { id: 'cd', from: 'c', to: 'd', weight: 2 },
    { id: 'de', from: 'd', to: 'e', weight: 2 }, { id: 'ef', from: 'e', to: 'f', weight: 2 },
  ],
};

function replay(graph, components) {
  const wire = encodeGraph(graph);
  assert.deepEqual(graphReceipt(graph, wire), {
    status: 'preserved', checks: { nodes: true, edges: true, components: true }, components,
  });
  const result = measureGraph(wire);
  assert.deepEqual(result.graph, graph);
  assert.deepEqual(result.isolates, ['z']);
  return result;
}

test('three explicit nodes: keep the isolate and separate strength, distance, and centrality', () => {
  const result = replay(singleTie, [['a', 'b'], ['z']]);
  assert.deepEqual(result.nodes, ['a', 'b', 'z']);
  assert.deepEqual(result.ties, [{ id: 'ab', from: 'a', to: 'b', weight: 4, distance: 0.25 }]);
  assert.deepEqual(result.distances, [[0, 0.25, null], [null, 0, null], [null, null, 0]]);
  assert.deepEqual(result.byNode, [
    { node: 'a', inDegree: 0, outDegree: 1, harmonic: 4 },
    { node: 'b', inDegree: 1, outDegree: 0, harmonic: 0 },
    { node: 'z', inDegree: 0, outDegree: 0, harmonic: 0 },
  ]);
});

test('round-trip the typed path multigraph: reconcile parallel arcs and count known degrees', () => {
  const result = replay(path, [['a', 'b', 'c', 'd', 'e', 'f'], ['z']]);
  assert.deepEqual(result.ties.filter(tie => tie.from === 'a' && tie.to === 'b'), [
    { id: 'ab-strong', from: 'a', to: 'b', weight: 4, distance: 0.25 },
    { id: 'ab-weak', from: 'a', to: 'b', weight: 2, distance: 0.5 },
  ]);
  assert.deepEqual(result.byNode.map(({ node, inDegree, outDegree }) => [node, inDegree, outDegree]), [
    ['a', 0, 2], ['b', 2, 1], ['c', 1, 1], ['d', 1, 1], ['e', 1, 1], ['f', 1, 0], ['z', 0, 0],
  ]);
  assert.equal(result.distances[0][1], 0.25);
  assert.equal(result.distances[0][2], 0.75);
});

test('path plus isolate: compare directed distances, harmonic centrality, and community settings to fixed controls', () => {
  const result = replay(path, [['a', 'b', 'c', 'd', 'e', 'f'], ['z']]);
  assert.deepEqual(result.nodes, ['a', 'b', 'c', 'd', 'e', 'f', 'z']);
  assert.deepEqual(result.distances, [
    [0, 0.25, 0.75, 1.25, 1.75, 2.25, null],
    [null, 0, 0.5, 1, 1.5, 2, null],
    [null, null, 0, 0.5, 1, 1.5, null],
    [null, null, null, 0, 0.5, 1, null],
    [null, null, null, null, 0, 0.5, null],
    [null, null, null, null, null, 0, null],
    [null, null, null, null, null, null, 0],
  ]);
  const harmonic = [4 + 4/3 + 4/5 + 4/7 + 4/9, 2 + 1 + 2/3 + 1/2, 2 + 1 + 2/3, 3, 2, 0, 0];
  result.byNode.forEach(({ node, harmonic: actual }, i) => {
    assert.ok(Math.abs(harmonic[i] - actual) < 1e-12, `harmonic centrality at ${node}`);
  });
  assert.deepEqual(result.settings, {
    degree: 'count-arcs-with-multiplicity',
    distance: 'directed-shortest-path-on-reciprocal-strengths',
    centrality: 'outgoing-unnormalized-harmonic',
    communityProjection: 'simple-undirected-unweighted',
    communityAlgorithm: 'greedy-modularity-from-singletons',
    communityResolution: 1,
    communityTies: 'first-pair-by-ascending-minimum-node-id',
    communityStop: 'no-strictly-positive-gain',
  });
  assert.deepEqual(result.communities, [['a', 'b'], ['c', 'd'], ['e', 'f'], ['z']]);
});

test('negative controls distinguish a dropped isolate, collapsed parallel edge, reversed arc, and invalid strength', () => {
  const wire = encodeGraph(path);
  const droppedIsolate = JSON.parse(wire);
  droppedIsolate[2] = droppedIsolate[2].filter(([node]) => node !== 'z');
  assert.deepEqual(graphReceipt(path, JSON.stringify(droppedIsolate)).checks, {
    nodes: false, edges: true, components: false,
  });
  const droppedEdge = JSON.parse(wire);
  droppedEdge[3].shift();
  assert.deepEqual(graphReceipt(path, JSON.stringify(droppedEdge)).checks, {
    nodes: true, edges: false, components: true,
  });
  const reversed = JSON.parse(wire);
  reversed[3][0] = ['ab-strong', 'b', 'a', 4];
  assert.equal(graphReceipt(path, JSON.stringify(reversed)).status, 'changed');
  const invalid = JSON.parse(wire);
  invalid[3][0][3] = 0;
  assert.throws(() => measureGraph(JSON.stringify(invalid)), /Invalid edge record/);
  invalid[3][0][3] = '4';
  assert.throws(() => measureGraph(JSON.stringify(invalid)), /Invalid edge record/);
});
