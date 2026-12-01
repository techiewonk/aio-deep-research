import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const skill = new URL('../../../skills/research-deck-assembly/', import.meta.url);
const sha = data => createHash('sha256').update(data).digest('hex');
const encode = data => `${JSON.stringify(data, null, 2)}\n`;
const pins = {
  'synthetic/outline.json': '7b2bb6be7043ea1151d3ad30b459f4fd3edd127e666357c0aa2d21b81a51f2ec',
  'synthetic/claim-receipt.json': '76d32bdc15ee285e563e05827f18b6c21b6666c5f7c183c74c235d4bad6565f1',
  'synthetic/claims.json': '55d35e8c74eeea0be9e2301dfc51089f21fc36f790346d20bd1facfd084cd3a9',
  'synthetic/paired-result.json': '2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e',
  'synthetic/figure.png': '493f0f6ffcef0faed87d09f35a31b1565f6bea11272bca8d6d07b6d4d8fba766',
  'synthetic/figure-rights.json': 'cc324f946e4f6c3a3e9d0b75b3623c3f8f3bf45f7f94cdffcb5b32ad9a9f9668',
  'synthetic/figure-rights-receipt.json': '1cdbe99e85029fcfdc65f6b770506c3735e8c4bd04f6b572b1f43c9b5f76a665',
  'visual-evidence/seed.html': 'b4d09d3304ae41116c038a313ffdfe5ef088c52e4fa4d308afa982c9fdfe5062',
  'visual-evidence/corrected.html': '4efbdf86e6c626d28ef027632a516c10f1d3fdc3428189a4aaa1b80c20582599',
  'visual-evidence/seed-review.json': 'a9f505178daa8f0e678f832c08957b61668068e07546aa17030363d88c8279ba',
  'visual-evidence/corrected-review.json': '22cb12b002b44208405a561ace1824ba8015bb3dc3ca8c5c8c90eea0a1d5377b',
};
const slideIds = ['intro', 'method', 'result', 'scope', 'close'];
const seconds = [55, 75, 135, 75, 80]; // Includes transitions; not a measured rehearsal.
const marker = 'SYNTHETIC-PRIVATE-ONLY-62C7';
const placeholder = 'Replace this template copy';
const longTitle = 'An intentionally overlong heading about the limitations of a tiny synthetic paired comparison';
const template = 'header{min-height:176px}main section{min-height:300px}main section h2{width:720px;white-space:nowrap;overflow:hidden}';
const schematic = '<svg id="workflow" width="320" height="64" viewBox="0 0 320 64" role="img" aria-label="Pair first, then compare"><g fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="12" width="108" height="40" rx="4"/><rect x="174" y="12" width="144" height="40" rx="4"/><path d="M114 32H168m-8-7 8 7-8 7"/></g><text x="56" y="39" text-anchor="middle" font-size="20">Pair</text><text x="246" y="39" text-anchor="middle" font-size="20">Compare</text></svg>';
const generatedPins = {
  template: '7d107428fd5682834f83bcaf01a7be03750258f5f648dd3c94cd2583940c93d0',
  clippedFive: 'f8a33faad8bb25d1bdfd821645bcce920e59d6b827220c09e6bef62b17b650f9',
  fiveReview: '365d10ccf50c770647e9127cfcedf0aa9332c6e110e727e3603e097afe9aa6d6',
  schematic: '69bd3b9761232c4059880d12ef6dd44a41677569a8e14440e13e1cfc07408b34',
  approved: 'bf569cff201a9ce6d700b9f027898f92c8c418300750e9d8eada28b909542c4d',
  edited: '7de65da65541b162904b5536c747207fc2fd7aae345c86c1d5ebd8b4c4f5b18f',
  alternate: '932679b9afc307befee4fc25c3973d67f85e021e6d6122043e56d56be4c2e030',
  notes: '90131f346bd86642600d656fcc66a38cbbd98c60c84283c9058501796fd222bd',
};

