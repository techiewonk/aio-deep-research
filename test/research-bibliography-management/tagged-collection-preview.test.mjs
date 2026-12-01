import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-bibliography-management/', import.meta.url);
const previewScript = fileURLToPath(new URL('scripts/check-tagged-collection-preview.mjs', skill));
const keyScript = fileURLToPath(new URL('scripts/check-held-collection-keys.mjs', skill));
const guide = readFileSync(new URL('assets/tagged-collection-preview.md', skill), 'utf8').replaceAll('\r\n', '\n');
const [exportText, selectedText] = [...guide.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map(match => match[1]);
const exportPin = 'f38f5937184297d131375ad4cf18132af47f1e6f4e603ff77e0aa9e2b228ea11';
const selectedPin = '3ee195183d09cccffdccd531176f1b817374f71ed3ba220c3138c60a0e1e6d5f';
const observedPin = '18b680324a8efcda204273f5d6baa0256e0d0c2fc51edce8bf67505f3ab5de41';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => `${JSON.stringify(value)}\n`;
const draft = 'Draft-01';
const reading = 'Reading-02';
const observedWork = { itemKey: 'Paper-007', citationKey: 'atlas:2025' };
const links = [draft, reading].map(collectionKey => ({ collectionKey, itemKey: observedWork.itemKey }));

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-tagged-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const execute = (script, files, args) => {
    for (const [path, bytes] of files) writeFileSync(path, bytes);
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 15000 });
    if (result.error) throw result.error;
    for (const [path, bytes] of files) assert.deepEqual(readFileSync(path), Buffer.from(bytes));
    return result;
  };
  const exportPath = join(dir, 'tagged-export.json');
  const selectedPath = join(dir, 'selected.json');
  const observedPath = join(dir, 'observed-keys.json');
  return {
    preview: (bytes = exportText, pin = exportPin, filter = ['review', draft, reading]) =>
      execute(previewScript, [[exportPath, bytes]], [exportPath, pin, ...filter]),
    keys: (snapshot, selection = selectedText, selectionPin = selectedPin, keyPin = observedPin) =>
      execute(keyScript, [[selectedPath, selection], [observedPath, snapshot]], [selectedPath, selectionPin, observedPath, keyPin]),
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

test('pinned export preserves one literal work, two links, exact counts and a validation-derived failure', t => {
  const check = fixture(t);
  const result = report(check.preview(), 1);
  assert.deepEqual(result, {
    schemaVersion: 1, status: 'blocked', exportSha256: exportPin,
    filter: { tag: 'review', collectionKeys: [draft, reading] },
    counts: { records: 4, valid: 3, malformed: 1, selectedWorks: 1, selectedMemberships: 2, selectedMalformed: 1,
      perCollection: [{ collectionKey: draft, selectedWorks: 1 }, { collectionKey: reading, selectedWorks: 1 }] },
    works: [observedWork], memberships: links,
    failures: [{ index: 2, itemKey: 'Paper-009', selected: true, issues: ['invalid-citation-key'] }],
    keySnapshot: { schemaVersion: 1, entries: [observedWork], failures: [{ itemKey: 'Paper-009' }] },
  });
  assert.deepEqual(report(check.preview(), 1), result);
});

test('a single requested collection limits links and excludes an out-of-scope failure from the key snapshot', t => {
  const check = fixture(t);
  const result = report(check.preview(exportText, exportPin, ['review', draft]), 1);
  assert.deepEqual(result.works, [observedWork]);
  assert.deepEqual(result.memberships, links.slice(0, 1));
  assert.equal(result.counts.selectedMemberships, 1);
  assert.equal(result.counts.selectedMalformed, 0);
  assert.equal(result.failures[0].selected, false);
  assert.deepEqual(result.keySnapshot.failures, []);
});

test('held key checker preserves both links and distinguishes case-only staleness from actual validation failure', t => {
  const check = fixture(t);
  const { keySnapshot } = report(check.preview(), 1);
  const result = report(check.keys(encode(keySnapshot)), 1);
  assert.equal(result.selectedSha256, selectedPin);
  assert.equal(result.exportSha256, observedPin);
  assert.deepEqual(result.works, [
    { itemKey: 'Paper-007', citationKey: 'Atlas:2025' }, { itemKey: 'Paper-009', citationKey: 'Birch:2026' },
  ]);
  assert.deepEqual(result.memberships, [...links, { collectionKey: reading, itemKey: 'Paper-009' }]);
  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.findings, [
    { code: 'stale-export-key', itemKey: 'Paper-007', expectedKey: 'Atlas:2025', exportedKey: 'atlas:2025' },
    { code: 'failed-item', itemKey: 'Paper-009', expectedKey: 'Birch:2026' },
  ]);
});

