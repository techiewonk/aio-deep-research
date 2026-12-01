import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = source => createHash('sha256').update(source).digest('hex');
const executable = process.env.AIO_TRUSTED_CHROMIUM;
const scratch = process.env.AIO_CHROMIUM_SCRATCH;
const builds = {
  a: { label: '', trapped: true, ink: '#222' },
  b: { label: '', trapped: false, ink: '#222' },
  c: { label: 'Inspect totals', trapped: true, ink: '#aaa' },
};

export function fixture(id) {
  const { label, trapped, ink } = builds[id];
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Synthetic figure ${id}</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<style>
body { color-scheme: light; background: white; color: #222; font: 16px sans-serif; }
#axis, #badge { color: ${ink}; background: white; font: 16px sans-serif; }
#pattern { color: #444; background: repeating-linear-gradient(45deg, #bbb8 0 2px, #3338 2px 4px); }
svg path { fill: none; stroke-width: 3; }
</style>
<figure><figcaption>Counts by interval</figcaption>
<button id="inspect">${label}</button><button id="next">Next figure</button>
<p><span id="axis">Count</span> <span id="badge">Draft</span> <span id="pattern">Time</span></p>
<svg width="240" height="85" aria-label="Two trend lines">
<path id="a" d="M10 15 L30 10 L60 14" stroke="#506070"/><path id="b" d="M10 45 L30 40 L60 44" stroke="#51606f"/>
<path id="kb" d="M10 70 h20" stroke="#51606f"/><path id="ka" d="M105 70 h20" stroke="#506070"/>
<text x="38" y="74">South</text><text x="133" y="74">North</text>
</svg></figure>
<script>
const inspect = document.getElementById('inspect');
${trapped ? `inspect.addEventListener('keydown', event => {
  if (['Tab', 'Escape'].includes(event.key)) event.preventDefault();
});` : ''}
</script></html>`;
}
const pins = {
  a: '311a5a4ad5aa2f34ec54e9862e9622199cf3ee43baf2ba5b6df66320664bb3a5',
  b: '94f20572f311052850a5cd7d2fbff23f0e2f9c7b79ef2ea4fe54042edae24b15',
  c: '55206d988abf6a09f1dda66a3ecb7a5d2721624d29508bbdde404749b1b79ea2',
};

// A bounded, private DevTools pipe; never enables a network debugging port.
function connect(child) {
  let id = 0, buffer = '', failure;
  const [, , , tx, rx] = child.stdio;
  const pending = new Map();
  function fail(error) {
    failure ??= error;
    for (const job of pending.values()) job.reject(failure);
  }
  child.once('exit', () => fail(new Error('Chromium exited')));
  for (const source of [child, rx, tx]) source.on('error', fail);
  rx.setEncoding('utf8').on('data', chunk => {
    try {
      buffer += chunk;
      assert.ok(buffer.length < 256 * 1024, 'Oversized browser reply');
      for (let i; (i = buffer.indexOf('\0')) !== -1;) {
        const msg = JSON.parse(buffer.slice(0, i));
        buffer = buffer.slice(i + 1);
        const job = pending.get(msg.id);
        if (msg.error) job?.reject(new Error(msg.error.message));
        else job?.resolve(msg.result);
      }
    } catch (error) { fail(error); }
  });
  return async (method, params, sessionId) => {
    if (failure) throw failure;
    const next = ++id;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        pending.set(next, { resolve, reject });
        timer = setTimeout(() => reject(new Error(`Browser command timed out: ${method}`)), 4000);
        tx.write(`${JSON.stringify({ method, params, id: next, sessionId })}\0`);
      });
    } finally {
      clearTimeout(timer);
      pending.delete(next);
    }
  };
}

function contrast({ foreground, background, image }) {
  if (image !== 'none') return { status: 'not-tested', ratio: null, reason: 'Unsupported composited background' };
  function luminance(rgb) {
    const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
    assert.ok(channels, `Expected an opaque sRGB color: ${rgb}`);
    return channels.slice(1).reduce((sum, n, i) => {
      const s = Number(n) / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  const pair = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  const ratio = (pair[0] + 0.05) / (pair[1] + 0.05);
  return { status: ratio < 4.5 ? 'fail' : 'pass', ratio };
}

function delta(statuses) {
  const [a, b, c] = statuses;
  if (b === 'fail' && c === 'pass') return 'fixed';
  if (b === 'pass' && c === 'fail') {
    if (a === 'fail') return 'recurrent';
    if (a === 'pass') return 'new';
  }
  return 'unclassified';
}

test('observed figure accessibility across three pinned offline browser builds', {
  skip: !(executable && scratch) && 'Opt into a trusted installed Chromium and disposable scratch directory', timeout: 30_000,
}, async t => {
  const local = path => isAbsolute(path) && !/^[\\/]{2}/.test(path);
  assert.ok(local(executable) && lstatSync(executable).isFile());
  assert.ok(local(scratch) && lstatSync(scratch).isDirectory());
  const file = realpathSync(executable), base = realpathSync(scratch);
  assert.ok(local(file) && local(base));
  const profile = mkdtempSync(join(base, 'figure-regression-'));
  let child, stopped, send;
  try {
    child = spawn(file, ['--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
      '--disable-sync', '--disable-extensions', '--disable-default-apps', '--disable-domain-reliability', '--disable-quic',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
      'about:blank'], { cwd: profile, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
    stopped = new Promise(resolve => child.once('close', resolve));
    send = connect(child);
    const { product } = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page('Page.bringToFront');
    const evaluate = async expression => {
      const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(exceptionDetails, undefined, result?.description);
      return result.value;
    };
    const focus = () => evaluate('document.activeElement.id || document.activeElement.localName');
    async function key(name, windowsVirtualKeyCode, modifiers = 0) {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await page('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode, modifiers });
      }
      return focus();
    }
    const runs = {};
    for (const [id, buildSha256] of Object.entries(pins)) {
      const html = fixture(id);
      assert.equal(sha(html), buildSha256);
      const url = `data:text/html;base64,${Buffer.from(html).toString('base64')}`;
      assert.equal((await page('Page.navigate', { url })).errorText, undefined);
      for (let retry = 0; retry < 40; retry++) {
        if (await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`)) break;
        assert.ok(retry < 39, 'Pinned figure did not load');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.equal(await evaluate('navigator.onLine'), false);
      assert.equal(await focus(), 'body');
      assert.equal(await key('Tab', 9), 'inspect');
      const { nodeId } = await page('DOM.getDocument').then(async ({ root }) =>
        page('DOM.querySelector', { nodeId: root.nodeId, selector: '#inspect' }));
      const { nodes } = await page('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
      assert.equal(nodes[0]?.role?.value, 'button');
      const name = nodes[0]?.name?.value;
      assert.equal(typeof name, 'string');
      const escape = await key('Escape', 27), forward = await key('Tab', 9), back = await key('Tab', 9, 8);
      const path = [escape, forward, back];
      assert.deepEqual(path, id === 'b' ? ['inspect', 'next', 'inspect'] : ['inspect', 'inspect', 'inspect']);
      const visuals = await evaluate(`Object.fromEntries(['axis', 'badge', 'pattern'].map(id => {
        const el = document.getElementById(id), style = getComputedStyle(el);
        return [id, { foreground: style.color, background: style.backgroundColor, image: style.backgroundImage,
          size: style.fontSize, visible: el.getClientRects().length > 0 && style.visibility === 'visible' }];
      }))`);
      for (const info of Object.values(visuals)) assert.ok(info.visible);
      for (const id of ['axis', 'badge']) {
        assert.equal(visuals[id].size, '16px');
        assert.equal(visuals[id].background, 'rgb(255, 255, 255)');
      }
      runs[id] = { buildSha256, name, path, label: name === 'Inspect totals' ? 'pass' : 'fail',
        trap: forward === 'next' ? 'pass' : 'fail', colors: Object.fromEntries(Object.entries(visuals).map(([key, info]) => [key, contrast(info)])),
        screenReader: { status: 'not-tested', reason: 'No screen reader was launched; AX name is browser evidence only' } };
    }
    assert.deepEqual(Object.values(runs).map(r => r.name), ['', '', 'Inspect totals']);
    for (const id of ['axis', 'badge']) {
      assert.equal(runs.c.colors[id].status, 'fail');
      assert.ok(Math.abs(runs.c.colors[id].ratio - 2.323123) < 0.00001);
    }
    assert.deepEqual(runs.c.colors.pattern, { status: 'not-tested', ratio: null, reason: 'Unsupported composited background' });
    const marks = await evaluate(`['a', 'b', 'ka', 'kb'].map(id => {
      const el = document.getElementById(id), s = getComputedStyle(el), p = el.getPointAtLength(0);
      return { ink: s.stroke, style: [s.strokeWidth, s.strokeDasharray, s.strokeLinecap, s.markerStart, s.markerMid, s.markerEnd],
        geometry: [0, .25, .5, .75, 1].map(f => { const q = el.getPointAtLength(el.getTotalLength() * f); return [(q.x-p.x).toFixed(3), (q.y-p.y).toFixed(3)]; }) };
    })`);
    const [a, b, ka, kb] = marks;
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const hueOnly = a.ink !== b.ink && a.ink === ka.ink && b.ink === kb.ink &&
      same(a.geometry, b.geometry) && same(ka.geometry, kb.geometry) &&
      same(a.style, b.style) && same(a.style, ka.style) && same(a.style, kb.style);
    assert.ok(hueOnly, `Neither trace should have a distinctive non-color key: ${JSON.stringify(marks)}`);
    const revisions = Object.values(runs);
    const classifications = {
      label: delta(revisions.map(r => r.label)),
      axis: delta(revisions.map(r => r.colors.axis.status)),
      trap: delta(revisions.map(r => r.trap)),
    };
    assert.deepEqual(classifications, { label: 'fixed', axis: 'new', trap: 'recurrent' });
    assert.equal(delta(['fail', 'fail', 'not-tested']), 'unclassified');
    assert.equal(delta(['not-tested', 'pass', 'fail']), 'unclassified');
    assert.equal(runs.c.screenReader.status, 'not-tested');
    t.diagnostic(JSON.stringify({ product, runs, classifications, series: { status: 'fail', locator: '#a/#b and #ka/#kb' }, scope: 'Synthetic checks only; no compliance determination' }));
  } finally {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const kill = setTimeout(() => child.kill(), 1200);
      try {
        await Promise.race([stopped, send('Browser.close')]).catch(() => {});
        await stopped;
      } finally { clearTimeout(kill); }
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
});
