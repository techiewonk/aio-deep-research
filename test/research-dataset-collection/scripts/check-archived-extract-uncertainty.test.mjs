import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-archived-extract-uncertainty.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const january = { observedFrom: '2024-01-01', observedThrough: '2024-01-31' };
const february = { observedFrom: '2024-02-01', observedThrough: '2024-02-29' };
const march = { observedFrom: '2024-03-01', observedThrough: '2024-03-31' };
const available = (id, value, locator, window, extras) => ({ id, kind: 'observed', value, locator, ...window, ...extras });
const row = (id, field) => ({ id, fields: [field] });
const page = (page, hasMore, ...records) => ({ page, hasMore, captureSha256: sha(JSON.stringify(records)), records });
const extract = (id, revision, retrievedOn, total, pages, reason) => ({ id, revision, retrievedOn,
  status: reason ? 'partial' : 'complete', total, pages, ...(reason ? { reason } : {}) });
const archive = (...extracts) => Buffer.from(`﻿${JSON.stringify({ kind: 'dataset-extract-worklist', schemaVersion: 1,
  extracts }, null, 2).replaceAll('\n', '\r\n')}\r\n`);
const ref = (page, row, locator) => ({ page: page.page, row, captureSha256: page.captureSha256, locator });

// Retained outside the worklist bytes. Do not derive a baseline pin at test execution time.
const pins = {
  duplicate: '69d562a9cd2da580561eddde40487ab1bc512032050ded819d6b60e991200f03',
  monthly: 'd33ae621374aa63c421e9c50ceb2e9dad9575a514c01f60c11e7ad68258d82ce',
  topK: '481ce96c389913022e13bc8acbafc46964791e461eed793eca13dda79f4a7beb',
};

const dupFirst = page(1, true, row('harbor', available('trips', 3, '#batch-1/row-1/trips', january)));
const dupSecond = page(2, true, row('other', available('trips', 7, '#batch-2/row-1/trips', january)),
  row('harbor', available('trips', 88, '#batch-2/row-2/trips', january)));
const duplicates = archive(extract('archive-a', 'saved-batches', '2024-02-03', 3, [dupFirst, dupSecond]));
const duplicateArgs = ['duplicate', 'harbor', 'trips', 'archive-a'];

const janPage = page(1, false, row('orchard', available('crates', 0, '/tab/jan/cell/C8', january)));
const febPage = page(1, true, row('orchard', { id: 'crates', kind: 'unknown', value: null, reason: 'Blank cell in saved page', locator: '/tab/feb/cell/C8' }));
const marPage = page(1, false, row('orchard', available('crates', 12, '/tab/mar/cell/C8', march,
  { kind: 'estimated', method: 'Synthetic panel' })));
const monthly = archive(extract('jan', 'r1', '2024-02-08', 1, [janPage]),
  extract('feb', 'r1', '2024-03-08', 2, [febPage], 'Second page not captured'), extract('mar', 'r2', '2024-04-08', 1, [marPage]));
const monthlyArgs = ['monthly', 'orchard', 'crates', '2024-01', 'jan', 'feb', 'mar'];

const rankField = 'rank.seed-market.cloud.keyword';
const rankRows = (count, name, window) => Array.from({ length: count }, (_, i) =>
  row(i === 13 ? 'green-seed' : `entry-${i + 1}`, available(rankField, i + 1, `#${name}/position/${i + 1}`, window)));
const past = page(1, false, ...rankRows(14, 'past', january));
const recent = page(1, true, ...rankRows(10, 'recent', february));
const prior = extract('past', 'full', '2024-02-02', 14, [past]);
const current = extract('recent', 'top-only', '2024-03-02', null, [recent], 'Only the first ten positions were saved');
const ranked = archive(prior, current);
const rankArgs = ['top-k', 'green-seed', rankField, 'past', 'recent', '10'];

function run(bytes, pin, args) {
  const result = spawnSync(process.execPath, [checker, pin, ...args], { input: bytes, encoding: 'utf8', timeout: 35_000 });
  assert.ifError(result.error);
  return result;
}

function report(bytes, pin, args, exitStatus) {
  assert.equal(sha(bytes), pin);
  const result = run(bytes, pin, args);
  assert.equal(result.status, exitStatus, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  assert.doesNotMatch(result.stdout, /"(?:value|selectedValue|rankLoss|event)"\s*:/);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.inputSha256, pin);
  return receipt;
}

