import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-data-quality-audit/scripts/check-dataset-review-bounds.mjs', import.meta.url));
// Original synthetic inputs, with literal independent pins (not derived by the replay).
const BOUND = '{"schemaVersion":1,"maxRows":8,"lowerInclusive":11,"upperInclusive":29}\n';
const TABLE = '[{"reading":17},{"reading":""},{"reading":11},{"reading":413},{"reading":" \\t"},{"reading":null},{},{"reading":29}]\n';
const BOUND_PIN = '1b7964ae604b284b218ed791f410f0fbdb2a5e6da5ea6b889b79214f000a1442';
const TABLE_PIN = 'd1f817b00b52382ef2bdf56bc5b8c288d2baf9c983490a201ec90e598f7b8faf';

// Negative cases testing behavior after successful verification need their own digests.
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dataset-review-bounds-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const boundPath = join(dir, 'bound.json');
  const tablePath = join(dir, 'table.json');
  function run({ bound = BOUND, table = TABLE, boundPin = BOUND_PIN, tablePin = TABLE_PIN } = {}) {
    writeFileSync(boundPath, bound);
    writeFileSync(tablePath, table);
    const result = spawnSync(process.execPath, [script, boundPath, tablePath, boundPin, tablePin], {
      encoding: 'utf8', timeout: 5000, maxBuffer: 16 * 1024,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.deepEqual(readFileSync(boundPath), Buffer.from(bound));
    assert.deepEqual(readFileSync(tablePath), Buffer.from(table));
    return result;
  }
  return { run, boundPath, tablePath };
}

function expectFailure(result, message) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), message);
}

function expectProfile(result, counts, reviewRequired) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim(), JSON.stringify({ schemaVersion: 1, counts, reviewRequired }));
}

test('frozen synthetic replay reports only aggregates and leaves both files unchanged', t => {
  const { run } = fixture(t);
  expectProfile(run(), { rows: 8, blank: 2, null: 1, absent: 1, numeric: 4, outsideReviewBound: 1 }, true);
});

test('bounds are inclusive, with flags on either side and not for blanks alone', t => {
  const { run } = fixture(t);
  const within = '[{"reading":11},{"reading":29},{"reading":""}]';
  expectProfile(run({ table: within, tablePin: hash(within) }),
    { rows: 3, blank: 1, null: 0, absent: 0, numeric: 2, outsideReviewBound: 0 }, false);
  const below = '[{"reading":10}]';
  expectProfile(run({ table: below, tablePin: hash(below) }),
    { rows: 1, blank: 0, null: 0, absent: 0, numeric: 1, outsideReviewBound: 1 }, true);
});

test('each exact-byte pin is required even for JSON-equivalent changes', t => {
  const { run } = fixture(t);
  expectFailure(run({ bound: BOUND.replace('\n', '\r\n') }), 'Review bound SHA-256 mismatch.');
  expectFailure(run({ table: TABLE.trimEnd() }), 'Table SHA-256 mismatch.');
  expectFailure(run({ tablePin: '' }),
    'Usage: check-dataset-review-bounds.mjs BOUND_FILE TABLE_FILE BOUND_SHA256 TABLE_SHA256');
});

test('rejects literal, escaped-equivalent, and nested duplicate JSON keys', t => {
  const { run } = fixture(t);
  const bound = BOUND.replace('"maxRows":8', '"maxRows":4,"maxRows":8');
  expectFailure(run({ bound, boundPin: hash(bound) }), 'Review bound contains a duplicate JSON key.');
  for (const table of ['[{"reading":1,"re\\u0061ding":2}]', '[{"reading":{"x":1,"x":2}}]']) {
    expectFailure(run({ table, tablePin: hash(table) }), 'Table contains a duplicate JSON key.');
  }
});

test('enforces independent byte limits, depth, and the predeclared row limit', t => {
  const { run } = fixture(t);
  const bound = BOUND.padEnd(1025);
  expectFailure(run({ bound, boundPin: hash(bound) }), 'Review bound exceeds byte limit.');
  const oversized = TABLE.padEnd(16 * 1024 + 1);
  expectFailure(run({ table: oversized, tablePin: hash(oversized) }), 'Table exceeds byte limit.');
  const deep = '['.repeat(9) + ']'.repeat(9);
  expectFailure(run({ table: deep, tablePin: hash(deep) }), 'Table exceeds JSON depth limit.');
  const tooMany = '[' + Array(9).fill('{}').join(',') + ']';
  expectFailure(run({ table: tooMany, tablePin: hash(tooMany) }), 'Table exceeds the declared row limit.');
});

test('rejects invalid bound schemas, malformed JSON, and invalid row shapes without leaking values', t => {
  const { run } = fixture(t);
  for (const bound of [BOUND.replace('"maxRows":8', '"maxRows":129'), BOUND.replace('"upperInclusive":29', '"upperInclusive":10')]) {
    expectFailure(run({ bound, boundPin: hash(bound) }), 'Review bound has an invalid schema or limits.');
  }
  for (const table of ['[{"reading":"unclosed', Buffer.from([0xff])]) {
    expectFailure(run({ table, tablePin: hash(table) }), 'Table is not valid UTF-8 JSON.');
  }
  const extra = '[{"private-label":"private-value"}]';
  expectFailure(run({ table: extra, tablePin: hash(extra) }), 'Table contains an invalid row.');
  for (const table of ['[{"reading":"413"}]', '[{"reading":1e999}]']) {
    expectFailure(run({ table, tablePin: hash(table) }), 'Table contains an invalid reading.');
  }
});

test('rejects a directory as an input without showing its path', t => {
  const { boundPath, tablePath } = fixture(t);
  writeFileSync(boundPath, BOUND);
  const result = spawnSync(process.execPath, [script, boundPath, join(tablePath, '..'), BOUND_PIN, TABLE_PIN],
    { encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  expectFailure(result, 'Table must be a regular file.');
});
