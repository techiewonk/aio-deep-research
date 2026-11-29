import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bib = '@misc{fixture-note, author={Ada Example}, title={Synthetic Fixture Note}, year={2026}}\n';
const deck = (offset, ref) => String.raw`\documentclass{beamer}
\setbeamertemplate{navigation symbols}{}
\setbeamertemplate{bibliography item}[text]
\definecolor{eqred}{rgb}{1,0,0}
\begin{document}
\begin{frame}{Synthetic equation proof}
Reference: \ref{${ref}}. Citation: \cite{fixture-note}.
\begin{equation}
x=1\label{fixture-target}
\end{equation}
\[
\hbox to \displaywidth{\hbox{$E=1\hspace{${offset}mm}+\textcolor{eqred}{\rule{18mm}{2mm}}+2$}\hss}
\]
\bibliographystyle{plain}
\bibliography{fixture}
\end{frame}
\end{document}
`;
const fixtures = {
  clean: deck(75, 'fixture-target'),
  clipped: deck(95, 'fixture-target'),
  broken: deck(75, 'fixture-absent'),
};
const sourcePins = {
  // Pins cover exact LF-terminated UTF-8 bytes, independent of the checkout's line endings.
  bibliography: '50a6c2e2135463763d94ba22a3d89ceef8d1a9a05a4ed551169e1953164ca2fa',
  clean: '30ab7c860efc2870e0ed475064aceeed7463b630cc43114ef5529a9e1d222cae',
  clipped: '1bacd6e23de0c1f9197cf641b52867f4a13fc2d75ae67fab426cf550275315a3',
  broken: '93a004637eff9ba23a9eaa77597819246c406ba425eb3915cbd68405e451c770',
};

test('pin the three fixed Beamer sources and their one local bibliography', () => {
  assert.deepEqual({ bibliography: sha(bib), ...Object.fromEntries(Object.entries(fixtures).map(([id, tex]) => [id, sha(tex)])) }, sourcePins);
});

const toolNames = ['KPSEWHICH', 'PDFLATEX', 'BIBTEX', 'PDFTOTEXT', 'PDFTOPPM'];
const selected = Object.fromEntries(toolNames.map(name => [name, process.env[`AIO_BEAMER_${name}`]]));
const buildMissing = toolNames.slice(0, 3).filter(name => !selected[name]);
const inspectionMissing = toolNames.slice(3).filter(name => !selected[name]);

function localAbsolute(path) {
  return process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
}

function executable(path) {
  assert.ok(localAbsolute(path), 'Select only trusted absolute local executable paths');
  const resolved = realpathSync(path);
  assert.ok(localAbsolute(resolved) && lstatSync(resolved).isFile() && (process.platform !== 'win32' || /\.exe$/i.test(resolved)));
  return path; // On TeX Live the invocation basename can select the format.
}

function run(tool, args, cwd, allowedStatuses = [0]) {
  const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd, SOURCE_DATE_EPOCH: '1700000000' };
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const system = process.platform === 'win32' ? (env.SystemRoot ? [join(env.SystemRoot, 'System32')] : []) : ['/usr/bin', '/bin'];
  env.PATH = [dirname(tool), ...system].join(delimiter);
  const result = spawnSync(tool, args, { cwd, env, shell: false, windowsHide: true, encoding: 'utf8',
    timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024 });
  assert.ifError(result.error);
  assert.ok(allowedStatuses.includes(result.status), `${tool} exit=${result.status}\n${result.stderr}\n${result.stdout}`);
  return result;
}

function readBounded(path, max = 256 * 1024) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= max, `Unexpected fixture output: ${path}`);
  const bytes = readFileSync(path);
  assert.equal(bytes.length, stat.size);
  return bytes;
}

// Pure test-side release decision. An exit-zero receipt cannot stand in for QA;
// neither an older PDF nor QA for another render satisfies the current byte pins.
function decision(pins, files, build, qa) {
  if (Object.keys(pins).some(key => sha(files[key]) !== pins[key])) return 'hold: byte pin mismatch';
  if (build.exit !== 0) return 'hold: compiler failed';
  if (!build.references || !build.bibliography) return 'hold: unresolved references or bibliography';
  if (!qa || qa.pdf !== pins.pdf || qa.raster !== pins.raster) return 'hold: no QA for current render';
  return qa.clipped ? 'hold: clipped equation' : 'eligible in fixture';
}

