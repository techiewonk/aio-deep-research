import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const serialize = record => `${JSON.stringify(record, null, 2)}\n`;
const setup = { id: 'setup', title: 'We tested the paper guide', body: ['The boxes were empty.'],
  notes: { seconds: 75, cue: 'Explain the setup and show the paper guide.' } };
const synthesis = { id: 'synthesis', title: 'The guide held on empty boxes', body: [
  'Both labels stayed in place.', 'We started with the left box.', 'We then checked the right box.',
  'The labels were square.', 'The card was plain.', 'The marks were blue.', 'The lids were closed.',
  'The room was quiet.', 'The table was dry.', 'The boxes were not shipped.', 'Full boxes are still untested.',
], notes: { seconds: 285, cue: 'Repeat the setup details, then recap both outcomes and the limit.' } };
const timing = [
  { slotSeconds: 240, slides: [setup, synthesis] },
  { slotSeconds: 240, slides: [setup, { ...synthesis, body: [synthesis.body[0], synthesis.body.at(-1)],
    notes: { seconds: 165, cue: 'Give the outcome and state the limit once.' } }] },
].map(serialize);
const timingPins = ['f9a00e4bac2e29b83db68d9003f1ae20a90716b1c0316e41025a0bcc8d7138d8',
  '5854d1a7d1bfe8224059354f53253b669814c722976dadf5a5bfd3e07bdcaefb'];
const equationTitle = 'Each term contributes to the total';
const openFrame = '\\typeout{FRAME BEGIN equation}';
const closeFrame = '\\typeout{FRAME END equation}';
const width = 400, height = 225;
const tex = body => String.raw`\documentclass{article}
\pdfpagewidth=400bp
\pdfpageheight=225bp
\pdfinfoomitdate=1
\pdftrailerid{}
\setlength{\oddsidemargin}{-42bp}
\setlength{\topmargin}{-48bp}
\setlength{\headheight}{0pt}
\setlength{\headsep}{0pt}
\setlength{\textwidth}{340bp}
\setlength{\textheight}{179bp}
\setlength{\parindent}{0pt}
\pagestyle{empty}
\begin{document}
${body}
\end{document}
`;
const title = value => String.raw`{\Large ${value}\par}\vskip 18bp`;
const expanded = Array.from({ length: 40 }, (_, i) => `a_{${i + 1}}`).join('+');
const equationLine = numerator => String.raw`\(\displaystyle R=\frac{${numerator}}{2}\)\par`;
const equations = [expanded, String.raw`\sum_{i=1}^{40} a_i`].map(numerator => tex([
  title('We add the readings'), 'The next frame gives the calculation.', '\\newpage',
  openFrame, title(equationTitle), equationLine(numerator), closeFrame,
].join('\n')));
const equationPins = ['f8b63e9b78a6cb057447b978c28d49ea05eaff135b9cf72a9bc877fd48d926de',
  '1efe321e75739f3e2815975b333d17c4d580727c13009a168b2b30539b705410'];

function requirePin(bytes, pin) {
  assert.equal(sha(bytes), pin, 'reviewed bytes changed');
  return bytes;
}

function reviewedPlan(bytes, pin) {
  const { slotSeconds, slides } = JSON.parse(requirePin(bytes, pin));
  assert.deepEqual(slides.map(slide => slide.id), ['setup', 'synthesis']);
  assert.ok(slides.every(({ notes }) => Number.isSafeInteger(notes.seconds) && notes.seconds > 0));
  const plannedSeconds = slides.reduce((sum, { notes }) => sum + notes.seconds, 0);
  const dense = slides.filter(slide => slide.body.length > 5).map(slide => slide.id);
  return { slides, plannedSeconds, slotSeconds, overBy: Math.max(0, plannedSeconds - slotSeconds), dense };
}

