import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { reconcileTeachingProof } from '../../skills/research-proof-review/scripts/check-teaching-proof-reconciliation.mjs';

const keys = { pdf: 'e308ea0ca05a', paired: 'ea593b34ae50' };
const vars = { latex: 'AIO_TEST_PDFLATEX', text: 'AIO_TEST_PDFTOTEXT', raster: 'AIO_TEST_PDFTOPPM',
  chrome: 'AIO_TRUSTED_CHROMIUM', scratch: 'AIO_TEST_SCRATCH' };
const tools = { latex: /^pdflatex(?:\.exe)?$/i, text: /^pdftotext(?:\.exe)?$/i, raster: /^pdftoppm(?:\.exe)?$/i,
  chrome: /^(?:chrome|chromium|chrome-headless-shell|headless_shell|msedge)(?:\.exe)?$/i };
const missing = ['latex', 'text', 'raster', 'scratch'].map(key => vars[key]).filter(name => !process.env[name]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const local = value => isAbsolute(value) && (process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(value) : !value.startsWith('//'));
const manual = { visualInspection: 'not-run', assistiveTechnology: 'not-run' };
const caption = 'Figure 1: Synthetic square marker';
const positions = [1, 2, 3, 4, 5];
const slideId = n => `slide-${n}`;

function selected(key) {
  const value = process.env[vars[key]];
  assert.ok(value && local(value), `Select a trusted local absolute path via ${vars[key]}`);
  const real = realpathSync(value);
  assert.ok(local(real));
  if (key === 'scratch') {
    assert.ok(statSync(real).isDirectory());
    return real;
  }
  assert.ok(statSync(real).isFile());
  assert.match(basename(value), tools[key]);
  if (process.platform === 'win32') {
    assert.match(value, /\.exe$/i);
    assert.match(real, /\.exe$/i);
  }
  return value;
}

function run(exe, cwd, argv, input) {
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'SystemDrive', 'USERPROFILE', 'APPDATA',
    'LOCALAPPDATA', 'PROGRAMDATA', 'HOME', 'LANG'].filter(key => process.env[key] !== undefined)
    .map(key => [key, process.env[key]]));
  Object.assign(env, { PATH: dirname(exe), TMP: cwd, TEMP: cwd, TMPDIR: cwd, LC_ALL: 'C' });
  const result = spawnSync(exe, argv, { cwd, env, input, shell: false, windowsHide: true,
    timeout: 25_000, maxBuffer: 2 << 20 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, Buffer.concat([result.stderr, result.stdout]).subarray(0, 2400).toString());
  return result.stdout;
}

function bounded(path, limit = 1 << 20) {
  const stat = statSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit, `Unexpected size for ${basename(path)}`);
  return readFileSync(path);
}

// Direct shipouts put the source-suspect control and the off-edge equation on the same
// physical baseline. The same fraction (3 bp rule) and trailing token are used in both.
const tex = String.raw`\documentclass{article}
\paperwidth=400bp \paperheight=225bp
\hfuzz=0pt \overfullrule=0pt
\def\equationfixture{\(\displaystyle x = {\hbox to 64bp{\hfil Y\hfil}\above 3bp Z}\;\hbox{\texttt{RIGHTEND}}\)}
\def\slide#1#2{\shipout\vbox to 225bp{\kern24bp\hbox{\kern24bp Slide #1}\kern32bp\hbox{#2}\vfil}}
\begin{document}
\pdfpagewidth=400bp \pdfpageheight=225bp
\hoffset=0bp \voffset=0bp \pdfhorigin=0bp \pdfvorigin=0bp
\slide{1}{\kern24bp Synthetic teaching proof}
\typeout{BEGIN SOURCE CONCERN SLIDE 2}
\setbox0=\hbox to 0pt{\kern235bp\equationfixture}
\typeout{END SOURCE CONCERN SLIDE 2}
\slide{2}{\box0}
\slide{3}{\kern24bp\rule{12bp}{12bp}\quad Figure 1: Synthetic square marker}
\slide{4}{\kern24bp Ordinary comparison slide}
\slide{5}{\kern348bp\equationfixture}
\end{document}
`;

