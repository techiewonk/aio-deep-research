import { createHash } from 'node:crypto';

export const conditions = Object.freeze({
  ingestion: 'explicit-vertices/simple-directed-loopless-unweighted-v1',
  degree: 'count-incoming-and-outgoing-arcs-v1',
  ego: 'one-hop-distinct-predecessors-and-successors-v1',
  connectivity: 'weak-components-by-bfs-on-undirected-projection-v1',
  ordering: 'ascii-ascending-v1',
});

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const hasFields = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const arcKey = ([from, to]) => `${from}:${to}`;

function parsePinnedGraph(bytes, sha256) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 16 * 1024) throw new Error('Expected at most 16 KiB of graph bytes.');
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) ||
      createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('Graph pin mismatch.');
  // Round-tripping rejects duplicate JSON fields and requires the frozen compact format.
  try {
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    const graph = JSON.parse(source);
    if (JSON.stringify(graph) === source) return graph;
  } catch {
    // Malformed UTF-8 or JSON is rejected below.
  }
  throw new Error('Expected compact UTF-8 JSON without duplicate keys.');
}

export function measureGraph(bytes, sha256) {
  const graph = parsePinnedGraph(bytes, sha256);
  if (!hasFields(graph, ['schemaVersion', 'revision', 'conditions', 'nodes', 'edges']) ||
      graph.schemaVersion !== 1 || !id(graph.revision)) throw new Error('Invalid graph revision or schema.');
  const keys = Object.keys(conditions);
  if (!hasFields(graph.conditions, keys) || keys.some(key => graph.conditions[key] !== conditions[key])) {
    throw new Error('Graph conditions do not match the pinned settings.');
  }
  if (!Array.isArray(graph.nodes) || graph.nodes.length < 1 || graph.nodes.length > 64 ||
      !graph.nodes.every(id) || new Set(graph.nodes).size !== graph.nodes.length ||
      !Array.isArray(graph.edges) || graph.edges.length > 512) throw new Error('Invalid graph node or edge inventory.');

  const nodes = [...graph.nodes].sort();
  const neighbors = new Map(nodes.map(node => [node, { predecessors: [], successors: [] }]));
  const arcs = new Set();
  for (const edge of graph.edges) {
    if (!Array.isArray(edge) || edge.length !== 2) throw new Error('Expected an ordered pair.');
    const [from, to] = edge;
    if (!neighbors.has(from) || !neighbors.has(to) || from === to) throw new Error('Invalid edge endpoint or self-loop.');
    const key = arcKey(edge);
    if (arcs.has(key)) throw new Error('Duplicate directed edge.');
    arcs.add(key);
    neighbors.get(from).successors.push(to);
    neighbors.get(to).predecessors.push(from);
  }

  const byNode = nodes.map(node => {
    const { predecessors, successors } = neighbors.get(node);
    return { node, inDegree: predecessors.length, outDegree: successors.length,
      predecessors: predecessors.sort(), successors: successors.sort() };
  });
  const seen = new Set();
  const weakComponents = [];
  for (const node of nodes) {
    if (seen.has(node)) continue;
    const queue = [node];
    seen.add(node);
    for (let i = 0; i < queue.length; i++) {
      const { predecessors, successors } = neighbors.get(queue[i]);
      for (const next of [...predecessors, ...successors]) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    weakComponents.push(queue.sort());
  }
  return {
    schemaVersion: 1, revision: graph.revision, sha256, conditions,
    arcs: [...arcs].sort(), byNode, weakComponents,
    isolates: byNode.filter(row => row.inDegree + row.outDegree === 0).map(row => row.node),
  };
}

export function compareBridgeRemoval(baseline, intervention, bridge) {
  const before = measureGraph(baseline.bytes, baseline.sha256);
  const after = measureGraph(intervention.bytes, intervention.sha256);
  if (before.revision === after.revision) throw new Error('Intervention requires a distinct revision.');
  if (!Array.isArray(bridge) || bridge.length !== 2 || !id(bridge[0]) || !id(bridge[1])) throw new Error('Invalid bridge.');
  const key = arcKey(bridge);
  const expectedArcs = before.arcs.filter(arc => arc !== key);
  if (expectedArcs.length === before.arcs.length || expectedArcs.length !== after.arcs.length ||
      expectedArcs.some((arc, i) => arc !== after.arcs[i]) || before.byNode.length !== after.byNode.length ||
      before.byNode.some((row, i) => row.node !== after.byNode[i].node)) {
    throw new Error('Expected only the named arc removed, with the original vertex inventory preserved.');
  }
  const weakComponentCount = {
    before: before.weakComponents.length,
    after: after.weakComponents.length,
    delta: after.weakComponents.length - before.weakComponents.length,
  };
  if (weakComponentCount.delta !== 1) throw new Error('Named arc is not a weak bridge.');
  return { removedArc: [...bridge], weakComponentCount, before, after };
}
