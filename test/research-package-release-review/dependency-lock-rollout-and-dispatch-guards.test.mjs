import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkLocalRecoveryWaiverEvidence } from '../../skills/research-package-release-review/scripts/check-local-recovery-waiver-evidence.mjs';
import { digest, dispatchFixtureRequest, draftContributionFixture, reviewDependencyFixture,
  reviewReadinessFixture, reviewRolloutFixture } from '../../skills/research-package-release-review/scripts/check-dependency-lock-rollout-and-dispatch-guards.mjs';

test('fixture guard blocks restricted writes before worker dispatch; host wiring is not checked', () => {
  const request = { operation: 'fixture-restricted-write', requestId: 'toy-request' };
  const writes = [];
  const worker = action => action.operation === 'fixture-read' ? 'toy value' : writes.push(action);
  // The counter is wired to the same worker call path, not to a stub guard result.
  let invocations = 0;
  const countedWorker = action => { invocations++; return worker(action); };
  for (const [receipt, reason] of [
    [undefined, 'missing-receipt'],
    [{ requestId: request.requestId }, 'invalid-receipt'],
    [{ ...request, decision: 'allow', requestId: 'other' }, 'invalid-receipt'],
    [{ ...request, decision: 'allow', authority: 'self-asserted' }, 'authority-unverified'],
  ]) {
    assert.deepEqual(dispatchFixtureRequest(request, receipt, countedWorker),
      { status: 'blocked', reason, hostIntegration: 'not-checked' });
  }
  assert.equal(invocations, 0);
  assert.deepEqual(writes, []);
  assert.deepEqual(dispatchFixtureRequest({ operation: 'fixture-read' }, undefined, countedWorker),
    { status: 'fixture-read', value: 'toy value', hostIntegration: 'not-checked' });
  assert.equal(invocations, 1);
});

const lock = nestedVersion => Buffer.from(JSON.stringify({ packages: [
  { name: 'toy-labeler', version: '1.0.0', scope: 'direct' },
  { name: 'toy-tray', version: nestedVersion, scope: 'transitive' },
  { name: 'toy-box', version: '1.0.0', scope: 'transitive' },
] }));
const priorLock = lock('1.0.0');
const nextLock = lock('1.0.1');
const frozenRows = ['tag:blue', 'tag:green'];
const notices = [
  { name: 'toy-labeler', version: '1.0.0', license: 'toy-license', maintenance: 'current' },
  { name: 'toy-tray', version: '1.0.0', license: 'unknown', installHook: 'unreviewed', maintenance: 'unknown' },
  { name: 'toy-tray', version: '1.0.1', license: 'toy-license', maintenance: 'current' },
];
const advisory = { id: 'toy-advisory', name: 'toy-tray', version: '1.0.0' };
const dependency = (overrides = {}) => reviewDependencyFixture({ lockBytes: priorLock, notices, advisory,
  checkedLockSha256: digest(priorLock), frozenRows, ...overrides });
const stage = (id, rows = frozenRows, bytes = nextLock) => ({ id, rows, lockSha256: digest(bytes) });

test('risk register matches the pinned inventory and retains uncovered, license, hook and maintenance findings', () => {
  const original = dependency({ stages: [stage('baseline', frozenRows, priorLock)] });
  assert.deepEqual(original.inventory, [
    { name: 'toy-labeler', version: '1.0.0', scope: 'direct', findings: [] },
    { name: 'toy-tray', version: '1.0.0', scope: 'transitive',
      findings: ['license-unknown', 'install-hook-unreviewed', 'maintenance-unknown'] },
    { name: 'toy-box', version: '1.0.0', scope: 'transitive',
      findings: ['component-unreviewed', 'license-unknown', 'maintenance-unknown'] },
  ]);
  assert.deepEqual(original.advisory, { id: 'toy-advisory', affected: true, staleReview: false, disposition: 'open' });
  const stale = dependency({ lockBytes: nextLock, stages: [stage('parser')] });
  assert.notEqual(stale.lockSha256, original.lockSha256);
  assert.deepEqual(stale.advisory, { id: 'toy-advisory', affected: false, staleReview: true, disposition: 'open' });
  assert.equal(stale.update, 'hold');
});

