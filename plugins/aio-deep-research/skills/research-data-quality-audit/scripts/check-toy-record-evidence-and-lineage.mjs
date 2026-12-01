import { createHash } from 'node:crypto';
import { replayToyCleaning } from './check-frozen-mad-cleaning-and-extract-contract.mjs';

// These functions consume only the small, already-parsed toy contracts documented with the replay.
export const toyDigest = value => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
const unique = items => new Set(items).size === items.length;
const vector = (values, width) => Array.isArray(values) && values.length === width && Array.from(values).every(Number.isFinite);

export function auditMaterials(catalog, properties, weights) {
  if (!unique(catalog.map(row => row.id))) throw new Error('duplicate catalog identity');
  const byId = new Map(catalog.map(row => [row.id, row]));
  const accepted = [], held = [];
  for (const row of properties) {
    const item = byId.get(row.id);
    const reason = !item ? 'unknown-identity' : item.structure !== row.structure ? 'structure-mismatch' :
      item.revision !== row.revision ? 'structure-revision-mismatch' : null;
    if (reason) held.push({ ...row, reason });
    else accepted.push({ ...row, composition: item.composition });
  }
  // Method, condition, property and unit are part of the identity of a replicate set.
  const replicates = Map.groupBy(accepted.filter(row => Number.isFinite(row.value)), row => JSON.stringify([
    row.id, row.structure, row.revision, row.metric, row.unit, row.method, row.condition,
  ]));
  const rank = weights.map(weight => {
    const metrics = Object.keys(weight);
    if (!metrics.length || Object.values(weight).some(w => !Number.isFinite(w) || w < 0) ||
        !Object.values(weight).some(w => w > 0)) throw new Error('invalid ranking weights');
    return catalog.flatMap(item => {
      if (item.stability !== 'eligible' || held.some(row => row.id === item.id)) return [];
      const terms = metrics.map(metric => {
        const matches = accepted.filter(row => row.id === item.id && row.metric === metric &&
          row.unit === 'point' && row.method === 'rubric' && row.condition === 'class-set-v1');
        return matches.length === 1 && Number.isFinite(matches[0].value) ? matches[0].value * weight[metric] : NaN;
      });
      return terms.every(Number.isFinite) ? [{ id: item.id, score: terms.reduce((a, b) => a + b, 0) }] : [];
    }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  });
  return { accepted, held, rank, replicateGroups: [...replicates].map(([key, rows]) => ({ key: JSON.parse(key), count: rows.length })) };
}

export function auditRankPanel(eligible, observed, target, k) {
  if (!Number.isSafeInteger(k) || k < 1 || !unique(eligible) || !unique(observed.map(row => row.key)) ||
      observed.some(row => !eligible.includes(row.key) || !Array.isArray(row.items) || !unique(row.items))) {
    throw new Error('invalid panel');
  }
  const lists = new Map(observed.map(row => [row.key, row.items]));
  const outcomes = eligible.map(key => {
    if (!lists.has(key)) return { key, state: 'unfetched' };
    const index = lists.get(key).indexOf(target);
    return { key, state: index < 0 ? 'absent' : index < k ? 'top-k' : 'below-k' };
  });
  return { outcomes, coverage: [observed.length, eligible.length], exposure: [outcomes.filter(r => r.state === 'top-k').length, observed.length] };
}

export function reportReviewedCorrection(raw, { correction, disputed, review, projectedIds, approvedDigest }) {
  if (!Array.isArray(projectedIds)) return { disputed, exportAllowed: false, issues: ['projection-unchecked'], report: null };
  const result = replayToyCleaning(raw, { requests: [correction], reviews: [review], projectedIds });
  if (!result.exportAllowed) return { disputed, exportAllowed: false, issues: result.issues, report: null };
  const { inputSha256, outputSha256, ruleId, decisions } = result.report;
  const appliedDigest = toyDigest(['reviewed-correction/v1', inputSha256, outputSha256, ruleId, decisions]);
  if (appliedDigest !== approvedDigest) return { disputed, exportAllowed: false, issues: ['transformation-digest-mismatch'], report: null };
  return { disputed, exportAllowed: true, issues: [], output: result.output, report: { ...result.report, appliedDigest } };
}

const validSpan = ({ start, end }) => Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && start < end;
export const intervalPin = vocabulary => toyDigest(['schedule-slots/v1', vocabulary]);

export function auditIntervals(contract, vocabulary, spans, dummy) {
  const { reference, convention, vocabularySha256, fixtureWidth } = contract;
  const issues = [];
  if (convention !== 'zero-based-half-open' || spans.some(row => row.convention !== convention)) issues.push('coordinate-convention');
  if (spans.some(row => row.reference !== reference)) issues.push('reference-id');
  const malformed = convention === 'zero-based-half-open' && spans.some(row => row.convention === convention && !validSpan(row));
  if (malformed || !unique(spans.map(row => row.id))) issues.push('bad-span');
  if (intervalPin(vocabulary) !== vocabularySha256 || dummy.vocabularySha256 !== vocabularySha256) issues.push('vocabulary-digest');
  if (vocabulary.reference !== reference || vocabulary.convention !== convention || !vocabulary.slots.every(validSpan)) issues.push('vocabulary-contract');
  if (issues.length) return { issues, coverage: null, shape: null };
  const uncovered = spans.filter(row => !vocabulary.slots.some(slot => slot.start <= row.start && row.end <= slot.end)).map(row => row.id);
  const covered = spans.filter(row => !uncovered.includes(row.id)).map(row => row.id);
  const coverage = { inputRows: spans.length, coveredRows: covered.length, outOfVocabulary: uncovered.length, uncovered };
  if (!Number.isSafeInteger(fixtureWidth) || fixtureWidth < 1 || dummy.rows.length !== covered.length ||
      dummy.rows.some((row, i) => row.id !== covered[i] || !vector(row.values, fixtureWidth))) {
    return { issues: ['dummy-shape-or-alignment'], coverage, shape: null };
  }
  return { issues: [], coverage, shape: [covered.length, fixtureWidth] };
}

const comparisonFields = ['metric', 'currency', 'grain', 'sample', 'window', 'scope'];

export function auditSnapshots(snapshots, claims) {
  const series = snapshots.map(snapshot => {
    const { id, source, site, periods, expectedPages, pages } = snapshot;
    const pageIds = pages.map(page => page.id);
    const fields = pages.flatMap(page => page.fields);
    if (!unique(expectedPages) || !unique(pageIds) || !unique(periods) || !unique(fields.map(field => field.id)) ||
        pageIds.some(page => !expectedPages.includes(page)) || fields.some(field => !periods.includes(field.observationDate) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(field.collectionDate) || !['observed', 'modeled', 'assumed', 'failed'].includes(field.kind) ||
          (field.kind === 'failed' ? field.value !== null : !Number.isFinite(field.value)))) throw new Error('invalid local snapshot');
    const unrepresentedPeriods = periods.filter(period => !fields.some(field => field.observationDate === period && field.kind !== 'failed'));
    return { id, source, site, coverage: [pageIds.length, expectedPages.length],
      missingPages: expectedPages.filter(page => !pageIds.includes(page)), unrepresentedPeriods,
      fields: fields.map(field => ({ ...field, label: field.kind === 'modeled' ? 'estimate' : field.kind })) };
  });
  if (!unique(series.map(row => row.id))) throw new Error('duplicate snapshot');
  const comparisons = snapshots.flatMap((left, index) => snapshots.slice(index + 1).map(right => {
    const mismatch = comparisonFields.filter(field => typeof left[field] !== 'string' || !left[field] || left[field] !== right[field]);
    if (left.site !== right.site) mismatch.push('site');
    return { ids: [left.id, right.id], mismatch, comparable: mismatch.length === 0 };
  }));
  const unsupported = claims.filter(claim => !series.find(row => row.id === claim.snapshot)?.fields.some(field =>
    field.id === claim.field && field.kind === 'observed' && field.value === claim.value)).map(claim => claim.id);
  return { series, comparisons, unsupported, briefAllowed: series.length > 0 && unsupported.length === 0,
    combinedAllowed: series.length > 1 && unsupported.length === 0 && comparisons.every(row => row.comparable) &&
      series.every(row => !row.missingPages.length && !row.unrepresentedPeriods.length) };
}

export function auditFeatureRows(manifest, output) {
  const issues = [];
  if (output.revision !== manifest.revision || output.settingsSha256 !== toyDigest(manifest.settings)) issues.push('feature-revision');
  const accepted = manifest.rows.filter(row => row.disposition === 'accepted');
  const excluded = manifest.rows.filter(row => row.disposition === 'rejected').map(({ id, reason }) => ({ id, reason }));
  const byId = new Map(accepted.map(row => [row.id, row]));
  if (!unique(manifest.rows.map(row => row.id)) || manifest.rows.length !== accepted.length + excluded.length ||
      !unique(output.rows.map(row => row.id)) || output.rows.length !== accepted.length || output.rows.some(row => {
        const expected = byId.get(row.id);
        return !expected || !vector(row.values, manifest.settings.width) || toyDigest(row.values) !== toyDigest(expected.values);
      })) issues.push('source-alignment');
  const crossSplit = [...Map.groupBy(accepted, row => row.aliasGroup)].flatMap(([group, rows]) =>
    new Set(rows.map(row => row.split)).size > 1 ? [{ group, ids: rows.map(row => row.id) }] : []);
  return { issues, excluded, crossSplit, alignedIds: issues.length ? null : output.rows.map(row => row.id),
    handoffAllowed: issues.length === 0 && crossSplit.length === 0 };
}
