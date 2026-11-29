import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { canonicalIntake } from '../skills/research-evidence-extraction/scripts/check-bundle-0a4fede37bd32998.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const criterion = 'F-cf8d173110755c8f dfff647dca';
const localAbsolute = path => isAbsolute(path) && (process.platform !== 'win32' || /^[A-Za-z]:[\\/]/.test(path));

// These held fixture values are not exported. Read only the small literal declarations
// as data; importing the test module would register unrelated cases. Never use its handoff.
const heldFixture = readFileSync(new URL('./bundle-0a4fede37bd32998.test.mjs', import.meta.url), 'utf8');
function fixtureLiteral(pattern) {
  const matches = [...heldFixture.matchAll(pattern)];
  assert.equal(matches.length, 1, 'held fixture declaration changed');
  return JSON.parse(matches[0][1].replaceAll("'", '"'));
}

function renderHeldPdf(pages) {
  // Recreate the held PDF 1.4 fixture with the same base font and physical page tree.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    ...[7, 8, 9].map(id => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 6 0 R >> >> /Contents ${id} 0 R >>`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.map(lines => {
      const stream = lines.map((line, i) => `BT /F1 12 Tf 24 ${168 - 16 * i} Td (${line}) Tj ET\n`).join('');
      return `<< /Length ${stream.length} >>\nstream\n${stream}endstream`;
    }),
  ];
  let pdf = '%PDF-1.4\n';
  const xrefRows = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const xrefOffset = pdf.length;
  return Buffer.from(`${pdf}xref\n0 10\n0000000000 65535 f \n${xrefRows.join('')}trailer\n<< /Size 10 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`, 'ascii');
}

test(`${criterion}: normalize held Markdown without editorial content`, t => {
  const bytes = Buffer.from(fixtureLiteral(/^const markdown = held\(('[# A-Za-z.\\]+')\);\r?$/gm));
  const sourceSha256 = sha(bytes);
  const actual = canonicalIntake({ format: 'markdown', bytes, sourceSha256, summary: 'ignored', critique: 'ignored' });
  assert.deepEqual(actual, {
    schemaVersion: 1, format: 'markdown', sourceSha256, complete: true, warnings: [],
    chunks: [{ locator: { sourceSha256, page: null }, text: '# Tray audit\n\n## Results\nFour tiles.\n' }],
  });
  t.diagnostic(`held Markdown SHA-256: ${sourceSha256}`);
});

const optIn = process.env.AIO_TEST_NATIVE_DRAFT === '1';
test(`${criterion}: normalize native PDF text and retain an explicitly missing appendix page`,
  { skip: !optIn && 'set AIO_TEST_NATIVE_DRAFT=1 to run the installed converter' }, t => {
    const exe = process.env.AIO_TEST_PDFTOTEXT ?? '';
    const scratch = process.env.AIO_TEST_NATIVE_DRAFT_SCRATCH ?? '';
    assert.ok(localAbsolute(exe), 'opt-in requires local absolute AIO_TEST_PDFTOTEXT');
    assert.ok(localAbsolute(scratch), 'opt-in requires local absolute AIO_TEST_NATIVE_DRAFT_SCRATCH');
    const cwd = mkdtempSync(join(scratch, 'native-draft-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const env = { ...process.env, LC_ALL: 'C', LANG: 'C', TMPDIR: cwd, TEMP: cwd, TMP: cwd };
    const run = (argv, input) => {
      const out = spawnSync(exe, argv, { input, cwd, env, timeout: 15_000, maxBuffer: 128 * 1024,
        shell: false, windowsHide: true });
      assert.ifError(out.error);
      assert.equal(out.status, 0, decode(out.stderr));
      return out;
    };
    const expected = fixtureLiteral(/^const pages = (\[\[\x27[A-Za-z .,\x27]+\], \[\], \[\x27[A-Za-z .,\x27]+\]\]);\r?$/gm);
    const expectedAppendixPages = fixtureLiteral(/^const pdfInput = \{ \.\.\.paper, format: 'pdf', expectedAppendixPages: (\[\d+\]) \};\r?$/gm);
    assert.deepEqual(expectedAppendixPages, [4]);
    const bytes = renderHeldPdf(expected);
    const sourceSha256 = sha(bytes);
    assert.equal(sourceSha256, 'd532192ff333fd9bfbbbc9718705daae1f0df90df8daee05c17d973f1a0d3685');
    const versionRun = run(['-v']);
    const version = decode(versionRun.stderr.length ? versionRun.stderr : versionRun.stdout).split(/\r?\n/, 1)[0];
    assert.match(version, /^pdftotext version [0-9]/);
    const argv = ['-enc', 'UTF-8', '-layout', '-eol', 'unix', '-', '-'];
    const extraction = run(argv, bytes);
    assert.equal(decode(extraction.stderr), '');
    const extractedPages = decode(extraction.stdout).split('\f');
    assert.equal(extractedPages.pop(), '', 'missing final physical-page delimiter');
    assert.equal(extractedPages.length, expected.length, 'native boundaries must agree with the fixture page tree');

    const pages = extractedPages.map((raw, i) => {
      assert.deepEqual(raw.trimEnd().split('\n').filter(Boolean), expected[i]);
      const text = raw.trim() ? raw : '';
      // The fixture declares Results as a heading; the converter supplies its exact line and text.
      const headingLines = text ? [1] : [];
      return { page: i + 1, text, textSha256: sha(text), headingLines,
        status: text ? 'native-text' : 'no-text-extracted' };
    });
    const handoffBytes = Buffer.from(JSON.stringify({ schemaVersion: 1, sourceSha256, pageCount: pages.length, pages }));
    const handoffSha256 = sha(handoffBytes);
    const actual = canonicalIntake({ format: 'pdf', bytes, sourceSha256, handoffBytes, handoffSha256,
      expectedAppendixPages, summary: 'ignored', critique: 'ignored' });
    const locator = page => ({ sourceSha256, page, textSha256: sha(extractedPages[page - 1]) });
    const warning = (page, reason) => ({ sourceSha256, page, reason });
    assert.deepEqual(actual, {
      schemaVersion: 1, format: 'pdf', sourceSha256, complete: false,
      chunks: [
        { locator: locator(1), status: 'available', text: extractedPages[0] },
        { locator: { sourceSha256, page: 2 }, status: 'unavailable' },
        { locator: locator(3), status: 'available', text: extractedPages[2] },
      ],
      sections: [1, 3].map(page => ({ heading: 'Results', locator: { ...locator(page), line: 1 } })),
      warnings: [warning(2, 'unreadable-page'), warning(4, 'missing-appendix-page')],
    });
    t.diagnostic(JSON.stringify({ version, exe, argv: [['-v'], argv], sourceSha256, handoffSha256,
      stdoutSha256: sha(extraction.stdout), pages: pages.map(({ page, status, textSha256 }) => ({ page, status, textSha256 })) }));
  });
