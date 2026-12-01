import { checkLocalRecoveryWaiverEvidence } from './check-local-recovery-waiver-evidence.mjs';
import { digest, reviewRolloutFixture } from './check-dependency-lock-rollout-and-dispatch-guards.mjs';

const present = value => typeof value === 'string' && value.trim().length > 0;

export function reviewRecovery(recoveryBytes, rollout) {
  const baseline = checkLocalRecoveryWaiverEvidence(recoveryBytes);
  if (rollout.optIn !== true) return { status: 'not-opted-in' };
  if (rollout.probe?.candidateSha256 !== baseline.candidate.sha256 ||
      !Number.isSafeInteger(rollout.probe.failures) || !Number.isSafeInteger(rollout.probe.attempts) ||
      rollout.probe.failures < 0 || rollout.probe.attempts < 1 || rollout.probe.failures > rollout.probe.attempts ||
      !Number.isFinite(rollout.maxFailureRate) || rollout.maxFailureRate < 0 || rollout.maxFailureRate > 1) {
    throw new Error('Invalid candidate-bound install probe');
  }
  const { failures, attempts } = rollout.probe;
  const result = reviewRolloutFixture({ ...rollout,
    metrics: [{ id: 'install-failure-rate', observed: failures / attempts, maximum: rollout.maxFailureRate }],
    rollbackPassed: false, recovery: baseline.recovery,
  });
  const handoff = rollout.workstreams.map(({ id, owner, signoff }) => ({ id, owner: owner ?? null,
    status: present(owner) && signoff?.candidateSha256 === baseline.candidate.sha256 && present(signoff.id) ?
      'modeled-signoff' : 'open', evidence: signoff?.id ?? null }));
  const hasSupportOwner = handoff.some(row => row.id === 'support' && present(row.owner));
  return { ...result, candidate: baseline.candidate, checksum: 'fixture-verified', evidence: 'synthetic', handoff, probe: rollout.probe,
    blockers: [...result.blockers, ...baseline.blockers, ...(!hasSupportOwner ? ['support-owner-missing'] : []),
      ...(rollout.probe.status !== 'pass' ? ['install-smoke-not-passing'] : [])],
    stabilization: result.criteria[0].passed ? 'within-fixture-threshold' : 'halt-threshold-breached',
    readiness: 'held', promotion: 'held', recoveryRehearsal: 'not-rehearsed',
    correctiveFollowUp: 'awaiting-new-reviewed-artifact', releaseAuthorization: 'none' };
}

