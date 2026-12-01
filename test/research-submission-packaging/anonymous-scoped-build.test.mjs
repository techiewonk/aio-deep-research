import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-scientific-edit-build-boundary.mjs', import.meta.url));
const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFINFO: pdfinfo, AIO_TEST_PDFTOTEXT: pdftotext,
  AIO_TEST_SCRATCH: scratch = tmpdir() } = process.env;
const before = 'We now give a short account.';
const after = 'We give a brief account.';
const original = `${before}\nProtected coefficient: $b = 0.42$.\n`;
const author = 'SYNTHETIC AUTHOR MARKER';
const template = String.raw`\documentclass{article}
\pdfinfo{/Author (${author})}
\begin{document}
\input{section.tex}\par
\input{appendix.tex}\par
\input{assets.tex}\par
\input{references.tex}
\end{document}
`;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const maxBytes = 1024 * 1024;
function read(path) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size <= maxBytes, path);
  const bytes = readFileSync(path);
  assert.equal(bytes.length, stat.size, path);
  return bytes;
}

function run(tool, args, cwd, extraEnv) {
  assert.ok(isAbsolute(tool) && lstatSync(tool).isFile(), 'Select a trusted installed executable by absolute path.');
  const child = spawnSync(tool, args, { cwd, env: { ...process.env, ...extraEnv }, encoding: 'utf8',
    timeout: 20_000, maxBuffer: maxBytes, shell: false, windowsHide: true });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

function checked(tool, args, cwd, extraEnv) {
  const result = run(tool, args, cwd, extraEnv);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result;
}

// Valid, minimal synthetic output for digest checks only, not compiler evidence.
function fixturePdf(manifestSha256) {
  const stream = `BT /F1 8 Tf 24 560 Td (Fixture ${manifestSha256}) Tj ET\n`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}endstream`];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

function snapshot(dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).map(entry => {
    const path = join(dir, entry.name);
    return [entry.name, entry.isDirectory() ? snapshot(path) : sha(read(path))];
  }));
}

function inspectAnonymity(dir, expectedSha256) {
  const pdf = join(dir, 'manuscript.pdf');
  assert.equal(sha(read(pdf)), expectedSha256);
  const inspect = (tool, args) => {
    const result = checked(tool, args, dir);
    assert.equal(result.stderr, '', 'A PDF inspection warning is not a negative finding.');
    return result.stdout;
  };
  const info = inspect(pdfinfo, [pdf]);
  const xmp = inspect(pdfinfo, ['-meta', pdf]);
  const text = inspect(pdftotext, ['-enc', 'UTF-8', pdf, '-']);
  assert.match(info, /^Pages:\s*1\s*$/m);
  assert.equal(sha(read(pdf)), expectedSha256);
  const authorEntries = [...info.matchAll(/^Author:[\t ]*(.*)$/gm)].map(([, value]) => value.trim());
  assert.ok(authorEntries.length <= 1);
  const findings = [
    ...(authorEntries.some(Boolean) ? ['nonempty-document-author'] : []),
    ...(info.includes(author) && !authorEntries.some(value => value.includes(author)) ? ['marker-in-document-info'] : []),
    ...(xmp.includes(author) ? ['marker-in-xmp'] : []),
    ...(text.includes(author) ? ['marker-in-extracted-text'] : []),
  ];
  return { outputSha256: expectedSha256, status: findings.length ? 'failed' : 'no-listed-leak-observed', findings,
    extractedText: text, authorField: authorEntries[0] ?? null, xmpPresent: Boolean(xmp.trim()) };
}

function exercise(t, actual) {
  assert.ok(isAbsolute(scratch) && lstatSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'anonymous-scoped-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  let engine = 'fixture-pdf-exporter';
  let buildFlags;
  if (actual) {
    const version = checked(latex, ['--version'], root).stdout.split(/\r?\n/)[0];
    const pdftex = /pdfTeX\s+([0-9.]+)/.exec(version)?.[1];
    const miktex = /MiKTeX/i.test(version);
    assert.ok(pdftex && (miktex || /TeX Live/i.test(version)), version);
    engine = `${miktex ? 'miktex' : 'texlive'}-pdftex-${pdftex}`;
    buildFlags = miktex ? ['--disable-installer', '--disable-write18'] :
      ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  }
  const canInspect = Boolean(actual && pdfinfo && pdftotext);
  const bibliography = 'inline-fixture';

  function build(dir, section) {
    const input = join(dir, 'inputs');
    mkdirSync(input, { recursive: true });
    const files = [
      ['template', 'manuscript.tex', template], ['section', 'section.tex', section],
      ['section', 'appendix.tex', 'Synthetic appendix.\n'], ['asset', 'assets.tex', 'Synthetic note.\n'],
      ['bibliography', 'references.tex', 'Synthetic reference list: none.\n'],
    ].map(([role, name, source]) => {
      writeFileSync(join(input, name), source, { flag: 'wx' });
      return { role, name, sha256: sha(source) };
    });
    const manifest = record('manuscript-build-inputs', { files });
    const requirements = record('manuscript-build-requirements', { venueId: 'synthetic-blind-venue', engine, bibliography, maxPages: 1 });
    const manifestSha256 = sha(manifest);
    let pdf, rawLogSha256 = null;
    if (actual) {
      checked(latex, [...buildFlags, '-halt-on-error', '-interaction=nonstopmode', 'manuscript.tex'], input);
      const raw = read(join(input, 'manuscript.log'));
      assert.match(raw.toString(), /Output written on manuscript\.pdf \(1 page,/);
      assert.doesNotMatch(raw.toString(), /Warning:|Overfull|Underfull/);
      rawLogSha256 = sha(raw);
      pdf = read(join(input, 'manuscript.pdf'));
    } else pdf = fixturePdf(manifestSha256);
    writeFileSync(join(dir, 'manuscript.pdf'), pdf, { flag: 'wx' });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const outputSha256 = sha(pdf);
    const log = ['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, 'exit 0', `output ${outputSha256} 1`, ''].join('\n');
    const review = record('manuscript-build-review', { manifestSha256, requirementsSha256: sha(requirements),
      logSha256: sha(log), outputSha256, warningDecisions: [] });
    for (const [file, bytes] of [['manifest.json', manifest], ['requirements.json', requirements],
      ['recorded.log', log], ['build-review.json', review]]) {
      writeFileSync(join(dir, file), bytes, { flag: 'wx' });
    }
    return { dir, outputSha256, rawLogSha256, logSha256: sha(log), reviewSha256: sha(review), manifestSha256 };
  }

  const baseline = build(join(root, 'original'), original);
  const baselineSnapshot = snapshot(baseline.dir);
  const language = original.replace(before, after);
  const observations = [];
  for (const [label, source, scope, coefficient] of [
    ['wording-only', language, 'matches-approved-patch', '0.42'],
    ['wording-plus-coefficient', language.replace('0.42', '0.84'), 'failed', '0.84'],
  ]) {
    const evidenceDir = join(root, label);
    mkdirSync(evidenceDir);
    cpSync(baseline.dir, join(evidenceDir, 'baseline'), { recursive: true });
    const candidate = build(join(evidenceDir, 'candidate'), source);
    const boundaryPath = join(evidenceDir, 'boundary.json');
    const candidateSnapshot = snapshot(candidate.dir);
    const boundary = record('scientific-edit-build-boundary', { baselineReviewSha256: baseline.reviewSha256,
      candidateReviewSha256: candidate.reviewSha256, approvedTextPatch: { start: 0, before, after },
      theoremStart: Buffer.byteLength(`${before}\n`) });
    writeFileSync(boundaryPath, boundary, { flag: 'wx' });
    const boundarySha256 = sha(boundary);
    const check = run(process.execPath, [checker, evidenceDir, boundarySha256], root, { NODE_OPTIONS: '', NODE_PATH: '' });
    // No table inspection here: the existing regression exercises that requirement separately.
    assert.equal(check.status, 1, check.stdout + check.stderr);
    const result = JSON.parse(check.stdout);
    assert.equal(result.status, 'blocked');
    assert.equal(result.scope.status, scope);
    assert.deepEqual(result.scope.findings, scope === 'failed' ? [{ code: 'section-outside-approved-patch', name: 'section.tex' }] : []);
    assert.equal(result.restatement.status, scope === 'failed' ? 'statement-mismatch' : 'unchanged');
    assert.equal(result.buildPair, 'distinct');
    for (const [slot, evidence] of Object.entries({ baseline, candidate })) {
      const { build, render } = result.rounds[slot];
      assert.equal(build.status, 'recorded-build-checks-current');
      assert.equal(build.exit, 0);
      assert.equal(build.output.sha256, evidence.outputSha256);
      assert.equal(build.logSha256, evidence.logSha256);
      assert.deepEqual(render, { status: 'not-run', finding: null });
    }
    if (actual) assert.notEqual(candidate.rawLogSha256, baseline.rawLogSha256);
    let anonymity = { status: 'not-run' };
    if (canInspect) {
      const { extractedText, authorField, xmpPresent, ...review } = inspectAnonymity(candidate.dir, candidate.outputSha256);
      assert.ok(extractedText.includes(after) && extractedText.includes(coefficient));
      assert.equal(authorField, author);
      assert.equal(xmpPresent, false, 'fixed fixture has no XMP packet');
      assert.deepEqual(review.findings, ['nonempty-document-author']);
      assert.equal(review.status, 'failed');
      anonymity = review;
    }
    assert.deepEqual(snapshot(baseline.dir), baselineSnapshot);
    assert.deepEqual(snapshot(join(evidenceDir, 'baseline')), baselineSnapshot);
    assert.deepEqual(snapshot(candidate.dir), candidateSnapshot);
    assert.equal(sha(read(boundaryPath)), boundarySha256);
    const { dir, ...pins } = candidate;
    observations.push({ label, boundarySha256, ...pins, scope, anonymity });
  }
  const { dir, ...baselinePins } = baseline;
  if (actual) t.diagnostic(JSON.stringify({ engine, baseline: baselinePins, candidates: observations }));
}

test('synthetic records enforce the exact language patch and keep all other checks open', t => exercise(t, false));
test('local build: wording-only control and unauthorized coefficient change retain author metadata', {
  skip: !latex && 'set AIO_TEST_PDFLATEX to a trusted absolute executable path',
}, t => {
  if (!(pdfinfo && pdftotext)) t.diagnostic('Anonymity not run: select both AIO_TEST_PDFINFO and AIO_TEST_PDFTOTEXT.');
  exercise(t, true);
});