test('replacement-lock checks distinguish parser regression, rollback evidence and advisory closure', () => {
  const prior = { lockBytes: priorLock, lockSha256: digest(priorLock), rows: frozenRows };
  const options = { lockBytes: nextLock, checkedLockSha256: digest(nextLock), prior, reviewOverdue: true };
  const dropped = dependency({ ...options, stages: [stage('input'), stage('parser', ['tag:blue']), stage('export')] });
  assert.equal(dropped.firstFailingStage, 'parser');
  assert.equal(dropped.retainedPriorLockSha256, prior.lockSha256);
  assert.equal(dropped.advisory.disposition, 'open');
  assert.equal(dependency({ ...options }).advisory.disposition, 'open');
  assert.equal(dependency({ ...options, stages: [stage('parser', frozenRows, priorLock)] }).advisory.disposition, 'open');
  // Supply toy evidence for the previously uncovered component to isolate the recovery hold.
  const completeNotices = [...notices, { name: 'toy-box', version: '1.0.0', license: 'toy-license', maintenance: 'current' }];
  const revised = { ...options, notices: completeNotices, stages: [stage('parser'), stage('export')] };
  for (const unavailable of [undefined, { ...prior, rows: ['tag:blue'] }, { ...prior, lockBytes: nextLock }]) {
    const held = dependency({ ...revised, prior: unavailable });
    assert.equal(held.update, 'hold');
    assert.equal(held.retainedPriorLockSha256, null);
  }
  const passing = dependency(revised);
  assert.equal(passing.advisory.disposition, 'closed-in-fixture');
  assert.equal(passing.update, 'fixture-checks-pass');
  assert.equal(passing.retainedPriorLockSha256, prior.lockSha256);
});

test('unsent draft binds exact toy patch, local replay and policy; duplicate is still unconfirmed', () => {
  const patchBytes = Buffer.from(JSON.stringify({ from: 'tray', to: 'trays' }));
  const patch = JSON.parse(patchBytes);
  const observed = 'two tray'.replace(patch.from, patch.to);
  assert.equal(observed, 'two trays');
  const verification = { patchSha256: digest(patchBytes), expectedSha256: digest('two trays'), observedSha256: digest(observed) };
  const inputs = { patchBytes, verification, policyBytes: Buffer.from('Toy policy: check the labels locally.'),
    draftBytes: Buffer.from('Draft: pluralize the tray label.'), candidateDuplicate: 'toy-note-2' };
  assert.deepEqual(draftContributionFixture(inputs), {
    status: 'unsent-local-draft', patchSha256: verification.patchSha256, policySha256: digest(inputs.policyBytes),
    draftSha256: digest(inputs.draftBytes), localOutputSha256: digest('two trays'),
    duplicate: { id: 'toy-note-2', status: 'unconfirmed' }, remoteAction: 'not-run',
  });
  for (const mismatch of [
    { patchBytes: Buffer.concat([patchBytes, Buffer.from('\n')]) },
    { verification: { ...verification, observedSha256: digest('two tray') } },
    { verification: undefined },
  ]) assert.equal(draftContributionFixture({ ...inputs, ...mismatch }).status, 'held');
});

