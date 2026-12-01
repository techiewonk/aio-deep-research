import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join, parse } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

// Fixed first-party fixture. The only fetch is a local data URL with a pre-aborted
// signal. No third-party code, live service, or runtime-supplied page content.
const html = String.raw`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Synthetic reading report</title>
<style>
  body { font: 16px system-ui; margin: 12px; color: #111; background: #fff; }
  figure { margin: 12px 0; }
  #results { min-height: 28px; border: 1px solid #555; }
  #results p { margin: 3px; }
  table { border-collapse: collapse; }
  th, td { padding: 1px 6px; text-align: left; }
  .row { color: #111; background: #fff; border: 1px solid #555; box-shadow: none; }
  .row[aria-pressed="true"] { background: #ddd; }
  :focus-visible { outline: 3px solid #111; outline-offset: 2px; }
  @media (max-width: 480px) {
    #uncertainty { display: none; }
    .row:focus-visible { background: #ddd; outline: none; }
  }
</style>
<main>
  <h1>Synthetic reading report</h1>
  <button id="fetch">Load details</button>
  <section id="results">
    <p id="result-text">Details not yet requested.</p>
  </section>
  <button id="retry" hidden>Restore cached result</button>
  <figure id="figure">
    <figcaption>Matched readings</figcaption>
    <meter id="measure" aria-label="Matched readings" min="0" max="8" value="3">3 of 8</meter>
    <details id="chart"><summary id="chart-summary">Inspect chart value</summary><p>3 of 8</p></details>
  </figure>
  <p id="uncertainty">Uncertainty: the eight readings are simulated.</p>
  <button id="source" aria-controls="source-table" aria-expanded="false">Open chart source table</button>
  <button id="reopen" aria-controls="caveat" aria-expanded="false">Reopen caveat</button>
  <table id="source-table" hidden><caption>Chart source</caption><tbody><tr><th scope="row">Matched</th><td>3</td></tr><tr><th scope="row">Total</th><td>8</td></tr></tbody></table>
  <p id="caveat" hidden>Uncertainty: the eight readings are simulated.</p>
  <table><caption>Reading groups</caption><thead><tr><th scope="col">Group</th><th scope="col">Count</th></tr></thead>
    <tbody>
      <tr><td><button id="row-a" class="row" aria-pressed="true">A</button></td><td>1</td></tr>
      <tr><td><button id="row-b" class="row" aria-pressed="false">B</button></td><td>2</td></tr>
      <tr><td><button id="row-c" class="row" aria-pressed="false">C</button></td><td>1</td></tr>
      <tr><td><button id="row-d" class="row" aria-pressed="false">D</button></td><td>1</td></tr>
      <tr><td><button id="row-e" class="row" aria-pressed="false">E</button></td><td>2</td></tr>
      <tr><td><button id="row-f" class="row" aria-pressed="false">F</button></td><td>1</td></tr>
    </tbody>
  </table>
  <button id="end">Review end marker</button>
</main>
<script>
  const el = id => document.getElementById(id);
  const narrow = matchMedia('(max-width: 480px)').matches;
  const keys = [], activations = [];
  document.addEventListener('keydown', e => keys.push([e.key, e.shiftKey, e.isTrusted]));
  document.addEventListener('click', e => activations.push([e.target.id, e.detail, e.isTrusted]));
  if (narrow) for (const id of ['retry', 'source', 'reopen']) el(id).tabIndex = -1;
  el('fetch').onclick = async () => {
    const result = el('results');
    try { await fetch('data:text/plain,Synthetic%20reading', { signal: AbortSignal.abort() }); }
    catch (error) {
      if (!narrow) {
        result.setAttribute('aria-label', 'Detail results');
        el('result-text').setAttribute('role', 'status');
      }
      el('result-text').textContent = narrow ? '' : 'Load failed. Restore the cached result.';
      el('result-text').hidden = narrow;
      el('retry').hidden = false;
      result.dataset.failure = error.name;
    }
  };
  el('retry').onclick = () => {
    el('result-text').hidden = false;
    el('result-text').textContent = 'Cached result: 3 of 8.';
  };
  for (const [id, target] of [['source', 'source-table'], ['reopen', 'caveat']]) {
    el(id).onclick = () => {
      el(target).hidden = !el(target).hidden;
      el(id).setAttribute('aria-expanded', String(!el(target).hidden));
    };
  }
  for (const row of document.querySelectorAll('.row')) row.onclick = () => {
    for (const other of document.querySelectorAll('.row')) other.setAttribute('aria-pressed', String(other === row));
  };
</script>
</html>
`;
const fixtureSha256 = '26fe2cdb1bc1357827cd903fdebce64b62272e5635e2be26cf277c9d73b3f05b';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const chromium = process.env.AIO_TRUSTED_CHROMIUM;
const scratch = process.env.AIO_CHROMIUM_SCRATCH;
const missing = [!chromium && 'AIO_TRUSTED_CHROMIUM', !scratch && 'AIO_CHROMIUM_SCRATCH'].filter(Boolean);
const criterionKeys = ['9856f745cb5f', '17c7a26a686c', 'a38749352c39', '46923fcfda82'];

