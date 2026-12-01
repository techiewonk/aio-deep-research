import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, parse } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sources = {
  a: 'A\nAlpha\n4\n', aEdit: 'A\nAmber\n7\n',
  b: 'B\nBravo\n5\n', bEdit: 'B\nDelta\n8\n',
};
const pins = {
  a: '6b5ffa3769c6a73eb1791f0872518c86ea204cbf484f6f45af1fa3e7643fa68e',
  aEdit: 'cd8bbe10fbc47fa18c17f3c0ef413c617c419bb8690c48485a5039a6d0385fd6',
  b: '3c5712c40fc0615d693124d5d96f8a6543f56223a398aad1d0be5468f15e4652',
  bEdit: '8903abbb5d727741d8c217d89ef95710e0469d900cf1c8ed64c50ccc5ff2683b',
};
const panels = ['a', 'b'];
const variants = {
  held: { inputs: ['a', 'b'], labels: ['Panel A Alpha 4', 'Panel B Bravo 5'] },
  aChanged: { inputs: ['aEdit', 'b'], labels: ['Panel A Amber 7', 'Panel B Bravo 5'] },
  bChanged: { inputs: ['a', 'bEdit'], labels: ['Panel A Alpha 4', 'Panel B Delta 8'] },
};
const toolNames = ['pdflatex', 'pdfinfo', 'pdftotext', 'pdftoppm'];
const selection = Object.fromEntries(toolNames.map(name => [name, `AIO_TEST_${name.toUpperCase()}`]));
const missing = [...Object.values(selection), 'AIO_TEST_SCRATCH'].filter(name => !process.env[name]);

function localPath(value) {
  assert.ok(isAbsolute(value) && !/^[\\/]{2}/.test(value) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(value)), 'select a fully qualified local path');
  const resolved = realpathSync(value);
  assert.ok(!/^[\\/]{2}/.test(resolved), 'selected path resolves outside local volumes');
  return resolved;
}

// Native input consists only of the fixed ASCII scene and local files generated below.
function page(width, height, objects) {
  return String.raw`\documentclass{article}
\pdfpagewidth=${width}bp
\pdfpageheight=${height}bp
\pdfhorigin=0bp
\pdfvorigin=0bp
\pdfcompresslevel=0
\pdfobjcompresslevel=0
\pdfinfoomitdate=1
\pdftrailerid{}
\setlength{\unitlength}{1bp}
\begin{document}
\shipout\hbox{\begin{picture}(${width},${height})(0,0)
${objects}
\end{picture}}
\end{document}
`;
}
const at = (x, y, item) => String.raw`\put(${x},${y}){${item}}`;
const nativeInclude = file => String.raw`\pdfximage{${file}}\pdfrefximage\pdflastximage`;
const figureInclude = String.raw`\input{figure-include.tex}`;

function decodePng(bytes, width, height) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR');
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height]);
  const channels = { 0: 1, 2: 3 }[bytes[25]];
  assert.ok(channels, 'expected native grayscale or RGB PNG');
  assert.deepEqual([bytes[24], bytes[26], bytes[27], bytes[28]], [8, 0, 0, 0]);
  const blocks = [];
  let ended = false;
  for (let i = 8; i < bytes.length;) {
    assert.ok(i + 12 <= bytes.length);
    const size = bytes.readUInt32BE(i);
    const type = bytes.toString('ascii', i + 4, i + 8);
    assert.ok(i + 12 + size <= bytes.length);
    if (type === 'IDAT') blocks.push(bytes.subarray(i + 8, i + 8 + size));
    i += size + 12;
    if (type === 'IEND') {
      assert.equal(size, 0);
      assert.equal(i, bytes.length);
      ended = true;
      break;
    }
  }
  assert.ok(ended && blocks.length);
  const stride = width * channels;
  const size = height * (stride + 1);
  const scanlines = inflateSync(Buffer.concat(blocks), { maxOutputLength: size });
  assert.equal(scanlines.length, size);
  const samples = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = scanlines[y * (stride + 1)];
    assert.ok(filter <= 4);
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= channels ? samples[i - channels] : 0;
      const b = y ? samples[i - stride] : 0;
      const c = y && x >= channels ? samples[i - stride - channels] : 0;
      const [da, db, dc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const predictor = [0, a, b, (a + b) >> 1, da <= db && da <= dc ? a : db <= dc ? b : c][filter];
      samples[i] = (scanlines[y * (stride + 1) + x + 1] + predictor) & 255;
    }
  }
  assert.ok(samples.some(value => value < 128) && samples.some(value => value > 245));
  return { width, height, channels, samples };
}

