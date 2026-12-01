import { createHash } from 'node:crypto';

const sha256 = text => createHash('sha256').update(text).digest('hex');
const axes = ['task', 'mechanism', 'evaluation'];
const relations = ['match', 'different', 'unknown'];
const text = value => typeof value === 'string' && value.isWellFormed() && value.trim() !== '' && value.length <= 4096;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const list = value => Array.isArray(value) && value.length <= 32;
const unique = values => new Set(values).size === values.length;
const intersects = (a, b) => a.filter(id => b.includes(id));

function require(condition, message) {
  if (!condition) throw new Error(message);
}

function classify(axesByName) {
  if (axes.every(axis => axesByName[axis] === 'match')) return 'direct-duplication';
  if (axesByName.task === 'match' && axesByName.mechanism === 'different' && axesByName.evaluation === 'different') return 'task-only';
  if (axes.some(axis => axesByName[axis] === 'match') && axes.some(axis => axesByName[axis] === 'different')) return 'adjacent';
  return 'no-established-match';
}

function checkSnapshot(claim, snapshot, asOf) {
  const { search, comparisons, secondReview } = snapshot;
  require(text(search?.id) && date(search.from) && date(search.through) && date(search.completedOn) &&
    search.from <= search.through && search.through <= search.completedOn && search.completedOn <= asOf,
  'Invalid claim-specific search dates.');
  require(list(search.queries) && search.queries.length > 0 && search.queries.every(query => text(query?.query) &&
    ['completed', 'failed'].includes(query.status) && (query.status !== 'failed' || text(query.reason))) &&
    list(search.exceptions) && search.exceptions.every(text), 'Invalid search coverage record.');
  const coverage = {
    ...search,
    status: search.exceptions.length || search.queries.some(query => query.status === 'failed') ? 'limited' : 'no-recorded-exceptions',
  };

  require(list(comparisons), 'Invalid comparisons.');
  const findings = comparisons.map(row => {
    const source = row?.source;
    require(text(source?.id) && date(source.publishedOn) && source.publishedOn <= search.through &&
      source.publishedOn >= search.from && text(source.locator) && text(source.passage) &&
      source.revisionSha256 === sha256(source.passage), 'Invalid source date or passage pin.');
    require(axes.every(axis => relations.includes(row.axes?.[axis])) && text(row.basis) &&
      list(row.datasetIds) && row.datasetIds.every(text) && unique(row.datasetIds) &&
      typeof row.meetsGapCriterion === 'boolean' && (row.corroborates === null || text(row.corroborates)),
    'Invalid comparison judgment.');
    return { ...row, proximity: classify(row.axes) };
  });
  require(unique(findings.map(row => row.source.id)), 'Duplicate source in one claim snapshot.');
  findings.sort((a, b) => a.source.publishedOn.localeCompare(b.source.publishedOn) ||
    (a.source.id < b.source.id ? -1 : a.source.id > b.source.id ? 1 : 0));

  const dependencies = [];
  let closingEvidence = null;
  for (const [index, row] of findings.entries()) {
    const earlier = findings.slice(0, index);
    for (const other of earlier) {
      const sharedDatasetIds = intersects(other.datasetIds, row.datasetIds);
      if (sharedDatasetIds.length) dependencies.push({ sourceIds: [other.source.id, row.source.id], sharedDatasetIds });
    }
    if (row.corroborates === null) continue;
    const prior = earlier.find(other => other.source.id === row.corroborates && other.source.publishedOn < row.source.publishedOn);
    require(prior && row.meetsGapCriterion && prior.meetsGapCriterion,
      'Corroboration must name an earlier source meeting this claim’s gap criterion.');
    if (!closingEvidence && row.datasetIds.length && prior.datasetIds.length && !intersects(row.datasetIds, prior.datasetIds).length) {
      closingEvidence = { closingSource: row.source, corroboratedSource: prior.source, recordedOn: search.completedOn };
    }
  }

  let reviewStatus = 'unreviewed';
  if (secondReview !== null) {
    require(text(secondReview?.reviewer) && secondReview.reviewer !== claim.primaryReviewer && secondReview.claimId === claim.id &&
      date(secondReview.reviewedOn) && secondReview.reviewedOn <= asOf && text(secondReview.searchId) &&
      typeof secondReview.claimRevisionSha256 === 'string' && /^[0-9a-f]{64}$/u.test(secondReview.claimRevisionSha256),
    'Invalid independent review record.');
    reviewStatus = secondReview.claimRevisionSha256 === claim.revisionSha256 && secondReview.searchId === search.id &&
      secondReview.reviewedOn >= search.completedOn ? 'current' : 'stale';
  }
  const located = findings.filter(row => row.proximity === 'direct-duplication').map(row => row.source);
  return {
    coverage, findings, dependencies, review: { status: reviewStatus, record: secondReview },
    noveltyVerdict: reviewStatus !== 'current' ? null : {
      status: located.length ? 'direct-duplication-located' : 'no-direct-duplication-located', sources: located,
    },
    gap: closingEvidence ? { status: 'rejected', ...closingEvidence } : { status: 'not-closed' },
  };
}

// Local report over human-recorded judgments, not an overlap or evidence-quality model.
export function buildNoveltyLedger({ asOf, claims }) {
  require(date(asOf) && list(claims) && claims.length > 0, 'Invalid ledger scope.');
  const entries = claims.map(claim => {
    require(text(claim?.id) && text(claim.text) && claim.revisionSha256 === sha256(claim.text) &&
      text(claim.primaryReviewer) && text(claim.gapCriterion) && list(claim.snapshots) && claim.snapshots.length > 0,
    'Invalid claim or claim revision.');
    const snapshots = claim.snapshots.map(snapshot => checkSnapshot(claim, snapshot, asOf));
    require(unique(snapshots.map(snapshot => snapshot.coverage.id)) && snapshots.every((snapshot, i) =>
      i === 0 || snapshot.coverage.completedOn > snapshots[i - 1].coverage.completedOn),
    'Search snapshots must have unique IDs and increasing completion dates within a claim.');
    const { id, text: claimText, revisionSha256, primaryReviewer, gapCriterion } = claim;
    return { id, text: claimText, revisionSha256, primaryReviewer, gapCriterion, snapshots };
  });
  require(unique(entries.map(claim => claim.id)), 'Duplicate claim ID.');
  const rejectionRegister = entries.flatMap(claim => claim.snapshots.filter(snapshot => snapshot.gap.status === 'rejected')
    .map(snapshot => ({ claimId: claim.id, claimRevisionSha256: claim.revisionSha256, searchId: snapshot.coverage.id, ...snapshot.gap })));
  return { schemaVersion: 1, asOf, claims: entries, rejectionRegister };
}
