import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const optIn = ['AIO_TRUSTED_CHROMIUM', 'AIO_CHROMIUM_SCRATCH'];
const variants = {
  'survey.html': ['en', false, false, false],
  'wrong-skip.html': ['en', true, false, false],
  'hidden-focus.html': ['en', false, true, false],
  'french.html': ['fr', false, false, false],
  'wrong-label.html': ['fr', false, false, true],
};
const page = (lang, title, body, style = '') => `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src file:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title}</title><style>
body { margin: 20px; font: 18px sans-serif; background: #fff; color: #171717; }
:focus-visible { outline: 3px solid #0058b0; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  body { background: #181818; color: #fff; }
  :focus-visible { outline-color: #fbd26d; }
  ${style}
}
figure { margin: 1em 0; } img { display: block; width: 120px; height: 60px; }
</style></head><body>${body}</body></html>\n`;

function survey(lang, wrongSkip, hiddenFocus, wrongLabel) {
  const fr = lang === 'fr';
  const skip = fr ? 'Passer' : 'Skip';
  return page(lang, 'Synthetic questionnaire', `<main>
<h1 id="question">Question 1</h1>
<label><input id="filter" type="checkbox">${fr ? 'Pilote uniquement' : 'Show pilot items only'}</label>
<p id="items"></p>
<button id="skip" type="button" aria-label="${wrongLabel ? 'Skip' : skip}">${skip}</button>
<button id="answer" type="button">${fr ? 'Répondre' : 'Answer'}</button>
</main><script>
const filter = document.getElementById('filter');
const items = document.getElementById('items');
const question = document.getElementById('question');
filter.checked = localStorage.getItem('pilot-filter') === 'true';
function renderFilter() { items.textContent = filter.checked ? 'Pilot' : 'Pilot and main'; }
filter.addEventListener('change', () => {
  localStorage.setItem('pilot-filter', String(filter.checked));
  renderFilter();
});
renderFilter();
document.getElementById('skip').addEventListener('click', event => {
  question.textContent = ${JSON.stringify(wrongSkip ? 'Question 3' : 'Question 2')};
  question.dataset.trusted = String(event.isTrusted);
});
document.getElementById('answer').addEventListener('click', event => {
  localStorage.setItem('survey-responses', JSON.stringify([{ question: 1, answer: 'pilot' }]));
  question.textContent = 'Question 2';
  question.dataset.trusted = String(event.isTrusted);
});
</script>`, hiddenFocus ? '#skip:focus-visible { outline: none; }' : '');
}

function methods(link) {
  return page('en', 'Synthetic Methods', `<main><h1>Methods</h1>
<a id="results-link" href="${link}">Results</a>
<figure><img src="specimen.svg" alt="A blue square"><figcaption>Specimen control</figcaption></figure>
</main>`);
}
function calculation(rows, divisor) {
  return page('en', 'Synthetic calculation', `<main><h1>Calculation</h1>
<output id="mean"></output><p id="lineage"></p></main>
<script>
const inputs = ${JSON.stringify(rows)};
document.getElementById('mean').value = String(inputs.reduce((sum, [, value]) => sum + value, 0) / ${divisor});
document.getElementById('lineage').textContent = inputs.map(([id]) => id).join(',');
</script>`);
}
const fixtures = Object.freeze({
  ...Object.fromEntries(Object.entries(variants).map(([name, args]) => [name, survey(...args)])),
  'methods.html': methods('results.html#findings'),
  'broken-methods.html': methods('results.html#missing'),
  'results.html': page('en', 'Synthetic Results', '<main><h1 id="findings">Findings</h1></main>'),
  'specimen.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="60" height="60" fill="#0058b0"/></svg>\n',
  'calculation.html': calculation([['pilot-a', 4], ['pilot-b', 6]], 2),
  'wrong-mean.html': calculation([['pilot-a', 4], ['pilot-b', 6]], 5),
  'wrong-lineage.html': calculation([['pilot-a', 4], ['pilot-c', 6]], 2),
});
const pins = Object.freeze({
  'survey.html': '16950ec7886c789d69c27b291d7cea05cc97482659cf4ac1f9f586ef52384052',
  'wrong-skip.html': 'd80fe68f9b488e780063cd6cd894734213bf9beb1984b6f90101f63162975e52',
  'hidden-focus.html': '975c55f5a1e5556c7a0dd8c33c45e726d1fadd82e69b8db8f534b9c5d228ec47',
  'french.html': 'd235392f45763d31354964f4dcc2e6fe57b9e18a2f2ad58afc2bf034166f006e',
  'wrong-label.html': '438c4efd79f3908828702d9e2f63042fc1b84c89495fbe1af1448d475250ebfb',
  'methods.html': '4e468b098e78cac0ef02dfaa60c0235dbc6f3e5ccfc301489ebacb270e741b9d',
  'broken-methods.html': 'aad43e3694a21ad4f50c142c079be3ccc6441a24aecbce5cb36f1e98a19b2918',
  'results.html': '4b1c28fd3965a0b2685feb603f8568dfefeed405ab8e45721956d1bc2d6441f9',
  'specimen.svg': '90fb535bbae1d690e31e41fa99be735c4fb57460d3c3b76b140a869fd652a6ae',
  'calculation.html': '17a5c0098b0d3be0f3dc039b48f9552bc4fbac5ff3bb2891e727ea4a36f9586b',
  'wrong-mean.html': 'c2b8855827c6e9fbe17cc20090e9e138e6b11bc7cf2b6f6c466079a26c837a0e',
  'wrong-lineage.html': '8c050936a0b76f40db9030fa3c61f15e9e23944346ae5375efc2b76a87fe99d1',
});
export function fixtureDigests() {
  return Object.fromEntries(Object.entries(fixtures).map(([name, bytes]) => [name,
    createHash('sha256').update(bytes).digest('hex')]));
}

