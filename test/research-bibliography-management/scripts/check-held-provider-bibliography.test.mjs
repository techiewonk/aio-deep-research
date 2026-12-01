import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-provider-bibliography.mjs', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const testItem = () => ({
  itemId: 'toy-prism', reviewedKey: 'PrismSketch2042',
  metadata: {
    entryType: 'article', displayTitle: 'Paper prism {RGB} in café light', issuedYear: 2042, releaseVersion: 'proof-1',
    creators: [{ surname: 'Flint', forename: 'Éda' }, { surname: 'Flint-Smith', forename: 'Noa' }],
    editors: [{ surname: 'Paper', forename: 'Ari' }], periodical: 'Fictional Prism Notes',
    volumeLabel: '02', issueLabel: '4', pageRange: '7--9', doiText: 'https://doi.org/10.99999/TOY-PRISM', pmidText: '9999999999999999',
  },
});
const envelope = (...items) => ({ schemaVersion: 1, kind: 'synthetic-held-bibliography', items });
const fixture = (...items) => `${JSON.stringify(envelope(...items), null, 2)}\n`;

function harness(t) {
  const directory = mkdtempSync(join(tmpdir(), 'test-held-provider-bibliography-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return (bytes, pin = digest(bytes)) => {
    const path = join(directory, 'fixture.json');
    writeFileSync(path, bytes);
    const result = spawnSync(process.execPath, [script, path, pin], {
      encoding: 'utf8', timeout: 60000,
      env: { ...process.env, TEMP: directory, TMP: directory, TMPDIR: directory },
    });
    assert.ifError(result.error);
    assert.deepEqual(readFileSync(path), Buffer.from(bytes), 'source input is unchanged');
    assert.deepEqual(readdirSync(directory), ['fixture.json'], 'no temporary artifacts remain');
    return result;
  };
}

const keySet = obj => Object.keys(obj).sort();

test('maps a pinned synthetic singleton with exact lineage and replays every reviewed BibTeX field', t => {
  const item = testItem();
  const bytes = fixture(item);
  const result = harness(t)(bytes);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'round-trip-preserved');
  assert.equal(report.sourceSha256, digest(bytes));
  assert.equal(report.worklistSha256, digest(JSON.stringify(report.worklist)));
  const paths = {
    id: 'itemId', key: 'reviewedKey', title: 'metadata/displayTitle', year: 'metadata/issuedYear', version: 'metadata/releaseVersion',
    type: 'metadata/entryType', author: 'metadata/creators', editor: 'metadata/editors', journal: 'metadata/periodical', volume: 'metadata/volumeLabel',
    number: 'metadata/issueLabel', pages: 'metadata/pageRange', doi: 'metadata/doiText', pmid: 'metadata/pmidText',
  };
  assert.deepEqual(report.worklist, { schemaVersion: 1, records: [{
    id: 'toy-prism', title: 'Paper prism {RGB} in café light', year: 2042, version: 'proof-1',
    doi: 'https://doi.org/10.99999/TOY-PRISM', pmid: '9999999999999999',
    bibtex: {
      key: 'PrismSketch2042', type: 'article', authors: [{ family: 'Flint', given: 'Éda' }, { family: 'Flint-Smith', given: 'Noa' }],
      editors: [{ family: 'Paper', given: 'Ari' }], journal: 'Fictional Prism Notes', volume: '02', number: '4', pages: '7--9',
      provenance: Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, { sourceSha256: digest(bytes), locator: `/items/0/${path}` }])),
    },
  }] });
  assert.equal(report.bibtex, [
    '@article{PrismSketch2042,',
    String.raw`  title = {{Paper prism \textbraceleft{}RGB\textbraceright{} in café light}},`,
    '  author = {{Flint}, {Éda} and {Flint-Smith}, {Noa}},',
    '  editor = {{Paper}, {Ari}},',
    '  year = {2042},',
    '  note = {Version: proof-1},',
    '  journal = {Fictional Prism Notes},',
    '  volume = {02},',
    '  number = {4},',
    '  pages = {7--9},',
    '  doi = {10.99999/toy-prism},',
    '  pmid = {9999999999999999},',
    '}',
    '',
  ].join('\n'));
  assert.equal(report.receipt.status, 'round-trip-preserved');
  assert.equal(report.receipt.inputSha256, report.worklistSha256);
  assert.equal(report.receipt.bibtexSha256, digest(report.bibtex));
  assert.deepEqual(report.receipt.findings, []);
  assert.deepEqual(report.receipt.keyMap, [{ citationKey: 'PrismSketch2042', keptId: 'toy-prism', sourceIds: ['toy-prism'] }]);
});