function ink(image, [left, top, right, bottom]) {
  assert.ok(left >= 0 && top >= 0 && left < right && top < bottom && right <= image.width && bottom <= image.height);
  let count = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    if (image.samples[(y * image.width + x) * image.channels] < 128) count++;
  }
  return count;
}

function observedWords(xml) {
  return [...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g)]
    .map(([, x, y, r, b, word]) => ({ word, box: [+x, +y, +r, +b] }));
}
function assertWordInk({ raster }, words) {
  for (const { word, box } of words) {
    assert.ok(ink(raster, box.map((value, i) => i < 2 ? Math.floor(value) : Math.ceil(value))) > 0,
      `native PNG has no ink for PDF word ${word}`);
  }
}
const wordStrings = words => words.map(({ word }) => word);

function readHeld(out, expected) {
  return Object.fromEntries(panels.map(id => {
    const bytes = readFileSync(join(out, `${id}.ledger`));
    assert.equal(sha(bytes), expected[id], `stale source: ${id.toUpperCase()}`);
    const match = /^([AB])\n([A-Z][a-z]{4})\n([0-9])\n$/.exec(bytes.toString('utf8'));
    assert.ok(match && match[1] === id.toUpperCase());
    return [id, `Panel ${match[1]} ${match[2]} ${match[3]}`];
  }));
}

function staleReview(previous, current) {
  return [...panels, 'composite'].filter(key =>
    JSON.stringify(previous[key]) !== JSON.stringify(current[key]));
}

const write = (dir, file, bytes) => writeFileSync(join(dir, file), bytes, { flag: 'wx' });
const readOutput = (dir, file) => {
  const path = join(dir, file);
  const size = statSync(path).size;
  assert.ok(size > 0 && size <= 2 * 1024 * 1024);
  return readFileSync(path);
};