function redOnSlide(ppm) {
  const header = /^P6\n(\d+) (\d+)\n255\n/.exec(ppm.subarray(0, 64).toString('ascii'));
  assert.ok(header, 'Expected the selected Poppler tool to emit a binary RGB PPM');
  const [, w, h] = header;
  const width = Number(w), height = Number(h);
  assert.ok(width >= 500 && width <= 505 && height >= 376 && height <= 380, 'Expected 100 DPI Beamer 4:3 canvas');
  assert.equal(ppm.length, header[0].length + 3 * width * height);
  let left = width, right = -1, top = height, bottom = -1, edge = 0, count = 0;
  for (let y = 0, i = header[0].length; y < height; y++) for (let x = 0; x < width; x++, i += 3) {
    if (ppm[i] < 200 || ppm[i + 1] > 60 || ppm[i + 2] > 60) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    count++;
    if (x === width - 1) edge++;
  }
  assert.ok(bottom - top >= 5 && bottom - top <= 8 && count >= 120, 'Expected a substantial patch of the equation-only red marker');
  assert.ok(count >= 0.85 * (right - left + 1) * (bottom - top + 1), 'Expected a single solid rectangle');
  return { width, height, left, right, top, bottom, edge, count, visibleWidth: right - left + 1 };
}

const missing = [...buildMissing, ...inspectionMissing].map(name => `AIO_BEAMER_${name}`);
const skip = missing.length ? `No tool auto-discovery. Build tools not selected: ${buildMissing.join(', ') || 'none'}; inspection tools not selected: ${inspectionMissing.join(', ') || 'none'}. Set ${missing.join(', ')} to trusted installed executables for the offline proof.` : false;

