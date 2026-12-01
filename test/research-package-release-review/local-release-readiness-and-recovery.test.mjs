import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { digest } from '../../skills/research-package-release-review/scripts/check-dependency-lock-rollout-and-dispatch-guards.mjs';
import { refreshBundle, reviewAccessibility, reviewHosts, reviewRecovery, reviewReleaseNotes } from
  '../../skills/research-package-release-review/scripts/check-local-release-readiness-and-recovery.mjs';

const json = value => Buffer.from(JSON.stringify(value));
const pin = bytes => ({ bytes, pin: digest(bytes) });

test('local recovery keeps exact artifact and prior option when verified bytes fail a timed install probe', () => {
  const recoveryBytes = readFileSync(new URL('../../skills/research-package-release-review/assets/local-recovery-waiver-evidence.md', import.meta.url));
  const candidateSha256 = digest('toy exhibit: three trays');
  const signoff = id => ({ id, candidateSha256 });
  const rollout = {
    optIn: true, probe: { candidateSha256, platform: 'toy-platform', status: 'fail', failures: 2, attempts: 10 },
    maxFailureRate: 0.10, workstreams: [
      { id: 'build', owner: 'Build Steward', signoff: signoff('build-receipt') },
      { id: 'docs', owner: 'Docs Steward', signoff: signoff('docs-receipt') },
      { id: 'support', owner: null },
    ],
    verifier: 'Install Steward', recoveryOwner: 'Recovery Steward', retirementOwner: null,
    stopWindowPlan: 'Minute 10 through minute 30', correctiveCriterion: 'Require newly pinned artifact and install checks',
    followUpPlan: 'Review next version before considering advancement',
  };
  assert.deepEqual(reviewRecovery(recoveryBytes, { ...rollout, optIn: false }), { status: 'not-opted-in' });
  const receipt = reviewRecovery(recoveryBytes, rollout);
  assert.deepEqual(receipt.candidate, { version: 'toy-v2', sha256: candidateSha256 });
  assert.equal(receipt.checksum, 'fixture-verified');
  assert.deepEqual(receipt.handoff.map(row => [row.id, row.status, row.evidence]), [
    ['build', 'modeled-signoff', 'build-receipt'], ['docs', 'modeled-signoff', 'docs-receipt'], ['support', 'open', null],
  ]);
  assert.ok(receipt.blockers.includes('support-owner-missing'));
  assert.ok(receipt.blockers.includes('install-smoke-not-passing'));
  assert.equal(receipt.criteria[0].observed, 0.2);
  assert.equal(receipt.criteria[0].maximum, 0.1);
  assert.equal(receipt.stabilization, 'halt-threshold-breached');
  assert.equal(receipt.containment, 'stop-advancement');
  assert.equal(receipt.promotion, 'held');
  assert.equal(receipt.recoveryOwner, 'Recovery Steward');
  assert.equal(receipt.stopWindowPlan, 'Minute 10 through minute 30');
  assert.equal(receipt.recoveryRehearsal, 'not-rehearsed');
  assert.deepEqual(receipt.priorArtifact, { version: 'toy-v1', sha256: digest('toy exhibit: two trays'),
    status: 'selectable-before-migration-only', restored: false });
  assert.equal(receipt.migration.status, 'blocked');
  assert.equal(receipt.migration.applied, false);
  assert.equal(receipt.correction.version, 'toy-v3');
  assert.equal(receipt.correction.status, 'proposed');
  assert.equal(receipt.correction.condition, 'prior-artifact-unusable-after-irreversible-change');
  assert.equal(receipt.correction.replaceOriginal, false);
  assert.equal(receipt.correction.executed, false);
  assert.equal(receipt.correctiveFollowUp, 'awaiting-new-reviewed-artifact');
  assert.equal(receipt.releaseAuthorization, 'none');
  assert.equal(reviewRecovery(recoveryBytes, { ...rollout,
    probe: { ...rollout.probe, failures: 1 } }).stabilization, 'within-fixture-threshold');
  assert.throws(() => reviewRecovery(recoveryBytes, { ...rollout,
    probe: { ...rollout.probe, candidateSha256: digest('other artifact') } }), /candidate-bound/);
});

