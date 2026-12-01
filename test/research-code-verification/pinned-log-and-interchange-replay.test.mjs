import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../../skills/research-code-verification/scripts/check-pinned-log-and-interchange-replay.mjs';
import { fragmentTwo } from '../../skills/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.mjs';
import { evaluate } from '../../skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs';

const report = replay();

test('coverage stays bound to the exact action, build and target environment', () => {
  const keyboard = evaluate('keyboard-and-dialog');
  assert.deepEqual(keyboard.rows.map(row => [row.status, row.buildSha256]), [
    ['passed', keyboard.buildSha256], ['unsupported', keyboard.buildSha256],
  ]);
  assert.match(keyboard.buildSha256, /^[a-f0-9]{64}$/);
  assert.equal(keyboard.rows[0].action, 'Tab → Enter');
  assert.equal(keyboard.rows[0].assertion.observed, 1);
  assert.equal(keyboard.rows[1].blockedStep, 'Open host file chooser');
  assert.equal(keyboard.rows[1].action, undefined);
  assert.equal(keyboard.complete, false);
  const broken = evaluate('broken-enter');
  assert.equal(broken.state.status, 'passed');
  assert.equal(broken.rows[0].status, 'failed');
  assert.deepEqual(broken.rows[0].assertion, { expected: 1, observed: 0 });
  assert.equal(broken.complete, false);
  const matrix = evaluate('coverage-matrix');
  assert.deepEqual(matrix.rows.map(row => row.status), ['passed', 'failed', 'unsupported', 'not-run', 'not-run', 'not-run']);
  assert.equal(matrix.rows[4].ignored[0].reason, 'stale-build');
  assert.equal(matrix.rows[5].ignored[0].reason, 'wrong-runtime');
  assert.equal(matrix.complete, false);
  const recovery = evaluate('recovery-builds');
  assert.notEqual(recovery.first.buildSha256, recovery.second.buildSha256);
  assert.equal(recovery.first.complete, true);
  assert.equal(recovery.second.complete, false);
  assert.equal(recovery.second.rows[0].status, 'not-run');
  assert.equal(recovery.second.rows[0].ignored[0].buildSha256, recovery.first.buildSha256);
  const { verification } = fragmentTwo();
  assert.deepEqual(verification.recovery.rows.map(({ environment, scope, permission, status }) =>
    [environment, scope, permission, status]), [['A', 'recorded', 'permitted', 'passed'], ['B', 'recorded', 'denied', 'blocked']]);
  assert.equal(verification.recovery.verdict, 'not-cleared');
});

test('an identity-matched log is not an inspected export or a native runtime receipt', () => {
  const log = evaluate('run-log');
  assert.equal(log.log.status, 'verified-bytes');
  assert.equal(log.runtime.nativeExecution, 'not-run');
  assert.equal(log.runtime.exitCode, null);
  assert.equal(log.graph.status, 'unverified-missing');
  assert.equal(log.ready, false);
  assert.deepEqual(log.blockers, ['native-runtime', 'graph-export']);
  const stale = evaluate('stale-run-log');
  assert.equal(stale.log.status, 'rejected-stale-bytes');
  assert.equal(stale.graph.status, 'rejected-stale-bytes');
  assert.equal(stale.warning, null);
  assert.equal(stale.continuation, null);
});

test('log search is bounded, run-specific and resumes from a verified UTF-8 byte offset', () => {
  const { warning, continuation, stale, invalidOffset } = report.log;
  assert.deepEqual(warning.context, ['Run B – entrée', 'WARNING export pending', 'NOTE recap']);
  assert.deepEqual(warning.match, { line: 2, offset: 18, text: 'WARNING export pending' });
  assert.deepEqual(warning.next, { run: 'desk-B', digest: warning.next.digest, offset: 41 });
  assert.match(warning.next.digest, /^[a-f0-9]{64}$/);
  assert.deepEqual(continuation.match, { line: 4, offset: 52, text: 'CONTINUE export' });
  assert.deepEqual(continuation.context, ['NOTE recap', 'CONTINUE export']);
  assert.deepEqual(stale, { status: 'rejected-stale-or-unpinned', run: 'desk-B', match: null, next: null });
  assert.equal(invalidOffset.status, 'invalid-offset');
});

