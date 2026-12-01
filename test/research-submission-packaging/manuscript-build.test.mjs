import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const guide = new URL('../../skills/research-manuscript-drafting/assets/abstract-coaching-and-build-diagnostics.md', import.meta.url);
const blocks = [...readFileSync(guide, 'utf8').matchAll(/^```json\r?\n([\s\S]*?)^```$/gm)];
assert.equal(blocks.length, 1);
const exercise = JSON.parse(blocks[0][1]);

function evidenceAt(id) {
  const matches = exercise.projectEvidence.filter(row => row.id === id);
  assert.equal(matches.length, 1, `Not a unique held evidence ID: ${id}`);
  assert.ok(matches[0].locator);
  return matches[0].text;
}

function checkTrail(draft, trail) {
  assert.deepEqual(trail.map(row => row.sentence), [2, 3]);
  for (const { sentence, id } of trail) assert.equal(draft[sentence - 1], evidenceAt(id));
}

test('two exercise-authorized abstracts share rhetorical moves; the draft uses the project sheet and critiques its scope for volunteers', () => {
  const { exemplars, seed, draft, citationTrail, selfCritique } = exercise;
  assert.deepEqual(exemplars.map(row => row.id), ['EX-1', 'EX-2']);
  for (const exemplar of exemplars) {
    assert.equal(exemplar.use, 'structural-guidance-only');
    assert.deepEqual(exemplar.sentences.map(row => row.move), ['question', 'bounded-observation', 'limitation']);
    for (const { text } of exemplar.sentences) assert.ok(!draft.join(' ').includes(text));
  }
  assert.notEqual(exemplars[0].sentences[1].text, exemplars[1].sentences[1].text);
  assert.equal(draft.length, 3);
  assert.deepEqual([draft[0], draft[2]], [seed[0], seed[2]]);
  checkTrail(draft, citationTrail);
  assert.match(draft[0], /^We checked whether/);
  assert.match(draft[1], /one practice shelf.*eight of ten/);
  assert.match(selfCritique, /volunteers.*plain language/);
  assert.match(selfCritique, /cannot establish.*caused.*another shelf/);
});

test('located abstract edit traces to held evidence; copying the rejected exemplar claim fails the citation trail', () => {
  const { exemplars, rejectedTransfer, edit, seed, draft, citationTrail } = exercise;
  assert.equal(edit.location, 'r1 skeleton → r2 abstract, sentence 2');
  assert.equal(seed[edit.sentence - 1], edit.before);
  assert.equal(draft[edit.sentence - 1], edit.after);
  assert.notEqual(edit.before, edit.after);
  assert.equal(edit.after, evidenceAt(edit.evidence));
  assert.deepEqual(citationTrail[0], { sentence: edit.sentence, id: edit.evidence });
  const source = exemplars.find(row => row.id === rejectedTransfer.exemplar);
  assert.equal(source.use, 'structural-guidance-only');
  assert.equal(source.sentences[rejectedTransfer.sentence - 1].text, rejectedTransfer.text);
  assert.equal(rejectedTransfer.decision, 'reject-from-draft-and-citation-trail');
  assert.match(rejectedTransfer.reason, /no timing data/);
  assert.ok(!draft.join(' ').includes(rejectedTransfer.text));
  checkTrail(draft, citationTrail);
  const contaminated = draft.with(1, rejectedTransfer.text);
  assert.throws(() => checkTrail(contaminated, [{ sentence: 2, id: source.id }, citationTrail[1]]), /held evidence ID/);
  assert.throws(() => checkTrail(contaminated, citationTrail), { code: 'ERR_ASSERTION' });
});

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFINFO: pdfinfo, AIO_TEST_PDF_SCRATCH: scratch,
  AIO_FRAGMENT_KEEP_BUILDS: keep } = process.env;
const toolsOptedIn = Boolean(latex && pdfinfo && scratch);
const skip = toolsOptedIn ? false : 'Requires trusted local pdfLaTeX and pdfinfo and a disposable offline scratch parent.';
const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const classText = String.raw`\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{fixture-note}[2026/01/01 Approved synthetic exercise class]
\LoadClass{article}
`;
const main = String.raw`\documentclass{fixture-note}
\begin{document}
\input{section.tex}
\input{refs.tex}
\end{document}
`;
const normalSection = String.raw`\noindent\rule{1pt}{.45\textheight} Library shelf layout note.\par
\input{figure.tex}
`;
const diagnosticSection = String.raw`\noindent\begin{tabular}{l}\rule{1.25\textwidth}{2pt}\end{tabular}\par
{\usefont{OT1}{cmr}{m}{scit} Label specimens.}\par
\input{figure.tex}
`;
const figure = height => String.raw`\noindent\begin{minipage}{\linewidth}
\centering\rule{.45\linewidth}{${height}\textheight}\par
Figure 1: Sample label block.
\end{minipage}\par
`;

function localPath(path) {
  return process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
}

