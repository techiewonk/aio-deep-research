import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

// Byte-for-byte copy of the isolated Antigravity focus-fixture.html (UTF-8, LF).
// No dependency on the original scratch directory when the test runs.
const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Cloverleaf Focus Fixture</title>
  <style>
    :root {
      color-scheme: light;
      font-family: system-ui, -apple-system, sans-serif;
      line-height: 1.5;
    }

    body {
      margin: 2rem auto;
      max-width: 44rem;
      padding: 0 1rem;
      color: #1a1a1a;
      background: #fafafa;
    }

    .skip-link {
      position: absolute;
      left: -9999px;
      top: 0.5rem;
      padding: 0.5rem 0.75rem;
      background: #111;
      color: #fff;
      text-decoration: none;
      border-radius: 4px;
    }

    .skip-link:focus {
      left: 1rem;
      z-index: 100;
    }

    :focus {
      outline: 3px solid #005fcc;
      outline-offset: 2px;
    }

    fieldset,
    section,
    main {
      background: #fff;
      border: 1px solid #d0d7de;
      border-radius: 6px;
      padding: 1rem 1.25rem;
      margin-bottom: 1.25rem;
    }

    .controls-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
      margin-top: 0.75rem;
    }

    button {
      padding: 0.5rem 0.9rem;
      font: inherit;
      border: 1px solid #6e7781;
      border-radius: 4px;
      background: #f6f8fa;
      cursor: pointer;
    }

    button:hover {
      background: #eaeef2;
    }

    dialog {
      max-width: 28rem;
      border: 2px solid #1a1a1a;
      border-radius: 8px;
      padding: 1.25rem;
    }

    dialog::backdrop {
      background: rgba(0, 0, 0, 0.45);
    }

    .wrong-target-box {
      border-style: dashed;
      border-color: #9a6700;
      background: #fff8c5;
    }

    code {
      background: #eff1f3;
      padding: 0.1rem 0.3rem;
      border-radius: 3px;
    }
  </style>
</head>
<body>
  <a id="skip-link" class="skip-link" href="#main-panel">Skip to Cloverleaf workbench</a>

  <header id="fixture-header">
    <h1 id="fixture-title">Cloverleaf Focus Fixture</h1>
    <p id="fixture-summary">
      Offline toy page for comparing dialog focus return in reference mode versus a deliberate broken focus target mode.
    </p>
  </header>

  <main id="main-panel" tabindex="-1">
    <fieldset id="mode-fieldset">
      <legend id="mode-legend">Focus Return Mode</legend>
      <div class="controls-row">
        <label for="mode-reference">
          <input id="mode-reference" type="radio" name="focus-mode" value="reference" checked>
          Reference (returns focus to opener)
        </label>
        <label for="mode-broken">
          <input id="mode-broken" type="radio" name="focus-mode" value="broken">
          Broken (sends focus to wrong target)
        </label>
        <button id="reset-fixture-btn" type="button">Reset fixture</button>
      </div>
      <p>Active mode: <strong id="mode-status">reference</strong></p>
    </fieldset>

    <section id="opener-section" aria-labelledby="opener-heading">
      <h2 id="opener-heading">Lantern Drawer Trigger</h2>
      <p id="opener-note">Activate the button below to open the native modal dialog.</p>
      <button id="dialog-opener" type="button">Open Lantern Drawer</button>
    </section>

    <section id="wrong-target-section" class="wrong-target-box" aria-labelledby="wrong-target-heading">
      <h2 id="wrong-target-heading">Detour Tray (Wrong Target Area)</h2>
      <p id="wrong-target-note">
        In broken mode, closing the dialog misdirects focus to the labelled button below instead of the opener.
      </p>
      <button id="wrong-focus-target" type="button">Detour Tray Anchor (Wrong Target)</button>
    </section>
  </main>

  <dialog id="fixture-dialog" aria-labelledby="dialog-title" aria-describedby="dialog-description">
    <h2 id="dialog-title">Lantern Drawer</h2>
    <p id="dialog-description">
      Synthetic modal dialog contents for the Cloverleaf focus fixture. Close with the button or Escape.
    </p>
    <div class="controls-row">
      <button id="dialog-inner-action" type="button">Inspect Pebble Slot</button>
      <button id="dialog-close" type="button">Close Lantern Drawer</button>
    </div>
  </dialog>

  <script>
    (function () {
      const modeReference = document.getElementById('mode-reference');
      const modeBroken = document.getElementById('mode-broken');
      const modeStatus = document.getElementById('mode-status');
      const resetButton = document.getElementById('reset-fixture-btn');
      const openerButton = document.getElementById('dialog-opener');
      const wrongTargetButton = document.getElementById('wrong-focus-target');
      const dialog = document.getElementById('fixture-dialog');
      const closeButton = document.getElementById('dialog-close');

      let lastOpener = openerButton;
      let isResetting = false;

      function getMode() {
        return modeBroken.checked ? 'broken' : 'reference';
      }

      function updateModeDisplay() {
        modeStatus.textContent = getMode();
      }

      modeReference.addEventListener('change', updateModeDisplay);
      modeBroken.addEventListener('change', updateModeDisplay);

      openerButton.addEventListener('click', function () {
        lastOpener = openerButton;
        if (!dialog.open) {
          dialog.showModal();
        }
      });

      closeButton.addEventListener('click', function () {
        if (dialog.open) {
          dialog.close('button');
        }
      });

      dialog.addEventListener('close', function () {
        if (isResetting) {
          isResetting = false;
          return;
        }

        if (getMode() === 'broken') {
          wrongTargetButton.focus();
        } else if (lastOpener && typeof lastOpener.focus === 'function') {
          lastOpener.focus();
        }
      });

      resetButton.addEventListener('click', function () {
        modeReference.checked = true;
        modeBroken.checked = false;
        updateModeDisplay();
        lastOpener = openerButton;

        if (dialog.open) {
          isResetting = true;
          dialog.close('reset');
        }
      });

      updateModeDisplay();
    })();
  </script>
