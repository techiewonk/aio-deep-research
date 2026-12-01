import { auditEndpoints, inventoryDisclosure, pin } from './check-endpoint-overlap-prior-art-and-disclosure-review.mjs';
import { buildNoveltyLedger } from './check-claim-level-novelty-ledger.mjs';
import { buildPatentRegister } from './check-local-patent-evidence-register.mjs';

const text = v => typeof v === 'string' && v.isWellFormed() && v.trim() !== '' && v.length <= 4096;
function need(ok, message) {
  if (!ok) throw new TypeError(message);
}
function list(rows) {
  need(Array.isArray(rows) && rows.length <= 32, 'Expected a bounded list.');
  return rows;
}
function index(rows, key = 'id') {
  const out = new Map();
  for (const row of list(rows)) {
    need(text(row?.[key]) && !out.has(row[key]), `Invalid or repeated ${key}.`);
    out.set(row[key], row);
  }
  return out;
}
function located(row) {
  need(text(row?.locator) && text(row.passage) && row.revisionSha256 === pin(row.passage), 'Missing located evidence.');
  return { locator: row.locator, passage: row.passage, revisionSha256: row.revisionSha256 };
}

// Separate comparison findings from a contribution-level judgment. Inputs are recorded assessments.
export function reviewContributions({ asOf, claims, citations, comparisons }) {
  const claimIndex = index(claims);
  const refs = index(citations);
  for (const ref of refs.values()) need(text(ref.workId), 'Each citation needs a canonical work ID.');
  const rows = [...index(comparisons).values()].map(row => {
    const { id, claimId, citationId, access, timing, overlap, delta, identificationConcern } = row;
    need(claimIndex.has(claimId) && refs.has(citationId) && text(delta) &&
      ['full-text', 'abstract-only', 'unavailable'].includes(access) && ['earlier', 'concurrent', 'unknown'].includes(timing) &&
      (identificationConcern === null || text(identificationConcern)), 'Invalid comparison context.');
    const evidence = access === 'full-text' ? located(row.source) : null;
    need(!evidence || text(overlap), 'Located overlap needs a recorded assessment.');
    return { id, claimId, citationId, workId: refs.get(citationId).workId, timing, access, evidence,
      overlap: evidence ? overlap : 'unknown', delta, identificationConcern, proximity: 'no-established-match' };
  });
  const uniqueWorkCount = new Set([...refs.values()].map(ref => ref.workId)).size;
  const uniqueWorkShortfall = Math.max(0, 3 - uniqueWorkCount);
  const report = [];
  for (const claim of claimIndex.values()) {
    const claimRows = rows.filter(row => row.claimId === claim.id);
    const submitted = list(comparisons).filter(row => row.claimId === claim.id && row.access === 'full-text');
    const ledger = buildNoveltyLedger({ asOf, claims: [{ ...claim, snapshots: [{ search: claim.search,
      secondReview: claim.secondReview, comparisons: submitted.map(row => ({ source: { ...row.source, id: row.id },
        axes: row.axes, basis: row.overlap, datasetIds: [], meetsGapCriterion: false, corroborates: null })) }] }] });
    const [snapshot] = ledger.claims[0].snapshots;
    for (const finding of snapshot.findings) claimRows.find(row => row.id === finding.source.id).proximity = finding.proximity;
    const earlierDuplicates = claimRows.filter(row => row.timing === 'earlier' && row.proximity === 'direct-duplication');
    let disposition = null;
    if (claim.narrowing != null) {
      const { comparisonId, scope, reason } = claim.narrowing;
      need(earlierDuplicates.some(row => row.id === comparisonId) && text(scope) && text(reason), 'Narrowing needs a located earlier duplicate and rationale.');
      disposition = { state: 'proposed-narrowing', comparisonId, scope, reason, claimRevisionSha256: claim.revisionSha256 };
    }
    report.push({ claimId: claim.id, claimRevisionSha256: claim.revisionSha256, secondJudgment: snapshot.review.status === 'unreviewed' ? 'unperformed' : snapshot.review.status,
      noveltyVerdict: uniqueWorkShortfall ? null : snapshot.noveltyVerdict, disposition, comparisons: claimRows });
  }
  const columns = ['claimId', 'citationId', 'workId', 'timing', 'access', 'proximity', 'locator', 'overlap', 'delta', 'identificationConcern'];
  const escapeTsv = value => (value ?? '').replace(/[\\\t\r\n]/gu, c => ({ '\\': '\\\\', '\t': '\\t', '\r': '\\r', '\n': '\\n' })[c]);
  const tsv = [columns.join('\t'), ...rows.map(row => columns.map(key => escapeTsv(key === 'locator' ? row.evidence?.locator : row[key])).join('\t'))].join('\n');
  return { citationCount: refs.size, uniqueWorkCount, uniqueWorkShortfall,
    unreviewedClaimIds: report.filter(row => row.secondJudgment === 'unperformed').map(row => row.claimId), claims: report, tsv };
}

