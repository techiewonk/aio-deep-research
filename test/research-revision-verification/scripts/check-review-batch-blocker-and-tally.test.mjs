import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-revision-verification/scripts/check-review-batch-blocker-and-tally.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = record => Buffer.from(JSON.stringify(record));
const current = Buffer.from('Rows: 4\r\nUnits: not stated\r\nLabels: synthetic\r\n');
const prior = Buffer.from('Rows: 3\nUnits: not stated\n');
const methods = Buffer.from('Synthetic method notes.\n');
const anchor = { path: 'table.txt', sha256: sha(current), line: 2, text: 'Units: not stated' };
const finding = { id: 'table-units', line: 2, text: 'Units: not stated' };
const receipt = (bytes, findings = []) => ({ sha256: sha(bytes), findings });
const batch = (id, path, receipt, required = true) => ({ id, required, path, receipt });
const record = (...batches) => ({ kind: 'review-batch-blocker-and-tally', schemaVersion: 1, batches });
const statuses = result => result.results.map(({ id, status }) => [id, status]);

function fixture(t) {
  const base = realpathSync(tmpdir());
  const dir = mkdtempSync(join(base, 'review-batch-tally-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'artifact');
  const path = join(dir, 'record.json');
  mkdirSync(root);
  function put(relative, bytes) {
    const target = join(root, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  function run(raw, exit, expectedError) {
    writeFileSync(path, raw);
    const result = spawnSync(process.execPath, [script, root, path], { encoding: 'utf8', timeout: 10_000, maxBuffer: 2 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, exit, result.stderr || result.stdout);
    if (exit === 2) {
      assert.equal(result.stdout, '');
      assert.match(result.stderr, expectedError);
      return;
    }
    assert.equal(result.stderr, '');
    const output = JSON.parse(result.stdout);
    assert.equal(output.recordSha256, sha(raw));
    return output;
  }
  return { root, put, run };
}

test('original: one result separates absent optional and unreadable required scope and tallies only exact current findings', t => {
  const { root, put, run } = fixture(t);
  put('table.txt', current);
  const required = batch('required-methods', 'methods.txt', receipt(methods));
  put(required.path, methods);
  rmSync(join(root, required.path));
  mkdirSync(join(root, required.path)); // Deterministic non-file; no permission changes needed.
  const optional = batch('optional-cover', 'cover.txt', null, false);
  const staleOnly = { id: 'old-label', line: 1, text: 'Rows: 3' };
  const raw = json(record(required, optional,
    batch('table-review', 'table.txt', receipt(current, [finding, finding])),
    batch('units-review', 'table.txt', receipt(current, [finding])),
    batch('old-review', 'table.txt', receipt(prior, [staleOnly, { ...staleOnly, id: finding.id }]))));
  const output = run(raw, 1);
  assert.equal(output.status, 'blocked');
  assert.deepEqual(statuses(output), [['required-methods', 'unreadable-artifact'], ['optional-cover', 'optional-absent'],
    ['table-review', 'findings'], ['units-review', 'findings'], ['old-review', 'stale-read']]);
  assert.deepEqual(output.blockingBatchIds, ['required-methods', 'table-review', 'units-review', 'old-review']);
  assert.deepEqual(output.results[0], { id: required.id, required: true, path: required.path, status: 'unreadable-artifact',
    citedSha256: sha(methods), currentSha256: null });
  assert.deepEqual(output.results[1], { id: optional.id, required: false, path: optional.path, status: 'optional-absent',
    citedSha256: null, currentSha256: null });
  assert.equal(output.results.at(-1).citedSha256, sha(prior));
  assert.equal(output.results.at(-1).currentSha256, sha(current));
  assert.equal(output.currentFindingCount, 1);
  assert.deepEqual(output.currentFindings, [{ id: finding.id, anchor, batchIds: ['table-review', 'units-review'] }]);

  const unreadableOnly = run(json(record(required, optional, batch('table-review', 'table.txt', receipt(current)))), 1);
  assert.equal(unreadableOnly.status, 'blocked');
  assert.deepEqual(unreadableOnly.blockingBatchIds, [required.id]);
  assert.equal(unreadableOnly.currentFindingCount, 0);

  put('table.txt', Buffer.from('Rows: 4\nUnits: cases\n'));
  const changed = run(raw, 1);
  assert.equal(changed.status, 'blocked');
  assert.deepEqual(changed.results.slice(0, 2), output.results.slice(0, 2));
  assert.deepEqual(statuses(changed).slice(2), [['table-review', 'stale-read'], ['units-review', 'stale-read'], ['old-review', 'stale-read']]);
  assert.equal(changed.currentFindingCount, 0);
  assert.deepEqual(changed.currentFindings, []);
});

test('a nonblocking optional absence needs an absent path and no receipt', t => {
  const { put, run } = fixture(t);
  put('table.txt', current);
  const baseline = batch('table', 'table.txt', receipt(current));
  const optional = batch('optional-cover', 'cover.txt', null, false);
  const output = run(json(record(baseline, optional)), 0);
  assert.equal(output.status, 'clean');
  assert.deepEqual(statuses(output), [['table', 'current'], ['optional-cover', 'optional-absent']]);
  assert.deepEqual(output.blockingBatchIds, []);
  assert.deepEqual(statuses(run(json(record(baseline, { ...optional, receipt: receipt(methods) })), 1)).at(-1),
    ['optional-cover', 'missing-artifact']);
  put(optional.path, methods);
  assert.deepEqual(statuses(run(json(record(baseline, optional)), 1)).at(-1), ['optional-cover', 'missing-path-batch']);
});

test('finding identity does not merge different IDs at the same anchor or accept conflicting current anchors', t => {
  const { put, run } = fixture(t);
  put('table.txt', current);
  const runFindings = (extra, exit, error) => run(json(record(batch('table', 'table.txt', receipt(current, [finding, extra])))), exit, error);
  const output = runFindings({ ...finding, id: 'other-units' }, 1);
  assert.equal(output.currentFindingCount, 2);
  assert.deepEqual(output.currentFindings.map(row => row.anchor), [anchor, anchor]);
  runFindings({ ...finding, line: 3, text: 'Labels: synthetic' }, 2, /Conflicting current anchors/);
  runFindings({ ...finding, text: 'Wrong line text' }, 2, /does not match artifact text/);
});

test('malformed and out-of-policy input produces no readiness or tally result', t => {
  const { put, run } = fixture(t);
  const valid = batch('table', 'table.txt', receipt(current));
  const raw = json(record(valid));
  run(Buffer.from('{'), 2, /Invalid review batch JSON/);
  run(Buffer.from([0x22, 0xff, 0x22]), 2, /Could not read selected local input/);
  run(Buffer.from(raw.toString().replace('"required":true', String.raw`"required":false,"required":true`)), 2, /Duplicate JSON object key/);
  run(json(record(valid, valid)), 2, /Invalid or duplicate batch/);
  run(json(record({ ...valid, path: '../record.json' })), 2, /Invalid or duplicate batch/);
  run(json(record({ ...valid, receipt: { ...valid.receipt, command: 'not executable input' } })), 2, /Invalid receipt/);
  run(Buffer.alloc(1024 * 1024 + 1, 0x20), 2, /Input must be an ordinary file/);
  put('table.txt', Buffer.alloc(1024 * 1024 + 1));
  run(raw, 2, /Input must be an ordinary file/);
});
