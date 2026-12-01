import { reviewGrid } from './check-grid-unit-and-coverage.mjs';

// Restricted fictional grids: translation only; pixel coordinates refer to centers.
export function rasterReceipt(target, scenes, policy, plan, control) {
  if (!policy?.date || !Number.isFinite(policy.maxCloud) || policy.maxCloud < 0 || policy.maxCloud > 1) {
    return { status: 'selection-blocked', reason: 'invalid-selection-policy' };
  }
  const selections = scenes.map(({ objectId, date, cloud }) => ({ objectId, date, cloud,
    reason: !Number.isFinite(cloud) || cloud < 0 || cloud > 1 ? 'cloud-unassessed'
      : date !== policy.date ? 'date-mismatch' : cloud > policy.maxCloud ? 'too-cloudy' : 'eligible' }));
  const eligible = scenes.filter((_, i) => selections[i].reason === 'eligible');
  if (eligible.length !== 1) return { selections, status: 'selection-blocked' };
  const [source] = eligible;
  const direct = reviewGrid(target, source);
  const base = { selections, direct, selected: source.objectId };
  if (direct.issues?.includes('invalid-grid-metadata') || target.hasNoDataMask !== true || source.hasNoDataMask !== true ||
      !plan?.revision || plan.from !== source.crs || plan.to !== target.crs || plan.resampling !== 'nearest-center' ||
      !Array.isArray(plan.offset) || plan.offset.length !== 2 || !plan.offset.every(Number.isFinite)) {
    return { ...base, status: 'transform-blocked' };
  }
  if (![control?.source, control?.target].every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) ||
      !Number.isFinite(control.tolerance) || control.tolerance < 0 || !Number.isFinite(control.value)) {
    return { ...base, plan, status: 'control-unassessed' };
  }
  const mapped = control.source.map((v, i) => v + plan.offset[i]);
  const error = Math.hypot(...mapped.map((v, i) => v - control.target[i]));
  const sourceIndices = control.target.map((v, i) => Math.round((v - plan.offset[i] - source.origin[i]) / source.resolution[i]));
  const targetIndices = control.target.map((v, i) => (v - target.origin[i]) / target.resolution[i]);
  const inside = (indices, shape) => indices.every((n, i) => Number.isInteger(n) && n >= 0 && n < shape[i]);
  const value = inside(sourceIndices, source.shape) && inside(targetIndices, target.shape)
    ? source.cells?.[sourceIndices[1]]?.[sourceIndices[0]] : undefined;
  return { ...base, plan, error, tolerance: control.tolerance, sourceIndices, targetIndices, value,
    status: error <= control.tolerance && value === control.value ? 'control-passed' : 'control-failed' };
}
