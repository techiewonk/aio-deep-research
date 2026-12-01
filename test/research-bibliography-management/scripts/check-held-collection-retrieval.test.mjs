import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-collection-retrieval.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const [reed, loom, flint] = ['Reed:2031', 'Loom:2032', 'Flint:2033'].map((citationKey, i) => ({
  itemKey: `Local0${i + 1}`, citationKey,
}));
const failed = { itemKey: flint.itemKey };
const selection = collections => `${JSON.stringify({ schemaVersion: 1, collections }, null, 2)}\r\n`;
const snapshot = (entries, failures = []) => `${JSON.stringify({ schemaVersion: 1, entries, failures })}\n`;
const selected = selection([
  { collectionKey: 'Review', items: [reed, loom, flint] },
  { collectionKey: 'Followup', items: [reed] },
]);
const exported = snapshot([reed, loom], [failed]);

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-held-collection-retrieval-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const selectedPath = join(dir, 'selected.json');
  const exportPath = join(dir, 'export.json');
  return (request = selected, outcomes = exported, pins = {}) => {
    writeFileSync(selectedPath, request);
    writeFileSync(exportPath, outcomes);
    const result = spawnSync(process.execPath, [script, selectedPath, pins.selected ?? sha(request),
      exportPath, pins.exported ?? sha(outcomes)], { encoding: 'utf8', timeout: 20000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(selectedPath), Buffer.from(request));
    assert.deepEqual(readFileSync(exportPath), Buffer.from(outcomes));
    return result;
  };
}

function report(result, status = 1) {
  assert.equal(result.status, status, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejects(result, diagnostic) {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

test('three requested, two retrieved and one explicitly failed yields partial with the failed ID pending', t => {
  const check = fixture(t);
  const result = report(check());
  assert.deepEqual(result, {
    schemaVersion: 1, status: 'partial', selectedSha256: sha(selected), exportSha256: sha(exported),
    works: [reed, loom, flint],
    memberships: [
      { collectionKey: 'Review', itemKey: reed.itemKey },
      { collectionKey: 'Review', itemKey: loom.itemKey },
      { collectionKey: 'Review', itemKey: flint.itemKey },
      { collectionKey: 'Followup', itemKey: reed.itemKey },
    ],
    matched: [reed, loom],
    findings: [{ code: 'failed-item', itemKey: flint.itemKey, expectedKey: flint.citationKey }],
    counts: { requested: 3, retrieved: 2, failed: 1, omitted: 0 },
    pending: [{ itemKey: flint.itemKey, reason: 'failed' }],
  });
  assert.deepEqual(report(check()), result);
});

test('stale retrieval, omission, and unrequested outcomes remain distinct', t => {
  const stale = { ...reed, citationKey: 'reed:2031' };
  const extra = { itemKey: 'Other01', citationKey: 'Unrelated:2034' };
  const result = report(fixture(t)(selected, snapshot([stale, loom, extra], [{ itemKey: 'Other02' }])));
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.counts, { requested: 3, retrieved: 2, failed: 0, omitted: 1 });
  assert.deepEqual(result.pending, [{ itemKey: flint.itemKey, reason: 'omitted' }]);
  assert.deepEqual(result.matched, [loom]);
  assert.deepEqual(result.findings, [
    { code: 'stale-export-key', itemKey: reed.itemKey, expectedKey: reed.citationKey, exportedKey: stale.citationKey },
    { code: 'omitted-item', itemKey: flint.itemKey, expectedKey: flint.citationKey },
    { code: 'unselected-export-item', itemKey: extra.itemKey, exportedKey: extra.citationKey },
    { code: 'unselected-failure', itemKey: 'Other02', exportedKey: null },
  ]);
});

test('unambiguous replay is recorded, while zero retrieval or stale-only findings are blocked', t => {
  const check = fixture(t);
  assert.equal(report(check(selected, snapshot([reed, loom, flint])), 0).status, 'recorded');
  const zero = report(check(selected, snapshot([], [failed])));
  assert.equal(zero.status, 'blocked');
  assert.deepEqual(zero.counts, { requested: 3, retrieved: 0, failed: 1, omitted: 2 });
  const stale = report(check(selected, snapshot([{ ...reed, citationKey: 'reed:2031' }, loom, flint])));
  assert.equal(stale.status, 'blocked');
  assert.deepEqual(stale.counts, { requested: 3, retrieved: 3, failed: 0, omitted: 0 });
  assert.deepEqual(stale.pending, []);
});

test('replay validates the exact bytes of both inputs', t => {
  const check = fixture(t);
  rejects(check(selected.replaceAll('\r\n', '\n'), exported, { selected: sha(selected) }), /Selected-item snapshot SHA-256/);
  rejects(check(selected, exported.trimEnd(), { exported: sha(exported) }), /Export snapshot SHA-256/);
});

test('replay rejects duplicate JSON or citation keys and overlapping outcomes', t => {
  const check = fixture(t);
  const duplicate = exported.replace('"itemKey":"Local03"', '"itemKey":"Other","item\\u004bey":"Local03"');
  rejects(check(selected, duplicate), /duplicate JSON member/);
  rejects(check(selected, snapshot([reed, { ...loom, citationKey: 'reed:2031' }], [failed])), /case-colliding citation key/);
  rejects(check(selected, snapshot([reed, loom, flint], [failed])), /both exported and failed/);
});

test('replay rejects inputs exceeding byte and outcome limits', t => {
  const check = fixture(t);
  rejects(check(selected, Buffer.alloc(1024 * 1024 + 1, 32)), /at most 1 MiB/);
  const excessive = Array.from({ length: 513 }, (_, i) => ({ itemKey: `Synthetic${i}` }));
  rejects(check(selected, snapshot([], excessive)), /bounded version 1 export snapshot/);
});
