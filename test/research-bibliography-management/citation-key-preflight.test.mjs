import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../skills/research-bibliography-management/scripts/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = (...citationKeys) => JSON.stringify({ schemaVersion: 1, citationKeys });
const retained = (citationKey, keptId, ...duplicates) => ({ citationKey, keptId, sourceIds: [keptId, ...duplicates] });
const atlas = retained('Atlas:25', 'Draft.ID', 'shadow-1');
const sky = retained('Sky_2026', '42:Sky');
const receipt = {
  schemaVersion: 1, inputSha256: 'a'.repeat(64), bibtexSha256: 'b'.repeat(64), status: 'round-trip-preserved',
  keyMap: [atlas, sky], findings: [], limits: 'Synthetic receipt for preflight tests.',
};
const receiptBytes = `${JSON.stringify(receipt, null, 2)}\r\n`;

function run(script, ...args) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, scripts)), ...args], { encoding: 'utf8', timeout: 15000 });
  if (result.error) throw result.error;
  return result;
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-citation-key-preflight-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    check(format, input, record = receiptBytes, { usagePin = sha(input), receiptPin = sha(record) } = {}) {
      const usagePath = join(dir, 'usage.txt');
      const receiptPath = join(dir, 'receipt.json');
      writeFileSync(usagePath, input);
      writeFileSync(receiptPath, record);
      const result = run('citation-key-preflight.mjs', format, usagePath, usagePin, receiptPath, receiptPin);
      assert.deepEqual(readFileSync(usagePath), Buffer.from(input));
      assert.deepEqual(readFileSync(receiptPath), Buffer.from(record));
      return result;
    },
  };
}

