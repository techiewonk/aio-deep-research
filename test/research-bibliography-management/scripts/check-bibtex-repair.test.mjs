import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-bibtex-repair.mjs', import.meta.url));
const sample = String.raw`@article{Prism:29,
  title = {{Éclats 𠮷 \textbraceleft{}in blue\textbraceright{} \#3}},
  author = {{Pétale}, {Irène} and {林}, {光}},
  editor = {{Cedar}, {A.}},
  year = {2029},
  note = {Version: Proof},
  journal = {Toy Optics},
  pages = {F2–F7},
  doi = {10.99999/prism},
  pmid = {456789},
}`;
const tiny = key => `@misc{${key},\n  title = {{Paper lantern}},\n}`;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bibtex-repair-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'held draft.bib');
  function invoke(file = path) {
    const result = spawnSync(process.execPath, [script, file], { encoding: 'utf8', timeout: 10000 });
    if (result.error) throw result.error;
    return result;
  }
  function run(input, exit) {
    const bytes = Buffer.from(input);
    writeFileSync(path, bytes);
    const result = invoke();
    assert.deepEqual(readFileSync(path), bytes);
    assert.equal(result.status, exit, result.stderr || result.stdout);
    if (exit === 2) {
      assert.equal(result.stdout, '');
      return result.stderr;
    }
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.schemaVersion, 1);
    assert.equal(report.bibtexSha256, sha(bytes));
    return { report, raw: result.stdout };
  }
  return { dir, path, invoke, run };
}

const evidence = findings => findings.map(({ code, field, citationKey, at, first }) => ({ code, field, citationKey, at, ...(first ? { first } : {}) }));

test('accepts the reviewed literal subset without altering Unicode or LF/CRLF bytes', t => {
  const { run } = fixture(t);
  const input = `${sample}\n\n${tiny('Lantern')}`;
  const lf = run(input, 0).report;
  const crlf = run(input.replaceAll('\n', '\r\n') + '\r\n', 0).report;
  for (const result of [lf, crlf]) {
    assert.equal(result.status, 'no-findings');
    assert.equal(result.scanComplete, true);
    assert.equal(result.entryCount, 2);
    assert.deepEqual(result.findings, []);
  }
  assert.notEqual(lf.bibtexSha256, crlf.bibtexSha256);
});

test('reports isolated brace errors and a duplicate literal key separately, in source order', t => {
  const { run } = fixture(t);
  const lines = ['@misc{Lantern,', '  title = {{Paper lantern},', '}', '', '@misc{Lantern,', '  title = {纸𠮷}},', '}'];
  const input = lines.join('\r\n');
  const { report, raw } = run(input, 1);
  assert.equal(run(input, 1).raw, raw);
  assert.equal(report.status, 'needs-review');
  assert.equal(report.scanComplete, true);
  assert.equal(report.entryCount, 2);
  assert.deepEqual(evidence(report.findings), [
    { code: 'malformed-braces', field: 'title', citationKey: 'Lantern', at: { line: 2, column: 11 } },
    { code: 'duplicate-literal-key', field: 'citationKey', citationKey: 'Lantern', at: { line: 5, column: 7 },
      first: { line: 1, column: 7, citationKey: 'Lantern' } },
    { code: 'malformed-braces', field: 'title', citationKey: 'Lantern', at: { line: 6, column: lines[5].lastIndexOf('}') + 1 } },
  ]);
});

test('keeps case collisions distinct and points each exact duplicate to its first literal spelling', t => {
  const { report } = fixture(t).run(['Lantern', 'lantern', 'lantern'].map(tiny).join('\n'), 1);
  assert.deepEqual(evidence(report.findings), [
    { code: 'citation-key-case-collision', field: 'citationKey', citationKey: 'lantern', at: { line: 4, column: 7 },
      first: { line: 1, column: 7, citationKey: 'Lantern' } },
    { code: 'duplicate-literal-key', field: 'citationKey', citationKey: 'lantern', at: { line: 7, column: 7 },
      first: { line: 4, column: 7, citationKey: 'lantern' } },
  ]);
});

