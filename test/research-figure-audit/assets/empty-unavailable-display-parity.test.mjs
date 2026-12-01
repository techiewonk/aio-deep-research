import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const asset = new URL('../../../skills/research-figure-audit/assets/empty-unavailable-display-parity.md', import.meta.url);
const pins = {
  'empty.html': 'daacca8ecb1f0b90dfe80949515a2e91c4163af5a95134fa92f6a71af5fec02b',
  'unavailable.html': '84ecd959eae98d79411072d3714505a1195c3e5ac1998c24b58ff38f26bf8463',
  'all.html': '395c29a26e1e52ff8943b5a890061ce0ffcb5085a994ef62e8c5383014f58799',
};
function verify(name, bytes) {
  assert.ok(Object.hasOwn(pins, name) && bytes.length > 0 && bytes.length <= 1024);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pins[name], `${name} fixture mismatch`);
}
function load() {
  const doc = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
  assert.ok(doc.length <= 8192);
  const pages = new Map();
  for (const [, name, html] of doc.matchAll(/^## ([a-z]+\.html)\n\n```html\n([\s\S]*?)(?=^```$)/gm)) {
    assert.ok(!pages.has(name), `duplicate ${name}`);
    const bytes = Buffer.from(html);
    verify(name, bytes);
    pages.set(name, bytes);
  }
  assert.deepEqual([...pages.keys()].sort(), Object.keys(pins).sort());
  return pages;
}

test('each bounded local page has its own exact pin; swapped or changed bytes fail', () => {
  for (const [name, bytes] of load()) {
    const changed = Buffer.from(bytes);
    changed[0] ^= 1;
    assert.throws(() => verify(name, changed), /fixture mismatch/);
    for (const other of Object.keys(pins).filter(key => key !== name)) {
      assert.throws(() => verify(other, bytes), /fixture mismatch/);
    }
  }
});

test('fe3133c337a9 original (source): seed a filtered absence and a failed local read', () => {
  const pages = load();
  const empty = pages.get('empty.html').toString('utf8');
  const unavailable = pages.get('unavailable.html').toString('utf8');
  for (const html of [empty, unavailable]) assert.match(html, /<figcaption>Evening filter · rainfall \(mm\)<\/figcaption>/);
  assert.match(empty, /<p role="status">No readings match the Evening filter\.<\/p>\n<a id="next" href="all\.html">Clear the Evening filter<\/a>/);
  assert.match(unavailable, /<p role="alert">Local gauge data could not be read\.<\/p>\n<details><summary id="next">Show how to restore local data<\/summary>/);
});

test('fe3133c337a9 consolidated (source): the measured zero belongs to the unfiltered observation only', () => {
  const pages = load();
  for (const name of ['empty.html', 'unavailable.html']) {
    assert.doesNotMatch(pages.get(name).toString('utf8'), /data-observation|\b0\s*mm|<(?:svg|canvas|meter|table)\b/i);
  }
  assert.match(pages.get('all.html').toString('utf8'), /<p data-observation="morning">Morning: 0 mm<\/p>/);
});

const executable = process.env.AIO_FIGURE_STATE_HEADLESS;
const scratch = process.env.AIO_FIGURE_STATE_SCRATCH;

function reviewedLocal(path, directory) {
  const absoluteLocal = str => str && isAbsolute(str) && !/^[\\/]{2}/.test(str);
  assert.ok(absoluteLocal(path), 'Use explicit absolute local renderer and scratch paths');
  assert.ok(directory ? lstatSync(path).isDirectory() : lstatSync(path).isFile(), 'Not a regular file or directory');
  const resolved = realpathSync(path);
  assert.ok(absoluteLocal(resolved), 'Network paths are not supported');
  if (!directory) assert.match(basename(resolved), /^(?:chrome-headless-shell|headless_shell)(?:\.exe)?$/i);
  return resolved;
}

async function withHeadless(pages, run) {
  const file = reviewedLocal(executable, false);
  const root = mkdtempSync(join(reviewedLocal(scratch, true), 'figure-state-'));
  let child, closed;
  try {
    for (const [name, bytes] of pages) writeFileSync(join(root, name), bytes, { flag: 'wx' });
    child = spawn(file, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
      '--disable-default-apps', '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
      `--user-data-dir=${join(root, 'profile')}`, 'about:blank'],
    { cwd: root, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    closed = new Promise(resolve => child.once('close', resolve));
    const browser = pipe(child);
    const { product } = await browser('Browser.getVersion');
    assert.match(product, /^HeadlessChrome\/\d+(?:\.\d+){3}$/);
    const { targetId } = await browser('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser('Target.attachToTarget', { targetId, flatten: true });
    assert.match(sessionId, /^[a-f\d]{32}$/i);
    const page = (method, params) => browser(method, params, sessionId);
    await page('Page.bringToFront');
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page('Emulation.setDeviceMetricsOverride', { width: 320, height: 480, deviceScaleFactor: 1, mobile: false });
    await run(page, name => pathToFileURL(join(root, name)).href, product);
    for (const name of pages.keys()) verify(name, readFileSync(join(root, name)));
  } finally {
    if (child) { child.kill(); await closed; }
    rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  }
}

function pipe(child) {
  const tx = child.stdio[3], rx = child.stdio[4];
  let id = 0, pending, failed, buffer = '';
  function fail(error) { failed ??= error; pending?.reject(failed); }
  child.on('error', fail);
  child.once('exit', code => fail(new Error(`Headless shell exited (${code})`)));
  tx.on('error', fail);
  rx.on('error', fail);
  rx.setEncoding('utf8').on('data', chunk => {
    try {
      buffer += chunk;
      assert.ok(buffer.length <= 131072, 'Headless response exceeds bound');
      for (let end; (end = buffer.indexOf('\0')) !== -1;) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.id !== pending?.id || !pending) continue;
        if (message.error) pending.reject(new Error(`Headless command failed (${message.error.code})`));
        else pending.resolve(message.result);
      }
    } catch (error) { fail(error); }
  });
  return async (method, params = {}, sessionId) => {
    if (failed) throw failed;
    assert.equal(pending, undefined, 'Commands must run sequentially');
    const request = { id: ++id, method, params, sessionId };
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        pending = { id, resolve, reject };
        timer = setTimeout(() => reject(new Error(`Headless timeout: ${method}`)), 4000);
        tx.write(`${JSON.stringify(request)}\0`);
      });
    } finally { clearTimeout(timer); pending = undefined; }
  };
}

