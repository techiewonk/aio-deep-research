import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, parse } from 'node:path';
import test from 'node:test';
import { brokenInputs } from '../../../skills/research-submission-packaging/scripts/check-dated-pdf-preflight.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const backend = 'classic BibTeX';
const sources = key => String.raw`\documentclass{article}
\begin{document}
Control: \cite{held-key}.
${key ? String.raw`Probe: \cite{ghost-key}.` + '\n' : ''}\bibliographystyle{fixture}
\bibliography{refs}
\end{document}
`;
const fixtures = {
  'wrong-style': {
    'fixture.tex': sources(false),
    'refs.bib': brokenInputs['refs.bib'],
    // A biblatex style body delivered byte-for-byte in the classic .bst slot.
    'fixture.bst': String.raw`\ProvidesFile{fixture.bbx}[Fictional style]
\RequireBibliographyStyle{numeric}
\endinput
`,
  },
  'missing-entry': {
    'fixture.tex': sources(true),
    'refs.bib': brokenInputs['refs.bib'],
    'fixture.bst': String.raw`ENTRY { title } {} {}
FUNCTION {begin.bib} { "\begin{thebibliography}{1}" write$ newline$ }
FUNCTION {misc} { "\bibitem{" cite$ * "} " * title * write$ newline$ }
FUNCTION {end.bib} { "\end{thebibliography}" write$ newline$ }
READ
EXECUTE {begin.bib}
ITERATE {call.type$}
EXECUTE {end.bib}
`,
  },
};
const inputPins = files => Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)]));
const styleError = /^"\\" can't start a style-file command---line 1 of file fixture\.bst\b/m;
const missingEntry = /^Warning--I didn't find a database entry for "ghost-key"\r?$/m;

