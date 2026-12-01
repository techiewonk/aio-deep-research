import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, parse } from 'node:path';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { posterExportRechecks } from '../../skills/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.mjs';
import { posterPlacementFindings } from '../../skills/research-figure-planning/scripts/check-figure-composition-and-poster-placement.mjs';

const tools = ['pdflatex', 'pdftotext', 'pdfinfo', 'pdffonts', 'pdfimages', 'pdftoppm'];
const vars = Object.fromEntries(tools.map(name => [name, `AIO_TEST_${name.toUpperCase()}`]));
const missing = [...Object.values(vars), 'AIO_TEST_SCRATCH'].filter(key => !process.env[key]);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const localAbsolute = path => isAbsolute(path) && !/^[\\/]{2}/.test(path) &&
  (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path));
function local(path, directory = false) {
  assert.ok(localAbsolute(path), 'Select a trusted absolute local path');
  const resolved = realpathSync(path);
  assert.ok(localAbsolute(resolved), 'Selected path must resolve to a local absolute path');
  assert.ok(directory ? statSync(resolved).isDirectory() && resolved !== parse(resolved).root : statSync(resolved).isFile());
  return resolved;
}

const read = (dir, name) => {
  const path = join(dir, name);
  const size = statSync(path).size;
  assert.ok(size > 0 && size <= 8 * 1024 * 1024, `Unexpected size: ${name}`);
  return readFileSync(path);
};
const write = (dir, name, bytes) => writeFileSync(join(dir, name), bytes, { flag: 'wx' });
const mm = value => +(value * 72 / 25.4).toFixed(4);
const A0 = [841, 1189].map(mm), A1 = [594, 841].map(mm), IN36_48 = [36 * 72, 48 * 72];
const evidence = Buffer.from('E7\n4 of 10\nConclusion Observed in sample\n');
const [evidenceId, count, approved] = evidence.toString('ascii').trimEnd().split('\n');
const evidenceLine = `Evidence ${evidenceId} ${count}`;
const stronger = 'Conclusion Proven in all cases';
const panelStart = String.raw`\put(300,`;
const panelMoved = String.raw`\put(100,`;
const marker = '% editable result panel\n';
const at = (x, y, item) => String.raw`\put(${x},${y}){${item}}`;
const literal = value => String.raw`\pdfliteral page {${value}}`;
const image = (name, w, h) => String.raw`\pdfximage width ${w}bp height ${h}bp {${name}}\pdfrefximage\pdflastximage`;

// This renderer only receives the fixed scene below and generated local PNGs.
function sheet([w, h], [tw, th], contents) {
  return String.raw`\documentclass{article}
\pdfpagewidth=${w}bp
\pdfpageheight=${h}bp
\pdfhorigin=0bp
\pdfvorigin=0bp
\pdfcompresslevel=6
\pdfobjcompresslevel=0
\pdfinfoomitdate=1
\pdftrailerid{}
\pdfpageattr{/TrimBox [0 0 ${tw} ${th}] /CropBox [0 0 ${tw} ${th}]}
\setlength{\unitlength}{1bp}
\font\posterroman=cmr10 at 20bp
\font\postertype=cmtt10 at 20bp
\begin{document}
\shipout\hbox{\begin{picture}(${w},${h})(0,0)
${contents}
\end{picture}}
\end{document}
`;
}
function source({ paper = A0, wrongTrim = false, clipCredit = false, substitute = false,
  lowDpi = false, outside = false, overflow = false, clipPanel = false, overclaim = false } = {}) {
  const [w, h] = paper;
  const tw = wrongTrim ? mm(830) : w;
  const fromTop = y => +(h - y).toFixed(4);
  const rule = String.raw`\pdfliteral direct {0.55 g}\rule{180bp}{44bp}\pdfliteral direct {0 g}`;
  const objects = [
    `% Evidence SHA-256: ${sha(evidence)}`,
    at(80, fromTop(80), 'Synthetic Poster'),
    at(80, fromTop(150), overflow ? 'Methods Synthetic Extended Extended' : 'Methods Synthetic'),
    clipPanel ? at(0, 0, literal(`q 0 0 375 ${h} re W n`)) : '',
    marker + at(300, fromTop(360), rule),
    clipPanel ? at(0, 0, literal('Q')) : '',
    at(outside ? +(w - 100).toFixed(4) : 120, fromTop(344), 'Caption'),
    at(550, fromTop(360), image('sample.png', lowDpi ? 72 : 21.6, lowDpi ? 72 : 21.6)),
    clipCredit ? at(0, 0, literal(`q 0 0 180 ${h} re W n`)) : '',
    at(80, fromTop(440), substitute ? String.raw`{\postertype Credit}` : 'Credit'),
    at(205, fromTop(440), substitute ? String.raw`{\postertype Synthetic}` : 'Synthetic'),
    clipCredit ? at(0, 0, literal('Q')) : '',
    at(80, fromTop(520), evidenceLine),
    at(80, fromTop(555), overclaim ? stronger : approved),
  ].join('\n');
  return Buffer.from(sheet(paper, [tw, h], `{\\posterroman\n${objects}\n}`));
}