function workspace(t) {
  const parent = process.env.AIO_TEST_SCRATCH ?? tmpdir();
  assert.ok(isAbsolute(parent) && lstatSync(parent).isDirectory(), 'Select an absolute local scratch directory');
  const root = mkdtempSync(join(parent, 'deck-staging-'));
  if (process.env.AIO_TEST_DECK_KEEP === '1') t.diagnostic(`Synthetic output: ${root}`);
  else t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const path = name => join(root, name);
  const read = name => readFileSync(path(name));
  const put = (name, bytes) => writeFileSync(path(name), bytes, { flag: 'wx' });
  const json = name => JSON.parse(read(name));
  for (const [name, pin] of Object.entries(pins)) {
    const url = new URL(`assets/${name}`, skill);
    const stat = lstatSync(url);
    assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 1024 * 1024, `Not a bounded fixture: ${name}`);
    const bytes = readFileSync(url);
    assert.equal(sha(bytes), pin, name);
    put(name.split('/')[1], bytes);
  }
  function cli(script, args, status = 0) {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL(`scripts/${script}.mjs`, skill)), root, ...args], {
      windowsHide: true, cwd: root, timeout: 10000, maxBuffer: 1024 * 1024,
    });
    assert.ifError(run.error);
    assert.equal(run.status, status, run.stderr.toString());
    return run;
  }
  function deck(mode, outline, notes, output, status = 0) {
    const args = [fileURLToPath(new URL('scripts/deck.mjs', skill)), mode, root, outline, notes, output];
    const run = spawnSync(process.execPath, args, { windowsHide: true, cwd: root, timeout: 10000, maxBuffer: 1024 * 1024 });
    assert.ifError(run.error);
    assert.equal(run.status, status, run.stderr.toString());
    return status ? run.stderr.toString() : JSON.parse(run.stdout);
  }
  return { root, path, read, put, json, cli, deck };
}

function seed(w) {
  const approved = w.json('outline.json');
  const [intro, result, close] = approved.slides;
  approved.slides = [intro, { id: 'method', kind: 'orientation', title: 'Pair then compare', statement: 'The schematic describes the order of the fixture steps.' },
    result, { id: 'scope', kind: 'takeaway', title: 'Keep the scope narrow', statement: 'The numbers are synthetic and do not generalize.' }, close];
  // The one result's statement, review and underlying held bytes stay exactly the same.
  const edited = approved.slides.map(slide => ({ ...slide, title: slide.id === 'intro' ? 'A small paired comparison' : slide.title }));
  const alternate = edited.map(slide => slide.id === 'intro' ? { ...slide, title: longTitle, statement: placeholder } : slide);
  const markdown = slides => `${slides.map(({ id, title, statement }) => `## ${title}\nID: ${id}\nStatement: ${statement}`).join('\n---\n')}\n`;
  const notes = { schemaVersion: 1, kind: 'research-deck-notes', notes: slideIds.map(slideId => ({ slideId, text: slideId === 'result' ? marker : '' })) };
  const fixtures = { approved: encode(approved), edited: markdown(edited), alternate: markdown(alternate), notes: encode(notes), template, schematic };
  for (const [key, bytes] of Object.entries(fixtures)) assert.equal(sha(bytes), generatedPins[key], key);
  w.put('approved.json', fixtures.approved);
  w.put('edit.md', fixtures.edited);
  w.put('template-defect.md', fixtures.alternate);
  w.put('five-notes.json', fixtures.notes);
  w.put('approved-template.css', fixtures.template);
  w.put('held-schematic.svg', fixtures.schematic);
  function adapt(name) {
    return w.cli('markdown-outline', ['approved.json', generatedPins.approved, name]).stdout;
  }
  return { approved, edited, adapt };
}

function buildFive(w, fixture, editName = 'edit.md', output = 'five') {
  const input = fixture.adapt(editName);
  w.put(`${output}.json`, input);
  const built = w.deck('build', `${output}.json`, 'five-notes.json', output);
  const verified = w.deck('verify', `${output}.json`, 'five-notes.json', output);
  const receipt = w.json(`${output}/private/build-receipt.json`);
  const bytes = w.read(`${output}/public/deck.html`);
  assert.deepEqual(receipt.slideOrder, slideIds);
  assert.equal(receipt.outlineSha256, sha(input));
  assert.equal(receipt.useRevision, fixture.approved.useRevision);
  assert.equal(verified.status, 'bytes-reproduced');
  assert.equal(sha(bytes), built.exportSha256);
  assert.equal(sha(bytes), verified.exportSha256);
  const [result] = receipt.results;
  const held = w.json('claims.json').evidence.find(row => row.id === result.evidenceId);
  assert.equal(result.slideId, 'result');
  assert.equal(result.sourceRevision, held.sourceRevision);
  assert.equal(result.locator, held.locator);
  assert.equal(result.evidenceSha256, pins['synthetic/paired-result.json']);
  assert.equal(receipt.figure.sha256, pins['synthetic/figure.png']);
  assert.ok(w.read(`${output}/private/speaker-notes.json`).includes(marker));
  assert.ok(!bytes.includes(marker));
  return { html: bytes.toString(), receipt };
}

