import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = (skill, file) => fileURLToPath(new URL(`../../skills/${skill}/scripts/${file}`, import.meta.url));
const handoff = script('research-paper-retrieval', 'check-held-handoff.mjs');
const pages = script('research-evidence-extraction', 'extract-pdf-pages.mjs');
const excerpt = script('research-evidence-extraction', 'excerpt.mjs');
const run = (file, ...args) => spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', timeout: 30000 });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const title = 'Synthetic Acorn Count';
const doi = '10.99999/acorns';
const finding = 'Observed acorn count: 12';

function pdf(version, result) {
  const stream = `BT /F1 12 Tf 20 150 Td (${title}) Tj 0 -20 Td (${doi} ${version}) Tj 0 -20 Td (${result}) Tj ET\n`;
  const bodies = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let file = '%PDF-1.4\n';
  const offsets = bodies.map((body, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = file.length;
  file += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) file += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(`${file}trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

function setup(t) {
  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'aio-held-paper-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function put(file, data) {
    const path = join(dir, file);
    writeFileSync(path, data);
    return path;
  }
  const bibliography = JSON.stringify({ schemaVersion: 1, records: [
    { id: 'acorns', doi, title, year: 2025, version: 'v2' },
    { id: 'leaves', doi: '10.99999/leaves', title: 'Synthetic Leaf Count', year: 2025, version: 'v1' },
  ] });
  const bibliographyPath = put('bibliography.json', bibliography);
  const oldPdf = pdf('v1', 'Observed acorn count: 5');
  const exactPdf = pdf('v2', finding);
  put('draft.pdf', oldPdf);
  const exactPath = put('report.pdf', exactPdf);
  const observation = { doi, title, source: 'Original synthetic held copy', accessBasis: 'Fixture created for this test',
    identityLocator: 'Physical page 1, heading and version line' };
  const manifest = { schemaVersion: 1, kind: 'held-paper-handoff', bibliographySha256: sha(bibliography), entries: [
    { recordId: 'acorns', status: 'held', candidates: [
      { ...observation, id: 'draft', file: 'draft.pdf', version: 'v1', sha256: sha(oldPdf) },
      { ...observation, id: 'report', file: 'report.pdf', version: 'v2', sha256: sha(exactPdf) },
    ] },
    { recordId: 'leaves', status: 'inaccessible', reason: 'No permitted held copy', nextAccessOption: 'Ask the library' },
  ] };
  const check = (data = JSON.stringify(manifest)) => run(handoff, bibliographyPath, put('decisions.json', data));
  return { manifest, check, bibliography, bibliographyPath, exactPath, oldPdf, put };
}

function checked(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function rejected(result, message) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('hands off only the exact version and retains an inaccessible report without a path', t => {
  const { manifest, check, exactPath } = setup(t);
  const receipt = checked(check());
  assert.equal(receipt.status, 'decisions-checked');
  assert.equal(receipt.bibliographySha256, manifest.bibliographySha256);
  assert.equal(receipt.decisionsSha256, sha(JSON.stringify(manifest)));
  const [held, inaccessible] = receipt.entries;
  assert.equal(held.status, 'ready-for-extraction');
  assert.equal(held.recordId, 'acorns');
  assert.equal(held.version, 'v2');
  assert.deepEqual(held.attempts, [{ candidateId: 'draft', status: 'identity-mismatch' }, { candidateId: 'report', status: 'checked' }]);
  assert.equal(held.pdf.path, exactPath);
  assert.equal(held.pdf.sha256, manifest.entries[0].candidates[1].sha256);
  assert.deepEqual(inaccessible, { ...manifest.entries[1], doi: '10.99999/leaves', title: 'Synthetic Leaf Count', version: 'v1' });
  manifest.entries[0].candidates.pop();
  const wrongOnly = check();
  assert.equal(wrongOnly.status, 1, wrongOnly.stderr);
  const unresolved = JSON.parse(wrongOnly.stdout);
  assert.equal(unresolved.status, 'not-ready');
  assert.equal(unresolved.entries[0].status, 'not-ready');
  assert.ok(!Object.hasOwn(unresolved.entries[0], 'pdf'));
  assert.deepEqual(unresolved.entries[1], inaccessible);
});

test('rejects ambiguous decisions, a changed bibliography, and a substituted PDF', t => {
  const { manifest, bibliography, bibliographyPath, check, exactPath, oldPdf } = setup(t);
  const candidates = manifest.entries[0].candidates;
  candidates.push({ ...candidates[1], id: 'second-exact' });
  const ambiguous = check();
  assert.equal(ambiguous.status, 1, ambiguous.stderr);
  const [ambiguousEntry] = JSON.parse(ambiguous.stdout).entries;
  assert.deepEqual(ambiguousEntry.attempts.map(attempt => attempt.status), ['identity-mismatch', 'ambiguous', 'ambiguous']);
  assert.ok(!Object.hasOwn(ambiguousEntry, 'pdf'));
  candidates.pop();
  const expected = candidates[1].sha256;
  candidates[1].sha256 = candidates[0].sha256;
  const conflicting = check();
  assert.equal(conflicting.status, 1, conflicting.stderr);
  const [conflict] = JSON.parse(conflicting.stdout).entries;
  assert.equal(conflict.attempts[1].status, 'conflicting-identity-for-digest');
  assert.ok(!Object.hasOwn(conflict, 'pdf'));
  candidates[1].sha256 = expected;
  writeFileSync(exactPath, oldPdf);
  const wrongBytes = check();
  assert.equal(wrongBytes.status, 1, wrongBytes.stderr);
  const [mismatch] = JSON.parse(wrongBytes.stdout).entries;
  assert.equal(mismatch.attempts[1].status, 'checksum-mismatch');
  assert.ok(!Object.hasOwn(mismatch, 'pdf'));
  writeFileSync(bibliographyPath, `${bibliography}\n`);
  rejected(check(), /Bibliography revision does not match/);
});

test('rejects duplicate JSON keys at any depth and paths on inaccessible records', t => {
  const { manifest, check } = setup(t);
  const json = JSON.stringify(manifest);
  rejected(check(json.replace('"schemaVersion":1', '"schemaVersion":0,"schemaVersion":1')), /Duplicate JSON object key/);
  rejected(check(json.replace('"version":"v2"', '"vers\\u0069on":"v1","version":"v2"')), /Duplicate JSON object key/);
  manifest.entries[1].file = 'draft.pdf';
  rejected(check(), /Invalid held or inaccessible decision/);
  delete manifest.entries[1].file;
  manifest.entries[0].candidates[1].file = '../report.pdf';
  rejected(check(), /Invalid held candidate/);
});

const { AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: converter } = process.env;
test('binds a native page excerpt to the checked PDF snapshot', { skip: !info || !converter }, t => {
  const { check, put, oldPdf } = setup(t);
  const [entry] = checked(check()).entries;
  assert.equal(entry.status, 'ready-for-extraction');
  const report = checked(run(pages, entry.pdf.path, info, converter));
  assert.equal(report.sourceSha256, entry.pdf.sha256);
  assert.equal(report.pageCount, 1);
  const [page] = report.pages;
  assert.equal(page.status, 'native-text');
  assert.match(page.text, /10\.99999\/acorns v2/);
  assert.doesNotMatch(page.text, /count: 5/);
  const start = Array.from(page.text.split(finding)[0]).length;
  const request = { schemaVersion: 1, sourceId: report.sourceSha256, locator: `physical page ${page.page}`,
    sha256: page.textSha256, start, end: start + finding.length };
  const extracted = checked(run(excerpt, put('page.txt', page.text), put('request.json', JSON.stringify(request))));
  assert.equal(extracted.sourceId, entry.pdf.sha256);
  assert.equal(extracted.locator, 'physical page 1');
  assert.equal(extracted.excerpt, finding);
  assert.equal(extracted.support, 'not-reviewed');
  writeFileSync(entry.pdf.path, oldPdf);
  const swapped = checked(run(pages, entry.pdf.path, info, converter));
  assert.notEqual(swapped.sourceSha256, entry.pdf.sha256, 'the extraction digest must gate downstream use even after a successful handoff');
});
