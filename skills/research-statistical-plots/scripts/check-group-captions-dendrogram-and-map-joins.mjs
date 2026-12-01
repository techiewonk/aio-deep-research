const MAX_ROWS = 32;
const TOKEN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
const LABEL = /^[A-Za-z0-9][A-Za-z0-9 %_-]{0,59}$/;
const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const safeText = (value, pattern) => typeof value === 'string' && pattern.test(value) && value === value.trim();

function indexRows(rows, label, min = 0) {
  if (!Array.isArray(rows) || rows.length < min || rows.length > MAX_ROWS) {
    throw new Error(`${label}: expected ${min}–${MAX_ROWS} rows`);
  }
  const byId = new Map();
  for (const row of rows) {
    if (!safeText(row?.id, TOKEN)) throw new Error(`${label}: invalid ID`);
    if (byId.has(row.id)) throw new Error(`${label}: duplicate ID ${row.id}`);
    byId.set(row.id, row);
  }
  return byId;
}

export function describeTwoGroups({ unit, statistic, intervalLabel, groups }) {
  if (![unit, statistic, intervalLabel].every(text => safeText(text, LABEL)) || groups?.length !== 2) {
    throw new Error('Expected two groups, units, a statistic, and a supplied interval label');
  }
  indexRows(groups, 'groups', 2);
  for (const { label, estimate, low, high } of groups) {
    if (!safeText(label, LABEL) || ![estimate, low, high].every(Number.isFinite) || low > estimate || estimate > high) {
      throw new Error('Invalid group label or interval');
    }
  }
  const [a, b] = groups;
  if (a.label === b.label) throw new Error('Group labels must distinguish the groups');
  const comparison = a.estimate < b.estimate ? 'lower than' : a.estimate > b.estimate ? 'higher than' : 'equal to';
  const overlaps = Math.max(a.low, b.low) <= Math.min(a.high, b.high);
  return `${a.label}: ${a.estimate} ${unit} (${intervalLabel}: ${a.low} to ${a.high} ${unit}). ` +
    `${b.label}: ${b.estimate} ${unit} (${intervalLabel}: ${b.low} to ${b.high} ${unit}). ` +
    `The plotted ${statistic} for ${a.label} is ${comparison} that for ${b.label}. ` +
    `The intervals ${overlaps ? 'overlap' : 'do not overlap'}. ` +
    'This comparison is descriptive; the figure alone does not establish a causal effect or determine statistical significance.';
}

export function auditDendrogram(samples, metadata, displayedLeaves) {
  const byId = indexRows(samples, 'samples', 2);
  const labels = indexRows(metadata, 'metadata');
  const matrixIds = [...byId.keys()].sort(compareText);
  for (const { position } of byId.values()) {
    if (!Number.isInteger(position) || Math.abs(position) > 1_000_000) throw new Error('Invalid sample position');
  }
  for (const { label } of labels.values()) {
    if (!safeText(label, LABEL)) throw new Error('Invalid metadata label');
  }
  const matrix = matrixIds.map(a => matrixIds.map(b => Math.abs(byId.get(a).position - byId.get(b).position)));
  const offsets = new Map(matrixIds.map((id, i) => [id, i]));
  const distance = (a, b) => Math.min(...a.ids.flatMap(i => b.ids.map(j => matrix[offsets.get(i)][offsets.get(j)])));
  let clusters = matrixIds.map(key => ({ key, ref: { sample: key }, ids: [key] }));
  const merges = [];
  while (clusters.length > 1) {
    clusters.sort((a, b) => compareText(a.key, b.key));
    let best = Infinity;
    let first, second;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const value = distance(clusters[i], clusters[j]);
        if (value < best) [best, first, second] = [value, clusters[i], clusters[j]];
      }
    }
    const ref = { merge: merges.length };
    merges.push({ ...ref, left: first.ref, right: second.ref, height: best });
    clusters = clusters.filter(node => node !== first && node !== second);
    clusters.push({ key: first.key, ref, ids: [...first.ids, ...second.ids] });
  }
  const leafIds = clusters[0].ids;
  const leaves = leafIds.map(id => ({ id, label: labels.get(id)?.label ?? null }));
  const shown = indexRows(displayedLeaves, 'displayed leaves');
  const missingMetadata = matrixIds.filter(id => !labels.has(id));
  const extraMetadata = [...labels.keys()].filter(id => !byId.has(id)).sort(compareText);
  const labelMismatches = leaves.filter(({ id, label }) => !shown.has(id) || shown.get(id).label !== label)
    .map(({ id, label }) => ({ id, expected: label, displayed: shown.get(id)?.label ?? null }));
  const orderMatches = shown.size === leafIds.length && displayedLeaves.every(({ id }, i) => id === leafIds[i]);
  return { matrixIds, matrix, merges, leafIds, leaves, missingMetadata, extraMetadata, labelMismatches, orderMatches,
    ok: orderMatches && !missingMetadata.length && !extraMetadata.length && !labelMismatches.length };
}

export function reviewMapJoin({ featureCrs, observationCrs, features, observations }) {
  const boundaries = indexRows(features, 'features', 1);
  const rows = indexRows(observations, 'observations');
  const compatibleCrs = safeText(featureCrs, TOKEN) && featureCrs === observationCrs;
  const unmatchedFeatures = [...boundaries.keys()].filter(id => !rows.has(id)).sort(compareText);
  const unmatchedObservations = [...rows.keys()].filter(id => !boundaries.has(id)).sort(compareText);
  const rateIssues = [];
  const normalized = [];
  for (const id of [...rows.keys()].sort(compareText)) {
    const { count, denominator } = rows.get(id);
    if (denominator == null) rateIssues.push({ id, reason: 'missing-denominator' });
    else if (!Number.isSafeInteger(denominator) || denominator <= 0) rateIssues.push({ id, reason: 'invalid-denominator' });
    else if (!Number.isSafeInteger(count) || count < 0) rateIssues.push({ id, reason: 'invalid-count' });
    else if (compatibleCrs && boundaries.has(id)) normalized.push({ id, count, denominator, rate: count / denominator });
  }
  const ok = compatibleCrs && !rateIssues.length && !unmatchedFeatures.length && !unmatchedObservations.length;
  return { compatibleCrs, unmatchedFeatures, unmatchedObservations, rateIssues, normalized, ok };
}
