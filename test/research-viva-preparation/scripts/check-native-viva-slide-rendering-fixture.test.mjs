import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { editableHtml, editableTex, fixtureSha256, loadFixture, missingAsset, sha256 } from
  '../../../skills/research-viva-preparation/scripts/check-native-viva-slide-rendering-fixture.mjs';

const vars = {
  scratch: 'AIO_TEST_SCRATCH', chromium: 'AIO_TRUSTED_CHROMIUM', latex: 'AIO_TEST_PDFLATEX',
  text: 'AIO_TEST_PDFTOTEXT', raster: 'AIO_TEST_PDFTOPPM',
};
const selected = Object.fromEntries(Object.entries(vars).map(([key, name]) => [key, process.env[name]]));
const names = {
  chromium: /^(?:chrome|chromium|chrome-headless-shell|headless_shell|msedge)(?:\.exe)?$/i,
  latex: /^pdflatex(?:\.exe)?$/i, text: /^pdftotext(?:\.exe)?$/i, raster: /^pdftoppm(?:\.exe)?$/i,
};
const local = path => typeof path === 'string' && isAbsolute(path) &&
  (process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(path) : !path.startsWith('//'));
const skipUnless = (...tools) => {
  const missing = ['scratch', ...tools].filter(key => !selected[key]).map(key => vars[key]);
  return missing.length ? `not-tested: select preinstalled offline paths with ${missing.join(', ')}` : false;
};

function workspace(t, tag) {
  const scratch = selected.scratch;
  assert.ok(local(scratch) && local(realpathSync(scratch)) && statSync(scratch).isDirectory(),
    'Choose an absolute local offline scratch directory');
  const root = mkdtempSync(join(realpathSync(scratch), `viva-${tag}-`));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }));
  return root;
}

function bounded(path, max) {
  const stat = statSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= max, 'Unexpected output size');
  return readFileSync(path);
}

function run(tool, cwd, args, input) {
  const executable = selected[tool];
  assert.ok(local(executable) && local(realpathSync(executable)) && statSync(executable).isFile(),
    'Select a trusted absolute preinstalled tool');
  assert.match(basename(executable), names[tool]);
  if (process.platform === 'win32') assert.match(executable, /\.exe$/i);
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'SystemDrive', 'USERPROFILE', 'APPDATA',
    'LOCALAPPDATA', 'PROGRAMDATA', 'HOME', 'LANG'].filter(key => process.env[key] !== undefined)
    .map(key => [key, process.env[key]]));
  Object.assign(env, { PATH: dirname(executable), TEMP: cwd, TMP: cwd, TMPDIR: cwd, LC_ALL: 'C' });
  const result = spawnSync(executable, args, { cwd, env, input, timeout: 20_000, maxBuffer: 2 << 20,
    shell: false, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, Buffer.concat([result.stderr, result.stdout]).subarray(0, 3000).toString());
  return result;
}

// This static probe runs only in the generated documents. Range geometry and image decode
// are measured in Chromium; the PNG confirms capture, not human visual inspection.
function measure() {
  const sections = [...document.querySelectorAll('main > section')].map(section => {
    const heading = section.querySelector('h2');
    const note = section.querySelector('aside');
    const label = section.querySelector('.label');
    const image = section.querySelector('img');
    const box = section.getBoundingClientRect();
    let cropped = false, labelText = null;
    if (label) {
      const range = document.createRange();
      range.selectNodeContents(label);
      labelText = label.innerText;
      cropped = getComputedStyle(label).overflowX === 'hidden' &&
        range.getBoundingClientRect().right > label.getBoundingClientRect().right + 1;
    }
    return {
      id: section.dataset.slide, revision: section.dataset.revision, track: section.dataset.track,
      heading: heading.innerText, locator: section.querySelector('.locator').innerText,
      noteRevision: note.dataset.noteRevision, note: note.innerText, labelText, cropped,
      onScreen: box.width > 0 && box.height > 0 && box.x >= 0 && box.y >= 0 &&
        box.right <= innerWidth && box.bottom <= innerHeight && heading.getBoundingClientRect().height > 0,
      origin: [box.x, box.y],
      asset: image && { src: image.getAttribute('src'), complete: image.complete, width: image.naturalWidth, height: image.naturalHeight },
    };
  });
  document.documentElement.dataset.observation = encodeURIComponent(JSON.stringify(sections));
}

