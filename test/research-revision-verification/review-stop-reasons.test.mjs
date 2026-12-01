import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = (skill, name) => fileURLToPath(new URL(`../../skills/${skill}/scripts/${name}.mjs`, import.meta.url));
const roundsTool = script('research-revision-verification', 'check-bounded-review-rounds');
const transferTool = script('research-ethics-and-data-governance', 'check-data-scope');
const scopeTool = script('research-manuscript-drafting', 'check-copyedit-claim-scope');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const a = 'Synthetic Results\nCount: two.\n';
const b = 'Synthetic Results\nCount: 2.\n';

function freeze(files) {
  return { files, pins: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)])) };
}

function replay(t, tool, { files, pins }, { stdin = null, args = Object.keys(files), code } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-review-stop-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, bytes] of Object.entries(files)) {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    assert.equal(sha(readFileSync(path)), pins[name], `Restart pin mismatch: ${name}`);
  }
  const result = spawnSync(process.execPath, [tool, ...(stdin ? [] : args.map(name => join(dir, name)))], {
    input: stdin ? readFileSync(join(dir, stdin)) : undefined, encoding: 'utf8', timeout: 10_000, maxBuffer: 128 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, code, result.stderr);
  for (const name of Object.keys(files)) assert.equal(sha(readFileSync(join(dir, name))), pins[name]);
  return result.stdout && JSON.parse(result.stdout);
}

const round = (candidate, number) => ({ number, candidateSha256: sha(candidate), authorIds: ['operator'], evidence: [], receipts: [] });
function ledger(runId, ids, candidates = [a, b]) {
  return { kind: 'bounded-review-round-ledger', schemaVersion: 1, runId, roundCap: 2,
    findings: ids.map(id => ({ id, level: 'required', findingSha256: sha(`finding:${id}`), closureCriterionSha256: sha(`criterion:${id}`) })),
    rounds: candidates.map((bytes, index) => round(bytes, index + 1)),
  };
}

function receipt(record, number, id, verdict, options = {}) {
  const round = record.rounds[number - 1];
  const { level, ...finding } = record.findings.find(row => row.id === id);
  const pins = { ...finding, runId: record.runId, round: number, candidateSha256: round.candidateSha256 };
  const evidenceSha256 = options.evidence ? sha(options.evidence) : null;
  if (evidenceSha256) round.evidence.push({ ...pins, evidenceSha256 });
  const row = { ...pins, reviewerId: 'independent-reviewer', verdict, evidenceSha256, ...options.receipt };
  round.receipts.push(row);
  return row;
}

const snapshot = (candidate, record) => freeze({ 'candidate.txt': candidate, 'ledger.json': json(record) });
function review(t, frozen, code = 1) {
  const output = replay(t, roundsTool, frozen, { args: ['candidate.txt', 'ledger.json'], code });
  if (code === 2) return output;
  assert.equal(output.candidateSha256, frozen.pins['candidate.txt']);
  assert.equal(output.ledgerSha256, frozen.pins['ledger.json']);
  const archived = JSON.parse(frozen.files['ledger.json']);
  assert.equal(output.runId, archived.runId);
  for (const round of output.rounds) {
    const input = archived.rounds[round.number - 1];
    assert.equal(round.candidateSha256, input.candidateSha256);
    for (const { id, receipt, evidence } of round.results) {
      assert.deepEqual(receipt, input.receipts.find(row => row.id === id) ?? null);
      assert.deepEqual(evidence, input.evidence.find(row => row.id === id) ?? null);
    }
  }
  return output;
}
const statuses = (output, number) => Object.fromEntries(output.rounds[number - 1].results.map(row => [row.id, row.status]));
function atCap(output, remaining) {
  assert.equal(output.status, 'budget-exhausted');
  assert.equal(output.rounds.length, 2);
  assert.equal(output.roundCap, 2);
  assert.deepEqual(output.remainingRequiredIds, remaining);
  assert.equal(Object.hasOwn(output, 'nextRound'), false);
}