async function localPath(input) {
  const isLocal = path => isAbsolute(path) && !/^[\\/]{2}/.test(path) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path));
  assert.ok(isLocal(input), 'Select a fully qualified local path');
  const path = await realpath(input);
  assert.ok(isLocal(path), 'Selected path must resolve to a fully qualified local path');
  return path;
}

// Private NUL-framed pipe convention from test/research-figure-audit/mobile-keyboard-observed-proof.test.mjs.
function connect(child) {
  let id = 0, buffer = '', total = 0, stopped;
  const pending = new Map();
  function stop(error) {
    stopped ??= error;
    for (const finish of pending.values()) finish(stopped);
  }
  child.on('error', stop);
  child.on('close', () => stop(new Error('Chromium closed the private pipe')));
  for (const pipe of [child.stdio[3], child.stdio[4]]) pipe.on('error', stop);
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    try {
      total += Buffer.byteLength(chunk);
      assert.ok(total <= 4 * 1024 * 1024, 'DevTools output exceeded 4 MiB');
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        pending.get(message.id)?.(message.error && new Error(message.error.message), message.result);
      }
      assert.ok(buffer.length <= 1024 * 1024, 'DevTools frame exceeded 1 MiB');
    } catch (error) {
      stop(error);
      child.kill();
    }
  });
  return (method, params = {}, sessionId) => {
    if (stopped) return Promise.reject(stopped);
    const seq = ++id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => pending.get(seq)?.(new Error(`DevTools timed out: ${method}`)), 4000);
      pending.set(seq, (error, result) => {
        clearTimeout(timer);
        pending.delete(seq);
        if (error) reject(error); else resolve(result);
      });
      child.stdio[3].write(JSON.stringify({ id: seq, method, params, sessionId }) + '\0');
    });
  };
}

const readPage = `(() => {
  const read = id => document.getElementById(id);
  const text = id => read(id).textContent.trim();
  const visible = id => {
    const node = read(id), box = node.getBoundingClientRect(), css = getComputedStyle(node);
    return box.width > 0 && box.height > 0 && css.visibility === 'visible' && css.display !== 'none';
  };
  const row = id => {
    const node = read(id), css = getComputedStyle(node);
    return { pressed: node.getAttribute('aria-pressed'), focused: node.matches(':focus-visible'),
      indicator: [css.backgroundColor, css.color, css.borderColor, css.borderStyle,
        css.borderWidth, css.boxShadow, css.outlineStyle, css.outlineWidth] };
  };
  return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
    online: navigator.onLine, focus: document.activeElement.id || document.activeElement.tagName,
    failure: read('results').dataset.failure || null, panel: visible('results'),
    result: visible('result-text') ? text('result-text') : null,
    status: read('results').querySelector('[role="status"], [role="alert"], [aria-live]')?.textContent || null,
    panelLabel: read('results').getAttribute('aria-label'), panelText: read('results').innerText.trim(), retry: visible('retry'),
    meter: { visible: visible('measure'), caption: read('figure').querySelector('figcaption').innerText,
      label: read('measure').getAttribute('aria-label'), value: read('measure').value, max: read('measure').max },
    chart: read('chart').open, chartReading: read('chart').open ? read('chart').querySelector('p').innerText : null,
    uncertaintyText: text('uncertainty'), uncertaintyVisible: visible('uncertainty'),
    sourceControl: visible('source'), caveatControl: visible('reopen'),
    sourceRows: visible('source-table') ? [...read('source-table').rows].map(r => [...r.cells].map(c => c.innerText)) : null,
    caveat: visible('caveat') ? text('caveat') : null,
    a: row('row-a'), b: row('row-b'), c: row('row-c'), keys, activations };
})()`;

