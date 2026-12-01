import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const { AIO_TEST_PDFLATEX: pdfLaTeXPath, AIO_TEST_PDFINFO: pdfInfoPath } = process.env;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const bibliography = 'inline-thebibliography';

const template = String.raw`\documentclass{article}
\begin{document}
\input{section.tex}
\input{references.tex}
\end{document}
`;
const section = String.raw`\section{Synthetic survey}
See Section~\ref{fixture-target} and note~\cite{fixture-note}.
\input{asset.tex}
\newpage Page two.
\newpage Page three.
\newpage Page four.
\newpage Page five.
\newpage Page six.
\newpage
\section{Local target}
`;
const references = String.raw`\begin{thebibliography}{9}
\bibitem{fixture-note} A synthetic note.
\end{thebibliography}
`;

function localExecutable(path, name) {
  const localAbsolute = value => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(value)
    : isAbsolute(value) && !value.startsWith('//');
  assert.ok(localAbsolute(path), `${name} must name a trusted local executable by absolute path`);
  const executable = realpathSync(path);
  assert.ok(localAbsolute(executable) && lstatSync(executable).isFile() &&
    (process.platform !== 'win32' || /\.exe$/i.test(executable)), `${name} must resolve to a local executable file`);
  // TeX Live dispatches on the invoked name (pdflatex can be a link to pdftex).
  return path;
}

function run(tool, args, cwd, expectedStatus = 0) {
  const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd };
  // Keep OS and installed-tool defaults, not ambient TeX input, output, or shell overrides.
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const systemDirs = process.platform === 'win32' ? (env.SystemRoot ? [join(env.SystemRoot, 'System32')] : []) : ['/usr/bin', '/bin'];
  env.PATH = [dirname(tool), ...systemDirs].join(delimiter);
  const result = spawnSync(tool, args, { cwd, env, shell: false, windowsHide: true,
    encoding: 'utf8', timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, expectedStatus, `${result.signal ?? ''}\n${result.stderr}\n${result.stdout}`);
  return result;
}

function readBounded(path, limit) {
  assert.ok(lstatSync(path).isFile(), `Expected a regular fixture file: ${path}`);
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit, `Invalid fixture file size: ${path}`);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    assert.equal(offset, stat.size, `Fixture file size changed: ${path}`);
    return bytes.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

function measurePages(stdout) {
  const pageFields = stdout.split(/\r?\n/).filter(line => /^\s*Pages\s*:/i.test(line));
  assert.equal(pageFields.length, 1, 'pdfinfo must report exactly one Pages field');
  const pages = Number(/^Pages:[ \t]+([1-9][0-9]*)[ \t]*$/.exec(pageFields[0])?.[1]);
  assert.ok(Number.isSafeInteger(pages) && pages > 0, 'pdfinfo must report a positive page count');
  return pages;
}

