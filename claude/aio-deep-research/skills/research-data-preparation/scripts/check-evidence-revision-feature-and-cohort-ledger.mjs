import { serializedUtf8Digest as digest } from './fixture-digests.mjs';

const label = value => typeof value === 'string' && value.trim().length > 0;
const optionalLabel = value => value == null || label(value);

// Teaching fixture only: every accession, label and measurement is invented.
export function fixture() {
  return {
    snapshotRevision: 'snapshot-demo-1',
    revisions: [
      { accession: 'toy:item-01', submitter: 'desk-a', revision: 'rev-2', grade: 'Tier: Blue',
        caveat: 'Only the first panel was reviewed.', disposition: 'retained with caveat',
        scoreVersion: 'scale-1', assembly: 'layout-a' },
      { accession: 'toy:item-01', submitter: 'desk-b', revision: 'rev-7', grade: 'Tier: Amber',
        caveat: 'The layout label was not supplied.', disposition: 'unresolved', assembly: null },
    ],
    expression: { kind: 'tissue-expression', geneId: 'toy:feature-01', geneRelease: 'index-1',
      tissue: 'zone-blue', bins: [1, 3] },
    association: { kind: 'curated-association', geneId: 'toy:feature-01', geneRelease: 'index-2',
      study: 'toy:study-01', trait: 'panel shade', ancestry: 'fixture-cohort-red', summaryStatisticsFile: null },
    cohorts: [
      { kind: 'cohort-count', variantLabel: 'toy:mark-01', assembly: 'layout-a', release: 'table-1',
        cohort: 'cohort-blue', alleleCount: 3, alleleNumber: 12 },
      { kind: 'cohort-count', variantLabel: 'toy:mark-01', assembly: 'layout-b', release: 'table-1',
        cohort: 'cohort-amber', alleleCount: 4, alleleNumber: 32 },
    ],
  };
}

export function revisionLedger(snapshotRevision, revisions) {
  if (!label(snapshotRevision) || !Array.isArray(revisions) || revisions.length === 0 || revisions.some(row =>
    !row || !['accession', 'submitter', 'revision', 'grade', 'caveat', 'disposition'].every(key => label(row[key])) ||
    !optionalLabel(row.scoreVersion) || !optionalLabel(row.assembly))) {
    throw new Error('Expected revisioned fixture labels');
  }
  const keys = revisions.map(row => JSON.stringify([row.accession, row.submitter, row.revision]));
  if (new Set(keys).size !== keys.length) throw new Error('Duplicate submitter revision');
  const grades = new Map();
  const rows = revisions.map(({ accession, submitter, revision, grade, caveat, disposition,
    scoreVersion = null, assembly = null }) => {
    if (!grades.has(accession)) grades.set(accession, new Set());
    grades.get(accession).add(grade);
    return { accession, submitter, revision, grade, caveat, disposition, scoreVersion, assembly,
      issues: [...(scoreVersion === null ? ['absent-score-version'] : []),
        ...(assembly === null ? ['unresolved-assembly'] : [])] };
  });
  return { snapshotRevision, inputSha256: digest(JSON.stringify({ snapshotRevision, revisions })), rows,
    conflicts: [...grades].filter(([, values]) => values.size > 1)
      .map(([accession, values]) => ({ accession, grades: [...values] })) };
}

// Check a supplied identity and its context before pairing; never translate or pool labels.
function pair(left, right, identity, context) {
  if (!label(left[identity]) || left[identity] !== right[identity]) {
    return { pair: null, issue: 'identity-mismatch-or-missing' };
  }
  for (const key of context) {
    if (!label(left[key]) || !label(right[key])) return { pair: null, issue: `${key}-unresolved` };
    if (left[key] !== right[key]) return { pair: null, issue: `${key}-mismatch` };
  }
  return { pair: [left, right], issue: null };
}

export function compareFeatureEvidence(expression, association) {
  if (expression.kind !== 'tissue-expression' || association.kind !== 'curated-association' ||
      !label(expression.tissue) || !Array.isArray(expression.bins) || expression.bins.length === 0 ||
      !Array.from(expression.bins).every(Number.isFinite) ||
      !['study', 'trait', 'ancestry'].every(key => label(association[key])) ||
      !optionalLabel(association.summaryStatisticsFile)) {
    throw new Error('Expected distinct fixture evidence types and scope');
  }
  const { kind, geneId, geneRelease, study, trait, ancestry, summaryStatisticsFile = null } = association;
  const expressionRow = { kind: expression.kind, geneId: expression.geneId,
    geneRelease: expression.geneRelease, tissue: expression.tissue, bins: [...expression.bins] };
  const associationRow = { kind, geneId, geneRelease, study, trait, ancestry, summaryStatisticsFile };
  return { expression: expressionRow, association: associationRow,
    join: pair(expressionRow, associationRow, 'geneId', ['geneRelease']),
    coverage: summaryStatisticsFile === null
      ? { status: 'missing-summary-statistics', fullCoverage: false }
      : { status: 'declared-file-not-verified', fullCoverage: null } };
}

function counted(row) {
  const { kind, variantLabel, assembly, release, cohort, alleleCount, alleleNumber } = row;
  if (kind !== 'cohort-count' || !label(cohort) || !Number.isSafeInteger(alleleCount) ||
      !Number.isSafeInteger(alleleNumber) || alleleCount < 0 || alleleNumber < 0 || alleleCount > alleleNumber) {
    throw new Error('Invalid fixture counts');
  }
  return { kind, variantLabel, assembly, release, cohort, alleleCount, alleleNumber,
    alleleFrequency: alleleNumber === 0 ? null : alleleCount / alleleNumber };
}

export function compareCohorts(left, right) {
  const rows = [counted(left), counted(right)];
  return { rows, join: pair(...rows, 'variantLabel', ['release', 'assembly']) };
}
