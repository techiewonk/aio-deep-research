import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const cli = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-duplicate-membership-preview.mjs', import.meta.url));
const left = '{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-a","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"exported","citationKey":"exampleOld"},"collectionKeys":["methods"],"attachments":[{"attachmentKey":"pdf-a","status":"listed"}]}\n';
const right = '{"schemaVersion":1,"libraryKey":"synthetic-library","itemKey":"item-b","identity":{"doi":"10.0000/example-work","version":{"kind":"version-of-record","revision":1}},"citationKey":"example2025","exportOutcome":{"status":"failed"},"collectionKeys":["reading"],"attachments":[{"attachmentKey":"pdf-b","status":"missing"}]}\n';
const leftPin = '27021874f71afd1e5e95e2c6ab2b4cc600517cddc617fa4246f22ccf40bc6161';
const rightPin = '787988e4524e2cc738f18ef4267388376f4f8c6ab4588f6082944135696f8db8';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10_000 });

function compare(t, leftBytes = left, rightBytes = right, leftHash = leftPin, rightHash = rightPin) {
  const dir = mkdtempSync(join(tmpdir(), 'duplicate-membership-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = [join(dir, 'left.json'), join(dir, 'right.json')];
  writeFileSync(paths[0], leftBytes);
  writeFileSync(paths[1], rightBytes);
  const result = run(paths[0], leftHash, paths[1], rightHash);
  assert.ifError(result.error);
  assert.deepEqual(readdirSync(dir).sort(), ['left.json', 'right.json']);
  assert.deepEqual(paths.map(path => readFileSync(path)), [Buffer.from(leftBytes), Buffer.from(rightBytes)]);
  return result;
}

function receipt(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejected(result, diagnostic) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

test('two independently pinned item exports produce one proposal, two links and separate findings', t => {
  assert.equal(sha(left), leftPin);
  assert.equal(sha(right), rightPin);
  const out = receipt(compare(t));
  const identity = JSON.parse(left).identity;
  const libraryKey = 'synthetic-library';
  assert.deepEqual(out, {
    schemaVersion: 1,
    mode: 'offline-preview-only',
    status: 'proposal-only',
    inputs: [
      { sha256: leftPin, libraryKey, itemKey: 'item-a', identity, collectionKeys: ['methods'] },
      { sha256: rightPin, libraryKey, itemKey: 'item-b', identity, collectionKeys: ['reading'] },
    ],
    proposedWork: {
      identity, libraryKey,
      collectionLinks: [
        { collectionKey: 'methods', sourceItemKeys: ['item-a'] },
        { collectionKey: 'reading', sourceItemKeys: ['item-b'] },
      ],
    },
    conflicts: [],
    findings: [
      { code: 'stale-citation-key', libraryKey, itemKey: 'item-a', expected: 'example2025', observed: 'exampleOld' },
      { code: 'missing-attachment', libraryKey, itemKey: 'item-b', attachmentKey: 'pdf-b' },
      { code: 'failed-export-item', libraryKey, itemKey: 'item-b' },
    ],
  });
});

test('overlapping memberships appear once and preserve both origins', t => {
  const overlap = right.replace('["reading"]', '["reading","methods"]');
  assert.deepEqual(receipt(compare(t, left, overlap, leftPin, sha(overlap))).proposedWork.collectionLinks, [
    { collectionKey: 'methods', sourceItemKeys: ['item-a', 'item-b'] },
    { collectionKey: 'reading', sourceItemKeys: ['item-b'] },
  ]);
});

for (const [name, changes, field, reason] of [
  ['different revisions', row => { row.identity.version.revision = 2; }, 'version', 'different'],
  ['different version kinds', row => { row.identity.version.kind = 'preprint'; }, 'version', 'different'],
  ['undeclared version', row => { row.identity.version = null; }, 'version', 'not-declared'],
  ['different DOI', row => { row.identity.doi = '10.0000/different-work'; }, 'doi', 'different'],
  ['undeclared DOI', row => { row.identity.doi = null; }, 'doi', 'not-declared'],
  ['separately scoped libraries', row => { row.libraryKey = 'other-library'; }, 'libraryKey', 'different'],
]) {
  test(`${name} withhold the proposal and preserve the evidence`, t => {
    const row = JSON.parse(right);
    changes(row);
    const bytes = JSON.stringify(row);
    const out = receipt(compare(t, left, bytes, leftPin, sha(bytes)));
    assert.equal(out.status, 'identity-unresolved');
    assert.equal(out.proposedWork, null);
    assert.deepEqual(out.inputs.map(input => input.collectionKeys), [['methods'], ['reading']]);
    const a = JSON.parse(left);
    assert.deepEqual(out.conflicts, [{ field, reason, left: field === 'libraryKey' ? a[field] : a.identity[field],
      right: field === 'libraryKey' ? row[field] : row.identity[field] }]);
    assert.ok(out.findings.some(finding => finding.code === 'missing-attachment'));
  });
}

test('a second copy of one item is not a pair of separately held duplicate records', t => {
  const sameItem = right.replace('item-b', 'item-a');
  rejected(compare(t, left, sameItem, leftPin, sha(sameItem)), /distinct held item keys/);
});

test('each pin independently rejects a byte-only change and swapped pins are rejected', t => {
  rejected(compare(t, left + ' '), /Left record SHA-256/);
  rejected(compare(t, left, right + ' '), /Right record SHA-256/);
  rejected(compare(t, left, right, rightPin, leftPin), /Left record SHA-256/);
});

for (const [name, bytes, diagnostic] of [
  ['invalid UTF-8', Buffer.concat([Buffer.from(right), Buffer.from([0xc0, 0xaf])]), /valid UTF-8/],
  ['UTF-8 BOM', '﻿' + right, /valid JSON/],
  ['trailing JSON comma', right.replace('"status":"failed"', '"status":"failed",'), /valid JSON/],
  ['duplicate nested member with escaped spelling', right.replace('"revision":1', '"revision":2,"\\u0072evision":1'), /duplicate JSON member/],
  ['revision rounded to an integer', right.replace('"revision":1', '"revision":1.00000000000000001'), /must use integer literals/],
  ['revision outside the safe integer range', right.replace('"revision":1', '"revision":9007199254740993'), /unsupported DOI or version/],
  ['duplicate top-level member', right.replace('"schemaVersion":1', '"schemaVersion":2,"schemaVersion":1'), /duplicate JSON member/],
  ['excess nesting', '['.repeat(9) + '0' + ']'.repeat(9), /nesting limit/],
  ['excess bytes', right + ' '.repeat(32 * 1024), /at most 32 KiB/],
  ['unknown field', right.replace('"itemKey":', '"unexpected":true,"itemKey":'), /supported version 1 held record/],
  ['duplicate membership', right.replace('["reading"]', '["reading","reading"]'), /supported version 1 held record/],
  ['attachment path', right.replace('pdf-b', 'file:///maybe'), /invalid, repeated, or excessive attachment/],
]) {
  test(`rejects ${name} even when pinned`, t => {
    rejected(compare(t, left, bytes, leftPin, sha(bytes)), diagnostic);
  });
}
