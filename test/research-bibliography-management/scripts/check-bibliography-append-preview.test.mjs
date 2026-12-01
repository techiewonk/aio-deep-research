import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-bibliography-append-preview.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const original = (key, title, suffix, pages = 'L2–L7') => `@article{${key},
  title = {{${title}}},
  author = {{Sample}, {Élane}},
  year = {2028},
  note = {Version: Release},
  journal = {Toy Ledger},
  pages = {${pages}},
  doi = {10.99999/${suffix}},
}`;
const bibliography = [original('Prism:Test', 'Glass lanterns', 'glass'), original('Prism:Test-2', 'Paper lanterns', 'paper')].join('\r\n\r\n').replace(/(?<!\r)\n/g, '\r\n');

function incoming(id, key, title, suffix, { version = 'Release', pages = 'L2–L7', pmid } = {}) {
  const provenance = Object.fromEntries(['id', 'key', 'type', 'title', 'author', 'year', 'version', 'journal', 'pages', 'doi', ...(pmid ? ['pmid'] : [])]
    .map(field => [field, { sourceSha256: sha(`synthetic source for ${id}`), locator: `/synthetic/${id}/${field}` }]));
  return { id, title, year: 2028, version, doi: `https://doi.org/10.99999/${suffix.toUpperCase()}`, ...(pmid ? { pmid } : {}),
    bibtex: { key, type: 'article', authors: [{ family: 'Sample', given: 'Élane' }], journal: 'Toy Ledger', pages, provenance } };
}

function invoke(t, { bib = bibliography, rows, json = JSON.stringify({ schemaVersion: 1, records: rows }), bibPin = sha(bib), jsonPin = sha(json) }) {
  const dir = mkdtempSync(join(tmpdir(), 'bibliography-append-preview-'));
  const bibPath = join(dir, 'held original.bib');
  const jsonPath = join(dir, 'reviewed incoming.json');
  t.after(() => {
    chmodSync(bibPath, 0o600);
    chmodSync(jsonPath, 0o600);
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(bibPath, bib);
  writeFileSync(jsonPath, json);
  chmodSync(bibPath, 0o400);
  chmodSync(jsonPath, 0o400);
  const result = spawnSync(process.execPath, ['--permission', '--allow-fs-read=*', '--allow-child-process', script, bibPath, bibPin, jsonPath, jsonPin], {
    cwd: dir, env: { ...process.env, NODE_NO_WARNINGS: '1', TEMP: dir, TMP: dir, TMPDIR: dir }, encoding: 'utf8', timeout: 10000,
  });
  if (result.error) throw result.error;
  assert.deepEqual(readdirSync(dir).sort(), ['held original.bib', 'reviewed incoming.json']);
  assert.deepEqual(readFileSync(bibPath), Buffer.from(bib));
  assert.deepEqual(readFileSync(jsonPath), Buffer.from(json));
  return result;
}

test('skips exact DOI version with untouched pages and provenance, holds a separate revision, and proposes an unused literal key', t => {
  const duplicate = incoming('duplicate', 'Imported', 'Glass lanterns', 'glass');
  const conflict = incoming('conflict', 'PaperProof', 'Paper lanterns', 'paper', { version: 'Proof' });
  const unrelated = incoming('unrelated', 'prism:Test', 'Tin lanterns', 'tin');
  const reserved = incoming('reserved', 'Prism:Test-3', 'Cloth lanterns', 'cloth');
  const rows = [duplicate, conflict, unrelated, reserved];
  const result = invoke(t, { rows });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.status, 'preview-with-unresolved');
  assert.equal(receipt.originalsByteIdentical, true);
  assert.equal(receipt.existingSha256, sha(bibliography));
  assert.equal(receipt.incomingSha256, sha(JSON.stringify({ schemaVersion: 1, records: rows })));
  assert.equal(receipt.keyCollisions, 0);
  assert.deepEqual(receipt.combinedKeys, ['Prism:Test', 'Prism:Test-2', 'prism:Test-4', 'Prism:Test-3']);
  assert.equal(new Set(receipt.combinedKeys.map(key => key.toLowerCase())).size, receipt.combinedKeys.length);
  assert.deepEqual(receipt.decisions, [
    { action: 'skip-exact-duplicate', citationKey: 'Prism:Test', normalizedDoi: '10.99999/glass', record: duplicate },
    { action: 'unresolved', reasons: ['different-version'], existingKeys: ['Prism:Test-2'], incomingIds: ['conflict'], record: conflict },
    { action: 'propose-append', citationKey: 'prism:Test-4', record: unrelated },
    { action: 'propose-append', citationKey: 'Prism:Test-3', record: reserved },
  ]);
});

test('does not silently skip a same-version row whose page range would be lost', t => {
  const row = incoming('different-pages', 'Incoming', 'Glass lanterns', 'glass', { pages: 'L9–L11' });
  const result = invoke(t, { rows: [row] });
  assert.equal(result.status, 1, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt.decisions, [{ action: 'unresolved', reasons: ['incoming-fields-not-preserved'],
    existingKeys: ['Prism:Test'], incomingIds: ['different-pages'], record: row }]);
  assert.deepEqual(receipt.combinedKeys, ['Prism:Test', 'Prism:Test-2']);
});

test('rejects missing page provenance even on an incoming duplicate the exporter would hide', t => {
  const retained = incoming('leading', 'Tin', 'Tin lanterns', 'tin');
  const duplicate = incoming('second', 'TinImported', 'Tin lanterns', 'tin');
  delete duplicate.bibtex.provenance.pages;
  const result = invoke(t, { rows: [retained, duplicate] });
  assert.equal(result.status, 2, result.stdout);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /reviewed field provenance: pages/);
});

