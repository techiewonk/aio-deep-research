import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Fixed first-party data. The static reference is frozen separately from the renderer.
export const ledger = Object.freeze({
  P01: Object.freeze(['P01 4 mm', 'P02 7 mm']),
  P03: Object.freeze(['P03 12 mm', 'P04 15 mm']),
});
const staticView = `<figure id="reference"><figcaption>Frozen static view: P03</figcaption>
<svg role="img" aria-label="P03 static readings" viewBox="0 0 220 56" width="220" height="56">
<rect x="0" y="5" width="72" height="8" rx="4" fill="currentColor"/><text x="98" y="14" fill="currentColor">P03 12 mm</text>
<rect x="0" y="32" width="90" height="8" rx="4" fill="currentColor"/><text x="98" y="41" fill="currentColor">P04 15 mm</text>
</svg></figure>`;
const hash = text => createHash('sha256').update(text).digest('hex');
export const optIn = ['AIO_TRUSTED_CHROMIUM', 'AIO_CHROMIUM_SCRATCH'];

function fixture(variant) {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="color-scheme" content="light dark"><title>Synthetic lengths</title>
<style>
body { font: 1rem system-ui; margin: 12px; } h1,h2 { font-size: 1rem; }
figure { margin: 12px 0; } meter { width: 80px; }
svg { display: block; max-width: 100%; } th,td { text-align: left; padding-right: 8px; }
#tip { display: none; } #point:hover + #tip, #point:focus + #tip { display: inline; }
</style>
<main><h1>Synthetic lengths</h1>
<div role="group" aria-label="Panel A subgroup filter">
<button id="P01" aria-pressed="false">P01</button>
<button id="P03" aria-pressed="false">P03</button>
</div>
<figure aria-labelledby="caption">
<figcaption id="caption"></figcaption>
<h2>Panel A · lengths</h2><div id="a"></div>
<button id="point" aria-describedby="tip">Inspect first point</button><span id="tip" role="tooltip"></span>
<h2>Panel B · same readings</h2><div id="b"></div>
</figure>
<p id="values" role="status"></p>
<table><caption>Alternative view</caption><thead><tr><th scope="col">Point</th><th scope="col">Length</th></tr></thead><tbody id="fallback"></tbody></table>
${staticView}
</main>
<script>
const data = ${JSON.stringify(ledger)};
const variant = ${JSON.stringify(variant)};
const el = id => document.getElementById(id);
const [first, second] = ['P01', 'P03'].map(el);
const trusted = [];
function render(group) {
  for (const button of [first, second]) button.setAttribute('aria-pressed', String(button.id === group));
  el('caption').textContent = 'Lengths (mm) — ' + group;
  el('values').textContent = data[group].join('; ');
  for (const panel of ['a', 'b']) {
    el(panel).replaceChildren(...data[group].map(row => {
      const item = document.createElement('div');
      const meter = document.createElement('meter');
      meter.max = 20;
      meter.value = Number(row.split(' ')[1]);
      meter.setAttribute('aria-label', row);
      item.append(row, ' ', meter);
      return item;
    }));
  }
  el('tip').textContent = variant === 'tooltip' && group === 'P03' ? 'P03 99 mm' : data[group][0];
  const alternate = variant === 'stale' ? 'P01' : group;
  el('fallback').replaceChildren(...data[alternate].map(row => {
    const tr = document.createElement('tr');
    const [id, number, unit] = row.split(' ');
    for (const text of [id, number + ' ' + unit]) tr.insertCell().textContent = text;
    return tr;
  }));
}
for (const button of [first, second]) button.addEventListener('click', e => {
  trusted.push({ id: button.id, trusted: e.isTrusted, detail: e.detail });
  render(button.id);
});
render(variant === 'start' ? 'P03' : 'P01');
</script></html>`;
}

// NUL-framed private DevTools pipe, adapted from the checkout's mobile keyboard probe.
function connect(browser) {
  const input = browser.stdio[3];
  const output = browser.stdio[4];
  const pending = new Map();
  const events = new Map();
  let buffer = '';
  let received = 0;
  let sequence = 0;
  let failure;
  const stop = error => {
    failure ??= error;
    for (const waiters of [pending, events]) for (const finish of waiters.values()) finish(failure);
  };
  browser.on('error', stop);
  browser.on('exit', () => stop(new Error('Chromium exited')));
  input.on('error', stop);
  output.on('error', stop);
  output.setEncoding('utf8').on('data', chunk => {
    received += Buffer.byteLength(chunk);
    if (received > 1024 * 1024) {
      stop(new Error('DevTools output exceeded 1 MiB'));
      browser.kill();
      return;
    }
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      try {
        const response = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (response.id) pending.get(response.id)?.(response.error && new Error(response.error.message), response.result);
        else events.get(`${response.sessionId}:${response.method}`)?.(null, response.params);
      } catch (error) {
        stop(error);
        browser.kill();
        return;
      }
    }
  });
  function wait(map, key) {
    if (failure) return Promise.reject(failure);
    return new Promise((resolveWait, reject) => {
      const timer = setTimeout(() => map.get(key)?.(new Error(`DevTools timeout: ${key}`)), 5000);
      map.set(key, (error, result) => {
        clearTimeout(timer);
        map.delete(key);
        if (error) reject(error); else resolveWait(result);
      });
    });
  }
  return {
    send(method, params = {}, sessionId) {
      const id = ++sequence;
      const result = wait(pending, id);
      if (!failure) input.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
      return result;
    },
    event(method, sessionId) { return wait(events, `${sessionId}:${method}`); },
  };
}

const snapshot = `(() => {
  const el = id => document.getElementById(id);
  const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
  const panel = id => Array.from(el(id).querySelectorAll('meter'), m => ({
    label: m.getAttribute('aria-label'), value: m.value,
    visible: visible(m) && m.getBoundingClientRect().width > 0,
    text: m.parentElement.innerText.trim(),
  }));
  return {
    width: innerWidth, contentWidth: document.documentElement.scrollWidth,
    online: navigator.onLine, resources: performance.getEntriesByType('resource').length,
    active: Array.from(document.querySelectorAll('button[aria-pressed="true"]'), b => b.id),
    a: panel('a'), b: panel('b'), caption: el('caption').innerText,
    values: el('values').innerText, tooltip: visible(el('tip')) ? el('tip').innerText : null,
    fallback: Array.from(el('fallback').rows, r => Array.from(r.cells, c => c.innerText).join(' ')),
    staticRows: Array.from(document.querySelectorAll('#reference svg text'), n => n.textContent),
    staticVisible: visible(document.querySelector('#reference svg')),
    focus: document.activeElement.id || document.activeElement.tagName,
    clicks: trusted.slice(),
  };
})()`;
const cases = [
  { name: 'narrow-keyboard', width: 320, variant: 'control' },
  { name: 'narrow-hover', width: 320, variant: 'control', hover: true },
  { name: 'group-change', width: 360, variant: 'control' },
  { name: 'changed-tooltip', width: 320, variant: 'tooltip' },
  { name: 'stale-alternate', width: 320, variant: 'stale' },
  { name: 'wrong-start', width: 320, variant: 'start' },
];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function keyboardFixtureHashes() {
  return {
    ledger: hash(JSON.stringify(ledger)), staticView: hash(staticView),
    builds: Object.fromEntries(['control', 'tooltip', 'stale', 'start'].map(variant => [variant, hash(fixture(variant))])),
  };
}

async function replay(send, observe, { name, width, variant, hover }) {
  const html = fixture(variant);
  const receipt = { name, width, buildSha256: hash(html), expectedStart: 'P01', target: 'P03',
    keys: [], issues: [] };
  const expect = (id, actual, expected) => {
    if (!same(actual, expected)) receipt.issues.push({ id, actual, expected });
  };
  const report = () => ({ ...receipt, status: receipt.issues.length ? 'failed' : 'passed' });
  await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
  const [navigation] = await Promise.all([
    send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` }),
    observe(),
  ]);
  if (navigation.errorText) throw new Error(`Local fixture navigation failed: ${navigation.errorText}`);
  const read = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(`Read-only browser observation failed: ${exceptionDetails.text}`);
    return result.value;
  };
  const press = async (key, windowsVirtualKeyCode) => {
    receipt.keys.push(key);
    for (const type of ['keyDown', 'keyUp']) {
      const text = type === 'keyDown' && key === 'Enter' ? '\r' : undefined;
      await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode, text, unmodifiedText: text });
    }
  };
  const environment = state => {
    expect('viewport', state.width, width);
    expect('horizontal-overflow', state.contentWidth, width);
    expect('network-online', state.online, false);
    expect('external-resources', state.resources, 0);
  };
  const rendered = (state, group) => {
    const rows = ledger[group];
    const meters = rows.map(label => ({ label, value: Number(label.split(' ')[1]), visible: true, text: label }));
    expect('panel-a', state.a, meters);
    expect('panel-b', state.b, meters);
    expect('caption', state.caption, `Lengths (mm) — ${group}`);
    expect('values', state.values, rows.join('; '));
    expect('static-visible', state.staticVisible, true);
    expect('static-values', state.staticRows, ledger.P03);
  };
  receipt.before = await read(snapshot);
  environment(receipt.before);
  expect('start-filter-mismatch', receipt.before.active, [receipt.expectedStart]);
  if (receipt.issues.length) return { ...receipt, status: 'rejected' };
  rendered(receipt.before, receipt.expectedStart);
  expect('initial-alternate-values', receipt.before.fallback, ledger.P01);
  expect('initial-clicks', receipt.before.clicks, []);
  expect('initial-focus', receipt.before.focus, 'BODY');
  await press('Tab', 9);
  receipt.focusPath = [await read('document.activeElement.id')];
  await press('Tab', 9);
  receipt.focusPath.push(await read('document.activeElement.id'));
  expect('filter-focus-path', receipt.focusPath, ['P01', 'P03']);
  await press('Enter', 13);
  const selected = await read(snapshot);
  expect('before-inspection-tooltip-hidden', selected.tooltip, null);
  if (hover) {
    const { x, y } = await read(`(() => {
      const r = document.getElementById('point').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    // Move only: the value must become visible without focusing or clicking the point.
  } else {
    await press('Tab', 9);
  }
  receipt.after = await read(snapshot);
  environment(receipt.after);
  expect('point-focus', receipt.after.focus, hover ? 'P03' : 'point');
  expect('end-filter', receipt.after.active, [receipt.target]);
  expect('trusted-keyboard-activation', receipt.after.clicks, [{ id: receipt.target, trusted: true, detail: 0 }]);
  rendered(receipt.after, receipt.target);
  expect('tooltip-mismatch', receipt.after.tooltip, ledger.P03[0]);
  expect('alternate-view-values', receipt.after.fallback, ledger.P03);
  return report();
}

export async function checkNativeKeyboardFigure(chrome, scratch) {
  for (const [path, kind] of [[chrome, 'file'], [scratch, 'directory']]) {
    if (!path || !isAbsolute(path) || /^[\\/]{2}/.test(path)) throw new Error(`Select an explicit absolute local ${kind}`);
    const info = await stat(path);
    if (!(kind === 'file' ? info.isFile() : info.isDirectory())) throw new Error(`Expected a local ${kind}`);
  }
  const sandbox = await mkdtemp(join(scratch, 'native-keyboard-figure-'));
  let browser;
  let closed;
  let devtools;
  let watchdog;
  try {
    browser = spawn(chrome, [
      '--headless', '--remote-debugging-pipe', `--user-data-dir=${join(sandbox, 'profile')}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
      '--disable-quic', '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>', 'about:blank',
    ], { cwd: sandbox, shell: false, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    closed = new Promise(resolveClose => browser.once('close', resolveClose));
    watchdog = setTimeout(() => browser.kill(), 45000);
    devtools = connect(browser);
    const { product } = await devtools.send('Browser.getVersion');
    const results = [];
    for (const spec of cases) {
      const { targetId } = await devtools.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await devtools.send('Target.attachToTarget', { targetId, flatten: true });
      const send = (method, params) => devtools.send(method, params, sessionId);
      await send('Network.enable');
      await send('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
      await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
      await send('Page.enable');
      await send('Page.bringToFront');
      results.push(await replay(send, () => devtools.event('Page.loadEventFired', sessionId), spec));
      await devtools.send('Target.closeTarget', { targetId });
    }
    return { product, ledgerSha256: hash(JSON.stringify(ledger)), staticViewSha256: hash(staticView), results };
  } finally {
    clearTimeout(watchdog);
    if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
      const kill = setTimeout(() => browser.kill(), 1500);
      try {
        void devtools?.send('Browser.close').catch(() => {});
        await closed;
      } finally {
        clearTimeout(kill);
      }
    } else if (closed) await closed;
    await rm(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const receipt = await checkNativeKeyboardFigure(...optIn.map(key => process.env[key]));
    console.log(JSON.stringify(receipt, null, 2));
    const expected = ['passed:', 'passed:', 'passed:', 'failed:tooltip-mismatch',
      'failed:alternate-view-values', 'rejected:start-filter-mismatch'];
    if (!same(receipt.results.map(r => `${r.status}:${r.issues.map(i => i.id).join(',')}`), expected)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
