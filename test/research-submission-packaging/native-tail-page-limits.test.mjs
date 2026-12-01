import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, isAbsolute, join, parse, resolve } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = record => `${JSON.stringify(record, null, 2)}\n`;
const toolNames = ['pdflatex', 'pdftotext', 'pdfinfo', 'pdffonts'];
const toolVar = name => `AIO_TEST_${name.toUpperCase()}`;
const scratchVar = 'AIO_TEST_PDF_SCRATCH';
const missing = [...toolNames.map(toolVar), scratchVar].filter(key => !process.env[key]);
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
function localPath(value) {
  assert.ok(local(value), 'Select a trusted absolute local path');
  const resolved = realpathSync(value);
  assert.ok(local(resolved), 'Selected path resolves outside local paths');
  return resolved;
}
function toolPath(name) {
  const path = process.env[toolVar(name)];
  const target = localPath(path);
  const expected = process.platform === 'win32' ? `${name}.exe` : name;
  assert.equal(basename(path).toLowerCase(), expected);
  // TeX Live normally links pdflatex to pdftex, whose argv[0] selects the format.
  const allowed = name === 'pdflatex' ? [expected, process.platform === 'win32' ? 'pdftex.exe' : 'pdftex'] : [expected];
  assert.ok(allowed.includes(basename(target).toLowerCase()) && lstatSync(target).isFile());
  return path;
}
function run(exe, argv, cwd) {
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
  assert.equal(result.status, 0, `${basename(exe)}: ${result.stderr}\n${result.stdout.slice(-4000)}`);
  return result;
}
function read(cwd, name) {
  const path = join(cwd, name);
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 1024 * 1024, `Unexpected fixture file: ${name}`);
  return readFileSync(path);
}

const venueTemplate = String.raw`\setlength{\oddsidemargin}{0pt}
\setlength{\textwidth}{468bp}
\pdfpagewidth=8.5in
\pdfpageheight=11in
\pagestyle{empty}
`;
const policy = {
  id: 'synthetic-venue-v1', templateSha256: sha(venueTemplate), bodyLimit: 5,
  referenceAllowance: 1, draftAppendixExempt: true, bodyMarkerXMinBp: [71, 73],
  allFontsEmbedded: true, authorMetadataAllowed: false,
};
const policyPin = sha(json(policy));
const bodyMarkers = ['BODYONE', 'BODYTWO', 'BODYTHREE', 'BODYFOUR', 'BODYFIVE', 'BODYSIX'];
const refsMarker = 'FIXTUREREFERENCES';
const appendixMarker = 'FIXTUREAPPENDIX';
const table = value => String.raw`\begin{tabular}{ll}
Fixture analysis & ${value} \\
\end{tabular}
`;
const tableV1 = table('ROWALPHA');
const tableV2 = table('ROWOMEGA');
const clipSetup = String.raw`\newwrite\fixturepos
\immediate\openout\fixturepos=fixture.pos
\DeclareMathAlphabet{\fixturemath}{OT1}{cmr}{m}{n}
\SetMathAlphabet{\fixturemath}{normal}{OT1}{cmr}{m}{zz}
`;
const clipInk = String.raw`\noindent\hbox to 0pt{%
\pdfsavepos\write\fixturepos{left \thepage\space\the\pdflastxpos}%
\rule{700bp}{5bp}%
\pdfsavepos\write\fixturepos{right \thepage\space\the\pdflastxpos}\hss}\par
\noindent $\fixturemath{X}$\par
`;
const finalDefects = String.raw`\setlength{\oddsidemargin}{-0.55in}
\pdfinfo{/Author (Synthetic Fixture Author)}
\pdfmapline{=cmtt10 Courier "TeXBase1Encoding ReEncodeFont" <8r.enc}
\font\fixturefont=cmtt10
`;
const markerLine = text => String.raw`\noindent {\sffamily ${text}}\par` + '\n';
function manuscript(kind) {
  const current = kind === 'current';
  const final = kind === 'final';
  return String.raw`\documentclass[letterpaper]{article}
\input{venue-template.tex}
${current ? clipSetup : ''}${final ? finalDefects : ''}\begin{document}
${bodyMarkers.slice(0, kind === 'prior' ? 5 : 6).map((marker, index) => markerLine(marker) +
    (index === 0 ? String.raw`Control cite: \cite{held}.
${current ? String.raw`Probe cite: \cite{ghost}.` : ''}
\par\noindent\input{analysis.tex}\par
${final ? String.raw`{\fixturefont FONTCONTROL}\par` : ''}
` : '') + (index === 3 && current ? clipInk : '') + '\n\\clearpage\n').join('')}
${markerLine(refsMarker)}\begin{thebibliography}{1}
\bibitem{held} Synthetic reference.
\end{thebibliography}
${current ? '\\clearpage\n' + markerLine(appendixMarker) : ''}\end{document}
`;
}
const slide = String.raw`\documentclass{article}
\pdfpagewidth=10in
\pdfpageheight=5.625in
\pagestyle{empty}
\begin{document}
\section*{FIXTURESLIDE}
\input{analysis.tex}
\end{document}
`;

