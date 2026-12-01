import { auditActivations } from './check-denominator-and-schema-audits.mjs';
import { auditCuration } from './check-declared-compatibility-and-lineage.mjs';
import { count } from './bounded-keyed-receipt-guards.mjs';

const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
const list = (value, max) => {
  if (!Array.isArray(value) || value.length > max) throw new TypeError('Invalid fixture list');
  return Array.from(value);
};
function keyed(rows, field, max = 256) {
  const byKey = new Map();
  for (const row of list(rows, max)) {
    const key = row?.[field];
    if (!token(key) || byKey.has(key)) throw new TypeError(`Invalid or duplicate ${field}`);
    byKey.set(key, row);
  }
  return byKey;
}

// Equal-sized cells in a declared 2-by-2 administrative teaching design only.
export function auditBatchSignal(rows, { batches, groups } = {}) {
  const axis = values => Array.isArray(values) && values.length === 2 && Array.from(values).every(token) && values[0] !== values[1];
  if (!axis(batches) || !axis(groups)) throw new TypeError('Expected two batches and two groups');
  const input = [...keyed(rows, 'id').values()];
  if (input.some(row => !batches.includes(row.batch) || !groups.includes(row.group) ||
      !Number.isInteger(row.value) || Math.abs(row.value) > 1000000)) throw new TypeError('Invalid teaching measurement');
  const cells = batches.flatMap(batch => groups.map(group => ({ batch, group,
    n: input.filter(row => row.batch === batch && row.group === group).length })));
  const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const means = (records, field, order) => order.map(label => mean(records.filter(row => row[field] === label).map(row => row.value)));
  const difference = ([a, b]) => a === null || b === null ? null : b - a;
  const effects = records => ({ batch: difference(means(records, 'batch', batches)), group: difference(means(records, 'group', groups)) });
  const before = effects(input);
  const held = reason => ({ cells, before, after: null, corrected: null, preservation: 'withheld', reason });
  if (cells.some(cell => cell.n === 0)) {
    const diagonalOnly = cells[0].n > 0 && cells[3].n > 0 && !cells[1].n && !cells[2].n;
    const reverseOnly = cells[1].n > 0 && cells[2].n > 0 && !cells[0].n && !cells[3].n;
    return held(diagonalOnly || reverseOnly ? 'confounded' : 'incomplete-crossing');
  }
  if (cells.some(cell => cell.n !== cells[0].n)) return held('unequal-cell-counts');
  const batchMeans = means(input, 'batch', batches);
  const grand = mean(input.map(row => row.value));
  const corrected = input.map(({ id, batch, group, value }) => ({ id, batch, group,
    value: value - batchMeans[batches.indexOf(batch)] + grand }));
  const after = effects(corrected);
  const epsilon = 1e-8;
  const preserved = Math.abs(before.group) > epsilon && Math.abs(after.group - before.group) <= epsilon;
  const reduced = Math.abs(before.batch) - Math.abs(after.batch) > epsilon;
  return { cells, before, after, corrected, preservation: preserved && reduced ? 'toy-contrast-preserved' : 'withheld',
    reason: !preserved ? 'no-preserved-nonzero-contrast' : !reduced ? 'no-batch-reduction' : null };
}

const isoDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
const text = value => typeof value === 'string' && value.length <= 256 && value.trim() !== '';
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

// Consumes reviewed match labels and an effort inventory as provided; never resolves or fetches them.
export function auditOccurrenceIntake(dataset, { asOf, maxUncertainty, effortByArea } = {}) {
  const { id, query, attribution, license, rows } = dataset ?? {};
  if (!token(id) || ![query, attribution, license].every(text) || !isoDay(asOf) ||
      !inRange(maxUncertainty, 0, 1000000)) throw new TypeError('Invalid occurrence intake contract');
  const effort = keyed(effortByArea, 'area', 64);
  if (!effort.size || [...effort.values()].some(row => !count(row.visits))) throw new TypeError('Invalid declared effort');
  const coverageLimited = new Set([...effort.values()].map(row => row.visits)).size > 1 ||
    [...effort.values()].some(row => row.visits === 0);
  const retained = [], quarantined = [];
  for (const row of keyed(rows, 'id').values()) {
    const reasons = [];
    if (row.match !== 'exact' || !token(row.taxonId)) reasons.push('taxon-unresolved');
    if (!isoDay(row.date) || row.date > asOf) reasons.push('invalid-date');
    if (!inRange(row.latitude, -90, 90) || !inRange(row.longitude, -180, 180)) reasons.push('invalid-coordinate');
    if (!inRange(row.uncertainty, 0, maxUncertainty)) reasons.push('uncertainty-out-of-bounds');
    if (!effort.has(row.area) || !effort.get(row.area).visits) reasons.push('undeclared-or-unsampled-area');
    if (reasons.length) quarantined.push({ id: row.id, reasons });
    else retained.push({ id: row.id, taxonId: row.taxonId, area: row.area,
      coverage: coverageLimited ? 'coverage-limited' : 'declared-effort-only' });
  }
  return { dataset: { id, query, attribution, license }, asOf, maxUncertainty, coverageLimited, retained, quarantined };
}