test('fixing the malformed field validates the row without adding a failure declaration', t => {
  const data = JSON.parse(exportText);
  data.items[2].citationKey = 'Birch:2026';
  const bytes = encode(data);
  const result = report(fixture(t).preview(bytes, sha(bytes)), 0);
  assert.equal(result.counts.selectedWorks, 2);
  assert.equal(result.counts.selectedMemberships, 3);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.keySnapshot.failures, []);
});

test('a missing item ID or invalid scope never becomes a fabricated keyed failure', t => {
  const data = JSON.parse(exportText);
  delete data.items[0].key;
  data.items[2].tags = ['review'];
  const bytes = encode(data);
  const result = report(fixture(t).preview(bytes, sha(bytes)), 1);
  assert.deepEqual(result.failures, [
    { index: 0, itemKey: null, selected: true, issues: ['invalid-item-fields', 'invalid-item-id'] },
    { index: 2, itemKey: 'Paper-009', selected: null, issues: ['invalid-citation-key', 'invalid-tags'] },
  ]);
  assert.equal(result.counts.selectedMalformed, 1);
  assert.deepEqual(result.keySnapshot, { schemaVersion: 1, entries: [], failures: [] });
});

test('each pin independently rejects a whitespace-only change', t => {
  const check = fixture(t);
  const observed = encode(report(check.preview(), 1).keySnapshot);
  refused(check.preview(exportText.replaceAll('\n', '\r\n')), /Export SHA-256/);
  refused(check.keys(observed, selectedText.trimEnd()), /Selected-item snapshot SHA-256/);
  refused(check.keys(observed.trimEnd()), /Export snapshot SHA-256/);
  for (const pin of [exportPin, selectedPin, observedPin]) assert.ok(guide.includes(pin));
});

test('rejects invalid UTF-8, BOM, invalid JSON, escaped duplicate members and excessive input', t => {
  const check = fixture(t);
  for (const [bytes, diagnostic] of [
    [Buffer.from([0xff]), /not valid UTF-8/],
    [`﻿${exportText}`, /not valid JSON/],
    [exportText.trimEnd().slice(0, -1), /not valid JSON/],
    [exportText.replace('"citationKey":"atlas:2025"', '"citationKey":"wrong","citation\\u004bey":"atlas:2025"'), /duplicate JSON member/],
    ['['.repeat(9) + ']'.repeat(9), /nesting limit/],
    [Buffer.alloc(256 * 1024 + 1, 32), /at most 256 KiB/],
  ]) refused(check.preview(bytes, sha(bytes)), diagnostic);
});

test('rejects repeated item IDs, predeclared failures and invalid collection filters', t => {
  const check = fixture(t);
  const data = JSON.parse(exportText);
  data.items.push(data.items[0]);
  let bytes = encode(data);
  refused(check.preview(bytes, sha(bytes)), /repeated item ID/);
  data.items.pop();
  data.failures = [{ itemKey: 'Paper-009' }];
  bytes = encode(data);
  refused(check.preview(bytes, sha(bytes)), /Expected a bounded version 1 tagged export/);
  refused(check.preview(exportText, exportPin, ['review', draft, draft]), /Usage/);
  refused(check.preview(exportText, exportPin, ['review', 'draft-01']), /unknown collection/);
});