// Positive text boxes must fit the viewport, remain legible, and not be transparent.
// This is a check of this fixed layout, not a general visibility or accessibility scanner.
const readFigure = `(() => {
  const f = document.querySelector('figure');
  const status = f.querySelector('[role]');
  const next = f.querySelector('#next');
  const readable = el => {
    if (!el || !el.getClientRects().length) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.visibility === 'visible' && s.opacity === '1' && parseFloat(s.fontSize) >= 16 &&
      ['rgb(34, 34, 34)', 'rgb(21, 69, 139)'].includes(s.color) &&
      getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)' &&
      r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  };
  const text = el => readable(el) ? el.innerText.trim() : null;
  return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
    state: f.dataset.state, caption: text(f.querySelector('figcaption')), role: status?.getAttribute('role') ?? null,
    message: text(status), action: text(next), control: next.tagName, focus: document.activeElement === next,
    help: text(f.querySelector('details[open] #help')),
    observations: [...f.querySelectorAll('[data-observation]')].map(el => [el.dataset.observation, text(el)]),
    marks: f.querySelectorAll('svg,canvas,meter,table').length, text: f.innerText };
})()`;

const copy = {
  empty: ['status', 'No readings match the Evening filter.', 'Clear the Evening filter', 'A'],
  unavailable: ['alert', 'Local gauge data could not be read.', 'Show how to restore local data', 'SUMMARY'],
};
function checkVisibleState(actual, expected) {
  assert.equal(actual.width, 320);
  assert.ok(actual.scrollWidth <= actual.width, 'horizontal overflow');
  assert.equal(actual.state, expected, 'wrong display state');
  assert.equal(actual.caption, 'Evening filter · rainfall (mm)');
  assert.deepEqual([actual.role, actual.message, actual.action, actual.control], copy[expected], 'wrong or unreadable state copy/action');
}
function checkNoMeasurement(actual) {
  assert.deepEqual(actual.observations, [], 'non-observation displayed as an observation');
  assert.equal(actual.marks, 0, 'non-observation displayed as a plotted mark');
  assert.doesNotMatch(actual.text, /\b0\s*mm\b/i, 'non-observation displayed as measured zero');
}