function tool(path) {
  assert.ok(localPath(path), 'Expected an absolute local tool path');
  const resolved = realpathSync(path);
  assert.ok(localPath(resolved) && lstatSync(resolved).isFile() &&
    (process.platform !== 'win32' || /\.exe$/i.test(resolved)), 'Expected a trusted local executable file');
  // Preserve the invoked basename for TeX Live's dispatch on argv[0].
  return path;
}

function setup(t) {
  assert.ok(localPath(scratch) && localPath(realpathSync(scratch)) && lstatSync(scratch).isDirectory());
  tool(latex);
  tool(pdfinfo);
  const root = mkdtempSync(join(scratch, 'fragment-132b4cbc0e698281-'));
  if (keep === '1') t.diagnostic(`retained exercise files: ${root}`);
  else t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  for (const name of ['appdata', 'local', 'config', 'data']) mkdirSync(join(home, name));
  function run(exe, args, cwd, expected = 0) {
    const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd,
      HOME: home, USERPROFILE: home, APPDATA: join(home, 'appdata'), LOCALAPPDATA: join(home, 'local'),
      MIKTEX_USERCONFIG: join(home, 'config'), MIKTEX_USERDATA: join(home, 'data'),
      TEXMFHOME: home, TEXMFVAR: join(home, 'data'), TEXMFCONFIG: join(home, 'config') };
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.WINDIR) env.WINDIR = process.env.WINDIR;
    const system = process.platform === 'win32' ? (env.SystemRoot ? [join(env.SystemRoot, 'System32')] : []) : ['/usr/bin', '/bin'];
    env.PATH = [dirname(exe), ...system].join(delimiter);
    const res = spawnSync(exe, args, { cwd, env, encoding: 'utf8', shell: false, windowsHide: true,
      timeout: 20_000, maxBuffer: 256 * 1024 });
    assert.ifError(res.error);
    assert.equal(res.status, expected, `${res.stdout}\n${res.stderr}`);
    return res;
  }
  const banner = run(latex, ['--version'], root).stdout.split(/\r?\n/)[0];
  const version = /\bpdfTeX\s+([0-9][0-9A-Za-z.-]*)/i.exec(banner)?.[1];
  const miktex = /MiKTeX/i.test(banner);
  assert.ok(version && (miktex || /TeX Live/i.test(banner)), 'Expected a trusted preinstalled MiKTeX or TeX Live');
  const engine = `${miktex ? 'miktex' : 'texlive'}-pdftex-${version}`;
  const compilerFlags = miktex ? ['--disable-installer', '--disable-write18']
    : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  const bibliography = 'none-fixture';
  const maxPages = 1;
  const requirements = join(root, 'requirements.json');
  writeFileSync(requirements, json('manuscript-build-requirements', { venueId: 'fixture-note', engine, bibliography, maxPages }));

  function build(name, section, figureText) {
    const dir = join(root, name);
    mkdirSync(dir);
    const inputs = [['template', 'fixture-note.cls', classText], ['section', 'note.tex', main],
      ['section', 'section.tex', section], ['asset', 'figure.tex', figureText], ['bibliography', 'refs.tex', '% No references.\n']];
    const files = inputs.map(([role, name, source]) => {
      writeFileSync(join(dir, name), source);
      return { role, name, sha256: sha(source) };
    });
    const put = (name, bytes) => {
      const path = join(dir, name);
      writeFileSync(path, bytes);
      return path;
    };
    const manifestBytes = json('manuscript-build-inputs', { files });
    const manifest = put('manifest.json', manifestBytes);
    const rawLog = join(dir, 'note.log');
    const pdf = join(dir, 'note.pdf');
    const compiler = run(latex, [...compilerFlags, '-interaction=nonstopmode', '-halt-on-error', 'note.tex'], dir);
    for (const row of files) assert.equal(sha(readFileSync(join(dir, row.name))), row.sha256);
    assert.ok(lstatSync(pdf).isFile() && lstatSync(pdf).size <= 1024 * 1024);
    const pdfBytes = readFileSync(pdf);
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
    const outputSha256 = sha(pdfBytes);
    const observed = run(pdfinfo, ['note.pdf'], dir).stdout;
    const counts = [...observed.matchAll(/^Pages:[ \t]+([1-9]\d*)[ \t]*\r?$/gm)];
    assert.equal(counts.length, 1, observed);
    const pages = Number(counts[0][1]);
    assert.ok(Number.isSafeInteger(pages));
    assert.equal(sha(readFileSync(pdf)), outputSha256, 'Measured PDF bytes changed');
    assert.ok(lstatSync(rawLog).isFile() && lstatSync(rawLog).size <= 256 * 1024);
    const raw = readFileSync(rawLog);
    const findings = raw.toString('utf8').split(/\r?\n/).flatMap((line, index) => {
      const kind = /^Overfull \\hbox /.test(line) ? 'overfull-table' :
        /^LaTeX Font Warning: Font shape .* undefined/.test(line) ? 'font-substitution' : null;
      return kind ? [{ kind, line: index + 1, text: line.trimEnd() }] : [];
    });
    const manifestSha256 = sha(manifestBytes);
    const logBytes = ['recorded-manuscript-log v1', `manifest-sha256 ${manifestSha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, ...findings.map(row => `warning: Raw log line ${row.line}: ${row.text}`),
      `exit ${compiler.status}`, `output ${outputSha256} ${pages}`, ''].join('\n');
    const log = put('recorded.log', logBytes);
    const reviewBytes = json('manuscript-build-review', { manifestSha256, requirementsSha256: sha(readFileSync(requirements)),
      logSha256: sha(logBytes), outputSha256, warningDecisions: [] });
    const review = put('review.json', reviewBytes);
    const observation = { outputSha256, rawLogSha256: sha(raw), observedPages: pages, maxPages, renderedReview: 'not-performed', findings };
    put('observation.json', `${JSON.stringify(observation, null, 2)}\n`);
    return { dir, pdf, files, rawLog, observation, put, check(status, candidate = pdf, receiptName) {
      const { stdout } = run(process.execPath, [checker, dir, manifest, requirements, log, candidate, review, sha(reviewBytes)], dir, status);
      if (receiptName) put(receiptName, stdout);
      return JSON.parse(stdout);
    } };
  }
  return { build };
}

test('an approved exercise class compiles the overwide table and substituted font; both located warnings are exact-PDF findings, not rendered QA', { skip }, t => {
  const candidate = setup(t).build('diagnostics', diagnosticSection, figure('.08'));
  const { observation } = candidate;
  const receipt = candidate.check(1, undefined, 'build-preflight.json');
  assert.equal(receipt.exit, 0);
  assert.equal(receipt.status, 'blocked');
  assert.equal(receipt.output.status, 'matches-recorded-build');
  assert.equal(receipt.output.sha256, observation.outputSha256);
  const rawLog = readFileSync(candidate.rawLog);
  assert.equal(sha(rawLog), observation.rawLogSha256);
  assert.match(rawLog.toString('utf8'), /^Document Class: fixture-note 2026\/01\/01 Approved synthetic exercise class\r?$/m);
  assert.equal(observation.renderedReview, 'not-performed');
  assert.deepEqual(observation.findings.map(row => row.kind), ['overfull-table', 'font-substitution']);
  const [box, font] = observation.findings;
  assert.match(box.text, /Overfull \\hbox \([0-9.]+pt too wide\) in paragraph at lines 1--[12]/);
  assert.match(font.text, /Font shape `OT1\/cmr\/m\/scit' undefined/);
  const substitution = readFileSync(candidate.rawLog, 'utf8').split(/\r?\n/)[font.line];
  assert.match(substitution, /using `OT1\/cmr\/m\/\w+' instead/);
  assert.deepEqual(receipt.diagnostics.map(row => [row.message, row.review]),
    observation.findings.map(row => [`Raw log line ${row.line}: ${row.text}`, 'unreviewed']));
  assert.ok(receipt.blockers.some(row => row.code === 'unreviewed-warning'));
  const diagnostics = { ...observation, fontReplacement: { line: font.line + 1, text: substitution.trim() } };
  candidate.put('observation.json', `${JSON.stringify(diagnostics, null, 2)}\n`);
  t.diagnostic(JSON.stringify(diagnostics));
});

test('figure-only revision requires a new build and a measured over-cap PDF; the old passing receipt is stale', { skip }, t => {
  const { build } = setup(t);
  const prior = build('prior', normalSection, figure('.08'));
  const passing = prior.check(0, undefined, 'build-preflight.json');
  assert.equal(passing.status, 'recorded-build-checks-current');
  assert.equal(passing.output.recordedPages, 1);
  // The held receipt becomes stale as soon as the current input changes, while
  // the old PDF still exists. Restore original bytes for the historical check.
  const figurePath = join(prior.dir, 'figure.tex');
  writeFileSync(figurePath, figure('.78'));
  assert.deepEqual(prior.check(1, undefined, 'stale-input-preflight.json').blockers,
    [{ code: 'changed-input', name: 'figure.tex' }, { code: 'stale-output' }]);
  writeFileSync(figurePath, figure('.08'));
  const revised = build('revised', normalSection, figure('.78'));
  assert.deepEqual(prior.files.filter((row, i) => row.sha256 !== revised.files[i].sha256).map(row => row.name), ['figure.tex']);
  assert.notEqual(prior.observation.outputSha256, revised.observation.outputSha256);
  assert.deepEqual([prior.observation.observedPages, revised.observation.observedPages, revised.observation.maxPages], [1, 2, 1]);
  const blocked = revised.check(1, undefined, 'build-preflight.json');
  assert.deepEqual(blocked.output, { sha256: revised.observation.outputSha256,
    recordedSha256: revised.observation.outputSha256, status: 'matches-recorded-build', recordedPages: 2, maxPages: 1 });
  assert.deepEqual(blocked.blockers, [{ code: 'recorded-page-limit-exceeded' }]);
  assert.deepEqual(prior.check(1, revised.pdf, 'stale-candidate-preflight.json').blockers, [{ code: 'stale-output' }]);
  assert.deepEqual(prior.check(0), passing);
  t.diagnostic(JSON.stringify({ prior: prior.observation, revised: revised.observation, priorReceiptForRevised: 'stale',
    currentResult: 'recorded-page-limit-exceeded' }));
});
