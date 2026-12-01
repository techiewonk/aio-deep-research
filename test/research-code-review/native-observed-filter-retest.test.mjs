import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const chromium = process.env.AIO_TRUSTED_CHROMIUM;
const scratchRoot = process.env.AIO_CHROMIUM_SCRATCH;
const checker = fileURLToPath(new URL('../../skills/research-code-review/scripts/check-review-receipt.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const cap = 1024 * 1024;

// Fixed first-party data pages: no JS, imports, user data, or subresources.
// Only the label differs between builds. Native radios select the plotted count.
const fixture = restored => `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Synthetic study results</title>
<style>
#count-a, #count-b { display: none }
#point-a:checked ~ #count-a, #point-b:checked ~ #count-b { display: block }
</style>
<main>
<h1>Synthetic study results</h1>
<button id="before" type="button">Results overview</button>
<fieldset id="filters">
  <legend>Filter results</legend>
  ${restored ? '<label for="complete">Complete visits only</label>' : ''}<input id="complete" type="checkbox" tabindex="-1">
  <label for="paired">Paired visits only</label><input id="paired" type="checkbox" tabindex="-1">
</fieldset>
<figure>
  <figcaption>Visit count plot</figcaption>
  <input id="point-a" type="radio" name="point" checked><label for="point-a">Visit A</label>
  <input id="point-b" type="radio" name="point"><label for="point-b">Visit B</label>
  <p id="count-a">Visit A: <meter min="0" max="4" value="1" aria-label="Visit A: 1 of 4">1</meter> of 4</p>
  <p id="count-b">Visit B: <meter min="0" max="4" value="3" aria-label="Visit B: 3 of 4">3</meter> of 4</p>
</figure>
<button id="modal-opener" commandfor="filter-help" command="show-modal" type="button">Filter help</button>
<button id="after" type="button">Next section</button>
<dialog id="filter-help" aria-labelledby="help-heading">
  <h2 id="help-heading">Filter help</h2>
  <button commandfor="filter-help" command="close" type="button">Close help</button>
</dialog>
</main>
`;
const baselinePin = 'f27c999311ce3542fa7335e30e4d3f721675a25b023e7b99f08bc6e638dc4051';
const restoredPin = '12151e4ee838ab3486596f89f18c90850be930129dc2883775b248b6cc69fee7';

function localPath(selected, isFile, label) {
  const localAbsolute = value => isAbsolute(value) && (process.platform === 'win32'
    ? /^[A-Za-z]:[\\/]/u.test(value) : !value.startsWith('//'));
  assert.ok(localAbsolute(selected), `Select an absolute local ${label} path`);
  const path = realpathSync(selected);
  assert.ok(localAbsolute(path), `${label} must resolve to a local path`);
  assert.ok(isFile ? statSync(path).isFile() : statSync(path).isDirectory(), `Select an existing ${label}`);
  if (isFile && process.platform === 'win32') assert.match(path, /\.exe$/iu);
  return path;
}

// Adapted from the private NUL-framed CDP pipe in test/research-pilot-readiness/native-gy-focus-recovery.test.mjs.
// No debugging TCP port and no Runtime.evaluate or script injection.
function connect(browser) {
  let buffer = '';
  let id = 0;
  let disconnected;
  const pending = new Map();
  const listeners = new Map();
  function stop(error) {
    disconnected ??= error;
    for (const finish of [...pending.values(), ...listeners.values()]) finish(disconnected);
  }
  browser.on('error', stop);
  browser.on('exit', () => stop(new Error('Chromium exited')));
  for (const pipe of [browser.stdio[3], browser.stdio[4]]) pipe.on('error', stop);
  browser.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    try {
      assert.ok(buffer.length <= cap, 'DevTools frame exceeded the output limit');
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.id) pending.get(message.id)?.(message.error && new Error(message.error.message), message.result);
        else listeners.get(`${message.sessionId}:${message.method}`)?.(null, message.params);
      }
    } catch (error) {
      stop(error);
      browser.kill();
    }
  });
  function wait(map, key, label) {
    if (disconnected) return Promise.reject(disconnected);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => map.get(key)?.(new Error(`DevTools timed out: ${label}`)), 5_000);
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

