const requireThat = (condition, message) => { if (!condition) throw new TypeError(message); };
// Bound the integer grid so distances are exact Numbers.
const integer = value => Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000_000;

export function finiteFlip(grid, baseline, observations) {
  requireThat(Array.isArray(grid) && Array.from(grid).every(integer) && new Set(grid).size === grid.length && grid.includes(baseline), 'invalid finite grid');
  const sampled = new Map();
  for (const [point, decision] of observations) {
    requireThat(grid.includes(point) && !sampled.has(point) && typeof decision === 'boolean', 'invalid grid observation');
    sampled.set(point, decision);
  }
  requireThat(sampled.has(baseline), 'baseline decision required');
  const decision = sampled.get(baseline);
  const cells = grid.map(point => ({ point, distance: Math.abs(point - baseline), decision: sampled.get(point) ?? null }))
    .sort((a, b) => a.distance - b.distance || a.point - b.point);
  const flips = cells.filter(row => row.decision !== null && row.decision !== decision);
  const distance = flips[0]?.distance ?? null;
  const nearer = distance === null ? [] : cells.filter(row => row.distance < distance);
  return { distanceRule: '|point - baseline|', cells, distance, nearer,
    minimalWithinGrid: distance !== null && nearer.every(row => row.decision === decision) };
}

export function bracketFlip(endpoints, tolerance) {
  requireThat(Array.isArray(endpoints) && endpoints.length === 2 && endpoints.every(p => Number.isFinite(p?.point) &&
    typeof p.decision === 'boolean') && Number.isFinite(tolerance) && tolerance > 0, 'invalid bracket inputs');
  const [lower, upper] = endpoints;
  const width = upper.point - lower.point;
  requireThat(Number.isFinite(width) && width > 0 && lower.decision !== upper.decision, 'need ordered opposite-decision endpoints');
  return { lower: { ...lower }, upper: { ...upper }, width, tolerance, withinTolerance: width <= tolerance,
    limits: 'Observed opposite-decision endpoints only; no extrapolation, unique boundary, or global minimality inferred.' };
}

export function reportFlipBoundary({ grid, baseline, runs, endpoints, tolerance }) {
  return {
    grid: finiteFlip(grid, baseline, runs),
    continuous: {
      ...bracketFlip(endpoints, tolerance),
      unsampledCrossingsOutsideBracket: 'unknown',
    },
  };
}
