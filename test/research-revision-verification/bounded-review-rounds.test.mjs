import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-revision-verification/scripts/check-bounded-review-rounds.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const first = 'The table counts ten entries.\n';
const last = 'The table counts nine entries.\n';
const finding = { id: 'table-count', level: 'required', findingSha256: sha('incorrect count'), closureCriterionSha256: sha('recount rows') };
const receiptPins = (round, candidate, row = finding) => ({
  runId: 'table-review', round, candidateSha256: sha(candidate), id: row.id,
  findingSha256: row.findingSha256, closureCriterionSha256: row.closureCriterionSha256, evidenceSha256: sha(`row check ${round}`),
});
const reviewer = { reviewerId: 'check-editor', verdict: 'closed' };

function fixture() {
  const p1 = receiptPins(1, first);
  const p2 = receiptPins(2, last);
  return { kind: 'bounded-review-round-ledger', schemaVersion: 1, runId: 'table-review', roundCap: 2, findings: [finding], rounds: [
    { number: 1, candidateSha256: sha(first), authorIds: ['table-author'], evidence: [], receipts: [{ ...p1, ...reviewer, verdict: 'open', evidenceSha256: null }] },
    { number: 2, candidateSha256: sha(last), authorIds: ['table-author'], evidence: [p2], receipts: [{ ...p2, ...reviewer }] },
  ] };
}