test('local panel-width and poster preflight: pinned two-row native build, review invalidation and isolated print defects', {
  skip: missing.length ? `not tested: select trusted local native paths and disposable scratch via ${missing.join(', ')}` : false,
}, t => {
  const bins = Object.fromEntries(toolNames.map(name => {
    const input = process.env[selection[name]];
    assert.match(basename(input), new RegExp(`^${name}(?:\\.exe)?$`, 'i'));
    const exe = localPath(input);
    assert.ok(statSync(exe).isFile());
    return [name, exe];
  }));
  const scratch = localPath(process.env.AIO_TEST_SCRATCH);
  assert.ok(scratch !== parse(scratch).root && statSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'panel-width-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...(process.platform === 'win32' ? Object.fromEntries(['SystemRoot', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'PROGRAMDATA']
      .filter(name => process.env[name]).map(name => [name, process.env[name]])) : {}),
    TEMP: root, TMP: root, TMPDIR: root, LC_ALL: 'C',
  };
  function run(name, argv, cwd) {
    const result = spawnSync(bins[name], argv, {
      cwd, env, stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true, timeout: 20_000, maxBuffer: 2 * 1024 * 1024,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, `${name} ${argv.join(' ')}\n${result.stderr.subarray(0, 2000)}\n${result.stdout.subarray(0, 3000)}`);
    return result;
  }
  const versions = Object.fromEntries(toolNames.map(name => {
    const result = run(name, [name === 'pdflatex' ? '--version' : '-v'], root);
    return [name, `${result.stdout}\n${result.stderr}`.trim().split(/\r?\n/)[0]];
  }));
  assert.match(versions.pdflatex, /pdfTeX.*(?:MiKTeX|TeX Live)|(?:MiKTeX|TeX Live).*pdfTeX/i);
  for (const name of toolNames.slice(1)) assert.match(versions[name], new RegExp(`^${name} version `));
  const texFlags = /MiKTeX/i.test(versions.pdflatex)
    ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];

  function compile(dir, name, tex) {
    write(dir, `${name}.tex`, tex);
    run('pdflatex', [...texFlags, '-halt-on-error', '-interaction=nonstopmode', `${name}.tex`], dir);
    const pdf = readOutput(dir, `${name}.pdf`);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    return pdf;
  }
  function inspect(dir, name, pdf) {
    const file = `${name}.pdf`;
    const info = run('pdfinfo', ['-f', '1', '-l', '1', '-box', file], dir).stdout.toString();
    assert.match(info, /^Pages:\s+1\s*$/m);
    const size = /^(?:Page\s+\d+\s+)?MediaBox:\s+(-?[\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$/m.exec(info);
    assert.ok(size, 'native PDF MediaBox');
    const media = size.slice(1).map(Number);
    assert.ok(media[0] === 0 && media[1] === 0 && media.slice(2).every(n => Number.isInteger(n) && n > 0 && n <= 400));
    const xml = run('pdftotext', ['-f', '1', '-l', '1', '-enc', 'UTF-8', '-bbox-layout', file, '-'], dir).stdout.toString();
    run('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', '-aa', 'no', '-aaVector', 'no', '-singlefile', '-png', file, name], dir);
    const png = readOutput(dir, `${name}.png`);
    const raster = decodePng(png, media[2], media[3]);
    assert.equal(sha(readOutput(dir, file)), sha(pdf), 'PDF unchanged during inspection');
    return { media, words: observedWords(xml), raster, pngSha256: sha(png), pdfSha256: sha(pdf) };
  }

  function build(dir, expected) {
    const labels = readHeld(dir, expected); // gate before creating anything besides the staged sources
    const panelFiles = Object.fromEntries(panels.map(id => [id, compile(dir, `panel-${id}`, page(288, 72,
      [at(24, 37, labels[id]), at(24, 10, String.raw`\rule{240bp}{3bp}`)].join('\n')))]));
    const pdf = compile(dir, 'figure', page(288, 144,
      [at(0, 72, nativeInclude('panel-a.pdf')), at(0, 0, nativeInclude('panel-b.pdf'))].join('\n')));
    assert.match(pdf.toString('latin1'), /\/Subtype\s*\/Form\b/, 'local vector PDF includes are PDF forms');
    for (const bytes of [pdf, ...Object.values(panelFiles)]) assert.doesNotMatch(bytes.toString('latin1'), /\/Subtype\s*\/Image\b/);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4in" height="2in" viewBox="0 0 288 144">\n${panels.map((id, i) =>
      `<g id="${id}" transform="translate(0 ${72 * i})"><text x="24" y="35">${labels[id]}</text><rect x="24" y="59" width="240" height="3"/></g>`).join('\n')}\n</svg>\n`;
    write(dir, 'figure.svg', svg);
    write(dir, 'figure-include.tex', `${nativeInclude('figure.pdf')}%\n`);
    const proof = inspect(dir, 'figure', pdf);
    assert.deepEqual(proof.media, [0, 0, 288, 144]);
    const vector = readOutput(dir, 'figure.svg').toString();
    assert.match(vector, /width="4in" height="2in" viewBox="0 0 288 144"/);
    const svgRows = Array.from(vector.matchAll(/<text x="24" y="35">([^<]+)<\/text>/g), match => match[1]);
    assert.deepEqual(svgRows, Object.values(labels));
    assert.deepEqual(wordStrings(proof.words), svgRows.flatMap(row => row.split(' ')));
    assertWordInk(proof, proof.words);
    for (const y of [60, 132]) {
      assert.ok(ink(proof.raster, [24, y, 264, y + 1]) >= 238, '240 bp row marker');
      assert.equal(ink(proof.raster, [20, y, 23, y + 1]), 0);
      assert.equal(ink(proof.raster, [265, y, 269, y + 1]), 0);
    }
    const rowDigests = panels.map((_, i) => {
      const rowSize = 72 * proof.raster.width * proof.raster.channels;
      return sha(proof.raster.samples.subarray(i * rowSize, (i + 1) * rowSize));
    });
    return { proof, lineage: {
      ...Object.fromEntries(panels.map((id, i) => [id, { source: expected[id], panelPdf: sha(panelFiles[id]), rowRaster: rowDigests[i] }])),
      composite: { sources: expected, pdf: proof.pdfSha256, png: proof.pngSha256, svg: sha(vector),
        include: sha(readOutput(dir, 'figure-include.tex')) },
    } };
  }

  const approvedSources = { a: pins.a, b: pins.b };
  const builds = {};
  for (const [key, variant] of Object.entries(variants)) {
    const dir = join(root, key);
    mkdirSync(dir);
    panels.forEach((id, i) => write(dir, `${id}.ledger`, sources[variant.inputs[i]]));
    if (key !== 'held') {
      assert.throws(() => build(dir, approvedSources), new RegExp(`stale source: ${key[0].toUpperCase()}`));
      for (const file of ['panel-a.pdf', 'panel-b.pdf', 'figure.pdf', 'figure.svg', 'figure.png', 'figure-include.tex']) {
        assert.ok(!existsSync(join(dir, file)), 'old source pins must block export');
      }
    }
    const expected = Object.fromEntries(panels.map((id, i) => [id, pins[variant.inputs[i]]]));
    builds[key] = build(dir, expected);
    assert.deepEqual(wordStrings(builds[key].proof.words), variant.labels.flatMap(row => row.split(' ')));
  }
  // Model a completed QA record from actual fixture bytes only, not a human review.
  const qa = builds.held.lineage;
  assert.deepEqual(staleReview(qa, builds.held.lineage), []);
  for (const [key, changed, unchanged] of [['aChanged', 'a', 'b'], ['bChanged', 'b', 'a']]) {
    const { lineage } = builds[key];
    assert.deepEqual(staleReview(qa, lineage), [changed, 'composite']);
    assert.deepEqual(lineage[unchanged], qa[unchanged]);
    assert.notEqual(lineage[changed].rowRaster, qa[changed].rowRaster);
    for (const format of ['pdf', 'svg', 'png']) assert.notEqual(lineage.composite[format], qa.composite[format]);
  }

  // One local include consumes the held composite on a print sheet. A clip can leave the
  // source/TeX and extracted PDF text intact, so test the isolated caption with raster ink.
  const dir = join(root, 'held');
  const paper = [0, 0, 360, 288];
  const wanted = ['Source', 'Retained'];
  const prefix = [34, 232, 91, 250], suffix = [152, 232, 221, 250];
  function printSheet(name, width, clip) {
    const drawClip = clip ? at(0, 0, String.raw`\pdfliteral page {q 0 0 120 288 re W n}`) : '';
    const endClip = clip ? at(0, 0, String.raw`\pdfliteral page {Q}`) : '';
    return compile(dir, name, page(width, 288, [at(36, 72, figureInclude), drawClip,
      at(36, 42, 'Source'), at(156, 42, 'Retained'), endClip].join('\n')));
  }
  function preflight(name, pdf) {
    const proof = inspect(dir, name, pdf);
    const panelWords = proof.words.filter(({ box }) => box[1] < 220);
    assert.deepEqual(wordStrings(panelWords), wordStrings(builds.held.proof.words));
    for (const [i, { box }] of panelWords.entries()) {
      const original = builds.held.proof.words[i].box;
      assert.ok(box.every((v, j) => Math.abs(v - original[j] - (j % 2 ? 72 : 36)) < 0.1), 'included PDF at natural size');
    }
    assertWordInk(proof, panelWords);
    const captionWords = wordStrings(proof.words.filter(({ box }) => box[1] >= 220));
    assert.ok(ink(proof.raster, prefix) > 10, 'caption prefix at the intended placement');
    const blockers = [];
    if (proof.media.some((v, i) => v !== paper[i])) blockers.push('wrong-media-box');
    if (captionWords.join(' ') !== wanted.join(' ') || ink(proof.raster, suffix) === 0) blockers.push('clipped-caption');
    return { blockers, proof };
  }
  const printFindings = {};
  for (const [name, width, clip, expected] of [
    ['wrong-paper', 354, false, ['wrong-media-box']],
    ['clipped', 360, true, ['clipped-caption']],
    ['both', 354, true, ['wrong-media-box', 'clipped-caption']],
    ['corrected', 360, false, []],
  ]) {
    const printable = printSheet(name, width, clip);
    const { blockers, proof } = preflight(name, printable);
    assert.deepEqual(proof.media, [0, 0, width, 288]);
    assert.deepEqual(blockers, expected);
    assert.equal(ink(proof.raster, suffix) === 0, clip, 'caption suffix must be tested in the raster');
    printFindings[name] = { blockers, mediaBox: proof.media, printable: proof.pdfSha256, raster: proof.pngSha256 };
    if (blockers.length) {
      assert.ok(!existsSync(join(dir, 'corrected-receipt.json')), 'rejected print cannot issue a receipt');
      continue;
    }
    const receipt = { sourceAsset: sha(readOutput(dir, 'figure.pdf')), sourceRevisions: readHeldPins(dir),
      printable: proof.pdfSha256, raster: proof.pngSha256, mediaBox: proof.media };
    write(dir, 'corrected-receipt.json', `${JSON.stringify(receipt)}\n`);
    const loaded = JSON.parse(readOutput(dir, 'corrected-receipt.json').toString());
    assert.equal(loaded.sourceAsset, qa.composite.pdf);
    assert.deepEqual(loaded.sourceRevisions, approvedSources);
    assert.equal(loaded.printable, sha(readOutput(dir, 'corrected.pdf')));
    assert.equal(loaded.raster, sha(readOutput(dir, 'corrected.png')));
    assert.deepEqual(loaded.mediaBox, paper);
    assert.notEqual(loaded.printable, printFindings.both.printable);
    assert.notEqual(loaded.sourceAsset, builds.bChanged.lineage.composite.pdf);
  }
  t.diagnostic(JSON.stringify({ versions, composition: Object.fromEntries(Object.entries(builds).map(([name, build]) =>
    [name, build.lineage])), printFindings }));
});

function readHeldPins(dir) {
  return Object.fromEntries(panels.map(id => [id, sha(readOutput(dir, `${id}.ledger`))]));
}
