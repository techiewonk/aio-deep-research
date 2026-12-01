import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, parse } from 'node:path';
import test from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const envNames = {
  pandoc: 'AIO_NATIVE_TAIL_PANDOC',
  pdflatex: 'AIO_TEST_PDFLATEX',
  pdftotext: 'AIO_TEST_PDFTOTEXT',
  scratch: 'AIO_TEST_RENDER_SCRATCH',
};
const enabled = process.env.AIO_NATIVE_TAIL_ARTICLE_REFERENCES === '1';
const local = p => isAbsolute(p) && (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(p)) && !/^[\\/]{2}/.test(p);
function select(key) {
  const label = envNames[key];
  const supplied = process.env[label] ?? '';
  assert.ok(local(supplied), `${label} must select a trusted absolute local path`);
  const path = realpathSync(supplied);
  assert.ok(local(path), `${label} resolves outside a local absolute path`);
  if (key === 'scratch') {
    assert.ok(path !== parse(path).root && statSync(path).isDirectory(), 'select an existing disposable scratch directory');
  } else {
    assert.ok([key, `${key}.exe`].includes(basename(path).toLowerCase()) && statSync(path).isFile(), `${label} must name ${key}`);
    if (process.platform === 'win32') assert.equal(basename(path).toLowerCase(), `${key}.exe`);
  }
  return path;
}

const texArgs = ['--disable-installer', '--disable-write18', '--dont-parse-first-line', '-interaction=nonstopmode', '-halt-on-error'];
function harness(t, toolNames) {
  const tools = Object.fromEntries(toolNames.map(key => [key, select(key)]));
  const root = mkdtempSync(join(select('scratch'), 'article-refs-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) =>
      /^(SystemRoot|WINDIR|ProgramData|ProgramFiles|ProgramFiles\(x86\)|LOCALAPPDATA|APPDATA|USERPROFILE|HOME)$/i.test(name))),
    TEMP: root, TMP: root, TMPDIR: root, LANG: 'C', LC_ALL: 'C', SOURCE_DATE_EPOCH: '946684800',
  };
  function run(key, args, cwd) {
    const result = spawnSync(tools[key], args, {
      env, cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30_000, maxBuffer: 1024 * 1024, encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, `${key}: ${result.stderr}\n${result.stdout}`);
    return result;
  }
  // MiKTeX only. Use the installer and write18 switches even for version probing.
  const latex = run('pdflatex', [...texArgs, '--version'], root).stdout.split(/\r?\n/, 1)[0];
  assert.match(latex, /MiKTeX.*pdfTeX|pdfTeX.*MiKTeX/i, 'only an offline MiKTeX installation is supported');
  const versions = { pdflatex: latex, pdftotext: run('pdftotext', ['-v'], root).stderr.split(/\r?\n/, 1)[0] };
  const data = join(root, 'empty-pandoc-data');
  mkdirSync(data);
  const pandoc = (args, cwd) => run('pandoc', [`--data-dir=${data}`, ...args], cwd);
  if (tools.pandoc) versions.pandoc = pandoc(['--version'], root).stdout.split(/\r?\n/, 1)[0];
  function stage(name, files) {
    const cwd = join(root, name);
    mkdirSync(cwd);
    const write = (name, bytes) => writeFileSync(join(cwd, name), bytes, { flag: 'wx' });
    const read = name => {
      const path = join(cwd, name);
      assert.ok(statSync(path).size <= 1024 * 1024, `${name} exceeds the fixture size limit`);
      return readFileSync(path);
    };
    for (const [name, bytes] of Object.entries(files)) write(name, bytes);
    const inputs = Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)]));
    const reread = () => Object.fromEntries(Object.keys(files).map(name => [name, sha(read(name))]));
    assert.deepEqual(reread(), inputs, 'staged input bytes differ');
    return { cwd, write, read, inputs, unchanged: () => assert.deepEqual(reread(), inputs, 'native tools changed input bytes') };
  }
  function build({ cwd, read }) {
    for (let pass = 0; pass < 2; pass++) run('pdflatex', [...texArgs, 'paper.tex'], cwd);
    const pdf = read('paper.pdf');
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    const { stdout: text } = run('pdftotext', ['-layout', '-enc', 'UTF-8', 'paper.pdf', '-'], cwd);
    assert.ok(text.trim(), 'pdftotext returned no text');
    return { pdf, text, log: read('paper.log').toString('utf8'), aux: read('paper.aux').toString('utf8') };
  }
  return { build, stage, pandoc, versions };
}

