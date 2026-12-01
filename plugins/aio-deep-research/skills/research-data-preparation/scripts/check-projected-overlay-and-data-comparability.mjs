import { createHash } from 'node:crypto';

// These are fixture-local coordinate systems, not registered CRS definitions.
export const projected = 'classroom:grid-m:v1';
export const angular = 'classroom:grid-deg:v1';
export const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');

function requireCRS(crs) {
  if (!crs) throw new Error('missing CRS');
  if (crs !== projected && crs !== angular) throw new Error('unsupported CRS');
}

function requirePoint(xy) {
  if (!Array.isArray(xy) || xy.length !== 2 || !xy.every(Number.isFinite)) {
    throw new Error('invalid coordinate pair');
  }
}

function uniqueRows(rows) {
  const byId = new Map();
  for (const row of rows) {
    if (!row.id || byId.has(row.id)) throw new Error('missing or duplicate ID');
    byId.set(row.id, row);
  }
  return byId;
}

export function projectPoints(layer) {
  requireCRS(layer.crs);
  const rows = layer.rows.map(row => {
    requirePoint(row.xy);
    return { ...row, xy: row.xy.map(n => layer.crs === angular ? n * 1000 : n) };
  });
  return { inputCRS: layer.crs, crs: projected, rows };
}

function bounds(ring) {
  if (!Array.isArray(ring) || ring.length !== 5) throw new Error('invalid rectangle ring');
  ring.forEach(requirePoint);
  const corners = ring.slice(0, 4);
  const xs = [...new Set(corners.map(([x]) => x))];
  const ys = [...new Set(corners.map(([, y]) => y))];
  if (xs.length !== 2 || ys.length !== 2 || new Set(corners.map(xy => xy.join(','))).size !== 4 ||
      ring[0].some((n, i) => n !== ring[4][i]) || corners.some(([x, y], i) => {
        const [u, v] = ring[i + 1];
        return (x === u) === (y === v);
      })) throw new Error('invalid rectangle ring');
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

export function areas(layer) {
  requireCRS(layer.crs);
  if (layer.crs !== projected) throw new Error('area requires projected units');
  return [...uniqueRows(layer.rows).values()].map(({ id, ring }) => {
    const [x0, x1, y0, y1] = bounds(ring);
    return { id, areaM2: (x1 - x0) * (y1 - y0) };
  });
}

export function roundTripReceipt(before, serialized, tolerance) {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error('invalid area tolerance');
  const after = JSON.parse(serialized);
  const beforeAreas = areas(before);
  const afterAreas = uniqueRows(areas(after));
  if (beforeAreas.length !== afterAreas.size || beforeAreas.some(row => !afterAreas.has(row.id))) {
    throw new Error('round-trip feature identity changed');
  }
  for (const { id, areaM2 } of beforeAreas) {
    if (Math.abs(areaM2 - afterAreas.get(id).areaM2) > tolerance) throw new Error('area changed beyond tolerance');
  }
  return after;
}

export function overlay(points, cells, predicate) {
  requireCRS(points.crs);
  requireCRS(cells.crs);
  if (points.crs !== projected || cells.crs !== points.crs) {
    throw new Error('explicit transformation to pinned CRS required');
  }
  if (!['within', 'intersects'].includes(predicate)) throw new Error('declare a supported predicate');
  const boxes = [...uniqueRows(cells.rows).values()].map(({ id, ring }) => [id, bounds(ring)]);
  return [...uniqueRows(points.rows).values()].map(({ id, xy }) => {
    requirePoint(xy);
    const [x, y] = xy;
    const interior = [];
    const boundary = [];
    const all = [];
    for (const [cell, [x0, x1, y0, y1]] of boxes) {
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      all.push(cell);
      (x > x0 && x < x1 && y > y0 && y < y1 ? interior : boundary).push(cell);
    }
    return { id, predicate, matches: predicate === 'within' ? interior : all, boundary,
      disposition: interior.length ? 'matched' : boundary.length ? 'border' : 'unmatched' };
  });
}

export function datedOverlay(points, slices) {
  if (points.timeUnit !== 'day' || slices.some(s => s.timeUnit !== points.timeUnit)) {
    throw new Error('unmatched time unit');
  }
  const byDate = uniqueRows(slices.map(s => ({ ...s, id: s.date })));
  if (!points.gridId || slices.some(s => s.gridId !== points.gridId)) throw new Error('unmatched grid ID');
  if (slices.some(s => s.crs !== projected) || points.crs !== projected) throw new Error('wrong slice CRS');
  return [...uniqueRows(points.rows).values()].flatMap(point => {
    const slice = byDate.get(point.date);
    if (!slice) throw new Error('uncovered date');
    const [hit] = overlay({ ...points, rows: [point] }, slice, 'within');
    return (hit.matches.length ? hit.matches : [null]).map(cellId => ({
      pointId: point.id, cellId, date: point.date, gridId: slice.gridId, disposition: hit.disposition,
    }));
  });
}

export function mapInput(layer, distanceM) {
  if (layer.crs !== projected || !Number.isFinite(distanceM) || distanceM <= 0) throw new Error('pin projected neighborhood');
  const rows = [...uniqueRows(layer.rows).values()];
  const neighbors = [];
  rows.forEach((a, i) => {
    requirePoint(a.xy);
    if (!Number.isFinite(a.residual)) throw new Error('missing residual');
    for (const b of rows.slice(0, i)) {
      if (Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]) <= distanceM) {
        neighbors.push({ ids: [b.id, a.id], sameSign: a.residual * b.residual > 0 });
      }
    }
  });
  return { mapSpec: { crs: layer.crs, rowsSha256: digest(rows), markFields: ['xy', 'residual'] }, distanceM, neighbors };
}

