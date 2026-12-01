import {
  digest, normalizeMeasurement, exactReplicate,
} from './check-projected-overlay-and-data-comparability.mjs';
import { toyCrystalAudit } from './check-frozen-data-lineage.mjs';
import { sha256 } from './check-workbook-join-climate-and-csv-lock.mjs';

const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);

// Reconcile fictional labels only. Never allocate counts to multiple targets.
export function reconcileLabels(release, counts, mappings) {
  if (!label(release) || [...counts, ...mappings].some(row => row.release !== release)) {
    throw new Error('missing or mixed reference release');
  }
  const byInput = new Map();
  for (const { input, target } of mappings) {
    if (!label(input) || !label(target)) throw new Error('invalid mapping label');
    if (!byInput.has(input)) byInput.set(input, new Set());
    byInput.get(input).add(target);
  }
  const seen = new Set();
  const totals = new Map();
  const unresolved = [];
  const width = counts[0]?.values?.length ?? 0;
  for (const { input, values } of counts) {
    if (!label(input) || seen.has(input) || !Array.isArray(values) || width < 1 || values.length !== width ||
        !Array.from(values).every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('invalid count row');
    seen.add(input);
    const candidates = [...(byInput.get(input) ?? [])].sort();
    if (candidates.length !== 1) {
      unresolved.push({ input, values: [...values], candidates, status: candidates.length ? 'ambiguous' : 'unmapped' });
      continue;
    }
    const [target] = candidates;
    const prior = totals.get(target) ?? Array(width).fill(0);
    const next = prior.map((n, i) => n + values[i]);
    if (!next.every(Number.isSafeInteger)) throw new Error('unsafe total');
    totals.set(target, next);
  }
  return { release, countsSha256: digest(counts), mappingsSha256: digest(mappings), totals: Object.fromEntries(totals), unresolved };
}

export function measurementLedger(left, right) {
  const observations = [left, right].map(normalizeMeasurement);
  const comparison = exactReplicate(...observations);
  return { observations, comparison, poolable: comparison === 'poolable' };
}

// The mini format omits occupancy; this is an intentionally lossy JSON conversion.
export function convertToyCell(cell) {
  return JSON.stringify({ metric: cell.metric, declaredOperations: cell.declaredOperations,
    sites: cell.sites.map(({ species, fractional }) => ({ species, fractional })) });
}

export function fidelityReceipt(before, convertedBytes, tolerances) {
  if (tolerances.length !== 2 || tolerances[0] >= tolerances[1]) throw new Error('declare two increasing tolerances');
  const after = JSON.parse(convertedBytes);
  const audits = tolerances.map(tolerance => toyCrystalAudit(before, after, tolerance));
  const [strict, loose] = audits;
  const occupancyLoss = Object.hasOwn(strict.sites[0], 'occupancy') && !Object.hasOwn(strict.sites[1], 'occupancy');
  const toleranceSensitive = loose.symmetry.some((n, i) => n !== strict.symmetry[i]);
  const blockers = [
    ...(occupancyLoss ? ['occupancy-loss'] : strict.occupancyIssue ? ['occupancy-mismatch-or-invalid'] : []),
    ...(toleranceSensitive ? ['tolerance-sensitive-symmetry'] : []),
    ...(!audits.every(audit => audit.speciesMatch && audit.positionsMatch) ? ['site-mismatch'] : []),
    ...(!audits.every(audit => audit.declaredSymmetryMatches) ? ['declared-symmetry-not-confirmed'] : []),
  ];
  return { beforeSha256: digest(before), convertedSha256: sha256(convertedBytes), occupancy: {
    before: strict.sites[0].occupancy ?? null, after: strict.sites[1].occupancy ?? null, lost: occupancyLoss,
  }, symmetry: audits.map(({ tolerance, symmetry: [before, after] }) => ({ tolerance, before, after })),
  blockers, equivalence: blockers.length ? 'withheld' : 'no-discrepancy-in-toy-check' };
}