</body>
</html>
`;
const fixtureSha256 = '86e849428a50d235e4f1059db33e9cf2edb14a854cb7dae161bb2761383c5286';
const chromium = process.env.AIO_TRUSTED_CHROMIUM;
const scratch = process.env.AIO_CHROMIUM_SCRATCH;

// Adapted from test/research-figure-audit/mobile-keyboard-observed-proof.test.mjs: private NUL-framed CDP pipe.
function connect(browser) {
  let buffer = '';
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  let disconnected;
  const stop = error => {
    disconnected ??= error;
    for (const finish of [...pending.values(), ...listeners.values()]) finish(disconnected);
  };
  browser.on('error', stop);
  browser.on('exit', () => stop(new Error('Chromium exited')));
  for (const pipe of [browser.stdio[3], browser.stdio[4]]) pipe.on('error', stop);
  browser.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    try {
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.id) pending.get(message.id)?.(message.error && new Error(message.error.message), message.result);
        else listeners.get(`${message.sessionId}:${message.method}`)?.(null, message.params);
      }
      if (buffer.length > 1024 * 1024) throw new Error('DevTools frame exceeded 1 MiB');
    } catch (error) {
      stop(error);
      browser.kill();
    }
  });
  function wait(map, key, label) {
    if (disconnected) return Promise.reject(disconnected);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => map.get(key)?.(new Error(`DevTools timed out: ${label}`)), 5000);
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
      if (disconnected) return Promise.reject(disconnected);
      const message = { id: ++id, method, params, sessionId };
      const reply = wait(pending, id, method);
      browser.stdio[3].write(JSON.stringify(message) + '\0');
      return reply;
    },
    event(method, sessionId) { return wait(listeners, `${sessionId}:${method}`, method); },
  };
}

async function observe({ send, event }, mode, closeWith) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    assert.equal(exceptionDetails, undefined, result.description);
    return result.value;
  };
  const expectedKeys = [];
  const press = async (key, windowsVirtualKeyCode, modifiers = 0) => {
    expectedKeys.push({ key, shift: modifiers === 8, trusted: true });
    for (const type of ['keyDown', 'keyUp']) {
      const text = type === 'keyDown' && key === 'Enter' ? '\r' : undefined;
      await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode, modifiers,
        text, unmodifiedText: text });
    }
  };
  const focus = () => evaluate('document.activeElement.id || document.activeElement.tagName');
  await call('Network.enable');
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call('Page.enable');
  await call('Page.bringToFront');
  const loaded = event('Page.loadEventFired', sessionId);
  const [navigation] = await Promise.all([
    call('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` }), loaded,
  ]);
  assert.equal(navigation.errorText, undefined);
  assert.equal(await evaluate('document.title'), 'Cloverleaf Focus Fixture');
  assert.equal(await evaluate('navigator.onLine'), false);
  await evaluate(`(() => {
    window.observedKeys = [];
    window.observedClicks = [];
    document.addEventListener('keydown', e => observedKeys.push({ key: e.key, shift: e.shiftKey, trusted: e.isTrusted }), true);
    document.addEventListener('click', e => {
      if (['dialog-opener', 'dialog-close'].includes(e.target.id)) {
        observedClicks.push({ id: e.target.id, trusted: e.isTrusted });
      }
    }, true);
    const dialog = document.getElementById('fixture-dialog');
    // Registered after the fixture's close handler: sample final focus, not the transient native restoration.
    window.observedClose = new Promise(resolve => dialog.addEventListener('close', () => resolve({
      open: dialog.open, returnValue: dialog.returnValue, focus: document.activeElement.id,
    }), { once: true }));
  })()`);

  const tabOrder = [await focus()];
  const tab = async () => { await press('Tab', 9); tabOrder.push(await focus()); };
  await tab(); // Skip link
  await tab(); // Checked reference radio
  let afterModeSelection = null;
  if (mode === 'broken') {
    await press('ArrowRight', 39);
    afterModeSelection = await focus();
    assert.equal(afterModeSelection, 'mode-broken');
  }
  assert.equal(await evaluate('document.getElementById("mode-status").textContent'), mode);
  await tab(); // Reset
  await tab(); // Opener
  await tab(); // Wrong target
  assert.deepEqual(tabOrder, ['BODY', 'skip-link', 'mode-reference', 'reset-fixture-btn', 'dialog-opener', 'wrong-focus-target']);
  await press('Tab', 9, 8);
  const beforeOpen = await focus();
  assert.equal(beforeOpen, 'dialog-opener');

  await press('Enter', 13);
  assert.equal(await evaluate('document.getElementById("fixture-dialog").matches(":modal")'), true);
  const dialogTabOrder = [await focus()];
  await press('Tab', 9);
  dialogTabOrder.push(await focus());
  assert.deepEqual(dialogTabOrder, ['dialog-inner-action', 'dialog-close']);
  if (closeWith === 'button') await press('Enter', 13);
  else await press('Escape', 27);
  const afterClose = await evaluate('window.observedClose');
  const expectedFocus = mode === 'broken' ? 'wrong-focus-target' : 'dialog-opener';
  assert.deepEqual(afterClose, { open: false, returnValue: closeWith === 'button' ? 'button' : '', focus: expectedFocus });
  assert.equal(await focus(), expectedFocus);
  assert.deepEqual(await evaluate('window.observedKeys'), expectedKeys);
  assert.deepEqual(await evaluate('window.observedClicks'), [
    { id: 'dialog-opener', trusted: true },
    ...(closeWith === 'button' ? [{ id: 'dialog-close', trusted: true }] : []),
  ]);
  await send('Target.closeTarget', { targetId });
  return { mode, closeWith, tabOrder, afterModeSelection, beforeOpen, dialogTabOrder, afterClose };
}

