import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  attemptGate, batchGate, cleanupPlan, inventory, manuscript, reconcileReceipt, recoveryExercise,
  recoveryTriage, resumeQueries, sha,
} from '../../../skills/research-checkpoint-resume/scripts/check-checkpoint-stewardship.mjs';

const bytes = text => Buffer.from(text, 'utf8');
function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'stewardship-10-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, path: name => join(root, name) };
}

test('memory audit distinguishes source backlog, dangling pointers and duplicate bytes, with no out-of-scope read', () => {
  const notes = new Map([['canonical.md', bytes('heading')], ['a.md', bytes('tone blue')],
    ['b.md', bytes('tone red')], ['c.md', bytes('tone blue')]]);
  const before = [...notes].map(([k, v]) => [k, Buffer.from(v)]);
  const calls = [];
  const findings = [{ path: 'a.md', locator: 'line 1', finding: 'blue' },
    { path: 'b.md', locator: 'line 1', finding: 'red' }, { path: 'c.md', locator: 'line 1', finding: 'blue' }];
  const links = [{ from: 'canonical.md', target: 'concept.md' }];
  const report = inventory({ allowed: [...notes.keys(), 'concept.md'],
    manifest: [...notes.keys(), 'concept.md', '../outside.md'],
    sources: [{ path: 'capture-a', indexed: true }, { path: 'capture-b', indexed: false }],
    references: { links, read(path) {
      assert.notEqual(path, '../outside.md');
      calls.push(path);
      return notes.get(path);
    } }, merge: { destination: 'canonical.md', findings } });
  assert.deepEqual(calls, [...notes.keys(), 'concept.md']);
  assert.deepEqual(report, { missing: ['concept.md'], excluded: ['../outside.md'],
    duplicates: [{ paths: ['a.md', 'c.md'], sha256: sha(bytes('tone blue')) }],
    backlog: ['capture-b'], dangling: links,
    merge: { destination: 'canonical.md', findings, state: 'proposed', retainOriginals: true } });
  assert.deepEqual([...notes], before);
});

test('frozen run skips completed query and reopens only screening bound to changed export', () => {
  const old = sha('old export'), fresh = sha('new export');
  assert.deepEqual(resumeQueries([{ id: 'q1', state: 'completed' }, { id: 'q2', state: 'failed' }],
    [{ id: 's1', exportId: 'a', sha256: old }, { id: 's2', exportId: 'b', sha256: old }],
    new Map([['a', fresh], ['b', old]])), {
    queries: [{ id: 'q1', action: 'skip' }, { id: 'q2', action: 'keep-open' }],
    screening: [{ id: 's1', action: 'reopen' }, { id: 's2', action: 'unchanged' }],
  });
});

test('batch two stays unstarted without an exact prior-batch review binding', () => {
  const input = { batch: 1, inputSha256: sha('batch one') };
  assert.deepEqual(batchGate(input), { next: 'unstarted', reason: 'missing-review' });
  assert.deepEqual(batchGate({ ...input, review: { batch: 1, inputSha256: sha('other'), decision: 'continue' } }),
    { next: 'unstarted', reason: 'review-binding-mismatch' });
  assert.equal(batchGate({ ...input, review: { ...input, decision: 'continue' } }).next, 'eligible-for-handoff');
});

test('an interrupted attempt is inspected by exact ID; another attempt cannot release the hold', () => {
  const input = { id: 'attempt-1', launched: true, disposition: { attemptId: 'attempt-2', sha256: sha('record') } };
  assert.deepEqual(attemptGate(input), { state: 'recovery-required', inspectAttempt: 'attempt-1', duplicateLaunch: 'blocked' });
  assert.deepEqual(attemptGate({ ...input, disposition: { ...input.disposition, attemptId: input.id } }),
    { state: 'review-records', inspectAttempt: 'attempt-1', duplicateLaunch: 'not-authorized' });
});