function report(result, status) {
  assert.equal(result.status, status, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function refused(result, diagnostic) {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, diagnostic);
}

test('recorded AUX preserves exact key spelling and lineage; repeats, missing keys and unused keys are distinct', t => {
  const { check } = fixture(t);
  const usage = ['\\relax', '\\citation{Atlas:25, Missing-1}', '\\citation{atlas:25,Atlas:25,Atlas:25}', ''].join('\r\n');
  const result = report(check('aux', usage), 1);
  assert.equal(result.status, 'blocked');
  assert.equal(result.usageFormat, 'aux');
  assert.equal(result.positionKind, 'aux-line');
  assert.equal(result.usageSha256, sha(usage));
  assert.equal(result.bibliographyReceiptSha256, sha(receiptBytes));
  assert.equal(result.bibliographyInputSha256, receipt.inputSha256);
  assert.equal(result.bibtexSha256, receipt.bibtexSha256);
  assert.equal(result.claimSupport, 'not-assessed');
  assert.deepEqual(result.matched, [{ ...atlas, positions: [2, 3, 3] }]);
  assert.deepEqual(result.missing, [
    { code: 'missing-citation-record', severity: 'blocking', citationKey: 'Missing-1', positions: [2] },
    { code: 'missing-citation-record', severity: 'blocking', citationKey: 'atlas:25', positions: [3] },
  ]);
  assert.deepEqual(result.unused, [{ code: 'unused-retained-key', severity: 'informational', ...sky }]);
  assert.deepEqual(report(check('aux', usage), 1), result);
});

test('manifest supports explicit zero citations and unused keys do not block', t => {
  const { check } = fixture(t);
  const used = report(check('manifest', manifest('Atlas:25', 'Atlas:25')), 0);
  assert.equal(used.status, 'passed');
  assert.equal(used.positionKind, 'manifest-index');
  assert.deepEqual(used.matched, [{ ...atlas, positions: [1, 2] }]);
  assert.deepEqual(used.missing, []);
  assert.equal(used.unused[0].citationKey, sky.citationKey);
  const empty = report(check('manifest', manifest()), 0);
  assert.deepEqual(empty.matched, []);
  assert.deepEqual(empty.unused.map(row => row.citationKey), ['Atlas:25', 'Sky_2026']);
});

test('pins bind raw input and receipt bytes, including whitespace or a changed worklist revision', t => {
  const { check } = fixture(t);
  const usage = '\\citation{Atlas:25}\n';
  refused(check('aux', usage.replace('\n', '\r\n'), receiptBytes, { usagePin: sha(usage) }), /Usage input SHA-256/);
  for (const altered of [receiptBytes.trim(), receiptBytes.replace(receipt.inputSha256, 'f'.repeat(64))]) {
    refused(check('aux', usage, altered, { receiptPin: sha(receiptBytes) }), /Bibliography receipt SHA-256/);
  }
});

test('rejects AUX indirection, wildcard and non-subset syntax rather than treating it as an empty or complete record', t => {
  const { check } = fixture(t);
  for (const line of ['\\@input{child.aux}', '\\bibdata{refs}', '\\citation{Atlas:25} % comment', '\\citation{{Atlas:25}}',
    '\\abx@aux@cite{0}{Atlas:25}', '\\citation{Atlas:25}\r', '\\citation{Atlas:25}\u2028']) {
    refused(check('aux', `\\citation{Atlas:25}\n${line}`), /Unsupported recorded AUX line 2/);
  }
  for (const invalid of ['*', 'Atlas:25,,Sky_2026', '', 'Átlas25']) {
    refused(check('aux', `\\citation{${invalid}}`), /Invalid citation key/);
  }
  refused(check('aux', '\\relax\n'), /no citation records/);
});

test('rejects duplicate decoded JSON members, ambiguous retained keys and invalid lineage', t => {
  const { check } = fixture(t);
  const usage = manifest('Atlas:25');
  refused(check('manifest', String.raw`{"schemaVersion":1,"citationKeys":[],"citation\u004beys":["Atlas:25"]}`), /duplicate JSON member/);
  refused(check('manifest', manifest('Atlas:25\n')), /Invalid citation key/);
  refused(check('manifest', usage, receiptBytes.replace('"keptId":', '"kept\\u0049d": "decoy", "keptId":')), /duplicate JSON member/);
  for (const citationKey of [atlas.citationKey, atlas.citationKey.toLowerCase()]) {
    refused(check('manifest', usage, JSON.stringify({ ...receipt, keyMap: [atlas, retained(citationKey, 'other')] })), /case-colliding/);
  }
  refused(check('manifest', usage, JSON.stringify({ ...receipt, keyMap: [atlas, retained('Different', 'shadow-1')] })), /duplicate.*source IDs/);
  refused(check('manifest', usage, JSON.stringify({ ...receipt, keyMap: [{ ...atlas, sourceIds: ['other'] }] })), /Invalid bibliography key-map row/);
  for (const change of [{ status: 'round-trip-mismatch' }, { findings: [{}] }, { bibtexSha256: null }, { risSha256: 'c'.repeat(64) }]) {
    refused(check('manifest', usage, JSON.stringify({ ...receipt, ...change })), /successful version 1 bibliography round-trip receipt/);
  }
});

test('refuses non-UTF-8, BOMs and over-budget input', t => {
  const { check } = fixture(t);
  refused(check('manifest', Buffer.from([0xc0, 0xaf])), /not valid UTF-8/);
  refused(check('manifest', `\uFEFF${manifest()}`), /must not have a UTF-8 BOM/);
  refused(check('manifest', ' '.repeat(1024 * 1024 + 1)), /at most 1 MiB/);
  refused(check('aux', ' '.repeat(8193)), /exceeds 8192 characters/);
  refused(check('manifest', manifest(...Array(4097).fill('Atlas:25'))), /Too many citation occurrences/);
});

test('accepts actual held local BibTeX, RIS and CSL-JSON round-trip receipts from synthetic records', t => {
  const { dir, check } = fixture(t);
  const workPath = join(dir, 'worklist.json');
  const worklist = JSON.stringify({ schemaVersion: 1, records: [{
    id: 'Draft.ID', title: 'A made-up Atlas', year: 2025, version: 'fixture edition',
    bibtex: { key: 'Atlas:25', type: 'misc', authors: [{ family: 'Example', given: 'A' }],
      provenance: Object.fromEntries(['title', 'year', 'version', 'author'].map(field => [field, { sourceSha256: 'e'.repeat(64), locator: `Fixture ${field}` }])) },
  }] });
  const workPin = sha(worklist);
  writeFileSync(workPath, worklist);
  for (const [format, pinField] of [['bibtex', 'bibtexSha256'], ['ris', 'risSha256'], ['csl-json', 'cslJsonSha256']]) {
    const exporter = `export-reviewed-${format}.mjs`;
    const draft = run(exporter, 'export', workPath, ...(format === 'bibtex' ? [] : [workPin]));
    assert.equal(draft.status, 0, draft.stderr);
    const draftPath = join(dir, `draft.${format}`);
    writeFileSync(draftPath, draft.stdout);
    const replay = run(exporter, 'round-trip', workPath, workPin, draftPath);
    assert.equal(replay.status, 0, replay.stderr);
    const preflight = report(check('manifest', manifest('Atlas:25'), replay.stdout), 0);
    assert.equal(preflight[pinField], sha(draft.stdout));
    assert.equal(preflight.bibliographyInputSha256, workPin);
    assert.deepEqual(preflight.matched, [{ ...retained('Atlas:25', 'Draft.ID'), positions: [1] }]);
  }
});
