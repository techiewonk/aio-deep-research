import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-copyedit-claim-scope.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = tuple => sha(JSON.stringify(tuple));
const bytes = text => Buffer.byteLength(text);
const prefix = '# Résumé\r\n## Methods\r\nLabel: paired-sample\r\n## Results\r\n';
const wordingBefore = 'We recorded a gain of 2 units [@sample] in the trial.';
const wordingAfter = 'The trial recorded a gain of 2 units [@sample].';
const equation = 'Locked equation: $d=b-a$\r\n';
const tableInput = '\\input{tables/paired-summary}\r\n';
const last = 'The trial ended.';
const results = `${wordingBefore}\r\n${equation}${tableInput}${last}\r\n`;
const source = `${prefix}${results}## Discussion\r\nUnchanged.\r\n`;
const assertion = 'Every paired sample improved.';

function edit(id, before, after) {
  const start = bytes(source.slice(0, source.indexOf(before)));
  return { id, start, end: start + bytes(before), before, after, decision: 'approved' };
}
const wording = edit('wording', wordingBefore, wordingAfter);
const addition = edit('addition', last, `${last} ${assertion}`);
const label = edit('label', 'Label: paired-sample', 'Label: independent-sample');
const locked = edit('equation', equation, equation.replace('$d=b-a$', '$d=a-b$'));
const lockedSpan = { start: locked.start, end: locked.end, before: equation };
const wordingCandidate = source.replace(wording.before, wording.after);
const substantiveCandidate = wordingCandidate.replace(addition.before, addition.after);
const assertStart = bytes(substantiveCandidate.slice(0, substantiveCandidate.indexOf(assertion)));
const wordingDecision = editId => ({ editId, reviewerId: 'synthetic-editor', meaning: 'wording-only' });
const substantiveDecision = { editId: addition.id, reviewerId: 'synthetic-editor', meaning: 'substantive', claimId: 'all-pairs', claimStart: assertStart };
const claim = { id: 'all-pairs', text: assertion, kind: 'measured' };
// A separate synthetic result listing both pairs, available only in the reviewed case.
const pairResults = '[{"delta":1},{"delta":3}]';
const evidence = { id: 'fixture', kind: 'measured-result', sourceRevision: sha(pairResults), locator: 'whole fixture', access: 'available', contentSha256: sha(pairResults) };
const pinReview = (candidateRevision, text = assertion) => ({ claimId: claim.id, evidenceId: evidence.id, reviewerId: 'synthetic-evidence-reviewer',
  claimSha256: digest([claim.id, candidateRevision, claim.kind, text]),
  evidenceSha256: digest([evidence.id, evidence.kind, evidence.sourceRevision, evidence.locator, evidence.access, evidence.contentSha256]),
  judgment: 'supports' });
const claimWork = (reviews = [], overrides = {}) => ({ schemaVersion: 1, kind: 'claim-worklist', manuscriptRevision: sha(substantiveCandidate),
  claims: [claim], evidence: reviews.length ? [evidence] : [], reviews, ...overrides });

function checker(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-copyedit-scope-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return ({ candidate, edits, decisions = edits.map(row => wordingDecision(row.id)), claims,
    scopeBytes = JSON.stringify, scopeOverrides = {}, protectedSpan = lockedSpan }) => {
    const work = JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256: sha(source), candidateSha256: sha(candidate), edits,
      protectedSpan });
    const scope = scopeBytes({ schemaVersion: 1, kind: 'copyedit-claim-scope', sourceSha256: sha(source), worklistSha256: sha(work),
      resultsSpan: { start: bytes(prefix), end: bytes(prefix + results) }, meaningDecisions: decisions, ...scopeOverrides });
    const inputs = [source, candidate, work, scope, ...(claims === undefined ? [] : [typeof claims === 'string' ? claims : JSON.stringify(claims)])];
    const paths = ['source.md', 'candidate.md', 'edit.json', 'scope.json', 'claim.json'].slice(0, inputs.length).map(name => join(dir, name));
    paths.forEach((path, i) => writeFileSync(path, inputs[i]));
    const result = spawnSync(process.execPath, [script, ...paths], { encoding: 'utf8' });
    if (result.error) throw result.error;
    paths.forEach((path, i) => assert.deepEqual(readFileSync(path), Buffer.from(inputs[i])));
    return { status: result.status, stderr: result.stderr, report: result.stdout ? JSON.parse(result.stdout) : null };
  };
}

const finding = (code, { id, start, end }, extra = {}) => ({ code, editId: id, start, end, ...extra });

test('admits a declared Results-only wording revision while preserving unrelated bytes', t => {
  const run = checker(t);
  const accepted = run({ candidate: wordingCandidate, edits: [wording] });
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(accepted.report.status, 'checks-passed');
  assert.equal(accepted.report.sourceSha256, sha(source));
  assert.equal(accepted.report.candidateSha256, sha(wordingCandidate));
  assert.deepEqual(accepted.report.findings, []);
  assert.equal(accepted.report.claimCoverage, null);
  const missing = run({ candidate: wordingCandidate, edits: [wording], decisions: [] });
  assert.equal(missing.status, 1);
  assert.deepEqual(missing.report.findings, [finding('meaning-decision-needed', wording)]);
});

