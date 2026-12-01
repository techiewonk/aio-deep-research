import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-recorded-extract.mjs', import.meta.url));
const scope = { locator: 'local fixture row 1', observedFrom: '2025-01-01', observedThrough: '2025-01-31' };
const fields = [{ ...scope, id: 'observed', kind: 'observed', value: 0 },
  { ...scope, id: 'model', kind: 'estimated', value: 0, method: 'synthetic estimate' },
  { id: 'not-available', kind: 'unknown', value: null, reason: 'Not collected' },
  { id: 'masked', kind: 'withheld', value: null, reason: 'Not authorized for export' }];
const page = { page: 1, hasMore: false, captureSha256: 'a'.repeat(64), records: [{ id: 'opaque-row', fields }] };
const base = { id: 'extract', revision: 'snapshot-v1', status: 'complete', retrievedOn: '2025-03-01', total: 1, pages: [page] };
const worklist = extracts => JSON.stringify({ schemaVersion: 1, kind: 'dataset-extract-worklist', extracts });
function run(extracts) {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: typeof extracts === 'string' ? extracts : worklist(extracts) });
  if (result.error) throw result.error;
  assert.doesNotMatch(result.stdout, /opaque-row|local fixture row 1/);
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, error: result.stderr };
}

test('keeps observed zero, estimates, and unknown or withheld fields distinct', () => {
  const good = run([base]);
  assert.equal(good.status, 0, good.error);
  assert.deepEqual(good.report.extracts[0].fieldCounts, { observed: 1, estimated: 1, unknown: 1, withheld: 1, observedZero: 1 });
  const raw = worklist([base]).replace('"value":0', '"value":1e-400');
  assert.match(run(raw).error, /cannot be counted as observed zero/);
});

test('only a terminal exact empty extract is zero; partial and denied stay incomplete', () => {
  const empty = { ...base, id: 'empty', total: 0, pages: [{ ...page, records: [] }] };
  const partial = { ...base, id: 'unfinished', status: 'partial', reason: 'Second page unavailable', pages: [{ ...page, hasMore: true }] };
  const denied = { ...base, id: 'denied', status: 'denied', reason: 'No authorized access', total: null, pages: [] };
  const result = run([empty, partial, denied]);
  assert.equal(result.status, 1);
  assert.deepEqual(result.report.extracts.map(row => [row.status, row.confirmedEmpty, row.capturedRows]),
    [['coverage-recorded', true, 0], ['incomplete', false, 1], ['denied', false, null]]);
  assert.deepEqual(result.report.extracts[1].issues, ['declared-partial', 'terminal-page-unverified']);
  assert.match(run([{ ...denied, total: 0 }]).error, /cannot claim recorded coverage/);
});