function resume(output) {
  return { runId: output.runId, round: output.rounds.at(-1).number, candidateSha256: output.candidateSha256,
    ledgerSha256: output.ledgerSha256, remaining: output.rounds.at(-1).results
      .filter(row => output.remainingRequiredIds.includes(row.id)).map(({ id, status }) => ({ id, status })) };
}

test('a blocked transfer and a pending local review have separate restart reasons; neither clears a capped review', t => {
  const transfer = freeze({ 'transfer.json': json({ kind: 'data-scope-handoff', schemaVersion: 1,
    checkedAt: '2026-01-01T00:00:00Z', decision: null,
    proposal: { artifactId: 'synthetic-table', artifactRevision: sha(b), transformationId: 'none',
      transformationRevision: 'v1', intendedUseId: 'review', recipientIds: ['external-review'] },
  }) });
  const checkTransfer = archive => replay(t, transferTool, archive, { stdin: 'transfer.json', code: 1 });
  const proposed = checkTransfer(transfer);
  assert.equal(proposed.inputSha256, transfer.pins['transfer.json']);
  assert.equal(proposed.status, 'blocked');
  assert.deepEqual(proposed.blockers, [{ reason: 'decision-missing' }]);
  assert.equal(proposed.proposal.artifactRevision, sha(b));

  const current = ledger('current-run', ['units', 'labels', 'count'], [b]);
  const pendingArchive = snapshot(b, current);
  const pending = review(t, pendingArchive);
  assert.equal(pending.status, 'pending');
  const restart = resume(pending);
  assert.deepEqual(restart, { runId: 'current-run', round: 1, candidateSha256: proposed.proposal.artifactRevision,
    ledgerSha256: pendingArchive.pins['ledger.json'], remaining: ['units', 'labels', 'count'].map(id => ({ id, status: 'missing' })) });
  assert.deepEqual(resume(review(t, structuredClone(pendingArchive))), restart);
  assert.deepEqual(checkTransfer(structuredClone(transfer)), proposed);

  const other = ledger('other-run', ['units'], [b, b]);
  const foreign = receipt(other, 2, 'units', 'closed', { evidence: 'Other run result.' });
  assert.equal(review(t, snapshot(b, other), 0).status, 'required-closures-recorded');
  current.rounds.push(round(b, 2));
  current.rounds[1].evidence.push(...other.rounds[1].evidence);
  current.rounds[1].receipts.push(foreign);
  receipt(current, 2, 'labels', 'partial');
  const exhausted = review(t, snapshot(b, current));
  atCap(exhausted, ['units', 'labels', 'count']);
  assert.deepEqual(statuses(exhausted, 2), { units: 'stale-receipt', labels: 'partial', count: 'missing' });
  assert.equal(foreign.candidateSha256, exhausted.candidateSha256);
  assert.notEqual(foreign.runId, exhausted.runId);
});

test('a design blocker carries into code review; operator rerun cannot occupy the independent slot', t => {
  const record = ledger('design-to-code', ['missing-boundary']);
  const design = receipt(record, 1, 'missing-boundary', 'open', { receipt: { stage: 'design' } });
  const operator = receipt(record, 2, design.id, 'closed', { evidence: 'Operator reran the boundary check.',
    receipt: { stage: 'code', reviewerId: 'OPERATOR' } });
  const selfReview = review(t, snapshot(b, record));
  atCap(selfReview, [design.id]);
  assert.deepEqual(statuses(selfReview, 1), { 'missing-boundary': 'open' });
  assert.deepEqual(statuses(selfReview, 2), { 'missing-boundary': 'reviewer-is-author' });
  assert.equal(design.findingSha256, operator.findingSha256);
  assert.equal(design.closureCriterionSha256, operator.closureCriterionSha256);

  // Independent attempts are a separate record, not a rewrite of the operator snapshot.
  const independent = structuredClone(record);
  independent.rounds.forEach(round => { round.receipts = []; });
  receipt(independent, 1, design.id, 'closed', { receipt: { runId: 'previous-design-run', stage: 'design' } });
  receipt(independent, 2, design.id, 'unavailable', { receipt: { stage: 'code' } });
  const exhausted = review(t, snapshot(b, independent));
  atCap(exhausted, [design.id]);
  assert.deepEqual(statuses(exhausted, 1), { 'missing-boundary': 'stale-receipt' });
  assert.deepEqual(statuses(exhausted, 2), { 'missing-boundary': 'unavailable' });
  assert.equal(exhausted.rounds[1].results[0].evidence.evidenceSha256, operator.evidenceSha256);
});

