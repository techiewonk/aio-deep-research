import { buildNoveltyLedger } from './check-claim-level-novelty-ledger.mjs';
import { chartPriorArt, pin } from './check-endpoint-overlap-prior-art-and-disclosure-review.mjs';

const text = value => typeof value === 'string' && value.length <= 4096 && value.isWellFormed() && value.trim() !== '';
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
function expect(ok, message) {
  if (!ok) throw new TypeError(message);
}
function bounded(rows, label) {
  expect(Array.isArray(rows) && rows.length <= 32, `Expected a bounded ${label} list.`);
  return rows;
}

// Scope is exact supplied text; changing the population invalidates the receipt even if the claim text is unchanged.
export function replayClosestWork({ asOf, leaders }) {
  expect(date(asOf), 'Invalid replay date.');
  const ids = new Set();
  const candidates = bounded(leaders, 'leader').map(({ id, claim, population, originalAuthor, primaryReviewer,
    gapCriterion, access, blockedReason, search, comparisons, receipt }) => {
    const revision = JSON.stringify([claim, population]);
    expect([id, claim, population, originalAuthor, primaryReviewer, gapCriterion, revision].every(text) && !ids.has(id),
      'Missing scope or duplicate candidate.');
    ids.add(id);
    const revisionSha256 = pin(revision);
    if (access === 'blocked') {
      expect(text(blockedReason) && search === null && Array.isArray(comparisons) && comparisons.length === 0 && receipt === null,
        'Blocked leader needs a reason and cannot carry a completed check.');
      return { id, population, revisionSha256, check: 'unverified', blockedReason, review: 'missing' };
    }
    expect(access === 'available' && text(search?.corpus) && bounded(comparisons, 'comparison').length > 0,
      'Available leader needs a named local corpus and a comparison.');
    const claimRecord = { id, text: revision, revisionSha256, primaryReviewer, gapCriterion };
    const evaluate = secondReview => buildNoveltyLedger({ asOf, claims: [{ ...claimRecord,
      snapshots: [{ search, comparisons, secondReview }],
    }] }).claims[0].snapshots[0];
    const local = evaluate(null);
    // Pin the exact serialized checked scope, not just a user-supplied search ID.
    const checkSha256 = pin(JSON.stringify([local.coverage, local.findings]));
    let review = 'missing';
    if (receipt !== null) {
      expect(text(receipt?.reviewer) && receipt.claimId === id && text(receipt.searchId) &&
        date(receipt.reviewedOn) && receipt.reviewedOn <= asOf && digest(receipt.claimRevisionSha256) &&
        digest(receipt.checkSha256), 'Invalid review receipt.');
      if (receipt.reviewer === originalAuthor || receipt.reviewer === primaryReviewer) review = 'not-independent';
      else if (receipt.checkSha256 !== checkSha256) review = 'stale';
      else review = evaluate(receipt).review.status === 'stale' ? 'stale' : 'current-declaration-only';
    }
    return { id, population, revisionSha256, checkSha256, check: local.coverage.status === 'limited' ? 'limited' : 'checked-locally',
      search: local.coverage, comparisons: local.findings, review };
  });
  return { candidates, checkedIds: candidates.filter(row => row.check === 'checked-locally').map(row => row.id),
    novelty: 'provisional', reviewerIdentity: 'not-authenticated' };
}

// Add only the local routing metadata that the prior-art chart does not already carry.
export function preparePriorArtReview({ chartInput, earlierThan, jurisdictionQuestion, disagreement, sensitiveAbstract }) {
  const { specification, references, alternatives } = chartInput;
  expect(date(earlierThan) && text(jurisdictionQuestion) && text(disagreement?.alternativeId) &&
    text(disagreement?.featureId) && text(disagreement?.question), 'Missing cutoff or specialist question.');
  expect(bounded(references, 'reference').every(row => date(row?.publishedOn) && row.publishedOn < earlierThan &&
    [row.id, row.locator, row.passage].every(text)), 'Expected dated passages earlier than the supplied cutoff.');
  expect(specification && [specification.locator, specification.passage].every(text), 'Missing specification excerpt.');
  for (const alternative of bounded(alternatives, 'alternative')) {
    expect(text(alternative?.id), 'Missing alternative ID.');
    for (const feature of bounded(alternative.features, 'feature')) {
      expect([feature?.id, feature?.specLocator].every(text), 'Missing feature locator.');
      for (const link of bounded(feature.evidence, 'evidence')) {
        expect(text(link?.sourceId), 'Missing evidence ID.');
      }
    }
  }
  const chart = chartPriorArt(chartInput);
  expect(chart.alternatives.some(row => row.id === disagreement.alternativeId &&
    row.rows.some(feature => feature.id === disagreement.featureId)), 'Disagreement must name a chart row.');
  expect(text(sensitiveAbstract?.passage) && text(sensitiveAbstract.locator) &&
    sensitiveAbstract.revisionSha256 === pin(sensitiveAbstract.passage), 'Missing abstract locator or invalid pin.');
  return { chart, earlierThan, handoff: { specificationRevisionSha256: chart.specification.revisionSha256,
    jurisdictionQuestion, disagreement: { alternativeId: disagreement.alternativeId, featureId: disagreement.featureId,
      question: disagreement.question, status: 'pending' }, abstract: { locator: sensitiveAbstract.locator,
      revisionSha256: sensitiveAbstract.revisionSha256, route: 'internal-review-pending' },
    externalDisclosure: 'not-authorized', patentability: 'not-assessed' } };
}