test('reuses local checks for duplicate original keys and duplicate JSON members; refuses either mismatched byte pin', t => {
  const rows = [incoming('new', 'Incoming', 'Tin lanterns', 'tin')];
  for (const [args, expected] of [
    [{ bib: `${bibliography}\n\n${original('prism:test', 'Tin lanterns', 'tin')}`, rows }, /literal BibTeX check/],
    [{ json: JSON.stringify({ schemaVersion: 1, records: rows }).replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1') }, /Local bibliography check/],
    [{ bibPin: sha(`${bibliography}\n`), rows }, /SHA-256 pin/],
    [{ jsonPin: sha(`${JSON.stringify({ schemaVersion: 1, records: rows })}\n`), rows }, /SHA-256 pin/],
  ]) {
    const result = invoke(t, args);
    assert.equal(result.status, 2, result.stdout);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
  }
});

test('returns a ready preview and allocates distinct bounded keys for clashing incoming proposals', t => {
  const key = `X${'y'.repeat(95)}`;
  const rows = [incoming('new-a', key, 'Tin lanterns', 'tin'), incoming('new-b', key, 'Cloth lanterns', 'cloth')];
  const result = invoke(t, { rows });
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.status, 'preview-ready');
  assert.deepEqual(receipt.combinedKeys, ['Prism:Test', 'Prism:Test-2', key, `${key.slice(0, 94)}-2`]);
});

test('holds the whole transitive identifier component rather than appending a second DOI', t => {
  const rows = [incoming('linked-by-doi', 'Imported', 'Glass lanterns', 'glass', { pmid: '12345' }),
    incoming('linked-by-pmid', 'Tin', 'Tin lanterns', 'tin', { pmid: '12345' })];
  const result = invoke(t, { rows });
  assert.equal(result.status, 1, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt.combinedKeys, ['Prism:Test', 'Prism:Test-2']);
  for (const decision of receipt.decisions) {
    assert.equal(decision.action, 'unresolved');
    assert.ok(decision.reasons.includes('conflicting-identifier'));
    assert.deepEqual(decision.incomingIds, rows.map(row => row.id));
  }
});
