import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const { AIO_TEST_PDFLATEX: latex, AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: text,
  AIO_TEST_PDFTOPPM: ppm, AIO_TEST_SCRATCH: scratch = tmpdir(), AIO_TEST_DECK_KEEP: keep } = process.env;
const shared = [{ id: 'setup', seconds: 80, title: 'Why test a paper guide?',
  body: ['A paper guide helps place a label.', 'We tried it on two empty boxes.'] }];
const wide = { id: 'result', seconds: 230, title: 'The labels stayed in place', body: [
  'Both labels stayed in place.', 'The two boxes were empty.', 'Each box used a paper guide.',
  'We checked the left box first.', 'We checked the right box next.', 'The card was plain white.',
  'The marks were blue.', 'The guide was made of paper.', 'We used the same room.', 'The table was dry.',
  'The box lids were closed.', 'The labels were square.', 'Nothing was stacked.', 'No box was shipped.',
] };
const close = { id: 'next', seconds: 170, title: 'What should we check next?',
  body: ['Next check: Try the guide on a full box.', 'We have not tested boxes in transit.'] };
const seed = { targetSeconds: 360, slides: [...shared, wide, close] };
const revision = { targetSeconds: 360, slides: [shared[0],
  { ...wide, seconds: 175, body: [wide.body[0], 'We have only tried empty boxes.'] },
  { ...close, seconds: 105 }] };
const serialize = outline => `${JSON.stringify(outline, null, 2)}\n`;
const seedPin = 'f5891fee2f8179bf9ff32dd11c6fe1dfbc7999f6fca12f576256de7806b84092';
const revisionPin = '1ef134fdc86db9772fbac6405301c0dbb6c61a885f048961afb101002a43c7b6';
const privateMarker = 'PRIVATE SYNTHETIC NOTE 83';
const width = 720, height = 405;
const slot = 360;
const total = outline => outline.slides.reduce((sum, slide) => sum + slide.seconds, 0);

function timed(outline, pin) {
  assert.equal(sha(serialize(outline)), pin, 'stale editable outline');
  assert.equal(outline.targetSeconds, slot);
  assert.deepEqual(outline.slides.map(slide => slide.id), ['setup', 'result', 'next']);
  assert.ok(outline.slides.every(slide => Number.isSafeInteger(slide.seconds) && slide.seconds > 0));
  const seconds = total(outline);
  return { seconds, overBy: Math.max(0, seconds - slot) };
}

function deckTex(slides) {
  // Only runs on small, original, plain-text fixtures; no other input or external files.
  const pages = slides.map(slide => {
    assert.ok([slide.title, ...slide.body].every(value => /^[A-Za-z ?.:-]{1,60}$/.test(value)));
    const dense = slide.body.length > 5;
    return [String.raw`{\fontsize{33}{40}\selectfont ${slide.title}\par}`,
      String.raw`\vskip 26pt`, String.raw`{\fontsize{${dense ? 10 : 25}}{${dense ? 15 : 35}}\selectfont`,
      ...slide.body.map(line => `${line}\\par`), '}'].join('\n');
  }).join('\n\\newpage\n');
  return String.raw`\documentclass{article}
\pdfpagewidth=720bp
\pdfpageheight=405bp
\pdfinfoomitdate=1
\pdftrailerid{}
\setlength{\oddsidemargin}{-12bp}
\setlength{\topmargin}{-20bp}
\setlength{\headheight}{0pt}
\setlength{\headsep}{0pt}
\setlength{\textwidth}{600bp}
\setlength{\textheight}{310bp}
\setlength{\parindent}{0pt}
\pagestyle{empty}
\begin{document}
${pages}
\end{document}
`;
}

function run(bin, args, cwd, input) {
  const r = spawnSync(bin, args, { cwd, input, maxBuffer: 2 * 1024 * 1024, timeout: 20_000,
    windowsHide: true, shell: false });
  assert.ifError(r.error);
  assert.equal(r.status, 0, `${args.join(' ')}\n${r.stderr.toString()}\n${r.stdout.subarray(0, 6000).toString()}`);
  return r;
}