// Private NUL-framed Chromium DevTools pipe, following the checkout's existing
// keyboard-observation tests. No listening port or external endpoint.
function connect(browser) {
  const pending = new Map();
  const events = new Map();
  let nextId = 0;
  let input = '';
  let bytes = 0;
  let stopped;
  function stop(error) {
    stopped ??= error;
    for (const finish of [...pending.values(), ...events.values()]) finish(stopped);
  }
  browser.on('error', stop);
  browser.on('exit', () => stop(new Error('Chromium exited')));
  for (const pipe of [browser.stdio[3], browser.stdio[4]]) pipe.on('error', stop);
  browser.stdio[4].setEncoding('utf8').on('data', chunk => {
    try {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 16 * 1024 * 1024) throw new Error('DevTools output exceeded 16 MiB');
      input += chunk;
      let end;
      while ((end = input.indexOf('\0')) !== -1) {
        const message = JSON.parse(input.slice(0, end));
        input = input.slice(end + 1);
        if (message.id) pending.get(message.id)?.(message.error ? new Error(message.error.message) : null, message.result);
        else events.get(`${message.sessionId}:${message.method}`)?.(null, message.params);
      }
      if (input.length > 1024 * 1024) throw new Error('Incomplete DevTools frame exceeded 1 MiB');
    } catch (error) {
      stop(error);
      browser.kill('SIGKILL');
    }
  });
  function wait(map, key, action) {
    if (stopped) return Promise.reject(stopped);
    assert.ok(!map.has(key), 'Concurrent wait for the same DevTools reply/event');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => map.get(key)?.(new Error(`DevTools timeout: ${action}`)), 5000);
      map.set(key, (error, result) => {
        map.delete(key);
        clearTimeout(timer);
        if (error) reject(error);
        else resolve(result);
      });
    });
  }
  return {
    send(method, params = {}, sessionId) {
      if (stopped) return Promise.reject(stopped);
      const id = ++nextId;
      const result = wait(pending, id, method);
      browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
      return result;
    },
    event(method, sessionId) { return wait(events, `${sessionId}:${method}`, method); },
  };
}

function launch(executable, root, profile) {
  const browser = spawn(executable, [
    '--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--disable-extensions', '--disable-default-apps',
    '--disable-domain-reliability', '--no-pings', '--disable-features=MediaRouter,OptimizationHints',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
    '--proxy-bypass-list=<-loopback>', 'about:blank',
  ], { cwd: root, shell: false, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const closed = new Promise(resolve => browser.once('close', resolve));
  const protocol = connect(browser);
  const deadline = setTimeout(() => browser.kill('SIGKILL'), 75000);
  return {
    ...protocol,
    async close() {
      clearTimeout(deadline);
      const kill = setTimeout(() => browser.kill('SIGKILL'), 1500);
      let timer;
      try {
        void protocol.send('Browser.close').catch(() => {});
        await Promise.race([closed, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Chromium did not exit after shutdown')), 5000);
        })]);
      } finally {
        clearTimeout(kill);
        clearTimeout(timer);
      }
    },
  };
}

