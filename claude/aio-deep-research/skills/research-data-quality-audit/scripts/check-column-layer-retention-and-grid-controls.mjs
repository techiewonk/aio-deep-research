// Bounded, in-memory checks for fictional records. No parsers or external I/O.
import { isDeepStrictEqual } from 'node:util';

export function auditColumn({ reference, allowed, threshold }, before, after) {
  if (!reference.release || !Number.isFinite(reference.mean) || !Number.isFinite(threshold) || threshold < 0) {
    throw new Error('Invalid profile contract');
  }
  function profile(rows) {
    const values = rows.map(r => r.quantity);
    const mean = values.length && values.every(Number.isFinite)
      ? values.reduce((sum, n) => sum + n, 0) / values.length : null;
    const gap = mean === null ? null : Math.abs(mean - reference.mean);
    return {
      domain: rows.length ? rows.some(r => !allowed.includes(r.category)) : null,
      drift: Number.isFinite(gap) ? gap > threshold : null,
      gap: Number.isFinite(gap) ? gap : null,
    };
  }
  const initial = profile(before);
  const retest = profile(after);
  return {
    referenceRelease: reference.release, threshold, initialGap: initial.gap, retestGap: retest.gap,
    findings: Object.fromEntries(['domain', 'drift'].filter(rule => initial[rule] === true)
      .map(rule => [rule, retest[rule] === false ? 'closed' : retest[rule] === true ? 'open' : 'retest-indeterminate'])),
  };
}

export function compareLayer(expected, reloaded) {
  for (const axis of ['sampleIds', 'featureIds']) {
    if (!isDeepStrictEqual(expected[axis], reloaded[axis])) return { status: 'failed', reason: axis };
  }
  if (!isDeepStrictEqual(Object.keys(expected.layers).sort(), Object.keys(reloaded.layers).sort())) {
    return { status: 'failed', reason: 'layer-names' };
  }
  for (const [name, values] of Object.entries(expected.layers)) {
    const layer = reloaded.layers[name];
    if (!Array.isArray(layer) || layer.length !== expected.sampleIds.length ||
        layer.some(row => !Array.isArray(row) || row.length !== expected.featureIds.length) ||
        !isDeepStrictEqual(values, layer)) return { status: 'failed', reason: 'layer-values', layer: name };
  }
  return { status: 'matched' };
}

export function rankAccount(posts) {
  if (!posts.length || posts.some(p => !p.locator || !Number.isSafeInteger(p.views) || p.views < 0) ||
      new Set(posts.map(p => p.locator)).size !== posts.length) return { status: 'invalid', ranks: [] };
  const sorted = [...posts].sort((a, b) => a.views - b.views);
  const median = (sorted[Math.floor((sorted.length - 1) / 2)].views / 2) +
    (sorted[Math.floor(sorted.length / 2)].views / 2);
  if (median === 0) return { status: 'zero-median', ranks: [] };
  const descending = [...posts].sort((a, b) => b.views - a.views);
  let rank = 0;
  return { status: 'ranked', ranks: descending.map((post, i) => {
    if (i === 0 || post.views !== descending[i - 1].views) rank = i + 1;
    return { rank, locator: post.locator, lift: post.views / median };
  }) };
}

export function retentionMatrix(cohorts, { asOfDay, horizonDays, definitionVersion }) {
  if (!Number.isSafeInteger(asOfDay) || !Number.isSafeInteger(horizonDays) || horizonDays <= 0 || !definitionVersion) {
    throw new Error('Invalid retention contract');
  }
  return cohorts.map(({ id, enrollees }) => {
    const counts = { enrolled: enrollees.length, eligible: 0, retained: 0, nonretained: 0, unclassified: 0 };
    for (const { enrolledDay, observedThroughDay, retainedAtHorizon } of enrollees) {
      const due = enrolledDay + horizonDays;
      if (!Number.isSafeInteger(enrolledDay) || !Number.isSafeInteger(due) || due > asOfDay ||
          !Number.isSafeInteger(observedThroughDay) || observedThroughDay > asOfDay || observedThroughDay < due ||
          typeof retainedAtHorizon !== 'boolean') {
        counts.unclassified++;
      } else {
        counts.eligible++;
        counts[retainedAtHorizon ? 'retained' : 'nonretained']++;
      }
    }
    return { id, definitionVersion, asOfDay, horizonDays, ...counts,
      rate: counts.eligible ? counts.retained / counts.eligible : null };
  });
}

export function measureBands(bitmap, regions, background, ceiling) {
  if (!Number.isFinite(ceiling) || ceiling <= 0) throw new Error('Invalid ceiling');
  function pixels({ x, y, width, height }) {
    if (![x, y, width, height].every(Number.isSafeInteger) || x < 0 || y < 0 ||
        width <= 0 || height <= 0 || y + height > bitmap.length) return [];
    const values = [];
    for (let j = y; j < y + height; j++) {
      if (!Array.isArray(bitmap[j]) || x + width > bitmap[j].length) return [];
      for (let i = x; i < x + width; i++) values.push(bitmap[j][i]);
    }
    return values;
  }
  const usable = values => values.length > 0 && values.every(n => Number.isFinite(n) && n >= 0 && n < ceiling);
  const bg = pixels(background);
  if (!usable(bg)) throw new Error('Unusable background');
  const level = bg.reduce((sum, n) => sum + n, 0) / bg.length;
  return regions.map(roi => {
    const sample = pixels(roi);
    const status = sample.some(n => n === ceiling) ? 'saturated' : usable(sample) ? 'usable' : 'invalid';
    return { roi, background, ceiling, status,
      correctedMean: status === 'usable' ? sample.reduce((sum, n) => sum + n, 0) / sample.length - level : null };
  });
}

// Only a declared, axis-aligned affine conversion between the two invented grids.
export function auditControlPoint(source, target, point, recipe) {
  const [x, y] = point;
  const sameGrid = ['crs', 'origin', 'resolution'].every(key => isDeepStrictEqual(source[key], target[key])) &&
    source.values.length === target.values.length && source.values[0].length === target.values[0].length;
  const directOverlay = sameGrid ? 'aligned' : 'blocked';
  if (!recipe || recipe.from !== target.crs || recipe.to !== source.crs || recipe.method !== 'nearest' ||
      !recipe.selectionReason || ![recipe.scale, recipe.offset].every(pair =>
        Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1])) ||
      recipe.scale.some(n => n === 0)) return { directOverlay, status: 'no-valid-recipe' };
  if (![x, y].every(i => Number.isSafeInteger(i) && i >= 0) || target.values[y]?.[x] === undefined) {
    return { directOverlay, status: 'outside-target' };
  }
  const targetWorld = [x, y].map((index, i) => target.origin[i] + (index + 0.5) * target.resolution[i]);
  const sourceWorld = targetWorld.map((n, i) => n * recipe.scale[i] + recipe.offset[i]);
  const [sx, sy] = sourceWorld.map((n, i) => Math.floor((n - source.origin[i]) / source.resolution[i]));
  const value = source.values[sy]?.[sx];
  return { directOverlay, status: value === undefined ? 'outside-source' : 'sampled', recipe,
    targetWorld, sourceWorld, sourceIndex: [sx, sy], value: value ?? null };
}
