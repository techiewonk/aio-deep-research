import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = name => fileURLToPath(new URL(`../../skills/research-revision-verification/scripts/${name}.mjs`, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const baseline = 'caption: unset\n';
const prior = 'caption: scatter\n';
const current = 'caption: scatter in meters\n';
const diffFor = variant => `--- a/fixture.txt\n+++ b/fixture.txt\n@@ -1 +1 @@\n-${baseline}+${variant}`;
const priorDiff = diffFor(prior);
const currentDiff = diffFor(current);
const producer = 'synthetic-builder';
const reviewer = 'synthetic-reader';
const finding = { id: 'caption-units', findingSha256: sha('Caption needs explicit units.'),
  closureCriterionSha256: sha('The caption states the correct unit.'), level: 'required' };
const worklist = (before, candidate, reviews) => ({ schemaVersion: 1, kind: 'revision-review-worklist',
  priorSha256: sha(before), candidateSha256: sha(candidate), authorIds: [producer], findings: [finding], reviews });
const review = (candidate, reviewerId, verdict, evidenceSha256) => ({ id: finding.id, findingSha256: finding.findingSha256,
  closureCriterionSha256: finding.closureCriterionSha256, candidateSha256: sha(candidate), reviewerId, verdict, evidenceSha256 });
const receipt = (diff, reviewerId, status = 'passed') => JSON.stringify({ schemaVersion: 1, kind: 'code-review-receipt', reviewerId,
  scope: { id: 'caption-change', kind: 'diff', sha256: sha(diff) }, findings: [],
  checks: [{ id: finding.id, scopeSha256: sha(diff), closureCriterionSha256: finding.closureCriterionSha256,
    required: true, status, reason: status === 'not-run' ? 'Synthetic reviewer unavailable.' : 'Synthetic check marked passed.' }] });

function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-retained-review-dissent-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (name, ...inputs) => {
    const paths = inputs.map((bytes, i) => {
      const path = join(dir, `input-${i}`);
      writeFileSync(path, bytes);
      return path;
    });
    const result = spawnSync(process.execPath, [checker(name), ...paths], { encoding: 'utf8', timeout: 20_000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return { exit: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
  };
}

function dissent() {
  const runId = 'synthetic-caption';
  const priorSha256 = sha(prior);
  const currentSha256 = sha(current);
  const { id, findingSha256, closureCriterionSha256 } = finding;
  const pins = { runId, findingId: id, findingSha256, closureCriterionSha256 };
  const firstLook = (reviewerId, verdict, reason) => ({ ...pins, type: 'first-look', candidateSha256: priorSha256,
    reviewerId, verdict, reason });
  return { schemaVersion: 1, kind: 'retained-review-dissent', runId, producerId: producer,
    finding: { id, findingSha256, closureCriterionSha256 }, repairCap: 1, events: [
      firstLook(reviewer, 'closed', 'The terminology already conveys the unit.'),
      firstLook('synthetic-second-reader', 'open', 'The exact unit needs to be stated.'),
      { type: 'cross-disclosure', runId, candidateSha256: priorSha256 },
      { ...pins, type: 'repair', attempt: 1, priorSha256, currentSha256, outcome: 'unresolved' },
    ] };
}

const noAuthority = report => {
  assert.match(report.limits, /authoriz(?:e|es) release/);
  assert.ok(!Object.hasOwn(report, 'release') && !Object.hasOwn(report, 'approved') && !Object.hasOwn(report, 'authenticated'));
};

test('two recorded first looks precede disclosure and remain visible after the sole unsuccessful repair', t => {
  const run = checkout(t);
  const input = dissent();
  const bytes = JSON.stringify(input);
  const result = run('check-retained-review-dissent', prior, current, bytes);
  assert.equal(result.exit, 1, result.stderr);
  assert.equal(result.report.status, 'still-open');
  assert.deepEqual(result.report.retainedFirstLooks, input.events.slice(0, 2));
  assert.equal(result.report.repairCap, 1);
  assert.equal(result.report.attemptsUsed, 1);
  assert.equal(result.report.budgetExhausted, true);
  assert.deepEqual(result.report.finding, input.finding);
  assert.equal(result.report.priorSha256, sha(prior));
  assert.equal(result.report.currentSha256, sha(current));
  assert.equal(result.report.recordSha256, sha(bytes));
  assert.match(result.report.limits, /Does not establish actual timing, isolation, reviewer identity or independence/);
  noAuthority(result.report);
});

test('cannot replay a reordered, mismatched or over-budget dissent record as still-open evidence', t => {
  const run = checkout(t);
  for (const [mutate, reason] of [
    [r => { [r.events[1], r.events[2]] = [r.events[2], r.events[1]]; }, /before cross-disclosure/],
    [r => { r.events[1].reviewerId = reviewer.toUpperCase(); }, /distinct non-producer/],
    [r => { r.events[1].reviewerId = producer.toUpperCase(); }, /distinct non-producer/],
    [r => { r.events[1].verdict = 'closed'; }, /do not disagree/],
    [r => { r.events[1].candidateSha256 = sha(current); }, /before cross-disclosure/],
    [r => { r.events[1].closureCriterionSha256 = sha('Different criterion.'); }, /before cross-disclosure/],
    [r => { r.events.pop(); }, /one-repair cap/],
    [r => { r.events.push({ ...r.events[3], attempt: 2 }); }, /one-repair cap/],
    [r => { r.events[3].currentSha256 = sha(prior); }, /pinned to both selected revisions/],
    [r => { r.events[3].outcome = 'resolved'; }, /unresolved repair/],
    [r => { r.release = 'approved'; }, /one-repair cap/],
  ]) {
    const input = dissent();
    mutate(input);
    const result = run('check-retained-review-dissent', prior, current, JSON.stringify(input));
    assert.equal(result.exit, 2);
    assert.equal(result.report, null);
    assert.match(result.stderr, reason);
  }
  const bytes = JSON.stringify(dissent()).replace('"repairCap":1', '"repair\\u0043ap":2,"repairCap":1');
  const duplicate = run('check-retained-review-dissent', prior, current, bytes);
  assert.equal(duplicate.exit, 2);
  assert.match(duplicate.stderr, /Duplicate JSON object key/);
});

test('named A review evidence and a current unresolved B comment cannot close B', t => {
  const run = checkout(t);
  const onA = review(prior, reviewer, 'closed', sha('Synthetic A closure note.'));
  const onB = review(current, reviewer, 'open', sha('Synthetic B comment: confirm the unit against the axis.'));
  const check = (before, candidate, rows) => {
    const bytes = JSON.stringify(worklist(before, candidate, rows));
    const result = run('check-revision-review', candidate, bytes);
    assert.ok(result.report, result.stderr);
    assert.equal(result.report.candidateSha256, sha(candidate));
    assert.equal(result.report.worklistSha256, sha(bytes));
    noAuthority(result.report);
    assert.match(result.report.limits, /Does not authenticate distinct people/);
    return [result.exit, result.report.status, result.report.results[0].status];
  };
  assert.deepEqual(check(baseline, prior, [onA]), [0, 'required-closures-recorded', 'declared-closed']);
  assert.deepEqual(check(prior, current, [onA]), [1, 'not-ready', 'stale']);
  assert.deepEqual(check(prior, current, [onB]), [1, 'not-ready', 'open']);
  // Represent the A review as history and the B comment as current in a single bounded replay.
  const runId = 'synthetic-cross-revision';
  const round = (number, row) => {
    const pins = { runId, round: number, id: row.id, candidateSha256: row.candidateSha256,
      findingSha256: row.findingSha256, closureCriterionSha256: row.closureCriterionSha256 };
    return { number, candidateSha256: row.candidateSha256, authorIds: [producer],
      evidence: [{ ...pins, evidenceSha256: row.evidenceSha256 }], receipts: [{ ...row, ...pins }] };
  };
  const ledger = JSON.stringify({ schemaVersion: 1, kind: 'bounded-review-round-ledger', runId, roundCap: 2,
    findings: [finding], rounds: [round(1, onA), round(2, onB)] });
  const both = run('check-bounded-review-rounds', current, ledger);
  assert.equal(both.exit, 1, both.stderr);
  assert.equal(both.report.status, 'budget-exhausted');
  assert.equal(both.report.ledgerSha256, sha(ledger));
  assert.deepEqual(both.report.remainingRequiredIds, [finding.id]);
  assert.deepEqual(both.report.rounds.map(r => r.results[0].status), ['declared-closed', 'open']);
});

function checkDiff(run, candidate, diff, checks, reviews) {
  const result = run('check-independent-post-fix-diff', baseline, candidate, diff,
    JSON.stringify(worklist(baseline, candidate, reviews)), checks);
  assert.ok(result.report, result.stderr);
  assert.deepEqual([result.report.beforeSha256, result.report.candidateSha256, result.report.diffSha256,
    result.report.receiptSha256, result.report.closureCriterionSha256],
  [sha(baseline), sha(candidate), sha(diff), sha(checks), finding.closureCriterionSha256]);
  noAuthority(result.report);
  return result;
}

function blocked(result, reasons) {
  assert.equal(result.exit, 1);
  assert.equal(result.report.status, 'blocked');
  assert.deepEqual(result.report.reasons, reasons);
}

test('a passing producer check cannot replace an independent disposition on the exact post-fix diff', t => {
  const run = checkout(t);
  const builderCheck = receipt(currentDiff, producer.toUpperCase());
  blocked(checkDiff(run, current, currentDiff, builderCheck, []), ['missing']);
  blocked(checkDiff(run, current, currentDiff, builderCheck,
    [review(current, producer.toUpperCase(), 'closed', sha(builderCheck))]), ['reviewer-is-author']);
  const earlierCheck = receipt(priorDiff, reviewer);
  const earlierReview = review(prior, reviewer, 'closed', sha(earlierCheck));
  assert.equal(checkDiff(run, prior, priorDiff, earlierCheck, [earlierReview]).exit, 0);
  blocked(checkDiff(run, current, currentDiff, earlierCheck, [earlierReview]),
    ['stale', 'scope-changed', 'required-check-unfinished']);
  blocked(checkDiff(run, current, currentDiff, builderCheck, [earlierReview]),
    ['stale', 'receipt-not-bound-to-review', 'receipt-reviewer-mismatch']);
});

test('an unavailable independent check leaves the post-fix finding blocked', t => {
  const run = checkout(t);
  const unavailable = receipt(currentDiff, reviewer, 'not-run');
  blocked(checkDiff(run, current, currentDiff, unavailable,
    [review(current, reviewer, 'blocked', sha(unavailable))]), ['blocked', 'required-check-unfinished']);
});

test('exact current independent closure is accepted only as a declaration', t => {
  const run = checkout(t);
  const currentCheck = receipt(currentDiff, reviewer);
  const closure = review(current, reviewer, 'closed', sha(currentCheck));
  const result = checkDiff(run, current, currentDiff, currentCheck, [closure]);
  assert.equal(result.exit, 0);
  assert.equal(result.report.status, 'declared-independent-review-recorded');
  assert.deepEqual(result.report.reasons, []);
  assert.match(result.report.limits, /Does not authenticate anyone, establish actual independence/);
  blocked(checkDiff(run, current, currentDiff, `${currentCheck}\n`, [closure]), ['receipt-not-bound-to-review']);
});