function inspect(tools, cwd, build, readNames) {
  const pdfSha256 = sha(read(cwd, 'fixture.pdf'));
  assert.equal(pdfSha256, build.pdfSha256, 'Inspection must open the exact built PDF');
  const info = run(tools.pdfinfo, ['-box', 'fixture.pdf'], cwd).stdout;
  const count = Number(/^Pages:[ \t]+(\d+)[ \t]*\r?$/m.exec(info)?.[1]);
  const text = run(tools.pdftotext, ['-layout', '-enc', 'UTF-8', 'fixture.pdf', '-'], cwd).stdout;
  const pages = text.split('\f');
  assert.equal(pages.pop(), '');
  assert.equal(pages.length, count);
  assert.ok(pages.every(page => page.trim()));
  assert.equal(sha(read(cwd, 'fixture.pdf')), pdfSha256);
  return { binding: { sourceSha256: sha(json(readNames())), pdfSha256 }, info, pages,
    evidence: { pdfinfoSha256: sha(info), pdftotextSha256: sha(text) } };
}
function bindingsMatch(expected, ...records) {
  return records.every(r => r?.sourceSha256 === expected.sourceSha256 && r?.pdfSha256 === expected.pdfSha256);
}
function partition(pages, expectedBody, appendix) {
  const ordered = [...bodyMarkers.slice(0, expectedBody), refsMarker, ...(appendix ? [appendixMarker] : [])];
  const known = [...bodyMarkers, refsMarker, appendixMarker];
  const pageRows = pages.map((text, i) => {
    const matching = known.filter(marker => text.match(new RegExp(`\\b${marker}\\b`)));
    assert.equal(matching.length, 1, `Page ${i + 1} must have exactly one fixture marker`);
    return matching[0];
  });
  assert.deepEqual(pageRows, ordered);
  return {
    body: pageRows.flatMap((m, i) => bodyMarkers.includes(m) ? [i + 1] : []),
    references: [pageRows.indexOf(refsMarker) + 1],
    appendix: pageRows.flatMap((m, i) => m === appendixMarker ? [i + 1] : []),
  };
}
function pageFindings(pages) {
  return [
    ...(pages.body.length > policy.bodyLimit ? ['body-page-limit'] : []),
    ...(pages.references.length > policy.referenceAllowance ? ['reference-limit'] : []),
    ...(pages.appendix.length && !policy.draftAppendixExempt ? ['appendix-not-exempt'] : []),
  ];
}
function margin(tools, cwd) {
  const bbox = run(tools.pdftotext, ['-f', '1', '-l', '1', '-bbox', '-enc', 'UTF-8', 'fixture.pdf', '-'], cwd).stdout;
  const xMin = Number(/<word\s+xMin="([\d.]+)"[^>]*>BODYONE<\/word>/.exec(bbox)?.[1]);
  assert.ok(Number.isFinite(xMin), 'Expected a native bounding box for the first body marker');
  const [min, max] = policy.bodyMarkerXMinBp;
  return { page: 1, xMin, outsidePinnedBand: xMin < min || xMin > max, bboxSha256: sha(bbox) };
}

