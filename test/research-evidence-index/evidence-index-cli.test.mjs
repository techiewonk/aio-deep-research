import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const skill = new URL('../../skills/research-evidence-index/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/query-evidence-index.mjs', skill));
const fixture = name => readFileSync(new URL(`assets/${name}`, skill));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('standalone CLI returns the scoped index without modifying snapshots, queries, or a sibling task record', t => {
  const workspace = mkdtempSync(join(realpathSync(process.env.AIO_TEST_SCRATCH || tmpdir()), 'evidence-index-cli-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const files = new Map([
    ['snapshot.json', fixture('example-snapshot.json')], ['query.json', fixture('example-query.json')],
    ['tasks.json', Buffer.from('{"tasks":[{"id":"independent","state":"open"}]}\n')],
  ]);
  for (const [name, bytes] of files) writeFileSync(join(workspace, name), bytes, { flag: 'wx' });
  const pin = sha(files.get('snapshot.json'));
  const run = (snapshot = 'snapshot.json', expected = pin) => spawnSync(process.execPath,
    [checker, 'query', workspace, snapshot, expected, 'query.json'],
    { shell: false, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 });
  const observed = run();
  assert.ifError(observed.error);
  assert.equal(observed.status, 0, observed.stderr);
  const { result, snapshotSha256, querySha256 } = JSON.parse(observed.stdout);
  assert.equal(snapshotSha256, pin);
  assert.equal(querySha256, sha(files.get('query.json')));
  assert.deepEqual(result.links.map(row => row.relation), ['contradiction', 'empirical-support']);
  assert.deepEqual(result.findings, [{ linkId: 'orphan-claim', reason: 'orphan-endpoint' }]);
  assert.equal(run().stdout, observed.stdout);
  for (const invalid of [run('../snapshot.json'), run('snapshot.json', '0'.repeat(64))]) {
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
  }
  assert.deepEqual(readdirSync(workspace).sort(), [...files.keys()].sort());
  for (const [name, bytes] of files) assert.deepEqual(readFileSync(join(workspace, name)), bytes);
});
