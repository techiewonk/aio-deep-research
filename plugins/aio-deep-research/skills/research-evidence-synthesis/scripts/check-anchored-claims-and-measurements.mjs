// Offline projections of reviewed, already-held records. No source authentication or appraisal.
import { frozenCorpusTables } from './check-subquestion-trace-and-citation-snapshot.mjs';

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
const text = x => typeof x === 'string' && x.trim().length > 0;
const sha = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const anchored = row => text(row?.sourceId) && sha(row.sourceSha256) && text(row.locator);
const hasFields = (row, keys) => keys.every(key => text(row?.[key]));
const differs = (a, b, keys) => keys.filter(key => a[key] !== b[key]);
function uniqueIds(rows, key = 'id') {
  requireValue(Array.isArray(rows) && rows.every(row => text(row?.[key])) &&
    new Set(rows.map(row => row[key])).size === rows.length, `Invalid or duplicate ${key}.`);
}

export function competingClaims(propositions, observations) {
  uniqueIds(propositions);
  uniqueIds(observations);
  const keys = ['population', 'outcome', 'comparator', 'window'];
  requireValue(propositions.length >= 2 && propositions.every(p => text(p.statement) && hasFields(p.scope, keys)), 'Expected scoped competing propositions.');
  const byId = new Map(propositions.map(p => [p.id, p]));
  const rows = observations.map(row => {
    const p = byId.get(row.claimId);
    requireValue(p && anchored(row) && text(row.result), 'Expected an anchored result for a declared proposition.');
    if (row.kind === 'assumption') {
      requireValue(text(row.assumption) && row.finding === 'violated', 'Expected an explicit violated assumption.');
      return { ...row, disposition: 'assumption-violation' };
    }
    requireValue(row.kind === 'empirical' && ['supports', 'incompatible', 'unclear'].includes(row.finding), 'Invalid declared empirical finding.');
    if (!hasFields(row.scope, keys)) return { ...row, disposition: 'comparability-unresolved' };
    const scopeGap = differs(p.scope, row.scope, keys);
    return { ...row, scopeGap, disposition: scopeGap.length ? 'noncomparable' :
      { supports: 'declared-support', incompatible: 'same-scope-contradiction', unclear: 'unresolved' }[row.finding] };
  });
  return propositions.map(p => {
    const evidence = rows.filter(row => row.claimId === p.id);
    const supports = evidence.some(row => row.disposition === 'declared-support');
    const challenged = evidence.some(row => ['same-scope-contradiction', 'assumption-violation'].includes(row.disposition));
    return { ...p, disposition: supports ? (challenged ? 'conflicting' : 'declared-support') :
      (challenged ? 'challenged' : 'unestablished'), evidence };
  });
}

// Supplemental keys to use alongside the published benchmark handoff, not a score ranking.
export function benchmarkAccessDifferences(a, b) {
  const keys = ['trainingTestNodes', 'targetValidationLabels'];
  const allowed = ['used', 'not-used'];
  if (![a, b].every(row => keys.every(key => allowed.includes(row?.[key])))) {
    return { disposition: 'comparability-unresolved', differences: [] };
  }
  const differences = differs(a, b, keys);
  return { disposition: differences.length ? 'noncomparable' : 'same-declared-access', differences };
}

export function contributionIntake(comparison) {
  requireValue(anchored(comparison) && text(comparison.id), 'Expected an anchored saved comparison.');
  uniqueIds(comparison.contributions);
  return { id: comparison.id, sourceId: comparison.sourceId, sourceSha256: comparison.sourceSha256,
    locator: comparison.locator, contributions: comparison.contributions.map(row => {
      requireValue(text(row.claim) && text(row.locator), 'Expected a held contribution and locator.');
      requireValue(!Object.hasOwn(row, 'metric') || text(row.metric), 'Invalid recorded metric; omit an absent property.');
      return { id: row.id, claim: row.claim, locator: row.locator, metric: Object.hasOwn(row, 'metric') ?
        { status: 'reported', value: row.metric } : { status: 'missing' }, verification: 'unverified' };
    }) };
}