export function candidateRevision(scope) {
  const fields = ['question', 'population', 'mechanism', 'evaluation'].map(key => scope?.[key]);
  need(fields.every(text), 'Incomplete scientific scope.');
  return pin(JSON.stringify(fields));
}

export function compareCandidateReceipts(candidates) {
  return [...index(candidates).values()].map(({ id, scope, author, closestWork, receipt }) => {
    const revisionSha256 = candidateRevision(scope);
    need(text(author) && ['held', 'inaccessible'].includes(closestWork?.access), 'Missing candidate provenance.');
    const work = closestWork.access === 'held' ? located(closestWork) : null;
    need(text(closestWork.id) && (work || text(closestWork.reason)), 'Missing work identity or access reason.');
    if (receipt !== null) need(text(receipt?.reviewer) && text(receipt.candidateId) && text(receipt.workId) &&
      [receipt.candidateRevisionSha256, receipt.workRevisionSha256].every(v => typeof v === 'string' && /^[a-f0-9]{64}$/u.test(v)) &&
      text(receipt.workLocator), 'Invalid receipt binding.');
    const receiptStatus = receipt === null ? 'unperformed' : receipt.candidateId !== id ||
      receipt.candidateRevisionSha256 !== revisionSha256 || receipt.workId !== closestWork.id ||
      (work && (receipt.workRevisionSha256 !== work.revisionSha256 || receipt.workLocator !== work.locator))
      ? 'stale' : work ? 'current-record' : 'unverified';
    return { id, revisionSha256, receiptStatus, comparison: work ? 'held' : 'unverified', inaccessibleReason: work ? null : closestWork.reason,
      independence: receipt === null ? 'unconfirmed' : author === receipt.reviewer ? 'not-independent' : 'not-verified', novelty: 'provisional' };
  });
}

export function mapDisclosure(input) {
  const features = index([...list(input.core), ...list(input.variants)]);
  list(input.sources);
  const labels = index(input.drawing.elements);
  const cleared = new Set(list(input.fixtureClearedIds ?? []));
  const base = inventoryDisclosure(input);
  const findings = new Map(base.drawing.elements.map(row => [row.id, row]));
  const variants = new Map(base.variants.map(row => [row.id, row]));
  const figureDependencies = new Map([...labels.values()].map(label => {
    need(features.has(label.featureId), 'Drawing label needs a known feature.');
    const ids = list(label.dependencyIds ?? []);
    need(ids.every(text), 'Invalid figure dependency ID.');
    return [label.id, ids];
  }));
  const alternatives = [...index(input.alternatives).values()].map(({ id, featureIds, labelIds }) => {
    const mappedFeatures = list(featureIds).map(key => {
      need(features.has(key), 'Unknown embodiment feature.');
      return { id: key, role: variants.has(key) ? 'optional' : 'necessary' };
    });
    const drawing = list(labelIds).map(key => {
      const label = labels.get(key);
      need(label && mappedFeatures.some(feature => feature.id === label.featureId), 'Drawing label must point to a feature in the embodiment.');
      return { ...findings.get(key), featureId: label.featureId, dependencyIds: figureDependencies.get(key) };
    });
    const undefinedDependencies = [...new Set([...featureIds.flatMap(key => variants.get(key)?.undefinedDependencies ?? []),
      ...drawing.flatMap(label => label.dependencyIds.filter(id => !features.has(id)))])];
    const unsourcedLabels = drawing.filter(row => row.status === 'open-unsourced').map(row => row.id);
    return { id, features: mappedFeatures, drawing, undefinedDependencies, unsourcedLabels,
      status: undefinedDependencies.length || unsourcedLabels.length ? 'open' : 'documented' };
  });
  const featureCandidates = new Set(base.handoffCandidates.filter(row => row.kind !== 'drawing-element').map(row => row.id));
  const handoffCandidates = base.handoffCandidates.filter(row => row.kind !== 'drawing-element' ||
    (featureCandidates.has(labels.get(row.id).featureId) && figureDependencies.get(row.id).every(key => featureCandidates.has(key))));
  const eligible = new Set(handoffCandidates.map(row => row.id));
  return { ...base, alternatives, handoffCandidates,
    embodimentCandidates: alternatives.filter(row => row.status === 'documented' && cleared.has(row.id) &&
      row.features.every(feature => eligible.has(feature.id)) && row.drawing.every(label => eligible.has(label.id))).map(row => row.id) };
}