test('display assertions reject swapped state, missing next action and invented zero independently', () => {
  const sample = { width: 320, scrollWidth: 320, state: 'empty', caption: 'Evening filter · rainfall (mm)',
    role: 'status', message: 'No readings match the Evening filter.', action: 'Clear the Evening filter', control: 'A',
    observations: [], marks: 0, text: 'No readings match the Evening filter.' };
  checkVisibleState(sample, 'empty'); checkNoMeasurement(sample);
  assert.throws(() => checkVisibleState(sample, 'unavailable'), /wrong display state/);
  assert.throws(() => checkVisibleState({ ...sample, action: null }, 'empty'), /wrong or unreadable/);
  assert.throws(() => checkNoMeasurement({ ...sample, text: 'Evening: 0 mm' }), /measured zero/);
});

test('fe3133c337a9 original and consolidated: rendered offline states, readable actions, and observed-zero control', {
  skip: !executable && !scratch && 'Set AIO_FIGURE_STATE_HEADLESS and AIO_FIGURE_STATE_SCRATCH to reviewed local paths',
  timeout: 60_000,
}, async t => {
  await withHeadless(load(), async (page, url, product) => {
    t.diagnostic(`${product}; 320×480 CSS pixels, offline; ${JSON.stringify(pins)}`);
    async function evaluate(expression) {
      const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(exceptionDetails, undefined, 'headless DOM query failed');
      assert.ok(Object.hasOwn(result, 'value'), 'missing headless observation');
      return result.value;
    }
    async function arrive(name) {
      for (let i = 0; i < 40; i++) {
        if (await evaluate(`location.href === ${JSON.stringify(url(name))} && document.readyState === 'complete'`)) return;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      assert.fail(`Never arrived at ${name}`);
    }
    async function open(name) {
      assert.equal((await page('Page.navigate', { url: url(name) })).errorText, undefined);
      await arrive(name);
    }
    async function key(key, windowsVirtualKeyCode) {
      const params = { key, code: key, windowsVirtualKeyCode };
      await page('Input.dispatchKeyEvent', key === 'Enter' ? { ...params, type: 'keyDown', text: '\r' } : { ...params, type: 'rawKeyDown' });
      await page('Input.dispatchKeyEvent', { ...params, type: 'keyUp' });
    }
    const read = () => evaluate(readFigure);

    // Original: exercise both seeded rendered states and their distinct visible next actions.
    await open('empty.html');
    const empty = await read();
    checkVisibleState(empty, 'empty');
    await key('Tab', 9);
    assert.equal((await read()).focus, true);
    await key('Enter', 13);
    await arrive('all.html');
    const observed = await read();
    await open('unavailable.html');
    const unavailable = await read();
    checkVisibleState(unavailable, 'unavailable');
    assert.equal(unavailable.help, null);
    await key('Tab', 9);
    assert.equal((await read()).focus, true);
    await key('Enter', 13);
    const recovery = await read();
    assert.equal(recovery.help, 'Restore the saved gauge readings file, then reopen the figure.');
    checkVisibleState(recovery, 'unavailable');

    // Consolidated: neither message nor disclosure is a substitute for a measurement.
    for (const state of [empty, unavailable, recovery]) checkNoMeasurement(state);
    assert.equal(observed.state, 'observed');
    assert.equal(observed.caption, 'All readings · rainfall (mm)');
    assert.deepEqual(observed.observations, [['morning', 'Morning: 0 mm']]);
  });
});