function editScope(t, base, candidate, edits, code) {
  const sourceSha256 = sha(base);
  const work = json({ schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256, candidateSha256: sha(candidate), edits });
  const scope = json({ schemaVersion: 1, kind: 'copyedit-claim-scope', sourceSha256, worklistSha256: sha(work),
    resultsSpan: { start: base.indexOf('## Results'), end: base.length },
    meaningDecisions: edits.map(({ id }) => ({ editId: id, reviewerId: 'editor', meaning: 'wording-only' })),
  });
  const bundle = freeze({ 'base.md': base, 'candidate.md': candidate, 'edits.json': work, 'scope.json': scope });
  const report = replay(t, scopeTool, bundle, { code });
  assert.equal(report.sourceSha256, bundle.pins['base.md']);
  assert.equal(report.candidateSha256, bundle.pins['candidate.md']);
  assert.equal(report.worklistSha256, bundle.pins['edits.json']);
  assert.equal(report.scopeSha256, bundle.pins['scope.json']);
  return report;
}

function edit(base, id, before, after) {
  const start = base.indexOf(before); // ASCII fixtures: string and byte offsets coincide.
  assert.ok(start >= 0);
  return { id, start, end: start + before.length, before, after, decision: 'approved' };
}

test('a new round-two out-of-scope edit does not disappear behind a closure or exhaustion', t => {
  const base = '## Methods\nToy protocol.\n## Results\nToy count: 2.\n';
  const wording = edit(base, 'count-wording', 'Toy count: 2.', 'Count: 2.');
  const first = base.replace(wording.before, wording.after);
  const extra = edit(first, 'method-label', 'Toy protocol.', 'Other protocol.');
  const second = first.replace(extra.before, extra.after);
  const allowed = editScope(t, base, first, [wording], 0);
  assert.equal(allowed.status, 'checks-passed');
  const violation = editScope(t, first, second, [extra], 1);
  assert.equal(allowed.candidateSha256, violation.sourceSha256);
  assert.equal(violation.status, 'not-ready');
  assert.equal(violation.copyedit.status, 'declared-copyedits-match');
  assert.deepEqual(violation.findings, [{ code: 'edit-outside-results-scope', editId: extra.id, start: extra.start, end: extra.end }]);

  const record = ledger('scoped-review', ['count-wording', 'units', 'method-scope'], [first, second]);
  receipt(record, 1, 'count-wording', 'open');
  receipt(record, 1, 'units', 'closed', { evidence: 'Older units check.', receipt: { candidateSha256: sha(base) } });
  receipt(record, 2, 'count-wording', 'closed', { evidence: 'Wording checked on the final candidate.' });
  receipt(record, 2, 'units', 'unavailable');
  receipt(record, 2, 'method-scope', 'blocked', { evidence: json(violation) });
  const exhausted = review(t, snapshot(second, record));
  assert.equal(exhausted.rounds[0].candidateSha256, allowed.candidateSha256);
  assert.equal(exhausted.candidateSha256, violation.candidateSha256);
  assert.equal(statuses(exhausted, 1).units, 'stale-receipt');
  assert.deepEqual(statuses(exhausted, 2), { 'count-wording': 'declared-closed', units: 'unavailable', 'method-scope': 'blocked' });
  assert.equal(exhausted.rounds[1].results[2].evidence.evidenceSha256, sha(json(violation)));
  atCap(exhausted, ['units', 'method-scope']);
});