// Deliberately no scripts, external references, or runtime injection. The print media uses
// the same content geometry as the screen; only heading text/section boundaries differ by slide.
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Synthetic teaching proof</title><style>
@page { size: 400pt 225pt; margin: 0 } body { margin: 0; background: white; color: black; font: 12pt serif }
section { box-sizing: border-box; width: 390pt; height: 210pt; padding: 24pt; break-inside: avoid }
section + section { break-before: page } h2 { margin: 0 0 26pt; font: inherit }
.equation, figure { margin: 0 } .fraction { display: inline-grid; text-align: center; width: 64pt; vertical-align: middle }
.fraction b { border-bottom: 3pt solid; font-weight: normal }
</style></head><body><main>${positions.map(n => `<section id="${slideId(n)}"><h2>Slide ${n}</h2>${
  n === 2 || n === 5 ? '<p class="equation">x = <span class="fraction"><b>Y</b><span>Z</span></span> <code>RIGHTEND</code></p>' :
    n === 3 ? '<figure><svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Synthetic square marker"><rect width="16" height="16" fill="black"></rect></svg></figure>' :
      `<p>${n === 1 ? 'Synthetic teaching proof' : 'Ordinary comparison slide'}</p>`}</section>`).join('\n')}</main></body></html>`;

function pdfPages(exe, root, pdf) {
  const stdout = run(exe, root, ['-layout', '-enc', 'UTF-8', '-eol', 'unix', '-', '-'], pdf);
  const pages = stdout.toString('utf8').split('\f');
  assert.equal(pages.pop(), '', 'Expected native physical page separators');
  assert.deepEqual(pages.map(page => page.trim().split('\n')[0].trim()), positions.map(n => `Slide ${n}`));
  return { pages, textSha256: sha(stdout) };
}

function fractionRule(exe, root, pdf, page, browserPrint = false) {
  const pgm = run(exe, root, ['-f', String(page), '-l', String(page), '-singlefile', '-gray', '-r', '72', '-'], pdf);
  const header = /^P5\n(\d{3}) (\d{3})\n255\n/.exec(pgm.subarray(0, 32).toString('latin1'));
  assert.ok(header, 'Expected a binary 8-bit grayscale raster');
  const [, w, h] = header;
  const width = Number(w), height = Number(h), offset = header[0].length;
  if (browserPrint) {
    assert.ok(Math.abs(width - 400) <= 1 && Math.abs(height - 225) <= 1, 'Unexpected browser print page size');
  } else {
    assert.deepEqual([width, height], [400, 225]);
  }
  assert.equal(pgm.length, offset + width * height);
  // Below the title, find the longest dark horizontal run (the fraction rule).
  let best = { y: -1, start: -1, end: -1, width: 0 };
  for (let y = 52; y < 120; y++) {
    let start = 0;
    for (let x = 0; x <= width; x++) {
      if (x < width && pgm[offset + y * width + x] < 128) continue;
      if (x - start > best.width) best = { y, start, end: x - 1, width: x - start };
      start = x + 1;
    }
  }
  return { ...best, page, atRightEdge: best.end === width - 1, rasterSha256: sha(pgm) };
}

function captureHtml(chrome, root, src, flags) {
  const profile = mkdtempSync(join(root, 'browser-profile-'));
  return run(chrome, root, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only', '--disable-breakpad', '--no-pings',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${profile}`, '--force-device-scale-factor=1', '--window-size=800,1600',
    ...flags, pathToFileURL(src).href,
  ]);
}