test('rejects a Methods label even when marked approved, and separately protects a locked Results equation', t => {
  const run = checker(t);
  const candidate = wordingCandidate.replace(label.before, label.after);
  const unauthorized = run({ candidate, edits: [label, wording] });
  assert.equal(unauthorized.status, 1);
  assert.equal(unauthorized.report.copyedit.status, 'declared-copyedits-match');
  assert.deepEqual(unauthorized.report.findings, [finding('edit-outside-results-scope', label)]);
  const undeclared = run({ candidate, edits: [wording] });
  assert.equal(undeclared.status, 1);
  assert.ok(undeclared.report.copyedit.findings.some(row => row.code === 'candidate-outside-approved-edits'));
  const math = run({ candidate: wordingCandidate.replace(locked.before, locked.after), edits: [wording, locked] });
  assert.equal(math.status, 1);
  assert.deepEqual(math.report.findings, []);
  assert.ok(math.report.copyedit.findings.some(row => row.code === 'protected-span-overlap' && row.editId === locked.id));
  const table = edit('table', tableInput, '');
  const removal = run({ candidate: wordingCandidate.replace(tableInput, ''), edits: [wording, table],
    protectedSpan: { start: table.start, end: table.end, before: table.before } });
  assert.equal(removal.status, 1);
  assert.deepEqual(removal.report.copyedit.findings,
    [{ editId: 'table', code: 'protected-span-overlap', start: table.start, end: table.end }]);
});

test('reports a new unsupported assertion independently of byte fidelity and requires an exact new evidence review', t => {
  const run = checker(t);
  const proposal = { candidate: substantiveCandidate, edits: [wording, addition], decisions: [wordingDecision(wording.id), substantiveDecision] };
  const unsupported = run({ ...proposal, claims: claimWork() });
  assert.equal(unsupported.status, 1);
  assert.equal(unsupported.report.copyedit.status, 'declared-copyedits-match');
  assert.deepEqual(unsupported.report.findings, [finding('current-claim-support-needed', addition, { claimId: claim.id, reviewStatus: 'review-needed' })]);
  const noReview = run(proposal);
  assert.equal(noReview.status, 1);
  assert.equal(noReview.report.findings[0].reviewStatus, 'not-recorded');
  const stale = run({ ...proposal, claims: claimWork([pinReview(sha(source), 'Some paired samples improved.')]) });
  assert.equal(stale.status, 1);
  assert.equal(stale.report.claimCoverage.claims[0].reviews[0].status, 'stale');
  const currentReview = pinReview(sha(substantiveCandidate));
  const staleEvidence = run({ ...proposal, claims: claimWork([currentReview], {
    evidence: [{ ...evidence, contentSha256: sha('[{"delta":1},{"delta":0}]') }],
  }) });
  assert.equal(staleEvidence.status, 1);
  assert.equal(staleEvidence.report.claimCoverage.claims[0].reviews[0].status, 'stale');
  const partial = run({ ...proposal, claims: claimWork([{ ...currentReview, judgment: 'partial' }]) });
  assert.equal(partial.status, 1);
  assert.equal(partial.report.findings[0].reviewStatus, 'review-finding-open');
  const reviewed = run({ ...proposal, claims: claimWork([currentReview]) });
  assert.equal(reviewed.status, 0, reviewed.stderr);
  assert.equal(reviewed.report.claimCoverage.claims[0].status, 'recorded-support');
  const unrelatedText = 'Some paired samples improved.';
  const mismatched = run({ ...proposal, claims: claimWork([pinReview(sha(substantiveCandidate), unrelatedText)], { claims: [{ ...claim, text: unrelatedText }] }) });
  assert.equal(mismatched.status, 1);
  assert.deepEqual(mismatched.report.findings, [finding('claim-span-mismatch', addition, { claimId: claim.id })]);
});

test('fails closed on stale pins and duplicate decision keys', t => {
  const run = checker(t);
  const proposal = { candidate: substantiveCandidate, edits: [wording, addition], decisions: [wordingDecision(wording.id), substantiveDecision] };
  for (const [input, message] of [
    [{ ...proposal, scopeOverrides: { worklistSha256: sha('{}') } }, /exact source and copyedit worklist/],
    [{ ...proposal, claims: claimWork([], { manuscriptRevision: sha(source) }) }, /exact candidate SHA-256/],
    [{ ...proposal, decisions: [...proposal.decisions, substantiveDecision] }, /duplicate meaning decision/],
    [{ ...proposal, claims: claimWork([pinReview(sha(source)), pinReview(sha(substantiveCandidate))]) }, /Duplicate claim\/evidence\/reviewer decision key/],
    [{ ...proposal, claims: JSON.stringify(claimWork()).replace('"reviews":', '"rev\\u0069ews":[],"reviews":') }, /Duplicate JSON object key/],
    [{ ...proposal, scopeBytes: scope => JSON.stringify(scope).replace('"meaningDecisions":', '"meaningDecisions":[],"meaningDecisions":') }, /Duplicate JSON object key/],
  ]) {
    const rejected = run(input);
    assert.equal(rejected.status, 1);
    assert.equal(rejected.report, null);
    assert.match(rejected.stderr, message);
  }
});
