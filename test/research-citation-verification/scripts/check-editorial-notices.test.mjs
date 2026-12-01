import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-citation-verification/scripts/check-editorial-notices.mjs', import.meta.url));
const revisionSha256 = 'a'.repeat(64);
const clean = { source: 'primary', checkedOn: '2026-11-20', matchedRevisionSha256: revisionSha256,
  evidenceSha256: 'b'.repeat(64), result: 'no-notice-recorded' };
const run = checks => {
  const { status, stdout, error } = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({
    kind: 'editorial-notice-worklist', schemaVersion: 1, bibliographySha256: 'c'.repeat(64), notBefore: '2026-11-01',
    asOf: '2026-11-28', requiredSources: ['primary', 'secondary'], references: [{ id: 'reference', revisionSha256, checks }],
  }) });
  if (error) throw error;
  return { status, report: stdout ? JSON.parse(stdout) : null };
};
const other = { ...clean, source: 'secondary' };

test('requires current evidence for both declared editorial lookup sources', () => {
  assert.equal(run([clean, other]).report.status, 'recorded-checks-clear');
  for (const [lookup, disposition] of [[null, 'missing'], [{ result: 'failed' }, 'failed'], [{ result: 'ambiguous' }, 'ambiguous'],
    [{ checkedOn: '2026-10-31' }, 'outside-review-window'], [{ matchedRevisionSha256: 'd'.repeat(64) }, 'revision-unverified'],
    [{ evidenceSha256: null }, 'evidence-not-recorded']]) {
    const outcome = run([clean, ...(lookup ? [{ ...other, ...lookup }] : [])]);
    assert.equal(outcome.status, 1);
    assert.equal(outcome.report.references[0].status, 'unresolved');
    assert.equal(outcome.report.references[0].checks[1].status, disposition);
  }
});

test('does not erase a verified editorial notice when the other lookup reports none', () => {
  for (const result of ['retraction', 'correction', 'expression-of-concern']) {
    const outcome = run([clean, { ...other, result }]);
    assert.equal(outcome.status, 1);
    assert.equal(outcome.report.references[0].status, 'notice-needs-review');
    assert.equal(outcome.report.references[0].checks[1].status, result);
  }
});