async function withPage(browser, root, name, inspect, { width = 1024, theme = 'light' } = {}) {
  assert.ok(Object.hasOwn(fixtures, name) && name.endsWith('.html'));
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  try {
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => browser.send(method, params, sessionId);
    const loaded = () => browser.event('Page.loadEventFired', sessionId);
    const read = async expression => {
      // All expressions below are fixed, read-only observations. Fixture behavior
      // lives in the generated documents; nothing is injected into the pages.
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(exceptionDetails, undefined, result.description);
      return result.value;
    };
    await call('Network.enable');
    await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
    await call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
    await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
    await call('Page.enable');
    await call('Page.bringToFront');
    const [navigation] = await Promise.all([
      call('Page.navigate', { url: pathToFileURL(join(root, name)).href }), loaded(),
    ]);
    assert.equal(navigation.errorText, undefined);
    assert.deepEqual(await read('[navigator.onLine, innerWidth, innerHeight, matchMedia("(prefers-color-scheme: dark)").matches]'),
      [false, width, 800, theme === 'dark']);
    const locate = async (role, name) => {
      const { nodes } = await call('Accessibility.getFullAXTree');
      const found = nodes.filter(node => !node.ignored && node.role?.value === role && node.name?.value === name);
      assert.equal(found.length, 1, `Expected one Chromium AX ${role} named ${name}`);
      return Object.fromEntries((found[0].properties ?? []).map(({ name, value }) => [name, value.value]));
    };
    const press = async (key, virtualCode, text) => {
      const code = key === ' ' ? 'Space' : key;
      await call('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code,
        windowsVirtualKeyCode: virtualCode, ...(text ? { text, unmodifiedText: text } : {}) });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: virtualCode });
    };
    return await inspect({ read, locate, loaded, tab: () => press('Tab', 9),
      enter: () => press('Enter', 13, '\r'), space: () => press(' ', 32, ' ') });
  } finally {
    await browser.send('Target.closeTarget', { targetId });
  }
}

const readFilter = `[document.getElementById('filter').checked, document.getElementById('items').textContent,
  localStorage.getItem('pilot-filter')]`;
const readResponse = `localStorage.getItem('survey-responses')`;
const observeQuestion = `(() => { const h = document.getElementById('question');
  return { question: h.textContent, trusted: h.dataset.trusted, response: ${readResponse} }; })()`;

async function filterIsolation(a, b, root) {
  const untouched = [false, 'Pilot and main', null];
  const changed = [true, 'Pilot', 'true'];
  await withPage(a, root, 'survey.html', async ({ read, locate, tab, space }) => {
    assert.deepEqual(await read(readFilter), untouched);
    assert.notEqual((await locate('checkbox', 'Show pilot items only')).checked, 'true');
    await tab();
    assert.equal((await locate('checkbox', 'Show pilot items only')).focused, true);
    await space();
    assert.deepEqual(await read(readFilter), changed);
  });
  const inA = await withPage(a, root, 'survey.html', ({ read }) => read(readFilter));
  const inB = await withPage(b, root, 'survey.html', ({ read }) => read(readFilter));
  assert.deepEqual(inA, changed);
  assert.deepEqual(inB, untouched);
  return { changedProfile: inA, separateProfile: inB };
}

async function questionJourney(browser, root, fixture, answer = false) {
  return withPage(browser, root, fixture, async ({ read, locate, tab, enter }) => {
    assert.equal(await read(readResponse), null);
    await tab();
    await tab();
    if (answer) await tab();
    assert.equal((await locate('button', answer ? 'Answer' : 'Skip')).focused, true);
    await enter();
    const result = await read(observeQuestion);
    assert.equal(result.trusted, 'true');
    return result;
  });
}

async function archiveJourney(browser, root, fixture, width) {
  return withPage(browser, root, fixture, async ({ read, locate, loaded, tab, enter }) => {
    const [render, figure, layout] = await read(`(() => {
      const img = document.querySelector('img');
      const box = img.getBoundingClientRect();
      return [document.querySelector('h1').textContent, [img.complete, img.naturalWidth, img.naturalHeight],
        [box.width, box.height, box.left >= 0 && box.right <= innerWidth,
          document.documentElement.scrollWidth <= innerWidth]];
    })()`);
    assert.equal(render, 'Methods');
    assert.deepEqual(figure, [true, 120, 60]);
    assert.deepEqual(layout, [120, 60, true, true]);
    await tab();
    const { focused, focusable } = await locate('link', 'Results');
    assert.equal(focused, true);
    assert.equal(focusable, true);
    await Promise.all([loaded(), enter()]);
    const [url, heading, target] = await read('[location.href, document.querySelector("h1")?.textContent, document.querySelector(":target")?.id ?? null]');
    const destination = new URL(url);
    assert.equal(destination.pathname, new URL(pathToFileURL(join(root, 'results.html'))).pathname);
    assert.equal(heading, 'Findings');
    return { width, render, figure, layout, linkFocused: focused, heading, target, hash: destination.hash,
      navigation: target === 'findings' && destination.hash === '#findings' ? 'pass' : 'fail' };
  }, { width });
}