const compact = text => text.replace(/\s+/g, ' ').trim();
const references = [
  { id: 'first', type: 'article-journal', title: 'Amber evidence card', author: [{ family: 'Quill' }] },
  { id: 'second', type: 'article-journal', title: 'Blue evidence card', author: [{ family: 'Reed' }] },
];
const style = `<style xmlns="http://purl.org/net/xbiblio/csl" version="1.0" class="in-text" default-locale="en-US">
  <info><title>Fixture name and title</title><id>urn:aio:fixture:article-references:1</id><updated>2026-01-01T00:00:00Z</updated></info>
  <citation><layout prefix="(" suffix=")"><names variable="author"><name form="short"/></names></layout></citation>
  <bibliography><layout><text variable="title"/></layout></bibliography>
</style>
`;
const formulas = ['a+b=c', 'd=e+f'];
const expectedCleanNumbers = [1, 2];
const manuscript = seeded => String.raw`# Synthetic tally note

Amber tally evidence [@first].

Blue tally evidence [@second].

~~~{=html}
<p>See <a href="#${seeded ? 'table-absent' : 'table-tally'}">Table 1</a> for the tally.</p>
<table id="table-tally"><caption>Recorded tally</caption><thead><tr><th>Card</th><th>Count</th></tr></thead><tbody><tr><td>Amber</td><td>3</td></tr></tbody></table>
<figure><pre>Amber: III</pre><figcaption>Tally notation</figcaption></figure>
~~~

~~~{=latex}
See Table~\ref{${seeded ? 'table:absent' : 'table:tally'}} for the tally.

\begin{table}[ht]
\centering
\begin{tabular}{lr}
Card & Count \\ Amber & 3
\end{tabular}
\caption{Recorded tally}\label{table:tally}
\end{table}
\begin{figure}[ht]
\centering Amber: III
\caption{Tally notation}
\end{figure}

\setcounter{equation}{${seeded ? 4 : 0}}
\begin{equation}
${formulas[0]}\label{eq:first}
\end{equation}
\begin{equation}
${formulas[1]}\label{${seeded ? 'eq:first' : 'eq:second'}}
\end{equation}
Equation pair: (\ref{eq:first}) and (\ref{eq:second}).
~~~

## References

::: {#refs}
:::
`;
// Non-standalone Pandoc fragment, compiled explicitly instead of letting Pandoc launch TeX.
const wrapper = body => String.raw`\documentclass{article}
\usepackage{hyperref}
\providecommand{\citeproctext}{}
\newcommand{\citeproc}[2]{\begingroup\def\citeproctext{#2}\cite{#1}\endgroup}
\makeatletter
\renewcommand{\@cite}[2]{#1}
\renewcommand{\@biblabel}[1]{}
\makeatother
\newlength{\cslhangindent}
\setlength{\cslhangindent}{1.5em}
\newenvironment{CSLReferences}[2]{\begin{list}{}{\setlength{\leftmargin}{0pt}}}{\end{list}}
\newcommand{\CSLBlock}[1]{\par #1}
\newcommand{\CSLLeftMargin}[1]{#1}
\newcommand{\CSLRightInline}[1]{#1}
\newcommand{\CSLIndent}[1]{\hspace{\cslhangindent}#1}
\begin{document}
${body}
\end{document}
`;

const optIn = 'set AIO_NATIVE_TAIL_ARTICLE_REFERENCES=1 and select trusted installed tools and scratch';
const opts = timeout => ({ skip: !enabled ? `Not run: ${optIn}` : false, timeout });

