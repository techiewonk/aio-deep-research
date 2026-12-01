import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { evaluate } from '../../../skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const brokenBuild = hash('{"fixture":"fictional-note-import","enters":false}');
const workingBuild = hash('{"fixture":"fictional-note-import","enters":true}');

test('fragment 1 original: a direct state check passes but the driven Enter journey fails', () => {
  const { state, rows, complete } = evaluate('broken-enter');
  assert.deepEqual(state, { scope: 'direct-state', expected: 1, observed: 1, status: 'passed' });
  assert.deepEqual(rows, [{ id: 'import', buildSha256: brokenBuild, runtime: 'node-fixture', ignored: [],
    action: 'Enter', before: 0, assertion: { expected: 1, observed: 0 }, status: 'failed' }]);
  assert.equal(complete, false);
});

test('fragment 1 original: screenshot-only evidence and an unexplained skip are not verified', () => {
  const { rows, complete } = evaluate('screenshot-and-skip');
  assert.deepEqual(rows.map(({ id, status, reason }) => [id, status, reason]), [
    ['image', 'unverified', 'missing-observed-assertion'], ['skip', 'unverified', 'missing-disposition-reason'],
  ]);
  assert.equal(rows[0].screenshot, 'fictional-screen.png');
  assert.equal(rows[1].disposition, 'not-run');
  assert.equal(complete, false);
});

test('fragment 1 original: coverage follows declared IDs and refuses stale or wrong-runtime receipts', () => {
  const { buildSha256, rows, complete } = evaluate('coverage-matrix');
  assert.equal(buildSha256, brokenBuild);
  assert.deepEqual(rows.map(({ id, status }) => [id, status]), [
    ['reset', 'passed'], ['enter', 'failed'], ['native', 'unsupported'], ['absent', 'not-run'],
    ['old', 'not-run'], ['other-runtime', 'not-run'],
  ]);
  assert.deepEqual(rows[0].assertion, { expected: 0, observed: 0 });
  assert.equal(rows[3].reason, 'no-current-receipt');
  assert.deepEqual(rows[4].ignored, [{ buildSha256: workingBuild, runtime: 'node-fixture', reason: 'stale-build' }]);
  assert.deepEqual(rows[5].ignored, [{ buildSha256: brokenBuild, runtime: 'other-fixture', reason: 'wrong-runtime' }]);
  assert.equal(complete, false);
});

test('fragment 1 original: import recovery credit does not carry to the unrun candidate', () => {
  const { first, second } = evaluate('recovery-builds');
  assert.equal(first.buildSha256, workingBuild);
  assert.equal(second.buildSha256, brokenBuild);
  assert.equal(first.rows[0].before, 0);
  assert.deepEqual(first.rows[0].assertion, { expected: 1, observed: 1 });
  assert.equal(first.rows[0].status, 'passed');
  assert.equal(first.complete, true);
  assert.equal(second.rows[0].status, 'not-run');
  assert.equal(second.rows[0].reason, 'Recovery not driven on this build');
  assert.deepEqual(second.rows[0].ignored, [{ buildSha256: workingBuild, runtime: 'node-fixture', reason: 'stale-build' }]);
  assert.equal(second.complete, false);
});

test('fragment 1 consolidated: passing state does not rescue a failed journey and missing evidence does not clear coverage', () => {
  const broken = evaluate('broken-enter');
  const matrix = evaluate('coverage-matrix');
  assert.equal(broken.state.status, 'passed');
  assert.equal(broken.rows[0].status, 'failed');
  assert.equal(matrix.rows.find(row => row.id === 'native').status, 'unsupported');
  assert.equal(matrix.rows.find(row => row.id === 'absent').status, 'not-run');
  assert.equal(matrix.rows.find(row => row.id === 'old').status, 'not-run');
  assert.equal(broken.complete || matrix.complete, false);
});

test('fragment 2 original: local keyboard action, candidate identity and blocked host step stay separate', () => {
  const { rows, complete } = evaluate('keyboard-and-dialog');
  assert.deepEqual(rows[0], { id: 'keyboard-import', buildSha256: workingBuild, runtime: 'node-fixture', ignored: [],
    action: 'Tab → Enter', before: 0, assertion: { expected: 1, observed: 1 }, status: 'passed' });
  assert.deepEqual(rows[1], { id: 'choose-file', buildSha256: workingBuild, runtime: 'native-host', ignored: [],
    status: 'unsupported', reason: 'Native host dialog unavailable in Node replay', blockedStep: 'Open host file chooser' });
  assert.equal(complete, false);
});

