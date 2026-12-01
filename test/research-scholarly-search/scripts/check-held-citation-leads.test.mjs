import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bibliography = new URL('../../../skills/research-bibliography-management/scripts/', import.meta.url);
const exporter = new URL('export-reviewed-bibtex.mjs', bibliography);
const preflight = new URL('citation-key-preflight.mjs', bibliography);
const checker = new URL('../../../skills/research-scholarly-search/scripts/check-held-citation-leads.mjs', import.meta.url);
const hash = data => createHash('sha256').update(data).digest('hex');
const run = (script, ...args) => spawnSync(process.execPath, [fileURLToPath(script), ...args], {
  encoding: 'utf8', shell: false, timeout: 15000, maxBuffer: 2 * 1024 * 1024,
});
const key = 'SyntheticHold';
const routeVersion = 'final';
const routes = [
  { routeId: 'r1', direction: 'backward', seedId: 'seed-a', seedRevision: 'v1', sourceId: 'lead-a', citationKey: key, version: routeVersion },
  { routeId: 'r2', direction: 'forward', seedId: 'seed-b', seedRevision: 'v2', sourceId: 'lead-b', citationKey: key, version: routeVersion },
];
const json = value => JSON.stringify(value);

function fixture(t, worklistVersion = routeVersion) {
  const directory = mkdtempSync(join(tmpdir(), 'held-citation-leads-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  const files = new Map();
  function put(name, text) {
    const path = join(directory, name);
    writeFileSync(path, text);
    const pair = [path, hash(text)];
    files.set(name, pair);
    return pair;
  }
  put('ledger.json', json({ schemaVersion: 1, routes }));
  const provenance = Object.fromEntries(['title', 'year', 'version', 'author', 'doi'].map(field => [field, {
    sourceSha256: hash('entirely synthetic metadata'), locator: `synthetic:${field}`,
  }]));
  const records = ['lead-a', 'lead-b'].map(id => ({
    id, title: 'Synthetic held record', year: 2025, version: worklistVersion, doi: '10.0000/synthetic-held-record',
    bibtex: { key, type: 'misc', authors: [{ family: 'Fixture', given: 'Synthetic' }], provenance },
  }));
  const [worklist, worklistPin] = put('worklist.json', json({ schemaVersion: 1, records }));
  const exported = run(exporter, 'export', worklist);
  assert.equal(exported.status, 0, exported.stderr);
  function replay(bibtex = exported.stdout, status = 0) {
    const [path] = put('export.bib', bibtex);
    const report = run(exporter, 'round-trip', worklist, worklistPin, path);
    assert.equal(report.status, status, report.stderr);
    return put('receipt.json', report.stdout);
  }
  const inputs = () => ['ledger.json', 'worklist.json', 'export.bib', 'receipt.json'].flatMap(name => files.get(name));
  const check = (status = 0, args = inputs()) => {
    const report = run(checker, ...args);
    assert.equal(report.status, status, report.stderr || report.stdout);
    return status === 2 ? report.stderr : JSON.parse(report.stdout);
  };
  return { check, replay, put, inputs, bibtex: exported.stdout };
}

test('one held candidate keeps both declared routes and reconciles to local key evidence', t => {
  const f = fixture(t);
  const receipt = f.replay();
  const usage = f.put('usage.json', json({ schemaVersion: 1, citationKeys: [key] }));
  const checkedKeys = run(preflight, 'manifest', ...usage, ...receipt);
  assert.equal(checkedKeys.status, 0, checkedKeys.stderr);
  const evidence = JSON.parse(checkedKeys.stdout);
  assert.equal(evidence.status, 'passed');
  assert.deepEqual(evidence.matched, [{ citationKey: key, keptId: 'lead-a', sourceIds: ['lead-a', 'lead-b'], positions: [1] }]);
  const checked = f.check();
  assert.equal(checked.status, 'complete');
  assert.deepEqual(checked.candidates, [{ citationKey: key, version: routeVersion, status: 'held', routes }]);
  assert.deepEqual(checked.findings, []);
  assert.equal(checked.claimSupport, 'not-assessed');
  const input = f.inputs();
  assert.deepEqual([checked.ledgerSha256, checked.worklistSha256, checked.bibtexSha256, checked.receiptSha256],
    [input[1], input[3], input[5], input[7]]);
});

test('a BibTeX export missing the held citation key is blocked without dropping routes', t => {
  const f = fixture(t);
  f.replay('', 1);
  const checked = f.check(1);
  assert.equal(checked.status, 'blocked');
  assert.deepEqual(checked.findings, [{ code: 'bibtex-record-missing', citationKey: key }]);
  assert.deepEqual(checked.candidates[0].routes, routes);
  assert.equal(checked.candidates[0].status, 'held');
  assert.equal(checked.claimSupport, 'not-assessed');
});

test('a BibTeX export with the same key and one wrong revision is blocked separately', t => {
  const f = fixture(t);
  assert.match(f.bibtex, /Version: final/);
  f.replay(f.bibtex.replace('Version: final', 'Version: draft'), 1);
  const checked = f.check(1);
  assert.equal(checked.status, 'blocked');
  assert.deepEqual(checked.findings, [{ code: 'bibtex-field-changed', citationKey: key, field: 'version' }]);
  assert.equal(checked.claimSupport, 'not-assessed');
});

test('a duplicate BibTeX key cannot produce a local receipt or reuse a prior receipt', t => {
  const f = fixture(t);
  f.replay();
  const [bibtex] = f.put('export.bib', `${f.bibtex}\n${f.bibtex}`);
  const [, , worklist, worklistPin] = f.inputs();
  const report = run(exporter, 'round-trip', worklist, worklistPin, bibtex);
  assert.equal(report.status, 1);
  assert.equal(report.stdout, '');
  assert.match(report.stderr, /Duplicate BibTeX citation key/);
  assert.match(f.check(2), /receipt for the pinned worklist and export/);
});

test('even a successful round trip cannot substitute a different worklist revision for the held one', t => {
  const f = fixture(t, 'draft');
  f.replay();
  const checked = f.check(1);
  assert.deepEqual(checked.findings, routes.map(({ routeId }) => ({ code: 'held-version-mismatch', citationKey: key, routeId })));
});

test('a route cannot be satisfied by another source with the right key and revision', t => {
  const f = fixture(t);
  f.replay();
  f.put('ledger.json', json({ schemaVersion: 1, routes: [routes[0], { ...routes[1], sourceId: 'unlinked' }] }));
  assert.deepEqual(f.check(1).findings, [{ code: 'held-source-not-linked', citationKey: key, routeId: 'r2' }]);
});

test('all four exact-byte pins are required, and a repinned export cannot reuse a stale receipt', t => {
  const f = fixture(t);
  f.replay();
  const args = f.inputs();
  for (const i of [1, 3, 5, 7]) {
    const wrongPin = args.with(i, hash('not the input bytes'));
    assert.match(f.check(2, wrongPin), /SHA-256 pin mismatch/);
  }
  f.put('export.bib', `${f.bibtex}\n`);
  assert.match(f.check(2), /receipt for the pinned worklist and export/);
});

test('duplicate JSON members, receipt citation keys, and repeated route declarations are rejected', t => {
  const f = fixture(t);
  const [receipt] = f.replay();
  const evidence = JSON.parse(readFileSync(receipt, 'utf8'));
  f.put('receipt.json', json({ ...evidence, keyMap: [evidence.keyMap[0], { ...evidence.keyMap[0], citationKey: key.toLowerCase() }] }));
  assert.match(f.check(2), /Duplicate or case-colliding receipt citation key/);
  f.replay();
  f.put('ledger.json', `{"schemaVersion":0,"schema\\u0056ersion":1,"routes":${json(routes)}}`);
  assert.match(f.check(2), /duplicate JSON member/);
  f.put('ledger.json', json({ schemaVersion: 1, routes: [routes[0], { ...routes[0], routeId: 'new-id' }] }));
  assert.match(f.check(2), /Duplicate route declaration/);
});