function reject(bytes, pin, args, message) {
  const result = run(bytes, pin, args);
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('duplicate archived ID with matching count and no terminal page retains both references but no selection', () => {
  const result = report(duplicates, pins.duplicate, duplicateArgs, 1);
  assert.deepEqual(result, { schemaVersion: 1, inputSha256: pins.duplicate, status: 'completeness-rejected',
    recordId: 'harbor', fieldId: 'trips', extractId: 'archive-a', revision: 'saved-batches', retrievedOn: '2024-02-03',
    coverage: { status: 'incomplete', capturedRows: 3, confirmedEmpty: false, issues: ['duplicate-record-id', 'terminal-page-unverified'] },
    selectedField: null, candidateReferences: [ref(dupFirst, 1, '#batch-1/row-1/trips'), ref(dupSecond, 2, '#batch-2/row-2/trips')] });
});

test('consecutive months preserve observed zero, located missing cell, and located estimate across both time axes', () => {
  const result = report(monthly, pins.monthly, monthlyArgs, 0);
  assert.equal(result.status, 'monthly-states-retained');
  assert.deepEqual(result.months, [
    { requestedWindow: january, observedWindow: january, extractId: 'jan', revision: 'r1', retrievedOn: '2024-02-08',
      coverage: { status: 'coverage-recorded', capturedRows: 1, confirmedEmpty: false, issues: [] },
      reference: ref(janPage, 1, '/tab/jan/cell/C8'), state: 'observed-zero' },
    { requestedWindow: february, observedWindow: null, extractId: 'feb', revision: 'r1', retrievedOn: '2024-03-08',
      coverage: { status: 'incomplete', capturedRows: 1, confirmedEmpty: false,
        issues: ['declared-partial', 'terminal-page-unverified', 'recorded-total-mismatch'] },
      reference: ref(febPage, 1, '/tab/feb/cell/C8'), state: 'missing', reason: 'Blank cell in saved page' },
    { requestedWindow: march, observedWindow: march, extractId: 'mar', revision: 'r2', retrievedOn: '2024-04-08',
      coverage: { status: 'coverage-recorded', capturedRows: 1, confirmedEmpty: false, issues: [] },
      reference: ref(marPage, 1, '/tab/mar/cell/C8'), state: 'estimated', method: 'Synthetic panel' },
  ]);
  reject(monthly, pins.monthly, ['monthly', 'orchard', 'crates', '2024-02', 'jan', 'feb', 'mar'], /does not match requested month/);
});

test('observed rank 14 is retained; absence from top 10 has unknown rank, not a loss event', () => {
  const result = report(ranked, pins.topK, rankArgs, 0);
  assert.deepEqual(result, { schemaVersion: 1, inputSha256: pins.topK, status: 'rank-unknown-in-truncated-capture',
    recordId: 'green-seed', fieldId: rankField, k: 10,
    prior: { extractId: 'past', revision: 'full', retrievedOn: '2024-02-02', state: 'observed', rank: 14, observedWindow: january,
      coverage: { status: 'coverage-recorded', capturedRows: 14, confirmedEmpty: false, issues: [] }, reference: ref(past, 14, '#past/position/14') },
    current: { extractId: 'recent', revision: 'top-only', retrievedOn: '2024-03-02', state: 'unknown', rank: null, snapshotWindow: february,
      coverage: { status: 'incomplete', capturedRows: 10, confirmedEmpty: false,
        issues: ['declared-partial', 'terminal-page-unverified', 'exact-total-unavailable'] },
      reference: null, reason: 'not-in-captured-prefix' },
  });
  reject(ranked, pins.topK, ['top-k', 'entry-9', rankField, 'past', 'recent', '10'], /not a later, ordered top-K prefix missing the record/);
  reject(ranked, pins.topK, [...rankArgs.slice(0, -1), '9'], /not a later, ordered top-K prefix missing the record/);
});

test('strict parsing and replay reject malformed bytes even under matching mutation-specific digests', () => {
  reject(Buffer.concat([duplicates, Buffer.from(' ')]), pins.duplicate, duplicateArgs, /does not match the retained pin/);
  reject(Buffer.alloc(1024 * 1024 + 1), pins.duplicate, duplicateArgs, /exceeds 1 MiB/);
  const mutation = (bytes, args, message) => reject(bytes, sha(bytes), args, message);
  const change = (bytes, before, after) => {
    const raw = bytes.toString('utf8');
    assert.ok(raw.includes(before));
    return Buffer.from(raw.replace(before, after));
  };
  mutation(change(duplicates, '"extracts":', '"extr\\u0061cts": [], "extracts":'), duplicateArgs, /Coverage replay rejected/);
  mutation(change(duplicates, '"page": 1', '"page": 1.00000000000000001'), duplicateArgs, /Coverage replay rejected/);
  mutation(change(duplicates, '"hasMore": true', '"hasMore": true, "selectedValue": 3'), duplicateArgs, /Unexpected page keys/);
  mutation(Buffer.concat([monthly, Buffer.from([0xff])]), monthlyArgs, /Coverage replay rejected/);
  mutation(change(monthly, '"value": 0', '"value": 1e-1000'), monthlyArgs, /Coverage replay rejected/);
  mutation(change(ranked, '"value": 14', '"value": 14.00000000000000001'), rankArgs, /Prior rank needs an observed positive integer/);
  const terminal = archive(prior, extract('recent', 'terminal', '2024-03-02', 10, [{ ...recent, hasMore: false }]));
  mutation(terminal, rankArgs, /Expected reconciled prior and nonterminal top-K capture/);
});
