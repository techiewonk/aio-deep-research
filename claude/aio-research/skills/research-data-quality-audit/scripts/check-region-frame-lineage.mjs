import { id, list, unpack, integer, indexRows } from './synthetic-integrity-fixture-guards.mjs';

const point = value => Array.isArray(value) && value.length === 2 && value.every(integer);

// A bounded metadata grid; no pixels, image files, or diagnostic classification.
export function auditTiles(pinned, tiles) {
  const { scale, magnification, grid } = unpack(pinned);
  const width = list(grid[0]).length;
  const height = list(grid).length;
  if (!width || !Number.isSafeInteger(scale) || scale <= 0 || !Number.isSafeInteger(Math.max(width, height) * scale) ||
      !Number.isFinite(magnification) || magnification <= 0) throw new TypeError('Invalid level metadata');
  for (const line of grid) {
    if (list(line).length !== width || [...line].some(cell => !['content', 'background'].includes(cell))) {
      throw new TypeError('Invalid toy grid');
    }
  }
  return list(tiles).map(({ id: key, x, y, w, h, blur }) => {
    if (!id(key) || ![x, y, w, h].every(Number.isSafeInteger) || w < 1 || h < 1 ||
        (blur !== undefined && typeof blur !== 'boolean')) throw new TypeError('Invalid tile');
    if (x < 0 || y < 0 || w > width - x || h > height - y) return { id: key, state: 'failed', reason: 'out-of-bounds' };
    const background = grid.slice(y, y + h).every(line => line.slice(x, x + w).every(cell => cell === 'background'));
    return { id: key, state: 'verified', levelZero: { x: x * scale, y: y * scale, w: w * scale, h: h * scale },
      scale, magnification, sha256: pinned.sha256, background, blur: blur ?? 'unknown' };
  });
}

export function auditSpots(pinned, spots, frame) {
  const { scale, offset, controls } = unpack(pinned);
  if (!integer(scale) || scale <= 0 || !point(offset)) throw new TypeError('Invalid toy transform');
  const source = indexRows(spots), target = indexRows(frame), anchors = [...indexRows(controls).values()];
  if ([...source.values(), ...target.values()].some(row => !point(row.xy))) throw new TypeError('Invalid coordinates');
  const project = xy => xy.map((n, i) => n * scale + offset[i]);
  const equal = (a, b) => a[0] === b[0] && a[1] === b[1];
  if (anchors.length !== 3 || anchors.some(row => !point(row.xy))) throw new TypeError('Invalid pinned controls');
  const [[ax, ay], [bx, by], [cx, cy]] = anchors.map(row => row.xy);
  if ((bx - ax) * (cy - ay) === (cx - ax) * (by - ay)) throw new TypeError('Collinear controls');
  const failures = anchors.filter(row => {
    const input = source.get(row.id)?.xy;
    const observed = target.get(row.id)?.xy;
    return !input || !equal(row.xy, input) || !observed || !equal(project(row.xy), observed);
  }).map(row => row.id);
  if (failures.length) return { state: 'failed', reason: 'control-mismatch', failures };
  const matches = [], unmatched = [], mismatched = [];
  for (const [key, row] of source) {
    const observed = target.get(key)?.xy;
    if (!observed) unmatched.push(key);
    else if (!equal(project(row.xy), observed)) mismatched.push(key);
    else matches.push({ id: key, xy: observed });
  }
  return { state: mismatched.length ? 'failed' : 'verified', transformSha256: pinned.sha256,
    matches, unmatched, mismatched, unexpected: [...target.keys()].filter(key => !source.has(key)) };
}
