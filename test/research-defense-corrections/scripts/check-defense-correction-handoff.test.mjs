import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-defense-corrections/', import.meta.url);
const fixtureBytes = readFileSync(new URL('assets/synthetic-stale-recheck.json', bundle));
const script = fileURLToPath(new URL('scripts/check-defense-correction-handoff.mjs', bundle));
const novel = () => JSON.parse(fixtureBytes);
const sha = value => createHash('sha256').update(value).digest('hex');

function run(input) {
  const result = spawnSync(process.execPath, [script], {
    input: typeof input === 'string' || Buffer.isBuffer(input) ? input : JSON.stringify(input),
    encoding: 'utf8', timeout: 10000, maxBuffer: 65536, windowsHide: true,
  });
  if (result.error) throw result.error;
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, error: result.stderr };
}

function bindings(row) {
  const { id, text, owner, locator, ruleId } = row.request;
  return { requestSha256: sha(JSON.stringify([id, text, owner, locator, ruleId, sha(row.priorEvidence)])),
    thesisSha256: sha(row.thesis), evidenceSha256: sha(row.evidence) };
}

function refreshRecheck(row) {
  row.recheck = { ...bindings(row), status: 'checked' };
}

function refreshDecision(row) {
  row.decision = { ...bindings(row), ruleId: row.request.ruleId, outcome: 'accepted' };
}

function expectOpen(result, issues) {
  assert.equal(result.status, 1, result.error);
  assert.equal(result.report?.status, 'open', result.error);
  assert.deepEqual(result.report.issues, issues);
}

test('fresh source values alone cannot close the seeded stale request; both records must catch up', () => {
  const stale = run(fixtureBytes);
  expectOpen(stale, ['recheck-stale', 'decision-stale']);
  const row = novel();
  assert.deepEqual(stale.report.request, row.request);
  assert.equal(stale.report.requestSha256, row.recheck.requestSha256, 'the stale record is for this exact request');
  assert.equal(stale.report.recheckOwner, row.request.owner);
  assert.equal(stale.report.inputSha256, sha(fixtureBytes));
  assert.equal(stale.report.evidenceCheck.status, 'declared-values-match');
  assert.equal(stale.report.evidenceCheck.resultsSha256, sha(row.evidence));
  assert.equal(stale.report.evidenceCheck.manuscriptSha256, sha(row.thesis));

  refreshDecision(row);
  expectOpen(run(row), ['recheck-stale']);
  row.decision = novel().decision;
  refreshRecheck(row);
  expectOpen(run(row), ['decision-stale']);
  refreshDecision(row);
  const closed = run(row);
  assert.equal(closed.status, 0, closed.error);
  assert.equal(closed.report.status, 'declared-closed');
  assert.equal(closed.report.request.id, stale.report.request.id);
  assert.equal(closed.report.requestSha256, stale.report.requestSha256);
  assert.equal(closed.report.recheckOwner, null);
  assert.deepEqual(closed.report.issues, []);
  assert.match(closed.report.limits, /degree sign-off/);
});

test('neither a matching declaration on old evidence nor a current declaration on conflicting values closes', () => {
  const row = novel();
  row.evidence = row.priorEvidence;
  row.thesis = row.thesis.replace(': 7', ': 6');
  refreshRecheck(row);
  refreshDecision(row);
  expectOpen(run(row), ['evidence-not-new']);

  row.evidence = 'Synthetic retained samples: 8\n';
  refreshRecheck(row);
  refreshDecision(row);
  const mismatch = run(row);
  expectOpen(mismatch, ['evidence-value-mismatch']);
  assert.deepEqual(mismatch.report.evidenceCheck.findings[0].issues, ['displayValue']);

  row.evidence = row.recheck = row.decision = null;
  expectOpen(run(row), ['evidence-missing', 'recheck-missing', 'decision-missing']);
});

test('reused or inapplicable declarations cannot close the request', () => {
  const row = novel();
  refreshRecheck(row);
  refreshDecision(row);
  row.recheck.evidenceSha256 = sha(row.priorEvidence);
  expectOpen(run(row), ['recheck-stale']);
  refreshRecheck(row);
  row.recheck.status = 'failed';
  expectOpen(run(row), ['recheck-not-passed']);
  refreshRecheck(row);

  for (const [field, value, issue] of [
    ['requestSha256', sha('another request'), 'decision-stale'],
    ['thesisSha256', novel().decision.thesisSha256, 'decision-stale'],
    ['evidenceSha256', sha(row.priorEvidence), 'decision-stale'],
    ['ruleId', 'demo-other-rule', 'decision-rule-mismatch'],
    ['outcome', 'rejected', 'decision-not-accepted'],
  ]) {
    row.decision[field] = value;
    expectOpen(run(row), [issue]);
    refreshDecision(row);
  }
  row.request.text += ' Include a second count.';
  expectOpen(run(row), ['recheck-stale', 'decision-stale']);
});

test('rejects duplicate decoded decision keys and refuses an oversized worklist', () => {
  const row = novel();
  refreshRecheck(row);
  refreshDecision(row);
  const good = JSON.stringify(row);
  const duplicated = good.replace('"outcome":"accepted"', String.raw`"outcome":"rejected","outcome":"accepted"`);
  for (const [input, message] of [[duplicated, /Duplicate JSON object key/], [good.padEnd(65537), /exceeds 64 KiB/]]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.report, null);
    assert.match(result.error, message);
  }
});