function trustedVersion(bin, flag, cwd) {
  assert.ok(isAbsolute(bin) && statSync(bin).isFile(), 'select an absolute path to a trusted preinstalled tool');
  const r = run(bin, [flag], cwd);
  return Buffer.concat([r.stdout, r.stderr]).toString().trim().split(/\r?\n/)[0];
}

function checkContent(expected, observed, pageCount) {
  const failures = [];
  if (pageCount !== expected.length || observed.length !== expected.length) failures.push('slide-count');
  for (const [i, slide] of expected.entries()) {
    if (!observed[i]) failures.push(`missing:${slide.id}`);
    else if (JSON.stringify(observed[i]) !== JSON.stringify([slide.title, ...slide.body])) failures.push(`content:${slide.id}`);
  }
  return failures;
}

function requirePin(bytes, pin) {
  assert.equal(sha(bytes), pin, 'PDF changed since the selected export');
}

// Poppler bounding boxes and raster ink are independent checks; neither judges comprehension.
function inspectLayout(pdf, scratchDir, page, expected, { name, linesOver, small }) {
  const raw = run(text, ['-f', String(page), '-l', String(page), '-bbox-layout', '-', '-'], scratchDir, pdf).stdout.toString();
  const lines = Array.from(raw.matchAll(/<line\b[^>]*>([\s\S]*?)<\/line>/g), ([, line]) =>
    Array.from(line.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g),
      ([, x0, y0, x1, y1, content]) => ({ x0: +x0, y0: +y0, x1: +x1, y1: +y1, content })));
  assert.deepEqual(lines.map(line => line.map(word => word.content).join(' ')), [expected.title, ...expected.body]);
  const prefix = join(scratchDir, `${name}-p${page}`);
  run(ppm, ['-f', String(page), '-l', String(page), '-singlefile', '-r', '72', '-', prefix], scratchDir, pdf);
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`);
  assert.equal(statSync(`${prefix}.ppm`).size, header.length + width * height * 3);
  const image = readFileSync(`${prefix}.ppm`);
  assert.ok(image.subarray(0, header.length).equals(header), 'fixed 720 x 405 raster');
  for (const { x0, y0, x1, y1 } of lines.flat()) {
    assert.ok(x0 >= 40 && x1 <= width - 40 && y0 >= 30 && y1 <= height - 30, 'word outside safe area');
    let ink = 0;
    for (let y = Math.ceil(y0); y < Math.ceil(y1); y++) {
      for (let x = Math.ceil(x0); x < Math.ceil(x1); x++) {
        if (image[header.length + 3 * (y * width + x)] < 128) ink++;
      }
    }
    assert.ok(ink > 0, 'no raster ink inside extracted word bounds');
  }
  assert.equal(lines.length - 1 > 5, linesOver, 'more than five rendered body lines');
  assert.equal(lines.slice(1).flat().some(({ y0, y1 }) => y1 - y0 < 16), small, 'body bounds below 16 PDF points');
}

test('exact editable timing plans flag 8:00 against 6:00 and accept the 6:00 revision', () => {
  assert.deepEqual(timed(seed, seedPin), { seconds: 480, overBy: 120 });
  assert.deepEqual(timed(revision, revisionPin), { seconds: 360, overBy: 0 });
  assert.throws(() => timed(revision, seedPin), /stale editable outline/);
  assert.throws(() => timed({ ...revision, slides: revision.slides.toReversed() }, revisionPin), /stale editable outline/);
});

test('parity detects a same-count content change, not just dropped pages', () => {
  const expected = revision.slides.map(slide => [slide.title, ...slide.body]);
  assert.deepEqual(checkContent(revision.slides, expected, 3), []);
  assert.deepEqual(checkContent(revision.slides, [expected[0], expected[1], expected[1]], 3), ['content:next']);
  assert.deepEqual(checkContent(revision.slides, expected.slice(0, 2), 2), ['slide-count', 'missing:next']);
});

test('local deck render detects dense result and missing export; revised PDF answers the next-step task', {
  skip: !(latex && info && text && ppm) && 'not-tested: select trusted local pdfLaTeX, pdfinfo, pdftotext and pdftoppm',
}, t => {
  const root = mkdtempSync(join(scratch, 'deck-timing-and-parity-'));
  if (keep === '1') t.diagnostic(`Local proof directory: ${root}`);
  else t.after(() => rmSync(root, { recursive: true, force: true }));
  const engine = trustedVersion(latex, '--version', root);
  const tools = [engine, ...[info, text, ppm].map(bin => trustedVersion(bin, '-v', root))];
  assert.match(engine, /pdfTeX.*(?:MiKTeX|TeX Live)/i);
  const flags = /MiKTeX/i.test(engine) ? ['--disable-installer', '--disable-write18'] :
    ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];

  function build(name, outline, sourcePin, slides) {
    const outlineBytes = serialize(outline);
    assert.equal(sha(outlineBytes), sourcePin);
    writeFileSync(join(root, `${name}.json`), outlineBytes);
    const tex = deckTex(slides);
    assert.doesNotMatch(tex, new RegExp(privateMarker));
    writeFileSync(join(root, `${name}.tex`), tex);
    run(latex, [...flags, '-halt-on-error', '-interaction=nonstopmode', `${name}.tex`], root);
    const path = join(root, `${name}.pdf`);
    assert.ok(statSync(path).size <= 256 * 1024);
    const pdf = readFileSync(path);
    const pdfPin = sha(pdf);
    requirePin(pdf, pdfPin);
    const metadata = run(info, ['-'], root, pdf).stdout.toString();
    const pageCount = Number(/^Pages:\s+(\d+)\s*$/m.exec(metadata)?.[1]);
    assert.ok(pageCount >= 1 && pageCount <= 3);
    const extracted = run(text, ['-layout', '-enc', 'UTF-8', '-', '-'], root, pdf).stdout.toString();
    assert.doesNotMatch(extracted, new RegExp(privateMarker));
    const pageTexts = extracted.split('\f');
    if (pageTexts.at(-1) === '') pageTexts.pop();
    const pages = pageTexts.map(page => page.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
    t.diagnostic(JSON.stringify({ name, sourcePin, texPin: sha(tex), pdfPin, pageCount }));
    return { pdf, pdfPin, pageCount, pages, path };
  }

  writeFileSync(join(root, 'notes.private.txt'), `${privateMarker}\n`);
  assert.match(readFileSync(join(root, 'notes.private.txt'), 'utf8'), new RegExp(privateMarker));
  const draft = build('dense-draft', seed, seedPin, seed.slides);
  const missing = build('missing-export', seed, seedPin, seed.slides.slice(0, 2));
  const revised = build('revision', revision, revisionPin, revision.slides);
  assert.equal(draft.pageCount, 3);
  assert.deepEqual(checkContent(seed.slides, draft.pages, draft.pageCount), []);
  assert.equal(missing.pageCount, 2);
  assert.deepEqual(checkContent(seed.slides, missing.pages, missing.pageCount), ['slide-count', 'missing:next']);
  inspectLayout(draft.pdf, root, 2, seed.slides[1], { name: 'dense-draft', linesOver: true, small: true });
  assert.equal(revised.pageCount, 3);
  assert.deepEqual(checkContent(revision.slides, revised.pages, revised.pageCount), []);
  for (const [i, slide] of revision.slides.entries()) {
    inspectLayout(revised.pdf, root, i + 1, slide, { name: 'revision', linesOver: false, small: false });
  }
  // Bounded task for a non-specialist: where is the next check, and what should be tried?
  assert.deepEqual(revised.pages.flatMap((lines, i) => lines.filter(line => line.startsWith('Next check:'))
    .map(line => [i + 1, line])), [[3, 'Next check: Try the guide on a full box.']]);
  assert.deepEqual(timed(revision, revisionPin), { seconds: 360, overBy: 0 });
  assert.throws(() => requirePin(missing.pdf, revised.pdfPin), /PDF changed/);
  assert.throws(() => requirePin(Buffer.concat([revised.pdf, Buffer.from(' ')]), revised.pdfPin), /PDF changed/);
  for (const result of [draft, missing, revised]) requirePin(readFileSync(result.path), result.pdfPin);
  t.diagnostic(JSON.stringify({ tools, rasterDpi: 72, readability: 'bounded rendered layout and next-step lookup, not a reader study' }));
});