test('pinned range supports only shipped notes and requests migration for a changed flag and config key', () => {
  const from = 'toy-r10', to = 'toy-r14';
  const entries = [
    { id: 'toy-r11', kind: 'feature', summary: 'Add a third tray' },
    { id: 'toy-r12', kind: 'revert', reverts: 'toy-r11' },
    { id: 'toy-r13', kind: 'breaking', summary: 'Rename the tray setting',
      changed: ['--tray-count → --trays', 'tray_count → trays'] },
    { id: to, kind: 'ambiguous' },
  ];
  const draft = [...entries.slice(0, 3).map(row => ({ commit: row.id })), { commit: 'toy-other-branch' }];
  const range = pin(json({ from, to, entries }));
  const input = { rangeBytes: range.bytes, rangeSha256: range.pin, draft };
  const review = reviewReleaseNotes(input);
  const evidence = commit => ({ from, to, commit, rangeSha256: range.pin });
  assert.deepEqual(review.excluded, [
    { evidence: evidence('toy-r11'), reason: 'revert-pair' }, { evidence: evidence('toy-r12'), reason: 'revert-pair' },
    { evidence: evidence('toy-other-branch'), reason: 'not-in-pinned-range' },
  ]);
  assert.deepEqual(review.omittedRevertPair, ['toy-r11', 'toy-r12']);
  assert.deepEqual(review.notes, [{ summary: 'Rename the tray setting', evidence: evidence('toy-r13'), kind: 'breaking' }]);
  assert.deepEqual(review.migrationRequired, [{ evidence: evidence('toy-r13'), changed: entries[2].changed }]);
  assert.deepEqual(review.ambiguous, [evidence(to)]);
  assert.equal(review.ambiguousDisposition, 'needs-review');
  assert.equal(review.bump, 'major');
  assert.equal(review.publication, 'not-run');
  assert.throws(() => reviewReleaseNotes({ ...input, rangeBytes: json({ from, to, entries: entries.slice(1) }) }), /pin mismatch/);
});

test('refresh preview and failed refresh write nothing; exact clean approval preserves unrelated bytes', () => {
  const old = new Map([['trays.txt', Buffer.from('two')], ['labels.txt', Buffer.from('round')]]);
  const bundle = new Map([['trays.txt', Buffer.from('three')], ['labels.txt', Buffer.from('square')]]);
  const manifest = (version, files) => pin(json({ version, files: [...files].map(([name, bytes]) => ({ name, sha256: digest(bytes) })) }));
  const previous = manifest('toy-v1', old), next = manifest('toy-v2', bundle);
  const selectedProject = 'toy-exhibit';
  const outsider = Buffer.from([0, 13, 10, 255]);
  const project = { id: selectedProject, version: 'toy-v1', files: new Map([...old, ['note.bin', outsider]]) };
  const input = { project, selectedProject, bundle, previous, next };
  const read = p => ({ version: p.version, records: [...p.files].map(([name, bytes]) => [name, bytes.toString('hex')]) });
  const before = read(project);
  const preview = refreshBundle(input);
  assert.equal(preview.status, 'preview');
  assert.equal(preview.writes, 0);
  assert.deepEqual(read(project), before);
  const fixtureApproval = { action: 'fixture-refresh', project: selectedProject, from: previous.pin, to: next.pin };
  const drifted = { ...project, files: new Map(project.files).set('labels.txt', Buffer.from('local edit')) };
  const driftBefore = read(drifted);
  assert.deepEqual(refreshBundle({ ...input, project: drifted, fixtureApproval }), {
    status: 'blocked', reason: 'managed-digest-mismatch', file: 'labels.txt', writes: 0, hostActivation: 'not-run',
  });
  assert.deepEqual(read(drifted), driftBefore);
  assert.equal(refreshBundle({ ...input, selectedProject: 'other-project', fixtureApproval }).reason, 'project-not-selected');
  assert.equal(refreshBundle({ ...input, fixtureApproval: { ...fixtureApproval, to: previous.pin } }).reason, 'fixture-approval-mismatch');
  assert.equal(refreshBundle({ ...input, fixtureApproval, bundle: new Map(bundle).set('labels.txt', Buffer.from('wrong')) }).reason,
    'bundle-digest-mismatch');
  assert.throws(() => refreshBundle({ ...input, next: { ...next, bytes: previous.bytes } }), /pin mismatch/);
  assert.deepEqual(read(project), before);
  const applied = refreshBundle({ ...input, fixtureApproval });
  assert.deepEqual(applied, { ...preview, status: 'fixture-refreshed', verified: true, writes: 2, authority: 'fixture-only' });
  assert.equal(applied.previousVersion, 'toy-v1');
  assert.equal(applied.nextVersion, 'toy-v2');
  assert.equal(project.version, 'toy-v2');
  for (const { name, previousSha256, nextSha256 } of applied.files) {
    assert.equal(previousSha256, digest(old.get(name)));
    assert.equal(nextSha256, digest(bundle.get(name)));
    assert.equal(digest(project.files.get(name)), nextSha256);
  }
  assert.deepEqual(project.files.get('note.bin'), Buffer.from([0, 13, 10, 255]));
  assert.equal(applied.hostActivation, 'not-run');
});

