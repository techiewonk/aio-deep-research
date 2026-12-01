import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const revisionChecker = new URL('check-revision-review.mjs', import.meta.url);
const diffChecker = new URL('../../research-code-review/scripts/check-review-receipt.mjs', import.meta.url);

function read(file, limit) {
  if (!lstatSync(file).isFile()) throw new Error('Select regular synthetic input files.');
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error('Synthetic input exceeds its allowed scope.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size) throw new Error('Synthetic input size changed during reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  // JSON.parse validates syntax first; decode key tokens so escaped aliases also collide.
  const stack = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const keys = stack.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON object key.');
      keys.add(key);
    }
    previous = token;
  }
  return data;
}

function delegate(script, ...files) {
  const run = spawnSync(process.execPath, [fileURLToPath(script), ...files], { encoding: 'utf8', timeout: 10_000 });
  if (run.error || ![0, 1].includes(run.status) || !run.stdout) throw new Error('A dependency rejected the input or failed to return a report.');
  return { exit: run.status, report: JSON.parse(run.stdout) };
}

try {
  const [beforeFile, candidateFile, diffFile, worklistFile, receiptFile, ...extra] = process.argv.slice(2);
  if (!receiptFile || extra.length) throw new Error('Usage: check-independent-post-fix-diff.mjs BEFORE CANDIDATE DIFF WORKLIST RECEIPT');
  const before = read(beforeFile, 1024);
  const candidate = read(candidateFile, 1024);
  const diff = read(diffFile, 4096);
  const work = read(worklistFile, 256 * 1024);
  const evidence = read(receiptFile, 256 * 1024);
  const line = bytes => /^[\x20-\x7e]+\n$/.test(bytes.toString('latin1'));
  if (!line(before) || !line(candidate) || before.equals(candidate)) throw new Error('Expected two different single-line ASCII fixtures ending in LF.');
  const expectedDiff = Buffer.from(`--- a/fixture.txt\n+++ b/fixture.txt\n@@ -1 +1 @@\n-${before}+${candidate}`);
  const worklist = parse(work);
  const receipt = parse(evidence);
  const finding = worklist?.findings?.[0];
  if (worklist?.findings?.length !== 1 || finding?.level !== 'required' || receipt?.scope?.kind !== 'diff') {
    throw new Error('Expected one required revision finding and a diff receipt.');
  }

  const revision = delegate(revisionChecker, candidateFile, worklistFile);
  const scoped = delegate(diffChecker, diffFile, receiptFile);
  const candidateSha256 = sha(candidate);
  const beforeSha256 = sha(before);
  const diffSha256 = sha(diff);
  const receiptSha256 = sha(evidence);
  if (revision.report.candidateSha256 !== candidateSha256 || revision.report.worklistSha256 !== sha(work) ||
      scoped.report.observedSha256 !== diffSha256 || scoped.report.receiptSha256 !== receiptSha256) {
    throw new Error('Dependency reports do not match the exact input bytes observed.');
  }

  const review = worklist.reviews[0];
  const check = receipt.checks.find(row => row.id === finding.id);
  const reasons = [];
  if (worklist.priorSha256 !== beforeSha256) reasons.push('before-mismatch');
  if (!diff.equals(expectedDiff)) reasons.push('diff-does-not-match-artifacts');
  if (revision.exit !== 0) reasons.push(revision.report.results[0].status);
  if (scoped.exit !== 0) reasons.push(...scoped.report.reasons);
  if (review && review.evidenceSha256 !== receiptSha256) reasons.push('receipt-not-bound-to-review');
  if (review && receipt.reviewerId !== review.reviewerId) reasons.push('receipt-reviewer-mismatch');
  if (check?.required !== true || check.closureCriterionSha256 !== finding.closureCriterionSha256) reasons.push('criterion-not-bound-to-receipt');
  console.log(JSON.stringify({ schemaVersion: 1, status: reasons.length ? 'blocked' : 'declared-independent-review-recorded',
    beforeSha256, candidateSha256, diffSha256, receiptSha256, closureCriterionSha256: finding.closureCriterionSha256, reasons,
    limits: 'Synthetic local consistency only. Does not authenticate anyone, establish actual independence or review timing, rerun the criterion, prove correctness, or authorize release.' }, null, 2));
  if (reasons.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a synthetic input file.' : error.message);
  process.exitCode = 2;
}