test('partial closure at the cap retains the unresolved stale finding instead of declaring readiness', t => {
  const record = ledger('partial-closure', ['labels', 'units']);
  receipt(record, 1, 'labels', 'open');
  receipt(record, 1, 'units', 'unavailable');
  receipt(record, 2, 'labels', 'closed', { evidence: 'Final labels check.' });
  receipt(record, 2, 'units', 'closed', { evidence: 'Only checked on A.', receipt: { candidateSha256: sha(a) } });
  const exhausted = review(t, snapshot(b, record));
  atCap(exhausted, ['units']);
  assert.equal(statuses(exhausted, 1).units, 'unavailable');
  assert.deepEqual(statuses(exhausted, 2), { labels: 'declared-closed', units: 'stale-receipt' });
  assert.equal(exhausted.rounds[1].results[1].receipt.candidateSha256, exhausted.rounds[0].candidateSha256);
});

test('an intermittent mismatch on A is not confirmed on B when replay is blocked and independent review is pending', t => {
  const record = ledger('mismatch-replay', ['mismatch', 'independent-check']);
  const observation = json({ revision: sha(a), trials: ['matched', 'mismatched'], disposition: 'intermittent' });
  const historical = receipt(record, 1, 'mismatch', 'open', { evidence: observation });
  receipt(record, 2, 'mismatch', 'blocked', { receipt: { reason: 'replay-input-unavailable' } });

  const frozen = freeze({ ...snapshot(b, record).files, 'revision-a.txt': a, 'observation-a.json': observation });
  const initial = review(t, frozen);
  const restored = JSON.parse(JSON.stringify(frozen));
  const restarted = review(t, restored);
  assert.deepEqual(restarted, initial);
  atCap(restarted, ['mismatch', 'independent-check']);
  const [replay, independent] = restarted.rounds[1].results;
  assert.equal(restored.pins['observation-a.json'], historical.evidenceSha256);
  assert.deepEqual(JSON.parse(restored.files['observation-a.json']), { revision: restored.pins['revision-a.txt'],
    trials: ['matched', 'mismatched'], disposition: 'intermittent' });
  assert.equal(restarted.rounds[0].candidateSha256, restored.pins['revision-a.txt']);
  assert.equal(restarted.rounds[0].results[0].status, 'open');
  assert.equal(restarted.rounds[0].results[0].evidence.evidenceSha256, historical.evidenceSha256);
  assert.notEqual(historical.candidateSha256, restarted.candidateSha256);
  assert.equal(replay.receipt.candidateSha256, restarted.candidateSha256);
  assert.equal(replay.receipt.reason, 'replay-input-unavailable');
  assert.equal(replay.receipt.evidenceSha256, null);
  assert.equal(replay.evidence, null);
  assert.equal(independent.receipt, null);
  assert.deepEqual(resume(restarted), { runId: 'mismatch-replay', round: 2, candidateSha256: frozen.pins['candidate.txt'],
    ledgerSha256: frozen.pins['ledger.json'], remaining: [
      { id: 'mismatch', status: 'blocked' }, { id: 'independent-check', status: 'missing' },
    ] });
  for (const name of Object.keys(frozen.files)) {
    const altered = { ...frozen, files: { ...frozen.files, [name]: `${frozen.files[name]} ` } };
    assert.throws(() => review(t, altered), { message: new RegExp(`Restart pin mismatch: ${name}`) });
  }
  // Check the same finding's independent attempts separately; they do not replace the B replay record.
  const attempts = ledger('mismatch-independent-attempts', ['mismatch']);
  attempts.rounds[0].receipts.push(historical);
  receipt(attempts, 2, 'mismatch', 'unavailable');
  const exhausted = review(t, snapshot(b, attempts));
  atCap(exhausted, ['mismatch']);
  assert.deepEqual(statuses(exhausted, 1), { mismatch: 'stale-receipt' });
  assert.deepEqual(statuses(exhausted, 2), { mismatch: 'unavailable' });

  record.rounds.push({ ...record.rounds[1], number: 3 });
  assert.equal(review(t, snapshot(b, record), 2), '');
});
