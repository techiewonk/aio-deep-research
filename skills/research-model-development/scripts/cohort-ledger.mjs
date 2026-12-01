import { createHash } from 'node:crypto';

const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };
const text = x => typeof x === 'string' && x.trim().length > 0;
const tick = x => Number.isSafeInteger(x) && x >= 0;
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export const recordDigest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function index(rows, key = 'id') {
  requireThat(Array.isArray(rows) && rows.length <= 256, 'Expected a bounded record list');
  const result = new Map();
  for (const row of rows) {
    const id = row?.[key];
    requireThat(text(id) && !result.has(id), `Invalid or duplicate ${key}`);
    result.set(id, row);
  }
  return result;
}

function checkGroups(rows, key) {
  const splits = new Map();
  for (const row of rows) {
    const id = row[key];
    requireThat(text(id) && ['train', 'held-out'].includes(row.split), `Invalid ${key} split record`);
    requireThat(!splits.has(id) || splits.get(id) === row.split, `${key} overlaps splits: ${id}`);
    splits.set(id, row.split);
  }
  requireThat(new Set(splits.values()).size === 2, 'Both splits are required');
}

export function prepareCohort({ encounters, features, mapping }) {
  const byEncounter = index(encounters);
  index(features);
  checkGroups(encounters, 'patient');
  requireThat(text(mapping.revision), 'A current mapping revision is required');
  const mapped = index(mapping.codes, 'code');
  requireThat(mapping.codes.every(r => text(r.field)), 'Missing mapped field');
  const states = new Map(encounters.map(r => {
    requireThat(tick(r.cutoff) && [0, 1].includes(r.outcome), 'Invalid encounter cutoff or label');
    return [r.id, []];
  }));
  const rejected = [];
  for (const r of features) {
    const e = byEncounter.get(r.encounter);
    requireThat(e && tick(r.occurred) && tick(r.available) && r.available >= r.occurred && Number.isFinite(r.value),
      'Invalid feature lineage');
    if (r.mappingRevision !== mapping.revision) rejected.push({ id: r.id, reason: 'stale mapping cache' });
    else if (r.occurred > e.cutoff || r.available > e.cutoff) rejected.push({ id: r.id, reason: 'after prediction cutoff' });
    else {
      requireThat(mapped.has(r.code), 'Unmapped feature code');
      states.get(e.id).push({ id: r.id, field: mapped.get(r.code).field, occurred: r.occurred, available: r.available, value: r.value });
    }
  }
  return { rejected, rows: encounters.map(({ id, patient, split, cutoff, outcome }) => {
    const kept = states.get(id).sort((a, b) => compareId(a.id, b.id));
    return { id, patient, split, cutoff, outcome, kept,
      inputsSha256: recordDigest([id, patient, split, cutoff, mapping.revision, kept]) };
  }) };
}