async function observe(send, url, width) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  try {
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const read = async (expression, awaitPromise = false) => {
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise });
      assert.equal(exceptionDetails, undefined, result.description);
      return result.value;
    };
    const snapshot = () => read(readPage);
    await call('Network.enable');
    await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await call('Page.bringToFront');
    await call('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: false });
    const navigation = await call('Page.navigate', { url });
    assert.equal(navigation.errorText, undefined);
    for (let i = 0; i < 40; i++) {
      if (await read('document.readyState === "complete" && document.title === "Synthetic reading report"')) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.deepEqual(await read('[location.href, document.title, document.readyState]'), [url, 'Synthetic reading report', 'complete']);

    const steps = [], expectedKeys = [];
    const key = async (name, shift = false) => {
      const params = { key: name, code: name, windowsVirtualKeyCode: name === 'Tab' ? 9 : 13, modifiers: shift ? 8 : 0 };
      const text = name === 'Enter' ? '\r' : undefined;
      await call('Input.dispatchKeyEvent', { ...params, type: text ? 'keyDown' : 'rawKeyDown', text, unmodifiedText: text });
      await call('Input.dispatchKeyEvent', { ...params, type: 'keyUp' });
      expectedKeys.push([name, shift, true]);
      const observed = await snapshot();
      steps.push({ key: shift ? 'Shift+Tab' : name, focus: observed.focus });
      return observed;
    };
    const tab = async (id, shift = false) => {
      const state = await key('Tab', shift);
      assert.equal(state.focus, id);
      return state;
    };
    const enter = () => key('Enter');
    const narrow = width === 390;
    const initial = await snapshot();
    const caveatText = 'Uncertainty: the eight readings are simulated.';
    assert.deepEqual([initial.width, initial.height, initial.scrollWidth, initial.online, initial.focus], [width, 850, width, false, 'BODY']);
    assert.deepEqual(initial.meter, { visible: true, caption: 'Matched readings', label: 'Matched readings', value: 3, max: 8 });
    assert.equal(initial.uncertaintyText, caveatText);
    assert.equal(initial.result, 'Details not yet requested.');
    assert.equal(initial.retry, false);
    assert.equal(initial.chart, false);
    assert.equal(initial.a.pressed, 'true');
    assert.deepEqual(initial.b.indicator, initial.c.indicator);
    assert.notDeepEqual(initial.a.indicator, initial.b.indicator);

    await tab('fetch');
    await enter();
    const failed = await snapshot();
    assert.equal(failed.failure, 'AbortError');
    assert.equal(failed.panel, true);
    assert.equal(failed.retry, true);
    const failureMessage = 'Load failed. Restore the cached result.';
    assert.deepEqual([failed.panelLabel, failed.status, failed.panelText], narrow ? [null, null, ''] :
      ['Detail results', failureMessage, failureMessage]);
    if (!narrow) {
      await tab('retry');
      assert.equal((await enter()).result, 'Cached result: 3 of 8.');
    }
    const atChart = await tab('chart-summary');
    if (narrow) {
      assert.equal(atChart.result, null);
      assert.equal(atChart.retry, true);
    }
    const openChart = await enter();
    assert.equal(openChart.focus, 'chart-summary');
    assert.equal(openChart.chart, true);
    assert.equal(openChart.chartReading, '3 of 8');
    const closedChart = await enter();
    assert.equal(closedChart.chart, false);
    assert.equal(closedChart.chartReading, null);
    assert.deepEqual(failed.meter, initial.meter);
    assert.deepEqual(closedChart.meter, initial.meter);
    assert.equal(closedChart.uncertaintyVisible, !narrow);
    assert.equal(closedChart.sourceControl, true);
    assert.equal(closedChart.caveatControl, true);
    assert.equal(closedChart.sourceRows, null);
    assert.equal(closedChart.caveat, null);
    const sourceRows = [['Matched', '3'], ['Total', '8']];
    if (!narrow) {
      await tab('source');
      assert.deepEqual((await enter()).sourceRows, sourceRows);
      await tab('reopen');
      assert.equal((await enter()).caveat, caveatText);
    }
    await tab('row-a');
    const atB = await tab('row-b');
    assert.deepEqual([atB.a.pressed, atB.a.focused, atB.b.pressed, atB.b.focused], ['true', false, 'false', true]);
    assert.equal(atB.a.pressed === 'true' && JSON.stringify(atB.a.indicator) === JSON.stringify(atB.b.indicator), narrow);
    assert.notDeepEqual(atB.b.indicator, atB.c.indicator, 'unselected idle row is the comparison control');
    const selectedB = await enter();
    assert.deepEqual([selectedB.a.pressed, selectedB.b.pressed, selectedB.b.focused], ['false', 'true', true]);
    for (const id of ['row-c', 'row-d', 'row-e', 'row-f', 'end']) await tab(id);
    const reverse = narrow ? ['row-f', 'row-e', 'row-d', 'row-c', 'row-b', 'row-a', 'chart-summary', 'fetch'] :
      ['row-f', 'row-e', 'row-d', 'row-c', 'row-b', 'row-a', 'reopen', 'source', 'chart-summary', 'retry', 'fetch'];
    let afterKeys;
    for (const id of reverse) afterKeys = await tab(id, true);
    assert.deepEqual(afterKeys.keys, expectedKeys);
    const keyboardActivations = ['fetch', ...(narrow ? [] : ['retry']), 'chart-summary', 'chart-summary',
      ...(narrow ? [] : ['source', 'reopen']), 'row-b'].map(id => [id, 0, true]);
    assert.deepEqual(afterKeys.activations, keyboardActivations);

    let pointer = null;
    if (narrow) {
      assert.equal(afterKeys.retry, true);
      assert.deepEqual([afterKeys.result, afterKeys.sourceRows, afterKeys.caveat], [null, null, null]);
      // Fixed locator expressions, used only for reading geometry; no script injection or programmatic focus.
      const hitPoint = {
        retry: `document.getElementById('retry').getBoundingClientRect().toJSON()`,
        source: `document.getElementById('source').getBoundingClientRect().toJSON()`,
        reopen: `document.getElementById('reopen').getBoundingClientRect().toJSON()`,
      };
      for (const id of ['retry', 'source', 'reopen']) {
        const { x, y, width: w, height: h } = await read(hitPoint[id]);
        const point = { x: x + w / 2, y: y + h / 2, button: 'left', clickCount: 1 };
        assert.ok(w > 0 && h > 0 && point.x >= 0 && point.x < width && point.y >= 0 && point.y < 850);
        for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { ...point, type });
      }
      const clicked = await snapshot();
      assert.deepEqual(clicked.activations, [...keyboardActivations, ...['retry', 'source', 'reopen'].map(id => [id, 1, true])]);
      assert.deepEqual([clicked.result, clicked.sourceRows, clicked.caveat], ['Cached result: 3 of 8.', sourceRows, caveatText]);
      pointer = { result: clicked.result, sourceRows: clicked.sourceRows, caveat: clicked.caveat };
    }
    return { width, height: initial.height, offline: !initial.online, steps,
      failed: { kind: failed.failure, label: failed.panelLabel, text: failed.panelText, status: failed.status, retryVisible: failed.retry },
      figure: { ...closedChart.meter, keyboardReading: openChart.chartReading },
      uncertainty: { text: closedChart.uncertaintyText, visible: closedChart.uncertaintyVisible },
      table: { selected: atB.a, focused: atB.b, idle: atB.c, selectionAfterEnter: selectedB.b.pressed },
      keyboardEnd: { result: afterKeys.result, sourceRows: afterKeys.sourceRows, caveat: afterKeys.caveat },
      pointer, keyboardActivations };
  } finally {
    await send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

function findings(run) {
  const ids = run.keyboardActivations.map(([id]) => id);
  const omitted = (...controls) => controls.every(id => !run.steps.some(step => step.focus === id) && !ids.includes(id));
  const indistinguishable = JSON.stringify(run.table.selected.indicator) === JSON.stringify(run.table.focused.indicator);
  return {
    [criterionKeys[0]]: [
      ...(run.failed.kind === 'AbortError' && !run.failed.label && !run.failed.text && !run.failed.status ? ['blank-failure-panel'] : []),
      ...(run.failed.retryVisible && omitted('retry') && !run.keyboardEnd.result ? ['keyboard-recovery-unreachable'] : []),
    ],
    [criterionKeys[1]]: indistinguishable ? ['keyboard-focus-indistinguishable-from-selection'] : [],
    [criterionKeys[2]]: [
      ...(!run.uncertainty.visible ? ['material-uncertainty-hidden'] : []),
      ...(indistinguishable ? ['no-distinct-keyboard-focus-feedback'] : []),
    ],
    [criterionKeys[3]]: [
      ...(omitted('source') && !run.keyboardEnd.sourceRows ? ['keyboard-source-table-unreachable'] : []),
      ...(omitted('reopen') && !run.keyboardEnd.caveat ? ['keyboard-caveat-reopen-unreachable'] : []),
    ],
  };
}

function waitFor(promise, timeout, why) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(why)), timeout); })])
    .finally(() => clearTimeout(timer));
}

