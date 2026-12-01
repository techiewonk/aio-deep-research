import { unique, sorted, equal } from './toy-round-trip-comparison-helpers.mjs';

export function adjacencyReceipt(points, geometry, expected) {
  if (!['xy', 'yx'].includes(geometry?.order) || !geometry.units?.length || geometry.units.length !== 2 ||
      !geometry.units.every(v => Number.isFinite(v) && v > 0) || !Number.isFinite(geometry.radius) || geometry.radius <= 0 ||
      unique(points.map(p => p.id)).length !== points.length ||
      !points.every(p => p.xy?.length === 2 && p.xy.every(Number.isFinite))) return { status: 'geometry-unassessed', interpretation: 'withheld' };
  const coords = points.map(p => (geometry.order === 'xy' ? p.xy : [...p.xy].reverse()).map((v, i) => v * geometry.units[i]));
  const edges = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    if (Math.hypot(...coords[i].map((v, axis) => v - coords[j][axis])) <= geometry.radius) edges.push(sorted([points[i].id, points[j].id]));
  }
  const passed = equal(sorted(edges.map(e => JSON.stringify(e))), sorted(expected.map(e => JSON.stringify(sorted(e)))));
  return { status: passed ? 'control-passed' : 'adjacency-changed', edges, interpretation: passed ? 'control-only' : 'withheld' };
}