function readPinned(bytes, pin, label) {
  if (!Buffer.isBuffer(bytes) || digest(bytes) !== pin) throw new Error(`${label} pin mismatch`);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export function reviewReleaseNotes({ rangeBytes, rangeSha256, draft }) {
  const { from, to, entries } = readPinned(rangeBytes, rangeSha256, 'Range');
  if (!present(from) || !present(to) || from === to || !Array.isArray(entries) ||
      entries.some(row => !present(row?.id)) || new Set(entries.map(row => row.id)).size !== entries.length) {
    throw new Error('Invalid range inventory');
  }
  const byId = new Map(entries.map(row => [row.id, row]));
  const eligible = new Set(['breaking', 'feature', 'fix']);
  const reversals = entries.filter(row => row.kind === 'revert');
  const reverted = new Set();
  for (const row of reversals) {
    if (eligible.has(byId.get(row.reverts)?.kind) && reversals.filter(r => r.reverts === row.reverts).length === 1 &&
        entries.indexOf(byId.get(row.reverts)) < entries.indexOf(row)) {
      reverted.add(row.reverts);
      reverted.add(row.id);
    }
  }
  const link = commit => ({ from, to, commit, rangeSha256 });
  const shipped = entries.filter(row => eligible.has(row.kind) && !reverted.has(row.id));
  const ambiguous = entries.filter(row => !eligible.has(row.kind) && !reverted.has(row.id)).map(row => link(row.id));
  const excluded = draft.map(row => ({ evidence: link(row.commit), reason: !byId.has(row.commit) ?
    'not-in-pinned-range' : reverted.has(row.commit) ? 'revert-pair' : null })).filter(row => row.reason);
  const breaking = shipped.filter(row => row.kind === 'breaking');
  const notes = shipped.map(row => ({ summary: row.summary, evidence: link(row.id), kind: row.kind }));
  return { from, to, rangeSha256, excluded, omittedRevertPair: [...reverted], ambiguous, notes,
    migrationRequired: breaking.filter(row => !draft.some(note => note.commit === row.id && present(note.migration)))
      .map(row => ({ evidence: link(row.id), changed: row.changed })),
    bump: breaking.length ? 'major' : shipped.some(row => row.kind === 'feature') ? 'minor' : shipped.length ? 'patch' : null,
    ambiguousDisposition: ambiguous.length ? 'needs-review' : 'none', publication: 'not-run' };
}

// A disposable Map of fixture file bytes, not a filesystem adapter. Only replacements
// of already-managed flat names are modeled; the normal installer remains unchanged.
export function refreshBundle({ project, selectedProject, bundle, previous, next, fixtureApproval }) {
  const blocked = (reason, file = null) => ({ status: 'blocked', reason, file, writes: 0, hostActivation: 'not-run' });
  if (!present(selectedProject) || project.id !== selectedProject) return blocked('project-not-selected');
  const old = readPinned(previous.bytes, previous.pin, 'Previous manifest');
  const fresh = readPinned(next.bytes, next.pin, 'Next manifest');
  const valid = manifest => present(manifest.version) && Array.isArray(manifest.files) && manifest.files.length > 0 &&
    manifest.files.every(file => typeof file?.name === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(file.name) &&
      /^[a-f0-9]{64}$/.test(file.sha256)) && new Set(manifest.files.map(file => file.name)).size === manifest.files.length;
  if (!valid(old) || !valid(fresh) || old.version === fresh.version || old.files.length !== fresh.files.length ||
      !fresh.files.every(row => old.files.some(file => file.name === row.name))) return blocked('unsupported-manifest-change');
  if (project.version !== old.version) return blocked('installed-version-mismatch');
  const staged = new Map();
  for (const { name, sha256 } of old.files) {
    const installed = project.files.get(name);
    if (!Buffer.isBuffer(installed) || digest(installed) !== sha256) return blocked('managed-digest-mismatch', name);
  }
  for (const { name, sha256 } of fresh.files) {
    const source = bundle.get(name);
    if (!Buffer.isBuffer(source) || digest(source) !== sha256) return blocked('bundle-digest-mismatch', name);
    staged.set(name, Buffer.from(source));
  }
  const files = old.files.map(({ name, sha256 }) => ({ name, previousSha256: sha256, nextSha256: digest(staged.get(name)) }));
  const summary = { previousVersion: old.version, nextVersion: fresh.version, files, hostActivation: 'not-run' };
  if (!fixtureApproval) return { ...summary, status: 'preview', writes: 0 };
  if (fixtureApproval.action !== 'fixture-refresh' || fixtureApproval.project !== selectedProject ||
      fixtureApproval.from !== previous.pin || fixtureApproval.to !== next.pin) return blocked('fixture-approval-mismatch');
  for (const [name, bytes] of staged) project.files.set(name, bytes);
  project.version = fresh.version;
  const verified = fresh.files.every(({ name, sha256 }) => digest(project.files.get(name)) === sha256);
  return { ...summary, status: verified ? 'fixture-refreshed' : 'fixture-verification-failed', verified,
    writes: staged.size, authority: 'fixture-only' };
}

export function reviewHosts(hosts, sources) {
  return {
    rows: hosts.map(host => {
      const scoped = row => row?.host === host.id && row.packageVersion === host.packageVersion;
      const current = row => scoped(row) && row.hostVersion === host.hostVersion && present(row.id);
      const installed = host.installed.filter(scoped);
      return { host: host.id, packageVersion: host.packageVersion, hostVersion: host.hostVersion,
        staticValidation: host.staticValidation.filter(scoped), installedEvidence: installed,
        installed: installed.some(current) ? 'fixture-installed' : installed.length ? 'stale' : 'not-tested',
        configured: host.configVersion == null ? 'not-observed' : host.configVersion === host.packageVersion ?
          'fixture-matched' : 'different-version', configVersion: host.configVersion ?? null,
        invocation: current(host.invocation) && ['pass', 'fail'].includes(host.invocation.result) ?
          `fixture-${host.invocation.result}` : 'not-tested',
        required: host.required.map(row => ({ ...row, status: row.present === false ? 'missing-required' :
          row.present === true ? 'fixture-present' : 'unverified' })),
        optional: host.optional.map(row => ({ ...row, status: row.present === false ? 'absent-optional' :
          row.present === true ? 'fixture-present' : 'unverified' })),
      };
    }),
    claims: ['cli', 'hosted-app', 'api'].map(surface => {
      const evidence = sources.filter(row => row.surface === surface && present(row.id) && present(row.date));
      return { surface, evidence, status: evidence.some(row => row.provenance === 'fictional-official-excerpt') ?
        'modeled-official-evidence-only' : evidence.length ? 'advice-only-unverified' : 'unverified' };
    }),
    conflictingClaims: sources.filter(row => row.disagreesWith && sources.some(other => other.id === row.disagreesWith))
      .map(row => [row.disagreesWith, row.id]), changes: 'none', hostOperation: 'not-run',
  };
}

export function reviewAccessibility({ revision, routes, checks, issue }) {
  const matching = check => check.revision === revision && check.method === 'keyboard' && present(check.id) &&
    check.evidence === 'modeled' && ['pass', 'fail'].includes(check.result);
  const coverage = routes.map(route => {
    const evidence = checks.filter(check => check.route === route && matching(check));
    return { route, checks: evidence.map(check => check.id), result: evidence.some(check => check.result === 'fail') ?
      'fixture-fail' : evidence.length ? 'fixture-pass' : 'not-tested' };
  });
  const retest = checks.find(check => matching(check) && check.route === issue.route && check.issueId === issue.id &&
    issue.fixRevision === revision && check.result === 'pass' && check.retest === true);
  const closed = present(issue.owner) && retest && coverage.some(row => row.route === issue.route && row.result === 'fixture-pass');
  return { revision, coverage, scope: coverage.length && coverage.every(row => row.result === 'fixture-pass') ?
    'modeled-keyboard-scope-only' : 'limited', issue: { id: issue.id, owner: issue.owner ?? null, route: issue.route,
    status: closed ? 'closed-in-fixture' : 'open', retest: closed ? retest.id : null }, publication: 'not-run' };
}
