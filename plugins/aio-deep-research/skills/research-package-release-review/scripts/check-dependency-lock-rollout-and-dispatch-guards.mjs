import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

// This boundary serves an in-memory fixture only. There is no authority adapter.
export function dispatchFixtureRequest(request, receipt, worker) {
  if (request?.operation === 'fixture-read') {
    return { status: 'fixture-read', value: worker(request), hostIntegration: 'not-checked' };
  }
  const matched = receipt?.decision === 'allow' && nonempty(request?.requestId) &&
    receipt.requestId === request.requestId && receipt.operation === request.operation;
  return { status: 'blocked', reason: receipt == null ? 'missing-receipt' :
    matched ? 'authority-unverified' : 'invalid-receipt', hostIntegration: 'not-checked' };
}

// Read exact local fixture bytes in a deliberately small resolved-lock format.
function readLock(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 16384) throw new Error('Expected bounded local lock bytes');
  const { packages } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!Array.isArray(packages) || packages.length === 0 || packages.some(row =>
    !nonempty(row?.name) || !nonempty(row.version) || !['direct', 'transitive'].includes(row.scope))) {
    throw new Error('Invalid resolved package inventory');
  }
  const keys = packages.map(({ name, version }) => JSON.stringify([name, version]));
  if (new Set(keys).size !== keys.length) throw new Error('Duplicate resolved package key');
  return { sha256: digest(bytes), packages };
}

const exactPackage = (left, right) => left.name === right.name && left.version === right.version;
const rowsMatch = (rows, expected) => Array.isArray(rows) && Array.isArray(expected) &&
  rows.every(row => typeof row === 'string') && expected.every(row => typeof row === 'string') &&
  rows.length === expected.length && rows.every((row, index) => row === expected[index]);

export function reviewDependencyFixture({ lockBytes, notices, advisory, checkedLockSha256, stages = [], frozenRows,
  prior, reviewOverdue = false }) {
  const lock = readLock(lockBytes);
  const inventory = lock.packages.map(pkg => {
    const evidence = notices.find(item => exactPackage(pkg, item));
    const findings = [];
    if (!evidence) findings.push('component-unreviewed');
    if (!nonempty(evidence?.license) || evidence.license === 'unknown') findings.push('license-unknown');
    if (evidence?.installHook === 'unreviewed') findings.push('install-hook-unreviewed');
    if (!evidence || !['current', 'inactive'].includes(evidence.maintenance)) findings.push('maintenance-unknown');
    return { ...pkg, findings };
  });
  const affected = inventory.some(pkg => exactPackage(pkg, advisory));
  const staleReview = checkedLockSha256 !== lock.sha256;
  const failingStage = stages.find(stage => stage.lockSha256 !== lock.sha256 || !rowsMatch(stage.rows, frozenRows));
  const replayMatches = stages.length > 0 && !failingStage;
  const priorRecoverable = Buffer.isBuffer(prior?.lockBytes) && digest(prior.lockBytes) === prior.lockSha256 &&
    rowsMatch(prior.rows, frozenRows);
  return {
    lockSha256: lock.sha256, inventory,
    advisory: { id: advisory.id, affected, staleReview,
      disposition: !affected && !staleReview && replayMatches ? 'closed-in-fixture' : 'open' },
    firstFailingStage: failingStage?.id ?? null,
    update: (reviewOverdue && !priorRecoverable) || !replayMatches || staleReview || affected ||
      inventory.some(pkg => pkg.findings.length > 0) ? 'hold' : 'fixture-checks-pass',
    retainedPriorLockSha256: priorRecoverable ? prior.lockSha256 : null,
  };
}

export function draftContributionFixture({ patchBytes, policyBytes, draftBytes, candidateDuplicate, verification }) {
  const patchSha256 = digest(patchBytes);
  if (verification?.patchSha256 !== patchSha256 || verification.expectedSha256 !== verification.observedSha256 ||
    !/^[a-f0-9]{64}$/.test(verification.expectedSha256 ?? '')) {
    return { status: 'held', reason: 'local-check-missing-or-mismatched', remoteAction: 'not-run' };
  }
  return { status: 'unsent-local-draft', patchSha256, policySha256: digest(policyBytes),
    draftSha256: digest(draftBytes), localOutputSha256: verification.observedSha256,
    duplicate: { id: candidateDuplicate, status: 'unconfirmed' }, remoteAction: 'not-run' };
}

// Extend the existing recovery receipt with rollout observations, not actions.
export function reviewRolloutFixture({ metrics, rollbackPassed, retirementOwner, verifier, recoveryOwner,
  stopWindowPlan, correctiveCriterion, followUpPlan, recovery }) {
  const criteria = metrics.map(({ id, observed, minimum, maximum }) => ({
    id, observed, minimum, maximum,
    passed: Number.isFinite(observed) && (Number.isFinite(minimum) !== Number.isFinite(maximum)) &&
      (Number.isFinite(minimum) ? observed >= minimum : observed <= maximum),
  }));
  const blockers = criteria.filter(item => !item.passed).map(item => item.id);
  if (!criteria.length) blockers.push('criteria-missing');
  if (rollbackPassed !== true) blockers.push('rollback-check-not-passing');
  if (!nonempty(retirementOwner)) blockers.push('retirement-owner-missing');
  if (!nonempty(verifier) || !nonempty(recoveryOwner)) blockers.push('verification-or-recovery-owner-missing');
  if (![stopWindowPlan, correctiveCriterion, followUpPlan].every(nonempty)) blockers.push('containment-plan-incomplete');
  return { criteria, blockers, disposition: blockers.length ? 'hold' : 'fixture-checks-pass', verifier, recoveryOwner,
    stopWindowPlan, correctiveCriterion, followUpPlan, followUpOutcome: 'not-run',
    containment: blockers.length ? 'stop-advancement' : 'none-proposed',
    priorArtifact: recovery.priorArtifact, migration: recovery.migration, correction: {
      ...recovery.correctiveVersion, replaceOriginal: false,
    }, externalAction: 'not-run', settingsEdited: false };
}

export function reviewReadinessFixture({ candidate, planned, installed, deferred, local, ci, host, independentReview }) {
  const drift = planned.filter(entry => !installed.some(actual =>
    actual.id === entry.id && actual.revision === entry.revision)).map(entry => ({
    id: entry.id, expected: entry.revision,
    observed: installed.filter(actual => actual.id === entry.id).map(actual => actual.revision),
  }));
  const checks = {
    manifest: drift.length ? 'drift' : 'fixture-match',
    local: local?.archiveSha256 === candidate.archiveSha256 && local.status === 'pass' ? 'fixture-pass' : 'open',
    ci: ci && ci.revision !== candidate.revision ? 'open-wrong-revision' : 'open-not-independently-checked',
    host: host ? 'open-not-independently-checked' : 'open-omitted',
    independentReview: independentReview && independentReview.archiveSha256 !== candidate.archiveSha256 ?
      'open-prior-archive' : 'open-not-independently-checked',
  };
  return { checks, drift, deferred: deferred.map(role => ({ ...role, status: 'deferred', active: false }))
    .sort((a, b) => a.rank - b.rank), readiness: 'withheld', recommendTag: false };
}
