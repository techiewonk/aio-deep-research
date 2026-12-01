import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

// Fixed first-party fixture. No imports, application runtime, or external resources.
const html = `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Synthetic cohort results</title>
<style>@media (max-width: 480px) { #caution { display: none; } }</style>
<main>
  <h1>Cohort results</h1>
  <button id="filter">Filter to unmatched cohort</button>
  <section id="results" aria-label="Filtered results">
    <p id="count" role="status">1 result</p>
    <div id="explanation" hidden></div>
  </section>
  <figure>
    <figcaption>All-cohort count</figcaption>
    <meter aria-label="All-cohort count: 1 of 4" min="0" max="4" value="1">1 of 4</meter>
    <button id="chart" aria-expanded="false" aria-controls="detail">Show chart value</button>
    <p id="detail" hidden>1 of 4</p>
  </figure>
  <p id="caution">Caution: synthetic estimate; uncertainty is not quantified.</p>
  <button id="recovery" tabindex="-1" hidden>Clear filter</button>
  <button id="next">Next section</button>
</main>
<script>
  const el = id => document.getElementById(id);
  el('filter').onclick = () => { el('count').textContent = '0 results'; el('recovery').hidden = false; };
  el('recovery').onclick = () => { el('count').textContent = '1 result'; el('recovery').hidden = true; el('filter').focus(); };
  el('chart').onclick = () => { el('detail').hidden = false; el('chart').setAttribute('aria-expanded', 'true'); };
</script>
`;
const fixtureSha256 = 'f01e2f271b7e6d91e85077ffba075b317e0d66275ab469cc0993e79f097add2b';
const chrome = process.env.AIO_TRUSTED_CHROMIUM;
const scratch = process.env.AIO_CHROMIUM_SCRATCH;

// NUL-framed DevTools pipe, not an HTTP debugging endpoint.
function connect(browser) {
  let buffer = '';
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  const rejectAll = error => {
    for (const finish of [...pending.values(), ...listeners.values()]) finish(error);
  };
  browser.on('error', rejectAll);
  browser.on('exit', () => rejectAll(new Error('Chromium exited')));
  for (const pipe of [browser.stdio[3], browser.stdio[4]]) pipe.on('error', rejectAll);
  browser.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    if (buffer.length > 1024 * 1024) {
      rejectAll(new Error('DevTools frame exceeded 1 MiB'));
      browser.kill();
      return;
    }
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.id) {
        pending.get(message.id)?.(message.error && new Error(message.error.message), message.result);
      } else {
        listeners.get(`${message.sessionId}:${message.method}`)?.(null, message.params);
      }
    }
  });
  function wait(map, key) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => map.get(key)?.(new Error(`DevTools timed out: ${key}`)), 5000);
      map.set(key, (error, result) => {
        clearTimeout(timer);
        map.delete(key);
        if (error) reject(error);
        else resolve(result);
      });
    });
  }
  return {
    send(method, params = {}, sessionId) {
      const message = { id: ++id, method, params, sessionId };
      const reply = wait(pending, id);
      browser.stdio[3].write(JSON.stringify(message) + '\0');
      return reply;
    },
    event(method, sessionId) { return wait(listeners, `${sessionId}:${method}`); },
  };
}