function preview(root, variant) {
  const cwd = join(root, variant);
  mkdirSync(cwd);
  const file = join(cwd, 'deck.html');
  const pngFile = join(cwd, 'preview.png');
  const source = editableHtml(variant);
  const probe = `window.addEventListener('load', (${measure}));`.replace(/\r\n?/g, '\n');
  const cspPin = createHash('sha256').update(probe).digest('base64');
  const bytes = source.replace("script-src 'none'", `script-src 'sha256-${cspPin}'`)
    .replace('</body>', `<script>${probe}</script></body>`);
  assert.notEqual(bytes, source);
  writeFileSync(file, bytes, { flag: 'wx' });
  const input = sha256(bytes);
  assert.ok(!existsSync(join(cwd, missingAsset)));
  const profile = mkdtempSync(join(cwd, 'profile-'));
  const result = run('chromium', cwd, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${profile}`, '--force-device-scale-factor=1', '--window-size=1000,900',
    '--dump-dom', `--screenshot=${pngFile}`, pathToFileURL(file).href,
  ]);
  const observation = result.stdout.toString().match(/data-observation="([^"<>]+)"/);
  assert.ok(observation, 'Chromium did not return the load-time layout and asset observation');
  const slides = JSON.parse(decodeURIComponent(observation[1]));
  assert.ok(slides.every(slide => slide.onScreen));
  assert.equal(new Set(slides.map(slide => slide.origin.join(','))).size, slides.length);
  assert.equal(sha256(bounded(file, 32 << 10)), input, 'Preview changed editable input');
  const png = bounded(pngFile, 2 << 20);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1000, 900]);
  const badAssets = slides.filter(({ asset }) => asset && !(asset.complete && asset.width > 0 && asset.height > 0));
  return { slides, badAssets, input, raster: sha256(png) };
}

function observedRoute(observed, expected, manifest, revision) {
  const ids = observed.map(s => s.id);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  const missing = expected.filter(id => !ids.includes(id));
  const mismatches = ids.flatMap((id, i) => id === expected[i] ? [] : [[i + 1, expected[i], id]]);
  const staleNotes = [], clipped = [];
  observed.forEach((slide, index) => {
    const { title, locator, note, seconds } = manifest.get(slide.id);
    assert.equal(slide.heading, `${slide.id}: ${title}`);
    assert.equal(slide.revision, revision);
    assert.equal(slide.locator, locator);
    assert.equal(slide.note, note);
    assert.equal(slide.track, seconds === null ? 'backup' : 'main');
    if (slide.noteRevision !== revision) staleNotes.push([slide.id, slide.noteRevision, revision]);
    if (slide.cropped) clipped.push([index + 1, slide.id, slide.labelText]);
  });
  const state = duplicates.length || missing.length || mismatches.length || staleNotes.length || clipped.length ? 'blocked' : 'clear';
  return { ids, duplicates, missing, mismatches, staleNotes, clipped, state };
}

test('9de4f73b29e1 and 58315773355f: inspect the isolated native layouts and asset failure', {
  skip: skipUnless('chromium'), timeout: 90_000,
}, t => {
  const root = workspace(t, 'browser');
  const { slides, paper } = loadFixture();
  const manifest = new Map(slides.map(slide => [slide.id, slide]));
  const route = slides.map(slide => slide.id);
  assert.deepEqual(route, ['S1', 'S2', 'S3', 'S4', 'B1', 'B2']);
  const crop = 'Measured difference on the empty boxes';
  const five = preview(root, 'five');
  const original = observedRoute(five.slides, ['S1', 'S2', 'S3', 'S4', 'B1'], manifest, paper.revision);
  assert.deepEqual(original, { ids: ['S1', 'S2', 'S3', 'S3', 'B1'], duplicates: ['S3'], missing: ['S4'],
    mismatches: [[4, 'S4', 'S3']], staleNotes: [], clipped: [[3, 'S3', crop], [4, 'S3', crop]], state: 'blocked' });
  const held = preview(root, 'held');
  const consolidated = observedRoute(held.slides, route, manifest, paper.revision);
  assert.deepEqual(consolidated, { ids: route, duplicates: [], missing: [], mismatches: [],
    staleNotes: [['S3', 'paper-r1', 'paper-r2']], clipped: [[3, 'S3', crop]], state: 'blocked' });
  const ready = preview(root, 'pack');
  const failed = preview(root, 'missing');
  for (const deck of [ready, failed]) {
    assert.equal(observedRoute(deck.slides, route, manifest, paper.revision).state, 'clear');
    const backups = deck.slides.filter(({ track }) => track === 'backup');
    assert.deepEqual(backups.map(({ id, heading, locator }) => [id, heading, locator]), [
      ['B1', 'B1: Backup calibration', 'Appendix A / Paragraph 1'],
      ['B2', 'B2: Backup exclusions', 'Appendix B / Paragraph 1'],
    ]);
    assert.equal(deck.slides.filter(slide => slide.asset).length, 1);
  }
  assert.deepEqual(ready.slides.flatMap(slide => slide.asset ? [[slide.id, slide.asset.width, slide.asset.height]] : []),
    [['S3', 1, 1]]);
  const assetReceipt = deck => ({ inputSha256: deck.input, rasterSha256: deck.raster,
    readiness: deck.badAssets.length ? 'failed' : 'local-preview',
    failures: deck.badAssets.map(({ id, asset }) => [id, asset.src, asset.complete, asset.width, asset.height]) });
  assert.equal(assetReceipt(ready).readiness, 'local-preview');
  const failure = assetReceipt(failed);
  assert.equal(failure.readiness, 'failed');
  assert.deepEqual(failure.failures, [['S3', missingAsset, true, 0, 0]]);
  assert.notEqual(ready.input, failed.input);
  assert.notEqual(five.raster, held.raster);
  t.diagnostic(JSON.stringify({ fixtureSha256, five: { original, rasterSha256: five.raster },
    held: { consolidated, rasterSha256: held.raster }, pack: assetReceipt(ready), missing: failure,
    humanSight: 'open', assistiveTechnology: 'open', review: 'open' }));
});

function rasterEdge(root, pdf, page) {
  const { stdout: pgm } = run('raster', root, ['-f', page, '-l', page, '-singlefile', '-gray', '-r', '72', '-'], pdf);
  const width = 400, height = 225;
  const header = Buffer.from(`P5\n${width} ${height}\n255\n`);
  assert.ok(pgm.subarray(0, header.length).equals(header));
  assert.equal(pgm.length, header.length + width * height);
  let edgeInkRows = 0, longestToEdge = 0, rightmost = -1;
  for (let y = 0; y < height; y++) {
    let streak = 0;
    for (let x = 0; x < width; x++) {
      streak = pgm[header.length + y * width + x] < 128 ? streak + 1 : 0;
      if (streak > 0) rightmost = Math.max(rightmost, x);
      if (x === width - 1 && streak > 0) {
        edgeInkRows++;
        longestToEdge = Math.max(longestToEdge, streak);
      }
    }
  }
  return { rightmost, edgeInkRows, longestToEdge, sha256: sha256(pgm) };
}

function pdfLines(root, pdf) {
  const { stdout } = run('text', root, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf);
  const pages = stdout.toString().split('\f');
  assert.equal(pages.pop(), '');
  return pages.map(page => page.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, ' ')).filter(Boolean));
}

test('0bf169e30c62 and 4f84b950d3fb: inspect one editable ten-minute talk in native PDF', {
  skip: skipUnless('latex', 'text', 'raster'), timeout: 90_000,
}, t => {
  const root = workspace(t, 'pdf');
  const { paper, slides } = loadFixture();
  const source = editableTex();
  const file = join(root, 'talk.tex');
  writeFileSync(file, source, { flag: 'wx' });
  const sourceSha256 = sha256(bounded(file, 32 << 10));
  assert.equal(sourceSha256, sha256(source));
  const version = run('latex', root, ['--version']);
  const engine = (version.stdout.length ? version.stdout : version.stderr).toString().split(/\r?\n/)[0];
  assert.match(engine, /pdfTeX/i);
  assert.match(engine, /MiKTeX|TeX Live/i);
  const flags = /MiKTeX/i.test(engine) ? ['--disable-installer', '--disable-write18'] :
    ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  run('latex', root, [...flags, '-halt-on-error', '-interaction=nonstopmode', 'talk.tex']);
  const log = bounded(join(root, 'talk.log'), 128 << 10);
  const withinEffect = /BEGIN EFFECT S3\r?\n([\s\S]*?)END EFFECT S3/.exec(log.toString());
  assert.ok(withinEffect, 'Missing native log span for effect slide S3');
  assert.match(withinEffect[1], /^Overfull \\hbox \([\d.]+pt too wide\)/m);
  const pdf = bounded(join(root, 'talk.pdf'), 256 << 10);
  const pages = pdfLines(root, pdf);
  const timed = slides.filter(slide => slide.seconds !== null);
  assert.deepEqual(pages.map(page => page[0]), [...slides.map(({ id, title }) => `Slide ${id}: ${title}`),
    ...timed.map(({ id }) => `Notes ${id}`)]);
  const slidePages = pages.slice(0, slides.length);
  const slots = slidePages.slice(0, timed.length).map(page => +(/^Talk slot: (\d+) seconds$/.exec(page[1])?.[1]));
  assert.deepEqual(slots, timed.map(slide => slide.seconds));
  assert.equal(slots.reduce((sum, seconds) => sum + seconds, 0), 600);
  slidePages.forEach((page, index) => {
    assert.ok(page.includes(`Evidence: ${slides[index].locator}`));
    assert.ok(page.includes(`Paper rev: ${paper.revision}`));
    const summary = paper.sections[slides[index].id];
    if (summary) assert.ok(page.includes(summary));
    if (index >= timed.length) assert.equal(page[1], 'Backup only');
  });
  for (const [i, { id, note, seconds, locator }] of timed.entries()) {
    assert.deepEqual(pages[slides.length + i], [`Notes ${id}`, `Cue: ${note}`, `Talk slot: ${seconds} seconds`,
      `Evidence: ${id === 'S3' ? 'NONE' : locator}`]);
  }
  const effect = slidePages[2];
  assert.ok(effect.includes('Figure rev: figure-r1'));
  assert.ok(!effect.includes(`Figure rev: ${paper.effectRevision}`));
  assert.ok(effect.includes(`Paper guide: ${paper.effect}`));
  assert.ok(effect.includes(paper.comparison), 'The comparator value exists but is unlabeled');
  assert.ok(!effect.some(line => line.includes(paper.comparator)));
  assert.ok(!effect.some(line => line.split(/\W+/).includes(paper.unit)));
  assert.ok(slidePages[1].includes(`Setup scale: ${paper.unit}`));
  assert.ok(effect.some(line => line.startsWith('Caption: measured difference')));
  assert.ok(!effect.some(line => line.includes('CAPTIONTAIL')));
  assert.ok(slidePages[1].some(line => line.includes('Caption: setup control') && line.includes('CAPTIONTAIL')));
  const control = rasterEdge(root, pdf, '2'), clipped = rasterEdge(root, pdf, '3');
  assert.ok(control.rightmost >= 100 && control.rightmost < 370);
  assert.equal(control.edgeInkRows, 0);
  assert.equal(clipped.rightmost, 399);
  assert.ok(clipped.edgeInkRows > 0 && clipped.longestToEdge >= 100, 'Caption rule reaches the physical edge');
  assert.equal(sha256(bounded(file, 32 << 10)), sourceSha256, 'Do not change the editable input during QA');
  t.diagnostic(JSON.stringify({ engine, fixtureSha256, sourceSha256, pdfSha256: sha256(pdf), logSha256: sha256(log),
    slots, effect: { slideId: 'S3', page: 3, revision: 'figure-r1', expected: paper.effectRevision,
      missingUnit: paper.unit, unlabeledComparatorValue: paper.comparison, uncitedNotePage: 9 },
    control, clipped, originalUnchanged: true, humanSight: 'open', assistiveTechnology: 'open', review: 'open' }));
});
