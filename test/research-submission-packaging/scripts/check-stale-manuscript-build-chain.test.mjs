import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-stale-manuscript-build-chain.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => Buffer.from(`${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`);
const checks = ['outline', 'packaging', 'claim', 'citation'];
const { AIO_TEST_PDFLATEX: latexPath, AIO_TEST_PDFINFO: infoPath } = process.env;

function run(executable, args, cwd, env = process.env) {
  const result = spawnSync(executable, args, { cwd, env, shell: false, windowsHide: true,
    timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function useInstalledTools(root) {
  const isLocalAbsolute = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
  for (const path of [latexPath, infoPath]) {
    assert.ok(isLocalAbsolute(path), 'Use an explicit trusted local executable path.');
    const resolved = realpathSync(path);
    assert.ok(isLocalAbsolute(resolved) && lstatSync(resolved).isFile() &&
      (process.platform !== 'win32' || /\.exe$/i.test(resolved)));
  }
  function invoke(executable, args, cwd) {
    const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd };
    for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    env.PATH = [dirname(executable), ...(process.platform === 'win32' ?
      (env.SystemRoot ? [join(env.SystemRoot, 'System32')] : []) : ['/usr/bin', '/bin'])].join(delimiter);
    return run(executable, args, cwd, env);
  }
  const version = invoke(latexPath, ['--version'], root);
  assert.equal(version.status, 0, version.stderr);
  const banner = version.stdout.split(/\r?\n/)[0];
  const release = /\bpdfTeX\s+([0-9][0-9A-Za-z.-]*)/.exec(banner)?.[1];
  const miktex = /MiKTeX/i.test(banner);
  assert.ok(release && (miktex || /TeX Live/i.test(banner)), banner);
  const engine = `${miktex ? 'miktex' : 'texlive'}-pdftex-${release}`;
  const flags = miktex ? ['--disable-installer', '--disable-write18'] :
    ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  return { engine, build(inputDir, omitted) {
    const args = [...flags, '-interaction=nonstopmode', '-halt-on-error', 'manuscript.tex'];
    // The successful control owes its output to pass two, not a pre-existing PDF.
    if (!omitted) {
      const first = invoke(latexPath, args, inputDir);
      assert.equal(first.status, 0, first.stdout + first.stderr);
      rmSync(join(inputDir, 'manuscript.pdf'));
    }
    const compiled = invoke(latexPath, args, inputDir);
    if (omitted) {
      assert.ok(compiled.status > 0 && compiled.status < 256, compiled.stdout + compiled.stderr);
      assert.match(compiled.stdout, /File [`']appendix\.tex' not found/);
      assert.throws(() => lstatSync(join(inputDir, 'manuscript.pdf')), { code: 'ENOENT' });
      return { exit: compiled.status, error: 'appendix.tex not found' };
    }
    assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
    assert.doesNotMatch(compiled.stdout, /LaTeX Warning:/);
    const path = join(inputDir, 'manuscript.pdf');
    const stat = lstatSync(path);
    assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 1024 * 1024);
    const pdf = readFileSync(path);
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    const info = invoke(infoPath, ['manuscript.pdf'], inputDir);
    assert.equal(info.status, 0, info.stderr);
    assert.equal(info.stdout.match(/^Pages:[ \t]+1[ \t]*\r?$/gm)?.length, 1, info.stdout);
    return { exit: compiled.status, pdf };
  } };
}

const fixtures = {
  template: String.raw`\documentclass{article}
\begin{document}
\input{section.tex}
\input{references.tex}
\end{document}
`,
  section: String.raw`Synthetic manuscript citing item~\cite{toy}.
\input{figure.tex}
\input{appendix.tex}
`,
  bibliography: String.raw`\begin{thebibliography}{1}
\bibitem{toy} Synthetic reference.
\end{thebibliography}
`,
  figureA: String.raw`\begin{figure}[h]\centering\fbox{A}\caption{Fixture A}\end{figure}` + '\n',
  figureB: String.raw`\begin{figure}[h]\centering\fbox{B}\caption{Fixture B}\end{figure}` + '\n',
  appendix: 'Synthetic appendix text.\n',
};

function exercise(t, actual) {
  const root = mkdtempSync(join(tmpdir(), 'stale-manuscript-chain-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const compiler = actual ? useInstalledTools(root) : { engine: 'fixture-recorder', build(_dir, omitted, figure) {
    // Deterministic recorded-evidence stand-in, not an executed build or a real PDF.
    return omitted ? { exit: 1, error: 'appendix.tex not found' } : { exit: 0, pdf: Buffer.from(`synthetic output for ${figure}\n`) };
  } };
  const priorPath = join(root, 'last-verified-manifest.json');

  function makeCandidate(label, figure, omitAppendix = false) {
    const dir = join(root, label);
    const inputDir = join(dir, 'inputs');
    mkdirSync(inputDir, { recursive: true });
    const inputs = [
      ['template', 'manuscript.tex', fixtures.template], ['section', 'section.tex', fixtures.section],
      ['bibliography', 'references.tex', fixtures.bibliography], ['asset', 'figure.tex', fixtures[figure]],
      ['asset', 'appendix.tex', fixtures.appendix],
    ];
    const files = inputs.map(([role, name, text]) => {
      if (!omitAppendix || name !== 'appendix.tex') writeFileSync(join(inputDir, name), text);
      return { role, name, sha256: sha(text) };
    });
    const write = (name, bytes) => { writeFileSync(join(dir, name), bytes); return sha(bytes); };
    const manifest = record('manuscript-build-inputs', { files });
    const manifestSha256 = write('manifest.json', manifest);
    const branch = (id, index) => write(`${id}.json`, record('manuscript-chain-branch',
      { id, name: files[index].name, sourceSha256: files[index].sha256 }));
    const bibliography = 'inline-thebibliography';
    const requirementsSha256 = write('requirements.json', record('manuscript-build-requirements',
      { venueId: 'synthetic-note', engine: compiler.engine, bibliography, maxPages: 1 }));
    const candidateSha256 = write('candidate.json', record('manuscript-chain-candidate', { manifestSha256, requirementsSha256,
      literatureSha256: branch('literature', 2), figuresSha256: branch('figures', 3) }));
    const checklistSha256 = write('checklist.json', record('synthetic-manuscript-checklist', { checks }));
    const receipts = checks.map(id => ({ id, candidateSha256, checklistSha256, result: 'passed',
      evidenceSha256: sha(record('synthetic-audit-evidence', { id, candidateSha256, checklistSha256 })) }));

    const { pdf, exit, error } = compiler.build(inputDir, omitAppendix, figure);
    const outputSha256 = pdf ? sha(pdf) : null;
    const log = Buffer.from(['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${compiler.engine}`,
      `bibliography ${bibliography}`, ...(error ? [`error: ${error}`] : []), `exit ${exit}`,
      pdf ? `output ${outputSha256} 1` : 'output none', ''].join('\n'));
    const buildReview = record('manuscript-build-review', { manifestSha256, requirementsSha256,
      logSha256: sha(log), outputSha256, warningDecisions: [] });
    if (pdf) write('manuscript.pdf', pdf);

    function seal(suppliedReceipts = receipts, evidence = { log, buildReview }) {
      const worklistSha256 = write('worklist.json', record('submission-review-worklist',
        { candidateSha256, checklistSha256, required: checks, receipts: suppliedReceipts }));
      return write('chain.json', record('stale-manuscript-build-chain', { candidateSha256, checklistSha256,
        logSha256: write('recorded.log', evidence.log), reviewSha256: write('build-review.json', evidence.buildReview), worklistSha256 }));
    }
    function verify(pin, status) {
      const result = run(process.execPath, [checker, dir, pin], root);
      assert.equal(result.status, status, result.stdout + result.stderr);
      if (status === 2) return result.stderr;
      const receipt = JSON.parse(result.stdout);
      assert.equal(receipt.status, status === 0 ? 'recorded-chain-checks-current' : 'blocked');
      assert.equal(receipt.chainSha256, pin);
      assert.equal(receipt.candidateSha256, candidateSha256);
      assert.equal(receipt.build.manifestSha256, manifestSha256);
      return receipt;
    }
    return { dir, inputDir, manifest, seal, verify, receipts, pdf, log, buildReview };
  }

  const older = makeCandidate('older', 'figureA');
  const olderPin = older.seal();
  const baseline = older.verify(olderPin, 0);
  assert.deepEqual(baseline.reviewChecks.map(row => [row.id, row.status, row.reopen]), checks.map(id => [id, 'recorded-pass', false]));
  assert.deepEqual(baseline.branches.map(row => [row.id, row.name]), [['literature', 'references.tex'], ['figures', 'figure.tex']]);
  writeFileSync(priorPath, older.manifest);  // Retain only the verified baseline, outside the attempt directories.
  const prior = readFileSync(priorPath);

  writeFileSync(join(older.inputDir, 'figure.tex'), fixtures.figureB);
  const drift = older.verify(olderPin, 1);
  assert.deepEqual(drift.reviewChecks.map(row => [row.id, row.status, row.reopen, row.changedInputs]), [
    ['outline', 'stale', true, ['figure.tex']], ['packaging', 'stale', true, ['figure.tex']],
    ['claim', 'recorded-pass', false, []], ['citation', 'recorded-pass', false, []],
  ]);
  assert.ok(drift.build.blockers.some(({ code, name }) => code === 'changed-input' && name === 'figure.tex'));

  const missing = makeCandidate('failed-attempt', 'figureB', true);
  const failed = missing.verify(missing.seal([...older.receipts.slice(0, 2), ...missing.receipts.slice(2)]), 1);
  assert.deepEqual(failed.reviewChecks.filter(row => row.reopen).map(row => [row.id, row.status]), [['outline', 'stale'], ['packaging', 'stale']]);
  assert.equal(failed.branches[0].sourceSha256, baseline.branches[0].sourceSha256);
  assert.notEqual(failed.branches[1].sourceSha256, baseline.branches[1].sourceSha256);
  assert.deepEqual(failed.build.blockers, [
    { code: 'missing-input', name: 'appendix.tex' }, { code: 'build-failed' },
    { code: 'missing-output' }, { code: 'logged-build-error', line: 5 },
  ]);
  assert.ok(failed.build.exit > 0);
  assert.deepEqual(readFileSync(priorPath), prior);
  assert.notEqual(failed.build.manifestSha256, sha(prior));

  const latest = makeCandidate('current', 'figureB');
  const pin = latest.seal();
  assert.notDeepEqual(latest.pdf, older.pdf);
  const current = latest.verify(pin, 0);
  assert.equal(current.candidateSha256, failed.candidateSha256, 'Repair restores the omitted asset, not the candidate pins.');
  assert.deepEqual(current.build.blockers, []);
  assert.deepEqual(current.reviewChecks.map(row => [row.id, row.status, row.reopen]), checks.map(id => [id, 'recorded-pass', false]));
  const assertCurrentAudits = result => assert.deepEqual(result.reviewChecks, current.reviewChecks);
  writeFileSync(join(latest.dir, 'manuscript.pdf'), older.pdf);
  const stalePdf = latest.verify(pin, 1);
  assertCurrentAudits(stalePdf);
  assert.deepEqual(stalePdf.build.blockers, [{ code: 'stale-output' }]);
  assert.equal(stalePdf.build.output.sha256, sha(older.pdf));
  const stalePair = latest.verify(latest.seal(latest.receipts, older), 1);
  assertCurrentAudits(stalePair);
  assert.deepEqual(stalePair.build.blockers, [{ code: 'stale-build-input-binding' }, { code: 'stale-output' }]);
  assert.equal(stalePair.build.output.recordedSha256, sha(older.pdf));
  assert.deepEqual(readFileSync(priorPath), prior);

  writeFileSync(join(latest.dir, 'manuscript.pdf'), latest.pdf);
  assert.equal(latest.seal(), pin);
  assert.deepEqual(latest.verify(pin, 0), current);
  assert.match(latest.verify('0'.repeat(64), 2), /chain\.json: digest mismatch/);
  writeFileSync(join(latest.dir, 'literature.json'), record('manuscript-chain-branch', { id: 'figures' }));
  assert.match(latest.verify(pin, 2), /literature\.json: digest mismatch/);
}

test('recorded manuscript chain reopens affected checks and blocks failed and stale build evidence', t => exercise(t, false));
test('fixed synthetic TeX chain checks an actual failed build and rejects an earlier compiled PDF', {
  skip: latexPath && infoPath ? false : 'Set both AIO_TEST_PDFLATEX and AIO_TEST_PDFINFO to trusted installed local tools.',
}, t => exercise(t, true));