async function focusJourney(browser, root, fixture, theme) {
  return withPage(browser, root, fixture, async ({ read, locate, tab }) => {
    await tab();
    await tab();
    assert.equal((await locate('button', 'Skip')).focused, true);
    const [focusVisible, outline, pixels] = await read(`(() => {
      const active = document.activeElement;
      const css = getComputedStyle(active);
      return [active.matches(':focus-visible'), css.outlineStyle, css.outlineStyle === 'none' ? 0 : parseFloat(css.outlineWidth)];
    })()`);
    assert.equal(focusVisible, true);
    return { theme, outline, pixels };
  }, { theme });
}

async function labelJourney(browser, root, fixture, name) {
  return withPage(browser, root, fixture, async ({ read, locate, tab }) => {
    await tab();
    await tab();
    const [lang, visible] = await read('[document.documentElement.lang, document.activeElement.innerText]');
    assert.equal((await locate('button', name)).focused, true);
    return { lang, visible, accessibleName: name, match: visible === name };
  }, { width: 390 });
}

async function calculationJourney(browser, root, fixture) {
  return withPage(browser, root, fixture, ({ read }) => read(`[document.getElementById('mean').value,
    document.getElementById('lineage').textContent]`));
}

async function checkedPath(path, name, kind) {
  const isLocalAbsolute = value => value && isAbsolute(value) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(value));
  assert.ok(isLocalAbsolute(path), `Set ${name} to an absolute local ${kind}`);
  const resolved = await realpath(path);
  assert.ok(isLocalAbsolute(resolved), `${name} resolved outside a local absolute path`);
  const info = await stat(resolved);
  assert.ok(kind === 'file' ? info.isFile() : info.isDirectory(), `${name} must be a ${kind}`);
  return resolved;
}

