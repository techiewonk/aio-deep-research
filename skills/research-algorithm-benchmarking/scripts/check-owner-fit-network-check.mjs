// A bounded correctness reference for fictional directed weighted multigraphs.
export const settings = Object.freeze({
  degree: 'count-arcs-with-multiplicity',
  distance: 'directed-shortest-path-on-reciprocal-strengths',
  centrality: 'outgoing-unnormalized-harmonic',
  communityProjection: 'simple-undirected-unweighted',
  communityAlgorithm: 'greedy-modularity-from-singletons',
  communityResolution: 1,
  communityTies: 'first-pair-by-ascending-minimum-node-id',
  communityStop: 'no-strictly-positive-gain',
});

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const fields = (record, keys) => record !== null && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));

export function encodeGraph(graph) {
  if (!fields(graph, ['directed', 'parallel', 'nodes', 'edges']) || !Array.isArray(graph.nodes) ||
      !Array.isArray(graph.edges) || graph.directed !== true || graph.parallel !== true ||
      graph.nodes.length < 1 || graph.nodes.length > 16 || graph.edges.length > 64) {
    throw new Error('Expected a bounded directed multigraph with explicit nodes.');
  }
  const nodes = new Set();
  for (const node of graph.nodes) {
    if (!fields(node, ['id', 'label']) || !id(node.id) || !id(node.label) || nodes.has(node.id)) {
      throw new Error('Invalid node record.');
    }
    nodes.add(node.id);
  }
  const edges = new Set();
  for (const edge of graph.edges) {
    if (!fields(edge, ['id', 'from', 'to', 'weight']) || !id(edge.id) || edges.has(edge.id) ||
        !nodes.has(edge.from) || !nodes.has(edge.to) || edge.from === edge.to ||
        !Number.isInteger(edge.weight) || edge.weight < 1 || edge.weight > 1024) {
      throw new Error('Invalid edge record.');
    }
    edges.add(edge.id);
  }
  return JSON.stringify([graph.directed, graph.parallel, graph.nodes.map(({ id, label }) => [id, label]),
    graph.edges.map(({ id, from, to, weight }) => [id, from, to, weight])]);
}

function decodeGraph(wire) {
  if (typeof wire !== 'string' || Buffer.byteLength(wire) > 8192) throw new Error('Expected bounded graph wire data.');
  const value = JSON.parse(wire);
  const tuples = (records, arity) => Array.isArray(records) &&
    records.every(row => Array.isArray(row) && row.length === arity);
  if (!Array.isArray(value) || value.length !== 4 || !tuples(value[2], 2) || !tuples(value[3], 4)) {
    throw new Error('Invalid graph tuples.');
  }
  const [directed, parallel, nodes, edges] = value;
  const recovered = { directed, parallel, nodes: nodes.map(([id, label]) => ({ id, label })),
    edges: edges.map(([id, from, to, weight]) => ({ id, from, to, weight })) };
  encodeGraph(recovered); // The same record constraints apply on import and export.
  return recovered;
}

function communities(projection) {
  const degrees = projection.map(row => row.reduce((sum, adjacent) => sum + adjacent, 0));
  const twiceEdges = degrees.reduce((sum, degree) => sum + degree, 0);
  const partition = degrees.map((_, node) => [node]);
  const volume = group => group.reduce((sum, node) => sum + degrees[node], 0);
  for (;;) {
    let gain = 0, best;
    for (let i = 0; i < partition.length; i++) {
      for (let j = i + 1; j < partition.length; j++) {
        const left = partition[i], right = partition[j];
        let cross = 0;
        for (const a of left) for (const b of right) cross += projection[a][b];
        // At resolution 1 this integer has the same ordering and sign as modularity gain.
        const score = twiceEdges * cross - volume(left) * volume(right);
        if (score > gain) { gain = score; best = [i, j]; }
      }
    }
    if (!best) return partition;
    const [i, j] = best;
    partition[i] = [...partition[i], ...partition[j]].sort((a, b) => a - b);
    partition.splice(j, 1);
  }
}

export function measureGraph(wire) {
  const graph = decodeGraph(wire);
  const nodes = graph.nodes.map(node => node.id).sort();
  const index = new Map(nodes.map((node, i) => [node, i]));
  const incoming = nodes.map(() => 0), outgoing = nodes.map(() => 0);
  const distances = nodes.map((_, i) => nodes.map((_, j) => i === j ? 0 : Infinity));
  const projection = nodes.map(() => nodes.map(() => 0));
  const ties = graph.edges.map(edge => {
    const i = index.get(edge.from), j = index.get(edge.to);
    const distance = 1 / edge.weight;
    outgoing[i]++;
    incoming[j]++;
    distances[i][j] = Math.min(distances[i][j], distance);
    projection[i][j] = projection[j][i] = 1;
    return { ...edge, distance };
  });
  for (let k = 0; k < nodes.length; k++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = 0; j < nodes.length; j++) {
        distances[i][j] = Math.min(distances[i][j], distances[i][k] + distances[k][j]);
      }
    }
  }
  const byNode = nodes.map((node, i) => ({ node, inDegree: incoming[i], outDegree: outgoing[i],
    harmonic: distances[i].reduce((sum, d, j) => j !== i && Number.isFinite(d) ? sum + 1 / d : sum, 0) }));
  return { settings, graph, nodes, ties, byNode,
    distances: distances.map(row => row.map(d => Number.isFinite(d) ? d : null)),
    isolates: byNode.filter(row => row.inDegree + row.outDegree === 0).map(row => row.node),
    communities: communities(projection).map(group => group.map(i => nodes[i])),
  };
}