async function observe(devtools, html, restored) {
  const { targetId } = await devtools.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await devtools.send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => devtools.send(method, params, sessionId);
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
  await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call('Page.enable');
  await call('Page.bringToFront');
  const loaded = devtools.event('Page.loadEventFired', sessionId);
  const [navigation] = await Promise.all([
    call('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` }), loaded,
  ]);
  assert.equal(navigation.errorText, undefined);
  await call('DOM.enable');
  const { root: { nodeId: root } } = await call('DOM.getDocument');
  await call('CSS.enable');
  const query = async selector => (await call('DOM.querySelector', { nodeId: root, selector })).nodeId;
  const attributes = async nodeId => {
    const { attributes: pairs } = await call('DOM.getAttributes', { nodeId });
    return Object.fromEntries(Array.from({ length: pairs.length / 2 }, (_, i) => pairs.slice(i * 2, i * 2 + 2)));
  };
  const focus = async () => {
    const nodeId = await query(':focus');
    return nodeId ? (await attributes(nodeId)).id : null;
  };
  async function rendered(nodeId) {
    const { computedStyle } = await call('CSS.getComputedStyleForNode', { nodeId });
    const style = Object.fromEntries(computedStyle.map(({ name, value }) => [name, value]));
    if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
    const { model } = await call('DOM.getBoxModel', { nodeId });
    return model.width > 0 && model.height > 0;
  }
  async function press(key, windowsVirtualKeyCode, modifiers = 0) {
    for (const type of ['rawKeyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode, modifiers });
    }
  }
  const tab = async (reverse = false) => { await press('Tab', 9, reverse ? 8 : 0); return focus(); };
  const label = await query('label[for="complete"]');
  const complete = await query('#complete');
  const { nodes: [namedControl] } = await call('Accessibility.getPartialAXTree', { nodeId: complete, fetchRelatives: false });
  assert.equal(namedControl.role.value, 'checkbox');
  const name = namedControl.name?.value ?? '';
  const visibleLabel = Boolean(label) && await rendered(label);
  assert.equal(visibleLabel, restored);
  assert.equal(name, restored ? 'Complete visits only' : '');
  if (restored) {
    const { outerHTML } = await call('DOM.getOuterHTML', { nodeId: label });
    assert.equal(outerHTML, '<label for="complete">Complete visits only</label>');
  }
  const { nodeIds } = await call('DOM.querySelectorAll', { nodeId: root, selector: '#filters input' });
  const controls = [];
  for (const nodeId of nodeIds) {
    const { id, disabled } = await attributes(nodeId);
    assert.equal(disabled, undefined);
    assert.equal(await rendered(nodeId), true);
    controls.push(id);
  }
  assert.deepEqual(controls, ['complete', 'paired']);

  assert.equal(await focus(), null);
  const forward = [await tab(), await tab()];
  assert.deepEqual(forward, ['before', 'point-a']);
  async function plot() {
    const selected = (await attributes(await query('input[name="point"]:checked'))).id;
    const shown = [];
    for (const datum of ['count-a', 'count-b']) {
      if (await rendered(await query(`#${datum}`))) {
        const { value, max } = await attributes(await query(`#${datum} meter`));
        shown.push({ datum, value, max });
      }
    }
    return { selected, shown };
  }
  const initialPlot = await plot();
  assert.deepEqual(initialPlot, { selected: 'point-a', shown: [{ datum: 'count-a', value: '1', max: '4' }] });
  await press('ArrowRight', 39);
  const selectedPlot = await plot();
  assert.equal(await focus(), 'point-b');
  assert.deepEqual(selectedPlot, { selected: 'point-b', shown: [{ datum: 'count-b', value: '3', max: '4' }] });
  forward.push(await tab(), await tab());
  assert.deepEqual(forward, ['before', 'point-a', 'modal-opener', 'after']);
  const reverse = [await tab(true), await tab(true), await tab(true)];
  assert.deepEqual(reverse, ['modal-opener', 'point-b', 'before']);
  const skippedFilters = controls.filter(id => !forward.includes(id) && !reverse.includes(id));
  assert.deepEqual(skippedFilters, controls);
  assert.equal(await query('#filter-help[open]'), 0); // No modal interaction in this scoped run.
  await devtools.send('Target.closeTarget', { targetId });
  return { sha256: sha(html), visibleLabel, name, forward, reverse, initialPlot, selectedPlot, skippedFilters };
}

function checkReceipt(dir, env, before, after, html) {
  const artifact = join(dir, 'restored.html');
  const receiptPath = join(dir, 'receipt.json');
  writeFileSync(artifact, html, { flag: 'wx' });
  const receipt = {
    schemaVersion: 1, kind: 'code-review-receipt', scope: { id: 'synthetic-results', kind: 'file', sha256: after.sha256 },
    checks: [
      { id: 'visible-label', required: true, scopeSha256: after.sha256, status: 'passed',
        reason: `Chromium: label absent on ${before.sha256}, then rendered and named ${after.name} on current bytes.` },
      { id: 'keyboard-filter', required: true, scopeSha256: after.sha256, status: 'failed',
        reason: `Tab and Shift+Tab bypassed rendered controls: ${after.skippedFilters.join(', ')}.` },
      { id: 'modal-path', required: true, scopeSha256: after.sha256, status: 'not-run',
        reason: 'Modal entry, exit and focus return were not exercised.' },
    ],
    findings: [
      { id: 'missing-label', severity: 'blocking', status: 'resolved', location: '#complete', evidence: 'No rendered label on baseline.',
        resolution: { scopeSha256: after.sha256, checkId: 'visible-label', evidence: `Rendered label; Chromium AX name: ${after.name}.` } },
      { id: 'filter-reachability', severity: 'blocking', status: 'open', location: '#filters',
        evidence: `Rendered but omitted from both keyboard traces: ${after.skippedFilters.join(', ')}.` },
      { id: 'modal-focus-return', severity: 'blocking', status: 'open', location: '#filter-help', evidence: 'Modal focus return not observed.' },
    ],
  };
  function run(path, record) {
    const bytes = JSON.stringify(record);
    writeFileSync(path, bytes, { flag: 'wx' });
    const result = spawnSync(process.execPath, [checker, artifact, path], {
      cwd: dir, env, shell: false, windowsHide: true, timeout: 5_000, maxBuffer: cap, encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.stderr, '');
    assert.equal(result.status, 1);
    const report = JSON.parse(result.stdout);
    assert.equal(report.observedSha256, after.sha256);
    assert.equal(report.receiptSha256, sha(bytes));
    assert.equal(report.status, 'not-ready');
    assert.deepEqual(report.reasons, ['required-check-unfinished', 'blocking-finding-unresolved']);
    return report;
  }
  const report = run(receiptPath, receipt);
  const statuses = rows => rows.map(({ id, status }) => [id, status]);
  assert.deepEqual(statuses(report.checks), [['visible-label', 'passed'], ['keyboard-filter', 'failed'], ['modal-path', 'not-run']]);
  assert.deepEqual(statuses(report.findings), [
    ['missing-label', 'closure-recorded'], ['filter-reachability', 'open'], ['modal-focus-return', 'open'],
  ]);
  // Deliberate negative control: an exit/return assertion cannot be supported by a not-run check.
  const modal = receipt.findings[2];
  modal.status = 'resolved';
  modal.resolution = { scopeSha256: after.sha256, checkId: 'modal-path', evidence: 'Unsupported closure attempt.' };
  const rejected = run(join(dir, 'unsupported-closure.json'), receipt);
  assert.equal(rejected.findings.find(row => row.id === modal.id).status, 'closure-unverified');
  return report;
}

async function stopBrowser(browser, exited, devtools) {
  if (!browser?.pid) return;
  let watchdog;
  let deadline;
  try {
    watchdog = setTimeout(() => browser.kill(), 1_000);
    const bounded = new Promise((_, reject) => {
      deadline = setTimeout(() => reject(new Error('Chromium did not exit')), 5_000);
    });
    if (browser.exitCode === null && browser.signalCode === null) {
      void devtools?.send('Browser.close').catch(() => {});
    }
    await Promise.race([exited, bounded]);
  } finally {
    clearTimeout(watchdog);
    clearTimeout(deadline);
  }
}

test('711143dd9f9e / b6d9fe92dc6f: native visible-label retest and keyboard filter review', {
  skip: !(chromium && scratchRoot) && 'Open: select AIO_TRUSTED_CHROMIUM and AIO_CHROMIUM_SCRATCH',
  timeout: 50_000,
}, async t => {
  assert.equal(sha(fixture(false)), baselinePin);
  assert.equal(sha(fixture(true)), restoredPin);
  const exe = localPath(chromium, true, 'trusted preinstalled Chromium executable');
  const dir = mkdtempSync(join(localPath(scratchRoot, false, 'disposable scratch directory'), 'native-filter-retest-'));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(SystemRoot|WINDIR|SystemDrive|ProgramData|ProgramFiles|ProgramFiles\(x86\)|USERPROFILE|APPDATA|LOCALAPPDATA|HOME|PATH)$/i.test(key))), TMP: dir, TEMP: dir, TMPDIR: dir };
  let browser, exited, devtools, watchdog;
  try {
    browser = spawn(exe, [
      '--headless', '--remote-debugging-pipe', `--user-data-dir=${join(dir, 'profile')}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
      '--disable-quic', '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>', 'about:blank',
    ], { cwd: dir, env, shell: false, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    exited = once(browser, 'close');
    exited.catch(() => {});
    watchdog = setTimeout(() => browser.kill(), 25_000);
    devtools = connect(browser);
    const { product } = await devtools.send('Browser.getVersion');
    assert.match(product, /^(?:HeadlessChrome|Chrome|Chromium)\/\d+/u);
    const baseline = await observe(devtools, fixture(false), false);
    const restored = await observe(devtools, fixture(true), true);
    assert.notEqual(baseline.sha256, restored.sha256);
    const report = checkReceipt(dir, env, baseline, restored, fixture(true));
    t.diagnostic(JSON.stringify({ product, executable: basename(exe), platform: process.platform,
      baseline, restored, receiptSha256: report.receiptSha256, checks: report.checks, findings: report.findings,
      bundleBudget: 'unknown', bundleMeasurement: 'not run', modalFocusPath: 'not run',
      manualKeyboard: 'not run', assistiveTechnology: 'not run', userObservations: 'not run' }));
  } finally {
    clearTimeout(watchdog);
    try { await stopBrowser(browser, exited, devtools); }
    finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  }
});
