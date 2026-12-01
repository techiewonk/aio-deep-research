import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const before = 'The gain was 2.0% [@trial], with $x>0$.';
const after = 'We observed a gain of 2.0% [@trial], with $x>0$.';
const prefix = 'Résumé\n';
const source = `${prefix}${before}\n${before}\n`;
const first = { id: 'one', start: Buffer.byteLength(prefix), end: Buffer.byteLength(prefix + before), before, after, decision: 'approved' };
const second = { ...first, id: 'two', start: first.end + 1, end: first.end + 1 + Buffer.byteLength(before), decision: 'declined' };

function run(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-copyedit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (candidate, edits, overrides = {}) => {
    const paths = ['source.md', 'candidate.md', 'work.json'].map(name => join(dir, name));
    const input = { schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256: sha(source), candidateSha256: sha(candidate), edits, ...overrides };
    [source, candidate, JSON.stringify(input)].forEach((value, i) => writeFileSync(paths[i], value));
    const result = spawnSync(process.execPath, [script, ...paths], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
  };
}

test('exact byte spans distinguish repeated text and preserve declined and pending changes', t => {
  const check = run(t);
  const approved = `${prefix}${after}\n${before}\n`;
  assert.equal(check(approved, [first, second]).report.status, 'declared-copyedits-match');
  const wrongOccurrence = check(`${prefix}${before}\n${after}\n`, [first, second]);
  assert.equal(wrongOccurrence.status, 1);
  assert.deepEqual(wrongOccurrence.report.findings, [{ code: 'candidate-outside-approved-edits' }]);
  const pending = check(approved, [first, { ...second, decision: 'pending' }]);
  assert.equal(pending.status, 1);
  assert.deepEqual(pending.report.findings, [{ code: 'author-decisions-pending' }]);
});

test('the approved occurrence cannot carry forward on stale bytes, offsets, or an unrelated citation change', t => {
  const check = run(t);
  const approved = `${prefix}${after}\n${before}\n`;
  const stale = check(approved, [first, second], { sourceSha256: sha(source.replace('Résumé', 'Resume')) });
  assert.equal(stale.status, 1);
  assert.ok(stale.report.findings.some(row => row.code === 'revision-mismatch'));
  const offset = check(approved, [{ ...first, start: first.start + 1, end: first.end + 1 }, second]);
  assert.equal(offset.status, 1);
  assert.ok(offset.report.findings.some(row => row.code === 'source-span-mismatch' && row.editId === first.id));
  const unrelatedCitation = check(`${prefix}${after}\n${before.replace('@trial', '@out-of-scope')}\n`, [first, second]);
  assert.equal(unrelatedCitation.status, 1);
  assert.deepEqual(unrelatedCitation.report.findings.map(row => row.code),
    ['candidate-outside-approved-edits', 'protected-document-tokens-changed']);
});

test('approval does not bypass literal checks for changed values, citation keys, or inline math', t => {
  const check = run(t);
  for (const text of [after.replace('2.0%', '2.1%'), after.replace('@trial', '@other'), after.replace('$x>0$', '$x<0$')]) {
    const result = check(`${prefix}${text}\n${before}\n`, [{ ...first, after: text }, second]);
    assert.equal(result.status, 1);
    assert.deepEqual(result.report.findings.map(row => row.code), ['protected-tokens-changed', 'protected-document-tokens-changed']);
  }
});