test('local Beamer: convergence, rendered clipping, and current-render gate are independent of compiler exit', { skip }, t => {
  const scratch = process.env.AIO_BEAMER_SCRATCH || tmpdir();
  assert.ok(localAbsolute(scratch), 'AIO_BEAMER_SCRATCH must be an absolute local temporary directory');
  const root = mkdtempSync(join(scratch, 'beamer-proof-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tools = Object.fromEntries(toolNames.map(name => [name, executable(selected[name])]));
  const version = name => {
    const output = run(tools[name], [name.startsWith('PDFTO') ? '-v' : '--version'], root);
    return (output.stdout || output.stderr).split(/\r?\n/)[0];
  };
  const versions = Object.fromEntries(toolNames.map(name => [name, version(name)]));
  const miktex = /MiKTeX.*pdfTeX/i.test(versions.PDFLATEX);
  assert.ok(miktex || /pdfTeX.*TeX Live/i.test(versions.PDFLATEX), 'Expected an installed MiKTeX or TeX Live pdfLaTeX');
  assert.match(versions.BIBTEX, miktex ? /MiKTeX.*BibTeX/i : /BibTeX.*TeX Live/i);
  const lookup = run(tools.KPSEWHICH, ['beamer.cls'], root, [0, 1]);
  if (lookup.status === 1 && !lookup.stdout.trim()) {
    t.skip('Beamer class unavailable; no compile, convergence, PDF pin, or rendered QA was tested.');
    return;
  }
  assert.ok(lookup.status === 0 && localAbsolute(lookup.stdout.trim()) && existsSync(lookup.stdout.trim()), 'Expected installed beamer.cls');
  t.diagnostic(JSON.stringify({ versions, classSha256: sha(readBounded(lookup.stdout.trim())) }));
  const flags = miktex ? ['--disable-installer', '--disable-write18']
    : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];

  function build(id) {
    const dir = join(root, id);
    mkdirSync(dir);
    const tex = join(dir, 'fixture.tex'), refs = join(dir, 'fixture.bib');
    const pdf = join(dir, 'fixture.pdf'), log = join(dir, 'fixture.log');
    writeFileSync(tex, fixtures[id]);
    writeFileSync(refs, bib);
    function pass() {
      for (const path of [pdf, log]) if (existsSync(path)) rmSync(path);
      const { status: exit } = run(tools.PDFLATEX, [...flags, '-interaction=nonstopmode', '-halt-on-error', 'fixture.tex'], dir);
      const state = readBounded(join(dir, 'fixture.aux')).toString('utf8');
      return { exit, state, log: readBounded(log), pdf: readBounded(pdf, 1024 * 1024) };
    }
    const first = pass();
    assert.match(first.log.toString(), /Reference `fixture-(?:target|absent)'[^\r\n]*undefined/);
    assert.match(first.log.toString(), /Citation `fixture-note'[^\r\n]*undefined/);
    run(tools.BIBTEX, [...(miktex ? ['--disable-installer'] : []), 'fixture'], dir);
    const bbl = readBounded(join(dir, 'fixture.bbl'));
    assert.match(bbl.toString(), /\\bibitem\{fixture-note\}/);
    pass();
    const previous = pass();
    const latest = pass();
    assert.equal(latest.state, previous.state, 'Last two TeX passes must have identical auxiliary state');
    assert.deepEqual(readBounded(join(dir, 'fixture.bbl')), bbl);
    assert.match(latest.state, /\\newlabel\{fixture-target\}\{\{1\}/);
    assert.match(latest.state, /^\\bibcite\{fixture-note\}\{(?:1|\\hyperlink\s*\{beamerbibfixture-note\}\{1\})\}$/m);
    assert.ok(!/Rerun to get|Label\(s\) may have changed/i.test(latest.log.toString()), 'Last pass still requests a rerun');
    assert.equal(latest.pdf.subarray(0, 5).toString(), '%PDF-');
    const text = run(tools.PDFTOTEXT, ['-layout', 'fixture.pdf', '-'], dir).stdout;
    const finalLog = latest.log.toString();
    const unresolved = /LaTeX Warning: (?:Reference [^\r\n]*undefined|There were undefined references)/.test(finalLog);
    assert.equal(unresolved, id === 'broken');
    if (unresolved) assert.match(finalLog, /Reference `fixture-absent'[^\r\n]*undefined/);
    assert.match(text, id === 'broken' ? /Reference:\s*\?\?\./ : /Reference:\s*1\./);
    assert.match(text, /Citation:\s*\[1\]/);
    assert.match(text, /Synthetic Fixture Note/i);
    assert.doesNotMatch(finalLog, /(?:Citation [^\r\n]*undefined|No file fixture\.bbl)/);
    run(tools.PDFTOPPM, ['-f', '1', '-l', '2', '-r', '100', 'fixture.pdf', 'slide'], dir);
    assert.deepEqual(readdirSync(dir).filter(name => /^slide-.*\.ppm$/.test(name)), ['slide-1.ppm'], 'Expected exactly one rendered slide');
    const files = { tex: readBounded(tex, 4096), bib: readBounded(refs, 4096), log: latest.log, pdf: latest.pdf,
      raster: readBounded(join(dir, 'slide-1.ppm'), 640 * 1024) };
    const pins = Object.fromEntries(Object.entries(files).map(([key, bytes]) => [key, sha(bytes)]));
    assert.equal(pins.tex, sourcePins[id]);
    assert.equal(pins.bib, sourcePins.bibliography);
    assert.equal(sha(readBounded(pdf, 1024 * 1024)), pins.pdf, 'Render must read the same PDF the final pass produced');
    const red = redOnSlide(files.raster);
    const qa = { pdf: pins.pdf, raster: pins.raster, clipped: red.edge > 0 && red.visibleWidth < 65 };
    const outcome = { exit: latest.exit, references: !unresolved, bibliography: true };
    t.diagnostic(JSON.stringify({ id, ...outcome, pins, red, qa: qa.clipped ? 'clipped' : 'clear' }));
    return { files, pins, red, qa, outcome };
  }

  const clean = build('clean');
  const clipped = build('clipped');
  const broken = build('broken');
  for (const { red } of [clean, broken]) {
    assert.equal(red.edge, 0);
    assert.ok(red.visibleWidth >= 69 && red.visibleWidth <= 72 && red.right < red.width - 20, 'Full 18 mm marker must fit within the control slide');
  }
  assert.equal(clipped.red.right, clipped.red.width - 1);
  assert.ok(clipped.red.edge >= 6 && clipped.red.visibleWidth < clean.red.visibleWidth - 12);
  assert.ok(Math.abs(clipped.red.top - clean.red.top) <= 1 && Math.abs(clipped.red.bottom - clean.red.bottom) <= 1);
  assert.deepEqual([clean, clipped, broken].map(row => row.outcome.exit), [0, 0, 0]);

  // Original: exit zero, converged references and bibliography, but clipped visible math.
  assert.equal(decision(clipped.pins, clipped.files, clipped.outcome), 'hold: no QA for current render');
  assert.equal(decision(clipped.pins, clipped.files, clipped.outcome, clean.qa), 'hold: no QA for current render');
  assert.equal(decision(clipped.pins, clipped.files, clipped.outcome, clipped.qa), 'hold: clipped equation');
  assert.equal(decision(clean.pins, clean.files, clean.outcome), 'hold: no QA for current render');
  assert.equal(decision(clean.pins, clean.files, clean.outcome, clean.qa), 'eligible in fixture');

  // Consolidated: no clipping is needed to hold a broken reference, and an old PDF cannot clear it.
  assert.equal(decision(broken.pins, broken.files, broken.outcome, broken.qa), 'hold: unresolved references or bibliography');
  assert.equal(decision(broken.pins, { ...broken.files, pdf: clean.files.pdf }, broken.outcome, clean.qa), 'hold: byte pin mismatch');
  for (const key of ['tex', 'bib', 'log', 'raster']) {
    const altered = Buffer.concat([clean.files[key], Buffer.from('\n')]);
    assert.equal(decision(clean.pins, { ...clean.files, [key]: altered }, clean.outcome, clean.qa), 'hold: byte pin mismatch');
  }
});