// Only direct native observations are emitted. Without opt-in, this test is skipped, not a fixture receipt.
test('native tail: exact manuscript and slide builds, eligible pages and independent PDF preflight findings', {
  skip: missing.length ? `Native checks open; select ${missing.join(', ')}` : false,
}, t => {
  const tools = Object.fromEntries(toolNames.map(name => [name, toolPath(name)]));
  const scratch = localPath(process.env[scratchVar]);
  assert.ok(scratch !== parse(scratch).root && lstatSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'native-tail-page-limits-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const versions = Object.fromEntries(toolNames.map(name => {
    const { stdout, stderr } = run(tools[name], [name === 'pdflatex' ? '--version' : '-v'], root);
    return [name, (stdout || stderr).split(/\r?\n/, 1)[0]];
  }));
  assert.match(versions.pdflatex, /pdfTeX/i);
  for (const name of toolNames.slice(1)) assert.match(versions[name], new RegExp(`^${name} version `));
  const engineFlags = /MiKTeX/i.test(versions.pdflatex)
    ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  assert.match(versions.pdflatex, /MiKTeX|TeX Live/i);
  writeFileSync(join(root, 'venue-policy.json'), json(policy), { flag: 'wx' });

  function build(label, source, analysis, isPaper) {
    const cwd = join(root, label);
    mkdirSync(cwd);
    const files = { 'fixture.tex': source, 'analysis.tex': analysis,
      ...(isPaper ? { 'venue-template.tex': venueTemplate } : {}) };
    for (const [name, bytes] of Object.entries(files)) writeFileSync(join(cwd, name), bytes, { flag: 'wx' });
    const readNames = () => Object.fromEntries(Object.keys(files).map(name => [name, sha(read(cwd, name))]));
    const inputs = readNames();
    assert.deepEqual(inputs, Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, sha(bytes)])));
    const flags = [...engineFlags, '-interaction=nonstopmode', '-halt-on-error', '-recorder', 'fixture.tex'];
    assert.throws(() => lstatSync(join(cwd, 'fixture.pdf')), { code: 'ENOENT' });
    const passes = [run(tools.pdflatex, flags, cwd).status];
    if (isPaper) {
      rmSync(join(cwd, 'fixture.pdf'));
      passes.push(run(tools.pdflatex, flags, cwd).status);
    }
    const pdf = read(cwd, 'fixture.pdf');
    const rawLog = read(cwd, 'fixture.log');
    const recorder = read(cwd, 'fixture.fls');
    const recordedPath = path => {
      const resolved = resolve(cwd, path.replace(/^"(.*)"$/, '$1'));
      return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    };
    const resolvedInputs = recorder.toString().split(/\r?\n/).filter(line => line.startsWith('INPUT '))
      .map(line => recordedPath(line.slice(6)));
    for (const name of Object.keys(files)) assert.ok(resolvedInputs.includes(recordedPath(name)), `${label} consumed ${name}`);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.deepEqual(readNames(), inputs, 'Inputs changed during native build');
    const record = { label, inputs, sourceSha256: sha(json(inputs)), pdfSha256: sha(pdf),
      logSha256: sha(rawLog), recorderSha256: sha(recorder), passes };
    const inspection = inspect(tools, cwd, record, readNames);
    assert.equal(inspection.binding.sourceSha256, record.sourceSha256);
    return { cwd, record, inspection, log: rawLog.toString() };
  }

  const prior = build('prior-paper', manuscript('prior'), tableV1, true);
  const slidePrior = build('prior-slides', slide, tableV1, false);
  const current = build('current-paper', manuscript('current'), tableV2, true);
  const final = build('final-paper', manuscript('final'), tableV2, true);
  const slideCurrent = build('current-slides', slide, tableV2, false);

  assert.deepEqual(prior.record.passes, [0, 0]);
  assert.deepEqual(current.record.passes, [0, 0]);
  assert.deepEqual(slidePrior.record.passes, [0]);
  for (const candidate of [prior, slidePrior]) assert.match(candidate.inspection.pages[0], /\bROWALPHA\b/);
  for (const candidate of [current, slideCurrent]) assert.match(candidate.inspection.pages[0], /\bROWOMEGA\b/);
  for (const candidate of [slidePrior, slideCurrent]) {
    assert.equal(candidate.inspection.pages.length, 1);
    assert.match(candidate.inspection.pages[0], /\bFIXTURESLIDE\b/);
  }
  const analysisPin = c => c.record.inputs['analysis.tex'];
  const staleInclude = (slides, paper) => analysisPin(slides) !== analysisPin(paper) ? ['stale-slide-include:analysis.tex'] : [];
  assert.deepEqual(staleInclude(slidePrior, prior), []);
  assert.deepEqual(staleInclude(slidePrior, current), ['stale-slide-include:analysis.tex']);
  assert.deepEqual(staleInclude(slideCurrent, current), []);
  assert.notEqual(slidePrior.record.pdfSha256, slideCurrent.record.pdfSha256);

  const priorPages = partition(prior.inspection.pages, 5, false);
  assert.deepEqual(pageFindings(priorPages), []);
  assert.equal(margin(tools, prior.cwd).outsidePinnedBand, false);
  const draftPages = partition(current.inspection.pages, 6, true);
  assert.deepEqual(draftPages, { body: [1, 2, 3, 4, 5, 6], references: [7], appendix: [8] });
  const cite = /Citation [`']ghost' on page 1 undefined/.exec(current.log)?.[0];
  assert.ok(cite, 'Expected an observed unresolved cite in the final native pass');
  assert.doesNotMatch(current.log, /Citation [`']held'[^\r\n]*undefined/);
  const currentPageFindings = pageFindings(draftPages);
  assert.deepEqual(currentPageFindings, ['body-page-limit']);
  const draftBlockers = [cite, ...currentPageFindings, ...staleInclude(slidePrior, current)];
  assert.equal(draftBlockers.length, 3);
  // Refreshing the dependency does not repair the page budget or unresolved citation.
  assert.deepEqual([...currentPageFindings, ...staleInclude(slideCurrent, current)], ['body-page-limit']);

  const expected = { sourceSha256: current.record.sourceSha256, pdfSha256: current.record.pdfSha256 };
  assert.notEqual(prior.record.sourceSha256, expected.sourceSha256);
  assert.notEqual(prior.record.pdfSha256, expected.pdfSha256);
  const staleSelection = { sourceSha256: expected.sourceSha256, pdfSha256: sha(read(prior.cwd, 'fixture.pdf')) };
  assert.equal(bindingsMatch(staleSelection, prior.record, prior.inspection.binding), false);
  assert.equal(bindingsMatch(staleSelection, current.record, current.inspection.binding), false);
  assert.equal(bindingsMatch(expected, current.record, prior.inspection.binding), false, 'Old inspection cannot close the rebuilt candidate');
  assert.equal(bindingsMatch(expected, current.record, current.inspection.binding), true);

  const positions = read(current.cwd, 'fixture.pos').toString();
  const rows = [...positions.matchAll(/^(left|right)\s+(\d+)\s+(-?\d+)\r?$/gm)];
  assert.deepEqual(rows.map(row => [row[1], Number(row[2])]), [['left', 4], ['right', 4]]);
  const [leftBp, rightBp] = rows.map(row => Number(row[3]) / 65536 * 72 / 72.27);
  const box = run(tools.pdfinfo, ['-f', '4', '-l', '4', '-box', 'fixture.pdf'], current.cwd).stdout;
  const mediaBox = /^(?:Page\s+4\s+)?MediaBox:\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)[ \t]*\r?$/m.exec(box)?.slice(1).map(Number);
  assert.deepEqual(mediaBox, [0, 0, 612, 792]);
  const cropBox = /^(?:Page\s+4\s+)?CropBox:\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)[ \t]*\r?$/m.exec(box)?.slice(1).map(Number);
  assert.deepEqual(cropBox, mediaBox);
  assert.ok(leftBp > 0 && leftBp < cropBox[2] && rightBp > cropBox[2]);
  assert.ok(Math.abs(rightBp - leftBp - 700) < 0.1);
  const fontLog = /Font shape [`']OT1\/cmr\/m\/zz['`] undefined\s*\(Font\)\s+using [`']OT1\/cmr\/m\/n['`] instead on input line \d+/.exec(current.log)?.[0];
  assert.ok(fontLog, 'Expected the actual math shape substitution in the native log');
  const mathFonts = run(tools.pdffonts, ['-f', '4', '-l', '4', 'fixture.pdf'], current.cwd).stdout;
  assert.match(mathFonts, /^(?:[A-Z]{6}\+)?CMR10\s/m);
  assert.equal(sha(read(current.cwd, 'fixture.pdf')), expected.pdfSha256);
  const render = { ...expected, state: 'reinspection-required', page: 4,
    clipping: { basis: 'shipped rule exceeds PDF crop box', leftBp, rightBp, cropBox, positionsSha256: sha(positions), boxesSha256: sha(box) },
    mathFont: { nativeWarning: fontLog, pageFontsSha256: sha(mathFonts) }, visualReview: 'open', assistiveTechnology: 'open' };
  assert.equal(bindingsMatch(expected, current.record, current.inspection.binding, render), true);

  assert.deepEqual(final.record.passes, [0, 0]);
  assert.doesNotMatch(final.log, /LaTeX (?:Font )?Warning:/);
  assert.equal(sha(read(root, 'venue-policy.json')), policyPin);
  assert.equal(final.record.inputs['venue-template.tex'], policy.templateSha256);
  const finalPages = partition(final.inspection.pages, 6, false);
  assert.deepEqual(finalPages, { body: [1, 2, 3, 4, 5, 6], references: [7], appendix: [] });
  const finalMargin = margin(tools, final.cwd);
  assert.ok(finalMargin.outsidePinnedBand && finalMargin.xMin < 40);
  const fonts = run(tools.pdffonts, ['fixture.pdf'], final.cwd).stdout;
  const fontRow = /^Courier\s+.+?\s+(yes|no)\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+[ \t]*\r?$/m.exec(fonts);
  const author = /^Author:[ \t]+([^\r\n]+)\r?$/m.exec(final.inspection.info)?.[1].trim();
  assert.equal(fontRow?.[1], 'no', 'Courier must be listed as not embedded');
  assert.equal(author, 'Synthetic Fixture Author');
  assert.equal(sha(read(final.cwd, 'fixture.pdf')), final.record.pdfSha256);
  const findings = [...pageFindings(finalPages),
    ...(policy.allFontsEmbedded && fontRow[1] === 'no' ? ['unembedded-font'] : []),
    ...(!policy.authorMetadataAllowed && author ? ['author-metadata'] : []),
    ...(finalMargin.outsidePinnedBand ? ['wrong-left-margin'] : [])];
  assert.deepEqual(findings, ['body-page-limit', 'unembedded-font', 'author-metadata', 'wrong-left-margin']);

  t.diagnostic(JSON.stringify({ versions, builds: [prior, slidePrior, current, slideCurrent, final].map(c => c.record),
    draft: { status: 'blocked', policySha256: policyPin, ...current.inspection.binding, pages: draftPages,
      evidence: current.inspection.evidence, blockers: draftBlockers, render },
    venue: { status: 'blocked', policySha256: policyPin, templateSha256: policy.templateSha256,
      ...final.inspection.binding, pages: finalPages, margin: finalMargin, evidence: final.inspection.evidence,
      author, unembeddedFont: 'Courier', fontsSha256: sha(fonts), findings } }));
});
