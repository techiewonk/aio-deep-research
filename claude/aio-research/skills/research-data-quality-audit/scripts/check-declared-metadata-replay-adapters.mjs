// Bounded fictional declarations only. No files, providers, transformations, or pooling.
import { reviewCoverage } from './check-grid-unit-and-coverage.mjs';
import { compatibilityReceipt } from './check-declared-compatibility-and-lineage.mjs';
import { auditMatrix } from './check-measurement-variation-and-matrix-audits.mjs';
import { auditScores } from './check-denominator-and-schema-audits.mjs';

const tag = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value);
const list = (value, max = 32) => Array.isArray(value) && value.length <= max;
const tags = value => list(value) && Array.from(value).every(tag) && new Set(value).size === value.length;
const distinct = values => [...new Set(values)];
function requireFixture(condition) {
  if (!condition) throw new TypeError('Invalid bounded metadata fixture');
}

// Each summary declares its own offset grid and denominator. Never rebin or zero-fill.
export function auditOffsetSummaries(left, right) {
  const tracks = [left, right].map(({ reference, counts, denominator }) => {
    const review = reviewCoverage(reference, counts, denominator);
    return { reference, objectId: counts?.objectId, review };
  });
  const [a, b] = tracks;
  const issues = [];
  if (a.reference.binWidth !== b.reference.binWidth) issues.push('incompatible-bin-size');
  if (a.reference.axisId !== b.reference.axisId) issues.push('incompatible-axis');
  if (a.reference.binCount !== b.reference.binCount) issues.push('incompatible-bin-count');
  for (const { review } of tracks) if (review.status === 'blocked') issues.push(review.reason);
  const summaries = tracks.map(({ objectId, review }) => ({ objectId,
    rows: (review.bins ?? []).map(({ locator, fraction }) => ({ locator, fraction,
      coverage: fraction === null ? 'absent' : 'observed', comparable: issues.length === 0 && fraction !== null,
    })),
  }));
  if (issues.length === 0) {
    for (const [i, row] of summaries[0].rows.entries()) {
      const other = summaries[1].rows[i];
      row.comparable = other.comparable = row.comparable && other.comparable;
    }
  }
  return { compatibleGrid: issues.length === 0, issues: distinct(issues), summaries,
    uncoveredRegions: summaries.flatMap(({ objectId, rows }) => rows.filter(row => row.coverage === 'absent')
      .map(({ locator }) => ({ objectId, locator }))),
  };
}

// Exact-match aliases are declared in the toy fixture; an ambiguous alias is not resolved.
export function auditStudyLabels(plan, manifests, rows, aliases) {
  requireFixture([plan?.build, plan?.interval, plan?.definition, plan?.scope].every(tag) && tags(plan.expectedBatches) &&
    plan.families instanceof Map && plan.families.size <= 32 &&
    [...plan.families].every(([family, endpoints]) => tag(family) && tags(endpoints)));
  requireFixture(list(manifests) && Array.from(manifests).every(row =>
    tag(row?.batch) && tag(row.build) && tag(row.interval) && tags(row.sampleIds)));
  requireFixture(list(rows, 2) && rows.length === 2 && Array.from(rows).every(row =>
    [row?.id, row?.batch, row?.build, row?.interval, row?.definition, row?.scope, row?.family, row?.endpoint, row?.units, row?.alias].every(tag) &&
    ['reported', 'suppressed'].includes(row.status) &&
    (row.status === 'reported' ? Number.isFinite(row.value) : row.value === null)) && rows[0].id !== rows[1].id);
  requireFixture(aliases instanceof Map && aliases.size <= 32 &&
    [...aliases].every(([alias, targets]) => tag(alias) && tags(targets)));
  const receipt = compatibilityReceipt(plan, manifests, rows);
  const results = receipt.results.map((row) => {
    const targets = aliases.get(row.alias) ?? [];
    const issues = [...row.issues];
    if (targets.length !== 1) issues.push(targets.length ? 'ambiguous-alias' : 'unknown-alias');
    const sources = manifests.filter(source => source.batch === row.batch);
    if (sources.length !== 1 || sources[0].build !== row.build || sources[0].interval !== row.interval) {
      issues.push('unverified-batch-link');
    }
    return { ...row, resolvedLabel: targets.length === 1 ? targets[0] : null, eligible: issues.length === 0, issues };
  });
  return { results, incompatibleBatches: receipt.incompatibleBatches, missingBatches: receipt.missingBatches,
    repeatedSamples: receipt.repeatedSamples, pooledEffect: receipt.pooledEffect,
    pooling: !receipt.manifestCompatible || results.some(row => !row.eligible) ? 'blocked' : 'not-performed',
  };
}

// The supplied after-values are only a display diagnostic; this does not fit or correct anything.
export function auditMatrixLabels(fixture) {
  const receipt = auditMatrix(fixture);
  requireFixture(fixture.observations.every(row => tag(row.batch)));
  const batches = distinct(fixture.observations.map(row => row.batch));
  const labels = batches.map(batch => distinct(fixture.observations.filter(row => row.batch === batch).map(row => row.label)));
  const confounded = batches.length === 2 && labels.every(group => group.length === 1) && labels[0][0] !== labels[1][0];
  return { ...receipt, confounded, correctionEvidence: receipt.separation.status === 'weaker'
    ? 'lost-class-separation-is-not-proof' : 'not-established' };
}

export function auditVersionedScores(rows) {
  requireFixture(list(rows) && rows.length > 0 && Array.from(rows).every(row =>
    [row?.namespace, row?.id, row?.release, row?.scoreBasis].every(tag) &&
    (row.score === undefined || row.score === null || Number.isFinite(row.score))));
  const scoreBases = distinct(rows.map(row => row.scoreBasis));
  const releases = distinct(rows.map(row => row.release));
  return { scoreBases, releases, ...auditScores(rows) };
}
