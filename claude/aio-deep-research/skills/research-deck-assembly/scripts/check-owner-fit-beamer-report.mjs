import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

// This module only builds its fixed checkout fixture, never a supplied TeX document.
const scaffold = 'tutorial.tex';
const asset = 'aio-tutorial-swatch.png';
const source = String.raw`\documentclass{beamer}
\setbeamertemplate{navigation symbols}{}
\begin{document}
\begin{frame}[plain]{Tutorial card}
A sample card.
\par\includegraphics[width=30mm]{aio-tutorial-swatch.png}
\end{frame}
\end{document}
`;
const figure = new URL('../assets/synthetic/figure.png', import.meta.url);
const figurePin = '493f0f6ffcef0faed87d09f35a31b1565f6bea11272bca8d6d07b6d4d8fba766';
const maxBytes = 2 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const localPath = path => typeof path === 'string' && (process.platform === 'win32'
  ? /^[a-z]:[/\\]/i.test(path) : isAbsolute(path) && !path.startsWith('//'));

function localRealPath(path) {
  if (!localPath(path)) throw new Error('Select an absolute local path');
  const real = realpathSync(path);
  if (!localPath(real)) throw new Error('Path must resolve locally');
  return real;
}

function executable(path) {
  const real = localRealPath(path);
  if (!statSync(real).isFile() || (process.platform === 'win32' && !/\.exe$/i.test(real))) {
    throw new Error('Select a trusted preinstalled executable');
  }
  // TeX distributions can select the LaTeX format from the invoked alias.
  return path;
}

function readOptional(path) {
  let stat;
  try { stat = lstatSync(path); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isFile() || stat.size === 0 || stat.size > maxBytes) throw new Error('Unexpected fixture file');
  return readFileSync(path);
}

export function writeBeamerReportFixture({ scratch, variant, pdflatex, pdftotext }) {
  if (!['good', 'broken-asset', 'missing-scaffold'].includes(variant)) throw new Error('Unknown fixture variant');
  const attempt = mkdtempSync(join(localRealPath(scratch), 'beamer-report-'));
  const put = (name, bytes) => writeFileSync(join(attempt, name), bytes, { flag: 'wx' });
  const read = name => readOptional(join(attempt, name));
  if (variant !== 'missing-scaffold') put(scaffold, source);
  if (variant === 'good') {
    const bytes = readOptional(figure);
    if (!bytes || sha256(bytes) !== figurePin) throw new Error('Synthetic figure pin mismatch');
    put(asset, bytes);
  }
  const inputPins = () => Object.fromEntries([scaffold, asset].map(name => {
    const bytes = read(name);
    return [name, bytes ? sha256(bytes) : null];
  }));
  const inputs = inputPins();
  const report = (status, reason, details = {}) => {
    put('build-report.json', `${JSON.stringify({ version: 1, status, reason, inputs, compile: null,
      pdf: null, ...details }, null, 2)}\n`);
    return attempt;
  };
  if (inputs[scaffold] === null) return report('skipped', 'missing-scaffold');
  if (!pdflatex || !pdftotext) return report('skipped', 'native-tools-not-opted-in');

  const latex = executable(pdflatex), text = executable(pdftotext);
  const env = { ...process.env, TMPDIR: attempt, TEMP: attempt, TMP: attempt,
    TEXINPUTS: '', TEXMFOUTPUT: '', SOURCE_DATE_EPOCH: '1700000000' };
  function run(tool, args, input) {
    const result = spawnSync(tool, args, { cwd: attempt, env, input, timeout: 20_000,
      maxBuffer: maxBytes, killSignal: 'SIGKILL', windowsHide: true, shell: false });
    if (result.error) throw result.error;
    if (result.signal || result.status === null) throw new Error('Native tool did not exit normally');
    return result;
  }
  function version(tool, flag) {
    const r = run(tool, [flag]);
    if (r.status !== 0) throw new Error('Cannot identify the opted-in tool');
    return Buffer.concat([r.stdout, r.stderr]).toString('utf8').trim().split(/\r?\n/)[0];
  }
  const engine = version(latex, '--version');
  if (!/pdfTeX.*(?:MiKTeX|TeX Live)/i.test(engine)) throw new Error('Unsupported preinstalled pdfLaTeX distribution');
  const offlineFlags = /MiKTeX/i.test(engine) ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex', '-no-parse-first-line'];
  const built = run(latex, [...offlineFlags, '-interaction=nonstopmode', '-halt-on-error', scaffold]);
  const compile = { engine, exitCode: built.status };
  if (JSON.stringify(inputPins()) !== JSON.stringify(inputs)) throw new Error('Fixture inputs changed during the build');
  if (built.status !== 0) {
    const log = read('tutorial.log');
    const diagnostic = Buffer.concat([log ?? Buffer.alloc(0), built.stdout, built.stderr]).toString('utf8');
    const missingAssetDiagnostic = /aio-tutorial-swatch\.png[^\r\n]{0,20}not found/i.test(diagnostic);
    return report('failed', 'compiler-error', { compile: { ...compile, missingAssetDiagnostic } });
  }

  const pdf = read('tutorial.pdf');
  if (!pdf || pdf.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return report('failed', 'pdf-not-produced', { compile });
  }
  const checker = version(text, '-v');
  const extracted = run(text, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf);
  const pages = extracted.stdout.toString('utf8').replace(/\f\s*$/, '').split('\f')
    .map(page => page.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
  if (extracted.status !== 0 || JSON.stringify(pages) !== JSON.stringify([['Tutorial card', 'A sample card.']])) {
    return report('failed', 'pdf-content-check-failed', { compile, checker });
  }
  put('checked.pdf', pdf);
  return report('checked', null, { compile, checker, pdf: { name: 'checked.pdf', sha256: sha256(pdf), pages: pages.length } });
}
