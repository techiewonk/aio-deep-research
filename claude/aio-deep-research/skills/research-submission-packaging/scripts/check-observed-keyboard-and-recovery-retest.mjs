import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const hash = data => createHash('sha256').update(data).digest('hex');
const builds = Object.freeze({
  a: { title: 'p', subsection: 'h4', apply: 'button', copy: 'Enter 7, then choose Save range.', color: '#222222' },
  b: { title: 'h1', subsection: 'h4', apply: 'submit', copy: 'Invalid input.', color: 'currentColor' },
  c: { title: 'h1', subsection: 'h3', apply: 'submit', copy: 'Enter 7, then choose Save range.', color: '#222222' },
});
export const pins = Object.freeze({
  a: 'c5aae7467ba73deea3badaf60a3a4d6787b102161fd6745a18c8a99fe5af4468',
  b: '39fab76fdc73b5bc232495790e0b55e512dc977549e0dc0d8b5659baeef05f44',
  c: '1d4fb20785ab86d9f22caf98675f847e6e0a194b8151ef6215e53b004d0daeab',
});

export function fixture(name) {
  assert.ok(Object.hasOwn(builds, name), 'Unknown synthetic build');
  const { title, subsection, apply, copy, color } = builds[name];
  return Buffer.from(`<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Rain gauge supplement</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<main>
<${title} id="title">Rain gauge supplement</${title}>
<form id="apply-form"><button type="${apply}" id="apply">Apply</button><p id="applied">Pending</p></form>
<section><h2 id="readings">Readings</h2><section aria-labelledby="daily">
<${subsection} id="daily">Daily counts</${subsection}>
<figure><figcaption>Rain gauge counts by time</figcaption>
<p><label for="dawn">Dawn</label> <meter id="dawn" max="10" value="2" title="Dawn: 2 of 10"></meter></p>
<p><label for="dusk">Dusk</label> <meter id="dusk" max="10" value="8" title="Dusk: 8 of 10"></meter></p>
<details id="plot-data"><summary>Show plot values</summary><table id="values"><tbody>
<tr><th scope="row">Dawn</th><td>2</td></tr><tr><th scope="row">Dusk</th><td>8</td></tr>
</tbody></table></details></figure></section></section>
<form id="range-form"><label for="range">Gauge setting</label> <input id="range" aria-describedby="range-error">
<button id="save">Save range</button><p id="range-error" role="status" hidden>${copy}</p><p id="saved">Not saved</p></form>
<p id="scan-note" style="color:${color};background-color:#ffffff">Gauge readings are synthetic.</p>
<p id="annex">Read the gauge note before interpreting the units.</p>
</main>
<script>
const byId = id => document.getElementById(id);
function apply() { byId('applied').textContent = 'Applied'; }
byId('apply-form').addEventListener('submit', e => { e.preventDefault(); apply(); });
${apply === 'button' ? "byId('apply').addEventListener('click', e => { if (e.detail > 0) apply(); });" : ''}
byId('range-form').addEventListener('submit', e => {
  e.preventDefault();
  const valid = byId('range').value === '7';
  byId('range-error').hidden = valid;
  byId('saved').textContent = valid ? 'Saved 7' : 'Not saved';
});
</script></html>
`);
}

export function verifyFixture(name, bytes) {
  assert.ok(Object.hasOwn(pins, name) && Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 4096);
  assert.equal(hash(bytes), pins[name], `Unexpected bytes for build ${name}`);
}

export const checks = Object.freeze([
  ['main-heading', 'automated', '1.3.1', '#title'],
  ['daily-heading', 'automated', '1.3.1', '#daily (direct subsection of #readings)'],
  ['apply-keyboard', 'manual', '2.1.1', '#apply -> #applied'],
  ['plot-keyboard', 'manual', '2.1.1', '#plot-data > summary -> #values'],
  ['recovery', 'manual', '3.3.3', '#range -> #range-error -> #saved'],
  ['contrast', 'automated', '1.4.3', '#scan-note'],
  ['annex-order', 'manual', '1.3.2', '#annex'],
].map(([id, method, criterion, locator]) => Object.freeze({ id, method, criterion, locator })));

function capture(source, grammar) {
  const matches = [...source.matchAll(grammar)];
  assert.equal(matches.length, 1, 'Unsupported fixture markup');
  return matches[0].slice(1);
}

