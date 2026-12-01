import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-partial-archive-link-evidence.mjs', import.meta.url));
const coverage = { status: 'incomplete', capturedPage: 1, firstUnseenPage: 2 };
// Synthetic bytes and fixed pins computed separately. No provider data.
const links = '{"kind":"partial-archive-links","schemaVersion":1,"page":1,"hasMore":true,"entities":[{"id":"P","role":"parent"},{"id":"C","role":"child"}],"links":[{"type":"parent-includes-child","parentId":"P","childId":"C"}]}';
const linkPin = 'f1cdb38810ab49d210ab0fe864f8261ec633e53d05a3600a7f9c1db1dc71f702';
const matches = '{"kind":"partial-archive-matches","schemaVersion":1,"page":1,"hasMore":true,"anchorId":"A","matches":[{"candidateId":"B","features":["shape-round"]},{"candidateId":"D","features":[]}]}';
const matchPin = '72b6a79e606811d2384fd291607ee330f4d1a7db4649b4a353a115f033af9caf';

function savedPage(t) {
  const dir = mkdtempSync(join(tmpdir(), 'partial-archive-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'page-1.json');
  function run(bytes, pin, ...args) {
    writeFileSync(path, bytes);
    const fd = openSync(path, 'r');
    let result;
    try {
      result = spawnSync(process.execPath, [checker, pin, ...args], {
        stdio: [fd, 'pipe', 'pipe'], encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024,
      });
    } finally {
      closeSync(fd);
    }
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  }
  return { path, run };
}

function receipt(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejects(result, message) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

function resolvePointer(path, pointer) {
  return pointer.slice(1).split('/').reduce((value, key) => value[key], JSON.parse(readFileSync(path, 'utf8')));
}

test('original links: derive parent and child from pinned page 1 without claiming complete links', t => {
  const f = savedPage(t);
  const report = receipt(f.run(links, linkPin, 'links'));
  assert.deepEqual(report, {
    schemaVersion: 1, kind: 'partial-archive-links-receipt', captureSha256: linkPin, coverage,
    capturedLinks: [{ type: 'parent-includes-child', parentId: 'P', childId: 'C', locator: '/links/0' }],
    unseenLinks: 'unknown',
  });
  const [{ locator, ...edge }] = report.capturedLinks;
  assert.deepEqual(resolvePointer(f.path, locator), edge);
});

test('original links: reject a reversed type and swapped endpoints in separately pinned archived bytes', t => {
  const f = savedPage(t);
  rejects(f.run(links.replace('"parentId":"P","childId":"C"', '"parentId":"C","childId":"P"'),
    'aa7d119bd835d45eb1c3c7915ce04b294d12f3d814e86da7d9f6dea3c9fc1d70', 'links'), /reversed.*archived relationship/);
  rejects(f.run(links.replace('parent-includes-child', 'child-includes-parent'),
    '9dabad870dfd9a8fda42e829368a7dacee244c68654283d17c453642f5041660', 'links'), /reversed.*archived relationship/);
});

test('original links: no captured links does not establish no links on a missing page', t => {
  const f = savedPage(t);
  const emptySlice = '{"kind":"partial-archive-links","schemaVersion":1,"page":1,"hasMore":true,"entities":[],"links":[]}';
  const report = receipt(f.run(emptySlice, '52c6b164a677fa8d9d2919106255774c7f49a49110c13535702136e2b7a83316', 'links'));
  assert.deepEqual(report.coverage, coverage);
  assert.deepEqual(report.capturedLinks, []);
  assert.equal(report.unseenLinks, 'unknown');
});

test('original matches: feature pointer identifies captured B; unseen C and featureless D stay unknown', t => {
  const f = savedPage(t);
  const report = receipt(f.run(matches, matchPin, 'matches', 'A', 'C', 'B', 'D'));
  assert.deepEqual(report, {
    schemaVersion: 1, kind: 'partial-archive-matches-receipt', captureSha256: matchPin, coverage, anchorId: 'A',
    candidates: [
      { candidateId: 'C', status: 'unknown', featureLocators: [], reason: 'not-in-captured-page' },
      { candidateId: 'B', status: 'feature-supported', featureLocators: ['/matches/0/features/0'] },
      { candidateId: 'D', status: 'unknown', featureLocators: [], reason: 'no-feature-in-captured-row' },
    ],
  });
  assert.equal(resolvePointer(f.path, '/matches/0').candidateId, 'B');
  assert.equal(resolvePointer(f.path, report.candidates[1].featureLocators[0]), 'shape-round');
  rejects(f.run(matches, matchPin, 'matches', 'X', 'B'), /archived anchor/);
});

test('raw-byte pin and size limit fail closed before parsing', t => {
  const f = savedPage(t);
  rejects(f.run(`${links}\n`, linkPin, 'links'), /digest mismatch/);
  rejects(f.run(Buffer.alloc(64 * 1024 + 1, 32), linkPin, 'links'), /exceeds 64 KiB/);
});

test('even digest-matching invalid UTF-8, JSON, duplicate keys and unexpected fields fail closed', t => {
  const f = savedPage(t);
  // These adversarial inputs are minted by the test, not trusted capture fixtures.
  const pin = bytes => createHash('sha256').update(bytes).digest('hex');
  for (const [bytes, reason] of [
    [Buffer.from([0xc0, 0xaf]), /Invalid UTF-8/],
    [matches.slice(0, -1), /Invalid JSON/],
    [matches.replace('"candidateId":"B"', '"candidateId":"A","candid\\u0061teId":"B"'), /Duplicate JSON key/],
    [matches.replace('"candidateId":"B"', '"candidateId":"B","locator":"/matches/9/features/0"'), /Invalid.*archived match/],
    [matches.replace('"page":1', '"page":1.0'), /exact version and page 1/],
    [matches.replace('"hasMore":true', '"hasMore":false'), /nonterminal/],
  ]) rejects(f.run(bytes, pin(bytes), 'matches', 'A', 'B'), reason);
});
