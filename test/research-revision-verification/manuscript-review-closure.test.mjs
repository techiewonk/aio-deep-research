import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = relative => fileURLToPath(new URL(`../../skills/${relative}`, import.meta.url));
const numeric = script('research-claim-audit/scripts/check-reported-values.mjs');
const closure = script('research-revision-verification/scripts/check-revision-review.mjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digestJson = data => sha(JSON.stringify(data));
const results = { schemaVersion: 1, rows: [{ id: 'headline', displayValue: '4.00', unit: 'points', denominator: 20 }] };

function compare(draft) {
  // Deliberately scoped fixture grammar, not an arbitrary manuscript extractor.
  const lines = draft.split('\n');
  const match = /^(?:Estimate|Observed estimate): ([0-9]+\.[0-9]{2}) (points); n=([0-9]+)\.$/u.exec(lines[1]);
  assert.ok(match, 'fixture draft must contain an identifiable result sentence');
  const worklist = { schemaVersion: 1, kind: 'reported-values-worklist', manuscriptSha256: sha(draft), resultsSha256: digestJson(results),
    expected: results.rows.map(({ id, ...row }) => ({ metricId: id, ...row, requiredIn: ['prose'] })),
    observed: [{ id: 'draft-result', metricId: 'headline', location: 'prose', locator: 'line 2', displayValue: match[1],
      unit: match[2], denominator: Number(match[3]) }] };
  const input = JSON.stringify(worklist);
  const run = spawnSync(process.execPath, [numeric], { encoding: 'utf8', input });
  assert.ifError(run.error);
  assert.ok(run.stdout, run.stderr);
  const receipt = JSON.parse(run.stdout);
  assert.equal(receipt.inputSha256, sha(input));
  return { status: run.status, receipt, evidenceSha256: sha(run.stdout), locator: worklist.observed[0].locator };
}

test('review detects the exact denominator discrepancy and carries a scoped author decision into revision', () => {
  const prior = '# Results\nEstimate: 4.00 points; n=19.\n';
  const review = compare(prior);
  assert.equal(review.status, 1);
  assert.deepEqual(review.receipt.findings, [{ occurrenceId: 'draft-result', metricId: 'headline', location: 'prose', issues: ['denominator'] }]);
  const finding = {
    id: 'denominator-disagrees', level: 'required', revision: review.receipt.manuscriptSha256,
    manuscriptLocator: review.locator, resultsRevision: review.receipt.resultsSha256, resultsLocator: 'rows/headline/denominator',
    evidenceSha256: review.evidenceSha256, authorDisposition: { state: 'accepted', change: 'Use the verified denominator.' },
  };
  assert.equal(finding.revision, sha(prior));
  assert.equal(finding.resultsRevision, digestJson(results));
  assert.deepEqual([finding.manuscriptLocator, finding.resultsLocator], ['line 2', 'rows/headline/denominator']);
  assert.equal(finding.authorDisposition.state, 'accepted');
});

test('a wording-only change cannot close a number finding; fresh verified bytes can', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-review-to-revision-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const prior = '# Results\nEstimate: 4.00 points; n=19.\n';
  const original = compare(prior);
  assert.equal(original.status, 1);
  const finding = { id: 'denominator-disagrees', level: 'required', findingSha256: digestJson(original.receipt.findings[0]),
    closureCriterionSha256: sha('Recompute the declared-value receipt against the same results ledger.') };
  const artifact = join(dir, 'candidate.md');
  const work = join(dir, 'review.json');
  function prepare(draft) {
    const checked = compare(draft);
    const candidateSha256 = sha(draft);
    writeFileSync(artifact, draft);
    writeFileSync(work, JSON.stringify({ kind: 'revision-review-worklist', schemaVersion: 1, priorSha256: sha(prior), candidateSha256,
      authorIds: ['synthetic-author'], findings: [finding], reviews: [{ id: finding.id, reviewerId: 'synthetic-independent-reviewer',
        candidateSha256, findingSha256: finding.findingSha256, closureCriterionSha256: finding.closureCriterionSha256,
        verdict: checked.status === 0 ? 'closed' : 'open', evidenceSha256: checked.evidenceSha256 }] }));
    return checked;
  }
  function verify() {
    const result = spawnSync(process.execPath, [closure, artifact, work], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.ok(result.stdout, result.stderr);
    return { status: result.status, report: JSON.parse(result.stdout) };
  }
  const wordingOnly = '# Results\nObserved estimate: 4.00 points; n=19.\n';
  assert.equal(prepare(wordingOnly).status, 1);
  const open = verify();
  assert.equal(open.status, 1);
  assert.equal(open.report.results[0].status, 'open');
  const corrected = '# Results\nObserved estimate: 4.00 points; n=20.\n';
  const checked = prepare(corrected);
  assert.equal(checked.status, 0);
  assert.equal(verifiedDigest(checked.receipt), sha(corrected));
  const closed = verify();
  assert.equal(closed.status, 0);
  assert.equal(closed.report.results[0].status, 'declared-closed');
  writeFileSync(artifact, `${corrected}\n`);
  const changed = verify();
  assert.equal(changed.status, 1);
  assert.equal(changed.report.results[0].status, 'candidate-mismatch');
});

function verifiedDigest(receipt) {
  assert.equal(receipt.status, 'declared-values-match');
  return receipt.manuscriptSha256;
}