// Opt-in for trusted, preinstalled local tools in an offline environment. The
// fixture makes no network requests; these flags are not an OS network sandbox.
test('local TeX diagnostics and the measured PDF hand off to manuscript preflight', {
  skip: pdfLaTeXPath && pdfInfoPath ? false : 'Direct build not run: set both AIO_TEST_PDFLATEX and AIO_TEST_PDFINFO to trusted local tools.',
}, t => {
  const root = mkdtempSync(join(tmpdir(), 'tex-preflight-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pdfLaTeX = localExecutable(pdfLaTeXPath, 'AIO_TEST_PDFLATEX');
  const pdfInfo = localExecutable(pdfInfoPath, 'AIO_TEST_PDFINFO');
  const banner = run(pdfLaTeX, ['--version'], root).stdout.split(/\r?\n/)[0];
  const version = /\bpdfTeX\s+([0-9][0-9A-Za-z.-]*)/.exec(banner)?.[1];
  const miktex = /MiKTeX/i.test(banner);
  assert.ok(version && (miktex || /TeX Live/i.test(banner)), 'Expected MiKTeX or TeX Live pdfLaTeX');
  const engine = `${miktex ? 'miktex' : 'texlive'}-pdftex-${version}`;
  const offlineFlags = miktex ? ['--disable-installer', '--disable-write18']
    : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  const requirementsBytes = record('manuscript-build-requirements', { venueId: 'synthetic-survey', engine, bibliography, maxPages: 8 });
  const requirements = join(root, 'requirements.json');
  writeFileSync(requirements, requirementsBytes);

  function build(revision, corrected) {
    const dir = join(root, revision);
    mkdirSync(dir);
    const inputs = [
      ['template', 'survey.tex', template],
      ['section', 'section.tex', corrected ? `${section}\\label{fixture-target}\n` : section],
      ['bibliography', 'references.tex', references],
      ['asset', 'asset.tex', 'A small synthetic asset.\n'],
    ];
    for (const [, name, bytes] of inputs) writeFileSync(join(dir, name), bytes);
    const render = join(dir, 'survey.pdf');
    const rawLog = join(dir, 'survey.log');
    const args = [...offlineFlags, '-interaction=nonstopmode', '-halt-on-error', 'survey.tex'];
    run(pdfLaTeX, args, dir);
    // Keep only the auxiliary state for convergence; pass two must emit its own PDF and log.
    rmSync(render);
    rmSync(rawLog);
    const compiler = run(pdfLaTeX, args, dir);
    const texLog = readBounded(rawLog, 256 * 1024).toString('utf8');
    const unresolved = texLog.match(/^LaTeX Warning: Reference `fixture-target' on page \d+ undefined on input line \d+\.[ \t]*\r?$/gm) ?? [];
    const warnings = texLog.match(/^.*\bWarning:.*$/gm) ?? [];
    if (corrected) {
      assert.deepEqual(warnings, [], texLog);
    } else {
      assert.equal(unresolved.length, 1, texLog);
      assert.equal(warnings.length, 2, texLog);
      assert.match(texLog, /^LaTeX Warning: There were undefined references\.[ \t]*\r?$/m);
    }

    const pdfBytes = readBounded(render, 1024 * 1024);
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
    const pages = measurePages(run(pdfInfo, ['survey.pdf'], dir).stdout);
    const outputSha256 = sha(pdfBytes);
    const files = inputs.map(([role, name, bytes]) => {
      const actual = readBounded(join(dir, name), 4096);
      assert.deepEqual(actual, Buffer.from(bytes), `Compiler changed ${name}`);
      return { role, name, sha256: sha(actual) };
    });
    const manifestBytes = record('manuscript-build-inputs', { files });
    const manifestSha256 = sha(manifestBytes);
    const logBytes = ['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, ...unresolved.map(line => `reference: ${line.trimEnd()}`), `exit ${compiler.status}`,
      `output ${outputSha256} ${pages}`, ''].join('\n');
    const logSha256 = sha(logBytes);
    const reviewBytes = record('manuscript-build-review', { manifestSha256, requirementsSha256: sha(requirementsBytes),
      logSha256, outputSha256, warningDecisions: [] });
    const [manifest, log, review] = ['manifest.json', 'recorded.log', 'review.json'].map(name => join(dir, name));
    for (const [path, bytes] of [[manifest, manifestBytes], [log, logBytes], [review, reviewBytes]]) writeFileSync(path, bytes);
    const pin = sha(reviewBytes);
    return { render, outputSha256, pages, manifestSha256, logSha256, pin,
      preflight(status, suppliedRender = render) {
        const { stdout } = run(process.execPath, [checker, dir, manifest, requirements, log, suppliedRender, review, pin], dir, status);
        const receipt = JSON.parse(stdout);
        assert.equal(stdout.replace(/\r\n/g, '\n'), `${JSON.stringify(receipt, null, 2)}\n`, 'Expected checker JSON without duplicate keys');
        assert.equal(receipt.manifestSha256, manifestSha256);
        assert.equal(receipt.logSha256, logSha256);
        assert.equal(receipt.requirementsSha256, sha(requirementsBytes));
        assert.equal(receipt.reviewSha256, pin);
        assert.equal(receipt.exit, 0);
        return receipt;
      } };
  }

  const older = build('older', true);
  const broken = build('broken', false);
  assert.equal(broken.pages, 7);
  const blocked = broken.preflight(1);
  assert.equal(blocked.status, 'blocked');
  assert.deepEqual(blocked.blockers, [{ code: 'unresolved-reference', line: 5 }]);
  assert.equal(blocked.output.status, 'matches-recorded-build');
  const oldOutput = broken.preflight(1, older.render);
  assert.equal(oldOutput.status, 'blocked');
  assert.deepEqual(oldOutput.blockers.map(row => row.code).sort(), ['stale-output', 'unresolved-reference']);
  assert.equal(oldOutput.output.sha256, older.outputSha256);

  const corrected = build('corrected', true);
  assert.equal(corrected.pages, 7);
  assert.notEqual(corrected.manifestSha256, broken.manifestSha256);
  assert.notEqual(corrected.logSha256, broken.logSha256);
  assert.notEqual(corrected.outputSha256, broken.outputSha256);
  assert.notEqual(corrected.pin, broken.pin);
  const checked = corrected.preflight(0);
  assert.equal(checked.status, 'recorded-build-checks-current');
  assert.deepEqual(checked.blockers, []);
  assert.deepEqual(checked.output, { sha256: corrected.outputSha256, recordedSha256: corrected.outputSha256,
    status: 'matches-recorded-build', recordedPages: corrected.pages, maxPages: 8 });

  const stale = corrected.preflight(1, broken.render);
  assert.equal(stale.status, 'blocked');
  assert.deepEqual(stale.blockers, [{ code: 'stale-output' }]);
  assert.equal(stale.output.sha256, broken.outputSha256);
  assert.deepEqual(corrected.preflight(0), checked);
});
