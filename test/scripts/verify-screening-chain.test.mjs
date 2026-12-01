import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/verify-screening-chain.mjs', import.meta.url));
const sha = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const abstractSha = 'a'.repeat(64);
const fullSha = 'b'.repeat(64);

function fixture(empty = false) {
  const protocol = { eligibility: 'Synthetic scope' };
  const protocolRevision = sha(protocol);
  const query = id => ({ id, provider: id, query: 'synthetic query', filters: '', executedOn: '2026-11-28',
    status: 'complete', totalKind: 'exact', reportedTotal: empty ? 0 : 1, expectedIds: [],
    pages: [{ number: 1, recordIds: empty ? [] : ['same-local-id'], hasMore: false }] });
  const search = { schemaVersion: 1, kind: 'search-export', protocolRevision, queries: ['A', 'B'].map(query) };
  const metadata = { recordId: 'same-local-id', title: 'Synthetic study report', year: 2026, version: 'v1', doi: '10.99999/test' };
  const identities = { schemaVersion: 1, records: empty ? [] : [
    { ...metadata, id: 'from-A', exportId: 'A' }, { ...metadata, id: 'from-B', exportId: 'B' },
  ] };
  const screening = (stage, sourceRevision) => {
    const review = reviewerId => ({ reviewerId, protocolRevision, sourceRevision, stage, decision: 'include', reason: 'Eligible in fixture' });
    return { schemaVersion: 1, kind: 'dual-screening-worklist', protocolRevision, stage,
      records: empty ? [] : [{ id: 'from-A', sourceRevision, first: review('one'), second: review('two') }] };
  };
  const handoff = { schemaVersion: 1, kind: 'search-screening-handoff', protocolSha256: protocolRevision,
    exports: search.queries.map(row => ({ id: row.id, exportSha256: sha(search), status: 'complete', recordIds: [...row.pages[0].recordIds] })),
    links: empty ? [] : search.queries.map(row => ({ exportId: row.id, recordId: 'same-local-id', reportId: 'from-A', basis: 'Verified exact identity' })),
    reports: empty ? [] : [{ id: 'from-A', titleSourceSha256: abstractSha, revisionSha256: fullSha, titleAbstract: 'include', fullText: 'include', studyId: 'study' }],
  };
  return { protocol, search, identities, handoff, 'title-abstract': screening('title-abstract', abstractSha), 'full-text': screening('full-text', fullSha) };
}

function runner(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-screen-chain-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return input => {
    for (const [name, data] of Object.entries(input)) writeFileSync(join(dir, `${name}.json`), JSON.stringify(data));
    const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, receipt: JSON.parse(result.stdout) };
  };
}

test('publishes checked counts only after exact export, identity, and current stage replay', t => {
  const run = runner(t);
  const input = fixture();
  const passed = run(input);
  assert.equal(passed.status, 0, passed.receipt.reason);
  assert.equal(passed.receipt.includedStudies, 1);
  assert.equal(passed.receipt.counts.duplicateRecordLinks, 1);
  assert.equal(passed.receipt.inputs.search, sha(input.search));

  for (const [change, reason] of [
    [data => { data.protocol = null; }, /nonempty frozen protocol/],
    [data => { data.search.queries[0].pages[0].hasMore = true; }, /Search export/],
    [data => { data.search.queries[0].pages[0].recordIds[0] = 'different'; data.handoff.exports.forEach(row => { row.exportSha256 = sha(data.search); }); }, /record set/],
    [data => { data.identities.records[1].doi = '10.99999/different'; }, /exact identity/],
    [data => { data.identities.records[1].version = 'v2'; }, /unresolved conflicts/],
    [data => { data['full-text'].records[0].second.sourceRevision = abstractSha; }, /source revision differs/],
    [data => { data.handoff.reports[0].fullText = 'exclude'; data.handoff.reports[0].studyId = null; data.handoff.reports[0].reason = 'Altered'; }, /decision or source revision/],
  ]) {
    const altered = fixture();
    change(altered);
    const blocked = run(altered);
    assert.equal(blocked.status, 1);
    assert.equal(blocked.receipt.includedStudies, null);
    assert.match(blocked.receipt.reason, reason);
  }
});

test('checked terminal empty exports produce a true zero only for empty downstream stages', t => {
  const run = runner(t);
  const input = fixture(true);
  const pass = run(input);
  assert.equal(pass.status, 0, pass.receipt.reason);
  assert.equal(pass.receipt.includedStudies, 0);
  input['full-text'].records.push({ id: 'extra', sourceRevision: fullSha });
  const blocked = run(input);
  assert.equal(blocked.status, 1);
  assert.equal(blocked.receipt.includedStudies, null);
  assert.match(blocked.receipt.reason, /review set differs/);
});

test('an adjudicated exclusion keeps its exact recorded reason', t => {
  const run = runner(t);
  const input = fixture();
  const full = input['full-text'];
  const review = full.records[0];
  review.first.decision = 'exclude';
  const pairSha256 = sha([review.id, full.protocolRevision, full.stage, review.sourceRevision,
    ...[review.first, review.second].map(row => [row.reviewerId, row.decision, row.reason])]);
  review.adjudication = { ...review.first, reviewerId: 'third', reason: 'Wrong population', pairSha256 };
  Object.assign(input.handoff.reports[0], { fullText: 'exclude', studyId: null, reason: 'Wrong population' });
  assert.equal(run(input).receipt.includedStudies, 0);
  input.handoff.reports[0].reason = 'Wrong design';
  const blocked = run(input);
  assert.equal(blocked.receipt.includedStudies, null);
  assert.match(blocked.receipt.reason, /exclusion reason differs/);
});

test('accepts a bounded stage worklist larger than 1 MiB', t => {
  const input = fixture(true);
  const ids = Array.from({ length: 600 }, (_, i) => `r-${i}`);
  const query = input.search.queries[0];
  query.reportedTotal = ids.length;
  query.pages[0].recordIds = ids;
  input.handoff.exports[0].recordIds = ids;
  input.handoff.exports.forEach(row => { row.exportSha256 = sha(input.search); });
  input.identities.records = ids.map(id => ({ id, title: `Synthetic ${id}`, year: 2026, version: 'v1', exportId: 'A', recordId: id }));
  input.handoff.links = ids.map(recordId => ({ exportId: 'A', recordId, reportId: recordId, basis: 'Retained report' }));
  const reason = 'x'.repeat(900);
  const title = input['title-abstract'];
  const review = reviewerId => ({ reviewerId, protocolRevision: title.protocolRevision, sourceRevision: abstractSha,
    stage: title.stage, decision: 'exclude', reason });
  title.records = ids.map(id => ({ id, sourceRevision: abstractSha, first: review('a'), second: review('b') }));
  input.handoff.reports = ids.map(id => ({ id, titleSourceSha256: abstractSha, revisionSha256: fullSha,
    titleAbstract: 'exclude', fullText: 'not-applicable', studyId: null, reason }));
  assert.ok(Buffer.byteLength(JSON.stringify(title)) > 1024 * 1024);
  const checked = runner(t)(input);
  assert.equal(checked.status, 0, checked.receipt.reason);
  assert.equal(checked.receipt.counts.titleAbstract.exclude, 600);
});
