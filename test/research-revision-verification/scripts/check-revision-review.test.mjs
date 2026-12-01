import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-revision-verification/scripts/check-revision-review.mjs', import.meta.url));
const candidate = 'Synthetic revised figure description';
const sha = value => createHash('sha256').update(value).digest('hex');
const candidateSha256 = sha(candidate);
const findingSha256 = 'a'.repeat(64);
const closureCriterionSha256 = 'b'.repeat(64);
const first = { id: 'units', findingSha256, closureCriterionSha256, level: 'required' };
const review = { id: 'units', reviewerId: 'Reviewer', candidateSha256, findingSha256, closureCriterionSha256, verdict: 'closed', evidenceSha256: 'c'.repeat(64) };
const fixture = { schemaVersion: 1, kind: 'revision-review-worklist', priorSha256: sha('Prior text'), candidateSha256, authorIds: ['Author'],
  findings: [first, { ...first, id: 'style', level: 'advisory' }], reviews: [review] };

function run(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-revision-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (input, text = candidate) => {
    const artifact = join(dir, 'candidate.md');
    const worklist = join(dir, 'review.json');
    writeFileSync(artifact, text);
    writeFileSync(worklist, JSON.stringify(input));
    const result = spawnSync(process.execPath, [script, artifact, worklist], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
  };
}

test('required closures bind exact candidate bytes and keep advisory findings visible', t => {
  const check = run(t);
  const good = check(fixture);
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(good.report.results.map(row => row.status), ['declared-closed', 'missing']);
  const revised = check(fixture, `${candidate}\n`);
  assert.equal(revised.status, 1);
  assert.equal(revised.report.results[0].status, 'candidate-mismatch');
});

test('rejects stale criteria, self-review, blocked findings and unsupported closure', t => {
  const check = run(t);
  for (const [changed, expected] of [[{ closureCriterionSha256: 'd'.repeat(64) }, 'stale'],
    [{ reviewerId: 'AUTHOR' }, 'reviewer-is-author'], [{ verdict: 'blocked' }, 'blocked'], [{ evidenceSha256: null }, 'evidence-not-recorded']]) {
    const result = check({ ...fixture, reviews: [{ ...review, ...changed }] });
    assert.equal(result.status, 1);
    assert.equal(result.report.results[0].status, expected);
  }
});