export function corpusAffiliations(corpus) {
  const { totalWorks, duplicateRows } = frozenCorpusTables(corpus);
  requireValue(['complete', 'partial', 'unknown'].includes(corpus.citationCoverage), 'Expected separate citation coverage.');
  const periods = [];
  for (const row of corpus.affiliations) {
    requireValue(anchored(row) && hasFields(row, ['authorId', 'affiliationId']) &&
      [row.fromYear, row.toYear].every(y => Number.isInteger(y) && y >= 1000 && y <= 9999) && row.fromYear <= row.toYear,
    'Expected an anchored affiliation period.');
    periods.push({ authorId: row.authorId, affiliationId: row.affiliationId, fromYear: row.fromYear, toYear: row.toYear,
      sourceId: row.sourceId, sourceSha256: row.sourceSha256, locator: row.locator });
  }
  return { snapshotId: corpus.snapshotId, totalWorks, duplicateRows, periods, citationCoverage: corpus.citationCoverage,
    limits: corpus.citationCoverage === 'complete' ? 'Coverage is declared, not independently verified.' : 'Citation coverage is incomplete or unknown; do not treat the held export as exhaustive.' };
}

const studyKeys = ['population', 'outcome', 'contrast', 'window', 'unit'];
export function cumulativeUpdate({ priorRevision, nextRevision, estimand, before, incoming }) {
  requireValue(text(priorRevision) && text(nextRevision) && priorRevision !== nextRevision && hasFields(estimand, studyKeys), 'Expected distinct revisions and a pinned estimand definition.');
  uniqueIds([...before, ...incoming], 'reportId');
  const included = [];
  const studies = new Set();
  function review(row) {
    requireValue(anchored(row) && text(row.studyId), 'Expected an anchored report with reviewed study identity.');
    if (studies.has(row.studyId)) return 'duplicate-report';
    if (!hasFields(row.estimand, studyKeys)) return 'estimand-unresolved';
    if (differs(estimand, row.estimand, studyKeys).length) return 'incompatible-estimand';
    if (row.independence !== 'reviewed-independent') return 'independence-unresolved';
    requireValue(Number.isFinite(row.effect) && Number.isFinite(row.se) && row.se > 0, 'Expected a finite effect and positive standard error.');
    studies.add(row.studyId);
    included.push(row);
    return 'included';
  }
  function interval() {
    const weights = included.map(row => 1 / row.se ** 2);
    const total = weights.reduce((a, b) => a + b, 0);
    const estimate = included.reduce((sum, row, i) => sum + (weights[i] / total) * row.effect, 0);
    const margin = 1.96 / Math.sqrt(total);
    const bounds = [estimate - margin, estimate + margin];
    requireValue(Number.isFinite(total) && total > 0 && Number.isFinite(estimate) && margin > 0 && bounds.every(Number.isFinite), 'Unrepresentable interval.');
    return { reportIds: included.map(row => row.reportId), sources: included.map(({ reportId, sourceId, sourceSha256, locator }) =>
      ({ reportId, sourceId, sourceSha256, locator })), estimate, interval95: bounds };
  }
  requireValue(before.length >= 2 && before.every(row => review(row) === 'included'), 'Initial records must be compatible and declared independent.');
  const previous = interval();
  const decisions = incoming.map(row => ({ ...row, disposition: review(row) }));
  return { method: 'fixed-effect inverse-variance; normal 95% interval', estimand,
    before: { revision: priorRevision, ...previous },
    after: { revision: nextRevision, ...(decisions.some(row => row.disposition === 'included') ? interval() : previous) }, decisions };
}

export function mixedMatrix(rows) {
  uniqueIds(rows);
  requireValue(rows.every(row => anchored(row) && text(row.field)), 'Expected source and locator for each cell.');
  for (const row of rows) {
    const valid = row.kind === 'numeric' ? Number.isFinite(row.value) && text(row.unit) :
      row.kind === 'missing' ? !Object.hasOwn(row, 'value') && text(row.reason) :
        row.kind === 'text' && text(row.value);
    requireValue(valid, 'Invalid typed cell.');
  }
  const byField = new Map();
  for (const row of rows.filter(row => row.kind === 'numeric')) {
    const units = byField.get(row.field) ?? new Set();
    units.add(row.unit);
    byField.set(row.field, units);
  }
  return { cells: rows.map(row => ({ ...row })), rank: 'not-produced', incompatibleUnitFields: [...byField].filter(([, units]) => units.size > 1).map(([field]) => field) };
}

