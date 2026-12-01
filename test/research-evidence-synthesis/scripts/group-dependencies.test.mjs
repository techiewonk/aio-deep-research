import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-evidence-synthesis/scripts/group-dependencies.mjs', import.meta.url));
const source = (id, char, dependencies, dependencyReview = 'reviewed') => ({ id, sourceSha256: char.repeat(64), dependencies, dependencyReview });
const run = paths => {
  const { error, stdout, stderr, status } = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({
    schemaVersion: 1, kind: 'evidence-dependency-worklist', paths,
  }) });
  if (error) throw error;
  return { status, stderr, report: stdout ? JSON.parse(stdout) : null };
};

test('groups transitive source overlap without dropping paths or assuming independence', () => {
  const output = run([source('A', 'a', ['study:one']), source('B', 'b', ['study:one', 'cohort:one']),
    source('C', 'c', ['cohort:one'], 'unresolved'), source('copy', 'a', []), source('D', 'd', ['study:other'])]);
  assert.equal(output.status, 0);
  assert.equal(output.report.nominalPaths, 5);
  assert.equal(output.report.declaredGroups, 2);
  assert.deepEqual(output.report.unresolvedPaths, ['C']);
  assert.deepEqual(output.report.groups[0].evidencePaths.map(row => row.id), ['A', 'B', 'C', 'copy']);
  assert.deepEqual(output.report.groups[0].sharedDependencies, ['study:one', 'cohort:one']);
  assert.deepEqual(output.report.groups[0].sharedSourceRevisions, ['a'.repeat(64)]);
  assert.match(output.report.limits, /do not establish independence/);
});

test('refuses duplicate dependency declarations or repeated path IDs', () => {
  const only = source('A', 'a', ['study:one']);
  for (const rows of [[only, only], [{ ...only, dependencies: ['study:one', 'study:one'] }]]) {
    const outcome = run(rows);
    assert.equal(outcome.status, 1);
    assert.equal(outcome.report, null);
    assert.match(outcome.stderr, /duplicate/);
  }
});