function reopenEquation(bytes, pin) {
  const lines = requirePin(bytes, pin).toString().split('\n');
  const first = lines.indexOf(openFrame), last = lines.indexOf(closeFrame);
  assert.ok(first > lines.indexOf('\\newpage') && lines.indexOf('\\newpage') >= 0);
  assert.equal(lines.filter(line => line === '\\newpage').length, 1);
  assert.equal(lines.filter(line => line === openFrame || line === closeFrame).length, 2);
  assert.equal(last, first + 3);
  assert.equal(lines[first + 1], title(equationTitle));
  assert.match(lines[first + 2], /^\\\(\\displaystyle R=\\frac\{/);
  return { slideId: 'equation', page: 2, title: equationTitle, equationLine: first + 3, equation: lines[first + 2] };
}

test('fixed revisions independently identify timing and editable equation cases', () => {
  assert.deepEqual([...timing.map(sha), ...equations.map(sha)], [...timingPins, ...equationPins]);
  for (const [i, plannedSeconds, overBy, dense] of [[0, 360, 120, ['synthesis']], [1, 240, 0, []]]) {
    const { slides, ...report } = reviewedPlan(timing[i], timingPins[i]);
    assert.deepEqual(report, { plannedSeconds, slotSeconds: 240, overBy, dense });
    assert.equal(slides[1].notes.seconds, i === 0 ? 285 : 165);
  }
  assert.throws(() => reviewedPlan(timing[1], timingPins[0]), /reviewed bytes changed/);
  assert.equal(reopenEquation(equations[0], equationPins[0]).equation, equationLine(expanded));
  assert.equal(reopenEquation(equations[1], equationPins[1]).equation, equationLine(String.raw`\sum_{i=1}^{40} a_i`));
  assert.throws(() => reopenEquation(equations[1], equationPins[0]), /reviewed bytes changed/);
});

const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFTOTEXT: pdftotext, AIO_TEST_PDFTOPPM: pdftoppm,
  AIO_TEST_SCRATCH: scratch } = process.env;
// No tool discovery, arbitrary TeX input, shell, installer, or package downloads.
function localRender(t, tools) {
  assert.ok(isAbsolute(scratch) && statSync(scratch).isDirectory(), 'select an absolute scratch directory');
  for (const bin of [latex, ...tools]) {
    assert.ok(isAbsolute(bin) && statSync(bin).isFile(), 'select an absolute path to a trusted preinstalled tool');
  }
  const cwd = mkdtempSync(join(scratch, 'deck-overflow-timing-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  function run(bin, args, input) {
    const r = spawnSync(bin, args, { cwd, input, timeout: 20_000, maxBuffer: 2 * 1024 * 1024,
      shell: false, windowsHide: true });
    assert.ifError(r.error);
    assert.equal(r.status, 0, `${r.stderr}\n${r.stdout.subarray(0, 6000)}`);
    return r;
  }
  const version = (bin, flag) => {
    const { stdout, stderr } = run(bin, [flag]);
    return Buffer.concat([stdout, stderr]).toString().trim().split(/\r?\n/)[0];
  };
  const engine = version(latex, '--version');
  assert.match(engine, /pdfTeX.*(?:MiKTeX|TeX Live)/i);
  const flags = /MiKTeX/i.test(engine) ? ['--disable-installer', '--disable-write18'] :
    ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  t.diagnostic(JSON.stringify({ tools: [engine, ...tools.map(bin => version(bin, '-v'))] }));
  const boundedRead = (name, limit) => {
    const file = join(cwd, name);
    assert.ok(statSync(file).size <= limit, `${name} exceeds fixed fixture bound`);
    return readFileSync(file);
  };
  const build = (name, source, pin) => {
    writeFileSync(join(cwd, `${name}.tex`), requirePin(source, pin), { flag: 'wx' });
    run(latex, [...flags, '-halt-on-error', '-interaction=nonstopmode', `${name}.tex`]);
    return { pdf: boundedRead(`${name}.pdf`, 128 * 1024), log: boundedRead(`${name}.log`, 64 * 1024),
      editable: boundedRead(`${name}.tex`, 4096) };
  };
  const textPages = pdf => {
    const pages = run(pdftotext, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf).stdout.toString().split('\f');
    assert.equal(pages.pop(), '');
    return pages.map(page => page.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
  };
  const equationInk = (name, pdf) => {
    run(pdftoppm, ['-f', '2', '-l', '2', '-singlefile', '-r', '72', '-', name], pdf);
    const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
    const raster = boundedRead(`${name}.ppm`, header.length + width * height * 3);
    assert.ok(raster.subarray(0, header.length).equals(header));
    assert.equal(raster.length, header.length + width * height * 3);
    let rightmostInkX = -1, rightEdgeInkPixels = 0, longestToEdge = 0;
    // Exclude the title; measure the equation against the physical page boundary.
    for (let y = 43; y < 170; y++) {
      let streak = 0;
      for (let x = 0; x < width; x++) {
        const ink = raster[header.length + 3 * (y * width + x)] < 128;
        streak = ink ? streak + 1 : 0;
        if (!ink) continue;
        rightmostInkX = Math.max(rightmostInkX, x);
        if (x === width - 1) {
          rightEdgeInkPixels++;
          longestToEdge = Math.max(longestToEdge, streak);
        }
      }
    }
    return { sha256: sha(raster), dpi: 72, width, height, rightmostInkX, rightEdgeInkPixels, longestToEdge };
  };
  return { build, textPages, equationInk };
}

const timingTex = slides => tex(slides.map(slide => [title(slide.title),
  ...slide.body.map(line => `${line}\\par`)].join('\n')).join('\n\\newpage\n'));
const timingTexPins = ['c55aa2e8c3a302eb3b02bf170a8288e776040b52768991288a43c0e141324fe4',
  'c8efb2dc88ec6e8057d29b4ad3083f615682eb093cb090f67661a36284b81a11'];

test('fixed timing case: the pinned shortened synthesis is present on the same rendered page', {
  skip: !(scratch && latex && pdftotext) && 'not-tested: opt in with scratch, pdfLaTeX and pdftotext',
}, t => {
  const { build, textPages } = localRender(t, [pdftotext]);
  const sources = timing.map((bytes, i) => reviewedPlan(bytes, timingPins[i]));
  assert.deepEqual(sources.map(({ slides }) => sha(timingTex(slides))), timingTexPins);
  for (const [i, source] of sources.entries()) {
    const name = i === 0 ? 'timing-before' : 'timing-after';
    const result = build(name, timingTex(source.slides), timingTexPins[i]);
    const pages = textPages(result.pdf);
    assert.deepEqual(pages, source.slides.map(({ title, body }) => [title, ...body]));
    assert.equal(pages[1].length - 1, i === 0 ? 11 : 2);
    for (const { notes } of source.slides) assert.ok(!pages.flat().includes(notes.cue));
    t.diagnostic(JSON.stringify({ name, slideId: 'synthesis', page: 2, sourceSha256: timingPins[i],
      texSha256: timingTexPins[i], pdfSha256: sha(result.pdf), plannedSeconds: source.plannedSeconds,
      slotSeconds: source.slotSeconds, overBy: source.overBy, dense: source.dense, renderedBodyLines: pages[1].length - 1 }));
  }
});

test('fixed equation case: retain the real warning and page-edge clipping, reopen source, then rerender the correction', {
  skip: !(scratch && latex && pdftotext && pdftoppm) && 'not-tested: opt in with scratch, pdfLaTeX, pdftotext and pdftoppm',
}, t => {
  const { build, textPages, equationInk } = localRender(t, [pdftotext, pdftoppm]);
  for (const [i, source] of equations.entries()) {
    const name = i === 0 ? 'equation-before' : 'equation-after';
    const result = build(name, source, equationPins[i]);
    const log = result.log.toString();
    const block = /FRAME BEGIN equation\r?\n([\s\S]*?)FRAME END equation/.exec(log);
    assert.ok(block, 'compiler must enter and exit the identified source frame');
    const warnings = [...log.matchAll(/^Overfull \\hbox \(([\d.]+)pt too wide\) in paragraph at lines? (\d+)(?:--(\d+))?.*$/gm)];
    assert.equal(warnings.length, i === 0 ? 1 : 0, log);
    assert.equal((log.match(/^Overfull \\[hv]box/gm) ?? []).length, warnings.length);
    const pages = textPages(result.pdf);
    assert.equal(pages.length, 2);
    assert.equal(pages[0][0], 'We add the readings');
    assert.equal(pages[1][0], equationTitle);
    const raster = equationInk(name, result.pdf);
    const frame = reopenEquation(result.editable, equationPins[i]);
    if (i === 0) {
      const [warning, excess, first, last = first] = warnings[0];
      assert.ok(block[1].includes(warning), 'warning must lie inside the same named frame');
      assert.ok(+first <= frame.equationLine && frame.equationLine <= +last);
      assert.ok(+excess > 31, 'warning must exceed the 30 bp right margin');
      assert.equal(raster.rightmostInkX, width - 1);
      assert.ok(raster.longestToEdge >= 100, 'fraction-bar ink is cut by the physical page edge');
    } else {
      assert.ok(raster.rightmostInkX >= 50 && raster.rightmostInkX < width - 30, 'corrected equation must render inside margins');
      assert.equal(raster.rightEdgeInkPixels, 0);
    }
    t.diagnostic(JSON.stringify({ name, slideId: frame.slideId, page: frame.page, title: frame.title,
      equationLine: frame.equationLine, sourceSha256: equationPins[i], pdfSha256: sha(result.pdf),
      logSha256: sha(result.log), warning: warnings[0]?.[0].trimEnd() ?? null, raster }));
  }
});
