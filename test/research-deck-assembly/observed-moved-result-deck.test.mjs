import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const skill = new URL('../../skills/research-deck-assembly/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inputPins = {
  'outline.json': '7b2bb6be7043ea1151d3ad30b459f4fd3edd127e666357c0aa2d21b81a51f2ec',
  'editable-outline.md': 'f7d024a1a2f70ff614323cc9d9d2a5348b8eeb6d951310ce58b9bab49e7dcfc6',
  'notes.json': 'c7031d00e47d0cc3f8d98b6c08c32c67f10f0d11d49a51d288620b1fa05bbba6',
  'claims.json': '55d35e8c74eeea0be9e2301dfc51089f21fc36f790346d20bd1facfd084cd3a9',
  'claim-receipt.json': '76d32bdc15ee285e563e05827f18b6c21b6666c5f7c183c74c235d4bad6565f1',
  'paired-result.json': '2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e',
  'figure.png': '493f0f6ffcef0faed87d09f35a31b1565f6bea11272bca8d6d07b6d4d8fba766',
  'figure-rights.json': 'cc324f946e4f6c3a3e9d0b75b3623c3f8f3bf45f7f94cdffcb5b32ad9a9f9668',
  'figure-rights-receipt.json': '1cdbe99e85029fcfdc65f6b770506c3735e8c4bd04f6b572b1f43c9b5f76a665',
};
const generatedPins = {
  reviewedOutline: '44b8d945a7b1cbf3b63c579806c5d8e8a987e42913fe017d0a637cb18404d90d',
  candidate: 'fcb1bf4e3c593b4199b4be51b4cfc60038a087b0bc4c8aa9a9d3362f607fd167',
  before: 'a6db288a7fadf50701b3498f02d9233813b70fbd936ce3e299dbbd4bcc2628aa',
  moved: '73cd06b937fc8e71dd744fc94e51aaa554424c3fa2294e40face6227ec7e8dd1',
  clipped: 'a2311e7c0c0c1fbd9b547f392074027736b3f88514d88259c01182ec041e712f',
  declaration: '59790ed7f7269381b0b3e6efebd901ace7dfce3f0fb3ac98145b7b1cd20245eb',
};
const beforeOrder = ['intro', 'result', 'close'];
const movedOrder = ['intro', 'close', 'result'];
const marker = 'SYNTHETIC-PRIVATE-NOTE-41';
const chromium = process.env.AIO_TEST_MOVED_DECK_CHROMIUM;
const width = 1024, height = 1440;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function stage(t) {
  const scratch = process.env.AIO_TEST_SCRATCH ?? tmpdir();
  assert.ok(isAbsolute(scratch) && lstatSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'observed-moved-deck-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const path = name => join(root, name);
  const read = name => readFileSync(path(name));
  const put = (name, bytes) => writeFileSync(path(name), bytes, { flag: 'wx' });
  const json = name => JSON.parse(read(name));
  for (const [name, pin] of Object.entries(inputPins)) {
    const file = new URL(`assets/synthetic/${name}`, skill);
    const stat = lstatSync(file);
    assert.ok(stat.isFile() && stat.size <= 1024 * 1024, name);
    const bytes = readFileSync(file);
    assert.equal(sha(bytes), pin, name);
    put(name, bytes);
  }
  function cli(script, args, status = 0) {
    const cmd = fileURLToPath(new URL(`scripts/${script}.mjs`, skill));
    const out = spawnSync(process.execPath, [cmd, ...args], { cwd: root, timeout: 10000,
      maxBuffer: 1024 * 1024, windowsHide: true });
    assert.ifError(out.error);
    assert.equal(out.status, status, out.stderr.toString());
    return out.stdout;
  }
  // Same caption, negative clipping copy, numeric declaration and marker as the shared handoff.
  const outline = json('outline.json');
  outline.figure.caption = 'Legend: dark teal is the placement marker; light teal is the comparison marker.';
  const reviewed = JSON.stringify(outline);
  assert.equal(sha(reviewed), generatedPins.reviewedOutline);
  put('legend-outline.json', reviewed);
  const stageBytes = cli('markdown-outline', [root, 'legend-outline.json', generatedPins.reviewedOutline, 'editable-outline.md']);
  assert.equal(sha(stageBytes), generatedPins.candidate);
  put('candidate.json', stageBytes);
  const candidate = json('candidate.json');
  assert.deepEqual(outline.slides.map(row => row.id), beforeOrder);
  assert.deepEqual(candidate.slides.map(row => row.id), movedOrder);
  assert.deepEqual(candidate.slides[2], outline.slides[1]);
  assert.ok(!stageBytes.includes(marker));

  const originalNotes = new Map(json('notes.json').notes.map(row => [row.slideId, row.text]));
  assert.ok(originalNotes.get('result').includes(marker));
  function assemble(name, input, expectedOrder) {
    const args = [root, input, 'notes.json', name];
    cli('deck', ['build', ...args]);
    const replay = JSON.parse(cli('deck', ['verify', ...args]));
    assert.equal(replay.status, 'bytes-reproduced');
    assert.deepEqual(replay.slideOrder, expectedOrder);
    const receipt = json(`${name}/private/build-receipt.json`);
    const notes = json(`${name}/private/speaker-notes.json`).notes;
    assert.deepEqual(notes, expectedOrder.map(slideId => ({ slideId, text: originalNotes.get(slideId) })));
    assert.deepEqual(notes.filter(row => row.text.includes(marker)).map(row => row.slideId), ['result']);
    assert.equal(receipt.outlineSha256, sha(read(input)));
    assert.equal(receipt.notesInputSha256, inputPins['notes.json']);
    assert.equal(receipt.claimReceiptSha256, inputPins['claim-receipt.json']);
    assert.equal(receipt.figure.sha256, inputPins['figure.png']);
    assert.deepEqual(readdirSync(path(`${name}/public`)), ['deck.html']);
    const html = `${name}/public/deck.html`;
    const bytes = read(html);
    assert.equal(sha(bytes), replay.exportSha256);
    assert.ok(!bytes.includes(marker));
    for (const text of originalNotes.values()) if (text) assert.ok(!bytes.includes(text));
    return { html, bytes, receipt, pin: replay.exportSha256 };
  }
  const before = assemble('before', 'legend-outline.json', beforeOrder);
  const moved = assemble('moved', 'candidate.json', movedOrder);
  assert.deepEqual(moved.receipt.results, before.receipt.results);
  const [{ slideId, claimId, claimSha256, evidenceId, evidenceSha256, sourceRevision, locator }] = moved.receipt.results;
  assert.deepEqual([slideId, claimId, evidenceId, evidenceSha256, sourceRevision, locator],
    ['result', 'paired-mean', 'paired-result', inputPins['paired-result.json'], 'synthetic-ledger-v1', '/meanDifference']);
  assert.equal(claimSha256, json('claim-receipt.json').claims[0].claimSha256);
  assert.equal(sha(read(before.html)), generatedPins.before);
  assert.equal(moved.pin, generatedPins.moved);
  const clipped = moved.bytes.toString().replace('figcaption{margin-top:6px}',
    'figcaption{margin-top:6px;width:6ch;overflow:hidden;white-space:nowrap}');
  assert.notEqual(clipped, moved.bytes.toString());
  assert.ok(!clipped.includes(marker));
  put('clipped-copy.html', clipped);
  const clippedPin = sha(clipped);
  assert.equal(clippedPin, generatedPins.clipped);
  const review = JSON.stringify({ schemaVersion: 1, kind: 'human-declared-deck-visual-review', deckSha256: clippedPin,
    findings: movedOrder.map(id => ({ slideId: id, legend: id === 'result' ? 'clipped' : 'clear',
      numeric: id === 'result' ? { status: 'conflict', ocrText: '7', reviewedText: '1' } : null })) });
  assert.equal(sha(review), generatedPins.declaration);
  put('clipped-copy.json', review);
  const held = JSON.parse(cli('visual-evidence', [root, 'clipped-copy.html', 'clipped-copy.json', clippedPin, 'result', ...movedOrder], 2));
  assert.equal(held.basis, 'human-declarations-only');
  assert.equal(held.deckSha256, clippedPin);
  assert.deepEqual(held.slides.filter(row => row.status === 'held'), [
    { slideId: 'result', status: 'held', reasons: ['legend-clipped', 'numeric-conflict'] },
  ]);
  t.diagnostic(JSON.stringify({ reviewedOutline: sha(reviewed), candidate: sha(stageBytes), before: before.pin,
    moved: moved.pin, clipped: clippedPin, declaration: sha(review) }));
  return { root, path, before, moved, clippedPin, candidate, outline, originalNotes, evidence: `Evidence ${evidenceId} · ${locator}` };
}

test('the staged result moves from second to third without changing private note or exact evidence links', stage);

// Neither the browser command line nor the debugging pipe receives private notes.
async function withRenderer(w, inspect) {
  assert.ok(isAbsolute(chromium) && lstatSync(chromium).isFile(), 'Select a trusted absolute preinstalled Chromium executable');
  const profile = w.path('isolated-profile');
  const child = spawn(chromium, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-extensions',
    '--disable-sync', '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${profile}`, 'about:blank'], { cwd: w.root, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [tx, rx] = child.stdio.slice(3);
  const exited = new Promise(resolve => child.once('close', resolve));
  const pending = new Map();
  let failure, seq = 0, buffer = '';
  function fail(error) {
    failure ??= error;
    for (const job of pending.values()) job.reject(failure);
  }
  child.on('error', fail).on('exit', code => fail(new Error(`Local renderer exited (${code})`)));
  tx.on('error', fail);
  rx.on('error', fail).setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    if (buffer.length > 4 * 1024 * 1024) { rx.destroy(); fail(new Error('Renderer response exceeded limit')); return; }
    for (let end; (end = buffer.indexOf('\0')) !== -1;) {
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      try {
        const { id, result, error } = JSON.parse(frame);
        if (error) pending.get(id)?.reject(new Error(error.message));
        else pending.get(id)?.resolve(result);
      } catch (error) { fail(error); }
    }
  });
  function send(method, params = {}, sessionId, timeout = 10000) {
    if (failure) return Promise.reject(failure);
    const id = ++seq;
    let timer;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      timer = setTimeout(() => reject(new Error(`Renderer timed out: ${method}`)), timeout);
      tx.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    }).finally(() => { clearTimeout(timer); pending.delete(id); });
  }
  try {
    const { product } = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    async function evaluate(expression) {
      const result = await page('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(result.exceptionDetails, undefined);
      return result.result.value;
    }
    await inspect(product, async (name, pin) => {
      const file = w.path(name);
      assert.equal(sha(readFileSync(file)), pin);
      const href = pathToFileURL(file).href;
      const { errorText } = await page('Page.navigate', { url: href });
      assert.equal(errorText, undefined);
      for (let i = 0; !await evaluate(`location.href === ${JSON.stringify(href)} && document.readyState === 'complete'`); i++) {
        assert.ok(i < 100, `Local render did not finish: ${name}`);
        await pause(20);
      }
      const observation = await evaluate(`(${probeLayout})()`);
      const { data } = await page('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const png = Buffer.from(data, 'base64');
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
      assert.equal(sha(readFileSync(file)), pin);
      return { observation, screenshot: sha(png) };
    });
  } finally {
    try { await send('Browser.close', {}, undefined, 1500); } catch { /* May exit before responding. */ }
    const waitForExit = async () => {
      let timer;
      try { return await Promise.race([exited.then(() => true), new Promise(resolve => { timer = setTimeout(() => resolve(false), 2500); })]); }
      finally { clearTimeout(timer); }
    };
    if (!await waitForExit()) { child.kill(); await waitForExit(); }
    tx.destroy();
    rx.destroy();
  }
}

function probeLayout() {
  const onScreen = el => {
    const { top, bottom, left, right, height, width } = el.getBoundingClientRect();
    return height > 0 && width > 0 && top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth &&
      el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  };
  const legend = document.querySelector('#s-result figcaption');
  const image = document.querySelector('#s-result img');
  const range = document.createRange();
  range.selectNodeContents(legend);
  return {
    slides: [...document.querySelectorAll('main > section')].map(el => {
      const heading = el.querySelector('h2'), statement = el.querySelector('h2 + p'), evidence = el.querySelector('.source');
      const { top, bottom } = el.getBoundingClientRect();
      return { id: el.id, top, bottom, title: heading.innerText, statement: statement.innerText,
        displayNumber: el.querySelector('.number').innerText, evidence: evidence?.innerText ?? null,
        visible: [el, heading, statement, ...(evidence ? [evidence] : [])].every(onScreen) };
    }),
    links: [...document.querySelectorAll('nav a')].map(a => [a.hash, document.getElementById(a.hash.slice(1))?.querySelector('h2').innerText]),
    legend: { visible: onScreen(legend), clipped: getComputedStyle(legend).overflowX === 'hidden' &&
      range.getBoundingClientRect().right > legend.getBoundingClientRect().right + 1 },
    image: [image.complete, image.naturalWidth, image.naturalHeight, onScreen(image)],
    text: document.body.innerText,
  };
}

test('offline Chromium observes the result changing rendered position; the same moved deck shows the seeded clipping', {
  skip: !chromium && 'not-tested: select a trusted preinstalled executable via AIO_TEST_MOVED_DECK_CHROMIUM', timeout: 60000,
}, async t => {
  const w = stage(t);
  await withRenderer(w, async (renderer, render) => {
    const results = [];
    for (const [name, pin, expected, clipped] of [[w.before.html, w.before.pin, w.outline.slides, false],
      [w.moved.html, w.moved.pin, w.candidate.slides, false], ['clipped-copy.html', w.clippedPin, w.candidate.slides, true]]) {
      const { observation: page, screenshot } = await render(name, pin);
      assert.ok(page.slides.every((slide, i) => slide.visible && slide.bottom > slide.top && (!i || page.slides[i - 1].bottom < slide.top)));
      assert.deepEqual(page.slides.map(({ id, title, statement, evidence, displayNumber }) => [id, title, statement, evidence, displayNumber]),
        expected.map(({ id, title, statement }, i) => [`s-${id}`, title, statement, id === 'result' ? w.evidence : null, `0${i + 1} / 03`]));
      assert.deepEqual(page.links, expected.map(({ id, title }) => [`#s-${id}`, title]));
      assert.deepEqual(page.legend, { visible: true, clipped });
      assert.deepEqual(page.image, [true, 240, 88, true]);
      assert.ok(!page.text.includes(marker));
      for (const text of w.originalNotes.values()) if (text) assert.ok(!page.text.includes(text));
      t.diagnostic(JSON.stringify({ renderer, viewport: [width, height], name, pin, screenshot, clipped,
        positions: page.slides.map(({ id, top, bottom }) => [id, top, bottom]) }));
      results.push({ screenshot, resultTop: page.slides.find(slide => slide.id === 's-result').top });
    }
    assert.equal(new Set(results.map(row => row.screenshot)).size, 3);
    assert.ok(results[0].resultTop < results[1].resultTop);
  });
});
