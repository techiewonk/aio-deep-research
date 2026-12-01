import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkRepositoryMiningUnits } from '../../../skills/research-study-design/scripts/check-repository-mining-units-replay.mjs';

const fixture = readFileSync(new URL('../../../skills/research-study-design/assets/repository-mining-units-replay.md', import.meta.url));
const checker = fileURLToPath(new URL('../../../skills/research-study-design/scripts/check-repository-mining-units-replay.mjs', import.meta.url));

function runChecker(input) {
  const result = spawnSync(process.execPath, [checker], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  return result;
}

test('original criterion: replay the three-repository snapshot with explicit metric limits', () => {
  const receipt = checkRepositoryMiningUnits(fixture);
  assert.deepEqual(checkRepositoryMiningUnits(fixture), receipt);
  assert.equal(receipt.fixtureSha256, '5970c64c81a38c57fd9c431db04d6163fab320b2a6c101cac0cece646313bb5a');
  assert.deepEqual(receipt.eligibleRefs, [
    { repo: 'toy-amber', ref: 'refs/heads/main', tip: 'tip-amber-1' },
    { repo: 'toy-blue', ref: 'refs/heads/trunk', tip: 'tip-blue-1' },
  ]);
  assert.deepEqual(receipt.window, {
    startInclusive: '2025-01-01T00:00:00Z', endExclusive: '2025-02-01T00:00:00Z',
  });
  assert.deepEqual(receipt.retainedCommits, [
    { commit: 'commit-01', repo: 'toy-amber', row: 'a1' },
    { commit: 'commit-02', repo: 'toy-amber', row: 'a2' },
    { commit: 'commit-03', repo: 'toy-blue', row: 'b2' },
  ]);
  const prose = fixture.toString('utf8');
  assert.match(prose, /count each exact commit ID once across repositories, retaining the first occurrence/);
  assert.match(prose, /does not measure productivity\. Squashing and commit granularity/);
  assert.match(prose, /uncommitted work is absent/);
});

test('consolidated criterion: enforce snapshot eligibility and report distinct descriptive units', () => {
  const result = runChecker(fixture);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt.repositoryCount, { unit: 'repository', candidates: 3, eligible: 2 });
  assert.deepEqual(receipt.commitCount, { unit: 'unique commit ID', value: 3 });
  assert.deepEqual(receipt.excludedRepositories, [{ repo: 'toy-fork', forkOf: 'toy-amber' }]);
  assert.deepEqual(receipt.excludedRows, [
    { row: 'a3', reason: 'outside-window' },
    { row: 'a4', reason: 'ref-mismatch' },
    { row: 'b1', reason: 'duplicate-commit', duplicateOf: 'a2' },
    { row: 'b3', reason: 'tip-mismatch' },
    { row: 'f1', reason: 'fork' },
  ]);
  assert.deepEqual(receipt.retainedCommits.map(({ row }) => row), ['a1', 'a2', 'b2']);
  assert.equal(receipt.interpretation, 'descriptive history only; not a measure of productivity or evidence of a causal effect');
});

test('fixture guard: accept CRLF checkout; reject changed pins and oversize input without a receipt', () => {
  const normalized = fixture.toString('utf8').replace(/\r\n/g, '\n');
  assert.deepEqual(checkRepositoryMiningUnits(Buffer.from(normalized.replace(/\n/g, '\r\n'))), checkRepositoryMiningUnits(fixture));
  for (const input of [
    Buffer.from(normalized.replace('tip-blue-1', 'tip-blue-2')),
    Buffer.from(normalized.replace('2025-02-01T00:00:00Z', '2025-02-02T00:00:00Z')),
  ]) {
    const result = runChecker(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /digest mismatch/);
  }
  const result = runChecker(Buffer.alloc(8193));
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /exceeds 8 KiB/);
});
