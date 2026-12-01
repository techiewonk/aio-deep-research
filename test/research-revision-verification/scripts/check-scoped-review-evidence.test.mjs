import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-revision-verification/scripts/check-scoped-review-evidence.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const cli = 'cli/help.txt';
const priorCli = Buffer.from('Usage: sample --summary\r\n');
const revisedCli = Buffer.from('Usage: sample --summary\n');
const files = new Map([
  [cli, priorCli],
  ['docs/guide.txt', Buffer.from('Synthetic guide to the summary option.\n')],
  ['layout.txt', Buffer.from('Synthetic module layout.\n')],
  ['changes.txt', Buffer.from('Synthetic change inventory.\n')],
]);

function fixture(t) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'scoped-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'artifacts');
  mkdirSync(join(root, 'cli'), { recursive: true });
  mkdirSync(join(root, 'docs'));
  for (const [path, bytes] of files) writeFileSync(join(root, path), bytes);
  const recordPath = join(dir, 'review.json');
  const record = { kind: 'scoped-review-evidence', schemaVersion: 1, batches: [
    { id: 'cli-architecture', lens: 'architecture', required: true, paths: [cli] },
    { id: 'cli-docs', lens: 'documentation', required: true, paths: [cli, 'docs/guide.txt'] },
    { id: 'layout', lens: 'architecture', required: true, paths: ['layout.txt'] },
    { id: 'change-inventory', lens: 'diff', required: true, paths: ['changes.txt'] },
    { id: 'optional-docs', lens: 'documentation', required: false, paths: ['docs/optional.txt'] },
  ], receipts: [] };
  const reads = paths => paths.map(path => ({ path, sha256: sha(files.get(path)) }));
  record.receipts = record.batches.slice(0, -1).map(batch => ({ id: batch.id, verdict: 'pass', reads: reads(batch.paths) }));
  record.receipts.push({ id: 'optional-docs', verdict: 'skipped', reads: [], reason: 'Optional appendix not reviewed.' });
  function run(raw = JSON.stringify(record)) {
    writeFileSync(recordPath, raw);
    const result = spawnSync(process.execPath, [script, root, recordPath], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.deepEqual(readFileSync(recordPath), Buffer.from(raw));
    const output = result.stdout ? JSON.parse(result.stdout) : null;
    if (output) assert.equal(output.recordSha256, sha(raw));
    return { code: result.status, output, stderr: result.stderr };
  }
  return { record, root, run };
}

const statuses = output => Object.fromEntries(output.results.map(row => [row.id, row.status]));

test('changing one CLI artifact invalidates only the two checks citing its exact bytes', t => {
  const { root, run } = fixture(t);
  const baseline = run();
  assert.equal(baseline.code, 0);
  assert.equal(baseline.output.status, 'clean');
  writeFileSync(join(root, cli), revisedCli);
  const revised = run();
  assert.equal(revised.code, 1);
  assert.equal(revised.output.status, 'blocked');
  assert.deepEqual(revised.output.blockingBatchIds, ['cli-architecture', 'cli-docs']);
  assert.deepEqual(statuses(revised.output), {
    'cli-architecture': 'stale-read', 'cli-docs': 'stale-read', layout: 'current',
    'change-inventory': 'current', 'optional-docs': 'optional-skipped',
  });
  assert.equal(revised.output.recordSha256, baseline.output.recordSha256);
  assert.deepEqual(revised.output.results.slice(2), baseline.output.results.slice(2));
  for (const check of revised.output.results.slice(0, 2)) {
    assert.deepEqual(check.reads[0], { path: cli, citedSha256: sha(priorCli), currentSha256: sha(revisedCli), status: 'stale-read' });
  }
  assert.deepEqual(revised.output.results[1].reads[1], baseline.output.results[1].reads[1]);
  assert.deepEqual(readFileSync(join(root, cli)), revisedCli);
});

test('missing required batch, changed head, and optional skip stay distinct', t => {
  const { record, root, run } = fixture(t);
  record.receipts = record.receipts.filter(receipt => receipt.id !== 'change-inventory');
  const missing = run();
  assert.equal(missing.code, 1);
  assert.deepEqual(missing.output.blockingBatchIds, ['change-inventory']);
  writeFileSync(join(root, cli), revisedCli);
  const { code, output } = run();
  assert.equal(code, 1);
  assert.equal(output.status, 'blocked');
  assert.deepEqual(statuses(output), {
    'cli-architecture': 'stale-read', 'cli-docs': 'stale-read', layout: 'current',
    'change-inventory': 'missing-path-batch', 'optional-docs': 'optional-skipped',
  });
  assert.deepEqual(output.results[3].uncitedPaths, ['changes.txt']);
  assert.equal(output.results[3].receipt, null);
  assert.deepEqual(output.results[4].receipt, record.receipts.at(-1));
});

test('partial reads, unrecorded optional lenses, and missing cited artifacts do not count as checks', t => {
  const { record, root, run } = fixture(t);
  record.receipts[1].reads.pop();
  record.receipts.pop();
  rmSync(join(root, 'layout.txt'));
  const { code, output } = run();
  assert.equal(code, 1);
  assert.deepEqual(statuses(output), {
    'cli-architecture': 'current', 'cli-docs': 'missing-path-batch', layout: 'missing-artifact',
    'change-inventory': 'current', 'optional-docs': 'missing-path-batch',
  });
  assert.deepEqual(output.results[1].uncitedPaths, ['docs/guide.txt']);
  assert.equal(output.results[2].reads[0].currentSha256, null);
});

test('findings and a stale optional read independently prevent a clean handoff', t => {
  const { record, root, run } = fixture(t);
  record.receipts[2].verdict = 'findings';
  const findings = run();
  assert.equal(findings.code, 1);
  assert.equal(statuses(findings.output).layout, 'findings');
  record.receipts[2].verdict = 'pass';
  record.batches.at(-1).paths = [cli];
  record.receipts.at(-1).verdict = 'pass';
  record.receipts.at(-1).reads = [{ path: cli, sha256: sha(revisedCli) }];
  assert.deepEqual(readFileSync(join(root, cli)), priorCli);
  const optional = run();
  assert.equal(optional.code, 1);
  assert.deepEqual(optional.output.blockingBatchIds, ['optional-docs']);
  assert.equal(statuses(optional.output)['optional-docs'], 'stale-read');
});

test('rejects duplicate JSON keys, duplicate receipts, out-of-batch reads and traversal paths', t => {
  const { record, run } = fixture(t);
  const raw = JSON.stringify(record).replace('"verdict":"pass"', String.raw`"verdict":"findings","verdict":"pass"`);
  const duplicate = run(raw);
  assert.equal(duplicate.code, 2);
  assert.match(duplicate.stderr, /Duplicate JSON object key/);
  record.receipts.push(record.receipts[0]);
  assert.equal(run().code, 2);
  record.receipts.pop();
  record.receipts[0].reads[0].path = 'changes.txt';
  assert.equal(run().code, 2);
  record.batches[0].paths = ['../review.json'];
  assert.equal(run().code, 2);
});