function reviewRecord(format, bytes, rows) {
  const sha256 = sha(bytes);
  return { format, bytes, sha256, inspection: 'declared-inspection', inspectionSha256: sha256, rows };
}
const expectedInventory = positions.map(n => ({ slideId: slideId(n), uncertainty: null, notesRequired: false, captionRequired: n === 3 }));
const row = (n, fields) => ({ slideId: slideId(n), uncertainty: null, notes: 'unchecked', caption: 'unchecked',
  sourceConcern: false, overflow: 'unchecked', ...fields });

// Both keys share one fixture and one acceptance test. Selecting the PDF tools alone
// does not cover the paired criterion; diagnostics explicitly preserve that distinction.
test(`${keys.paired} and ${keys.pdf}: locate native proof clipping and format-only caption loss`, {
  skip: missing.length ? `not-run (select ${missing.join(', ')})` : false, timeout: 145_000,
}, t => {
  const root = mkdtempSync(join(selected('scratch'), 'observed-proof-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 }));
  const latex = selected('latex'), text = selected('text'), raster = selected('raster');
  const source = join(root, 'slides.tex');
  const pdfFile = join(root, 'slides.pdf');
  writeFileSync(source, tex, { flag: 'wx' });
  const version = run(latex, root, ['--version']).toString().split(/\r?\n/)[0];
  assert.match(version, /pdfTeX/i);
  assert.match(version, /MiKTeX|TeX Live/i);
  const flags = /MiKTeX/i.test(version) ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line'] :
    ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  run(latex, root, [...flags, '-interaction=nonstopmode', '-halt-on-error', 'slides.tex']);
  const log = bounded(join(root, 'slides.log'), 128 << 10);
  const warning = /BEGIN SOURCE CONCERN SLIDE 2\s+([\s\S]*?)END SOURCE CONCERN SLIDE 2/.exec(log.toString());
  assert.match(warning?.[1] ?? '', /^Overfull \\hbox \([\d.]+pt too wide\)/m);
  const pdf = bounded(pdfFile);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const pdfRev = sha(pdf);
  const pdfText = pdfPages(text, root, pdf);
  assert.match(pdfText.pages[1], /RIGHTEND/);
  assert.ok(pdfText.pages[2].includes(caption));
  const pdfRules = positions.map(n => fractionRule(raster, root, pdf, n));
  const control = pdfRules[1], clipped = pdfRules[4];
  assert.ok(control.width >= 62 && control.width <= 65 && control.end < 350, JSON.stringify(control));
  assert.ok(clipped.width >= 12 && clipped.width < control.width, JSON.stringify(clipped));
  assert.ok(Math.abs(clipped.y - control.y) <= 1 && Math.abs(clipped.start - control.start - 113) <= 1,
    'The truncated raster run must be the translated fraction rule, not unrelated edge ink');
  assert.deepEqual(pdfRules.filter(rule => rule.atRightEdge).map(rule => rule.page), [5]);
  const location = { slideId: slideId(clipped.page), page: clipped.page, region: 'right edge, fraction rule',
    x: clipped.end, y: clipped.y, pdfSha256: pdfRev };
  const pdfRows = pdfRules.map(({ page, atRightEdge }) => row(page, { sourceConcern: page === 2 && Boolean(warning),
    overflow: atRightEdge ? 'clipped-equation' : 'clear',
    caption: page === 3 && pdfText.pages[2].includes(caption) ? 'present' : 'unchecked' }));
  assert.deepEqual(pdfRows.filter(r => r.overflow !== 'clear').map(r => r.slideId), ['slide-5']);
  assert.equal(pdfRows.find(r => r.sourceConcern)?.overflow, 'clear');
  assert.equal(sha(bounded(source)), sha(tex), 'Review must not edit the source');
  assert.equal(sha(bounded(pdfFile)), pdfRev, 'Review must not edit the PDF revision');
  t.diagnostic(JSON.stringify({ criterion: keys.pdf, texSha256: sha(tex), pdfSha256: pdfRev, logSha256: sha(log),
    ...manual, textSha256: pdfText.textSha256, location, control, rasterPages: pdfRules }));

  if (!process.env[vars.chrome]) {
    t.diagnostic(JSON.stringify({ criterion: keys.paired, state: 'open', htmlInspection: 'not-run',
      reason: `select ${vars.chrome}`, ...manual }));
    return;
  }
  const chrome = selected('chrome');
  const htmlFile = join(root, 'slides.html');
  const pngFile = join(root, 'browser-screen.png');
  const printedFile = join(root, 'browser-print.pdf');
  const htmlBytes = Buffer.from(html);
  writeFileSync(htmlFile, htmlBytes, { flag: 'wx' });
  const dom = captureHtml(chrome, root, htmlFile, ['--dump-dom', `--screenshot=${pngFile}`]);
  const png = bounded(pngFile);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [800, 1600]);
  const sections = [...dom.toString().matchAll(/<section id="(slide-[1-5])">([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.map(match => match[1]), positions.map(slideId));
  const figure = sections[2][2];
  assert.match(figure, /<figure><svg\b[^>]*\baria-label="Synthetic square marker"[^>]*><rect\b/);
  assert.doesNotMatch(figure, /<figcaption\b|Figure 1: Synthetic square marker/i);
  captureHtml(chrome, root, htmlFile, ['--no-pdf-header-footer', '--print-to-pdf-no-header', `--print-to-pdf=${printedFile}`]);
  const printed = bounded(printedFile);
  assert.equal(printed.subarray(0, 5).toString(), '%PDF-');
  const printedText = pdfPages(text, root, printed);
  assert.deepEqual(printedText.pages.flatMap((page, i) => /RIGHTEND/.test(page) ? [i + 1] : []), [2, 5]);
  assert.ok(printedText.pages.every(page => !page.includes(caption)));
  const printedRules = [2, 5].map(n => fractionRule(raster, root, printed, n, true));
  assert.ok(printedRules.every(rule => rule.width >= 62 && rule.width <= 66 && !rule.atRightEdge), JSON.stringify(printedRules));
  const htmlRows = sections.map(([, , contents], i) => row(i + 1, {
    caption: i === 2 ? (/<figcaption\b/i.test(contents) ? 'present' : 'missing') : 'unchecked',
    overflow: printedRules.find(rule => rule.page === i + 1)?.atRightEdge ? 'clipped-equation' : 'clear',
  }));
  const htmlRev = sha(htmlBytes);
  const checked = reconcileTeachingProof(expectedInventory, [reviewRecord('pdf', pdf, pdfRows), reviewRecord('html', htmlBytes, htmlRows)]);
  assert.equal(checked.basis, 'declared-records-only', 'Reconciler is not a source of native observation');
  assert.deepEqual(checked.revisions.flatMap(revision => revision.findings), [
    { format: 'pdf', sha256: pdfRev, slideId: 'slide-2', position: 2, code: 'source-concern-only' },
    { format: 'pdf', sha256: pdfRev, slideId: 'slide-5', position: 5, code: 'clipped-equation' },
    { format: 'html', sha256: htmlRev, slideId: 'slide-3', position: 3, code: 'caption-missing' },
  ]);
  assert.equal(sha(bounded(htmlFile)), htmlRev);
  assert.equal(sha(bounded(pdfFile)), pdfRev);
  assert.equal(sha(bounded(source)), sha(tex));
  t.diagnostic(JSON.stringify({ criterion: keys.paired, pdfInspection: 'native-text-and-raster',
    htmlInspection: 'native-dom-screen-capture-and-print', ...manual,
    pdfSha256: pdfRev, htmlSha256: htmlRev, domSha256: sha(dom), screenSha256: sha(png),
    browserPrintSha256: sha(printed), browserPrintTextSha256: printedText.textSha256, browserPrintRules: printedRules,
    findings: checked.revisions.flatMap(revision => revision.findings) }));
});
