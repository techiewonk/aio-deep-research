import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-held-registry-and-scope-comparison.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixture = (kind, data) => Buffer.from(JSON.stringify({ schemaVersion: 1, kind, data }));

function run(bytes, pin) {
  const child = spawnSync(process.execPath, [checker, pin], { input: bytes, encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024 });
  assert.ifError(child.error);
  return child;
}

function check(kind, data, expected, status = 0) {
  const bytes = fixture(kind, data);
  const pin = sha(bytes);
  const result = run(bytes, pin);
  assert.equal(result.stderr, '');
  assert.equal(result.status, status);
  assert.deepEqual(JSON.parse(result.stdout), { schemaVersion: 1, kind, inputSha256: pin, ...expected });
}

const scope = { measure: 'journeys', unit: 'trips', population: 'east-loop', grain: 'zone-total', period: '2025-06' };
const publicTotal = (value, changes) => ({ scope: { ...scope, ...changes }, cell: { status: 'public', value } });

test('a suppressed cell withholds reconciliation even if the scope matches', () => {
  check('totals', [{ scope, cell: { status: 'suppressed' } }, publicTotal(31)], {
    status: 'reconciliation-withheld', mismatches: [], suppressed: ['/data/0/cell'], comparison: null,
  }, 1);
});

test('public totals compare only at the same scope', () => {
  check('totals', [publicTotal(31), publicTotal(29, { population: 'west-loop', period: '2025-07' })], {
    status: 'reconciliation-withheld', mismatches: ['population', 'period'], suppressed: [], comparison: null,
  }, 1);
  check('totals', [publicTotal(31), publicTotal(29)], {
    status: 'comparable-as-recorded', mismatches: [], suppressed: [], comparison: { left: 31, right: 29, difference: 2 },
  });
});

test('three nested registry records keep omitted, null and numeric zero at their own raw pointers', () => {
  check('registry', [
    { id: 'birch', stats: {} },
    { id: 'ash', stats: { visits: null } },
    { id: 'elm', stats: { visits: 0 } },
  ], { records: [
    { id: 'birch', state: 'omitted', locator: null, parentLocator: '/data/0/stats', expectedLocator: '/data/0/stats/visits' },
    { id: 'ash', state: 'null', locator: '/data/1/stats/visits', value: null },
    { id: 'elm', state: 'observed-zero', locator: '/data/2/stats/visits', value: 0 },
  ] });
});

test('matching IDs verify a field change; a missing entity on the partial page does not verify deletion', () => {
  check('changes', {
    before: { retrievedOn: '2025-06-08', coverage: 'complete', records: [
      { id: 'alder', stats: { visits: 3 } }, { id: 'cedar', stats: { visits: 6 } },
    ] },
    after: { retrievedOn: '2025-06-10', coverage: 'partial', records: [{ id: 'alder', stats: { visits: 5 } }] },
  }, {
    beforeRetrievedOn: '2025-06-08', afterRetrievedOn: '2025-06-10', afterCoverage: 'partial',
    verified: [{ id: 'alder', field: 'visits',
      before: { id: 'alder', state: 'observed', locator: '/data/before/records/0/stats/visits', value: 3 },
      after: { id: 'alder', state: 'observed', locator: '/data/after/records/0/stats/visits', value: 5 } }],
    unresolved: [{ id: 'cedar', state: 'not-in-captured-page',
      before: { id: 'cedar', state: 'observed', locator: '/data/before/records/1/stats/visits', value: 6 }, after: null }],
  });
});

test('the pinned cached source binds the original observed rank and modeled count separately', () => {
  check('metrics', { sourceId: 'saved-public-bulletin', record: { popularityRank: 4, modeledUses: 73, model: 'panel-v2' } }, {
    sourceId: 'saved-public-bulletin', fields: [
      { field: 'popularityRank', kind: 'observed', value: 4, locator: '/data/record/popularityRank' },
      { field: 'modeledUses', kind: 'modeled', value: 73, locator: '/data/record/modeledUses', method: 'panel-v2', methodLocator: '/data/record/model' },
    ],
  });
});

test('record-level date and raw zero survive separately from no-match, failure and partial attempts', () => {
  check('attempts', [
    { status: 'matched', retrievedOn: '2025-07-09', records: [{ id: 'beech', asOf: '2025-07-01', visits: 0 }] },
    { status: 'no-match', retrievedOn: '2025-07-10', records: [] },
    { status: 'failed', retrievedOn: '2025-07-11', records: [] },
    { status: 'partial', retrievedOn: '2025-07-12', records: [] },
  ], { attempts: [
    { status: 'matched', retrievedOn: '2025-07-09', locator: '/data/0', observation: { recordId: 'beech', asOf: '2025-07-01',
      dateLocator: '/data/0/records/0/asOf', kind: 'observed', state: 'observed-zero', value: 0, locator: '/data/0/records/0/visits' } },
    { status: 'no-match', retrievedOn: '2025-07-10', locator: '/data/1', observation: null },
    { status: 'failed', retrievedOn: '2025-07-11', locator: '/data/2', observation: null },
    { status: 'partial', retrievedOn: '2025-07-12', locator: '/data/3', observation: null },
  ] });
});

test('stale pins, escaped duplicate keys, underflow-to-zero and oversized data all fail closed', () => {
  const bytes = fixture('registry', [{ id: 'oak', stats: { visits: 0 } }]);
  const assertRejected = (payload, pin, message) => {
    const result = run(payload, pin);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  };
  assertRejected(Buffer.concat([bytes, Buffer.from('\n')]), sha(bytes), /digest does not match/);
  for (const [literal, message] of [['0,"\\u0076isits":4', /Duplicate JSON key/], ['1e-400', /exact nonnegative integer/]]) {
    const altered = Buffer.from(bytes.toString().replace('"visits":0', `"visits":${literal}`));
    assertRejected(altered, sha(altered), message);
  }
  const oversized = Buffer.alloc(64 * 1024 + 1, 0x20);
  assertRejected(oversized, sha(oversized), /exceeds 64 KiB/);
});
