import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-scholarly-search/scripts/check-fielded-search-intake.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const v1 = { id: '2011.90871v1', title: 'Toy, "Copper" Gates', category: 'cs.FL', date: '2020-11-02', abstract: null };
const v2 = { ...v1, id: '2011.90871v2', date: '2020-11-03' };
const outside = { ...v1, id: '2010.80312v1', title: 'Toy Field Notes', category: 'cs.DL', date: '2020-10-31' };
const legacy = { id: 'math.LO/9804012v3', title: 'Toy Legacy Rules', category: 'math.LO', date: '1998-04-05', abstract: 'A synthetic abstract.' };
const archiveV1 = { ...v1, abstract: 'Synthetic, first\r\nline and second line.' };
const archiveV2 = { ...v2, abstract: 'Synthetic revision abstract.' };
const page = (queryId, field, query, number, hasMore, hits) => ({ schemaVersion: 1, queryId, field, query, number, hasMore, hits });
const fixtures = {
  author: {
    format: 'csv', field: 'author', query: '  au:"Rowan, Q"  ',
    source: [
      'queryId,field,query,number,hasMore',
      'author,author,"  au:""Rowan, Q""  ",1,false',
      'id,title,category,date,abstract',
      '2011.90871v1,"Toy, ""Copper"" Gates",cs.FL,2020-11-02,',
      '2010.80312v1,Toy Field Notes,cs.DL,2020-10-31,',
      '',
    ].join('\r\n'),
    sha256: 'ac09c80ccffbf0fc238dc5e3e82f086b67095929d7fbe35b103cfb20b8a389e8',
  },
  keyword: {
    format: 'json', field: 'keyword', query: 'ti:"hinge"\tAND  abs:"latch"',
    sha256: '55a19eb234d3133014af371629c2e639cbc0b793b621543c3ce16389975d4d2d',
  },
  category: { format: 'json', field: 'category', query: 'cat:cs.FL', sha256: '8b01a9af27c13b61b180301170ecded85dc0088dbf330d13595b7c4f476e6f81' },
  date: { format: 'json', field: 'date', query: 'submittedDate:[202011010000 TO 202011302359]', sha256: '8a60c754d261185269ca7e2e5d4f5b0e769f9aea90d37a53b7b2eb472f79d336' },
  archive: {
    format: 'csv', field: 'category', query: '(cat:cs.FL OR  cat:math.LO)',
    source: [
      'queryId,field,query,number,hasMore',
      'archive,category,(cat:cs.FL OR  cat:math.LO),1,true',
      'id,title,category,date,abstract',
      '2011.90871v1,"Toy, ""Copper"" Gates",cs.FL,2020-11-02,"Synthetic, first\r\nline and second line."',
      'math.LO/9804012v3,Toy Legacy Rules,math.LO,1998-04-05,A synthetic abstract.',
    ].join('\n'),
    sha256: 'a57eaa20b3e9250a93e507b4231d56bebb7f29c572590b4355238856f817ec52',
  },
  terminal: { format: 'json', field: 'category', query: '(cat:cs.FL OR  cat:math.LO)', sha256: '7b9c0b0bec16a7f5e3c8fb3461b80353cf3991875cc7d578ef1302e0a417cb51' },
};
fixtures.keyword.source = JSON.stringify(page('keyword', 'keyword', fixtures.keyword.query, 1, false, [v2]));
fixtures.category.source = JSON.stringify(page('category', 'category', fixtures.category.query, 1, false, [v1]));
fixtures.date.source = JSON.stringify(page('date', 'date', fixtures.date.query, 1, false, []));
fixtures.terminal.source = JSON.stringify(page('archive', 'category', fixtures.terminal.query, 2, false, [archiveV2]));
const spec = ({ format, sha256 }) => ({ format, sha256 });
const query = (id, total, ...pages) => ({ id, field: pages[0].field, query: pages[0].query, total, pages: pages.map(spec) });
const fielded = [fixtures.author, fixtures.category, fixtures.date, fixtures.keyword];
const fieldedPlan = {
  schemaVersion: 1, scope: { categories: ['cs.FL'], from: '2020-11-01', through: '2020-11-30' },
  minimum: 3, followUp: [v2.id], queries: fielded.map((fixture, i) => query(['author', 'category', 'date', 'keyword'][i], [2, 1, 0, 1][i], fixture)),
};
const archive = [fixtures.archive, fixtures.terminal];
const archivePlan = {
  schemaVersion: 1, scope: { categories: ['cs.FL', 'math.LO'], from: '1998-04-05', through: '2020-11-03' },
  minimum: 3, followUp: [], queries: [query('archive', 3, ...archive)],
};
const fieldedPlanPin = 'f656f2891d626981cb9873a8a15e2c1bd9f8c3ac0ca0c0884aec7f852090cc2f';
const archivePlanPin = 'adc8926aa9aeb9b07841356dee5ccce2a4121464717352ef23284477db3120af';

