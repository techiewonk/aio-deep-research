import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = path => new URL(`../../../skills/${path}`, import.meta.url);
const fixture = JSON.parse(readFileSync(skill('research-protocol-review/assets/synthetic-timing-review.json'), 'utf8'));
const numbers = skill('research-claim-audit/scripts/check-reported-values.mjs');
const revisions = skill('research-revision-verification/scripts/check-revision-review.mjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => ({ schemaVersion: 1, kind, ...fields });

function run(script, args = [], input) {
  const result = spawnSync(process.execPath, [fileURLToPath(script), ...args], { input, encoding: 'utf8', timeout: 10_000 });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

// Extract only the one timing rule in this synthetic text format, not arbitrary protocols.
function timing(text) {
  const rules = text.split('\n').filter(line => line.startsWith('Timing rule:'));
  assert.equal(rules.length, 1);
  const match = /^Timing rule: (\d+) (s|ms) per label$/.exec(rules[0]);
  assert.ok(match, 'fixture timing rule must contain a value and a supported unit');
  return { displayValue: match[1], unit: match[2], denominator: 1 };
}

const metricId = 'time-per-label';
const occurrenceId = 'protocol-timing-rule';
const locator = 'Timing rule';
const priorSha256 = sha(fixture.protocolV1);
const analysisPlanSha256 = sha(fixture.analysisPlanV1);
const expected = timing(fixture.analysisPlanV1);

function compare(candidate) {
  return run(numbers, [], JSON.stringify(record('reported-values-worklist', {
    // The shared checker's manuscript/results slots represent the protocol/analysis plan here.
    manuscriptSha256: sha(candidate), resultsSha256: analysisPlanSha256,
    expected: [{ metricId, ...expected, requiredIn: ['prose'] }],
    observed: [{ id: occurrenceId, metricId, location: 'prose', locator, ...timing(candidate) }],
  })));
}

function reviewFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-protocol-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prior = compare(fixture.protocolV1);
  assert.equal(prior.status, 1, prior.stderr);
  assert.equal(prior.report.status, 'discrepancies-recorded');
  assert.equal(prior.report.manuscriptSha256, priorSha256);
  assert.equal(prior.report.resultsSha256, analysisPlanSha256);
  assert.deepEqual(prior.report.findings, [{ occurrenceId, metricId, location: 'prose', issues: ['unit'] }]);

  // Preserve the original finding and criterion; neither is regenerated from v2.
  const anchor = { priorSha256, analysisPlanSha256, locator };
  const finding = { ...anchor, id: occurrenceId, owner: fixture.authorId, expected, observed: timing(fixture.protocolV1),
    receipt: prior.report };
  const criterion = { ...anchor, findingId: finding.id, expected,
    requirement: 'The candidate Timing rule must match the analysis plan value, unit and denominator.' };
  const required = { id: finding.id, level: 'required', findingSha256: sha(JSON.stringify(finding)),
    closureCriterionSha256: sha(JSON.stringify(criterion)) };
  const base = record('revision-review-worklist', {
    priorSha256, candidateSha256: sha(fixture.protocolV2), authorIds: [fixture.authorId], findings: [required], reviews: [],
  });
  assert.notEqual(base.priorSha256, base.candidateSha256);

  const corrected = compare(fixture.protocolV2);
  assert.equal(corrected.status, 0, corrected.stderr);
  assert.equal(corrected.report.manuscriptSha256, base.candidateSha256);
  assert.equal(corrected.report.resultsSha256, criterion.analysisPlanSha256);
  const closure = { id: required.id, reviewerId: fixture.reviewerId, candidateSha256: base.candidateSha256,
    findingSha256: required.findingSha256, closureCriterionSha256: required.closureCriterionSha256,
    verdict: 'closed', evidenceSha256: sha(JSON.stringify(corrected.report)) };

  const artifact = join(dir, 'protocol.txt');
  const worklist = join(dir, 'review.json');
  const check = (reviews, candidate = fixture.protocolV2, edit = bytes => bytes) => {
    writeFileSync(artifact, candidate);
    writeFileSync(worklist, edit(JSON.stringify({ ...base, reviews })));
    const values = candidate === fixture.protocolV2 ? corrected : compare(candidate);
    const revision = run(revisions, [artifact, worklist]);
    // This fixture composes two receipts; neither receipt alone is a handoff.
    const disposition = values.status === 0 && values.report?.status === 'declared-values-match' &&
      revision.status === 0 && revision.report?.status === 'required-closures-recorded'
      ? 'pilot-planning-only' : 'blocked';
    return { values, revision, disposition, executionApproval: 'not-granted' };
  };
  return { check, closure };
}

test('R20 withholds the corrected protocol until independent closure and never authorizes execution', t => {
  const { check, closure } = reviewFixture(t);
  const pending = check([]);
  assert.equal(pending.values.report.status, 'declared-values-match');
  assert.equal(pending.revision.report.results[0].status, 'missing');
  assert.equal(pending.disposition, 'blocked');

  const accepted = check([{ ...closure }]);
  assert.equal(accepted.revision.report?.results[0].status, 'declared-closed', accepted.revision.stderr);
  assert.equal(accepted.revision.report.candidateSha256, sha(fixture.protocolV2));
  assert.equal(accepted.disposition, 'pilot-planning-only');
  assert.equal(accepted.executionApproval, 'not-granted');
});

test('rejects self-review, stale closure bindings, absent evidence and candidate byte drift', t => {
  const { check, closure } = reviewFixture(t);
  for (const [change, status] of [
    [{ reviewerId: fixture.authorId.toUpperCase() }, 'reviewer-is-author'],
    [{ candidateSha256: priorSha256 }, 'stale'],
    [{ findingSha256: sha('different finding') }, 'stale'],
    [{ closureCriterionSha256: sha('different criterion') }, 'stale'],
    [{ evidenceSha256: null }, 'evidence-not-recorded'],
  ]) {
    const result = check([{ ...closure, ...change }]);
    assert.equal(result.revision.report?.results[0].status, status, result.revision.stderr);
    assert.equal(result.disposition, 'blocked');
  }
  const drift = check([closure], `${fixture.protocolV2}\n`);
  assert.equal(drift.values.report.status, 'declared-values-match');
  assert.equal(drift.revision.report.results[0].status, 'candidate-mismatch');
  assert.equal(drift.disposition, 'blocked');
});

test('a declared closure does not override a failed unit comparison', t => {
  const { check, closure } = reviewFixture(t);
  const uncorrected = fixture.protocolV1.replace('Protocol v1', 'Protocol v2');
  const candidateSha256 = sha(uncorrected);
  const result = check([{ ...closure, candidateSha256, evidenceSha256: sha('Synthetic closure claim') }],
    uncorrected, bytes => JSON.stringify({ ...JSON.parse(bytes), candidateSha256 }));
  assert.equal(result.revision.report?.status, 'required-closures-recorded', result.revision.stderr);
  assert.deepEqual(result.values.report.findings[0].issues, ['unit']);
  assert.equal(result.disposition, 'blocked');
});

test('rejects duplicate decisions and duplicate decision keys, including escaped keys', t => {
  const { check, closure } = reviewFixture(t);
  for (const [reviews, edit, message] of [
    [[closure, closure], undefined, /duplicate review/],
    [[closure], bytes => bytes.replace('"verdict":"closed"', String.raw`"verdict":"open","verdict":"closed"`), /Duplicate JSON object key/],
  ]) {
    const result = check(reviews, fixture.protocolV2, edit);
    assert.equal(result.revision.status, 1);
    assert.equal(result.revision.report, null);
    assert.match(result.revision.stderr, message);
    assert.equal(result.disposition, 'blocked');
  }
});