test('render a readable diagnostic without copying or certifying redaction', () => {
  assert.equal(report.diagnostic.preview, 'Stage [U+001B][31mWARN[U+001B][0m\n[REDACTED][U+0008][U+202E]');
  assert.doesNotMatch(report.diagnostic.preview.replaceAll('\n', ''), /[\p{C}\p{Zl}\p{Zp}]/u);
  assert.doesNotMatch(report.diagnostic.preview, /DUMMY_SECRET|EXAMPLE-ONLY/u);
  assert.match(report.diagnostic.review, /manual review required/u);
  assert.equal(report.diagnostic.clipboard, 'not accessed');
});

test('preflight distinguishes stale, unexecuted and missing outputs before render', () => {
  const { notebook } = fragmentTwo();
  assert.equal(notebook.render, 'not-performed');
  assert.deepEqual(notebook.observations.map(row => row.status),
    ['stale-frozen-output', 'unexecuted', 'missing-expected-output', 'present']);
  assert.notEqual(notebook.observations[0].cacheSha256, notebook.observations[0].sourceSha256);
  assert.equal(notebook.observations[3].hasOutput, true);
});

test('bin boundary delta does not impute the untracked helper baseline', () => {
  const { before, after, delta, helper } = report.counts;
  assert.deepEqual([before.revision, after.revision, before.count, after.count, delta], ['bins-v1', 'bins-v2', 1, 2, 1]);
  assert.equal(helper.prior, null);
  assert.equal(helper.delta, null);
  assert.equal(helper.status, 'unknown-no-comparable-prior-output');
});

test('interchange keeps shape, axes and sentinel position; quartet topology is distinct from lengths', () => {
  assert.deepEqual(report.matrix.roundTrip.dimensions, [2, 3]);
  assert.deepEqual(report.matrix.roundTrip.missingAt, [[0, 1]]);
  assert.equal(report.matrix.roundTrip.passed, true);
  assert.deepEqual(report.matrix.transposed.dimensions, [3, 2]);
  assert.deepEqual(report.matrix.transposed.missingAt, [[1, 0]]);
  assert.deepEqual(report.matrix.transposed.checks, { shape: false, axes: false, missing: false, positionedValues: false });
  assert.equal(report.matrix.transposed.passed, false);
  assert.deepEqual(report.tree.roundTrip, { sameTips: true, sameSplit: true, lengthChangesOnSharedEdges: [] });
  assert.deepEqual(report.tree.changedLength, { sameTips: true, sameSplit: true,
    lengthChangesOnSharedEdges: [{ edge: 'split:Asterlet,Birchlet|Cloverlet,Daisylet', before: 5, after: 6 }] });
  assert.deepEqual(report.tree.changedSplit, { sameTips: true, sameSplit: false, lengthChangesOnSharedEdges: [] });
});

test('compatibility and partition checks do not inherit success from component receipts', () => {
  assert.deepEqual(report.coupled.mixed, { code: 'code-v2', schema: 'schema-v1', check: 'declared-compatible-pair',
    compatible: false, decision: 'hold-pair', publication: 'not-attempted' });
  assert.equal(report.coupled.good.compatible, true);
  assert.equal(report.coupled.good.publication, 'not-attempted');
  assert.equal(report.partition.mixed.recordedFixtureReceipt, 'success');
  assert.equal(report.partition.mixed.headerSampling.matches, false);
  assert.deepEqual(report.partition.mixed.sharedParticleIds, ['p2']);
  assert.equal(report.partition.mixed.accepted, false);
  assert.equal(report.partition.clean.accepted, true);
});

test('reconcile dated assumptions to runner configuration and result diagnostics', () => {
  const { specRevision, frozenDate, runnerRevision, ties, uncertainty } = report.assumptions;
  assert.deepEqual([specRevision, frozenDate, runnerRevision], ['spec-1', '2000-01-01', 'runner-2']);
  assert.deepEqual(ties.expected, ['item-A', 'item-B']);
  assert.deepEqual(ties.observed, ['item-A']);
  assert.deepEqual(ties.missing, ['item-B']);
  assert.equal(ties.status, 'discrepant');
  assert.deepEqual(uncertainty.expected, ['clustered', 'classroom']);
  assert.deepEqual(uncertainty.configured, ['unclustered', null]);
  assert.deepEqual(uncertainty.observed, uncertainty.configured);
  assert.equal(uncertainty.diagnosticRevision, runnerRevision);
  assert.equal(uncertainty.diagnosticMatchesConfig, true);
  assert.equal(uncertainty.implementation, 'fixture:runner/estimator');
  assert.equal(uncertainty.diagnosticLocator, 'fixture:result/variance-mode');
  assert.equal(uncertainty.status, 'discrepant');
  assert.equal(uncertainty.inference, 'withheld');
});