test('does not recover across a header-like line inside an unclosed field or entry', t => {
  const { run } = fixture(t);
  for (const field of ['  title = {{unfinished,', '  title = {{finished}},']) {
    const input = `${tiny('Lantern')}\n@misc{Holder,\n${field}\n${tiny('Lantern')}\n}\n${tiny('Lantern')}`;
    const { report } = run(input, 1);
    assert.equal(report.scanComplete, false);
    assert.equal(report.entryCount, 2);
    assert.deepEqual(report.findings.map(x => x.field), field.includes('unfinished') ? ['title', 'entry'] : ['entry']);
    assert.deepEqual(report.findings.at(-1), {
      code: 'malformed-braces', field: 'entry', at: { line: 6, column: 1 }, citationKey: 'Holder',
      reason: 'Header-like line before a standalone entry terminator; no recovery attempted.', opening: { line: 4, column: 6 },
    });
  }
});

test('preserves already-observed duplicate evidence if an entry runs through EOF', t => {
  const { report } = fixture(t).run(`${tiny('Lantern')}\n@misc{Lantern,\n  title = {Snow},`, 1);
  assert.equal(report.scanComplete, false);
  assert.deepEqual(report.findings.map(x => [x.code, x.field]), [['duplicate-literal-key', 'citationKey'], ['malformed-braces', 'entry']]);
  assert.deepEqual(report.findings[1].opening, { line: 4, column: 6 });
});

test('rejects unsupported syntax and duplicate fields rather than treating them as clean', t => {
  const { run } = fixture(t);
  const cases = [
    ['@string{toy = "made up"}', 'unsupported-syntax', 'entry'],
    ['@misc(Lantern,\n)', 'unsupported-syntax', 'entry'],
    ['% fake comment\n' + tiny('Lantern'), 'unsupported-syntax', 'entry'],
    ['', 'unsupported-syntax', 'entry'],
    ['@misc{Lantern,\n  journal = bare,\n}', 'unsupported-syntax', 'journal'],
    ['@misc{Lantern,\n  title = "Toy",\n}', 'unsupported-syntax', 'title'],
    ['@misc{Lantern,\n  title = {Toy} # {Parts},\n}', 'unsupported-syntax', 'title'],
    [String.raw`@misc{Lantern,
  title = {\emph{Toy}},
}`, 'unsupported-syntax', 'title'],
    ['@misc{Lantern,\n  title = {Toy},\n  title = {Parts},\n}', 'duplicate-field', 'title'],
    ['@misc{Lantern,\n  publisher = {Toy},\n}', 'unsupported-syntax', 'entry'],
    ['@misc{Lantern,\n  title = Toy},\n}', 'malformed-braces', 'title'],
    ['@misc{Lantern,\n  title = {Toy},\n}}', 'malformed-braces', 'entry'],
  ];
  for (const [input, code, field] of cases) {
    assert.deepEqual(run(input, 1).report.findings.map(x => [x.code, x.field]), [[code, field]], input);
  }
});

test('bounds observed entries and findings, and flags incomplete scans', t => {
  const { run } = fixture(t);
  const entries = Array.from({ length: 513 }, (_, n) => tiny(`L${n}`));
  const report = run(entries.join('\n'), 1).report;
  assert.equal(report.entryCount, 512);
  assert.equal(report.scanComplete, false);
  assert.deepEqual(report.findings.map(x => [x.code, x.at.line]), [['limit-exceeded', 1537]]);
  const many = run('}\n'.repeat(3000), 1).report;
  assert.equal(many.scanComplete, false);
  assert.equal(many.findings.length, 2049);
  assert.equal(many.findings.at(-1).code, 'limit-exceeded');
});

test('refuses unreadable inputs, oversized files, invalid UTF-8 and UTF-8 BOMs without receipts', t => {
  const { dir, path, run, invoke } = fixture(t);
  assert.match(run(Buffer.from([0xc3, 0x28]), 2), /not valid UTF-8/);
  assert.match(run(`﻿${tiny('Lantern')}`, 2), /BOM/);
  truncateSync(path, 20 * 1024 * 1024 + 1);
  const large = invoke();
  assert.equal(large.status, 2);
  assert.equal(large.stdout, '');
  assert.match(large.stderr, /20 MiB/);
  for (const refused of [dir, join(dir, 'missing.bib')]) {
    const result = invoke(refused);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});
