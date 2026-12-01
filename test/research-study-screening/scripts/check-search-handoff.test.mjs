import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-study-screening/scripts/check-search-handoff.mjs', import.meta.url));
const digest = 'a'.repeat(64);
const first = { id: 'A', exportSha256: digest, status: 'complete', recordIds: ['one', 'two', 'three'] };
const second = { ...first, id: 'B', recordIds: ['overlap'] };
const link = (exportId, recordId, reportId) => ({ exportId, recordId, reportId, basis: 'Reviewed exact report identity' });
const included = id => ({ id, revisionSha256: digest, titleAbstract: 'include', fullText: 'include', studyId: 'study-1' });
const input = { kind: 'search-screening-handoff', schemaVersion: 1, protocolSha256: digest,
  exports: [first, second], links: [link('A', 'one', 'r1'), link('A', 'two', 'r2'), link('A', 'three', 'r3'), link('B', 'overlap', 'r1')],
  reports: [included('r1'), included('r2'), { ...included('r3'), titleAbstract: 'exclude', fullText: 'not-applicable', studyId: null, reason: 'Scope' }],
};
const run = overrides => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({ ...input, ...overrides }) });
  if (result.error) throw result.error;
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
};

test('reconciles source records, duplicate reports, and distinct included studies', () => {
  const result = run({});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.report.counts, { sourceRecords: 4, linkedRecords: 4, distinctLinkedReports: 3, duplicateRecordLinks: 1,
    titleAbstract: { include: 2, exclude: 1, pending: 0 }, fullText: { include: 2, exclude: 0, pending: 0, unavailable: 0, 'not-applicable': 1 } });
  assert.equal(result.report.includedStudies, null);
  assert.equal(result.report.provisionalIncludedStudies, 1);
});

test('incomplete search, unavailable text, and unlinked records each block final counts', () => {
  const reports = [{ ...input.reports[0], fullText: 'unavailable', reason: 'Not obtained', studyId: null }, ...input.reports.slice(1)];
  const result = run({ exports: [first, { ...second, status: 'partial' }], links: input.links.slice(0, 3), reports });
  assert.equal(result.status, 1);
  assert.equal(result.report.includedStudies, null);
  assert.equal(result.report.counts.fullText.unavailable, 1);
  assert.deepEqual(result.report.incompleteExports, [{ id: 'B', status: 'partial' }]);
  assert.deepEqual(result.report.unlinkedRecords, [{ exportId: 'B', recordId: 'overlap' }]);
  assert.match(run({ reports: [{ ...input.reports[0], titleAbstract: 'pending' }, ...input.reports.slice(1)] }).stderr, /stage order/);
});

test('checked export and exact-identity receipts feed a recorded study handoff', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-evidence-flow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const execute = (relative, input) => {
    const path = join(dir, 'worklist.json');
    const bytes = Buffer.from(JSON.stringify(input));
    writeFileSync(path, bytes);
    const tool = fileURLToPath(new URL(`../../../skills/${relative}`, import.meta.url));
    const result = spawnSync(process.execPath, [tool, path], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.inputSha256, createHash('sha256').update(bytes).digest('hex'));
    return receipt;
  };
  const query = (id, recordIds) => ({ id, provider: `Index-${id}`, query: 'synthetic question', filters: '', executedOn: '2026-11-28',
    status: 'complete', totalKind: 'exact', reportedTotal: recordIds.length, expectedIds: [], pages: [{ number: 1, recordIds, hasMore: false }] });
  const queries = [query('A', ['one', 'two']), query('B', ['overlap'])];
  const exportCheck = execute('research-scholarly-search/scripts/check-search-export.mjs',
    { schemaVersion: 1, kind: 'search-export', protocolRevision: 'v1', queries });
  assert.equal(exportCheck.status, 'coverage-recorded');
  const sharedMetadata = { title: 'Synthetic report', year: 2026, version: 'final' };
  const identities = execute('research-bibliography-management/scripts/reconcile-identities.mjs', { schemaVersion: 1, records: [
    { ...sharedMetadata, id: 'one', doi: '10.99999/one' },
    { ...sharedMetadata, id: 'overlap', doi: '10.99999/one' },
    { ...sharedMetadata, id: 'two', doi: '10.99999/two' },
  ] });
  assert.equal(identities.merged.length, 1);
  const { keptId, duplicateIds } = identities.merged[0];
  assert.deepEqual([keptId, duplicateIds], ['one', ['overlap']]);
  // This mapping represents the operator's reviewed links, not autonomous matching.
  const exports = queries.map((q, index) => ({ id: q.id, exportSha256: exportCheck.inputSha256,
    status: exportCheck.queries[index].status === 'complete-recorded' ? 'complete' : 'partial', recordIds: q.pages[0].recordIds }));
  const outcome = run({ exports, links: [link('A', keptId, 'r1'), link('A', 'two', 'r2'), link('B', duplicateIds[0], 'r1')],
    reports: [included('r1'), included('r2')] });
  assert.equal(outcome.status, 0, outcome.stderr);
  assert.equal(outcome.report.counts.duplicateRecordLinks, 1);
  assert.equal(outcome.report.counts.fullText.include, 2);
  assert.equal(outcome.report.includedStudies, null);
  assert.equal(outcome.report.provisionalIncludedStudies, 1);
});