function review(id, bytes) {
  const { 'fixture.tex': tex, 'refs.bib': bib, 'fixture.bst': style } = fixtures[id];
  const log = bytes.toString('utf8');
  assert.match(log, /^This is .*BibTeX/im);
  assert.match(log, /^The top-level auxiliary file: fixture\.aux\r?$/m);
  assert.match(log, /^The style file: fixture\.bst\r?$/m);
  assert.match(tex, /\\bibliographystyle\{fixture\}\n\\bibliography\{refs\}/);
  assert.match(bib, /^@misc\{held-key,/);
  if (id === 'wrong-style') {
    assert.match(style, /^\\ProvidesFile\{fixture\.bbx\}[^\n]*\n\\RequireBibliographyStyle\{numeric\}/);
    assert.match(log, styleError);
    assert.doesNotMatch(tex, /ghost-key/);
    assert.doesNotMatch(log, /didn't find a database entry/i);
    return 'incompatible-style-format';
  }
  assert.match(style, /^ENTRY \{ title \}/);
  assert.match(tex, /\\cite\{ghost-key\}/);
  assert.doesNotMatch(bib, /ghost-key/);
  assert.match(log, /^Database file #1: refs\.bib\r?$/m);
  assert.match(log, missingEntry);
  assert.doesNotMatch(log, /style-file command|error message/);
  return 'missing-entry';
}

const receipt = new URL('../../../skills/research-bibliography-management/assets/native-bibliography-diagnostics.md', import.meta.url);
test('review pinned native BibTeX records without launching a backend', () => {
  const md = readFileSync(receipt, 'utf8');
  const block = md.match(/<!-- native-receipt -->\r?\n```json\r?\n([\s\S]*?)\r?\n```/);
  assert.ok(block, 'Missing frozen BibTeX receipt');
  const recorded = JSON.parse(block[1]);
  assert.deepEqual(Object.keys(recorded), Object.keys(fixtures));
  for (const [id, row] of Object.entries(recorded)) {
    assert.equal(row.backend, backend);
    assert.equal(row.bibtexExit, id === 'wrong-style' ? 1 : 0);
    assert.deepEqual(row.inputs, inputPins(fixtures[id]));
    const log = Buffer.from(row.blgBase64, 'base64');
    assert.equal(sha(log), row.outputs['fixture.blg']);
    assert.equal(review(id, log), row.diagnosis);
  }
});

const names = ['AIO_BIB_DIAG_PDFLATEX', 'AIO_BIB_DIAG_BIBTEX', 'AIO_BIB_DIAG_SCRATCH'];
const absent = names.filter(name => !process.env[name]);
function localPath(path) {
  assert.ok(isAbsolute(path) && !/^[\\/]{2}/.test(path), 'Select an absolute local path');
  const resolved = realpathSync(path);
  assert.ok(!/^[\\/]{2}/.test(resolved), 'Selected path resolves to a nonlocal path');
  return resolved;
}
function run(exe, argv, cwd, env) {
  const result = spawnSync(exe, argv, {
    cwd, env, shell: false, windowsHide: true, timeout: 30_000, maxBuffer: 1024 * 1024, encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.ok(Number.isInteger(result.status));
  return result;
}

// MiKTeX only: use its explicit disable flags from the very first invocation.
test('opt-in MiKTeX capture of two fixed synthetic builds', {
  skip: absent.length ? `Native capture not selected: set ${absent.join(', ')}` : false,
}, t => {
  const [latex, bibtex, scratch] = names.map(name => localPath(process.env[name]));
  assert.match(basename(latex), /^pdflatex(?:\.exe)?$/i);
  assert.match(basename(bibtex), /^bibtex(?:\.exe)?$/i);
  assert.ok(statSync(latex).isFile() && statSync(bibtex).isFile());
  assert.ok(scratch !== parse(scratch).root && statSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'bib-diag-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // Do not inherit search paths, auto-install settings, user hooks, or TeX overrides.
  const env = {
    ...(process.platform === 'win32' ? Object.fromEntries(['SystemRoot', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'PROGRAMDATA']
      .filter(name => process.env[name]).map(name => [name, process.env[name]])) : {}),
    TEMP: root, TMP: root, TMPDIR: root,
  };
  const texFlags = ['--disable-installer', '--disable-write18', '--dont-parse-first-line', '-interaction=nonstopmode', '-halt-on-error'];
  const bibFlags = ['--disable-installer'];
  const versions = [[latex, [...texFlags, '--version']], [bibtex, [...bibFlags, '--version']]].map(([exe, argv]) => {
    const result = run(exe, argv, root, env);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout.split(/\r?\n/)[0];
  });
  assert.match(versions[0], /MiKTeX.*pdfTeX/i);
  assert.match(versions[1], /MiKTeX.*BibTeX/i);
  const captured = {};
  for (const [id, files] of Object.entries(fixtures)) {
    const cwd = join(root, id);
    mkdirSync(cwd);
    for (const [name, bytes] of Object.entries(files)) writeFileSync(join(cwd, name), bytes, { flag: 'wx' });
    const read = name => readFileSync(join(cwd, name));
    const pass = () => {
      const result = run(latex, [...texFlags, 'fixture.tex'], cwd, env);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const pdf = read('fixture.pdf');
      assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
      const log = read('fixture.log');
      assert.match(log.toString(), /Output written on fixture\.pdf \(1 page/);
      return { 'fixture.log': sha(log), 'fixture.pdf': sha(pdf), 'fixture.aux': sha(read('fixture.aux')) };
    };
    const first = pass();
    const aux = read('fixture.aux').toString();
    assert.match(aux, /\\citation\{held-key\}/);
    assert.match(aux, /\\bibstyle\{fixture\}/);
    assert.match(aux, /\\bibdata\{refs\}/);
    assert.equal(aux.includes('\\citation{ghost-key}'), id === 'missing-entry');
    const result = run(bibtex, [...bibFlags, 'fixture'], cwd, env);
    const blg = read('fixture.blg');
    assert.equal(result.status, id === 'wrong-style' ? 1 : 0, result.stdout + result.stderr);
    const bbl = read('fixture.bbl');
    const later = [];
    if (id === 'wrong-style') assert.equal(bbl.length, 0);
    if (id === 'missing-entry') {
      assert.match(bbl.toString(), /\\bibitem\{held-key\} Synthetic entry/);
      assert.doesNotMatch(bbl.toString(), /ghost-key/);
      later.push(pass(), pass());
      const finalLog = read('fixture.log').toString();
      assert.match(finalLog, /Citation `ghost-key' on page 1 undefined/);
      assert.doesNotMatch(finalLog, /Citation `held-key' on page 1 undefined/);
    }
    captured[id] = { backend, diagnosis: review(id, blg), inputs: inputPins(Object.fromEntries(
      Object.keys(files).map(name => [name, read(name)]))), outputs: {
      ...first, 'fixture.blg': sha(blg), 'fixture.bbl': sha(bbl),
    }, bibtexExit: result.status, later, blgBase64: blg.toString('base64') };
    assert.deepEqual(captured[id].inputs, inputPins(files), 'Native tools changed frozen inputs');
  }
  t.diagnostic(JSON.stringify({ versions, captured }));
});