function invoke(t, plan, pages, planPin) {
  const directory = mkdtempSync(join(tmpdir(), 'fielded-search-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const planBytes = Buffer.from(typeof plan === 'string' ? plan : JSON.stringify(plan));
  const originals = [[join(directory, 'plan.json'), planBytes],
    ...pages.map(({ format, source }, i) => [join(directory, `page${i}.${format}`), Buffer.from(source)])];
  for (const [file, bytes] of originals) writeFileSync(file, bytes);
  const [planFile, ...pageFiles] = originals.map(([file]) => file);
  const result = spawnSync(process.execPath, [checker, planFile, planPin ?? hash(planBytes), ...pageFiles], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(readdirSync(directory).length, originals.length, 'must not create acquisition artifacts');
  for (const [file, bytes] of originals) assert.deepEqual(readFileSync(file), bytes);
  return { exit: result.status, stderr: result.stderr, receipt: result.stdout ? JSON.parse(result.stdout) : null };
}

const source = (queryId, page, row) => ({ queryId, page, row });
function expectExit(result, exit) {
  assert.equal(result.exit, exit, result.stderr || JSON.stringify(result.receipt));
  assert.equal(result.stderr, '');
  assert.equal(result.receipt.acquisition, 'not-attempted');
  assert.ok(result.receipt.records.every(record => !('pdfReceipt' in record)));
  return result.receipt;
}
function changed(fixture, source) { return { ...fixture, source, sha256: hash(source) }; }
function replayChanged(t, terminal, plan = archivePlan) {
  return invoke(t, { ...plan, queries: [query('archive', plan.queries[0].total, archive[0], terminal)] }, [archive[0], terminal]);
}

test('fielded CSV/JSON preserves exact queries, scoped dedup, versions, shortfall and pinned selection', t => {
  const receipt = expectExit(invoke(t, fieldedPlan, fielded, fieldedPlanPin), 1);
  assert.equal(receipt.planSha256, fieldedPlanPin);
  assert.equal(receipt.status, 'minimum-shortfall');
  assert.equal(receipt.shortfall, 1);
  assert.deepEqual(receipt.queries.map(q => [q.id, q.field, q.query, q.status, q.rawHits, q.pages[0].sha256]),
    fieldedPlan.queries.map(q => [q.id, q.field, q.query, 'complete-recorded', q.total, q.pages[0].sha256]));
  assert.deepEqual(receipt.records, [
    { ...v1, version: 'v1', status: 'metadata-only', provenance: [source('author', 1, 1), source('category', 1, 1)], followUp: 'held' },
    { ...v2, version: 'v2', status: 'metadata-only', provenance: [source('keyword', 1, 1)], followUp: 'selected' },
  ]);
  assert.deepEqual(receipt.duplicates, [{ id: v1.id, kept: source('author', 1, 1), duplicate: source('category', 1, 1) }]);
  assert.deepEqual(receipt.exclusions, [{ id: outside.id, source: source('author', 1, 2), reasons: ['category-outside-scope', 'date-outside-scope'] }]);
  assert.deepEqual(receipt.requestedFollowUp, [v2.id]);
  assert.deepEqual(receipt.selectedFollowUp, [v2.id]);
});

test('a nonempty author/category/date replay keeps both revisions as metadata only', t => {
  const dateHitPage = { ...fixtures.date, source: JSON.stringify(page('date', 'date', fixtures.date.query, 1, false, [v2])),
    sha256: 'd91a1fc99367213e71247977ff2749f3c5f3525cc9a93c6614fd1c805430a91f' };
  const plan = { ...fieldedPlan, followUp: [], queries: [...fieldedPlan.queries.slice(0, 2), query('date', 1, dateHitPage)] };
  const receipt = expectExit(invoke(t, plan, [fixtures.author, fixtures.category, dateHitPage],
    'f83d14b081254a593cfbc54a00dba529516d8ca177be3e30d8b7e520b8bc501b'), 1);
  assert.equal(receipt.status, 'minimum-shortfall');
  assert.equal(receipt.shortfall, 1);
  assert.deepEqual(receipt.queries.map(q => [q.field, q.query, q.rawHits]),
    plan.queries.map(q => [q.field, q.query, q.total]));
  assert.deepEqual(receipt.records.map(record => [record.id, record.version, record.status, record.provenance]), [
    [v1.id, 'v1', 'metadata-only', [source('author', 1, 1), source('category', 1, 1)]],
    [v2.id, 'v2', 'metadata-only', [source('date', 1, 1)]],
  ]);
  assert.deepEqual(receipt.duplicates, [{ id: v1.id, kept: source('author', 1, 1), duplicate: source('category', 1, 1) }]);
});

test('two pinned pages prove the recorded terminal disposition with legacy and modern abstract-only revisions', t => {
  const receipt = expectExit(invoke(t, archivePlan, archive, archivePlanPin), 0);
  assert.equal(receipt.status, 'complete');
  assert.equal(receipt.shortfall, 0);
  assert.deepEqual(receipt.queries, [{ id: 'archive', field: 'category', query: fixtures.archive.query, declaredTotal: 3, rawHits: 3,
    status: 'complete-recorded', issues: [], pages: [
      { ...spec(archive[0]), expectedPage: 1, number: 1, hasMore: true, rawHits: 2, status: 'read' },
      { ...spec(archive[1]), expectedPage: 2, number: 2, hasMore: false, rawHits: 1, status: 'read' },
    ] }]);
  assert.deepEqual(receipt.records, [archiveV1, legacy, archiveV2].map((hit, i) => ({ ...hit,
    version: ['v1', 'v3', 'v2'][i], status: 'abstract-only', provenance: [source('archive', i === 2 ? 2 : 1, i === 1 ? 2 : 1)], followUp: 'held' })));
  assert.deepEqual(receipt.selectedFollowUp, []);
  assert.deepEqual(receipt.duplicates, []);
  assert.deepEqual(receipt.exclusions, []);
});

test('a missing terminal page blocks normalization regardless of the minimum', t => {
  const receipt = expectExit(invoke(t, archivePlan, archive.slice(0, 1), archivePlanPin), 1);
  assert.equal(receipt.status, 'incomplete-pages');
  assert.deepEqual(receipt.queries[0].issues, ['page-missing', 'raw-total-mismatch']);
  assert.deepEqual(receipt.records, []);
  assert.deepEqual(receipt.selectedFollowUp, []);
  assert.equal(receipt.shortfall, null);
});

test('independent page checks reject bad sequence, closure, total and verbatim provenance despite matching pins', t => {
  const terminal = JSON.parse(fixtures.terminal.source);
  const mutations = [
    [{ ...terminal, hasMore: true }, 'terminal-page-unverified'],
    [{ ...terminal, number: 1 }, 'page-number-mismatch'],
    [{ ...terminal, query: terminal.query.replace('  ', ' ') }, 'query-provenance-mismatch'],
    [{ ...terminal, hits: [] }, 'raw-total-mismatch'],
  ];
  for (const [value, issue] of mutations) {
    const receipt = expectExit(replayChanged(t, changed(fixtures.terminal, JSON.stringify(value))), 1);
    assert.equal(receipt.status, 'incomplete-pages');
    assert.deepEqual(receipt.queries[0].issues, [issue]);
    assert.deepEqual(receipt.records, []);
  }
  const first = changed(archive[0], archive[0].source.replace(',1,true\n', ',1,false\n'));
  const plan = { ...archivePlan, queries: [query('archive', 3, first, archive[1])] };
  assert.deepEqual(expectExit(invoke(t, plan, [first, archive[1]]), 1).queries[0].issues, ['premature-terminal-page']);
});

test('exact byte pins fail closed for plan selection drift, changed page bytes and swapped pages', t => {
  for (const [plan, pages, planPin, message] of [
    [{ ...fieldedPlan, followUp: [v1.id] }, fielded, fieldedPlanPin, /plan SHA-256 pin mismatch/],
    [archivePlan, [archive[0], { ...archive[1], source: `${archive[1].source}\n` }], archivePlanPin, /page SHA-256 pin mismatch/],
    [archivePlan, [...archive].reverse(), archivePlanPin, /page SHA-256 pin mismatch/],
  ]) {
    const result = invoke(t, plan, pages, planPin);
    assert.equal(result.exit, 2);
    assert.equal(result.receipt, null);
    assert.match(result.stderr, message);
  }
});

test('strict parser rejects malformed or ambiguous pinned inputs', t => {
  const terminal = fixtures.terminal.source;
  const invalid = [
    [terminal.replace('"hasMore":false', '"hasMore":true,"hasM\\u006fre":false'), /Duplicate JSON member/],
    [terminal.replace(v2.id, '2011.90871v000002'), /Invalid hit metadata/],
    [terminal.replace(v2.id, '2011.90871'), /Invalid hit metadata/],
    [terminal.replace(v2.id, `${v2.id}999999`), /Invalid hit metadata/],
    [terminal.replace(v2.id, '2013.90871v2'), /Invalid hit metadata/],
    [terminal.replace(v2.id, 'math.LO/9813012v3'), /Invalid hit metadata/],
    [terminal.replace('"abstract":', '"pdfReceipt":null,"abstract":'), /Invalid hit metadata/],
    [`﻿${terminal}`, /must not have a BOM/],
    [Buffer.concat([Buffer.from(terminal), Buffer.from([0xff])]), /not valid UTF-8/],
  ];
  for (const [value, diagnostic] of invalid) {
    const result = replayChanged(t, changed(fixtures.terminal, value));
    assert.equal(result.exit, 2);
    assert.equal(result.receipt, null);
    assert.match(result.stderr, diagnostic);
  }
  for (const invalidCsv of [archive[0].source.replace('Gates",cs', 'Gates"x,cs'), `${archive[0].source},extra`]) {
    const first = changed(archive[0], invalidCsv);
    const plan = { ...archivePlan, queries: [query('archive', 3, first, archive[1])] };
    const result = invoke(t, plan, [first, archive[1]]);
    assert.equal(result.exit, 2);
    assert.match(result.stderr, /CSV/);
  }
});

test('excluded follow-up fails closed and duplicate identity with conflicting metadata is not merged', t => {
  const followUp = expectExit(invoke(t, { ...fieldedPlan, followUp: [outside.id, v2.id] }, fielded), 1);
  assert.equal(followUp.status, 'unresolved-follow-up');
  assert.deepEqual(followUp.unresolvedFollowUp, [outside.id]);
  assert.deepEqual(followUp.selectedFollowUp, []);
  assert.equal(followUp.shortfall, 1);
  assert.ok(followUp.records.every(record => record.followUp === 'held'));
  const disagree = changed(fixtures.terminal, fixtures.terminal.source.replace(JSON.stringify(archiveV2),
    JSON.stringify({ ...archiveV1, title: 'A different title' })));
  const conflict = expectExit(replayChanged(t, disagree), 1);
  assert.equal(conflict.status, 'conflicting-hit-metadata');
  assert.deepEqual(conflict.conflicts, [{ id: v1.id, first: source('archive', 1, 1), conflicting: source('archive', 2, 1) }]);
  assert.deepEqual(conflict.records, []);
  assert.equal(conflict.shortfall, null);
});
