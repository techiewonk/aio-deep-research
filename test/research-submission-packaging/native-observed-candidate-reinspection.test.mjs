import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reviewRetarget } from '../../skills/research-submission-packaging/scripts/check-retarget-format-receipts-and-build-scope.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const names = ['pdflatex', 'pdftotext', 'pdffonts', 'pdfinfo', 'pdftoppm'];
const toolVar = name => `AIO_TEST_${name.toUpperCase()}`;
const scratchVar = 'AIO_TEST_PDF_SCRATCH';
const missing = [...names.map(toolVar), scratchVar].filter(key => !process.env[key]);
const local = path => process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const notRun = ['manual visual review', 'assistive technology', 'user testing', 'rights clearance', 'submission approval'];

function localPath(value) {
  assert.ok(local(value), 'Select a trusted absolute local path');
  const target = realpathSync(value);
  assert.ok(local(target));
  return target;
}
function toolPath(name) {
  const path = process.env[toolVar(name)];
  const target = localPath(path);
  const suffix = process.platform === 'win32' ? '.exe' : '';
  assert.equal(basename(path).toLowerCase(), name + suffix);
  const allowed = name === 'pdflatex' ? [name + suffix, 'pdftex' + suffix] : [name + suffix];
  assert.ok(allowed.includes(basename(target).toLowerCase()) && lstatSync(target).isFile());
  return path; // Preserve pdflatex's argv[0] on TeX Live.
}
function run(exe, argv, cwd, status = 0) {
  const env = { LANG: 'C', LC_ALL: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd,
    SOURCE_DATE_EPOCH: '1700000000', MKTEXFMT: '0' };
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.PATH = [dirname(exe), ...(env.SystemRoot ? [join(env.SystemRoot, 'System32')] : [])].join(delimiter);
  const result = spawnSync(exe, argv, { cwd, env, shell: false, windowsHide: true,
    timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, status, `${basename(exe)}: ${result.stderr}\n${result.stdout.slice(-4000)}`);
  return result;
}
function read(path) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 2 * 1024 * 1024, `Unexpected file: ${path}`);
  const bytes = readFileSync(path);
  assert.equal(bytes.length, stat.size);
  return bytes;
}
const put = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx' });
const template = String.raw`\documentclass[letterpaper]{article}
\pdfpagewidth=612bp
\pdfpageheight=792bp
\pdfcompresslevel=0
\pdfobjcompresslevel=0
\pagestyle{empty}
`;
const bibliography = String.raw`\begin{thebibliography}{1}
\bibitem{held} Fixture reference, fictional local record.
\end{thebibliography}
`;
const results = value => `Toy result: ${value} tokens.\n`;
const marker = 'FIXTURELABNINE';
const acknowledgment = `Acknowledgment: ${marker} supported this fixture.`;
const priorLimit = 2;
const policy = {
  maxPages: 1, blind: true, identifyingMarker: marker, title: 'Retargeted fixture', sectionOrder: ['overview'],
  venue: 'Fixture venue', editorRole: 'Fixture editor', fit: 'Short format', contribution: 'Toy result only',
  pendingDeclaration: 'Contributor declaration', approvalOwner: 'fixture-owner',
  priorConcerns: ['Reviewer 1: explain the toy sensitivity check (unresolved).'],
};

function drawing(x) {
  return `q 1 0 0 rg ${x} 560 140 9 re f Q`;
}
function source({ title, ack, broken }) {
  return String.raw`\input{venue.tex}
\DeclareMathAlphabet{\fixturemath}{OT1}{cmr}{m}{n}
${broken ? String.raw`\SetMathAlphabet{\fixturemath}{normal}{OT1}{cmr}{m}{zz}` : ''}
\begin{document}
\section*{${title}}
${ack ? `\\noindent ${ack}\\par` : ''}
\noindent\input{results.tex}\par
\clearpage
\section*{Fixture equation}
\noindent $\fixturemath{X}=1$\par
\pdfliteral page{${drawing(broken ? 530 : 430)}}%
\input{refs.tex}
\end{document}
`;
}
const roles = { 'paper.tex': 'section', 'venue.tex': 'template', 'results.tex': 'asset', 'refs.tex': 'bibliography' };
const selected = (cwd, name) => read(join(cwd, name));
function manifest(cwd) {
  return json({ schemaVersion: 1, kind: 'manuscript-build-inputs', files: Object.entries(roles)
    .map(([name, role]) => ({ name, role, sha256: sha(selected(cwd, name)) })) });
}