function png(width, height, pixels) {
  assert.equal(pixels.length, width * height);
  function chunk(type, data) {
    const bytes = Buffer.alloc(data.length + 8);
    bytes.write(type, 0, 'ascii');
    data.copy(bytes, 4);
    let crc = 0xffffffff;
    for (const byte of bytes.subarray(0, bytes.length - 4)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    bytes.writeUInt32BE(~crc >>> 0, bytes.length - 4);
    const n = Buffer.alloc(4);
    n.writeUInt32BE(data.length);
    return Buffer.concat([n, bytes]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  const scanlines = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(scanlines, y * (width + 1) + 1, y * width, (y + 1) * width);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
}
const sample = png(90, 90, Buffer.from(Array.from({ length: 90 * 90 }, (_, i) => i % 90 < 45 ? 0 : 220)));

function pgm(bytes) {
  const header = /^P5\s+(\d+)\s+(\d+)\s+255\r?\n/.exec(bytes.subarray(0, 64).toString('ascii'));
  assert.ok(header, 'Expected an 8-bit grayscale raster');
  const [width, height] = header.slice(1).map(Number);
  const data = bytes.subarray(header[0].length);
  assert.equal(data.length, width * height);
  return { width, height, data };
}
function ink({ width, height, data }, box) {
  const [l, t, r, b] = box.map(n => Math.floor(n / 2)); // Physical PDF points at 36 dpi.
  assert.ok(l >= 0 && t >= 0 && r <= width && b <= height && l < r && t < b);
  let total = 0;
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) total += Number(data[y * width + x] < 210);
  return total;
}
const near = (actual, expected, label) => {
  assert.equal(actual.length, expected.length, label);
  assert.ok(actual.every((n, i) => Math.abs(n - expected[i]) <= 0.03), `${label}: ${actual} vs ${expected}`);
};
const overlap = ([l, t, r, b], [x, y, u, v]) => l < u && x < r && t < v && y < b;
function textWords(xml) {
  return [...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g)]
    .map(([, x, y, r, b, text]) => ({ text, box: [x, y, r, b].map(Number) }));
}

// One acceptance, all five packet criteria S-b455fa35b900189c. No test under an implicit PATH lookup.
test('native observed poster fit: source, physical PDF, panel edit, and independent flattened-master gate', {
  skip: missing.length ? `Native poster-fit observations open: select ${missing.join(', ')}` : false,
  timeout: 270_000,
}, t => {
  const exe = Object.fromEntries(tools.map(tool => {
    const choice = process.env[vars[tool]];
    assert.match(basename(choice), new RegExp(`^${tool}(?:\\.exe)?$`, 'i'));
    return [tool, local(choice)];
  }));
  const root = mkdtempSync(join(local(process.env.AIO_TEST_SCRATCH, true), 'poster-fit-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const env = {
    ...(process.platform === 'win32' ? Object.fromEntries(['SystemRoot', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'PROGRAMDATA']
      .filter(name => process.env[name]).map(name => [name, process.env[name]])) : {}),
    TMP: root, TEMP: root, TMPDIR: root, LC_ALL: 'C',
  };
  function run(tool, args, cwd = root) {
    const result = spawnSync(exe[tool], args, { cwd, env, shell: false, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 12_000, maxBuffer: 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, `${tool}: ${result.stderr.subarray(0, 1000)}\n${result.stdout.subarray(0, 1500)}`);
    return result;
  }
  const versions = Object.fromEntries(tools.map(tool => {
    const { stdout, stderr } = run(tool, [tool === 'pdflatex' ? '--version' : '-v']);
    return [tool, `${stdout}\n${stderr}`.trim().split(/\r?\n/)[0]];
  }));
  assert.match(versions.pdflatex, /pdfTeX.*(?:MiKTeX|TeX Live)/i);
  for (const tool of tools.slice(1)) assert.match(versions[tool], new RegExp(`^${tool} version `));
  const texFlags = /MiKTeX/i.test(versions.pdflatex)
    ? ['--disable-installer', '--disable-write18', '--dont-parse-first-line']
    : ['-no-shell-escape', '-no-parse-first-line', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];

  write(root, 'evidence.txt', evidence);
  write(root, 'sample.png', sample);
  function stage(id, master, assets = { 'sample.png': read(root, 'sample.png') }) {
    const dir = join(root, id);
    mkdirSync(dir);
    write(dir, 'poster.tex', master);
    for (const [name, bytes] of Object.entries(assets)) write(dir, name, bytes);
    return dir;
  }
  function compile(dir) {
    const master = read(dir, 'poster.tex');
    run('pdflatex', [...texFlags, '-halt-on-error', '-interaction=nonstopmode', 'poster.tex'], dir);
    const pdf = read(dir, 'poster.pdf');
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.equal(sha(read(dir, 'poster.tex')), sha(master));
    return { master, pdf };
  }
  function inspect(dir, { master, pdf }, render = true) {
    const get = (tool, flags) => run(tool, flags, dir).stdout.toString('utf8');
    const info = get('pdfinfo', ['-box', 'poster.pdf']);
    assert.match(info, /^Pages:\s+1\s*$/m);
    const box = name => {
      const found = new RegExp(`^(?:Page\\s+1\\s+)?${name}:([^\\r\\n]+)$`, 'm').exec(info);
      assert.ok(found, `Missing ${name}`);
      return found[1].trim().split(/\s+/).map(Number);
    };
    const trim = box('TrimBox');
    near(box('CropBox'), trim, 'Raster uses delivered trim');
    assert.deepEqual(trim.slice(0, 2), [0, 0]);
    const text = get('pdftotext', ['-cropbox', '-enc', 'UTF-8', '-bbox-layout', 'poster.pdf', '-']);
    if (render) assert.match(text, /<page\b/);
    const fonts = get('pdffonts', ['poster.pdf']).trimEnd().split(/\r?\n/).slice(2).map(line => {
      const cols = line.trim().split(/\s+/);
      return { name: cols[0].replace(/^[A-Z]{6}\+/, ''), embedded: cols.at(-5) === 'yes' };
    });
    const images = get('pdfimages', ['-list', 'poster.pdf']).trimEnd().split(/\r?\n/).slice(2).map(line => {
      const cols = line.trim().split(/\s+/);
      assert.equal(cols[2], 'image');
      return { page: Number(cols[0]), pixels: cols.slice(3, 5).map(Number), ppi: cols.slice(12, 14).map(Number) };
    });
    let bytes, raster;
    if (render) {
      run('pdftoppm', ['-cropbox', '-f', '1', '-l', '1', '-r', '36', '-aa', 'no', '-aaVector', 'no', '-gray', '-singlefile', 'poster.pdf', 'proof'], dir);
      bytes = read(dir, 'proof.pgm');
      raster = pgm(bytes);
      assert.ok([raster.width, raster.height].every((n, i) => Math.abs(n - Math.ceil(trim[i + 2] / 2)) <= 1));
    }
    assert.equal(sha(read(dir, 'poster.pdf')), sha(pdf));
    assert.equal(sha(read(dir, 'poster.tex')), sha(master));
    return { media: box('MediaBox'), trim, words: textWords(text), fonts, images, raster,
      sourceSha256: sha(master), exportSha256: sha(pdf), ...(bytes && { rasterSha256: sha(bytes) }) };
  }

  const observed = {};
  function check(id, dir, pair, spec, expectedMedia, expectedTrim, expected, moved = false) {
    const p = inspect(dir, pair);
    near(p.media, [0, 0, ...expectedMedia], `${id} MediaBox`);
    near(p.trim, [0, 0, ...expectedTrim], `${id} TrimBox`);
    assert.equal(sha(read(root, 'evidence.txt')), sha(evidence));
    assert.equal(sha(read(dir, 'sample.png')), sha(sample));
    assert.ok(pair.master.includes(Buffer.from(`% Evidence SHA-256: ${sha(evidence)}`)));
    const row = (min, max) => p.words.filter(({ box }) => box[1] >= min && box[3] <= max)
      .sort((a, b) => a.box[0] - b.box[0]);
    const wording = words => words.map(({ text }) => text).join(' ');
    assert.equal(wording(row(490, 530)), evidenceLine);
    const conclusionWords = row(530, 565);
    const conclusion = wording(conclusionWords);
    assert.ok([approved, stronger].includes(conclusion), `Missing observed conclusion: ${conclusion}`);
    const [l, top, r, b] = [Math.min(...conclusionWords.map(({ box }) => box[0])),
      Math.min(...conclusionWords.map(({ box }) => box[1])), Math.max(...conclusionWords.map(({ box }) => box[2])),
      Math.max(...conclusionWords.map(({ box }) => box[3]))];
    const toMm = n => n * 25.4 / 72;
    const claim = posterPlacementFindings({ trimMm: p.trim.slice(2).map(toMm), content: [
      { id: 'conclusion', box: [l, top, r - l, b - top].map(toMm), wording: conclusion, claim: evidenceId },
    ], readingOrder: ['conclusion'], claimRegister: { [evidenceId]: approved } });

    const caption = p.words.filter(({ text }) => text === 'Caption');
    assert.equal(caption.length, 1);
    const methods = row(120, 160);
    assert.match(wording(methods), /^Methods Synthetic(?: Extended Extended)?$/);
    const panelX = moved ? 100 : 300;
    const panelTail = ink(p.raster, [panelX + 120, 320, panelX + 170, 330]);
    const xs = [], ys = [];
    for (let x = panelX - 4; x < panelX + 184; x += 2) {
      if (ink(p.raster, [x, 322, x + 2, 324])) xs.push(x);
    }
    for (let y = 310; y < 366; y += 2) {
      if (ink(p.raster, [panelX + 8, y, panelX + 10, y + 2])) ys.push(y);
    }
    const panelBox = [xs[0], ys[0], xs.at(-1) + 2, ys.at(-1) + 2];
    assert.ok(panelBox.every((v, i) => Math.abs(v - [panelX, 316, panelX + (panelTail ? 180 : 75), 360][i]) <= 2),
      `Native panel footprint: ${panelBox}`);
    assert.ok(ink(p.raster, [75, 413, 172, 445]) > 10, 'Measured credit prefix');
    const creditTail = ink(p.raster, [198, 413, 310, 445]);
    assert.equal(p.images.length, 1);
    assert.deepEqual(p.images[0].pixels, [90, 90]);
    assert.equal(p.images[0].page, 1);
    assert.ok(p.fonts.some(font => font.name === 'CMR10'));
    assert.ok(p.fonts.every(font => font.embedded), 'Embedded wrong font is still a substitution');

    const actual = [];
    if (p.trim.slice(2).some((n, i) => Math.abs(n - spec[i]) > 0.03)) actual.push('wrong-trim:page-1');
    if (methods.some(({ box }) => box[2] > 275)) actual.push('overflow:methods');
    if (creditTail === 0) actual.push('clipped:credit');
    if (p.fonts.some(font => font.name !== 'CMR10')) actual.push('font-substitution:credit');
    if (p.images[0].ppi.some(n => n < 150)) actual.push('low-resolution:sample');
    if (overlap(caption[0].box, panelBox)) actual.push('overlap:caption-panel');
    if (caption[0].box[2] > p.trim[2] - 48) actual.push('outside-printable:caption');
    if (panelTail === 0) actual.push('clipped:result-panel');
    actual.push(...claim);
    assert.deepEqual(actual, expected);
    const expectedPpi = expected.includes('low-resolution:sample') ? 90 : 300;
    assert.ok(p.images[0].ppi.every(n => Math.abs(n - expectedPpi) <= 1));
    assert.deepEqual(p.fonts.map(font => font.name).sort(), expected.includes('font-substitution:credit') ? ['CMR10', 'CMTT10'] : ['CMR10']);
    observed[id] = { actual, media: p.media, trim: p.trim, caption: caption[0].box, panel: panelBox,
      methods: methods.map(({ box }) => box), creditTail, panelTail, fonts: p.fonts, images: p.images, conclusion,
      sourceSha256: p.sourceSha256, exportSha256: p.exportSha256, rasterSha256: p.rasterSha256 };
    return p;
  }

  const rows = [
    ['a0-control', {}, A0, A0, A0, []],
    ['a0-methods-trim', { overflow: true, wrongTrim: true }, A0, A0, [mm(830), A0[1]], ['wrong-trim:page-1', 'overflow:methods']],
    ['a0-credit', { clipCredit: true }, A0, A0, A0, ['clipped:credit']],
    ['a0-font', { substitute: true }, A0, A0, A0, ['font-substitution:credit']],
    ['a1-not-a0', { paper: A1, outside: true }, A0, A1, A1, ['wrong-trim:page-1', 'outside-printable:caption']],
    ['a0-claim-panel', { clipPanel: true, overclaim: true }, A0, A0, A0, ['clipped:result-panel', 'unmatched-wording:conclusion']],
    ['in36x48-control', { paper: IN36_48 }, IN36_48, IN36_48, IN36_48, []],
    ['in36x48-preflight', { paper: IN36_48, lowDpi: true, substitute: true }, IN36_48, IN36_48, IN36_48,
      ['font-substitution:credit', 'low-resolution:sample', 'overlap:caption-panel'], true],
  ];
  function movePanel(master) {
    const text = master.toString('ascii');
    assert.equal(text.split(marker + panelStart).length, 2, 'Reopen the exact single editable panel command');
    return Buffer.from(text.replace(marker + panelStart, marker + panelMoved));
  }
  let control, controlProof, controlDir;
  for (const [id, recipe, spec, media, trim, expected, moved] of rows) {
    const master = source(recipe);
    const dir = stage(id, moved ? movePanel(master) : master);
    const pair = compile(dir);
    const proof = check(id, dir, pair, spec, media, trim, expected, moved);
    if (id === 'a0-control') [control, controlProof, controlDir] = [pair, proof, dir];
  }
  const movedMaster = movePanel(read(controlDir, 'poster.tex'));
  const dir = stage('a0-moved', movedMaster);
  const pending = ['panel-overlap', 'physical-size'];
  const stale = posterExportRechecks(control, { master: movedMaster, pdf: control.pdf });
  assert.deepEqual([stale.status, stale.pending], ['new-export-required', pending]);
  const moved = compile(dir);
  const revised = posterExportRechecks(control, moved);
  assert.deepEqual([revised.status, revised.pending], ['rechecks-required', pending]);
  assert.notEqual(revised.baseline.sourceSha256, revised.current.sourceSha256);
  assert.notEqual(revised.baseline.exportSha256, revised.current.exportSha256);
  check('a0-moved', dir, moved, A0, A0, A0, ['overlap:caption-panel'], true);
  assert.deepEqual(revised.current, { sourceSha256: observed['a0-moved'].sourceSha256, exportSha256: observed['a0-moved'].exportSha256 });
  assert.deepEqual(observed['a0-moved'].caption, observed['a0-control'].caption, 'Only the panel moves');

  // Rasterize the same real control, then bake its pixels into a separate PDF master candidate.
  const { width, height, data } = controlProof.raster;
  const flatPixels = png(width, height, data);
  const flatDir = stage('raster-master-build', Buffer.from(sheet(A0, A0, at(0, 0, image('page.png', ...A0)))), { 'page.png': flatPixels });
  const flatPair = compile(flatDir);
  const flat = inspect(flatDir, flatPair, false);
  near(flat.trim, controlProof.trim, 'Flattening preserves trim');
  assert.equal(flat.images.length, 1);
  assert.deepEqual(flat.images[0].pixels, [width, height]);
  assert.deepEqual(flat.images[0].ppi, [36, 36]);
  assert.deepEqual(flat.fonts, []);
  assert.deepEqual(flat.words, []);
  assert.equal(run('pdftotext', ['-layout', 'poster.pdf', '-'], flatDir).stdout.toString('utf8').trim(), '');
  // Scope: eligibility for this fixture's tested edit/rebuild operation, not generic PDF classification.
  function masterGate(candidate) {
    if (candidate.equals(control.master) && revised.status === 'rechecks-required') return 'editable-reopened';
    if (candidate.equals(flatPair.pdf) && flat.words.length === 0 && flat.images.length === 1) return 'image-only-master';
    return 'unknown-master';
  }
  assert.equal(masterGate(control.master), 'editable-reopened');
  assert.equal(masterGate(flatPair.pdf), 'image-only-master');
  const deliveryBlockers = observed['a0-control'].actual;
  assert.deepEqual(deliveryBlockers, []);
  assert.deepEqual([...deliveryBlockers, masterGate(flatPair.pdf)], ['image-only-master']);
  t.diagnostic(JSON.stringify({ versions, observed, evidenceSha256: sha(evidence), sampleSha256: sha(sample),
    rechecks: revised, flattenedMasterSha256: sha(flatPair.pdf), flattenedRasterSha256: sha(flatPixels),
    open: ['PPTX/HTML editability', 'press proof', 'manual/AT/user/rights review'] }));
});