test('host version drift preserves old evidence but cannot confer invocation or cross-surface support', () => {
  const installed = { id: 'install-1', host: 'toy-cli', packageVersion: 'toy-v2', hostVersion: 'toy-host-1' };
  const staticCheck = { ...installed, id: 'static-1', result: 'pass' };
  const host = { id: 'toy-cli', packageVersion: 'toy-v2', hostVersion: 'toy-host-2', configVersion: 'toy-v1',
    staticValidation: [staticCheck], installed: [installed], invocation: null,
    required: [{ id: 'toy-executable', present: false }], optional: [{ id: 'toy-integration', present: false }] };
  const cli = { id: 'cli-excerpt', surface: 'cli', date: '2031-01-01', provenance: 'fictional-official-excerpt', claim: 'Tray flag supported' };
  const hosted = { id: 'web-advice', surface: 'hosted-app', date: '2031-03-01', provenance: 'fictional-advice',
    claim: 'No tray flag', disagreesWith: 'cli-excerpt' };
  const before = JSON.stringify(host);
  const report = reviewHosts([host, { ...host, hostVersion: 'toy-host-1' }], [cli, hosted]);
  const [drifted, current] = report.rows;
  assert.deepEqual(drifted.staticValidation, [staticCheck]);
  assert.deepEqual(drifted.installedEvidence, [installed]);
  assert.equal(drifted.installed, 'stale');
  assert.equal(current.installed, 'fixture-installed');
  assert.equal(current.configured, 'different-version');
  assert.equal(current.configVersion, 'toy-v1');
  assert.equal(drifted.invocation, 'not-tested');
  assert.equal(current.invocation, 'not-tested');
  assert.equal(drifted.required[0].status, 'missing-required');
  assert.equal(drifted.optional[0].status, 'absent-optional');
  assert.deepEqual(report.claims, [
    { surface: 'cli', evidence: [cli], status: 'modeled-official-evidence-only' },
    { surface: 'hosted-app', evidence: [hosted], status: 'advice-only-unverified' },
    { surface: 'api', evidence: [], status: 'unverified' },
  ]);
  assert.deepEqual(report.conflictingClaims, [['cli-excerpt', 'web-advice']]);
  assert.equal(report.changes, 'none');
  assert.equal(report.hostOperation, 'not-run');
  assert.equal(JSON.stringify(host), before);
});

test('modeled keyboard fix is open without a current route-specific retest and statement stays scoped', () => {
  const revision = 'toy-r2';
  const issue = { id: 'keyboard-1', owner: 'Guide Steward', route: 'quickstart', fixRevision: revision };
  const oldFailure = { id: 'old-fail', issueId: issue.id, route: issue.route, revision: 'toy-r1', method: 'keyboard',
    result: 'fail', evidence: 'modeled' };
  const tested = { id: 'standard-pass', route: 'standard', revision, method: 'keyboard', result: 'pass', evidence: 'modeled' };
  const stalePass = { ...oldFailure, id: 'old-pass', result: 'pass', retest: true };
  const input = { revision, routes: ['standard', 'quickstart', 'offline'], issue };
  const open = reviewAccessibility({ ...input, checks: [oldFailure, stalePass, tested] });
  assert.equal(open.scope, 'limited');
  assert.deepEqual(open.coverage, [{ route: 'standard', checks: ['standard-pass'], result: 'fixture-pass' },
    { route: 'quickstart', checks: [], result: 'not-tested' }, { route: 'offline', checks: [], result: 'not-tested' }]);
  assert.deepEqual(open.issue, { id: issue.id, owner: issue.owner, route: issue.route, status: 'open', retest: null });
  const retest = { ...stalePass, id: 'current-keyboard-retest', revision };
  const unrelated = { ...retest, issueId: 'other-issue' };
  assert.equal(reviewAccessibility({ ...input, checks: [tested, unrelated] }).issue.status, 'open');
  assert.equal(reviewAccessibility({ ...input, checks: [tested, { ...retest, method: 'pointer' }] }).issue.status, 'open');
  const closed = reviewAccessibility({ ...input, checks: [oldFailure, tested, retest] });
  assert.equal(closed.issue.status, 'closed-in-fixture');
  assert.equal(closed.issue.retest, retest.id);
  assert.equal(closed.scope, 'limited');
  assert.equal(closed.publication, 'not-run');
});