export async function runNativeSurvey(executable, scratch) {
  executable = await checkedPath(executable, optIn[0], 'file');
  scratch = await checkedPath(scratch, optIn[1], 'directory');
  const fixtureSha256 = fixtureDigests();
  assert.deepEqual(fixtureSha256, pins, 'Synthetic fixture bytes changed');
  const root = await mkdtemp(join(scratch, 'native-survey-'));
  const browsers = [];
  try {
    for (const [name, bytes] of Object.entries(fixtures)) await writeFile(join(root, name), bytes, { flag: 'wx' });
    const a = launch(executable, root, join(root, 'profile-a'));
    browsers.push(a);
    const b = launch(executable, root, join(root, 'profile-b'));
    browsers.push(b);
    const products = await Promise.all(browsers.map(browser => browser.send('Browser.getVersion')));
    for (const { product } of products) assert.match(product, /^(?:HeadlessChrome|Chrome|Chromium)\/\d+/);
    const filter = await filterIsolation(a, b, root);
    const goodSkip = await questionJourney(a, root, 'survey.html');
    const badSkip = await questionJourney(a, root, 'wrong-skip.html');
    assert.deepEqual(goodSkip, { question: 'Question 2', trusted: 'true', response: null });
    assert.deepEqual(badSkip, { question: 'Question 3', trusted: 'true', response: null });
    const skipGate = ({ question, response }) => question === 'Question 2' && response === null ? 'pass' : 'fail';
    const skipStatuses = [skipGate(goodSkip), skipGate(badSkip)];
    assert.deepEqual(skipStatuses, ['pass', 'fail']);
    for (const fixture of ['survey.html', 'wrong-skip.html']) {
      assert.equal(await withPage(a, root, fixture, ({ read }) => read(readResponse)), null);
    }
    const answered = await questionJourney(a, root, 'survey.html', true);
    const persisted = await withPage(a, root, 'survey.html', ({ read }) => read(readResponse));
    assert.equal(answered.question, 'Question 2');
    assert.deepEqual(JSON.parse(persisted), [{ question: 1, answer: 'pilot' }]);
    assert.equal(answered.response, persisted);

    const archive = [];
    for (const width of [390, 1024]) {
      const good = await archiveJourney(a, root, 'methods.html', width);
      const broken = await archiveJourney(a, root, 'broken-methods.html', width);
      assert.deepEqual([good.navigation, good.hash, good.target], ['pass', '#findings', 'findings']);
      assert.deepEqual([broken.navigation, broken.hash, broken.target], ['fail', '#missing', null]);
      archive.push({ good, broken });
    }
    const focus = [await focusJourney(a, root, 'survey.html', 'dark'),
      await focusJourney(a, root, 'hidden-focus.html', 'light'), await focusJourney(a, root, 'hidden-focus.html', 'dark')];
    assert.deepEqual(focus, [{ theme: 'dark', outline: 'solid', pixels: 3 },
      { theme: 'light', outline: 'solid', pixels: 3 }, { theme: 'dark', outline: 'none', pixels: 0 }]);
    const locale = [await labelJourney(a, root, 'french.html', 'Passer'), await labelJourney(a, root, 'wrong-label.html', 'Skip')];
    assert.deepEqual(locale, [{ lang: 'fr', visible: 'Passer', accessibleName: 'Passer', match: true },
      { lang: 'fr', visible: 'Passer', accessibleName: 'Skip', match: false }]);

    const normal = await calculationJourney(a, root, 'calculation.html');
    const wrongMean = await calculationJourney(a, root, 'wrong-mean.html');
    const wrongLineage = await calculationJourney(a, root, 'wrong-lineage.html');
    const guard = ([mean, lineage]) => mean === '5' && lineage === 'pilot-a,pilot-b';
    assert.deepEqual([normal, wrongMean, wrongLineage], [['5', 'pilot-a,pilot-b'], ['2', 'pilot-a,pilot-b'], ['5', 'pilot-a,pilot-c']]);
    // Run the intentionally weak check on its own: it never activates the link.
    const loadOnly = async fixture => withPage(a, root, fixture, async ({ read }) =>
      await read('document.readyState === "complete" && document.title === "Synthetic Methods"'));
    const smoke = [await loadOnly('methods.html'), await loadOnly('broken-methods.html')];
    const pair = archive[0];
    const duplicatePair = {
      good: await archiveJourney(a, root, 'methods.html', 390),
      broken: await archiveJourney(a, root, 'broken-methods.html', 390),
    };
    const audit = [
      { check: 'page-load-only', disposition: 'replace', evidence: smoke },
      { check: 'navigation survivor', disposition: 'keep', evidence: [pair.good.navigation, pair.broken.navigation] },
      { check: 'equivalent narrow navigation duplicate', disposition: 'remove', evidence: [duplicatePair.good.navigation, duplicatePair.broken.navigation] },
      { check: 'sole calculation and lineage guard', disposition: 'keep', evidence: [guard(normal), guard(wrongMean), guard(wrongLineage)] },
    ];
    assert.deepEqual(audit.map(row => row.evidence), [[true, true], ['pass', 'fail'], ['pass', 'fail'], [true, false, false]]);
    assert.deepEqual(duplicatePair, pair);
    return {
      kind: 'synthetic Chromium journey', executable: basename(executable), platform: process.platform,
      products: products.map(({ product }) => product),
      settings: { offline: true, profiles: 2, viewports: ['390x800', '1024x800'], deviceScaleFactor: 1, themes: ['light', 'dark'], documentLanguages: ['en', 'fr'] },
      fixtureSha256, filter, skip: { goodSkip, badSkip, answered, statuses: skipStatuses }, archive,
      defects: [
        { defect: 'dark focus outline missing', owner: 'questionnaire UI/theme', evidence: focus },
        { defect: 'French Skip accessible name mismatch', owner: 'questionnaire localization', evidence: locale },
      ],
      audit, calculation: { normal, wrongMean, wrongLineage },
      notRun: ['manual keyboard review', 'screen-reader/assistive technology review', 'real user and rights observations'],
    };
  } finally {
    try {
      await Promise.all(browsers.map(browser => browser.close()));
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    assert.equal(process.argv.length, 2, 'This checker takes no arguments; set the two opt-in environment variables');
    const [executable, scratch] = optIn.map(name => process.env[name]);
    process.stdout.write(`${JSON.stringify(await runNativeSurvey(executable, scratch), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.stack}\n`);
    process.exitCode = 1;
  }
}
