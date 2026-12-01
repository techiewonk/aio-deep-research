import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const excerpt = fileURLToPath(new URL('../../../skills/research-evidence-extraction/scripts/excerpt.mjs', import.meta.url));
const handoff = fileURLToPath(new URL('../../../skills/research-study-appraisal/scripts/check-appraisal-handoff.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { timeout: 15000, encoding: 'buffer' });

function output(runResult) {
  assert.ifError(runResult.error);
  assert.equal(runResult.status, 0, runResult.stderr.toString());
  return JSON.parse(runResult.stdout.toString('utf8'));
}

function reject(runResult, reason) {
  assert.ifError(runResult.error);
  assert.equal(runResult.status, 1, runResult.stderr.toString());
  assert.equal(runResult.stdout.length, 0);
  assert.match(runResult.stderr.toString(), reason);
}

function fixture(t) {
  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-appraisal-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const put = (name, bytes) => {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  };
  const abstract = 'Synthetic tile tally — 🟦\r\n';
  const finding = 'Nine tiles were blue.';
  const heading = `${abstract}Results\r\n`;
  const sourceBytes = `${heading}${finding}\r\n`;
  const source = put('source.txt', sourceBytes);
  const start = Array.from(heading).length;
  const end = start + Array.from(finding).length;
  const sourceId = 'synthetic:tile-sort';
  const sourceSha256 = sha(sourceBytes);
  const resultLocator = 'Results, line 1';
  const request = put('request.json', JSON.stringify({
    schemaVersion: 1, sourceId, locator: resultLocator, sha256: sourceSha256, start, end,
  }));
  const extracted = run(excerpt, source, request);
  const extraction = output(extracted);
  const excerptPath = put('results.json', extracted.stdout);
  const excerptSha256 = sha(extracted.stdout);
  const review = { kind: 'study-appraisal-review', schemaVersion: 1, sourceId, sourceSha256,
    reviewer: 'fixture-reviewer', rubric: 'tile-tally-v1', judgments: [
      { id: 'M1', kind: 'methods', locator: 'Methods, scoring paragraph', excerptSha256: null,
        locatorReview: 'verified', judgment: 'adequate', note: 'Draft judgment; the held text has no Methods passage to check.' },
      { id: 'R1', kind: 'result', locator: resultLocator, excerptSha256,
        locatorReview: 'verified', judgment: 'supported', note: 'The tally is visible at the stated Results location.' },
    ] };
  const check = (bytes = JSON.stringify(review), paths = [excerptPath], sourcePath = source) =>
    run(handoff, sourcePath, put('review.json', bytes), ...paths);
  return { check, review, sourceBytes, extraction, excerptPath, excerptSha256, finding, put };
}

test('R09 keeps an unverifiable Methods judgment unresolved and hands exact reviewed Results to R10', t => {
  const { check, review, extraction, excerptSha256, finding } = fixture(t);
  const decisionBytes = `${JSON.stringify(review, null, 2)}\r\n`;
  const receipt = output(check(decisionBytes));
  assert.equal(receipt.kind, 'study-appraisal-handoff');
  assert.equal(receipt.sourceId, review.sourceId);
  assert.equal(receipt.sourceSha256, review.sourceSha256);
  assert.equal(receipt.reviewSha256, sha(decisionBytes));
  assert.equal(receipt.rubric, review.rubric);
  assert.equal(receipt.reviewer, review.reviewer);
  assert.deepEqual(receipt.judgments.map(({ id, requestedJudgment, outcome, unresolvedReason }) =>
    [id, requestedJudgment, outcome, unresolvedReason]), [
    ['M1', 'adequate', 'unresolved', 'excerpt-unavailable'],
    ['R1', 'supported', 'supported', null],
  ]);
  assert.equal(extraction.support, 'not-reviewed');
  assert.deepEqual(receipt.resultEvidence, [{ ...extraction, id: 'R1', excerptSha256,
    excerpt: finding, support: 'reviewer-supported' }]);
});

test('a Results span cannot verify a different Methods locator; no unreviewed result leaks into the handoff', t => {
  const { check, review, excerptSha256 } = fixture(t);
  review.judgments[0].excerptSha256 = excerptSha256;
  review.judgments[1].locatorReview = 'unresolved';
  const receipt = output(check());
  assert.deepEqual(receipt.judgments.map(row => row.unresolvedReason), ['locator-mismatch', 'locator-not-reviewed']);
  assert.deepEqual(receipt.resultEvidence, []);
  review.judgments[1].locatorReview = 'verified';
  review.judgments[1].judgment = 'unsupported';
  const unsupported = output(check());
  assert.equal(unsupported.judgments[1].outcome, 'unsupported');
  assert.deepEqual(unsupported.resultEvidence, []);
});

test('changed source, byte-reformatted extraction, and rewritten spans cannot inherit a review', t => {
  const { check, review, sourceBytes, extraction, put } = fixture(t);
  reject(check(undefined, undefined, put('changed.txt', sourceBytes.replace('Nine', 'Five'))), /reviewed digest/);
  const reformatted = put('reformatted.json', JSON.stringify(extraction));
  const stale = output(check(undefined, [reformatted]));
  assert.equal(stale.judgments[1].unresolvedReason, 'excerpt-unavailable');
  assert.deepEqual(stale.resultEvidence, []);
  const altered = JSON.stringify({ ...extraction, excerpt: 'Five tiles were blue.' });
  review.judgments[1].excerptSha256 = sha(altered);
  reject(check(undefined, [put('altered.json', altered)]), /exact span/);
  const roundedOffset = JSON.stringify(extraction).replace(`"start":${extraction.start}`, `"start":${extraction.start}.000000000000000001`);
  review.judgments[1].excerptSha256 = sha(roundedOffset);
  reject(check(undefined, [put('rounded-offset.json', roundedOffset)]), /exact nonnegative integer tokens/);
});

test('rejects duplicate keys in reviews and extraction records, including escaped equivalents', t => {
  const { check, review, extraction, put } = fixture(t);
  const json = JSON.stringify(review);
  reject(check(json.replace('{', '{"schemaVersion":2,')), /duplicate JSON key/);
  reject(check(json.replace('"judgment":"adequate"', '"\\u006audgment":"uncertain","judgment":"adequate"')), /duplicate JSON key/);
  const duplicate = JSON.stringify(extraction).replace('{', '{"support":"reviewed",');
  reject(check(undefined, [put('duplicate.json', duplicate)]), /duplicate JSON key/);
});