function replaceOnce(text, before, after) {
  const position = text.indexOf(before);
  assert.ok(position >= 0 && text.indexOf(before, position + before.length) === -1, `Expected one occurrence of ${before}`);
  return text.slice(0, position) + after + text.slice(position + before.length);
}

function insertOn(html, slideId, markup) {
  const section = new RegExp(`(<section id="s-${slideId}"[^>]*>[^\\n]*?)(</section>)`, 'u');
  const match = html.match(section);
  assert.ok(match, `Missing target slide ${slideId}`);
  return replaceOnce(html, match[0], `${match[1]}${markup}${match[2]}`);
}

function withStyle(html, css) {
  return replaceOnce(html, '</style>', `\n${css}\n</style>`);
}

function clippedFive(html) {
  const result = insertOn(withStyle(html, '.legend{width:6ch;overflow:hidden;white-space:nowrap}'), 'result',
    '<p class="legend">&#9632; Sample group</p>');
  assert.equal(sha(result), generatedPins.clippedFive);
  return result;
}

function figureFindings(html, receipt) {
  const result = html.match(/<section id="s-result"[^>]*>(.*?)<\/section>/su)?.[1] ?? '';
  const method = html.match(/<section id="s-method"[^>]*>(.*?)<\/section>/su)?.[1] ?? '';
  const [png] = [...result.matchAll(/src="data:image\/png;base64,([A-Za-z0-9+/=]+)"/gu)];
  const [svg] = [...method.matchAll(/<svg id="workflow"[^>]*>.*?<\/svg>/gsu)];
  const findings = [];
  if (!png || sha(Buffer.from(png[1], 'base64')) !== receipt.figure.sha256) findings.push('result:reviewed-png-mismatch');
  if (!svg || sha(svg[0]) !== generatedPins.schematic) findings.push('method:held-schematic-mismatch');
  return findings;
}

test('five editable slides, with independent 420 s plan and frozen result lineage', t => {
  const w = workspace(t);
  const fixture = seed(w);
  assert.equal(seconds.length, slideIds.length);
  assert.equal(seconds.reduce((total, value) => total + value, 0), 420);
  const five = buildFive(w, fixture);
  assert.ok(five.html.includes('<h2 id="h-intro">A small paired comparison</h2>'));
  assert.notEqual(five.receipt.outlineSha256, generatedPins.approved);
  assert.equal(sha(w.read('approved.json')), generatedPins.approved);
});

test('fresh editable scaffold only: approved outline and existing deck remain byte-identical', t => {
  const w = workspace(t);
  const fixture = seed(w);
  w.deck('build', 'approved.json', 'five-notes.json', 'existing');
  const files = ['approved.json', 'edit.md', 'five-notes.json', ...Object.keys(pins).map(name => name.split('/')[1]),
    'approved-template.css', 'held-schematic.svg', 'existing/public/deck.html', 'existing/private/speaker-notes.json', 'existing/private/build-receipt.json'];
  const before = files.map(name => w.read(name));
  const top = readdirSync(w.root);
  const candidate = fixture.adapt('edit.md');
  const stage = () => { mkdirSync(w.path('staged')); w.put('staged/outline.json', candidate); };
  stage();
  assert.throws(stage, { code: 'EEXIST' });
  const staged = w.json('staged/outline.json');
  assert.deepEqual(staged.slides, fixture.edited);
  assert.deepEqual(staged.slides.find(slide => slide.id === 'result'), fixture.approved.slides[2]);
  for (const key of ['useRevision', 'claimWorklist', 'claimReceipt', 'heldEvidence', 'figure']) assert.deepEqual(staged[key], fixture.approved[key]);
  assert.deepEqual(readdirSync(w.root), [...top, 'staged'].sort());
  assert.deepEqual(readdirSync(w.path('staged')), ['outline.json']);
  assert.ok(!candidate.includes(marker));
  assert.deepEqual(files.map(name => w.read(name)), before);
  assert.equal(w.deck('verify', 'approved.json', 'five-notes.json', 'existing').status, 'bytes-reproduced');
});

