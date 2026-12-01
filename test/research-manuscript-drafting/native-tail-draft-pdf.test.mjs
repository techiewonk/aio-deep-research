import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { test } from 'node:test';

const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: text,
  AIO_TEST_PDF_SCRATCH: scratch, AIO_NATIVE_TAIL_DRAFT_PDF_BUILD: buildOptIn } = process.env;
const pdfSkip = (!info || !text || !scratch) && 'open: select local PDF tools and disposable scratch';
const buildSkip = buildOptIn !== '1' ? 'open: native build requires separate opt-in'
  : pdfSkip || (!latex && 'open: select a trusted local pdfLaTeX');
const limit = 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const absoluteLocal = path => typeof path === 'string' && (process.platform === 'win32'
  ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//'));

function select(path, name) {
  assert.ok(absoluteLocal(path), `Select a trusted preinstalled ${name} by absolute local path`);
  assert.equal(basename(path).toLowerCase(), process.platform === 'win32' ? `${name}.exe` : name);
  const target = realpathSync(path);
  assert.ok(absoluteLocal(target) && lstatSync(target).isFile());
  assert.ok(process.platform !== 'win32' || /\.exe$/i.test(target));
  // Keep the selected basename for TeX Live's argv[0] dispatch.
  return path;
}

function read(dir, name) {
  const path = join(dir, name);
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit, name);
  const bytes = readFileSync(path);
  assert.equal(bytes.length, stat.size, name);
  return bytes;
}
const put = (dir, name, bytes) => writeFileSync(join(dir, name), bytes, { flag: 'wx' });

function workspace(t) {
  assert.ok(absoluteLocal(scratch), 'Select an existing absolute local AIO_TEST_PDF_SCRATCH');
  const parent = realpathSync(scratch);
  assert.ok(absoluteLocal(parent) && lstatSync(parent).isDirectory());
  const path = mkdtempSync(join(parent, 'aio-native-draft-pdf-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

// Environment allowlist and offline TeX flags follow native-gy-docx-reference.test.mjs.
function run(exe, argv, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(SystemRoot|WINDIR|ProgramData|ProgramFiles|ProgramFiles\(x86\)|LOCALAPPDATA|APPDATA|USERPROFILE|HOME)$/i.test(key)));
  const { error, status, stdout, stderr } = spawnSync(exe, argv, {
    cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8', timeout: 20_000, maxBuffer: limit,
    env: { ...env, PATH: dirname(exe), LANG: 'C', LC_ALL: 'C', TEMP: cwd, TMP: cwd, TMPDIR: cwd,
      MIKTEX_LOG_DIR: cwd, SOURCE_DATE_EPOCH: '946684800',
      MKTEXFMT: '0', MKTEXMF: '0', MKTEXPK: '0', MKTEXTEX: '0', MKTEXTFM: '0' },
  });
  assert.ifError(error);
  assert.equal(status, 0, `${basename(exe)} failed: ${stderr.slice(0, 2048)}\n${stdout.slice(-2048)}`);
  return { stdout, stderr };
}

const pdfTools = () => ({ info: select(info, 'pdfinfo'), text: select(text, 'pdftotext') });
function inspect(dir, tools, name, pin, expectedCount) {
  assert.equal(sha(read(dir, name)), pin, 'PDF bytes must match the selected input pin');
  const metadata = run(tools.info, [name], dir);
  assert.equal(metadata.stderr, '', 'PDF metadata warning leaves observation open');
  const counts = [...metadata.stdout.matchAll(/^Pages:[ \t]+([1-9]\d*)[ \t]*\r?$/gm)];
  assert.deepEqual(counts.map(match => Number(match[1])), [expectedCount]);
  const extraction = run(tools.text, ['-layout', '-enc', 'UTF-8', name, '-'], dir);
  assert.equal(extraction.stderr, '', 'PDF text warning leaves observation open');
  const pages = extraction.stdout.split('\f');
  assert.equal(pages.pop()?.trim(), '');
  assert.equal(pages.length, expectedCount);
  assert.equal(sha(read(dir, name)), pin, 'inspected PDF bytes changed during inspection');
  return pages.map((raw, i) => ({ file: name, pdfSha256: pin, page: i + 1, textSha256: sha(raw),
    lines: raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean) }));
}

