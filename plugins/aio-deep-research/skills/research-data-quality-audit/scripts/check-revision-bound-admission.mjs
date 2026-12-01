import { createHash } from 'node:crypto';
import { equal } from './toy-round-trip-comparison-helpers.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// This deliberately narrow CSV subset is for generated fixtures, not arbitrary imports.
export function revisionReceipts(csv, dictionary, revision, policy) {
  const datasetSha256 = sha(csv);
  const binding = { datasetSha256, dictionaryRevision: dictionary.revision, revision: revision.id };
  const fields = dictionary.fields.map(({ name, type, missing, unitField, unit }) => ({ name, type, missing, unitField, unit }));
  if (/["\r]/.test(csv)) throw new Error('unsupported toy CSV dialect');
  const [header, ...rows] = csv.replace(/\n$/, '').split('\n').map(line => line.split(','));
  const defects = [], missingCounts = {};
  if (!equal(header, fields.map(field => field.name))) defects.push({ rule: 'columns' });
  else rows.forEach((row, i) => {
    if (row.length !== header.length) { defects.push({ rule: 'row-width', row: i + 1 }); return; }
    fields.forEach((field, j) => {
      const value = row[j];
      if (field.missing !== undefined && value === field.missing) {
        missingCounts[field.name] = (missingCounts[field.name] ?? 0) + 1;
        return;
      }
      const valid = field.type === 'number' ? /^[+-]?\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value))
        : field.type === 'text' && value.length > 0;
      if (!valid) defects.push({ rule: 'type', field: field.name, row: i + 1 });
      if (field.unitField && row[header.indexOf(field.unitField)] !== field.unit) defects.push({ rule: 'unit', field: field.name, row: i + 1 });
    });
  });
  const isoTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  const ageHours = isoTime(policy.evaluatedAt) && isoTime(revision.updatedAt)
    ? (Date.parse(policy.evaluatedAt) - Date.parse(revision.updatedAt)) / 3_600_000 : null;
  const freshness = ageHours === null || ageHours < 0 || !Number.isFinite(policy.maxHours) || policy.maxHours < 0
    ? 'unassessed' : ageHours <= policy.maxHours ? 'pass' : 'stale';
  return { codebook: { ...binding, fields }, validation: { ...binding, schema: defects.length ? 'fail' : 'pass', defects, missingCounts,
    freshness, ageHours, updatedAt: revision.updatedAt, evaluatedAt: policy.evaluatedAt, maxHours: policy.maxHours } };
}