test('narrow synthetic results: Chromium observes chart focus and three journey defects', {
  skip: !(chrome && scratch) && 'Select a trusted preinstalled Chromium and a scratch directory to opt in',
  timeout: 30000,
}, async t => {
  assert.ok(isAbsolute(chrome) && (await stat(chrome)).isFile(), 'Use an absolute Chromium executable path');
  assert.ok(isAbsolute(scratch) && (await stat(scratch)).isDirectory(), 'Use an absolute scratch directory path');
  assert.equal(createHash('sha256').update(html).digest('hex'), fixtureSha256);
  const profile = await mkdtemp(join(scratch, 'mobile-keyboard-'));
  let browser;
  let stopped;
  let devtools;
  try {
    browser = spawn(chrome, [
      '--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
      '--no-first-run', '--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--disable-extensions', '--disable-default-apps',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>', 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    stopped = once(browser, 'close');
    stopped.catch(() => {}); // A spawn error is also surfaced by the pending DevTools call.
    devtools = connect(browser);
    const { send, event } = devtools;
    const { product } = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const evaluate = async expression => {
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(exceptionDetails, undefined, result.description);
      return result.value;
    };
    const resize = width => call('Emulation.setDeviceMetricsOverride', {
      width, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    const press = async (key, windowsVirtualKeyCode, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) {
        const text = type === 'keyDown' && key === 'Enter' ? '\r' : undefined;
        await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode, modifiers,
          text, unmodifiedText: text });
      }
    };
    const focus = () => evaluate('document.activeElement.id || document.activeElement.tagName');

    await call('Network.enable');
    await call('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    await call('Page.enable');
    await call('Page.bringToFront');
    await resize(800);
    const [navigation] = await Promise.all([
      call('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` }),
      event('Page.loadEventFired', sessionId),
    ]);
    assert.equal(navigation.errorText, undefined);
    const readDisplay = id => evaluate(`(() => {
      const node = document.getElementById(${JSON.stringify(id)});
      const style = getComputedStyle(node);
      return { display: style.display, visibility: style.visibility, boxes: node.getClientRects().length };
    })()`);
    const desktopCaution = await readDisplay('caution');
    assert.equal(await evaluate('innerWidth'), 800);
    assert.deepEqual(desktopCaution, { display: 'block', visibility: 'visible', boxes: 1 });
    await resize(360);
    assert.equal(await evaluate('innerWidth'), 360);
    assert.equal(await evaluate('navigator.onLine'), false);

    await evaluate(`document.addEventListener('click', e => {
      if (e.isTrusted) (window.trustedClicks ??= []).push(e.target.id);
    }, true)`);
    const initialCount = await evaluate('document.getElementById("count").textContent');
    assert.equal(initialCount, '1 result');
    const focusPath = [await focus()];
    await press('Tab', 9);
    focusPath.push(await focus());
    assert.equal(focusPath.at(-1), 'filter');
    await press('Enter', 13);
    const empty = await evaluate(`({
      count: document.getElementById('count').textContent,
      renderedText: document.getElementById('results').innerText.trim(),
    })`);
    assert.deepEqual(empty, { count: '0 results', renderedText: '0 results' });
    const explanation = await readDisplay('explanation');
    assert.equal(explanation.boxes, 0);
    const narrowCaution = await readDisplay('caution');
    assert.deepEqual(narrowCaution, { display: 'none', visibility: 'visible', boxes: 0 });
    const recovery = await readDisplay('recovery');
    assert.deepEqual(recovery, { display: 'inline-block', visibility: 'visible', boxes: 1 });
    assert.equal(await evaluate('document.getElementById("recovery").disabled'), false);

    await press('Tab', 9);
    focusPath.push(await focus());
    assert.equal(focusPath.at(-1), 'chart');
    assert.equal((await readDisplay('detail')).boxes, 0);
    await press('Enter', 13);
    const value = await evaluate('document.getElementById("detail").innerText');
    assert.equal(value, '1 of 4');
    assert.equal((await readDisplay('detail')).boxes, 1);
    await press('Tab', 9);
    focusPath.push(await focus());
    await press('Tab', 9, 8); // Shift+Tab
    focusPath.push(await focus());
    assert.deepEqual(focusPath, ['BODY', 'filter', 'chart', 'next', 'chart']);
    assert.deepEqual(await evaluate('window.trustedClicks'), ['filter', 'chart']);
    t.diagnostic(JSON.stringify({ product, fixtureSha256, width: 360, focusPath,
      empty, explanation, desktopCaution, narrowCaution, recovery, value }));
  } finally {
    if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
      // Browser.close may disconnect the pipe before replying. Bound the shutdown wait.
      const kill = setTimeout(() => browser.kill(), 1500);
      try {
        await Promise.race([stopped, devtools?.send('Browser.close') ?? stopped]).catch(() => {});
        await stopped?.catch(() => {});
      } finally {
        clearTimeout(kill);
      }
    }
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