export function conversionPlan(target, rows) {
  requireValue(hasFields(target, ['construct', 'unit', 'contrast']), 'Expected target effect definition.');
  uniqueIds(rows);
  return rows.map(row => {
    requireValue(anchored(row) && ['independent', 'paired'].includes(row.design) && hasFields(row, ['construct', 'unit', 'contrast']), 'Expected an anchored effect definition.');
    const withhold = reason => ({ ...row, disposition: 'withheld', reason });
    if (row.construct !== target.construct) return withhold('different-construct');
    if (row.design === 'paired') return withhold(row.pairedVariance == null ? 'missing-paired-variance' : 'paired-conversion-not-implemented');
    const orientation = row.contrast === target.contrast ? 1 : row.reverseOf === target.contrast ? -1 : null;
    if (orientation === null) return withhold('unaligned-contrast');
    const factor = row.unit === target.unit ? 1 : target.unit === 'seconds' && row.unit === 'minutes' ? 60 : null;
    if (factor === null) return withhold('unsupported-unit-conversion');
    if (!Number.isFinite(row.effect) || !Number.isFinite(row.se) || row.se <= 0) return withhold('missing-or-invalid-effect-inputs');
    const effect = row.effect * factor * orientation;
    const se = row.se * factor;
    if (!Number.isFinite(effect) || !Number.isFinite(se)) return withhold('unrepresentable-conversion');
    return { ...row, disposition: 'aligned', target, orientation, factor, alignedEffect: effect, alignedSe: se };
  });
}

export function indirectEffectGate(rows) {
  uniqueIds(rows);
  requireValue(rows.length >= 2 && rows.every(row => anchored(row) &&
    hasFields(row, ['studyId', 'path', 'estimand', 'scale']) && Number.isFinite(row.effect)), 'Expected anchored path-specific estimates.');
  const reasons = [];
  if (new Set(rows.map(row => row.scale)).size > 1) reasons.push('incompatible-scales');
  if (new Set(rows.map(row => row.estimand)).size > 1) reasons.push('distinct-estimands');
  const unresolvedStudyIds = [...new Set(rows.filter((row, index) => rows.slice(0, index).some(other => other.studyId === row.studyId)).map(row => row.studyId))];
  if (unresolvedStudyIds.length) reasons.push('within-study-covariance-not-resolved');
  return { jointPooling: reasons.length ? 'blocked' : 'requires-review', reasons, unresolvedStudyIds,
    separateReportedEstimands: rows.map(row => ({ ...row })) };
}

export function coverageMatrix(populations, outcomes, rows) {
  requireValue(populations.length && outcomes.length && [...populations, ...outcomes].every(text) &&
    new Set(populations).size === populations.length && new Set(outcomes).size === outcomes.length, 'Invalid coverage axes.');
  requireValue(rows.length === populations.length * outcomes.length, 'Account for every crossed cell.');
  const pairs = new Set();
  const cells = rows.map(row => {
    const pair = JSON.stringify([row.population, row.outcome]);
    requireValue(!pairs.has(pair) && populations.includes(row.population) && outcomes.includes(row.outcome) && anchored(row), 'Invalid, duplicate, or unanchored coverage cell.');
    pairs.add(pair);
    requireValue(typeof row.eligible === 'boolean' && ['completed', 'unsearched'].includes(row.search) &&
      ['comparable', 'incomparable', 'undetermined'].includes(row.comparability) && Array.isArray(row.studies), 'Invalid coverage review.');
    uniqueIds(row.studies);
    for (const study of row.studies) {
      requireValue(anchored(study) && ['represented', 'not-represented', 'unknown'].includes(study.representation) &&
        ['subgroup-result', 'not-reported', 'unknown'].includes(study.resolution) &&
        ['independent', 'not-demonstrated', 'unknown'].includes(study.externalValidation) &&
        (study.resolution !== 'subgroup-result' || study.representation === 'represented') &&
        (study.externalValidation !== 'independent' || study.resolution === 'subgroup-result'), 'Invalid subgroup evidence dimensions.');
    }
    const disposition = !row.eligible ? 'out-of-scope' : row.search === 'unsearched' ? 'unsearched' :
      row.comparability !== 'comparable' ? row.comparability : row.studies.length ? 'reviewed-evidence' : 'confirmed-empty';
    return { ...row, disposition };
  });
  return { cells, apparentGapLeads: cells.filter(row => row.disposition === 'confirmed-empty').map(({ population, outcome }) => ({ population, outcome })) };
}
