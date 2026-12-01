import { createHash } from 'node:crypto';
import { count, list, keys } from './bounded-keyed-receipt-guards.mjs';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');

// ASCII annotation raster: dot is background and each other character names an expected object.
export function auditMaskMeasurements(image, expectedSha256, masks, measurements) {
  if (typeof image !== 'string' || image.length > 1056 || sha(image) !== expectedSha256) return { status: 'image-unbound' };
  const grid = image.split('\n');
  if (grid.length > 32 || !grid.every(row => /^[.A-Z]{1,32}$/.test(row) && row.length === grid[0].length) ||
      !keys(masks) || !keys(measurements)) return { status: 'invalid-mask-contract' };
  const expected = new Map();
  grid.forEach((row, y) => Array.from(row).forEach((label, x) => {
    if (label !== '.') expected.set(label, (expected.get(label) ?? 0) + 1);
  }));
  const owners = new Map(), validMasks = new Map(), findings = [];
  for (const { id: maskId, pixels } of masks) {
    if (!list(pixels, 1024) || !pixels.length || !Array.from(pixels).every(p => Array.isArray(p) && p.length === 2 &&
        count(p[0]) && count(p[1]) && p[0] < grid[0].length && p[1] < grid.length) ||
        new Set(pixels.map(p => JSON.stringify(p))).size !== pixels.length) return { status: 'invalid-mask-contract' };
    const labels = [...new Set(pixels.map(([x, y]) => grid[y][x]))];
    const objects = labels.filter(label => label !== '.');
    for (const label of objects) owners.set(label, (owners.get(label) ?? 0) + 1);
    if (objects.length > 1) findings.push({ id: maskId, reason: 'merged-mask', labels: objects });
    else if (labels.length !== 1 || !objects.length || pixels.length !== expected.get(objects[0])) {
      findings.push({ id: maskId, reason: 'invalid-region' });
    } else validMasks.set(maskId, { label: objects[0], pixels: pixels.map(p => [...p]) });
  }
  const known = new Set(masks.map(mask => mask.id));
  const retained = [];
  for (const row of measurements) {
    const region = validMasks.get(row.maskId);
    const reason = !known.has(row.maskId) ? 'orphan-measurement'
      : !region || owners.get(region.label) !== 1 ? 'withheld-region'
        : row.area !== region.pixels.length ? 'area-mismatch' : null;
    if (reason) findings.push({ id: row.id, reason });
    else retained.push({ ...row, imageSha256: expectedSha256, region });
  }
  return { status: findings.length ? 'flagged' : 'checked', findings, retained };
}
