import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-collection-keys.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const item = (itemKey, citationKey) => ({ itemKey, citationKey });
const atlas = item('ItemA', 'Atlas:2025');
const collection = (collectionKey, ...items) => ({ collectionKey, items });
const selection = (...collections) => `${JSON.stringify({ schemaVersion: 1, collections }, null, 2)}\r\n`;
const exported = (entries, failures = []) => `${JSON.stringify({ schemaVersion: 1, entries, failures })}\n`;
const twoCollections = selection(collection('Draft', atlas), collection('Reading', atlas));
const matchingExport = exported([atlas]);

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-held-collection-keys-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const selectedPath = join(dir, 'selected.json');
  const exportPath = join(dir, 'better-bibtex-key-map.json');
  return (selected = twoCollections, snapshot = matchingExport, pins = {}) => {
    writeFileSync(selectedPath, selected);
    writeFileSync(exportPath, snapshot);
    const result = spawnSync(process.execPath, [script, selectedPath, pins.selected ?? sha(selected),
      exportPath, pins.exported ?? sha(snapshot)], { encoding: 'utf8', timeout: 15000 });
    if (result.error) throw result.error;
    assert.deepEqual(readFileSync(selectedPath), Buffer.from(selected));
    assert.deepEqual(readFileSync(exportPath), Buffer.from(snapshot));
    return result;
  };
}

function report(result, status) {
  assert.equal(result.status, status, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function refused(result, diagnostic) {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

test('one held work retains two membership links and one literal item-to-key match', t => {
  const check = fixture(t);
  const result = report(check(), 0);
  assert.deepEqual(result, {
    schemaVersion: 1, status: 'passed', selectedSha256: sha(twoCollections), exportSha256: sha(matchingExport),
    works: [atlas], memberships: [{ collectionKey: 'Draft', itemKey: 'ItemA' }, { collectionKey: 'Reading', itemKey: 'ItemA' }],
    matched: [atlas], findings: [],
  });
  assert.deepEqual(report(check(), 0), result);
});

test('a stale literal export key, an explicit export failure and an omission stay distinct', t => {
  const check = fixture(t);
  const failed = item('ItemB', 'Birch_2026');
  const omitted = item('ItemC', 'Cedar-2026');
  const result = report(check(selection(collection('Draft', atlas, failed, omitted), collection('Reading', atlas)),
    exported([item('ItemA', 'atlas:2025')], [{ itemKey: failed.itemKey }])), 1);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.works, [atlas, failed, omitted]);
  assert.deepEqual(result.memberships.filter(row => row.itemKey === atlas.itemKey), [
    { collectionKey: 'Draft', itemKey: 'ItemA' }, { collectionKey: 'Reading', itemKey: 'ItemA' },
  ]);
  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.findings, [
    { code: 'stale-export-key', itemKey: atlas.itemKey, expectedKey: atlas.citationKey, exportedKey: 'atlas:2025' },
    { code: 'failed-item', itemKey: failed.itemKey, expectedKey: failed.citationKey },
    { code: 'omitted-item', itemKey: omitted.itemKey, expectedKey: omitted.citationKey },
  ]);
});

test('an exact citation key on the wrong literal item is not a crosswalk match', t => {
  const result = report(fixture(t)(twoCollections, exported([item('itemA', atlas.citationKey)], [{ itemKey: 'Other' }])), 1);
  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.findings, [
    { code: 'omitted-item', itemKey: 'ItemA', expectedKey: atlas.citationKey },
    { code: 'unselected-export-item', itemKey: 'itemA', exportedKey: atlas.citationKey },
    { code: 'unselected-failure', itemKey: 'Other', exportedKey: null },
  ]);
});

test('each exact-byte pin rejects an independent whitespace-only change', t => {
  const check = fixture(t);
  refused(check(twoCollections.replaceAll('\r\n', '\n'), matchingExport, { selected: sha(twoCollections) }), /Selected-item snapshot SHA-256/);
  refused(check(twoCollections, matchingExport.trimEnd(), { exported: sha(matchingExport) }), /Export snapshot SHA-256/);
});

test('duplicate JSON members are rejected in both snapshots, including escaped aliases', t => {
  const check = fixture(t);
  const selected = twoCollections.replace('"itemKey": "ItemA"', '"itemKey": "Wrong", "item\\u004bey": "ItemA"');
  refused(check(selected), /Selected-item snapshot contains a duplicate JSON member/);
  const snapshot = matchingExport.replace('"citationKey":', '"citationKey":"Wrong","citation\\u004bey":');
  refused(check(twoCollections, snapshot), /Export snapshot contains a duplicate JSON member/);
});

test('duplicate, conflicting or colliding selected mappings are rejected', t => {
  const check = fixture(t);
  refused(check(selection(collection('Draft', atlas, atlas))), /duplicate.*selected membership/);
  refused(check(selection(collection('Draft', atlas), collection('Draft', atlas))), /duplicate selected collection/);
  refused(check(selection(collection('Draft', atlas), collection('Reading', item(atlas.itemKey, 'Other')))), /Conflicting selected citation keys/);
  refused(check(selection(collection('Draft', atlas, item('ItemB', atlas.citationKey)))), /duplicate or case-colliding citation key/);
});

test('duplicate or case-colliding export keys and ambiguous outcomes are rejected', t => {
  const check = fixture(t);
  for (const key of [atlas.citationKey, 'atlas:2025']) {
    refused(check(twoCollections, exported([atlas, item('ItemB', key)])), /duplicate or case-colliding citation key/);
  }
  refused(check(twoCollections, exported([atlas, item(atlas.itemKey, 'Other')])), /duplicate export entry/);
  refused(check(twoCollections, exported([atlas], [{ itemKey: atlas.itemKey }])), /both exported and failed/);
  refused(check(twoCollections, exported([], [{ itemKey: atlas.itemKey }, { itemKey: atlas.itemKey }])), /duplicate export failure/);
});

test('non-UTF-8, excess size and unexpected snapshot fields fail closed', t => {
  const check = fixture(t);
  refused(check(twoCollections, Buffer.from([0xff])), /not valid UTF-8/);
  refused(check(twoCollections, Buffer.alloc(1024 * 1024 + 1, 32)), /at most 1 MiB/);
  refused(check(twoCollections, '{"schemaVersion":1,"entries":[],"failures":[],"extra":true}'), /version 1 export snapshot/);
});