// Fixed first-party PDF bytes; ASCII/xref approach from held-pdf-table-layout-replay.test.mjs.
// These are native inspector inputs, never evidence of a TeX build.
function fixturePdf(streams) {
  const ids = streams.map((_, i) => 4 + 2 * i);
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${ids.map(id => `${id} 0 R`).join(' ')}] /Count ${ids.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>'];
  for (const [i, stream] of streams.entries()) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 220] /Resources << /Font << /F1 3 0 R >> >> /Contents ${ids[i] + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  }
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\nstartxref\n${body.length}\n%%EOF\n`, 'ascii');
}
const stamp = (value, y, x = 24) => `BT /F1 10 Tf ${x} ${y} Td (${value}) Tj ET\n`;
const page = (...lines) => lines.map((line, i) => stamp(line, 194 - i * 18)).join('');
const pinInput = (dir, name, bytes) => {
  const pin = sha(bytes);
  put(dir, name, bytes);
  return pin;
};

function bindAdjusted({ lines, ...location }) {
  const [run, header, crude, adjusted, ...extra] = lines;
  assert.equal(run, 'Results: run-v1');
  assert.equal(extra.length, 0);
  assert.match(crude, /^Crude\s+0\.62$/);
  assert.match(adjusted, /^Adjusted\s+0\.28$/);
  if (!/^Model\s+Estimate$/.test(header)) {
    return { ...location, status: 'open', reason: 'adjusted column label not readable in native extraction' };
  }
  return { ...location, status: 'bound', row: 'Adjusted', column: 'Estimate', estimate: adjusted.split(/\s+/)[1] };
}

function field(dir, file, key) {
  const bytes = read(dir, file);
  const lines = bytes.toString('utf8').trimEnd().split('\n');
  const matches = lines.flatMap((line, i) => line.startsWith(`${key}: `)
    ? [{ file, sha256: sha(bytes), line: i + 1, value: line.slice(key.length + 2) }] : []);
  assert.equal(matches.length, 1, `${file}: ${key}`);
  return matches[0];
}

test('methods crosswalk binds an observed adjusted row but leaves a missing column label open', { skip: pdfSkip }, t => {
  const tools = pdfTools();
  const dir = workspace(t);
  const body = stamp('Results: run-v1', 194) + stamp('Model', 174) +
    stamp('Crude', 154) + stamp('0.62', 154, 138) + stamp('Adjusted', 140) + stamp('0.28', 140, 138);
  const pin = pinInput(dir, 'results.pdf', fixturePdf([
    body + stamp('Estimate', 174, 138),
    body + '138 174 46 4 re f\n', // obscured header: no hidden label in the text layer
  ]));
  const [readable, obscured] = inspect(dir, tools, 'results.pdf', pin, 2);
  put(dir, 'protocol.txt', 'Protocol: P2\nRequired run: run-v2\nExclusions: incomplete measurements\n');
  put(dir, 'run.txt', 'Run: run-v1\nApplied exclusions: incomplete measurements\n');
  put(dir, 'draft.txt', 'Assertion: Adjusted estimate 0.28\nExclusions: none stated\n');

  // Original: the crude value is not eligible; page 2 has identical numbers but cannot bind.
  const binding = bindAdjusted(readable);
  const unresolved = bindAdjusted(obscured);
  assert.deepEqual(binding, { file: 'results.pdf', pdfSha256: pin, page: 1, textSha256: readable.textSha256,
    status: 'bound', row: 'Adjusted', column: 'Estimate', estimate: '0.28' });
  assert.equal(field(dir, 'draft.txt', 'Assertion').value, `${binding.row} estimate ${binding.estimate}`);
  assert.deepEqual(unresolved, { file: 'results.pdf', pdfSha256: pin, page: 2, textSha256: obscured.textSha256,
    status: 'open', reason: 'adjusted column label not readable in native extraction' });

  // Consolidated: compare the actual local records, retaining both revisions and line locators.
  const required = field(dir, 'protocol.txt', 'Required run');
  const expectedExclusions = field(dir, 'protocol.txt', 'Exclusions');
  const executed = field(dir, 'run.txt', 'Run');
  const actualExclusions = field(dir, 'run.txt', 'Applied exclusions');
  const stated = field(dir, 'draft.txt', 'Exclusions');
  assert.equal(readable.lines[0], `Results: ${executed.value}`);
  const findings = [
    ...(stated.value !== expectedExclusions.value && actualExclusions.value === expectedExclusions.value
      ? [{ kind: 'omitted-exclusion', protocol: expectedExclusions, run: actualExclusions, draft: stated }] : []),
    ...(required.value !== executed.value ? [{ kind: 'run-version-drift', protocol: required, run: executed }] : []),
  ];
  const expected = (file, line, value) => ({ file, sha256: sha(read(dir, file)), line, value });
  assert.deepEqual(findings, [
    { kind: 'omitted-exclusion', protocol: expected('protocol.txt', 3, 'incomplete measurements'),
      run: expected('run.txt', 2, 'incomplete measurements'), draft: expected('draft.txt', 2, 'none stated') },
    { kind: 'run-version-drift', protocol: expected('protocol.txt', 2, 'run-v2'), run: expected('run.txt', 1, 'run-v1') },
  ]);
  t.diagnostic(JSON.stringify({ binding, unresolved, findings }));
});

function passages(pages) {
  const byAnchor = new Map();
  for (const { lines, ...locator } of pages) {
    if (!lines[0]?.startsWith('Anchor: ')) continue;
    const id = lines[0].slice('Anchor: '.length);
    assert.ok(!byAnchor.has(id), `duplicate anchor ${id}`);
    const [, claim, stats] = lines;
    assert.equal(lines.length, 3);
    const parsed = /^Sign: ([+-])\s+Cite: ([A-Z]+[0-9]+)$/.exec(stats);
    assert.ok(parsed, stats);
    byAnchor.set(id, { locator, claim, sign: parsed[1], citation: parsed[2] });
  }
  return byAnchor;
}

test('native bilingual comparison pairs shifted pages without elevating the translation', { skip: pdfSkip }, t => {
  const tools = pdfTools();
  const dir = workspace(t);
  const a = 'Anchor: NOTES', b = 'Anchor: EFFECT';
  const originalPin = pinInput(dir, 'original.pdf', fixturePdf([
    page(a, 'Counts are described.', 'Sign: +   Cite: NOTE1'),
    page(b, 'The error may decrease.', 'Sign: -   Cite: SRC2'),
  ]));
  const translatedPin = pinInput(dir, 'translation.pdf', fixturePdf([
    page('Nota de portada sin par.'),
    page(a, 'Se describen los conteos.', 'Sign: +   Cite: NOTE1'),
    page(b, 'El error baja con certeza.', 'Sign: +   Cite: SRC3'),
  ]));
  assert.notEqual(originalPin, translatedPin);
  assert.throws(() => inspect(dir, tools, 'translation.pdf', originalPin, 3), /input pin/);
  const sourcePages = inspect(dir, tools, 'original.pdf', originalPin, 2);
  const targetPages = inspect(dir, tools, 'translation.pdf', translatedPin, 3);
  const original = passages(sourcePages);
  const translated = passages(targetPages);
  assert.deepEqual([...translated.keys()], [...original.keys()]);
  const pairs = [...original].map(([id, src]) => [id, src.locator.page, translated.get(id).locator.page]);
  assert.deepEqual(pairs, [['NOTES', 1, 2], ['EFFECT', 2, 3]]);
  assert.deepEqual(targetPages.filter(candidate => !pairs.some(pair => pair[2] === candidate.page)).map(p => p.page), [1]);

  // This is a fixture-specific bilingual assertion, not an automatic translation assessor.
  const src = original.get('EFFECT');
  const dst = translated.get('EFFECT');
  const strength = new Map([['The error may decrease.', 1], ['El error baja con certeza.', 2]]);
  assert.deepEqual([src.claim, dst.claim], ['The error may decrease.', 'El error baja con certeza.']);
  const flags = [
    ...(strength.get(dst.claim) > strength.get(src.claim) ? ['strengthened-claim'] : []),
    ...(src.sign !== dst.sign ? ['changed-sign'] : []),
    ...(src.citation !== dst.citation ? ['changed-citation-key'] : []),
  ];
  assert.deepEqual(flags, ['strengthened-claim', 'changed-sign', 'changed-citation-key']);
  assert.deepEqual([src.sign, dst.sign, src.citation, dst.citation], ['-', '+', 'SRC2', 'SRC3']);
  assert.deepEqual([original.get('NOTES').sign, translated.get('NOTES').sign,
    original.get('NOTES').citation, translated.get('NOTES').citation], ['+', '+', 'NOTE1', 'NOTE1']);
  const comparison = { originalPin, translatedPin, pairs, unmatchedTranslation: [1], disagreement: {
    flags, authoritative: src, translated: dst,
  }, layout: 'unverified', visualReview: 'open', assistiveTechnology: 'open' };
  assert.deepEqual(comparison.disagreement.authoritative.locator,
    { file: 'original.pdf', pdfSha256: originalPin, page: 2, textSha256: sourcePages[1].textSha256 });
  assert.deepEqual(comparison.disagreement.translated.locator,
    { file: 'translation.pdf', pdfSha256: translatedPin, page: 3, textSha256: targetPages[2].textSha256 });
  assert.equal(comparison.layout, 'unverified');
  t.diagnostic(JSON.stringify(comparison));
});

const target = 'aio-draft-venue';
const targetClass = String.raw`\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{aio-draft-venue}[2026/01/01 Synthetic local venue class]
\LoadClass{article}
\AtBeginDocument{\noindent Target venue class active.\par}
`;
const figure = fixturePdf(['0.1 0.1 0.1 rg\n24 26 70 22 re f\n']);
const checklist = Object.freeze({ className: target, classSha256: sha(targetClass),
  figure: 'shelf-figure.pdf', figureSha256: sha(figure), pages: 1 });
const draft = String.raw`\documentclass{legacy-venue}
\usepackage{graphicx}
\begin{document}
\noindent Synthetic shelf model manuscript.\par
\includegraphics[width=30mm]{missing-figure.pdf}\par
\noindent Figure 1: Shelf model illustration.
\end{document}
`;
const repaired = draft.replace('{legacy-venue}', `{${target}}`).replace('{missing-figure.pdf}', `{${checklist.figure}}`);
const classFile = `${target}.cls`;
const assetFiles = new Map([[classFile, Buffer.from(targetClass)], [checklist.figure, figure]]);
const old = fixturePdf([page('Stale output from the legacy venue.')]);

// Narrow static parser for these known fixture shapes, not for arbitrary TeX.
function preflight(main, files) {
  const cls = /^\\documentclass\{([\w-]+)\}$/m.exec(main)?.[1];
  const asset = /^\\includegraphics\[width=30mm\]\{([\w.-]+)\}/m.exec(main)?.[1];
  assert.ok(cls && asset, 'fixture must declare a class and figure');
  const findings = [];
  if (cls !== checklist.className) findings.push({ kind: 'stale-class-include', actual: cls, expected: checklist.className });
  else if (!files.has(classFile) || sha(files.get(classFile)) !== checklist.classSha256) findings.push({ kind: 'unapproved-class' });
  if (!files.has(asset)) findings.push({ kind: 'missing-figure', file: asset });
  else if (asset !== checklist.figure || sha(files.get(asset)) !== checklist.figureSha256) findings.push({ kind: 'unapproved-figure' });
  return { stage: 'static-preflight', sourceSha256: sha(main), findings, build: 'not-run', output: null };
}
const preflightFindings = [
  { kind: 'stale-class-include', actual: 'legacy-venue', expected: target },
  { kind: 'missing-figure', file: 'missing-figure.pdf' },
];

test('static migration preflight detects both blockers and never credits a legacy PDF', () => {
  const withOld = new Map([...assetFiles, ['candidate.pdf', old]]);
  assert.deepEqual(preflight(draft, withOld), { stage: 'static-preflight', sourceSha256: sha(draft),
    findings: preflightFindings, build: 'not-run', output: null });
  assert.deepEqual(preflight(draft.replace('{legacy-venue}', `{${target}}`), withOld).findings, preflightFindings.slice(1));
  assert.deepEqual(preflight(draft.replace('{missing-figure.pdf}', `{${checklist.figure}}`), withOld).findings, preflightFindings.slice(0, 1));
  assert.deepEqual(preflight(repaired, withOld), { stage: 'static-preflight', sourceSha256: sha(repaired),
    findings: [], build: 'not-run', output: null });
  assert.deepEqual(preflight(repaired, new Map([...assetFiles, [classFile, Buffer.from('not approved')]])).findings,
    [{ kind: 'unapproved-class' }]);
});

test('separate opt-in compiles the repaired candidate against the pinned local venue class', { skip: buildSkip }, t => {
  const compiler = select(latex, 'pdflatex');
  const tools = pdfTools();
  const root = workspace(t);
  const legacy = join(root, 'baseline');
  const dir = join(root, 'repaired');
  mkdirSync(legacy);
  mkdirSync(dir);
  put(legacy, 'candidate.pdf', old);
  const before = preflight(draft, assetFiles);
  const after = preflight(repaired, assetFiles);
  assert.deepEqual(before.findings, preflightFindings);
  assert.deepEqual(after.findings, []);
  assert.equal(after.build, 'not-run');
  assert.notEqual(before.sourceSha256, after.sourceSha256);
  for (const [name, bytes] of assetFiles) put(dir, name, bytes);
  put(dir, 'candidate.tex', repaired);
  assert.throws(() => lstatSync(join(dir, 'candidate.pdf')), { code: 'ENOENT' });
  assert.throws(() => lstatSync(join(dir, 'candidate.log')), { code: 'ENOENT' });

  const version = run(compiler, ['--version'], dir).stdout;
  const flags = /MiKTeX/i.test(version)
    ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : /TeX Live/i.test(version)
      ? ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=tex', '-no-mktex=tfm', '-no-mktex=pk']
      : assert.fail('Open: compiler must be known MiKTeX or TeX Live for offline controls');
  run(compiler, [...flags, '-halt-on-error', '-interaction=nonstopmode', '-recorder', 'candidate.tex'], dir);

  const recorder = read(dir, 'candidate.fls').toString('utf8');
  const records = role => recorder.split(/\r?\n/).filter(line => line.startsWith(`${role} `))
    .map(line => relative(dir, resolve(dir, line.slice(role.length + 1))));
  const inputs = records('INPUT');
  assert.ok(inputs.includes('candidate.tex'), 'recorder must name the candidate source');
  assert.ok(inputs.includes(classFile), 'recorder must name the staged class');
  assert.ok(inputs.includes(checklist.figure), 'recorder must name the repaired figure');
  assert.ok(!inputs.some(path => /(?:^|[\\/])legacy-venue\.cls$/i.test(path)));
  const outputs = records('OUTPUT');
  assert.ok(outputs.includes('candidate.pdf') && outputs.includes('candidate.log'));
  assert.ok(outputs.every(path => path && path !== '..' && !path.startsWith('../') && !path.startsWith('..\\') && !isAbsolute(path)));

  const log = read(dir, 'candidate.log');
  assert.match(log.toString('utf8'), /^Document Class: aio-draft-venue\b/m);
  assert.match(log.toString('utf8'), /Output written on candidate\.pdf \(1 page,/);
  const bytes = read(dir, 'candidate.pdf');
  assert.equal(bytes.subarray(0, 5).toString('ascii'), '%PDF-');
  const outputPin = sha(bytes);
  assert.notEqual(outputPin, sha(read(legacy, 'candidate.pdf')), 'legacy output cannot satisfy the live build');
  const [observed] = inspect(dir, tools, 'candidate.pdf', outputPin, checklist.pages);
  const content = observed.lines.join(' ');
  assert.match(content, /Target venue class active\./);
  assert.match(content, /Synthetic shelf model manuscript\./);
  assert.match(content, /Figure 1: Shelf model illustration\./);
  assert.doesNotMatch(content, /Stale output from the legacy venue/);
  assert.equal(sha(read(dir, 'candidate.tex')), after.sourceSha256);
  assert.equal(sha(read(dir, classFile)), checklist.classSha256);
  assert.equal(sha(read(dir, checklist.figure)), checklist.figureSha256);
  t.diagnostic(JSON.stringify({ stage: 'native-build', engine: version.split(/\r?\n/)[0], before, after,
    classFile, classSha256: checklist.classSha256, figureSha256: checklist.figureSha256,
    logFile: 'candidate.log', logSha256: sha(log), output: observed,
    venueReview: 'open', visualReview: 'open', assistiveTechnology: 'open' }));
});
