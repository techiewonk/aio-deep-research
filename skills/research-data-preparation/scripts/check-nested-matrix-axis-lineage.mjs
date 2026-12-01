import { jsonDigest as digest } from './fixture-digests.mjs';

const total = values => values.reduce((sum, value) => sum + value, 0);
const unique = values => new Set(values).size === values.length;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const summary = values => {
  const present = values.filter(value => value !== null);
  return { count: present.length, sum: present.length ? total(present) : null,
    min: present.length ? Math.min(...present) : null, max: present.length ? Math.max(...present) : null };
};

export function normalizeMatrix(matrix, axis) {
  if (!matrix.length || !matrix[0].length || matrix.some(row => row.length !== matrix[0].length ||
      row.some(value => !Number.isFinite(value) || value < 0))) throw new Error('Invalid toy matrix');
  if (!['row', 'column'].includes(axis)) throw new Error('Declare normalization axis');
  const transpose = values => values[0].map((_, i) => values.map(row => row[i]));
  const vectors = axis === 'row' ? matrix : transpose(matrix);
  const method = axis === 'row' ? 'divide-by-sum' : 'min-max';
  const results = vectors.map(values => {
    const raw = summary(values);
    const denominator = axis === 'row' ? raw.sum : raw.max - raw.min;
    const reason = denominator ? null : axis === 'row' ? 'zero-row-sum' : 'constant-column';
    const normalized = values.map(value => reason ? null : (value - (axis === 'row' ? 0 : raw.min)) / denominator);
    return { raw, normalized, normalizedSummary: summary(normalized), reason };
  });
  const byAxis = results.map(result => result.normalized);
  return { axis, method, rawSha256: digest(matrix), values: axis === 'row' ? byAxis : transpose(byAxis), results };
}

export function nestedMatrix({ rows, fields, excludedRows, excludedFields, annotations }, expectedLinks, denominator) {
  if (!equal(rows.map(({ id, group }) => [id, group]), expectedLinks) || !unique(rows.map(row => row.id))) {
    throw new Error('Row identity or group assignment mismatch');
  }
  if (!unique(fields) || rows.some(row => row.values.length !== fields.length) ||
      !unique(excludedRows) || !unique(excludedFields) || excludedRows.some(id => !rows.some(row => row.id === id)) ||
      excludedFields.some(field => !fields.includes(field))) throw new Error('Invalid axes or filter');
  if (denominator !== 'group') throw new Error('Group-level denominator required');
  const rowDispositions = rows.map(row => ({ id: row.id, kept: !excludedRows.includes(row.id) }));
  const fieldDispositions = fields.map(id => ({ id, kept: !excludedFields.includes(id) }));
  const kept = rows.filter((_, i) => rowDispositions[i].kept);
  const matrix = kept.map(row => row.values.filter((_, i) => fieldDispositions[i].kept));
  const raw = structuredClone({ rows, fields });
  const normalized = normalizeMatrix(matrix, 'row').values;
  return { raw, rawSha256: digest(raw), rowDispositions, fieldDispositions, normalized,
    axes: { rows: kept.map(row => row.id), fields: fieldDispositions.filter(field => field.kept).map(field => field.id) },
    denominator: { unit: denominator, n: new Set(kept.map(row => row.group)).size },
    memberships: kept.map((row, i) => {
      const cluster = normalized[i][0] === null ? null : normalized[i][0] >= 0.5 ? 'A' : 'B';
      const candidates = cluster === null ? [] : [...(annotations[cluster] ?? [])];
      return { id: row.id, cluster, candidates, label: candidates.length === 1 ? candidates[0] : null,
        status: candidates.length === 1 ? 'assigned-in-fixture' : candidates.length ? 'tentative' : 'unassigned' };
    }) };
}