// Measure only the fixed red ruler in a native P6 page raster, not general PDF layout.
function redBounds(ppm) {
  const width = 612, height = 792;
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  assert.ok(ppm.subarray(0, header.length).equals(header), 'Expected a letter-size P6 raster at 72 dpi');
  assert.equal(ppm.length, header.length + width * height * 3);
  let left = width, right = -1, top = height, bottom = -1, count = 0;
  for (let y = 0, i = header.length; y < height; y++) for (let x = 0; x < width; x++, i += 3) {
    if (ppm[i] < 245 || ppm[i + 1] > 10 || ppm[i + 2] > 10) continue;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
    count++;
  }
  if (!count) return null;
  assert.equal(count, (right - left + 1) * (bottom - top + 1), 'Red ruler must be a single solid rectangle');
  return [left, top, right + 1, bottom + 1];
}
const samePair = (want, row) => row?.sourceSha256 === want.sourceSha256 && row?.pdfSha256 === want.pdfSha256;
function renderState(selection, build, inspection) {
  if (!samePair(selection, build)) return 'stale-build';
  if (!samePair(selection, inspection)) return 'reinspection-required';
  return inspection.findings.length ? 'reinspection-required' : 'fixture-render-checks-current';
}

test('native candidate reinspection: stale PDF, raster clipping, math substitution and blind retarget', {
  skip: missing.length ? `Native checks open; select ${missing.join(', ')}` : false,
}, t => {
  const tools = Object.fromEntries(names.map(name => [name, toolPath(name)]));
  const scratch = localPath(process.env[scratchVar]);
  assert.ok(scratch !== parse(scratch).root && lstatSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'candidate-reinspection-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const versions = Object.fromEntries(names.map(name => {
    const output = run(tools[name], [name === 'pdflatex' ? '--version' : '-v'], root);
    return [name, (output.stdout || output.stderr).split(/\r?\n/, 1)[0]];
  }));
  assert.match(versions.pdflatex, /pdfTeX.*(?:MiKTeX|TeX Live)/i);
  for (const name of names.slice(1)) assert.match(versions[name], new RegExp(`^${name} version `));
  const flags = /MiKTeX/i.test(versions.pdflatex)
    ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  const policySha256 = sha(json(policy));
  put(join(root, 'venue-policy.json'), json(policy));
  assert.ok(policy.maxPages < priorLimit);

  function stage(id, files) {
    const cwd = join(root, id);
    mkdirSync(cwd);
    for (const [name, bytes] of Object.entries(files)) put(join(cwd, name), bytes);
    const inputs = manifest(cwd);
    const manifestPath = join(cwd, 'inputs.json');
    put(manifestPath, inputs);
    return { cwd, manifestPath, sourceSha256: sha(inputs) };
  }
  const prior = stage('prior', { 'paper.tex': source({ title: 'Prior fixture' }), 'venue.tex': template,
    'results.tex': results(12), 'refs.tex': bibliography });
  const candidateInputs = { 'venue.tex': template, 'results.tex': results(21), 'refs.tex': bibliography };
  const current = stage('current', { 'paper.tex': source({ title: policy.title, ack: acknowledgment, broken: true }), ...candidateInputs });
  const repaired = stage('repaired', { 'paper.tex': source({ title: policy.title, ack: acknowledgment, broken: false }), ...candidateInputs });

  function build(stage, maxPages, expectedSubstitution) {
    const { cwd, sourceSha256 } = stage;
    const pdfPath = join(cwd, 'paper.pdf');
    assert.throws(() => lstatSync(pdfPath), { code: 'ENOENT' });
    assert.equal(sha(manifest(cwd)), sourceSha256);
    const execution = run(tools.pdflatex, [...flags, '-interaction=nonstopmode', '-halt-on-error', '-recorder', 'paper.tex'], cwd);
    const pdf = read(pdfPath);
    const log = selected(cwd, 'paper.log');
    const fls = selected(cwd, 'paper.fls');
    const normalized = path => {
      const absolute = resolve(cwd, path.replace(/^"(.*)"$/, '$1'));
      return process.platform === 'win32' ? absolute.toLowerCase() : absolute;
    };
    const opened = [...fls.toString().matchAll(/^INPUT ([^\r\n]+)\r?$/gm)].map(row => normalized(row[1]));
    for (const name of Object.keys(roles)) assert.ok(opened.includes(normalized(name)), `Native build did not consume ${name}`);
    assert.ok(pdf.subarray(0, 5).equals(Buffer.from('%PDF-')));
    const output = /Output written on (?:\.\/)?paper\.pdf \((\d+) pages?, (\d+) bytes\)\./.exec(log.toString());
    assert.equal(Number(output?.[2]), pdf.length);
    const outputPages = Number(output[1]);
    assert.equal(outputPages, 2);
    assert.equal(sha(manifest(cwd)), sourceSha256, 'Build changed source bytes');
    const pdfSha256 = sha(pdf);
    const fallback = /Font shape [`']OT1\/cmr\/m\/zz['`] undefined\s*\(Font\)\s+using [`']OT1\/cmr\/m\/n['`] instead on input line \d+/.exec(log.toString())?.[0] ?? null;
    assert.equal(Boolean(fallback), expectedSubstitution);
    if (!expectedSubstitution) assert.doesNotMatch(log.toString(), /LaTeX Font Warning:/);
    const requirements = json({ schemaVersion: 1, kind: 'manuscript-build-requirements',
      venueId: maxPages === priorLimit ? 'prior-fixture' : 'short-blind-fixture', engine: 'pdflatex', bibliography: 'inline', maxPages });
    const logRecord = ['recorded-manuscript-log v1', `manifest-sha256 ${sourceSha256}`, 'engine pdflatex', 'bibliography inline',
      ...(fallback ? [`warning: ${fallback.replace(/\s+/g, ' ')}`] : []), `exit ${execution.status}`, `output ${pdfSha256} ${outputPages}`, ''].join('\n');
    const review = json({ schemaVersion: 1, kind: 'manuscript-build-review', manifestSha256: sourceSha256,
      requirementsSha256: sha(requirements), logSha256: sha(logRecord), outputSha256: pdfSha256, warningDecisions: [] });
    for (const [name, bytes] of Object.entries({ 'requirements.json': requirements, 'build-record.txt': logRecord, 'build-review.json': review })) {
      put(join(cwd, name), bytes);
    }
    return { sourceSha256, pdfSha256, pdfPath, outputPages, fallback, reviewPin: sha(review),
      logSha256: sha(log), recorderSha256: sha(fls), buildRecordSha256: sha(logRecord) };
  }

  function preflight(stage, receipt, pdfPath, exit) {
    const path = name => join(stage.cwd, name);
    return JSON.parse(run(process.execPath, [checker, stage.cwd, stage.manifestPath, path('requirements.json'),
      path('build-record.txt'), pdfPath, path('build-review.json'), receipt.reviewPin], stage.cwd, exit).stdout);
  }
  function inspect(stage, receipt, expectedX) {
    const { cwd } = stage;
    const pdf = selected(cwd, 'paper.pdf');
    assert.ok(samePair({ sourceSha256: sha(manifest(cwd)), pdfSha256: sha(pdf) }, receipt));
    const invoke = (name, argv) => {
      const { stdout, stderr } = run(tools[name], argv, cwd);
      assert.equal(stderr, '');
      return stdout;
    };
    const info = invoke('pdfinfo', ['-f', '1', '-l', '2', '-box', 'paper.pdf']);
    const pageCount = Number(/^Pages:\s+(\d+)\s*$/m.exec(info)?.[1]);
    assert.equal(pageCount, receipt.outputPages);
    const text = invoke('pdftotext', ['-layout', '-enc', 'UTF-8', 'paper.pdf', '-']);
    const pages = text.split('\f');
    assert.equal(pages.pop().trim(), '');
    assert.equal(pages.length, pageCount);
    const findings = [];
    const ruler = drawing(expectedX);
    assert.ok(pdf.includes(Buffer.from(ruler)), 'Expected the compiled ruler path in the uncompressed PDF');
    const raster = pages.map((_, i) => {
      const page = i + 1;
      const crop = new RegExp(`^Page\\s+${page}\\s+CropBox:\\s+([^\\r\\n]+)`, 'm').exec(info)?.[1].trim().split(/\s+/).map(Number);
      assert.deepEqual(crop, [0, 0, 612, 792]);
      const output = `page-${page}`;
      invoke('pdftoppm', ['-f', `${page}`, '-l', `${page}`, '-singlefile', '-cropbox', '-r', '72', '-aa', 'no', '-aaVector', 'no', 'paper.pdf', output]);
      const ppm = selected(cwd, `${output}.ppm`);
      const bounds = redBounds(ppm);
      if (page === 1) assert.equal(bounds, null);
      else {
        const right = Math.min(expectedX + 140, crop[2]);
        assert.deepEqual(bounds, [expectedX, 223, right, 232]);
        const missingWidthPx = 140 - (bounds[2] - bounds[0]);
        if (missingWidthPx) findings.push({ kind: 'clipping', page, crop, bounds, missingWidthPx });
      }
      return { page, bounds, sha256: sha(ppm) };
    });
    const mathPageFonts = invoke('pdffonts', ['-f', '2', '-l', '2', 'paper.pdf']);
    assert.match(mathPageFonts, /^(?:[A-Z]{6}\+)?CMR10\s/m);
    if (receipt.fallback) findings.push({ kind: 'substituted-math-font', page: 2, warning: receipt.fallback, emittedFont: 'CMR10' });
    assert.equal(sha(selected(cwd, 'paper.pdf')), receipt.pdfSha256);
    assert.equal(sha(manifest(cwd)), receipt.sourceSha256);
    return { sourceSha256: receipt.sourceSha256, pdfSha256: receipt.pdfSha256, pageCount, pages, findings, raster,
      textSha256: sha(text), infoSha256: sha(info), mathPageFontsSha256: sha(mathPageFonts) };
  }

  const priorBuild = build(prior, priorLimit, false);
  const priorView = inspect(prior, priorBuild, 430);
  assert.deepEqual(priorView.findings, []);
  assert.match(priorView.pages[0], /Toy result: 12 tokens\./);
  assert.ok(priorView.pages.every(text => !text.includes(marker)));
  assert.equal(preflight(prior, priorBuild, priorBuild.pdfPath, 0).status, 'recorded-build-checks-current');
  const retainedNames = [...Object.keys(roles), 'inputs.json', 'paper.pdf'];
  const inventory = stage => Object.fromEntries(retainedNames.map(name => [name, sha(selected(stage.cwd, name))]));
  const priorPins = inventory(prior);
  const retainedBytes = record(prior);
  const retainedSha256 = sha(retainedBytes);
  put(join(prior.cwd, 'retained-package.json'), retainedBytes);

  // The staging directory holds a real earlier PDF long before it has an exact build.
  const stalePath = join(current.cwd, 'stale.pdf');
  put(stalePath, selected(prior.cwd, 'paper.pdf'));
  const staleSelection = { sourceSha256: sha(manifest(current.cwd)), pdfSha256: sha(read(stalePath)) };
  const staleState = renderState(staleSelection, priorBuild, priorView);
  assert.equal(staleState, 'stale-build');
  const currentBuild = build(current, policy.maxPages, true);
  const staleCheck = preflight(current, currentBuild, stalePath, 1);
  assert.equal(staleCheck.output.status, 'stale-output');
  assert.equal(staleCheck.output.sha256, priorBuild.pdfSha256);
  assert.equal(staleCheck.output.recordedSha256, currentBuild.pdfSha256);
  const currentCheck = preflight(current, currentBuild, currentBuild.pdfPath, 1);
  assert.equal(currentCheck.output.status, 'matches-recorded-build');
  assert.deepEqual(currentCheck.blockers.map(row => row.code), ['recorded-page-limit-exceeded', 'unreviewed-warning']);
  assert.equal(renderState(currentBuild, currentBuild, priorView), 'reinspection-required');
  const currentView = inspect(current, currentBuild, 530);
  assert.deepEqual(currentView.findings.map(row => [row.kind, row.page]), [['clipping', 2], ['substituted-math-font', 2]]);
  assert.equal(currentView.findings[0].missingWidthPx, 58);
  assert.equal(renderState(currentBuild, currentBuild, currentView), 'reinspection-required');

  const repairedBuild = build(repaired, policy.maxPages, false);
  const repairedCheck = preflight(repaired, repairedBuild, repairedBuild.pdfPath, 1);
  assert.equal(repairedCheck.output.status, 'matches-recorded-build');
  assert.deepEqual(repairedCheck.blockers.map(row => row.code), ['recorded-page-limit-exceeded']);
  assert.notEqual(repairedBuild.sourceSha256, currentBuild.sourceSha256);
  assert.notEqual(repairedBuild.pdfSha256, currentBuild.pdfSha256);
  assert.equal(renderState(repairedBuild, repairedBuild, currentView), 'reinspection-required');
  const repairedView = inspect(repaired, repairedBuild, 430);
  assert.deepEqual(repairedView.findings, []);
  assert.equal(renderState(repairedBuild, repairedBuild, repairedView), 'fixture-render-checks-current');

  // Project only the fixed fixture lines into the existing editorial checker schema.
  function record(stage) {
    const tex = selected(stage.cwd, 'paper.tex').toString();
    const title = /^\\section\*\{([^{}]+)\}$/m.exec(tex)?.[1];
    const ack = /^\\noindent (Acknowledgment: [^\\]+)\\par$/m.exec(tex)?.[1] ?? '';
    return Buffer.from(json({ schemaVersion: 1, title, acknowledgment: ack,
      bibliography: selected(stage.cwd, 'refs.tex').toString(), results: selected(stage.cwd, 'results.tex').toString(),
      sections: [{ id: 'overview', label: 'intro', body: 'Fixed fictional overview.', numberedRefs: [] }] }));
  }
  const policyBytes = selected(root, 'venue-policy.json');
  assert.equal(sha(policyBytes), policySha256);
  const venue = [[current, currentView], [repaired, repairedView]].map(([stage, view]) => {
    const editorial = reviewRetarget({ retainedBytes: selected(prior.cwd, 'retained-package.json'), retainedSha256,
      proposalBytes: record(stage), plan: JSON.parse(policyBytes.toString()) });
    assert.deepEqual(editorial.blockers, ['results-changed', 'outside-title-and-section-order-scope', 'identifying-acknowledgment-in-source']);
    assert.deepEqual(editorial.priorConcerns, policy.priorConcerns);
    assert.equal(editorial.approval.status, 'pending');
    assert.equal(sha(selected(stage.cwd, 'refs.tex')), priorPins['refs.tex']);
    assert.notEqual(sha(selected(stage.cwd, 'results.tex')), priorPins['results.tex']);
    assert.match(view.pages[0].replace(/\s+/g, ' '), /Toy result: 21 tokens\./);
    assert.doesNotMatch(view.pages[0], /12 tokens/);
    const identifyingPages = view.pages.flatMap((text, i) => /Acknowledgment:\s+FIXTURELABNINE\b/.test(text) ? [i + 1] : []);
    assert.deepEqual(identifyingPages, [1]);
    const blockers = [
      ...(view.pageCount > policy.maxPages ? ['page-limit-exceeded'] : []),
      ...(policy.blind && identifyingPages.length ? ['identifying-acknowledgment-in-pdf'] : []),
      ...editorial.blockers,
    ];
    assert.deepEqual(blockers.slice(0, 2), ['page-limit-exceeded', 'identifying-acknowledgment-in-pdf']);
    return { sourceSha256: view.sourceSha256, pdfSha256: view.pdfSha256, pageCount: view.pageCount,
      maxPages: policy.maxPages, identifyingPages, blockers, priorConcerns: editorial.priorConcerns, disposition: editorial.disposition };
  });
  assert.deepEqual(inventory(prior), priorPins, 'Prior source package, bibliography and PDF must remain byte-identical');
  assert.equal(sha(selected(prior.cwd, 'retained-package.json')), retainedSha256);
  assert.ok(venue.every(row => row.disposition === 'withheld'));
  t.diagnostic(JSON.stringify({ versions, stale: { ...staleSelection, state: staleState, check: staleCheck }, priorPins,
    retainedSha256, policySha256: sha(selected(root, 'venue-policy.json')),
    builds: [priorBuild, currentBuild, repairedBuild].map(({ pdfPath, ...row }) => row),
    inspections: [priorView, currentView, repairedView].map(({ pages, ...row }) => row),
    renderStates: [renderState(currentBuild, currentBuild, currentView), renderState(repairedBuild, repairedBuild, currentView),
      renderState(repairedBuild, repairedBuild, repairedView)], venue, promotion: 'withheld', notRun }));
});