test('source-linked numerical result and schematic: altered figure export is held', t => {
  const w = workspace(t);
  const five = buildFive(w, seed(w));
  const good = insertOn(five.html, 'method', w.read('held-schematic.svg').toString());
  const bad = replaceOnce(good, 'M114 32H168m-8-7 8 7-8 7', 'M114 32H151m-8-7 8 7-8 7');
  assert.deepEqual(figureFindings(good, five.receipt), []);
  assert.deepEqual(figureFindings(bad, five.receipt), ['method:held-schematic-mismatch']);
  const original = w.read('five/public/deck.html');
  const changed = Buffer.from(w.read('figure.png'));
  changed[changed.length - 1] ^= 1;
  assert.deepEqual(figureFindings(replaceOnce(good, w.read('figure.png').toString('base64'), changed.toString('base64')), five.receipt), ['result:reviewed-png-mismatch']);
  assert.ok(original.equals(w.read('five/public/deck.html')));
  t.diagnostic(`outline ${five.receipt.outlineSha256}; numerical source ${five.receipt.results[0].sourceRevision}; with schematic ${sha(good)}; altered ${sha(bad)}`);
});

test('shared pinned review holds the clipped legend and conflicting recorded OCR independently', t => {
  const w = workspace(t);
  const args = (html, review) => [html, review, pins[`visual-evidence/${html}`], 'result', 'intro', 'result'];
  const run = (html, review, status) => JSON.parse(w.cli('visual-evidence', args(html, review), status).stdout);
  const held = run('seed.html', 'seed-review.json', 2);
  assert.equal(held.basis, 'human-declarations-only');
  assert.deepEqual(held.slides.map(({ slideId, reasons }) => [slideId, reasons]), [['intro', []], ['result', ['legend-clipped', 'numeric-conflict']]]);
  assert.deepEqual(w.json('seed-review.json').findings[1].numeric, { status: 'conflict', ocrText: '42', reviewedText: '24' });
  assert.equal(run('corrected.html', 'corrected-review.json', 0).status, 'declared-checks-clear');
  const stale = run('corrected.html', 'seed-review.json', 2);
  assert.ok(stale.slides.every(slide => slide.reasons.includes('stale-review')));
  const five = buildFive(w, seed(w));
  const derivative = clippedFive(five.html);
  // A separate stipulated OCR reading for this exact derivative, not a rebind of the two-slide review.
  const reviewedText = String(w.json('paired-result.json').meanDifference);
  const review = encode({ schemaVersion: 1, kind: 'human-declared-deck-visual-review', deckSha256: generatedPins.clippedFive,
    findings: slideIds.map(slideId => ({ slideId, legend: slideId === 'result' ? 'clipped' : 'clear',
      numeric: slideId === 'result' ? { status: 'conflict', ocrText: '7', reviewedText } : null })) });
  assert.equal(sha(review), generatedPins.fiveReview);
  w.put('five-legend.html', derivative);
  w.put('five-review.json', review);
  const fiveHold = JSON.parse(w.cli('visual-evidence', ['five-legend.html', 'five-review.json', generatedPins.clippedFive, 'result', ...five.receipt.slideOrder], 2).stdout);
  assert.deepEqual(fiveHold.slides.filter(slide => slide.status === 'held'), [
    { slideId: 'result', status: 'held', reasons: ['legend-clipped', 'numeric-conflict'] },
  ]);
  for (const html of [derivative, five.html, w.read('seed.html'), w.read('corrected.html')]) assert.ok(!html.includes(marker));
});

const chromium = process.env.AIO_TEST_DECK_LINEAGE_CHROMIUM;