test('native article exports distinguish citation, table-target, and equation drift from the repaired render', opts(300_000), t => {
  const { build, stage, pandoc, versions } = harness(t, ['pandoc', 'pdflatex', 'pdftotext']);
  const receipts = {};
  for (const seeded of [true, false]) {
    const id = seeded ? 'seeded' : 'repaired';
    const fixture = stage(id, {
      'paper.md': manuscript(seeded), 'references.json': JSON.stringify(seeded ? references.slice(0, 1) : references),
      'fixture.csl': style,
    });
    const from = ['--from=markdown+raw_tex+raw_attribute', '--wrap=none', '--citeproc', '--bibliography=references.json', '--csl=fixture.csl'];
    const htmlRun = pandoc([...from, '--to=html5', '--output=paper.html', 'paper.md'], fixture.cwd);
    const htmlBytes = fixture.read('paper.html');
    const html = htmlBytes.toString('utf8');
    assert.match(html, /<caption>Recorded tally<\/caption>/);
    assert.match(html, /<figcaption>Tally notation<\/figcaption>/);
    const target = html.match(/<a href="#([^"]+)">Table 1<\/a>/)?.[1];
    assert.equal(target, seeded ? 'table-absent' : 'table-tally');
    const targetCount = html.split(`id="${target}"`).length - 1;
    assert.equal(targetCount, seeded ? 0 : 1);
    assert.match(html, /<table id="table-tally">/, 'the intended table still exists');
    const citation = key => html.match(new RegExp(`data-cites="${key}">([^]*?)</span>`))?.[1].replace(/<\/?strong>/g, '');
    assert.equal(citation('first'), '(Quill)');
    assert.match(html, /id="ref-first"[^>]*>\s*Amber evidence card/);
    if (seeded) {
      assert.equal(citation('second'), '(second?)');
      assert.doesNotMatch(html, /id="ref-second"|Blue evidence card/);
      assert.match(htmlRun.stderr, /citation second not found/);
    } else {
      assert.equal(citation('second'), '(Reed)');
      assert.match(html, /id="ref-second"[^>]*>\s*Blue evidence card/);
      assert.doesNotMatch(htmlRun.stderr, /citation .* not found/);
    }

    const { stdout: fragment } = pandoc([...from, '--to=latex', 'paper.md'], fixture.cwd);
    const tex = wrapper(fragment);
    fixture.write('paper.tex', tex);
    const { pdf, text, log, aux } = build(fixture);
    const flat = compact(text);
    assert.match(flat, /Table 1: Recorded tally/);
    assert.match(flat, /Figure 1: Tally notation/);
    assert.match(flat, /Amber tally evidence \(Quill\)\./);
    assert.match(flat, /Amber evidence card/);
    if (seeded) {
      assert.match(flat, /Blue tally evidence \(second\?\)\./);
      assert.doesNotMatch(flat, /Blue evidence card/);
    } else {
      assert.match(flat, /Blue tally evidence \(Reed\)\./);
      assert.match(flat, /Blue evidence card/);
    }
    const table = flat.match(/See Table (\?\?|\d+) for the tally\./)?.[1];
    assert.equal(table, seeded ? '??' : '1');
    // Compare the exact extracted operator strings, allowing only layout whitespace.
    const equations = text.split(/\r?\n/).flatMap(line => {
      const match = line.match(/^\s*([a-f][a-f+=\s]+?)\s+\((\d+)\)\s*$/);
      return match ? [{ math: match[1].replace(/\s+/g, ''), number: Number(match[2]) }] : [];
    });
    assert.deepEqual(equations.map(eq => eq.math), formulas);
    assert.deepEqual(equations.map(eq => eq.number), seeded ? [5, 6] : expectedCleanNumbers);
    const numberingDelta = equations.map(({ number }, i) => number - expectedCleanNumbers[i]);
    assert.deepEqual(numberingDelta, seeded ? [4, 4] : [0, 0]);
    if (seeded) {
      assert.match(log, /Reference `table:absent'[^\n]*undefined/);
      assert.match(log, /Label `eq:first' multiply defined/);
      assert.match(log, /Reference `eq:second'[^\n]*undefined/);
      assert.equal((aux.match(/\\newlabel\{eq:first\}/g) ?? []).length, 2);
      assert.doesNotMatch(aux, /\\newlabel\{eq:second\}/);
      assert.match(flat, /Equation pair: \([56]\) and \(\?\?\)\./);
    } else {
      assert.doesNotMatch(log, /undefined references|multiply defined|Reference `[^']+'[^\n]*undefined/);
      assert.match(flat, /Equation pair: \(1\) and \(2\)\./);
    }
    fixture.unchanged();
    assert.equal(sha(fixture.read('paper.tex')), sha(tex));
    receipts[id] = {
      inputs: fixture.inputs, texSha256: sha(tex), htmlSha256: sha(htmlBytes), pdfSha256: sha(pdf),
      secondCitation: seeded ? 'missing' : 'resolved', target, targetCount, table, equations, numberingDelta,
      duplicateEquationLabel: seeded ? 'eq:first' : null, undefinedEquationReference: seeded ? 'eq:second' : null,
    };
  }
  for (const key of ['htmlSha256', 'pdfSha256']) assert.notEqual(receipts.seeded[key], receipts.repaired[key]);
  t.diagnostic(JSON.stringify({ versions, articleRenders: receipts }));
});

const statsTemplate = String.raw`\documentclass{article}
\usepackage{graphicx}
\newcommand{\keywords}[1]{\par\noindent Keywords: #1\par}
`;
const statsPaper = String.raw`\input{stats-template.tex}
\begin{document}
\begin{abstract}
A fictional count illustrates the journal layout.
\end{abstract}
\keywords{synthetic tally; layout}
See Section~\ref{sec:absent} for details.
Known note \cite{held}.
Missing note \cite{absent-key}.
\IfFileExists{stats-missing-image.pdf}{\includegraphics{stats-missing-image.pdf}}{Image unavailable.}
\bibliographystyle{plain}
\begin{thebibliography}{1}
\bibitem{held} Held evidence card.
\end{thebibliography}
\end{document}
`;

const statsInputs = { 'stats-template.tex': statsTemplate, 'paper.tex': statsPaper };
const statsPin = 'f349535ebe9aab9d9b188458c3560826bf546b19bbfd2a7fead903c02eaba23f';
function statsPreflight(files) {
  assert.equal(sha(files['stats-template.tex']), statsPin, 'frozen and candidate template hashes differ');
  const tex = files['paper.tex'];
  assert.match(tex, /\\bibliographystyle\{plain\}/);
  assert.match(tex, /\\begin\{abstract\}\s+A fictional count illustrates the journal layout\.\s+\\end\{abstract\}/);
  assert.match(tex, /\\keywords\{synthetic tally; layout\}/);
  assert.match(tex, /\\includegraphics\{stats-missing-image\.pdf\}/);
  assert.ok(!Object.hasOwn(files, 'stats-missing-image.pdf'));
  assert.match(tex, /\\cite\{absent-key\}/);
  assert.doesNotMatch(tex, /\\bibitem\{absent-key\}/);
}

test('stats preflight locates the missing image and citekey without asserting a build', t => {
  statsPreflight(statsInputs);
  if (!enabled) t.diagnostic('Build not run: native observation was not selected; rendered state is open.');
});

test('opt-in statistics template build preserves the template and exposes unresolved references', opts(120_000), t => {
  const { build, stage, versions } = harness(t, ['pdflatex', 'pdftotext']);
  statsPreflight(statsInputs);
  const fixture = stage('statistics', statsInputs);
  assert.ok(!existsSync(join(fixture.cwd, 'stats-missing-image.pdf')));
  const { pdf, text, log, aux } = build(fixture);
  fixture.unchanged();
  const templateAfter = sha(fixture.read('stats-template.tex'));
  assert.equal(templateAfter, statsPin);
  assert.match(aux, /\\bibstyle\{plain\}/);
  assert.match(aux, /\\bibcite\{held\}\{1\}/);
  assert.doesNotMatch(aux, /\\bibcite\{absent-key\}/);
  assert.match(log, /Citation `absent-key'[^\n]*undefined/);
  assert.match(log, /Reference `sec:absent'[^\n]*undefined/);
  const flat = compact(text);
  assert.match(flat, /Abstract A fictional count illustrates the journal layout\./);
  assert.match(flat, /Keywords: synthetic tally; layout/);
  assert.match(flat, /See Section \?\? for details\./);
  assert.match(flat, /Known note \[1\]\./);
  assert.match(flat, /Missing note \[\?\]\./);
  assert.match(flat, /Image unavail(?:-\s*)?able\./);
  t.diagnostic(JSON.stringify({ versions, statistics: {
    inputs: fixture.inputs, templateBefore: statsPin, templateAfter, pdfSha256: sha(pdf),
    bibliographyStyle: 'plain (declared; backend not run)', missingImage: 'stats-missing-image.pdf',
    unresolvedCitation: 'absent-key', unresolvedReference: 'sec:absent',
  } }));
});