function check(t, ledger, candidate = last) {
  const dir = mkdtempSync(join(tmpdir(), 'bounded-review-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ledgerPath = join(dir, 'ledger.json');
  const candidatePath = join(dir, 'candidate.txt');
  const raw = typeof ledger === 'string' ? ledger : JSON.stringify(ledger);
  writeFileSync(ledgerPath, raw);
  writeFileSync(candidatePath, candidate);
  const result = spawnSync(process.execPath, [script, candidatePath, ledgerPath], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(readFileSync(candidatePath, 'utf8'), candidate);
  assert.equal(readFileSync(ledgerPath, 'utf8'), raw);
  const output = result.stdout ? JSON.parse(result.stdout) : null;
  if (output) assert.equal(output.ledgerSha256, sha(raw));
  return { code: result.status, output, stderr: result.stderr };
}

const statusAt = (output, index = -1) => output.rounds.at(index).results[0].status;

test('fresh last round can close the same exact finding at the cap', t => {
  const { code, output } = check(t, fixture());
  assert.equal(code, 0);
  assert.equal(output.status, 'required-closures-recorded');
  assert.equal(output.candidateSha256, sha(last));
  assert.deepEqual(output.remainingRequiredIds, []);
  assert.deepEqual(output.rounds.map(round => [round.number, round.candidateSha256]), [[1, sha(first)], [2, sha(last)]]);
  assert.equal(statusAt(output, 0), 'open');
  assert.equal(statusAt(output), 'declared-closed');
  assert.equal(output.rounds[1].results[0].receipt.findingSha256, finding.findingSha256);
  assert.equal(output.rounds[1].results[0].evidence.evidenceSha256, receiptPins(2, last).evidenceSha256);
});

test('last round does not inherit a prior closure or accept a stale receipt', t => {
  const ledger = fixture();
  const [prior, final] = ledger.rounds;
  const p1 = receiptPins(1, first);
  prior.evidence = [p1];
  prior.receipts = [{ ...p1, ...reviewer }];
  final.receipts = prior.receipts;
  const { code, output } = check(t, ledger);
  assert.equal(code, 1);
  assert.equal(output.status, 'budget-exhausted');
  assert.deepEqual(output.remainingRequiredIds, [finding.id]);
  assert.equal(statusAt(output, 0), 'declared-closed');
  assert.equal(statusAt(output), 'stale-receipt');
});

test('two stale and unavailable attempts exhaust the cap without closing the finding', t => {
  const ledger = fixture();
  ledger.rounds[0].receipts[0].candidateSha256 = sha(last);
  ledger.rounds[1].receipts = [{ ...receiptPins(2, last), ...reviewer, verdict: 'unavailable', evidenceSha256: null }];
  const { code, output } = check(t, ledger);
  assert.equal(code, 1);
  assert.equal(output.status, 'budget-exhausted');
  assert.equal(output.rounds.length, 2);
  assert.deepEqual(output.rounds.map(round => round.results[0].status), ['stale-receipt', 'unavailable']);
  assert.deepEqual(output.remainingRequiredIds, [finding.id]);
  assert.equal(Object.hasOwn(output, 'nextRound'), false);
});

test('a prior passing number check cannot hide cross-run, partial and missing reviews at cap', t => {
  const ledger = fixture();
  const partial = { ...finding, id: 'labels' };
  const missing = { ...finding, id: 'units' };
  ledger.findings.push(partial, missing);
  const previous = receiptPins(1, first);
  ledger.rounds[0].evidence = [previous];
  ledger.rounds[0].receipts = [{ ...previous, ...reviewer }];
  const final = ledger.rounds[1];
  final.receipts[0].runId = 'different-run';
  const partialPins = receiptPins(2, last, partial);
  final.evidence.push(partialPins);
  final.receipts.push({ ...partialPins, ...reviewer, verdict: 'partial' });
  const { code, output } = check(t, ledger);
  assert.equal(code, 1);
  assert.equal(output.status, 'budget-exhausted');
  assert.equal(output.rounds[0].results[0].status, 'declared-closed');
  assert.deepEqual(output.rounds[1].results.map(row => row.status), ['stale-receipt', 'partial', 'missing']);
  assert.deepEqual(output.remainingRequiredIds, [finding.id, partial.id, missing.id]);
  assert.equal(Object.hasOwn(output, 'nextRound'), false);
});

test('at cap a valid current closure cannot mask another open required finding', t => {
  const ledger = fixture();
  const second = { ...finding, id: 'column-count' };
  ledger.findings.push(second);
  ledger.rounds[1].receipts.push({ ...receiptPins(2, last, second), ...reviewer, verdict: 'open', evidenceSha256: null });
  const { code, output } = check(t, ledger);
  assert.equal(code, 1);
  assert.equal(output.status, 'budget-exhausted');
  assert.deepEqual(output.remainingRequiredIds, [second.id]);
  assert.deepEqual(output.rounds[1].results.map(row => row.status), ['declared-closed', 'open']);
});

test('an unfinished last round before the cap is pending, not exhausted or successful', t => {
  const ledger = fixture();
  ledger.rounds.pop();
  const { code, output } = check(t, ledger, first);
  assert.equal(code, 1);
  assert.equal(output.status, 'pending');
  assert.deepEqual(output.remainingRequiredIds, [finding.id]);
});

test('an advisory finding remains visible but does not block current required closure', t => {
  const ledger = fixture();
  ledger.findings.push({ ...finding, id: 'style', level: 'advisory' });
  const { code, output } = check(t, ledger);
  assert.equal(code, 0);
  assert.equal(output.rounds[1].results[1].status, 'missing');
  assert.deepEqual(output.remainingRequiredIds, []);
});

for (const [name, expected, mutate] of [
  ['same digest in another run', 'stale-receipt', round => { round.receipts[0].runId = 'other-run'; }],
  ['same digest in another round', 'stale-receipt', round => { round.receipts[0].round = 1; }],
  ['different finding under the same ID', 'stale-receipt', round => { round.receipts[0].findingSha256 = sha('different finding'); }],
  ['changed closure criterion', 'stale-receipt', round => { round.receipts[0].closureCriterionSha256 = sha('different criterion'); }],
  ['old evidence behind a current receipt', 'stale-evidence', round => { round.evidence[0].candidateSha256 = sha(first); }],
  ['evidence digest mismatch', 'evidence-mismatch', round => { round.evidence[0].evidenceSha256 = sha('different evidence'); }],
  ['undeclared evidence', 'evidence-not-declared', round => { round.evidence = []; }],
  ['a self-review with different case', 'reviewer-is-author', round => { round.receipts[0].reviewerId = 'TABLE-AUTHOR'; }],
  ['an unavailable review', 'unavailable', round => { round.receipts[0].verdict = 'unavailable'; }],
  ['a partial review', 'partial', round => { round.receipts[0].verdict = 'partial'; }],
  ['an absent receipt', 'missing', round => { round.receipts = []; }],
]) {
  test(`${name} cannot clear a required finding at cap`, t => {
    const ledger = fixture();
    mutate(ledger.rounds[1]);
    const { code, output } = check(t, ledger);
    assert.equal(code, 1);
    assert.equal(output.status, 'budget-exhausted');
    assert.equal(statusAt(output), expected);
  });
}

for (const [name, expected, mutate] of [
  ['a mismatched final candidate', /last round/i, ledger => { ledger.rounds[1].candidateSha256 = sha(first); }],
  ['an over-cap ledger', /round cap/i, ledger => { ledger.roundCap = 1; }],
  ['out-of-order rounds', /out-of-order/i, ledger => { ledger.rounds.reverse(); }],
  ['duplicate finding IDs', /duplicate finding/i, ledger => { ledger.findings.push(finding); }],
  ['duplicate receipts', /duplicate receipt/i, ledger => {
    ledger.findings.push({ ...finding, id: 'column-count' });
    ledger.rounds[1].receipts.push(ledger.rounds[1].receipts[0]);
  }],
]) {
  test(`rejects ${name}`, t => {
    const ledger = fixture();
    mutate(ledger);
    const { code, output, stderr } = check(t, ledger);
    assert.equal(code, 2);
    assert.equal(output, null);
    assert.match(stderr, expected);
  });
}

test('rejects duplicate JSON keys at top level and escaped equivalents in nested decisions', t => {
  const json = JSON.stringify(fixture());
  for (const raw of [json.replace('"roundCap":2', '"roundCap":1,"roundCap":2'),
    json.replace('"verdict":"closed"', '"verdict":"open","verd\\u0069ct":"closed"')]) {
    const { code, output, stderr } = check(t, raw);
    assert.equal(code, 2);
    assert.equal(output, null);
    assert.match(stderr, /duplicate json object key/i);
  }
});