export function auditRecordingExport(recording, reloaded, maxDrift) {
  const { id, sortRevision, units } = recording ?? {};
  if (!token(id) || !token(sortRevision) || !Number.isFinite(maxDrift) || maxDrift < 0) {
    throw new TypeError('Invalid simulator recording');
  }
  const rawUnits = [...keyed(units, 'id').values()].map(({ id, channel, drift, disposition }) => {
    if (!token(channel) || !Number.isFinite(drift) || !['keep', 'exclude', 'uncertain'].includes(disposition)) {
      throw new TypeError('Invalid simulator unit');
    }
    return { id, channel, drift, disposition };
  });
  const review = rawUnits.map(({ id, channel, drift, disposition }) => ({ id, channel, drift,
    disposition: Math.abs(drift) > maxDrift && disposition === 'keep' ? 'uncertain' : disposition }));
  const decisions = review.map(row => ({ ...row, decision: row.disposition === 'keep' ? 'keep' : 'exclude' }));
  const exported = list(reloaded?.units, 256);
  if (exported.some(row => !token(row?.id) || !token(row.channel))) throw new TypeError('Invalid exported unit');
  const audit = auditCuration(rawUnits, decisions, exported, maxDrift);
  if (reloaded.recordingId !== id || reloaded.sortRevision !== sortRevision) audit.issues.push({ code: 'export-lineage-mismatch' });
  const dispositions = keyed(reloaded.dispositions, 'id');
  for (const row of review) {
    if (dispositions.get(row.id)?.disposition !== row.disposition) audit.issues.push({ code: 'export-disposition-mismatch', id: row.id });
    dispositions.delete(row.id);
  }
  for (const id of dispositions.keys()) audit.issues.push({ code: 'unexpected-export-disposition', id });
  return { recordingId: id, sortRevision, rawUnits, review, acceptedIds: audit.keptIds,
    uncertainIds: review.filter(row => row.disposition === 'uncertain').map(row => row.id),
    driftingIds: audit.driftingIds, issues: audit.issues, accepted: audit.issues.length === 0 };
}

export function compareFormatSnapshots(left, right) {
  if (![left, right].every(row => token(row?.period) && token(row?.measure) && count(row.days) && row.days > 0) ||
      left.period === right.period) throw new TypeError('Expected distinct aggregate periods');
  const a = keyed(left.formats, 'format', 64), b = keyed(right.formats, 'format', 64);
  if ([...a.values(), ...b.values()].some(row => !count(row.total))) throw new TypeError('Invalid aggregate count');
  const leftOnly = [...a.keys()].filter(format => !b.has(format));
  const rightOnly = [...b.keys()].filter(format => !a.has(format));
  const sameBasis = left.measure === right.measure && left.days === right.days;
  const matched = sameBasis ? [...a.keys()].filter(format => b.has(format)).map(format => ({ format,
    before: a.get(format).total, after: b.get(format).total, change: b.get(format).total - a.get(format).total })) : [];
  return { periods: [left.period, right.period], matched, leftOnly, rightOnly, sameBasis,
    overall: sameBasis && matched.length && !leftOnly.length && !rightOnly.length ? 'comparable' : 'not-comparable' };
}

const validWindow = value => Array.isArray(value) && value.length === 2 && count(value[0]) && count(value[1]) && value[0] < value[1];
export function auditVersionedRetention(definition, groups, reports) {
  const { revision, unit, window, denominatorLineage } = definition ?? {};
  if (!token(revision) || unit !== 'distinct-person' || !validWindow(window) || !token(denominatorLineage)) {
    throw new TypeError('Invalid reference metric definition');
  }
  const cohorts = [...keyed(groups, 'id', 2).values()].map(({ id, eligibleIds, events }) => {
    const roster = list(eligibleIds, 256);
    if (!roster.every(token) || new Set(roster).size !== roster.length) throw new TypeError('Invalid eligible roster');
    const activationIds = list(events, 1024).filter(row => {
      if (!token(row?.person) || !count(row.day)) throw new TypeError('Invalid event');
      return row.day >= window[0] && row.day < window[1];
    }).map(row => row.person);
    return { id, eligibleIds: roster, activationIds, expectedEligible: roster.length, tolerance: 0 };
  });
  if (cohorts.length !== 2 || new Set(cohorts.flatMap(row => row.eligibleIds)).size !== cohorts.reduce((n, row) => n + row.eligibleIds.length, 0)) {
    throw new TypeError('Expected two disjoint group rosters');
  }
  const totals = auditActivations(cohorts).cohorts.map(({ id, eligible, activated, duplicateActivations, excludedEvents }) => ({
    id, eligible, retained: activated, duplicateEvents: duplicateActivations, outsideRosterEvents: excludedEvents }));
  const reportRows = keyed(reports, 'id', 2);
  if (reportRows.size !== 2) throw new TypeError('Expected two distinct reports');
  const checks = [...reportRows.values()].map(report => {
    const issues = [];
    for (const [key, value] of Object.entries({ revision, unit, denominatorLineage })) if (report[key] !== value) issues.push(key);
    if (!validWindow(report.window) || report.window.some((day, i) => day !== window[i])) issues.push('window');
    if (!issues.length) {
      const stated = keyed(report.totals, 'id', 2);
      if (stated.size !== totals.length || totals.some(row => stated.get(row.id)?.eligible !== row.eligible ||
          stated.get(row.id)?.retained !== row.retained)) issues.push('group-totals');
    }
    return { id: report.id, issues };
  });
  return { definition: { revision, unit, window: [...window], denominatorLineage }, totals, reports: checks,
    comparison: checks.some(row => row.issues.length) ? 'blocked' : 'comparable' };
}