test('rollout evidence records measured holds and plans without changing recovery or settings', () => {
  const asset = new URL('../../skills/research-package-release-review/assets/local-recovery-waiver-evidence.md', import.meta.url);
  const { recovery } = checkLocalRecoveryWaiverEvidence(readFileSync(asset));
  const inputs = { recovery, rollbackPassed: true, retirementOwner: 'toy-retirement-role', verifier: 'toy-install-role',
    recoveryOwner: 'toy-recovery-role', stopWindowPlan: 'toy rehearsal slot',
    correctiveCriterion: 'all toy trays match the expected bytes', followUpPlan: 'repeat the local comparison on toy-v3' };
  const staged = reviewRolloutFixture({ ...inputs, rollbackPassed: false, retirementOwner: null,
    metrics: [{ id: 'toy-install-success', observed: 1, minimum: 0.9 }] });
  assert.equal(staged.criteria[0].passed, true);
  assert.deepEqual(staged.blockers, ['rollback-check-not-passing', 'retirement-owner-missing']);
  assert.equal(staged.disposition, 'hold');
  assert.equal(staged.settingsEdited, false);

  const expected = digest('toy tray');
  const simulatedInstalls = ['toy tray', 'toy tray', 'toy tray', 'incomplete toy', ''];
  const installSuccess = simulatedInstalls.filter(bytes => digest(bytes) === expected).length / simulatedInstalls.length;
  const unhealthy = reviewRolloutFixture({ ...inputs, metrics: [
    { id: 'toy-uptake', observed: 0.95, minimum: 0.8 },
    { id: 'toy-install-success', observed: installSuccess, minimum: 0.9 },
    { id: 'toy-first-use-errors', observed: 3, maximum: 1 },
  ] });
  assert.deepEqual(unhealthy.criteria.map(item => [item.id, item.observed, item.minimum ?? item.maximum, item.passed]), [
    ['toy-uptake', 0.95, 0.8, true], ['toy-install-success', 0.6, 0.9, false], ['toy-first-use-errors', 3, 1, false],
  ]);
  assert.deepEqual(unhealthy.blockers, ['toy-install-success', 'toy-first-use-errors']);
  assert.equal(unhealthy.disposition, 'hold');
  assert.equal(unhealthy.containment, 'stop-advancement');
  assert.equal(unhealthy.verifier, inputs.verifier);
  assert.equal(unhealthy.stopWindowPlan, inputs.stopWindowPlan);
  assert.equal(unhealthy.recoveryOwner, inputs.recoveryOwner);
  assert.equal(unhealthy.correctiveCriterion, inputs.correctiveCriterion);
  assert.equal(unhealthy.followUpPlan, inputs.followUpPlan);
  assert.equal(unhealthy.followUpOutcome, 'not-run');
  assert.equal(unhealthy.externalAction, 'not-run');
  assert.deepEqual(unhealthy.priorArtifact, recovery.priorArtifact);
  assert.deepEqual(unhealthy.migration, recovery.migration);
  assert.deepEqual(unhealthy.correction, { ...recovery.correctiveVersion, replaceOriginal: false });
});

test('exact local package match cannot clear drift, stale receipts or omitted host evidence', () => {
  const candidate = { revision: digest('toy candidate revision'), archiveSha256: digest('toy archive') };
  const local = { status: 'pass', archiveSha256: digest('toy archive') };
  assert.equal(local.archiveSha256, candidate.archiveSha256);
  const inputs = { candidate, local, planned: [{ id: 'toy-label-plugin', revision: 'toy-r2' }],
    installed: [{ id: 'toy-label-plugin', revision: 'toy-r1' }],
    deferred: [{ id: 'toy-review-role', rank: 2 }, { id: 'toy-maintainer-role', rank: 1 }],
    ci: { revision: digest('older toy revision'), status: 'pass' },
    independentReview: { archiveSha256: digest('older toy archive'), status: 'pass' } };
  assert.deepEqual(reviewReadinessFixture(inputs), {
    checks: { manifest: 'drift', local: 'fixture-pass', ci: 'open-wrong-revision', host: 'open-omitted',
      independentReview: 'open-prior-archive' },
    drift: [{ id: 'toy-label-plugin', expected: 'toy-r2', observed: ['toy-r1'] }],
    deferred: [{ id: 'toy-maintainer-role', rank: 1, active: false, status: 'deferred' },
      { id: 'toy-review-role', rank: 2, active: false, status: 'deferred' }],
    readiness: 'withheld', recommendTag: false,
  });
  const matchingButUnobserved = reviewReadinessFixture({ ...inputs, installed: inputs.planned,
    ci: { revision: candidate.revision, status: 'pass' }, host: { status: 'pass' }, independentReview: local });
  assert.equal(matchingButUnobserved.checks.ci, 'open-not-independently-checked');
  assert.equal(matchingButUnobserved.checks.host, 'open-not-independently-checked');
  assert.equal(matchingButUnobserved.checks.independentReview, 'open-not-independently-checked');
  assert.equal(matchingButUnobserved.recommendTag, false);
});
