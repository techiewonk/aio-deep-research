import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = relative => fileURLToPath(new URL(`../../../skills/${relative}`, import.meta.url));
const gate = script('research-revision-verification/scripts/check-independent-post-fix-diff.mjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function run(scriptPath, ...paths) {
  const result = spawnSync(process.execPath, [scriptPath, ...paths], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return { exit: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
}

test('only a declared independent review on the exact post-fix diff clears the synthetic handoff', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-independent-fix-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const save = (name, bytes) => {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  };
  const before = 'swatch: blank\n';
  const priorAttempt = 'swatch: orange\n';
  const candidate = 'swatch: amber\n';
  const priorDiff = '--- a/fixture.txt\n+++ b/fixture.txt\n@@ -1 +1 @@\n-swatch: blank\n+swatch: orange\n';
  const currentDiff = '--- a/fixture.txt\n+++ b/fixture.txt\n@@ -1 +1 @@\n-swatch: blank\n+swatch: amber\n';
  const beforePath = save('before.txt', before);
  const candidatePath = save('candidate.txt', candidate);
  const diffPath = save('current.diff', currentDiff);
  const oldDiffPath = save('old.diff', priorDiff);
  const producer = 'synthetic-painter';
  const reviewer = 'synthetic-checker';
  const finding = { id: 'swatch-label', level: 'required', findingSha256: sha('The swatch label was a placeholder.'),
    closureCriterionSha256: sha('The diff removes the placeholder and labels the swatch with exactly one nonempty color.') };
  const makeReceipt = (reviewerId, diff) => ({ kind: 'code-review-receipt', schemaVersion: 1, reviewerId,
    scope: { id: 'swatch-fix', kind: 'diff', sha256: sha(diff) }, findings: [],
    checks: [{ id: finding.id, scopeSha256: sha(diff), closureCriterionSha256: finding.closureCriterionSha256,
      required: true, status: 'passed', reason: 'The one changed line replaces the placeholder with a nonempty color.' }] });
  const attempt = (name, receipt, reviewedCandidate = candidate, receiptBytes = JSON.stringify(receipt)) => {
    const receiptPath = save(`${name}-receipt.json`, receiptBytes);
    const workPath = save(`${name}-work.json`, JSON.stringify({ kind: 'revision-review-worklist', schemaVersion: 1,
      priorSha256: sha(before), candidateSha256: sha(candidate), authorIds: [producer], findings: [finding],
      reviews: [{ ...finding, reviewerId: receipt.reviewerId, candidateSha256: sha(reviewedCandidate),
        verdict: 'closed', evidenceSha256: sha(receiptBytes) }] }));
    return run(gate, beforePath, candidatePath, diffPath, workPath, receiptPath);
  };

  const self = attempt('producer', makeReceipt(producer.toUpperCase(), currentDiff));
  assert.equal(self.exit, 1);
  assert.equal(self.report.status, 'blocked');
  assert.deepEqual(self.report.reasons, ['reviewer-is-author']);

  const oldReceipt = makeReceipt(reviewer, priorDiff);
  const oldScope = run(script('research-code-review/scripts/check-review-receipt.mjs'), oldDiffPath,
    save('old-original-receipt.json', JSON.stringify(oldReceipt)));
  assert.equal(oldScope.exit, 0);
  assert.equal(oldScope.report.status, 'checks-recorded');
  const stale = attempt('old', oldReceipt, priorAttempt);
  assert.equal(stale.exit, 1);
  assert.equal(stale.report.status, 'blocked');
  assert.deepEqual(stale.report.reasons, ['stale', 'scope-changed', 'required-check-unfinished']);
  const rewrapped = attempt('rewrapped', oldReceipt);
  assert.equal(rewrapped.exit, 1);
  assert.deepEqual(rewrapped.report.reasons, ['scope-changed', 'required-check-unfinished']);

  const freshReceipt = makeReceipt(reviewer, currentDiff);
  const fresh = attempt('fresh', freshReceipt);
  assert.equal(fresh.exit, 0);
  assert.equal(fresh.report.status, 'declared-independent-review-recorded');
  assert.deepEqual(fresh.report.reasons, []);
  assert.equal(fresh.report.candidateSha256, sha(candidate));
  assert.equal(fresh.report.beforeSha256, sha(before));
  assert.equal(fresh.report.diffSha256, sha(currentDiff));
  assert.equal(fresh.report.closureCriterionSha256, finding.closureCriterionSha256);
  assert.equal(fresh.report.receiptSha256, sha(JSON.stringify(freshReceipt)));
  assert.match(fresh.report.limits, /Does not authenticate.*authorize release/);

  const wrongCriterion = structuredClone(freshReceipt);
  wrongCriterion.checks[0].closureCriterionSha256 = sha('Different criterion.');
  const differentCriterion = attempt('wrong-criterion', wrongCriterion);
  assert.equal(differentCriterion.exit, 1);
  assert.deepEqual(differentCriterion.report.reasons, ['criterion-not-bound-to-receipt']);

  const duplicateBytes = JSON.stringify(freshReceipt).replace('"required":true', '"requ\\u0069red":false,"required":true');
  const duplicate = attempt('duplicate-key', freshReceipt, candidate, duplicateBytes);
  assert.equal(duplicate.exit, 2);
  assert.match(duplicate.stderr, /Duplicate JSON object key/);

  save('current.diff', priorDiff);
  const wrongDiff = attempt('wrong-diff', oldReceipt);
  assert.equal(wrongDiff.exit, 1);
  assert.deepEqual(wrongDiff.report.reasons, ['diff-does-not-match-artifacts']);
  save('current.diff', currentDiff);

  save('candidate.txt', 'swatch: umber\n');
  const changed = attempt('changed-bytes', freshReceipt);
  assert.equal(changed.exit, 1);
  assert.deepEqual(changed.report.reasons, ['diff-does-not-match-artifacts', 'candidate-mismatch']);
});