test('manuscript handoff preserves revision history and separates missing results, stale review and authority', () => {
  const figure = sha('new figure'), methods = sha('methods');
  const input = { revision: 'draft-2', owner: 'draft-owner', approvedMethods: true,
    resultsPresent: false, priorDecisions: [{ revision: 'draft-1', decision: 'methods approved' }],
    priorBuild: { revision: 'draft-1', status: 'pass', sha256: sha('build receipt') },
    bindings: [{ input: 'figure', sha256: sha('old figure'), review: 'review-figure' },
      { input: 'methods', sha256: methods, review: 'review-methods' }],
    current: new Map([['figure', figure], ['methods', methods]]) };
  const report = manuscript(input);
  assert.deepEqual(report, { revision: 'draft-2', priorDecisions: input.priorDecisions,
    held: [{ input: 'figure', review: 'review-figure', state: 'reopened' }],
    priorBuild: { receipt: input.priorBuild, state: 'historical' }, resultsDrafting: 'blocked', submission: 'blocked',
    next: [{ action: 'supply-results', owner: 'draft-owner', scope: 'results' },
      { action: 'review-figure', owner: 'draft-owner', scope: 'figure' }] });
  const currentBindings = [{ ...input.bindings[0], sha256: figure }, input.bindings[1]];
  const ready = { ...input, bindings: currentBindings, resultsPresent: true };
  assert.equal(manuscript(ready).resultsDrafting, 'eligible-for-review');
  assert.equal(manuscript(ready).submission, 'blocked');
  assert.equal(manuscript({ ...ready, submissionAuthority: { revision: 'draft-1', sha256: sha('decision record') } }).submission, 'blocked');
});

test('five-file dry-run keeps a referenced intermediate and only flags loose scratch', t => {
  const { root, path } = sandbox(t);
  const files = [['draft', 'deliverable'], ['figure', 'asset'], ['run', 'intermediate'], ['receipt', 'record'],
    ['scratch', 'scratch']].map(([path, role]) => ({ path, role }));
  for (const row of files) writeFileSync(path(row.path), row.role);
  const list = () => readdirSync(root).sort().map(name => [name, readFileSync(path(name), 'utf8')]);
  const before = list();
  assert.deepEqual(cleanupPlan(files, ['run']), files.map(({ path }) => ({ path, action: path === 'scratch' ? 'review' : 'keep' })));
  assert.deepEqual(cleanupPlan(files, ['run', 'scratch']).filter(row => row.action === 'review'), []);
  assert.deepEqual(list(), before);
});

test('a missing local checkpoint stops recovery; restoration matches frozen bytes, not the prevention retest', t => {
  const { path } = sandbox(t);
  const snapshot = new Map([['checkpoint', bytes('revision 1')], ['output', bytes('sorted cards')]]);
  for (const [name, data] of snapshot) writeFileSync(path(name), data);
  const baseline = [...snapshot].map(([name, data]) => ({ name, sha256: sha(data) }));
  const read = name => {
    assert.ok(snapshot.has(name));
    try { return readFileSync(path(name)); }
    catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
  };
  const input = { checkpointName: 'checkpoint', baseline, read, preventionOwner: 'exercise-owner' };
  unlinkSync(path('checkpoint'));
  assert.deepEqual(recoveryExercise(input), { state: 'stop', reason: 'checkpoint-missing' });
  writeFileSync(path('checkpoint'), snapshot.get('checkpoint'), { flag: 'wx' });
  assert.deepEqual(recoveryExercise(input), { state: 'baseline-matched', issues: [],
    preventionRetest: { owner: 'exercise-owner', state: 'open' } });
  writeFileSync(path('output'), 'wrong bytes');
  assert.deepEqual(recoveryExercise(input).issues, [{ name: 'output', reason: 'changed-or-unreadable' }]);
});

test('truncated checkpoint and conflicting artifacts retain exact known facts and block replay and closure', () => {
  const artifacts = [{ name: 'sheet', revision: 'r1', sha256: sha('sheet') },
    { name: 'report', revision: 'r2', sha256: sha('report') }];
  assert.deepEqual(recoveryTriage({ checkpoint: bytes('{"state":"complete","revision":'), artifacts }), {
    facts: artifacts, unknowns: ['checkpoint-state', 'authoritative-revision'], replay: 'blocked', closure: 'blocked',
  });
});

test('retry after a staged partial publishes exactly one complete receipt and leaves all other bytes alone', t => {
  const { root, path } = sandbox(t);
  const abandoned = 'toy-sort-00000000-0000-4000-8000-000000000000.stage';
  writeFileSync(path(abandoned), '{');
  writeFileSync(path('unrelated'), 'keep');
  const complete = bytes('{"status":"done"}\n');
  const expected = { state: 'matched', receipt: 'toy-sort.receipt', sha256: sha(complete), abandoned: [abandoned] };
  assert.deepEqual(reconcileReceipt(root, 'toy-sort', complete), expected);
  assert.deepEqual(reconcileReceipt(root, 'toy-sort', complete), expected);
  assert.deepEqual(reconcileReceipt(root, 'toy-sort', bytes('different')), { state: 'conflict', abandoned: [abandoned] });
  assert.deepEqual(readdirSync(root).sort(), [abandoned, expected.receipt, 'unrelated']);
  assert.deepEqual(readFileSync(path(expected.receipt)), complete);
  assert.equal(readFileSync(path(abandoned), 'utf8'), '{');
  assert.equal(readFileSync(path('unrelated'), 'utf8'), 'keep');
});
