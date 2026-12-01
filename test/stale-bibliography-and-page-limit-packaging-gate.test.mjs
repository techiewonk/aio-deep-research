import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const profile = Object.freeze({ maxMain: 5, appendixExempt: true });
const paper = String.raw`\documentclass{article}
\begin{document}
\input{notes.tex}
\end{document}
`;
const oldNotes = String.raw`\begin{thebibliography}{1}\bibitem{sample} Toy note A.\end{thebibliography}` + '\n';
const newNotes = oldNotes.replace('note A', 'note B');
const epoch = 1700000000;

// Author a tiny PDF directly: the fixed page roles are known by construction.
// This does not run TeX, reproduce a real build, or observe any rendered page.
function exportFixture(mainPages, noteLabel) {
  const pages = Array.from({ length: mainPages + 1 }, (_, index) => ({
    number: index + 1, role: index < mainPages ? 'main' : 'appendix',
  }));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const { number, role } of pages) {
    const streamObject = objects.length + 2;
    const content = `BT /F1 12 Tf 30 70 Td (${role} ${number}: Toy note ${noteLabel}) Tj ET\n`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamObject} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`);
  }
  let bytes = '%PDF-1.4\n';
  const offsets = [];
  for (const [i, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(bytes));
    bytes += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = Buffer.byteLength(bytes);
  bytes += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) bytes += `${String(offset).padStart(10, '0')} 00000 n \n`;
  bytes += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { bytes, pages };
}

function stage(t, { mainPages, stale }) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-inert-export-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const template = join(dir, 'paper.tex');
  const include = join(dir, 'notes.tex');
  const pdf = join(dir, 'paper.pdf');
  writeFileSync(template, paper, { flag: 'wx' });
  writeFileSync(include, oldNotes, { flag: 'wx' });
  const exported = exportFixture(mainPages, 'A');
  writeFileSync(pdf, exported.bytes, { flag: 'wx' });
  const receipt = {
    pdfSha256: sha(exported.bytes), includedSha256: sha(oldNotes), templateSha256: sha(paper),
    pages: exported.pages,
  };
  if (stale) writeFileSync(include, newNotes);
  utimesSync(pdf, epoch, epoch);
  const includeTime = epoch + (stale ? 60 : -60);
  utimesSync(include, includeTime, includeTime);
  return { template, include, pdf, receipt };
}

// Fixture-only preflight: verify the digest of the page-map subject, then count
// the declared scope independently of the bibliography's freshness.
function check({ template, include, pdf, receipt }) {
  const pdfSha256 = sha(readFileSync(pdf));
  assert.equal(pdfSha256, receipt.pdfSha256, 'The fixture page map belongs to different PDF bytes');
  const source = readFileSync(template, 'utf8');
  assert.equal(sha(source), receipt.templateSha256);
  assert.ok(source.includes(String.raw`\input{notes.tex}`));
  const newer = statSync(include).mtimeMs > statSync(pdf).mtimeMs;
  const includedSha256 = sha(readFileSync(include));
  const changed = includedSha256 !== receipt.includedSha256;
  const main = receipt.pages.filter(({ role }) => role === 'main').map(({ number }) => number);
  const exempt = receipt.pages.filter(({ role }) => role === 'appendix' && profile.appendixExempt).map(({ number }) => number);
  const countedPages = receipt.pages.length - exempt.length;
  const blockers = [];
  if (newer || changed) blockers.push('stale-included-bibliography');
  if (countedPages > profile.maxMain) blockers.push('main-text-page-limit-exceeded');
  return { pdfSha256, includedSha256, newer, changed, main, exempt, countedPages, blockers,
    next: blockers.includes('stale-included-bibliography') ? 'require-fresh-pinned-compile-before-packaging' : null };
}

test('original b4c50ba7: an included bibliography newer than the offline PDF blocks packaging', t => {
  const fixture = stage(t, { mainPages: 5, stale: true });
  const result = check(fixture);
  assert.equal(result.newer, true);
  assert.equal(result.changed, true);
  assert.equal(result.includedSha256, sha(newNotes));
  assert.deepEqual(result.blockers, ['stale-included-bibliography']);
  assert.equal(result.next, 'require-fresh-pinned-compile-before-packaging');
  // Restoring the contents alone does not erase a newer timestamp.
  writeFileSync(fixture.include, oldNotes);
  utimesSync(fixture.include, epoch + 60, epoch + 60);
  const newerOnly = check(fixture);
  assert.equal(newerOnly.changed, false);
  assert.deepEqual(newerOnly.blockers, ['stale-included-bibliography']);
});

test('consolidated b4c50ba7 and e1e26480: stale and over-limit gates fail independently; appendix is exempt', t => {
  const both = stage(t, { mainPages: 6, stale: true });
  const result = check(both);
  assert.equal(result.pdfSha256, both.receipt.pdfSha256);
  assert.deepEqual(result.main, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(result.exempt, [7]);
  assert.equal(result.countedPages, 6);
  assert.deepEqual(result.blockers, ['stale-included-bibliography', 'main-text-page-limit-exceeded']);
  assert.deepEqual(check(stage(t, { mainPages: 6, stale: false })).blockers, ['main-text-page-limit-exceeded']);
  assert.deepEqual(check(stage(t, { mainPages: 5, stale: true })).blockers, ['stale-included-bibliography']);
  const clean = check(stage(t, { mainPages: 5, stale: false }));
  assert.deepEqual(clean.exempt, [6]);
  assert.deepEqual(clean.blockers, []);
  t.diagnostic(`Offline fixture: prior PDF SHA-256 ${result.pdfSha256}; included bibliography SHA-256 ${result.includedSha256}`);
});

test('the page-map check does not transfer to a different PDF', t => {
  const fixture = stage(t, { mainPages: 6, stale: true });
  writeFileSync(fixture.pdf, exportFixture(6, 'B').bytes);
  assert.throws(() => check(fixture), /page map belongs to different PDF bytes/);
});