test('native Antigravity fixture: headless Chromium observes keyboard tab order and wrong dialog return', {
  skip: !(chromium && scratch) && 'Set AIO_TRUSTED_CHROMIUM and AIO_CHROMIUM_SCRATCH to opt in',
  timeout: 60000,
}, async t => {
  assert.ok(isAbsolute(chromium) && (await stat(chromium)).isFile(), 'Select a trusted preinstalled Chromium executable by absolute path');
  assert.ok(isAbsolute(scratch) && (await stat(scratch)).isDirectory(), 'Select an existing absolute disposable scratch directory');
  assert.equal(createHash('sha256').update(html).digest('hex'), fixtureSha256);
  const profile = await mkdtemp(join(scratch, 'native-gy-focus-'));
  let browser;
  let stopped;
  let devtools;
  try {
    browser = spawn(chromium, [
      '--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>', 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    stopped = once(browser, 'close');
    stopped.catch(() => {});
    devtools = connect(browser);
    const { product, userAgent } = await devtools.send('Browser.getVersion');
    assert.match(product, /^(?:HeadlessChrome|Chrome|Chromium)\/\d+/);
    t.diagnostic(JSON.stringify({ kind: 'automated-browser', executable: basename(chromium), product, userAgent,
      platform: process.platform, fixtureSha256, offline: true }));
    t.diagnostic(JSON.stringify({ kind: 'manual-keyboard-retest', status: 'not run' }));
    t.diagnostic(JSON.stringify({ kind: 'untested-combinations', browsers: 'all other browsers and devices',
      screenReaders: 'all browser/screen-reader combinations, including this browser with a screen reader' }));
    for (const mode of ['reference', 'broken']) {
      for (const closeWith of ['button', 'Escape']) {
        t.diagnostic(JSON.stringify({ kind: 'automated-observation', product, ...await observe(devtools, mode, closeWith) }));
      }
    }
  } finally {
    if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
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
