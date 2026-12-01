import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bibliography = new URL('../../skills/research-bibliography-management/scripts/', import.meta.url);
const reconcile = new URL('reconcile-identities.mjs', bibliography);
const bibtex = new URL('export-reviewed-bibtex.mjs', bibliography);
const diagnose = new URL('check-bibtex-repair.mjs', bibliography);
const held = new URL('../../skills/research-scholarly-search/scripts/check-held-citation-leads.mjs', import.meta.url);
const maxBytes = 64 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const pinned = (...files) => files.flatMap(({ path, pin }) => [path, pin]);

function readExact({ path, bytes }) {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile() && stat.size === bytes.length && stat.size <= maxBytes, path);
    const actual = Buffer.alloc(bytes.length + 1);
    let offset = 0;
    while (offset < actual.length) {
      const count = readSync(fd, actual, offset, actual.length - offset, null);
      if (!count) break;
      offset += count;
    }
    assert.equal(offset, bytes.length, path);
    assert.deepEqual(actual.subarray(0, offset), bytes, path);
    return actual.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

function run(script, status, ...args) {
  const result = spawnSync(process.execPath, [fileURLToPath(script), ...args], {
    shell: false, timeout: 15000, maxBuffer: maxBytes,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr.toString() || result.stdout.toString());
  return result;
}

test('selecting either key cannot clear a shared-DOI version conflict in the pinned held handoff', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-held-version-conflict-'));
  const files = [];
  t.after(() => {
    try { for (const file of files) readExact(file); }
    finally { rmSync(dir, { recursive: true, force: true }); }
  });
  function put(name, content) {
    const bytes = Buffer.isBuffer(content) ? content : Buffer.from(`${JSON.stringify(content, null, 2)}\n`);
    assert.ok(bytes.length <= maxBytes, name);
    const path = join(dir, name);
    writeFileSync(path, bytes, { flag: 'wx' });
    const file = { path, bytes, pin: sha(bytes) };
    files.push(file);
    return file;
  }

  const doi = '10.99999/copper-kite-fixture';
  const metadata = { title: 'Calibration notes for a copper kite', year: 2024, author: { family: 'Vale', given: 'Ivo' } };
  const originals = [
    { ...metadata, id: 'kite-depot', doi: 'https://doi.org/10.99999/Copper-Kite-Fixture', version: 'working draft' },
    { ...metadata, id: 'kite-catalog', doi, version: 'archived revision' },
  ];
  const keys = ['KiteDraft', 'KiteArchive'];
  const records = originals.map((source, index) => {
    const file = put(`${source.id}.json`, source);
    const { author, ...row } = json(readExact(file));
    return { ...row, bibtex: { key: keys[index], type: 'misc', authors: [author],
      provenance: Object.fromEntries(['title', 'year', 'author', 'doi', 'version'].map(field => [field, {
        sourceSha256: file.pin, locator: `/${field}`,
      }])),
    } };
  });
  const worklist = put('reviewed.json', { schemaVersion: 1, records });
  const routes = [
    { routeId: 'back-kite', direction: 'backward', seedId: 'index-card', seedRevision: 'r2', sourceId: 'kite-depot', citationKey: 'KiteDraft', version: 'working draft' },
    { routeId: 'forward-kite', direction: 'forward', seedId: 'catalog-note', seedRevision: 'r4', sourceId: 'kite-catalog', citationKey: 'KiteArchive', version: 'archived revision' },
  ];
  const ledger = put('held.json', { schemaVersion: 1, routes });
  const damaged = put('damaged.bib', Buffer.from(`@misc{${keys[0]},\n  title = {{Copper kite draft},\n}\n@misc{${keys[0]},\n  title = {{Copper kite archive}},\n}\n`));
  const diagnostics = json(run(diagnose, 1, damaged.path).stdout);
  assert.equal(diagnostics.bibtexSha256, damaged.pin);
  assert.equal(diagnostics.scanComplete, true);
  assert.deepEqual(diagnostics.findings.map(({ code, field, at }) => [code, field, at.line]), [
    ['malformed-braces', 'title', 2], ['duplicate-literal-key', 'citationKey', 4],
  ]);

  const recordIds = ['kite-depot', 'kite-catalog'];
  const reasons = ['different-or-unverified-version'];
  const identity = json(run(reconcile, 0, worklist.path).stdout);
  assert.equal(identity.inputSha256, worklist.pin);
  assert.deepEqual(identity.counts, { input: 2, retained: 2, duplicate: 0 });
  assert.deepEqual(identity.merged, []);
  assert.deepEqual(identity.unresolved, [{ recordIds, reasons }]);

  const checked = json(run(bibtex, 1, 'check', worklist.path).stdout);
  assert.equal(checked.inputSha256, worklist.pin);
  assert.equal(checked.status, 'not-ready');
  assert.deepEqual(checked.findings, [{ recordIds, code: 'identity-unresolved', reasons }]);
  const blockedExport = run(bibtex, 1, 'export', worklist.path);
  assert.equal(blockedExport.stdout.length, 0);
  assert.match(blockedExport.stderr.toString(), /unresolved findings/);

  for (const [index, route] of routes.entries()) {
    const other = routes[1 - index];
    // Export and replay a real singleton. Its receipt is valid only for that selection.
    const selection = put(`${route.routeId}-reviewed.json`, { schemaVersion: 1, records: [records[index]] });
    const exportBytes = run(bibtex, 0, 'export', selection.path).stdout;
    assert.deepEqual(exportBytes.toString().match(/^@misc\{([^,]+),$/gm), [`@misc{${route.citationKey},`]);
    assert.ok(exportBytes.toString().split(/\r?\n/).includes(`  doi = {${doi}},`));
    assert.ok(exportBytes.toString().split(/\r?\n/).includes(`  note = {Version: ${route.version}},`));
    const exported = put(`${route.routeId}.bib`, exportBytes);
    const receiptBytes = run(bibtex, 0, 'round-trip', ...pinned(selection), exported.path).stdout;
    const receipt = put(`${route.routeId}-receipt.json`, receiptBytes);
    assert.deepEqual(json(receiptBytes).keyMap, [{ keptId: route.sourceId, citationKey: route.citationKey, sourceIds: [route.sourceId] }]);
    assert.equal(json(receiptBytes).status, 'round-trip-preserved');
    const replay = run(bibtex, 1, 'round-trip', ...pinned(worklist), exported.path);
    assert.equal(replay.stdout.length, 0);
    assert.match(replay.stderr.toString(), /unresolved findings/);
    const wrongScope = run(held, 2, ...pinned(ledger, worklist, exported, receipt));
    assert.equal(wrongScope.stdout.length, 0);
    assert.match(wrongScope.stderr.toString(), /receipt for the pinned worklist and export/);

    // Pin either the original ledger or a key-only reassignment that retains both source IDs and versions.
    const reassignedRoutes = routes.map(row => ({ ...row, citationKey: route.citationKey }));
    const reassigned = put(`${route.routeId}-held.json`, { schemaVersion: 1, routes: reassignedRoutes });
    for (const [input, expectedRoutes, finding] of [
      [ledger, routes, { code: 'held-key-missing', citationKey: other.citationKey }],
      [reassigned, reassignedRoutes, { code: 'held-source-not-linked', citationKey: route.citationKey, routeId: other.routeId }],
    ]) {
      const handoff = json(run(held, 1, ...pinned(input, selection, exported, receipt)).stdout);
      assert.equal(handoff.status, 'blocked');
      assert.deepEqual(handoff.findings, [finding]);
      assert.deepEqual(handoff.candidates, expectedRoutes.map(row => ({
        citationKey: row.citationKey, version: row.version, status: 'held', routes: [row],
      })));
      assert.deepEqual([handoff.ledgerSha256, handoff.worklistSha256, handoff.bibtexSha256, handoff.receiptSha256],
        [input.pin, selection.pin, exported.pin, receipt.pin]);
      assert.equal(handoff.claimSupport, 'not-assessed');
      assert.match(handoff.limits, /Local handoff completeness only/);
    }
  }
});