test('pinned local narrow report: native Chromium keyboard journey and release blockers', {
  skip: missing.length ? `Not run: opt in with ${missing.join(', ')}` : false,
  timeout: 55_000,
}, async t => {
  const exe = await localPath(chromium), base = await localPath(scratch);
  assert.ok((await stat(exe)).isFile(), 'Select a trusted preinstalled Chromium executable');
  assert.ok(base !== parse(base).root && (await stat(base)).isDirectory(), 'Select an existing disposable scratch directory');
  assert.equal(sha(html), fixtureSha256);
  const dir = await mkdtemp(join(base, 'narrow-report-'));
  let child, closed, send, deadline;
  try {
    const page = join(dir, 'report.html');
    await writeFile(page, html, { flag: 'wx' });
    assert.equal(sha(await readFile(page)), fixtureSha256);
    const env = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(SystemRoot|WINDIR|SystemDrive|ProgramData|ProgramFiles|ProgramFiles\(x86\)|USERPROFILE|APPDATA|LOCALAPPDATA|HOME|PATH)$/i.test(key))), TMP: dir, TEMP: dir, TMPDIR: dir };
    child = spawn(exe, [
      '--headless', '--remote-debugging-pipe', `--user-data-dir=${join(dir, 'profile')}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
      '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
      '--proxy-bypass-list=<-loopback>', 'about:blank',
    ], { cwd: dir, env, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    closed = new Promise(resolve => child.once('close', resolve));
    deadline = setTimeout(() => child.kill(), 40_000);
    send = connect(child);
    const { product, revision } = await send('Browser.getVersion');
    assert.match(product, /^(?:HeadlessChrome|Chrome|Chromium)\/\d+\.\d+\.\d+\.\d+$/);
    assert.ok(revision);
    const url = pathToFileURL(page).href;
    const narrow = await observe(send, url, 390);
    const wide = await observe(send, url, 1000);
    assert.equal(sha(await readFile(page)), fixtureSha256);
    const narrowFindings = findings(narrow);
    assert.deepEqual(narrowFindings, {
      '9856f745cb5f': ['blank-failure-panel', 'keyboard-recovery-unreachable'],
      '17c7a26a686c': ['keyboard-focus-indistinguishable-from-selection'],
      'a38749352c39': ['material-uncertainty-hidden', 'no-distinct-keyboard-focus-feedback'],
      '46923fcfda82': ['keyboard-source-table-unreachable', 'keyboard-caveat-reopen-unreachable'],
    });
    assert.deepEqual(findings(wide), Object.fromEntries(criterionKeys.map(key => [key, []])));
    t.diagnostic(JSON.stringify({ kind: 'synthetic-local-browser-journey', fixtureSha256,
      browser: { product, revision, executable: basename(exe), platform: process.platform },
      narrow: { ...narrow, findings: narrowFindings }, wide: { ...wide, findings: findings(wide) },
      releaseReadiness: 'open', manual: 'not run', assistiveTechnology: 'not run',
      userObservation: 'not run', rightsObservation: 'not run' }));
  } finally {
    clearTimeout(deadline);
    try {
      if (child) {
        const kill = setTimeout(() => child.kill(), 1000);
        try {
          if (child.pid && child.exitCode === null && child.signalCode === null) send?.('Browser.close').catch(() => {});
          await waitFor(closed, 5000, 'Chromium did not close its private pipe');
        } finally {
          clearTimeout(kill);
          child.stdio[3]?.destroy();
          child.stdio[4]?.destroy();
        }
      }
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});
