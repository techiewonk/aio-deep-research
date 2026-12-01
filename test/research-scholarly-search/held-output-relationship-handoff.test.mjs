import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const bundle = new URL('../../skills/research-scholarly-search/', import.meta.url);
const fixture = new URL('assets/held-output-relationship-handoff.md', bundle);
const checker = fileURLToPath(new URL('scripts/check-search-export.mjs', bundle));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
// Independently retained checkout pins: LF bytes, including each JSON block's final LF.
const pins = {
  asset: '26d9d232d23e6deb01b6ae7181d64bf7130514dbe33459823e65eeeac88be324',
  search: 'c8b44615c599788ed1b8b926275d2c494e2b7f2cc099d64a939198823240a4d7',
  handoff: '5713babe20df5003308541333a9a83c38d0098dbf63aea130047929ef9bcb234',
};

function parseBlock(text) {
  assert.ok(Buffer.byteLength(text) <= 4096, 'JSON block too large');
  const data = JSON.parse(text);
  // This fixture uses canonical pretty JSON, not a relaxed parser. Re-serialization
  // catches duplicate members (including escaped names) and alternate encodings.
  assert.equal(`${JSON.stringify(data, null, 2)}\n`, text, 'Non-canonical fixture JSON');
  return data;
}

async function loadFixture() {
  const bytes = await readFile(fixture);
  assert.ok(bytes.length <= 8192, 'Fixture exceeds 8 KiB');
  assert.equal(sha256(bytes), pins.asset, 'Exact asset bytes changed');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  assert.ok(!text.startsWith('\uFEFF'), 'Fixture must not have a BOM');
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?\n)^```$/gm)].map(match => match[1]);
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks.map(sha256), [pins.search, pins.handoff]);
  const [search, handoff] = blocks.map(parseBlock);
  return { search, handoff, searchBytes: blocks[0] };
}

async function replay(t) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-held-relationships-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return async bytes => {
    const input = join(dir, 'search.json');
    await writeFile(input, bytes);
    const result = spawnSync(process.execPath, [checker, input], { encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    // The combined export must remain incomplete: a verified fallback does not close the primary gap.
    assert.equal(result.status, 1, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, 'not-complete');
    assert.equal(report.inputSha256, sha256(bytes));
    assert.equal(report.queries.length, 2);
    const [primary, fallback] = report.queries;
    assert.deepEqual(primary, {
      id: 'primary', declaredStatus: 'failed', status: 'failed', confirmedEmpty: false,
      retrieved: null, missingSentinelCount: null, issues: ['query-not-completed'],
      providerTranslation: 'not-recorded',
    });
    assert.equal(fallback.id, 'fallback');
    return fallback;
  };
}

test('pinned held handoff preserves revision, publication and data edges with capture provenance', async () => {
  const { search, handoff } = await loadFixture();
  const [primary, fallback] = search.queries;
  assert.deepEqual(search.queries.map(({ id }) => id), ['primary', 'fallback']);
  assert.equal(handoff.schemaVersion, 1);
  assert.equal(handoff.kind, 'held-output-relationship-handoff');
  assert.equal(handoff.status, 'held');
  assert.equal(handoff.seriesHandle, 'fixture:econ:regional-markets');
  assert.equal(primary.query, `series:${handoff.seriesHandle}`);
  assert.equal(fallback.query, primary.query);
  assert.equal(fallback.filters, primary.filters);
  assert.deepEqual([primary.status, primary.totalKind, primary.reportedTotal, primary.pages],
    ['failed', 'unknown', null, []]);
  assert.deepEqual(handoff.primaryCoverageGap, {
    queryId: primary.id, status: 'unavailable', reason: primary.reason,
    coverage: 'unknown', confirmedEmpty: false,
  });
  assert.equal(handoff.fallback.queryId, fallback.id);
  assert.equal(handoff.fallback.scope, 'authorized-public-metadata-only');
  const captures = handoff.fallback.captures;
  assert.deepEqual(captures, fallback.pages.map(({ number }) => ({
    id: `series-capture-p${number}`, page: number,
    locator: `https://regional-markets.invalid/series?page=${number}`,
    capturedOn: fallback.executedOn, origin: 'first-party-synthetic',
  })));
  const capturedIds = fallback.pages.flatMap(page => page.recordIds);
  assert.deepEqual(handoff.records.map(({ id }) => id), capturedIds);
  assert.equal(new Set(capturedIds).size, 4);
  assert.deepEqual(handoff.records, [
    { id: 'market-wp-r1', kind: 'working-paper', version: 'r1', captureId: captures[0].id },
    { id: 'market-wp-r2', kind: 'working-paper', version: 'r2', captureId: captures[1].id },
    { id: 'market-article', kind: 'journal-article', version: 'version-of-record', captureId: captures[1].id },
    { id: 'market-data-v1', kind: 'dataset', version: 'v1', captureId: captures[1].id },
  ]);
  for (const [i, page] of fallback.pages.entries()) {
    assert.deepEqual(handoff.records.filter(row => row.captureId === captures[i].id).map(row => row.id), page.recordIds);
  }
  assert.deepEqual(handoff.edges, [
    { from: 'market-wp-r2', type: 'revision-of', to: 'market-wp-r1', captureId: captures[1].id },
    { from: 'market-wp-r2', type: 'published-as', to: 'market-article', captureId: captures[1].id },
    { from: 'market-article', type: 'has-associated-dataset', to: 'market-data-v1', captureId: captures[1].id },
  ]);
});

test('replays complete fallback paging without turning a failed primary into an empty result', async t => {
  const { search, searchBytes } = await loadFixture();
  const verify = await replay(t);
  const fallback = await verify(searchBytes);
  assert.deepEqual(fallback, {
    id: 'fallback', declaredStatus: 'complete', status: 'complete-recorded', confirmedEmpty: false,
    retrieved: 4, missingSentinelCount: 0, issues: [], providerTranslation: 'not-recorded',
  });

  // A missing page should not pass merely because the supplied page claims to be terminal.
  const truncated = structuredClone(search);
  truncated.queries[1].pages.shift();
  const broken = await verify(JSON.stringify(truncated));
  assert.equal(broken.status, 'incomplete');
  assert.deepEqual(broken.issues, ['page-chain-break', 'reported-total-mismatch', 'expected-record-missing']);
  const unclosed = structuredClone(search);
  unclosed.queries[1].pages.at(-1).hasMore = true;
  const unterminated = await verify(JSON.stringify(unclosed));
  assert.equal(unterminated.status, 'incomplete');
  assert.deepEqual(unterminated.issues, ['terminal-page-unverified']);
});

test('strict fixture parsing rejects ambiguous JSON instead of accepting last-key-wins', () => {
  assert.throws(() => parseBlock('{"id":1,"\\u0069d":2}\n'), /Non-canonical/);
  assert.throws(() => parseBlock('\uFEFF{}\n'), SyntaxError);
  assert.throws(() => parseBlock('{}\n{}\n'), SyntaxError);
});