// An existence counterexample closes a scoped absence, not an empirical replication requirement.
export function assessGapOptions(options) {
  return [...index(options).values()].map(({ id, measure, scope, coverage, observations }) => {
    need(text(scope) && ['incomplete-index', 'targeted-local-search'].includes(coverage?.mode) && text(coverage.locator) &&
      text(coverage.query) && text(coverage.limitation) && text(coverage.nextEvidence), 'Missing gap scope or search trace.');
    const evidence = [...index(observations).values()].map(row => {
      const { id, access, kind, datasetId } = row;
      need(['coverage', 'unmet-need', 'counterexample', 'measure-conflict', 'validation'].includes(kind) &&
        (datasetId === null || (kind === 'validation' && text(datasetId))), 'Invalid observation type.');
      if (access === 'unavailable') {
        need(text(row.reason), 'Missing access reason.');
        return { id, access, kind, confidence: 'unknown', reason: row.reason, datasetId: null };
      }
      need(['full-text', 'abstract-only'].includes(access) && typeof row.eligible === 'boolean', 'Missing access or screening status.');
      if (kind === 'measure-conflict' && access === 'full-text' && row.eligible) {
        need(text(row.measure) && row.measure !== measure, 'A conflicting measure must differ from the scoped measure.');
      }
      return { id, kind, access, ...located(row), publishedOn: row.publishedOn, eligible: row.eligible,
        measure: row.measure, confidence: access === 'abstract-only' ? 'lower' : 'located', datasetId };
    });
    const endpointRecords = evidence.filter(row => ['counterexample', 'measure-conflict'].includes(row.kind))
      .map(row => row.access === 'full-text' ? { ...row, access: 'retrieved' } :
        { id: row.id, access: 'blocked', reason: row.reason ?? 'Only an abstract is held.' });
    const [endpoint] = auditEndpoints([{ id, measure, records: endpointRecords }]);
    const positiveNeed = evidence.filter(row => row.kind === 'unmet-need' && row.access === 'full-text' && row.eligible);
    const validations = evidence.filter(row => row.kind === 'validation' && row.access === 'full-text' && row.eligible);
    const datasetCount = new Set(validations.map(row => row.datasetId).filter(id => id !== null)).size;
    const action = endpoint.disposition === 'rejected' ? 'close-scoped-absence' : endpoint.disposition === 'reconcile-measures' ?
      'reconcile-measures' : positiveNeed.length ? 'investigate-measurement-need' : 'verify-coverage';
    return { id, scope, coverage: { ...coverage }, action, endpoint, positiveNeed,
      clusters: Object.fromEntries([...new Set(evidence.map(row => row.kind))].map(kind => [kind, evidence.filter(row => row.kind === kind)])),
      validationCount: validations.length, datasetCount };
  });
}

export function rankGapEntries(options) {
  return assessGapOptions(options).filter(row => row.action !== 'close-scoped-absence')
    .sort((a, b) => b.datasetCount - a.datasetCount)
    .map(({ id, datasetCount, validationCount, action }) => ({ id, datasetCount, validationCount, action,
      rationale: 'Ranked by distinct located validation datasets, not publication volume; independence beyond supplied dataset IDs is unverified.' }));
}

export function registerWithUnresolvedPriority(input, unresolved) {
  const register = buildPatentRegister(input);
  const occupied = new Set(register.families.flatMap(family => family.members.map(row => row.id)));
  const unresolvedPriority = [...index(unresolved).values()].map(({ id, reason, evidence }) => {
    need(/^(utility|design):[A-Za-z0-9._-]+:[A-Za-z0-9._-]+$/u.test(id) && !occupied.has(id) && text(reason), 'Unresolved priority must refer to a distinct typed publication.');
    return { id, reason, evidence: located(evidence), state: 'unresolved' };
  });
  return { ...register, resolvedPublicationCount: occupied.size, unresolvedPriority };
}

export function reviewPositioning({ introduction, section, bibliographyKeys, comparators, citations, proposal }) {
  const intro = located(introduction);
  const related = located(section);
  const keys = new Set(list(bibliographyKeys));
  need(keys.size === bibliographyKeys.length && bibliographyKeys.every(text), 'Bibliography keys must be distinct.');
  const refs = index(comparators, 'key');
  const calls = [...index(citations).values()];
  const used = new Set(calls.filter(row => keys.has(row.key)).map(row => row.key));
  for (const call of calls) need(text(call.key) && text(call.locator), 'Citation needs a section locator.');
  const findings = [...refs.values()].map(({ key, evidence, contribution, reason, role, decision, locator }) => {
    need(keys.has(key) && text(contribution) && text(reason) && text(locator) &&
      ['counterexample', 'plausible-comparator'].includes(role) && ['include', 'exclude'].includes(decision), 'Incomplete bibliography comparison.');
    return { key, evidence: located(evidence), contribution, reason, role, decision, locator, cited: used.has(key) };
  });
  const counterexamples = findings.filter(row => row.role === 'counterexample' && row.decision === 'include');
  let position = null;
  if (proposal != null) {
    need(text(proposal.scope) && text(proposal.introNote) && counterexamples.length >= 2, 'Narrowing needs two located counterexamples and an introduction reconciliation note.');
    position = { state: 'proposed-narrowing', scope: proposal.scope, introNote: proposal.introNote, counterexampleKeys: counterexamples.map(row => row.key) };
  }
  return { introduction: intro, section: related, position, comparisons: findings, omitted: findings.filter(row => !row.cited), miskeyed: calls.filter(row => !keys.has(row.key)) };
}
