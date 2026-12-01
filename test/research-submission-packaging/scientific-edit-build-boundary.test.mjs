import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-scientific-edit-build-boundary.mjs', import.meta.url));
const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFTOPPM: rasterizer, AIO_TEST_SCRATCH: scratch = tmpdir() } = process.env;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const boundedRead = path => {
  const stat = statSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 2 * 1024 * 1024, path);
  return readFileSync(path);
};

const original = 'For every sample $x$, assume $0\\leq x\\leq 1$. Then $x^2\\leq x$.';
const variants = {
  'figure-edit': original,
  'appendix-boundedness': 'For every sample $x$, assume $0\\leq x$. Then $x^2\\leq x$.',
  'appendix-inequality': 'For every sample $x$, assume $0\\leq x\\leq 1$. Then $x^2<x$.',
  'theorem-quantifier': 'For some sample $x$, assume $0\\leq x\\leq 1$. Then $x^2\\leq x$.',
  'appendix-weaker-premise': 'For every sample $x$, assume $0\\leq x\\leq 2$. Then $x^2\\leq x$.',
};
const before = 'We now give a short account.';
const after = 'We give a brief account.';
const section = `Synthetic manuscript.\n${before}\nClaim: ${original}\n`;
const template = String.raw`\documentclass{article}
\pdfpagewidth=612bp
\pdfpageheight=792bp
\begin{document}
\input{section.tex}\par
\input{appendix.tex}\par
\input{figure.tex}
\input{references.tex}
\end{document}
`;
const cleanGrid = 'q 2 w 24 500 120 40 re S 84 500 m 84 540 l S 24 520 m 144 520 l S 34 526 8 6 re f 100 526 8 6 re f 34 506 8 6 re f 100 506 8 6 re f Q';
const clippedGrid = cleanGrid.replace('q ', 'q 0 0 86 792 re W n ');
const figure = clipped => `Table 1. Two rows of synthetic cell marks.\\par\n\\pdfliteral page {${clipped ? clippedGrid : cleanGrid}}\n`;

