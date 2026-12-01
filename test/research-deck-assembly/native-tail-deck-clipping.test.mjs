import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const names = ['AIO_TEST_DECK_LINEAGE_CHROMIUM', 'AIO_TEST_PDFTOTEXT', 'AIO_TEST_SCRATCH'];
const missing = names.filter(name => !process.env[name]);
const fixtures = new URL('../../skills/research-deck-assembly/assets/synthetic/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const onLocalDisk = path => process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
function local(value, kind) {
  assert.ok(onLocalDisk(value), `Select a trusted local absolute ${kind} path`);
  const path = realpathSync(value);
  assert.ok(onLocalDisk(path));
  assert.ok(kind === 'scratch' ? statSync(path).isDirectory() : statSync(path).isFile());
  return path;
}

function files(t) {
  const [chrome, pdftotext, scratch] = names.map((key, index) => local(process.env[key], index === 2 ? 'scratch' : 'executable'));
  const root = mkdtempSync(join(scratch, 'deck-clipping-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 }));
  const path = name => join(root, name);
  const read = name => {
    const size = statSync(path(name)).size;
    assert.ok(size > 0 && size <= 4 << 20, `Unexpected size: ${name}`);
    return readFileSync(path(name));
  };
  function run(exe, args) {
    const res = spawnSync(exe, args, {
      cwd: root, shell: false, windowsHide: true, timeout: 20_000, maxBuffer: 2 << 20,
      env: { ...process.env, TMP: root, TEMP: root, TMPDIR: root },
    });
    assert.ifError(res.error);
    assert.equal(res.signal, null);
    assert.equal(res.status, 0, res.stderr?.toString('utf8').slice(0, 2000));
    return res;
  }
  function browser(name, flags, probe = false) {
    const profile = mkdtempSync(path('profile-'));
    const url = pathToFileURL(path(`${name}.html`));
    if (probe) url.searchParams.set('probe', '1');
    return run(chrome, [
      '--headless', '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
      '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only', '--disable-breakpad', '--no-pings',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
      `--user-data-dir=${profile}`, '--force-device-scale-factor=1', '--window-size=800,1200', ...flags, url.href,
    ]);
  }
  function put(name, html) {
    writeFileSync(path(`${name}.html`), html, { flag: 'wx' });
    return sha(read(`${name}.html`));
  }
  function capture(name, html) {
    const sourceSha256 = put(name, html);
    const { stdout } = browser(name, ['--dump-dom', `--screenshot=${path(`${name}.png`)}`], true);
    const capture = decode(stdout).match(/<html\b[^>]*\bdata-probe="([^"]+)"/iu);
    assert.ok(capture, 'Chromium did not return a DOM/layout measurement');
    const png = read(`${name}.png`);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [800, 1200]);
    assert.equal(sha(read(`${name}.html`)), sourceSha256);
    return { sourceSha256, png, pngSha256: sha(png), layout: JSON.parse(decodeURIComponent(capture[1])) };
  }
  function print(name, sourceSha256) {
    assert.equal(sha(read(`${name}.html`)), sourceSha256);
    const target = path(`${name}.pdf`);
    browser(name, ['--no-pdf-header-footer', '--print-to-pdf-no-header', `--print-to-pdf=${target}`]);
    const pdf = read(`${name}.pdf`);
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    const { stdout, stderr } = run(pdftotext, ['-layout', '-enc', 'UTF-8', '-eol', 'unix', target, '-']);
    assert.equal(stderr.length, 0, stderr.toString('utf8'));
    const pages = decode(stdout).split('\f');
    assert.equal(pages.pop().trim(), '', 'Expected pdftotext physical page delimiters');
    assert.ok(pages.every(page => page.trim()), 'Expected text on every physical page');
    assert.equal(sha(read(`${name}.pdf`)), sha(pdf));
    assert.equal(sha(read(`${name}.html`)), sourceSha256);
    return { pdfSha256: sha(pdf), textSha256: sha(stdout), pages };
  }
  return { capture, put, print };
}

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const image = (type, bytes) => `data:image/${type};base64,${bytes.toString('base64')}`;

// Fixed first-party raster glyphs for y=1, not selectable characters or an equation object.
function rasterEquation() {
  const glyphs = [
    ['00000', '10001', '10001', '01111', '00001', '10001', '01110'],
    ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
    ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  ];
  const width = 72, height = 28, stride = width * 3;
  const bmp = Buffer.alloc(54 + stride * height);
  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(width, 18);
  bmp.writeInt32LE(height, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  bmp.writeUInt32LE(stride * height, 34);
  bmp.fill(255, 54);
  for (const [g, rows] of glyphs.entries()) for (const [y, row] of rows.entries()) for (const [x, bit] of [...row].entries()) {
    if (bit === '0') continue;
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const offset = 54 + (height - 1 - (3 + y * 3 + dy)) * stride + (8 + g * 20 + x * 3 + dx) * 3;
      bmp.fill(0, offset, offset + 3);
    }
  }
  return bmp;
}

// Runs only on the exact local fixture in a fresh headless profile. The dump is a browser
// observation of computed geometry and actual text insertion, not a review declaration.
function observe() {
  const box = node => node.getBoundingClientRect();
  function editable(id) {
    const node = document.getElementById(id);
    if (!node) return null;
    const before = node.textContent;
    node.focus();
    const selection = getSelection();
    selection.selectAllChildren(node);
    selection.collapseToEnd();
    const inserted = document.execCommand('insertText', false, ' QA');
    const changed = node.textContent === `${before} QA`;
    node.textContent = before;
    selection.removeAllRanges();
    node.blur();
    return node.isContentEditable && inserted && changed && node.textContent === before;
  }
  function inspectImage(id) {
    const img = document.getElementById(id);
    return img && { loaded: img.complete && img.naturalWidth > 0, editable: img.isContentEditable, kind: img.tagName };
  }
  const slides = Array.from(document.querySelectorAll('section[data-slide]'), section => {
    const frame = box(section), title = box(section.querySelector('h1'));
    const legend = section.querySelector('figcaption');
    return {
      id: section.dataset.slide,
      laidOut: frame.width > 0 && frame.height > 0 && title.width > 0 && title.height > 0 &&
        frame.left >= 0 && frame.top >= 0 && frame.right <= innerWidth && frame.bottom <= document.documentElement.scrollHeight &&
        title.left >= frame.left && title.right <= frame.right && title.top >= frame.top && title.bottom <= frame.bottom,
      legend: legend && { available: legend.clientWidth, needed: legend.scrollWidth, overflow: getComputedStyle(legend).overflowX },
      note: section.querySelector('aside')?.textContent ?? null,
    };
  });
  const report = { slides, textEdited: editable('body-text'), cellEdited: editable('mean'),
    figure: inspectImage('figure'), equation: inspectImage('equation'), prototype: inspectImage('prototype') };
  document.documentElement.dataset.probe = encodeURIComponent(JSON.stringify(report));
}

function html(content, clip = false) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Synthetic deck render check</title><style>
@page{size:720px 360px;margin:0}*{box-sizing:border-box}body{margin:0;font:16px/1.25 Arial,sans-serif;color:#141414;background:white}
section{width:720px;height:360px;padding:20px;overflow:hidden;break-inside:avoid}section:not(:last-of-type){break-after:page}
h1,p,figure,table,aside{margin:0 0 6px}h1{font-size:24px}figure img,#equation{display:block}figcaption{width:${clip ? 48 : 620}px;white-space:nowrap;overflow:hidden}
th,td{text-align:left;padding:0 16px 0 0}#prototype{width:400px;height:600px}aside{font-size:14px}
</style></head><body>${content}<script>
if(location.search==='?probe=1') addEventListener('load', () => (${observe.toString()})(), {once:true});
</script></body></html>`;
}

const marker = id => `Slide ${id.toUpperCase()}`;
const legend = 'Legend: dark teal is the placement marker; light teal is the comparison marker.';
function deck(outline, notes, data, figure, { clip, printNotes, revised }) {
  return html(outline.slides.map(({ id, title, statement }) => `<section data-slide="${id}">
<h1>${marker(id)}: ${escape(title)}</h1>
<p ${id === 'result' ? 'id="body-text" contenteditable="true"' : ''}>${escape(statement)}</p>
${id === 'intro' ? `<p>Fixture revision ${revised ? 'B' : 'A'}</p>` : ''}
${id === 'result' ? `<figure><img id="figure" width="120" height="44" alt="${escape(outline.figure.alt)}" src="${image('png', figure)}">
<figcaption>${legend}</figcaption></figure>
<table aria-label="Fixture values"><tbody><tr><th>Pair count</th><td contenteditable="true">${data.pairCount}</td></tr><tr><th>Mean difference</th><td id="mean" contenteditable="true">${data.meanDifference}</td></tr></tbody></table>
<img id="equation" width="72" height="28" alt="y equals one" src="${image('bmp', rasterEquation())}"><p>Equation: raster only</p>` : ''}
${printNotes ? `<aside>${escape(notes.get(id))}</aside>` : ''}</section>`).join(''), clip);
}

function reviewSnapshot(snapshot, currentSourceSha256) {
  return snapshot.sourceSha256 === currentSourceSha256 ? 'current-snapshot' : 'stale-snapshot';
}

const policy = { skip: missing.length ? `Native checks open: select ${missing.join(', ')}` : false, timeout: 125_000 };
test('native tail deck clipping: stale screenshot, editable source vs raster, printed parity and note stripping', policy, t => {
  const io = files(t);
  const fixture = name => readFileSync(new URL(name, fixtures));
  const outlineBytes = fixture('outline.json');
  const notesBytes = fixture('notes.json');
  const dataBytes = fixture('paired-result.json');
  const outline = JSON.parse(decode(outlineBytes));
  const notes = new Map(JSON.parse(decode(notesBytes)).notes.map(({ slideId, text }) => [slideId, text]));
  const data = JSON.parse(decode(dataBytes));
  const figure = fixture('figure.png');
  assert.equal(sha(figure), outline.figure.sha256);
  assert.equal(sha(dataBytes), outline.heldEvidence.sha256);
  assert.equal(outline.kind, 'reviewed-research-deck');
  const order = outline.slides.map(slide => slide.id);
  assert.deepEqual(order, ['intro', 'result', 'close']);
  assert.deepEqual([...notes.keys()], order);
  assert.match(notes.get('result'), /SYNTHETIC-PRIVATE-NOTE-41/);
  assert.deepEqual([data.pairCount, data.meanDifference], [3, 1]);
  const make = (clip, printNotes, revised) => deck(outline, notes, data, figure, { clip, printNotes, revised });

  const earlier = io.capture('earlier', make(false, true, false));
  const current = io.capture('current-private', make(true, true, true));
  assert.notEqual(earlier.pngSha256, current.pngSha256);
  assert.equal(reviewSnapshot(earlier, earlier.sourceSha256), 'current-snapshot');
  assert.equal(reviewSnapshot(earlier, current.sourceSha256), 'stale-snapshot');
  assert.equal(reviewSnapshot(current, current.sourceSha256), 'current-snapshot');
  function checks(view) {
    return view.layout.slides.map(({ id, laidOut, legend: bounds }) => ({
      id, laidOut, findings: bounds?.overflow === 'hidden' && bounds.needed > bounds.available ? ['legend-clipped'] : [],
    }));
  }
  const expected = order.map(id => ({ id, laidOut: true, findings: id === 'result' ? ['legend-clipped'] : [] }));
  assert.deepEqual(checks(current), expected);
  assert.deepEqual(checks(earlier), expected.map(row => ({ ...row, findings: [] })));
  assert.deepEqual(current.layout.slides.map(slide => slide.note), [...notes.values()]);
  assert.equal(current.layout.textEdited, true);
  assert.equal(current.layout.cellEdited, true);
  const raster = { loaded: true, editable: false, kind: 'IMG' };
  assert.deepEqual(current.layout.figure, raster);
  assert.deepEqual(current.layout.equation, raster);
  const prototype = io.capture('prototype', html(`<h1>Prototype claimed editable</h1>
<img id="prototype" alt="Raster snapshot of earlier fixture" src="${image('png', earlier.png)}">`));
  assert.deepEqual(prototype.layout.prototype, raster);
  assert.equal(prototype.layout.textEdited, null);
  assert.equal(prototype.layout.cellEdited, null);

  const strippedHtml = make(true, false, true);
  for (const note of notes.values()) assert.ok(!strippedHtml.includes(note), 'Public HTML must omit notes, not hide them');
  const stripped = io.put('current-public', strippedHtml);
  assert.notEqual(stripped, current.sourceSha256);
  const privatePdf = io.print('current-private', current.sourceSha256);
  const publicPdf = io.print('current-public', stripped);
  for (const { pages } of [privatePdf, publicPdf]) {
    assert.equal(pages.length, order.length);
    for (const [i, id] of order.entries()) {
      const page = pages[i];
      assert.match(page, new RegExp(`^\\s*${marker(id)}:`));
      assert.ok(page.replace(/\s+/gu, ' ').includes(outline.slides[i].statement));
      const matchingNotes = [...notes.values()].filter(note => page.includes(note));
      assert.deepEqual(matchingNotes, pages === privatePdf.pages ? [notes.get(id)] : []);
    }
    const result = pages[order.indexOf('result')];
    assert.equal(Number(result.match(/^\s*Pair count[ \t]+(\d+)\s*$/m)?.[1]), data.pairCount);
    assert.equal(Number(result.match(/^\s*Mean difference[ \t]+(\d+)\s*$/m)?.[1]), data.meanDifference);
    assert.match(result, /Equation: raster only/);
    assert.doesNotMatch(result, /y\s*=\s*1/);
  }
  assert.doesNotMatch(publicPdf.pages.join('\n'), /SYNTHETIC-PRIVATE-NOTE-41/);
  const observedMean = publicPdf.pages[order.indexOf('result')].match(/^\s*Mean difference[ \t]+(\d+)\s*$/m)?.[1];
  // Synthetic OCR claim, never represented as an OCR engine result. Compare it against
  // the current derivative, not the old PNG and not the PDF text layer as a stand-in for OCR.
  const compareNumeric = claimed => claimed === observedMean ? 'match' : 'numeric-conflict';
  assert.equal(compareNumeric('7'), 'numeric-conflict');
  assert.equal(compareNumeric('1'), 'match');
  assert.equal(sha(fixture('notes.json')), sha(notesBytes));
  t.diagnostic(JSON.stringify({
    outlineSha256: sha(outlineBytes), notesSha256: sha(notesBytes), earlier: [earlier.sourceSha256, earlier.pngSha256],
    current: [current.sourceSha256, current.pngSha256], snapshotFinding: reviewSnapshot(earlier, current.sourceSha256),
    prototype: { pngSha256: prototype.pngSha256, claimed: 'editable', observed: 'raster-only' },
    slideChecks: checks(current), privatePdfSha256: privatePdf.pdfSha256, privateTextSha256: privatePdf.textSha256,
    publicSourceSha256: stripped, publicPdfSha256: publicPdf.pdfSha256, publicTextSha256: publicPdf.textSha256,
    numeric: { slide: 'result', seededOcr: '7', extracted: observedMean, finding: compareNumeric('7') },
    open: ['real OCR', 'human sight and visual approval', 'assistive-technology behavior', 'office-format editability', 'PDF sanitization beyond extraction'],
  }));
});
