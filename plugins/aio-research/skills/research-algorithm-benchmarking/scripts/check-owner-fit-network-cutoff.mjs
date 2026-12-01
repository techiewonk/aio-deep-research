import { pathToFileURL } from 'node:url';

// Fixed, fictional correctness workload. Each weight is both the cutoff value
// and a positive directed traversal cost; smaller costs give shorter paths.
export const fixture = Object.freeze({
  directed: true,
  parallel: true,
  nodes: Object.freeze(['a', 'b', 'c', 'd', 'e'].map(id => Object.freeze({ id, label: id }))),
  edges: Object.freeze([
    ['ab-light', 'a', 'b', 2], ['ab-heavy', 'a', 'b', 5], ['bc', 'b', 'c', 3],
    ['ac', 'a', 'c', 10], ['cd', 'c', 'd', 1],
  ].map(([id, from, to, weight]) => Object.freeze({ id, from, to, weight }))),
});

const conditions = Object.freeze({
  seed: 42, cutoff: 3, retain: 'weight >= cutoff', degree: 'count each directed edge ID',
  distance: 'minimum sum of directed edge costs, or null if unreachable',
});

function encode({ directed, parallel, nodes, edges }) {
  // Same compact tuple contract as the existing directed graph receipt.
  return JSON.stringify([directed, parallel, nodes.map(({ id, label }) => [id, label]),
    edges.map(({ id, from, to, weight }) => [id, from, to, weight])]);
}

function decode(wire) {
  const [directed, parallel, nodes, edges] = JSON.parse(wire);
  return { directed, parallel, nodes: nodes.map(([id, label]) => ({ id, label })),
    edges: edges.map(([id, from, to, weight]) => ({ id, from, to, weight })) };
}

function summarize({ nodes, edges }) {
  const degree = Object.fromEntries(nodes.map(({ id }) => [id, { in: 0, out: 0 }]));
  const distance = Object.fromEntries(nodes.map(({ id }) => [id, id === 'a' ? 0 : Infinity]));
  for (const { from, to } of edges) {
    degree[from].out++;
    degree[to].in++;
  }
  // Relax individual weighted edges, including parallel edges.
  for (let pass = 1; pass < nodes.length; pass++) {
    for (const { from, to, weight } of edges) {
      distance[to] = Math.min(distance[to], distance[from] + weight);
    }
  }
  return { edgeCount: edges.length, degree,
    isolates: nodes.map(({ id }) => id).filter(id => degree[id].in + degree[id].out === 0),
    distanceFromA: Object.fromEntries(Object.entries(distance).map(([id, d]) => [id, Number.isFinite(d) ? d : null])) };
}

function seededLayout(nodes, seed) {
  // Seeded Fisher–Yates over five fixed slots. Compute once on the full roster,
  // not on surviving edges: same seed alone would not pin positions otherwise.
  const slots = [[60, 120], [140, 54], [260, 54], [340, 120], [200, 206]];
  let state = seed;
  for (let i = slots.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = Math.floor(state / 2 ** 32 * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  return Object.fromEntries(nodes.map(({ id }, i) => [id, slots[i]]));
}

function edgeGeometry({ from, to }, positions, bend) {
  const [x, y] = positions[from], [u, v] = positions[to];
  const length = Math.hypot(u - x, v - y);
  const cx = (x + u) / 2 - bend * (v - y) / length;
  const cy = (y + v) / 2 + bend * (u - x) / length;
  // Clip to the node circles along the tangents so arrowheads stay visible.
  const clip = (a, b) => {
    const norm = Math.hypot(cx - a, cy - b);
    return [a + 13 * (cx - a) / norm, b + 13 * (cy - b) / norm];
  };
  const point = pair => pair.map(value => value.toFixed(2)).join(' ');
  return { d: `M ${point(clip(x, y))} Q ${point([cx, cy])} ${point(clip(u, v))}` };
}

function plot({ nodes, edges }, positions, geometry, title) {
  const paths = edges.map(({ id, from, to, weight }) =>
    `<path data-edge="${id}" d="${geometry[id].d}" fill="none" stroke="#222" stroke-width="2" marker-end="url(#arrow)"><title>${from} to ${to}, cost ${weight} (${id})</title></path>`);
  const points = nodes.map(({ id, label }) => {
    const [x, y] = positions[id];
    return `<g><circle data-node="${id}" cx="${x}" cy="${y}" r="12" fill="#fff" stroke="#222"/><text x="${x}" y="${y}" dy=".35em" text-anchor="middle">${label}</text></g>`;
  });
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" role="img" aria-label="' + title + '">',
    `<title>${title}</title>`, '<desc>Directed edges are arrows; circles include all declared vertices.</desc>',
    '<rect width="400" height="240" fill="#fff"/>',
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#222"/></marker></defs>',
    `<text x="16" y="25" font-family="sans-serif" font-size="14">${title}</text>`,
    ...paths, '<g font-family="sans-serif" font-size="12">', ...points, '</g>', '</svg>',
  ].join('\n');
}

export function replay() {
  const wire = encode(fixture);
  const recovered = decode(wire);
  const filtered = { ...recovered, edges: recovered.edges.filter(edge => edge.weight >= conditions.cutoff) };
  const positions = seededLayout(recovered.nodes, conditions.seed);
  // Keep the two parallel arcs apart, and keep a surviving arc's lane fixed.
  const geometry = Object.fromEntries(recovered.edges.map(edge => [edge.id,
    edgeGeometry(edge, positions, edge.id === 'ab-light' ? -24 : edge.id === 'ab-heavy' ? 24 : 0)]));
  const before = summarize(recovered), after = summarize(filtered);
  const retained = new Set(filtered.edges.map(edge => edge.id));
  const summary = { conditions, before, after,
    lostEdges: recovered.edges.filter(edge => !retained.has(edge.id)),
    preservedIsolates: before.isolates.filter(id => after.isolates.includes(id)),
    newIsolates: after.isolates.filter(id => !before.isolates.includes(id)) };
  return { wire, recovered, positions, summary,
    plots: { before: plot(recovered, positions, geometry, 'Before cutoff'),
      after: plot(filtered, positions, geometry, 'After cutoff (weight ≥ 3)') } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const selection = process.argv[2] ?? 'summary';
  if (process.argv.length > 3 || !['summary', 'before', 'after'].includes(selection)) {
    process.stderr.write('Expected one of: summary, before, after\n');
    process.exitCode = 2;
  } else {
    const result = replay();
    process.stdout.write((selection === 'summary' ? JSON.stringify(result.summary, null, 2) : result.plots[selection]) + '\n');
  }
}
