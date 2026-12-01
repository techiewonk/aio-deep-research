import { checkGuides } from './check-redistribution-readiness-and-patch-review.mjs';
import { digest, draftContributionFixture, reviewDependencyFixture } from './check-dependency-lock-rollout-and-dispatch-guards.mjs';

const present = value => typeof value === 'string' && value.trim() !== '';
const sha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const pin = value => digest(JSON.stringify(value));

export function reviewContribution(inputs, expectedDraftSha256) {
  const local = draftContributionFixture(inputs);
  const observedSha256 = digest(inputs.draftBytes);
  const duplicate = present(inputs.candidateDuplicate) ?
    { id: inputs.candidateDuplicate, status: 'unconfirmed' } : { id: null, status: 'not-checked' };
  const blockers = [];
  if (local.status === 'held') blockers.push(local.reason);
  if (!sha256(expectedDraftSha256)) blockers.push('draft-pin-missing');
  else if (expectedDraftSha256 !== observedSha256) blockers.push('draft-bytes-changed');
  blockers.push(duplicate.status === 'unconfirmed' ? 'duplicate-unconfirmed' : 'duplicate-not-checked');
  return { local, duplicate, draft: { expectedSha256: expectedDraftSha256 ?? null, observedSha256 },
    blockers, readiness: 'withheld', publication: 'not-run' };
}

// Structured local extracts: links are heading IDs; commands are argv, never executed.
export function reviewOnboarding(documents, catalog, catalogSha256) {
  const guides = checkGuides(documents, catalog, catalogSha256);
  const quickstarts = new Map();
  for (const doc of documents) {
    for (const { goal, argv } of doc.quickstarts) {
      if (!present(goal) || !Array.isArray(argv) || argv.length < 3 || argv.some(arg => !present(arg)) ||
          argv[0] !== 'toy-package' || argv[1] !== 'open') throw new Error('Invalid fictional quickstart');
      if (!quickstarts.has(goal)) quickstarts.set(goal, []);
      quickstarts.get(goal).push({ document: doc.id, argv });
    }
  }
  const staleTargets = [];
  const duplicates = [];
  for (const [goal, examples] of quickstarts) {
    for (const { document, argv } of examples) {
      if (Object.hasOwn(catalog.supersededPlugins, argv[2])) {
        staleTargets.push({ goal, document, target: argv[2], replacement: catalog.supersededPlugins[argv[2]] });
      }
    }
    if (examples.length > 1) duplicates.push({ goal, examples, status:
      new Set(examples.map(row => pin(row.argv))).size > 1 ? 'conflicting-quickstarts' : 'duplicate-quickstarts' });
  }
  return { guides, staleTargets, duplicates, commands: 'not-run' };
}

// Only one frozen fictional advisory, exact versions, and supplied replay rows.
export function reviewDependencyUpdates({ snapshot, snapshotSha256, reviewOn, prior, frozenRows, updates }) {
  const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(value).toJSON()?.slice(0, 10) === value;
  if (!day(reviewOn)) throw new Error('Expected a frozen review date');
  const advisory = snapshot?.advisory;
  const snapshotMatches = snapshot != null && pin(snapshot) === snapshotSha256 &&
    [advisory?.id, advisory?.name, advisory?.version].every(present) && day(advisory.dueOn);
  const reviewOverdue = snapshotMatches && reviewOn > advisory.dueOn;
  const complete = snapshotMatches && snapshot.complete === true;
  const snapshotStatus = !snapshotMatches ? 'unverified-pin' : !complete ? 'unverified-incomplete' : 'fixture-verified';
  const receipts = [];
  let previous = prior;
  let revertCandidate = null;
  for (const update of updates) {
    const blockers = [];
    if (!complete) blockers.push(snapshotStatus);
    if (reviewOverdue && !present(update.owner)) blockers.push('owner-missing');
    const rollbackMatches = present(previous?.revision) && update.rollbackRevision === previous.revision &&
      update.rollbackLockSha256 === previous.lockSha256;
    if (reviewOverdue && !rollbackMatches) blockers.push('rollback-revision-unverified');
    const stages = update.stages ?? [];
    if (!Array.isArray(stages) || stages.some(stage => !present(stage?.id))) throw new Error('Invalid replay stages');
    const review = snapshotMatches ? reviewDependencyFixture({ ...update, stages, advisory,
      reviewOverdue, prior: previous, frozenRows }) : null;
    if (review) {
      if (review.advisory.affected) blockers.push('affected-version-present');
      if (review.advisory.staleReview) blockers.push('lock-pin-mismatch');
      if (!stages.length || review.firstFailingStage) blockers.push('comparable-rerun-missing-or-mismatched');
      if (reviewOverdue && !review.retainedPriorLockSha256) blockers.push('rollback-preimage-unverified');
      if (review.inventory.some(row => row.findings.length)) blockers.push('inventory-unverified');
    }
    const pass = blockers.length === 0 && review?.update === 'fixture-checks-pass';
    receipts.push({ id: update.id, revision: update.revision, owner: update.owner ?? null, reviewOverdue,
      rollbackRevision: update.rollbackRevision ?? null, blockers, result: pass ? 'keep-in-fixture' : 'hold',
      advisory: { id: advisory?.id ?? null, affected: review?.advisory.affected ?? null, dueOn: advisory?.dueOn ?? null,
        disposition: !complete ? 'unverified' : pass ? 'closed-in-fixture' : 'open' },
      lockSha256: review?.lockSha256 ?? null, firstFailingStage: review?.firstFailingStage ?? null,
      retainedPriorLockSha256: review?.retainedPriorLockSha256 ?? null });
    if (!pass) {
      if (review?.firstFailingStage && stages.every(stage => stage.lockSha256 === review.lockSha256) &&
          blockers.length === 1 && blockers[0] === 'comparable-rerun-missing-or-mismatched' &&
          rollbackMatches && review.retainedPriorLockSha256) revertCandidate = update.id;
      break;
    }
    previous = { revision: update.revision, lockBytes: update.lockBytes,
      lockSha256: review.lockSha256, rows: stages.at(-1).rows };
  }
  return { snapshot: snapshotStatus, receipts, revertCandidate, rollback: 'not-run' };
}

// This classifies a proposed change, not its author, and cannot grant authority.
export function routeChange(kind) {
  switch (kind) {
    case 'typo': return { route: 'copy-review', status: 'awaiting-review' };
    case 'archive-scope': return { route: 'package-scope-review', status: 'awaiting-review' };
    case 'permission-amendment': return { route: 'policy-review', status: 'pending-authority' };
    default: return { route: 'triage', status: 'unclassified' };
  }
}