// Only the test's pinned and generated first-party files go through this local pipe.
async function withBrowser(w, executable, inspect) {
  assert.ok(isAbsolute(executable) && lstatSync(executable).isFile(), 'Select a trusted absolute Chromium executable');
  const profile = w.path('chromium-profile');
  const child = spawn(executable, [
    '--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-default-apps', '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${profile}`, 'about:blank',
  ], { cwd: w.root, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const tx = child.stdio[3], rx = child.stdio[4];
  const pending = new Map();
  let failure, next = 0, input = '';
  function rejectAll(error) {
    failure = error;
    for (const job of pending.values()) job.reject(error);
  }
  const exited = new Promise(resolve => {
    child.once('error', resolve);
    child.once('exit', resolve);
  });
  child.on('error', rejectAll);
  child.once('exit', code => rejectAll(new Error(`Local Chromium stopped (${code})`)));
  tx.on('error', rejectAll);
  rx.on('error', rejectAll);
  rx.setEncoding('utf8').on('data', chunk => {
    input += chunk;
    let end;
    while ((end = input.indexOf('\0')) !== -1) {
      const message = JSON.parse(input.slice(0, end));
      input = input.slice(end + 1);
      const job = pending.get(message.id);
      if (message.error) job?.reject(new Error(message.error.message));
      else job?.resolve(message.result);
    }
  });
  function send(method, params = {}, sessionId, timeout = 10000) {
    if (failure) return Promise.reject(failure);
    const id = ++next;
    let timer;
    return new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Chromium timed out: ${method}`)), timeout);
      pending.set(id, { resolve, reject });
      tx.write(`${JSON.stringify({ method, params, id, sessionId })}\0`);
    }).finally(() => { clearTimeout(timer); pending.delete(id); });
  }
  let closeTimer;
  try {
    const version = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    const width = 1024, height = 2250;
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    async function evaluate(expression) {
      const result = await page('Runtime.evaluate', { expression, returnByValue: true });
      assert.equal(result.exceptionDetails, undefined);
      return result.result.value;
    }
    await inspect(`${version.product} ${width}x${height} scale 1`, async (name, probe) => {
      assert.match(name, /^[a-z0-9-]+\.html$/u);
      const url = pathToFileURL(w.path(name)).href;
      const pin = sha(w.read(name));
      const { errorText } = await page('Page.navigate', { url });
      assert.equal(errorText, undefined);
      for (let i = 0; ; i++) {
        if (await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`)) break;
        assert.ok(i < 100, `Did not load local fixture: ${name}`);
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      const observation = await evaluate(`(${probe})()`);
      const { data } = await page('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const png = Buffer.from(data, 'base64');
      assert.equal(png.readUInt32BE(16), width);
      assert.equal(png.readUInt32BE(20), height);
      assert.equal(sha(w.read(name)), pin, 'Rendered fixture changed');
      if (process.env.AIO_TEST_DECK_KEEP === '1') w.put(`${name}.png`, png);
      return { pin, raster: sha(png), observation };
    });
  } finally {
    try { await send('Browser.close', {}, undefined, 1500); } catch { /* The browser may exit before replying. */ }
    await Promise.race([exited, new Promise(resolve => { closeTimer = setTimeout(resolve, 2500); })]);
    clearTimeout(closeTimer);
    if (child.exitCode === null && child.kill()) {
      await Promise.race([exited, new Promise(resolve => { closeTimer = setTimeout(resolve, 2500); })]);
      clearTimeout(closeTimer);
    }
    tx.destroy();
    rx.destroy();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// Geometry is queried in the live layout tree, not inferred from HTML or CSS source.
function probePage() {
  function box(node) {
    const outer = node.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    const inner = range.getBoundingClientRect();
    return { text: node.textContent.trim(), clipped: getComputedStyle(node).overflowX === 'hidden' && inner.right > outer.right + 1,
      width: outer.width, height: outer.height, onScreen: outer.top >= 0 && outer.bottom <= innerHeight && outer.width > 0 && outer.height > 0 };
  }
  const legend = document.querySelector('.legend');
  return {
    slides: [...document.querySelectorAll('main section')].map(node => ({ id: node.id.slice(2), title: box(node.querySelector('h2,h1')),
      body: box(node.querySelector('h2 + p,h1 + p') ?? node.querySelector('.legend')),
      layout: ['x', 'y', 'width', 'height'].map(key => node.getBoundingClientRect()[key]) })),
    legend: legend ? { slide: legend.closest('section').id.slice(2), ...box(legend) } : null,
    schematic: document.querySelector('#workflow')?.getAttribute('aria-label') ?? null,
    imageLoaded: [...document.images].every(image => image.complete && image.naturalWidth > 0),
    text: document.body.innerText,
  };
}

test('offline Chromium checks shared legend, five-slide export, approved template and schematic variants', {
  skip: !chromium && 'Set AIO_TEST_DECK_LINEAGE_CHROMIUM to a trusted, preinstalled Chromium executable', timeout: 90000,
}, async t => {
  const w = workspace(t);
  const fixture = seed(w);
  const five = buildFive(w, fixture);
  const defective = buildFive(w, fixture, 'template-defect.md', 'template-variant');
  const styled = html => withStyle(html, w.read('approved-template.css').toString());
  const withSchematic = insertOn(five.html, 'method', w.read('held-schematic.svg').toString());
  const altered = replaceOnce(withSchematic, 'M114 32H168m-8-7 8 7-8 7', 'M114 32H151m-8-7 8 7-8 7');
  const variants = {
    'five-legend.html': clippedFive(five.html),
    'template-approved.html': styled(five.html),
    'template-defective.html': styled(defective.html),
    'schematic-reviewed.html': withSchematic,
    'schematic-altered.html': altered,
  };
  for (const [name, html] of Object.entries(variants)) {
    assert.ok(!html.includes(marker));
    w.put(name, html);
  }
  assert.deepEqual(figureFindings(withSchematic, five.receipt), []);
  assert.deepEqual(figureFindings(altered, five.receipt), ['method:held-schematic-mismatch']);
  await withBrowser(w, chromium, async (version, render) => {
    t.diagnostic(`${version}; source ${five.receipt.outlineSha256}; result revision ${five.receipt.results[0].sourceRevision}; revised template outline ${defective.receipt.outlineSha256}`);
    async function check(name) {
      const result = await render(name, probePage);
      t.diagnostic(`${name}: HTML ${result.pin}; screenshot ${result.raster}`);
      assert.equal(result.observation.text.includes(marker), false);
      return result;
    }
    const seed = await check('seed.html');
    const corrected = await check('corrected.html');
    assert.equal(seed.pin, pins['visual-evidence/seed.html']);
    assert.equal(corrected.pin, pins['visual-evidence/corrected.html']);
    assert.equal(seed.observation.legend.slide, 'result');
    assert.equal(seed.observation.legend.clipped, true);
    assert.equal(corrected.observation.legend.clipped, false);
    const timed = (await check('five-legend.html')).observation;
    assert.deepEqual(timed.slides.map(slide => slide.id), slideIds);
    assert.deepEqual(timed.slides.map(slide => slide.title.text), fixture.edited.map(slide => slide.title));
    assert.deepEqual(timed.slides.map(slide => slide.body.text), fixture.edited.map(slide => slide.statement));
    assert.ok(timed.slides.every(slide => slide.title.onScreen && !slide.title.clipped && slide.body.onScreen));
    const { evidenceId, locator } = five.receipt.results[0];
    assert.ok(timed.text.includes(`Evidence ${evidenceId} · ${locator}`));
    assert.ok(timed.imageLoaded);
    assert.deepEqual([timed.legend.slide, timed.legend.onScreen, timed.legend.clipped], ['result', true, true]);
    const clean = (await check('template-approved.html')).observation;
    const dirty = (await check('template-defective.html')).observation;
    const layout = doc => doc.slides.map(slide => [slide.id, ...slide.layout, slide.title.width, slide.title.height]);
    assert.deepEqual(layout(clean), layout(dirty));
    assert.deepEqual(clean.slides.filter(slide => slide.title.clipped), []);
    assert.ok(!clean.text.includes(placeholder));
    assert.deepEqual(dirty.slides.filter(slide => slide.title.clipped).map(slide => slide.id), ['intro']);
    assert.equal(dirty.slides[0].title.text, longTitle);
    assert.deepEqual(dirty.slides.filter(slide => slide.body.text === placeholder && slide.body.onScreen && !slide.body.clipped).map(slide => slide.id), ['intro']);
    const good = await check('schematic-reviewed.html');
    const bad = await check('schematic-altered.html');
    assert.equal(good.observation.schematic, 'Pair first, then compare');
    assert.equal(good.observation.schematic, bad.observation.schematic);
    assert.notEqual(good.raster, bad.raster);
    assert.ok(good.observation.imageLoaded && bad.observation.imageLoaded);
  });
  assert.equal(sha(w.read('approved-template.css')), generatedPins.template);
  assert.equal(sha(w.read('approved.json')), generatedPins.approved);
  assert.equal(w.deck('verify', 'five.json', 'five-notes.json', 'five').status, 'bytes-reproduced');
});