test('fragment 2 original: a receipt for one of two declared journeys cannot close coverage', () => {
  const report = evaluate('missing-receipt');
  assert.deepEqual(report.rows.map(({ id, status }) => [id, status]), [['import', 'passed'], ['confirm', 'not-run']]);
  assert.equal(report.rows[1].reason, 'no-current-receipt');
  assert.equal(report.complete, false);
});

test('fragment 2 consolidated: state pass does not rescue Enter, nor do unsupported, unrun or stale cases clear coverage', () => {
  const broken = evaluate('broken-enter');
  const keyboard = evaluate('keyboard-and-dialog');
  const missing = evaluate('missing-receipt');
  const recovery = evaluate('recovery-builds');
  assert.equal(broken.state.status, 'passed');
  assert.equal(broken.rows[0].status, 'failed');
  assert.equal(keyboard.rows[1].status, 'unsupported');
  assert.equal(missing.rows[1].status, 'not-run');
  assert.equal(recovery.second.rows[0].ignored[0].reason, 'stale-build');
  assert.equal(recovery.second.rows[0].status, 'not-run');
  assert.deepEqual([broken, keyboard, missing, recovery.second].map(report => report.complete), [false, false, false, false]);
});

const pathAnchors = report => report.path.map(({ file, symbol, line }) => [file, symbol, line]);

test('fragment 2 original: move the metric and regenerate the byte-anchored source path', () => {
  const { old, current } = evaluate('reading-map');
  assert.deepEqual(pathAnchors(old), [['run.mjs', 'run', 2], ['metric.mjs', 'metric', 1]]);
  assert.deepEqual(pathAnchors(current), [['run.mjs', 'run', 2], ['summary.mjs', 'summary', 2], ['measure.mjs', 'metric', 1]]);
  assert.notEqual(old.path[0].sourceSha256, current.path[0].sourceSha256);
  assert.equal(current.path[2].sourceSha256, hash('export function metric(x) { return x + 1; }\n'));
  assert.equal(old.path[1].sourceSha256, current.path[2].sourceSha256);
  assert.equal(old.status, 'stale');
  assert.deepEqual(current.unresolved, [{ file: 'run.mjs', line: 3, expression: 'import(name)', status: 'unresolved' }]);
});

test('fragment 2 consolidated: the current static path does not inherit the old revision or guess the dynamic target', () => {
  const { old, current } = evaluate('reading-map');
  assert.notEqual(old.revisionSha256, current.revisionSha256);
  assert.equal(old.status, 'stale');
  assert.deepEqual(current.path.map(step => step.file), ['run.mjs', 'summary.mjs', 'measure.mjs']);
  assert.equal(current.unresolved[0].status, 'unresolved');
});

test('fragment 2 original: naming an executable and verifying log bytes cannot verify an absent graph', () => {
  const { runtime, log, graph, blockers, ready } = evaluate('run-log');
  assert.deepEqual(runtime, { namedExecutable: 'Stata', nativeExecution: 'not-run', exitCode: null,
    observedExecution: 'Node evidence-only replay of a fictional fixture' });
  assert.equal(log.status, 'verified-bytes');
  assert.equal(graph.status, 'unverified-missing');
  assert.equal(graph.sha256, null);
  assert.deepEqual(blockers, ['native-runtime', 'graph-export']);
  assert.equal(ready, false);
});

test('fragment 2 consolidated: the pinned warning and continuation survive review but not stale-byte substitution', () => {
  const { log, graph, warning, continuation, ready } = evaluate('run-log');
  assert.equal(log.sha256, hash('SYNTHETIC FIXTURE\nWARNING [GRAPH_PENDING] Required graph export was not checked\nNOTE Optional theme unchanged\nCONTINUE [export-graph]\n'));
  assert.deepEqual(warning, { line: 2, text: 'WARNING [GRAPH_PENDING] Required graph export was not checked' });
  assert.deepEqual(continuation, { line: 4, text: 'CONTINUE [export-graph]' });
  assert.equal(graph.status, 'unverified-missing');
  assert.equal(ready, false);
  const stale = evaluate('stale-run-log');
  assert.equal(stale.log.expectedSha256, log.sha256);
  assert.notEqual(stale.log.sha256, log.sha256);
  assert.equal(stale.log.status, 'rejected-stale-bytes');
  assert.equal(stale.graph.status, 'rejected-stale-bytes');
  assert.equal(stale.graph.sha256, hash(''));
  assert.equal(stale.warning, null);
  assert.equal(stale.continuation, null);
  assert.equal(stale.ready, false);
});