test('withholds every key, mapped row, BibTeX and receipt on a shared-DOI version conflict', t => {
  const first = testItem();
  const second = testItem();
  second.itemId = 'toy-prism-final';
  second.reviewedKey = 'PrismFinal2042';
  second.metadata.releaseVersion = 'final-2';
  second.metadata.doiText = 'doi:10.99999/toy-prism';
  delete second.metadata.pmidText; // Only the normalized DOI connects the two rows.
  const third = { itemId: 'toy-unrelated', reviewedKey: 'Unrelated2042',
    metadata: { entryType: 'misc', displayTitle: 'Unrelated', issuedYear: 2042, releaseVersion: 'draft-1', creators: first.metadata.creators } };
  const bytes = fixture(first, second, third);
  const result = harness(t)(bytes);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'blocked');
  assert.equal(report.sourceSha256, digest(bytes));
  assert.deepEqual(keySet(report), ['findings', 'schemaVersion', 'sourceSha256', 'status', 'worklistSha256']);
  assert.deepEqual(report.findings, [{ code: 'identity-unresolved', recordIds: ['toy-prism', 'toy-prism-final'],
    reasons: ['different-or-unverified-version'] }]);
  for (const item of [first, second, third]) assert.ok(!result.stdout.includes(item.reviewedKey));
});

test('also blocks same-version merges and case-colliding keys instead of dropping rows or rekeying', t => {
  const run = harness(t);
  const first = testItem();
  const second = testItem();
  second.itemId = 'toy-second';
  second.reviewedKey = 'PrismVariant2042';
  let result = run(fixture(first, second));
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings, [{ code: 'identity-merge-not-round-tripped', recordIds: ['toy-prism', 'toy-second'] }]);
  assert.ok(!result.stdout.includes(second.reviewedKey));
  second.metadata.doiText = '10.99999/other-prism';
  delete second.metadata.pmidText;
  second.reviewedKey = first.reviewedKey.toLowerCase();
  result = run(fixture(first, second));
  assert.equal(result.status, 1, result.stderr);
  const { findings } = JSON.parse(result.stdout);
  assert.ok(findings.some(finding => finding.code === 'citation-key-collision'));
  assert.ok(!result.stdout.includes(second.reviewedKey));
});

test('rejects changed exact bytes, duplicate escaped JSON keys, duplicate IDs and ambiguous year tokens', t => {
  const item = testItem();
  const bytes = fixture(item);
  const run = harness(t);
  const bad = [
    [bytes.replaceAll('\n', '\r\n'), digest(bytes), /SHA-256/],
    [bytes.replace('"displayTitle":', String.raw`"displayTitle": "shadowed", "displayTitle":`), undefined, /Duplicate JSON object key/],
    [fixture(item, item), undefined, /duplicate item ID/],
    [bytes.replace('2042,', '2042.0,'), undefined, /four-digit integer/],
  ];
  for (const [data, pin, expected] of bad) {
    const result = run(data, pin);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
  }
});

test('rejects excess bytes, depth, items, names, invalid UTF-8, a BOM and unknown fields', t => {
  const run = harness(t);
  const item = testItem();
  const bytes = fixture(item);
  const bad = [
    [Buffer.alloc(128 * 1024 + 1), /128 KiB/],
    [JSON.stringify({ x: [[[[[[[[0]]]]]]]] }), /nesting limit/],
    [fixture(...Array.from({ length: 33 }, (_, index) => ({ ...item, itemId: `toy-${index}` }))), /1–32 items/],
    [fixture({ ...item, metadata: { ...item.metadata, creators: Array(17).fill(item.metadata.creators[0]) } }), /unsupported reviewed metadata/],
    [Buffer.from([0xc3, 0x28]), /not valid UTF-8/],
    [`﻿${bytes}`, /without a BOM/],
    [fixture({ ...item, metadata: { ...item.metadata, unreviewed: 'ignored?' } }), /unsupported reviewed metadata/],
  ];
  for (const [data, expected] of bad) {
    const result = run(data);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
  }
});