export function inspectSource(name, bytes) {
  verifyFixture(name, bytes);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const [title] = capture(source, /<(p|h1) id="title">Rain gauge supplement<\/\1>/g);
  const [subsection] = capture(source, /<h2 id="readings">Readings<\/h2><section aria-labelledby="daily">\n<(h[34]) id="daily">Daily counts<\/\1>/g);
  const [color] = capture(source, /<p id="scan-note" style="color:([A-Za-z0-9#]+);background-color:#ffffff">/g);
  const hex = /^#([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/.exec(color);
  const ratio = hex ? 1.05 / (0.05 + hex.slice(1).reduce((sum, part, i) => {
    const channel = parseInt(part, 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  }, 0)) : null;
  return {
    'main-heading': [title === 'h1' ? 'pass' : 'fail', `The title is marked ${title}.`],
    'daily-heading': [subsection === 'h3' ? 'pass' : 'fail', `Declared direct subsection of h2 is marked ${subsection}.`],
    contrast: ratio === null ? ['scan-failed', `Unsupported declared foreground ${color}; no contrast measurement.`] :
      [ratio >= 4.5 ? 'pass' : 'fail', `Declared foreground ${color} on #ffffff: ${ratio.toFixed(2)}:1; not rendered pixels.`],
  };
}

function pipe(child) {
  const tx = child.stdio[3], rx = child.stdio[4];
  let id = 0, failure, buffer = '';
  const pending = new Map();
  const fail = error => { failure ??= error; for (const job of pending.values()) job.reject(failure); };
  child.on('error', fail);
  child.once('exit', code => fail(new Error(`Chromium exited (${code})`)));
  tx.on('error', fail);
  rx.on('error', fail);
  rx.setEncoding('utf8').on('data', chunk => {
    try {
      buffer += chunk;
      assert.ok(buffer.length <= 262144, 'Browser response exceeds bound');
      for (let end; (end = buffer.indexOf('\0')) >= 0;) {
        const msg = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        assert.ok(msg && typeof msg === 'object' && !Array.isArray(msg), 'Invalid browser message');
        if (Object.hasOwn(msg, 'id')) {
          assert.ok(Number.isSafeInteger(msg.id), 'Invalid browser message ID');
          const job = pending.get(msg.id);
          if (msg.error) job?.reject(new Error(`Browser command failed (${msg.error.code})`));
          else if (msg.result && typeof msg.result === 'object') job?.resolve(msg.result);
          else throw new Error('Invalid browser result');
        } else assert.equal(typeof msg.method, 'string');
      }
    } catch (error) { fail(error); }
  });
  return async function send(method, params = {}, sessionId) {
    if (failure) throw failure;
    const next = ++id;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Chromium timed out: ${method}`)), 5000);
        pending.set(next, { resolve, reject });
        tx.write(`${JSON.stringify({ method, params, id: next, sessionId })}\0`);
      });
    } finally { clearTimeout(timer); pending.delete(next); }
  };
}

const snapshot = `(() => {
  const el = id => document.getElementById(id);
  const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
  const focus = document.activeElement;
  const plot = el('plot-data');
  return { focus: focus.id || (focus.localName === 'summary' ? focus.parentElement.id + '>summary' : focus.localName),
    applied: el('applied').innerText, plotOpen: plot.open,
    values: plot.open && visible(el('values')) ? Array.from(el('values').rows, r => Array.from(r.cells, c => c.innerText)) : null,
    error: visible(el('range-error')) ? el('range-error').innerText : null,
    saved: el('saved').innerText, range: el('range').value };
})()`;

async function observe(page, url) {
  async function evalRead(expression) {
    const { exceptionDetails, result } = await page('Runtime.evaluate', { expression, returnByValue: true });
    assert.equal(exceptionDetails, undefined, 'Browser query failed');
    assert.ok(result && Object.hasOwn(result, 'value'), 'Missing browser observation');
    return result.value;
  }
  async function navigate(destination) {
    assert.equal((await page('Page.navigate', { url: destination })).errorText, undefined);
    for (let i = 0; i < 60; i++) {
      if (await evalRead(`location.href === ${JSON.stringify(destination)} && document.readyState === 'complete'`)) return;
      await new Promise(r => setTimeout(r, 25));
    }
    throw new Error('Local fixture did not load');
  }
  async function load() {
    await navigate('about:blank');
    await navigate(url);
    assert.equal((await read()).focus, 'body', 'Task did not start with a fresh focus state');
  }
  async function key(key, code, number, text, modifiers = 0) {
    const base = { key, code, windowsVirtualKeyCode: number, modifiers };
    await page('Input.dispatchKeyEvent', { ...base, type: text ? 'keyDown' : 'rawKeyDown', ...(text ? { text } : {}) });
    await page('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  }
  const tab = () => key('Tab', 'Tab', 9);
  const enter = () => key('Enter', 'Enter', 13, '\r');
  const read = () => evalRead(snapshot);
  async function focus(id) { assert.equal((await read()).focus, id); }

  await load();
  await tab(); await focus('apply');
  assert.equal((await read()).applied, 'Pending');
  await enter(); await focus('apply');
  const keyboard = (await read()).applied;
  assert.ok(['Pending', 'Applied'].includes(keyboard));
  await load();
  assert.equal((await read()).applied, 'Pending');
  const { x, y } = await evalRead(`(() => { const r = document.getElementById('apply').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await page('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  const pointer = (await read()).applied;
  assert.equal(pointer, 'Applied', 'Apply pointer control failed');

  await load();
  await tab(); await tab(); await focus('plot-data>summary');
  const collapsed = await read();
  await enter(); await focus('plot-data>summary');
  const expanded = await read();
  await enter();
  const closed = await read();
  const plotPass = !collapsed.plotOpen && collapsed.values === null && expanded.plotOpen &&
    JSON.stringify(expanded.values) === JSON.stringify([['Dawn', '2'], ['Dusk', '8']]) && !closed.plotOpen && closed.values === null;

  await load();
  await tab(); await tab(); await tab(); await focus('range');
  await key('8', 'Digit8', 56, '8');
  assert.equal((await read()).range, '8');
  await tab(); await focus('save');
  await enter();
  const invalid = await read();
  assert.ok(invalid.error && invalid.saved === 'Not saved', 'Invalid-input state not reached');
  // Derive the retry from the visible instruction only, never supply a guessed answer.
  const suggestion = /^Enter ([0-9]), then choose Save range\.$/.exec(invalid.error);
  let retry = null;
  if (suggestion) {
    await key('Tab', 'Tab', 9, undefined, 8); await focus('range');
    await key('Backspace', 'Backspace', 8);
    const digit = suggestion[1];
    await key(digit, `Digit${digit}`, 48 + Number(digit), digit);
    await tab(); await focus('save');
    await enter();
    const result = await read();
    retry = { input: result.range, output: result.saved, error: result.error };
  }
  return { apply: { focus: '#apply', keyboard, pointer },
    plot: { focus: '#plot-data > summary', collapsed: !collapsed.plotOpen, rows: expanded.values, closed: !closed.plotOpen, pass: plotPass },
    recovery: { invalidInput: invalid.range, focus: '#save', visibleError: invalid.error, retry,
      pass: retry?.input === '7' && retry.output === 'Saved 7' && retry.error === null } };
}

const remedies = { 'main-heading': 'Use h1 for the main title.', 'daily-heading': 'Use h3 for the direct subsection.',
  'apply-keyboard': 'Use native form submission for keyboard and pointer activation.', 'plot-keyboard': 'Expose the exact values from the keyboard-operable summary.',
  recovery: 'State the valid setting and how to submit it.', contrast: 'Use sufficient foreground/background contrast.' };

export function sourceReceipts(name) { return makeReceipts(name); }

function makeReceipts(name, observation = null, environment = null) {
  const source = inspectSource(name, fixture(name));
  const interactive = observation ? {
    'apply-keyboard': [observation.apply.keyboard === 'Applied' ? 'pass' : 'fail', `Tab focused #apply; Enter: ${observation.apply.keyboard}; pointer control: ${observation.apply.pointer}.`],
    'plot-keyboard': [observation.plot.pass ? 'pass' : 'fail', `Tab to plot summary; Enter toggled values ${JSON.stringify(observation.plot.rows)}; closed again: ${observation.plot.closed}.`],
    recovery: [observation.recovery.pass ? 'pass' : 'fail', `Entered 8 and saved; visible error: ${observation.recovery.visibleError} Retry: ${observation.recovery.retry?.output ?? 'not attempted (no actionable instruction)'}.`],
  } : {};
  return checks.map(({ id, method, locator }) => {
    const [result, note] = source[id] ?? interactive[id] ?? ['not-run', id === 'annex-order' ? 'Assistive-technology reading order not assessed.' : 'No opted-in browser observation.'];
    return { id, locator, result, environment: result === 'not-run' ? null : method === 'manual' ? environment : 'Pinned HTML source; limited grammar', note,
      severity: result === 'fail' ? 'medium' : null, remediation: result === 'fail' ? remedies[id] : null };
  });
}

export async function runBrowser(executable, scratch) {
  const localAbsolute = path => typeof path === 'string' && isAbsolute(path) && !/^[\\/]{2}/.test(path);
  assert.ok(localAbsolute(executable) && localAbsolute(scratch), 'Select absolute local paths, not network paths');
  assert.ok(lstatSync(executable).isFile(), 'Select a trusted installed Chromium executable');
  assert.ok(lstatSync(scratch).isDirectory(), 'Provide an existing local scratch directory');
  const file = realpathSync(executable), base = realpathSync(scratch);
  assert.ok(localAbsolute(file) && localAbsolute(base), 'Network paths are not supported');
  const root = mkdtempSync(join(base, 'accessibility-retest-'));
  const profile = join(root, 'chromium-profile');
  let child, send, exited;
  try {
    for (const name of Object.keys(pins)) {
      const bytes = fixture(name);
      verifyFixture(name, bytes);
      writeFileSync(join(root, `${name}.html`), bytes, { flag: 'wx' });
    }
    child = spawn(file, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
      '--disable-default-apps', '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
      `--user-data-dir=${profile}`, 'about:blank'], { cwd: root, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    exited = new Promise(resolve => { child.once('error', resolve); child.once('exit', resolve); });
    send = pipe(child);
    const { product } = await send('Browser.getVersion');
    assert.match(product, /^(?:HeadlessChrome|Chrome|Chromium)\/[0-9]+(?:\.[0-9]+){3}$/);
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    assert.match(sessionId, /^[0-9a-f]{32}$/i);
    const page = (method, params) => send(method, params, sessionId);
    await page('Page.bringToFront');
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page('Emulation.setDeviceMetricsOverride', { width: 1000, height: 900, deviceScaleFactor: 1, mobile: false });
    const runs = {};
    const environment = `${product}, headless 1000x900 scale 1, offline CDP input`;
    for (const [name, artifactSha256] of Object.entries(pins)) {
      const path = join(root, `${name}.html`);
      verifyFixture(name, readFileSync(path));
      const observation = await observe(page, pathToFileURL(path).href);
      verifyFixture(name, readFileSync(path));
      runs[name] = { artifactSha256, observation, receipts: makeReceipts(name, observation, environment) };
    }
    return { environment, runs };
  } finally {
    if (child) {
      try { await send?.('Browser.close'); } catch { /* Exit can precede the reply. */ }
      for (let i = 0; i < 2; i++) {
        let timer;
        await Promise.race([exited, new Promise(r => { timer = setTimeout(r, 1500); })]);
        clearTimeout(timer);
        if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) break;
        child.kill();
      }
      child.stdio[3]?.destroy(); child.stdio[4]?.destroy();
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    assert.equal(process.argv.length, 2, 'No positional arguments accepted');
    const exe = process.env.AIO_OBSERVED_RETEST_CHROMIUM;
    const report = exe ? { status: 'observed', ...await runBrowser(exe, process.env.AIO_OBSERVED_RETEST_SCRATCH ?? '') } :
      { status: 'browser-not-run', runs: Object.fromEntries(Object.entries(pins).map(([name, artifactSha256]) => [name, { artifactSha256, receipts: makeReceipts(name) }])) };
    console.log(JSON.stringify({ ...report, conformance: 'not assessed' }, null, 2));
  } catch (error) {
    console.log(JSON.stringify({ status: 'observation-error', conformance: 'not assessed', error: error.message }));
    process.exitCode = 2;
  }
}