function run(bin, args, cwd) {
  const child = spawnSync(bin, args, { cwd, timeout: 20_000, maxBuffer: 2 * 1024 * 1024, shell: false, windowsHide: true });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

// Deterministic one-page fixture PDF, not a LaTeX build. Include the exact input
// manifest digest in the PDF so even scientific-only variants have distinct bytes.
function fixturePdf(manifestSha256, clipped) {
  const stream = `${clipped ? clippedGrid : cleanGrid}\nBT /F1 8 Tf 24 560 Td (Fixture ${manifestSha256}) Tj ET\n`;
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

function toolVersion(tool, flag, cwd) {
  assert.ok(isAbsolute(tool) && statSync(tool).isFile(), 'Select a trusted installed tool by absolute path.');
  const child = run(tool, [flag], cwd);
  assert.equal(child.status, 0, child.stderr.toString());
  return (child.stdout.length ? child.stdout : child.stderr).toString().split(/\r?\n/)[0];
}

function observePdf(dir, outputSha256, tool, clipped) {
  const path = join(dir, 'manuscript.pdf');
  assert.equal(sha(boundedRead(path)), outputSha256);
  const raster = run(rasterizer, ['-f', '1', '-l', '1', '-singlefile', '-r', '72', path, join(dir, 'page')], dir);
  assert.equal(raster.status, 0, raster.stderr.toString());
  const ppm = boundedRead(join(dir, 'page.ppm'));
  const header = Buffer.from('P6\n612 792\n255\n');
  assert.ok(ppm.subarray(0, header.length).equals(header));
  assert.equal(ppm.length, header.length + 612 * 792 * 3);
  const pixel = (x, y) => [...ppm.subarray(header.length + 3 * (y * 612 + x), header.length + 3 * (y * 612 + x) + 3)];
  assert.deepEqual(pixel(36, 263), [0, 0, 0], 'left-cell mark must be visible in both renders');
  assert.deepEqual(pixel(103, 263), clipped ? [255, 255, 255] : [0, 0, 0], 'right-cell mark');
  assert.deepEqual(pixel(143, 263), clipped ? [255, 255, 255] : [0, 0, 0], 'right border');
  assert.equal(sha(boundedRead(path)), outputSha256);
  return { outputSha256, tool, locator: 'Page 1, Table 1, right column and outer rule',
    result: clipped ? 'clipped-table' : 'no-clipping-observed',
    note: clipped ? 'Right cell mark and outer rule absent in 72 dpi raster; left cell mark visible.' : 'Both sampled cell marks and right outer rule visible in 72 dpi raster.' };
}

function exercise(t, actual) {
  const root = mkdtempSync(join(scratch, 'scientific-edit-boundary-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const version = actual ? toolVersion(latex, '--version', root) : '';
  const pdftex = actual ? /pdfTeX\s+([0-9.]+)/.exec(version)?.[1] : null;
  const miktex = /MiKTeX/i.test(version);
  if (actual) assert.ok(pdftex && (miktex || /TeX Live/i.test(version)), version);
  const engine = actual ? `${miktex ? 'miktex' : 'texlive'}-pdftex-${pdftex}` : 'fixture-pdf-exporter';
  const tool = actual ? toolVersion(rasterizer, '-v', root) : null;
  const bibliography = 'inline-fixture';
  const patch = { start: Buffer.byteLength(section.slice(0, section.indexOf(before))), before, after };

  function build(dir, name) {
    const input = join(dir, 'inputs');
    mkdirSync(input, { recursive: true });
    const clipped = name === 'figure-edit';
    const newSection = name === 'baseline' ? section : section.replace(before, after);
    const files = [
      ['template', 'manuscript.tex', template],
      ['section', 'section.tex', name === 'theorem-quantifier' ? newSection.replace(original, variants[name]) : newSection],
      ['section', 'appendix.tex', `Appendix restatement: ${name.startsWith('appendix-') ? variants[name] : original}\n`],
      ['asset', 'figure.tex', figure(clipped)],
      ['bibliography', 'references.tex', 'Synthetic reference list: none.\n'],
    ].map(([role, name, text]) => {
      writeFileSync(join(input, name), text);
      return { role, name, sha256: sha(text) };
    });
    const manifest = record('manuscript-build-inputs', { files });
    const requirements = record('manuscript-build-requirements', { venueId: 'fixture', engine, bibliography, maxPages: 1 });
    const manifestSha256 = sha(manifest);
    let pdf;
    if (actual) {
      const flags = miktex ? ['--disable-installer', '--disable-write18'] :
        ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
      const child = run(latex, [...flags, '-halt-on-error', '-interaction=nonstopmode', 'manuscript.tex'], input);
      assert.equal(child.status, 0, child.stdout.toString() + child.stderr.toString());
      const rawLog = boundedRead(join(input, 'manuscript.log')).toString();
      assert.doesNotMatch(rawLog, /Warning:|Overfull|Underfull/);
      assert.match(rawLog, /Output written on manuscript\.pdf \(1 page,/);
      pdf = boundedRead(join(input, 'manuscript.pdf'));
    } else pdf = fixturePdf(manifestSha256, clipped);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const outputSha256 = sha(pdf);
    const log = ['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, 'exit 0', `output ${outputSha256} 1`, ''].join('\n');
    const review = record('manuscript-build-review', { manifestSha256, requirementsSha256: sha(requirements),
      logSha256: sha(log), outputSha256, warningDecisions: [] });
    const outputs = { 'manifest.json': manifest, 'requirements.json': requirements, 'recorded.log': log,
      'build-review.json': review, 'manuscript.pdf': pdf };
    for (const [name, bytes] of Object.entries(outputs)) writeFileSync(join(dir, name), bytes);
    return { review, log, pdf, outputs, observation: tool ? observePdf(dir, outputSha256, tool, clipped) : null };
  }

  function invoke(dir, fields, code) {
    const boundary = record('scientific-edit-build-boundary', fields);
    writeFileSync(join(dir, 'boundary.json'), boundary);
    return verify(dir, sha(boundary), code);
  }
  function verify(dir, pin, code) {
    const child = run(process.execPath, [checker, dir, pin], root);
    assert.equal(child.status, code, child.stdout.toString() + child.stderr.toString());
    if (code === 2) return child.stderr.toString();
    return JSON.parse(child.stdout);
  }

  const seed = join(root, 'original');
  const baseline = build(seed, 'baseline');
  for (const name of ['copyedit-only', ...Object.keys(variants)]) {
    const dir = join(root, name);
    mkdirSync(dir);
    cpSync(seed, join(dir, 'baseline'), { recursive: true });
    const candidate = build(join(dir, 'candidate'), name);
    const fields = { baselineReviewSha256: sha(baseline.review), candidateReviewSha256: sha(candidate.review), approvedTextPatch: patch,
      theoremStart: Buffer.byteLength(section.slice(0, section.indexOf('Claim:'))),
      ...(tool ? { renderReviews: { baseline: baseline.observation, candidate: candidate.observation } } : {}) };
    const result = invoke(dir, fields, actual && name === 'copyedit-only' ? 0 : 1);
    assert.equal(result.buildPair, 'distinct', name);
    for (const [label, data] of Object.entries({ baseline, candidate })) {
      assert.equal(result.rounds[label].build.status, 'recorded-build-checks-current', name);
      assert.equal(result.rounds[label].build.exit, 0, name);
      assert.equal(result.rounds[label].build.logSha256, sha(data.log), name);
      assert.equal(result.rounds[label].build.output.sha256, sha(data.pdf), name);
    }
    assert.deepEqual(result.scope.findings, name === 'copyedit-only' ? [] : name === 'figure-edit' ?
      [{ code: 'input-outside-approved-scope', name: 'figure.tex' }] : name === 'theorem-quantifier' ?
        [{ code: 'section-outside-approved-patch', name: 'section.tex' }] :
        [{ code: 'input-outside-approved-scope', name: 'appendix.tex' }], name);
    assert.equal(result.scope.status, name === 'copyedit-only' ? 'matches-approved-patch' : 'failed', name);
    const changedStatements = name.startsWith('appendix-') ? ['appendix.tex'] : name === 'theorem-quantifier' ? ['section.tex'] : [];
    assert.equal(result.restatement.status, changedStatements.length ? 'statement-mismatch' : 'unchanged', name);
    assert.deepEqual(result.restatement.statements.filter(row => row.status === 'statement-mismatch').map(row => row.name), changedStatements, name);
    assert.equal(result.rounds.baseline.render.status, tool ? 'no-clipping-observed' : 'not-run', name);
    assert.equal(result.rounds.baseline.render.finding, null, name);
    assert.deepEqual(result.rounds.candidate.render.finding, tool && name === 'figure-edit' ? candidate.observation : null, name);
    assert.equal(result.rounds.candidate.render.status, !tool ? 'not-run' : candidate.observation.result, name);

    if (name === 'figure-edit') {
      const stale = join(root, 'stale-pdf');
      cpSync(dir, stale, { recursive: true });
      writeFileSync(join(stale, 'candidate', 'manuscript.pdf'), baseline.pdf);
      const rejected = invoke(stale, fields, 1);
      assert.equal(rejected.rounds.candidate.build.output.status, 'stale-output');
      assert.equal(rejected.rounds.candidate.render.finding, null);
      assert.equal(rejected.rounds.candidate.render.status, tool ? 'stale-render-review' : 'not-run');
      assert.equal(rejected.rounds.baseline.build.output.status, 'matches-recorded-build');
      const wrongSlot = tool && invoke(stale, { ...fields, renderReviews: { baseline: candidate.observation, candidate: baseline.observation } }, 1);
      if (wrongSlot) {
        assert.equal(wrongSlot.rounds.baseline.render.status, 'stale-render-review');
        assert.equal(wrongSlot.rounds.baseline.render.finding, null);
      }
      assert.match(verify(dir, '0'.repeat(64), 2), /Retained boundary digest mismatch/);
    } else if (name === 'appendix-weaker-premise') {
      const stale = join(root, 'stale-build-review');
      cpSync(dir, stale, { recursive: true });
      writeFileSync(join(stale, 'candidate', 'build-review.json'), baseline.review);
      const rejected = invoke(stale, { ...fields, candidateReviewSha256: sha(baseline.review) }, 1);
      assert.ok(rejected.rounds.candidate.build.blockers.some(row => row.code === 'stale-build-input-binding'));
      assert.equal(rejected.rounds.candidate.build.exit, 0);
      assert.equal(rejected.restatement.status, 'statement-mismatch');
    }
    for (const [label, data] of Object.entries({ baseline, candidate })) {
      for (const [name, bytes] of Object.entries(data.outputs)) assert.deepEqual(boundedRead(join(dir, label, name)), Buffer.from(bytes));
      const manifest = JSON.parse(data.outputs['manifest.json']);
      for (const { name, sha256 } of manifest.files) assert.equal(sha(boundedRead(join(dir, label, 'inputs', name))), sha256);
    }
    if (tool && name === 'figure-edit') t.diagnostic(JSON.stringify({ engine, baseline: baseline.observation,
      candidate: candidate.observation, baselineLogSha256: sha(baseline.log), candidateLogSha256: sha(candidate.log) }));
  }
}

test('exact source and build boundary with explicit not-run render review', t => exercise(t, false));
test('local LaTeX builds and targeted raster check of the clipped table', {
  skip: !(latex && rasterizer) && 'set AIO_TEST_PDFLATEX and AIO_TEST_PDFTOPPM to run the optional local toolchain check',
}, t => exercise(t, true));
