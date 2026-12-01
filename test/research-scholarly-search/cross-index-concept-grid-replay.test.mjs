import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const search = new URL('../../skills/research-scholarly-search/', import.meta.url);
const searchChecker = new URL('scripts/check-search-export.mjs', search);
const identityChecker = new URL('../../skills/research-bibliography-management/scripts/reconcile-identities.mjs', import.meta.url);
const asset = new URL('assets/cross-index-concept-grid-replay.md', search);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// Review anchors are separate from the worksheet, not recomputed as expectations during replay.
const inputPins = {
  worksheet: '51e466b302c73db5d0c2cc4875cd3ccc9301340309fbdd56232107bfccbe9841',
  'square-export': 'c3f73006e9edbe034b497ebd384fec41f1dfe422f7500e6ccf2fb3760807ef2f',
  'brace-export': '7e35ff7b56f8919a02df3686fb7a7f4a4b1b52e121106f8f5ee3634581dffdb3',
  'archive-export': 'cff4d28ea85e0866e3c3ac7d723ac6ee902266bfd7da36a5db5674a861da12af',
  'identity-worklist': '0f80ef4642abece95d1c5147873e77db0779dafd965fafd51858c2d27babb3fa',
};
const receiptPins = {
  'square-export': '48377f7ccd6c4602bfe42ef85a738e0fb31f882ea3470d30f890321bcd06d7fa',
  'brace-export': 'f89be092c38767815366e37592d34a1f21d1b2cb3a14feefb726c7732dd7f1bc',
  'archive-export': '0d1b408b75d44b2f29cf1ddff21d0eb2e27da83df6cf075d214199508e82fd85',
};

function pinned(bytes, digest, name) {
  assert.equal(sha(bytes), digest, `${name}: exact-byte SHA-256 mismatch`);
  return JSON.parse(bytes);
}

const markdown = readFileSync(asset, 'utf8');
assert.ok(Buffer.byteLength(markdown) <= 8192);
const blocks = [...markdown.matchAll(/^```json ([a-z-]+)\r?\n([^\r\n]+)\r?\n```$/gm)];
assert.deepEqual(blocks.map(([, name]) => name), Object.keys(inputPins));
const fixture = Object.fromEntries(blocks.map(([, name, bytes]) => [name, bytes]));
const get = name => pinned(fixture[name], inputPins[name], name);

