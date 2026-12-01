import { sorted, unique, equal } from './toy-round-trip-comparison-helpers.mjs';

function weakComponents(graph) {
  const neighbors = new Map(graph.nodes.map(n => [n.id, new Set()]));
  for (const { from, to } of graph.edges) { neighbors.get(from).add(to); neighbors.get(to).add(from); }
  const seen = new Set(), groups = [];
  for (const id of neighbors.keys()) {
    if (seen.has(id)) continue;
    const stack = [id], group = [];
    seen.add(id);
    while (stack.length) {
      const next = stack.pop(); group.push(next);
      for (const n of neighbors.get(next)) if (!seen.has(n)) { seen.add(n); stack.push(n); }
    }
    groups.push(JSON.stringify(sorted(group)));
  }
  return sorted(groups);
}

export function graphReceipt(graph, wire = JSON.stringify([graph.directed, graph.parallel,
  graph.nodes.map(n => [n.id, n.label]), graph.edges.map(e => [e.id, e.from, e.to, e.weight])])) {
  const [directed, parallel, nodes, edges] = JSON.parse(wire);
  const recovered = { directed, parallel, nodes: nodes.map(([id, label]) => ({ id, label })),
    edges: edges.map(([id, from, to, weight]) => ({ id, from, to, weight })) };
  const valid = g => g.directed === true && g.parallel === true && unique(g.nodes.map(n => n.id)).length === g.nodes.length &&
    unique(g.edges.map(e => e.id)).length === g.edges.length && g.edges.every(e => Number.isFinite(e.weight) &&
      g.nodes.some(n => n.id === e.from) && g.nodes.some(n => n.id === e.to));
  if (!valid(graph) || !valid(recovered)) return { status: 'invalid-graph' };
  const nodeKey = n => JSON.stringify([n.id, n.label]);
  const edgeKey = e => JSON.stringify([e.id, e.from, e.to, e.weight]);
  const checks = { nodes: equal(sorted(graph.nodes.map(nodeKey)), sorted(recovered.nodes.map(nodeKey))),
    edges: equal(sorted(graph.edges.map(edgeKey)), sorted(recovered.edges.map(edgeKey))),
    components: equal(weakComponents(graph), weakComponents(recovered)) };
  return { status: Object.values(checks).every(Boolean) ? 'preserved' : 'changed', checks, components: weakComponents(recovered).map(JSON.parse) };
}