export function normalizeMeasurement(row) {
  const factor = new Map([['cm', 0.01], ['m', 1]]).get(row.unit);
  if (!factor || !Number.isFinite(row.value) || !['=', '>='].includes(row.relation)) {
    throw new Error('unsupported measurement');
  }
  return { ...row, normalized: { value: row.value * factor, unit: 'm', relation: row.relation } };
}

export function exactReplicate(left, right) {
  if (!left.condition || !right.condition || left.condition !== right.condition) return 'unlike-or-unknown-condition';
  if (!left.measure || left.measure !== right.measure) return 'unlike-or-unknown-measure';
  if (left.normalized.relation !== '=' || right.normalized.relation !== '=') return 'not-exact';
  if (left.normalized.unit !== right.normalized.unit) return 'unlike-unit';
  return 'poolable';
}

export function pricePanel(periods, rows) {
  const byMonth = uniqueRows(rows);
  return periods.map(id => {
    const row = byMonth.get(id);
    if (!row || row.status === 'unavailable') return { id, value: null, status: 'unavailable' };
    if (row.status !== 'observed' || row.unit !== 'credits/pack' || !Number.isFinite(row.value) ||
        !Number.isInteger(row.itemsPerPack) || row.itemsPerPack <= 0) throw new Error('unknown price basis');
    return { ...row, perItem: row.value / row.itemsPerPack, comparisonUnit: 'credits/item' };
  });
}

export function archiveReceipt(rows) {
  return rows.map(row => {
    if (!row.unit || !row.released || !((row.status === 'suppressed' && row.value === null && row.reason) ||
        (row.status === 'observed' && Number.isFinite(row.value)))) throw new Error('invalid archived observation');
    return { ...row };
  });
}

export function nestedCheckpoint(raw, metadata, { threshold, split, seed }) {
  const labels = uniqueRows(metadata);
  const byId = uniqueRows(raw);
  if (labels.size !== byId.size || ![threshold, split].every(Number.isFinite) || !Number.isInteger(seed)) {
    throw new Error('invalid checkpoint inputs');
  }
  const excludedByBatch = Object.create(null);
  const dispositions = [...byId.values()].map(({ id, counts }) => {
    const label = labels.get(id);
    if (!label?.group || !label.batch || !counts.length || !counts.every(n => Number.isInteger(n) && n >= 0)) {
      throw new Error('invalid row or metadata');
    }
    const total = counts.reduce((a, b) => a + b, 0);
    const kept = total >= threshold;
    if (!kept) excludedByBatch[label.batch] = (excludedByBatch[label.batch] ?? 0) + 1;
    // Deterministic teaching rule; not a clustering algorithm.
    const tieGoesHigh = seed % 2 === 0;
    return { id, group: label.group, batch: label.batch, kept,
      cluster: kept ? (total > split || (total === split && tieGoesHigh) ? 'high' : 'low') : null };
  });
  return { raw: structuredClone(raw), rawSha256: digest(raw), threshold, split, seed, dispositions, excludedByBatch: { ...excludedByBatch } };
}

export function groupDenominator(checkpoint, pinnedMetadata, unit) {
  const byId = uniqueRows(pinnedMetadata);
  if (byId.size !== checkpoint.dispositions.length) throw new Error('label alignment mismatch');
  for (const row of uniqueRows(checkpoint.dispositions).values()) {
    const label = byId.get(row.id);
    if (!label || row.group !== label.group || row.batch !== label.batch) throw new Error('label alignment mismatch');
  }
  if (unit !== 'group') throw new Error('group-level denominator required');
  return new Set(checkpoint.dispositions.filter(row => row.kept).map(row => row.group)).size;
}

export function annotationCrosswalk(records, { alias, catalog, length }) {
  if (!alias || !Number.isSafeInteger(length) || length < 1) throw new Error('pin alias and extent');
  const candidates = records.filter(row => row.alias === alias && (catalog === undefined || row.catalog === catalog));
  const rows = candidates.map(row => {
    if (!row.id || !row.catalog || !row.release) throw new Error('unversioned candidate');
    const valid = Number.isSafeInteger(row.start) && Number.isSafeInteger(row.end) &&
      row.start >= 1 && row.start <= row.end && row.end <= length;
    return { ...row, intervalStatus: valid ? 'in-range' : 'out-of-range' };
  });
  return { alias, catalog: catalog ?? null, length, candidateState: ['zero', 'one'][rows.length] ?? 'multiple', rows };
}