function run(t, checker, bytes, status) {
  const dir = mkdtempSync(join(tmpdir(), 'concept-grid-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'held.json');
  writeFileSync(input, bytes, { flag: 'wx', mode: 0o600 });
  const result = spawnSync(process.execPath, [fileURLToPath(checker), input], {
    timeout: 5000, maxBuffer: 16384, windowsHide: true,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.stderr.toString(), '');
  assert.equal(result.status, status);
  return result.stdout;
}

function bindSubmission(worksheet, draft, held) {
  assert.equal(held.protocolRevision, worksheet.protocolRevision);
  assert.equal(held.queries.length, 1);
  const [row] = held.queries;
  assert.equal(row.id, draft.id);
  assert.equal(row.provider, draft.provider);
  assert.equal(row.query, draft.query, 'held submission differs from reviewed draft');
  assert.equal(draft.access, 'permitted');
  assert.equal(row.status, 'complete');
  return row;
}

function checkNotRun(worksheet, held, receipt) {
  const { id, provider, access, reason } = worksheet.notRun;
  assert.equal(access, 'inaccessible');
  assert.equal(held.protocolRevision, worksheet.protocolRevision);
  assert.deepEqual(held.queries, [{
    id, provider, reason, query: 'Planned title search for both concept blocks (not submitted)',
    filters: '', executedOn: null, status: 'skipped', totalKind: 'unknown', reportedTotal: null, expectedIds: [], pages: [],
  }], 'inaccessible index must remain not run with an unknown count');
  assert.equal(receipt.status, 'not-complete');
  assert.deepEqual(receipt.queries, [{
    id, declaredStatus: 'skipped', status: 'skipped', confirmedEmpty: false,
    retrieved: null, missingSentinelCount: null, issues: ['query-not-completed'], providerTranslation: 'not-recorded',
  }]);
}

function checkIdentity(ids, receipt) {
  assert.deepEqual(receipt.unresolved, []);
  assert.deepEqual(receipt.titleYearCandidates, []);
  assert.deepEqual(receipt.merged.map(({ keptId, duplicateIds }) => [keptId, ...duplicateIds]), [
    ['square:overlap', 'brace:overlap'],
  ], 'exact cross-index duplicate membership differs');
  const duplicateIds = new Set(receipt.merged.flatMap(row => row.duplicateIds));
  const retained = ids.filter(id => !duplicateIds.has(id));
  assert.deepEqual(retained, ['square:sentinel', 'square:overlap', 'brace:local']);
  assert.deepEqual(receipt.counts, { input: ids.length, retained: retained.length, duplicate: duplicateIds.size });
  assert.deepEqual(receipt.counts, { input: 4, retained: 3, duplicate: 1 });
  return duplicateIds;
}

test('reviewed grid, exact held receipts, sentinel, and cross-index imports reconcile offline', t => {
  const worksheet = get('worksheet');
  const { concepts, reviewedDrafts, sentinel } = worksheet;
  assert.deepEqual(concepts, [['night bus', 'paratransit'], ['tactile map', 'wayfinding']]);
  assert.deepEqual(reviewedDrafts.map(draft => draft.query), [
    concepts.map(([phrase, word]) => `("${phrase}"[ti] OR ${word}[ti])`).join(' AND '),
    concepts.map(([phrase, word]) => `TITLE({${phrase}} OR ${word})`).join(' AND '),
  ]);
  assert.deepEqual(reviewedDrafts.map(draft => draft.id), ['square-r1', 'brace-r1']);
  assert.deepEqual(sentinel, { queryId: 'square-r1', recordId: 'square:sentinel' });

  const receipts = Object.fromEntries(Object.entries(receiptPins).map(([name, digest]) => {
    get(name); // Verify the exact input before handing it to the checker.
    const result = run(t, searchChecker, fixture[name], name === 'archive-export' ? 1 : 0);
    const receipt = pinned(result, digest, `${name} receipt`);
    assert.equal(receipt.inputSha256, inputPins[name]);
    assert.equal(receipt.protocolRevision, worksheet.protocolRevision);
    return [name, receipt];
  }));
  const imports = ['square-export', 'brace-export'].map((name, index) => {
    const row = bindSubmission(worksheet, reviewedDrafts[index], get(name));
    const ids = row.pages.flatMap(page => page.recordIds);
    assert.equal(row.totalKind, 'exact');
    assert.equal(row.reportedTotal, ids.length);
    assert.equal(receipts[name].status, 'coverage-recorded');
    assert.deepEqual(receipts[name].queries, [{
      id: row.id, declaredStatus: 'complete', status: 'complete-recorded', confirmedEmpty: false,
      retrieved: ids.length, missingSentinelCount: 0, issues: [], providerTranslation: 'not-recorded',
    }]);
    const expected = row.id === sentinel.queryId ? [sentinel.recordId] : [];
    assert.deepEqual(row.expectedIds, expected);
    assert.ok(expected.every(id => ids.includes(id)));
    return ids;
  });
  checkNotRun(worksheet, get('archive-export'), receipts['archive-export']);

  const ids = imports.flat();
  assert.deepEqual(get('identity-worklist').records.map(row => row.id), ids);
  const receipt = JSON.parse(run(t, identityChecker, fixture['identity-worklist'], 0));
  assert.equal(receipt.inputSha256, inputPins['identity-worklist']);
  const duplicateIds = checkIdentity(ids, receipt);
  assert.deepEqual(imports.map(rows => [rows.length, new Set(rows).size, rows.filter(id => !duplicateIds.has(id)).length]), [
    [2, 2, 2], [2, 2, 1],
  ]);
});

test('rejects byte drift and a different submitted dialect even if it looks reviewed', () => {
  assert.throws(() => pinned(`${fixture['square-export']} `, inputPins['square-export'], 'export'), /exact-byte SHA-256 mismatch/);
  const worksheet = get('worksheet');
  const changed = get('square-export');
  changed.queries[0].query = worksheet.reviewedDrafts[1].query;
  assert.throws(() => bindSubmission(worksheet, worksheet.reviewedDrafts[0], changed), /differs from reviewed draft/);
});

test('same raw count does not compensate for a missing sentinel', t => {
  const changed = get('square-export');
  changed.queries[0].pages[0].recordIds[0] = 'square:substitute';
  const receipt = JSON.parse(run(t, searchChecker, JSON.stringify(changed), 1));
  assert.equal(receipt.queries[0].retrieved, 2);
  assert.equal(receipt.queries[0].missingSentinelCount, 1);
  assert.deepEqual(receipt.queries[0].issues, ['expected-record-missing']);
});

test('an exact empty receipt cannot stand in for the inaccessible index', t => {
  const changed = get('archive-export');
  Object.assign(changed.queries[0], {
    executedOn: '2026-02-04', status: 'complete', totalKind: 'exact', reportedTotal: 0,
    pages: [{ number: 1, recordIds: [], hasMore: false }],
  });
  const receipt = JSON.parse(run(t, searchChecker, JSON.stringify(changed), 0));
  assert.equal(receipt.queries[0].confirmedEmpty, true);
  assert.throws(() => checkNotRun(get('worksheet'), changed, receipt), /must remain not run/);
});

test('equal reconciliation totals cannot substitute a different duplicate', t => {
  const worklist = get('identity-worklist');
  const [, squareOverlap, braceOverlap, braceLocal] = worklist.records;
  braceLocal.doi = braceOverlap.doi;
  delete braceOverlap.doi;
  // Keep other metadata distinct so a title/year candidate does not mask the wrong exact-ID merge.
  braceOverlap.title = 'Night bus wayfinding leaflets';
  const receipt = JSON.parse(run(t, identityChecker, JSON.stringify(worklist), 0));
  assert.deepEqual(receipt.counts, { input: 4, retained: 3, duplicate: 1 });
  assert.equal(receipt.merged[0].keptId, squareOverlap.id);
  assert.throws(() => checkIdentity(worklist.records.map(row => row.id), receipt), /duplicate membership differs/);
});
