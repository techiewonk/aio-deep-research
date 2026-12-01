import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { reviewDeck } from '../../skills/research-viva-preparation/scripts/check-evidence-linked-talk-and-rehearsal.mjs';

const optIns = {
  scratch: ['AIO_TEST_SCRATCH', null],
  latex: ['AIO_TEST_PDFLATEX', /^pdflatex(?:\.exe)?$/i],
  text: ['AIO_TEST_PDFTOTEXT', /^pdftotext(?:\.exe)?$/i],
  raster: ['AIO_TEST_PDFTOPPM', /^pdftoppm(?:\.exe)?$/i],
  chromium: ['AIO_TRUSTED_CHROMIUM', /^(?:chrome|chromium|chrome-headless-shell|headless_shell|msedge)(?:\.exe)?$/i],
};
const missing = Object.values(optIns).flatMap(([name]) => process.env[name] ? [] : [name]);
const local = p => isAbsolute(p) && (process.platform === 'win32' ? /^[A-Z]:[/\\]/i.test(p) : !p.startsWith('//'));
function selected(key) {
  const [name, stem] = optIns[key];
  const path = process.env[name];
  assert.ok(local(path), `${name} must select a trusted absolute local path`);
  const canonical = realpathSync(path);
  assert.ok(local(canonical));
  if (!stem) {
    assert.ok(statSync(canonical).isDirectory());
    return canonical;
  }
  assert.match(basename(path), stem);
  if (process.platform === 'win32') assert.match(path, /\.exe$/i);
  assert.ok(statSync(canonical).isFile());
  // Keep the selected argv[0]; a trusted TeX Live pdflatex can be a link to pdftex.
  return path;
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function bounded(path, limit) {
  const stat = statSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit);
  return readFileSync(path);
}
function envFor(exe, cwd) {
  const env = Object.fromEntries(['SystemRoot', 'WINDIR', 'SystemDrive', 'PROGRAMDATA'].flatMap(key =>
    process.env[key] === undefined ? [] : [[key, process.env[key]]]));
  return Object.assign(env, { PATH: dirname(exe), HOME: cwd, TEMP: cwd, TMP: cwd, TMPDIR: cwd, LC_ALL: 'C',
    ...(process.platform === 'win32' ? { USERPROFILE: cwd, APPDATA: cwd, LOCALAPPDATA: cwd } : {}) });
}
function run(tool, cwd, args, input) {
  const exe = selected(tool);
  const result = spawnSync(exe, args, { cwd, env: envFor(exe, cwd), input, shell: false, windowsHide: true,
    timeout: 15_000, maxBuffer: 1 << 20 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, Buffer.concat([result.stderr, result.stdout]).subarray(0, 2800).toString());
  return result;
}

// All text and mutations are fixed first-party data; there is no document intake.
const titles = ['Aim', 'Setup', 'Result', 'Limits', 'Calibration', 'Exclusions'];
const cues = ['Introduce the tray', 'Describe the tiles', 'Point to the full tray',
  'Keep interpretation local', 'Show the empty tray', 'Explain which tiles were omitted'];
const ids = ['S1', 'S2', 'S3', 'S4', 'B1', 'B2'];
const stages = ['Empty tray before placement', 'Tray with the first tile', 'Tray with both tiles'];
const paper = 'tiles-r2';
const figure = { id: 'F1', revision: 'figure-r2', locator: 'Toy table / row C' };
const resultLabel = 'Two tiles';
function plan(mode) {
  const order = mode === 'five' ? ids.slice(0, 5) : ids;
  const slots = mode === 'short' ? [120, 120, 120, 120] : [120, 150, 180, 150];
  return order.map((id, pos) => ({ id, title: titles[pos], cue: cues[pos], revision: paper, locator: `Toy passage ${pos + 1}`,
    section: pos < 4 ? 'main' : 'appendix', budgetSeconds: slots[pos] ?? 30,
    figureId: id === 'S3' ? figure.id : null, label: id === 'S3' ? resultLabel : undefined }));
}

function tex(rows, mode) {
  const ordered = mode === 'held' ? [rows[0], rows[2], rows[1], ...rows.slice(3)] : rows;
  const slides = ordered.map(row => {
    const isResult = row.id === 'S3';
    const clip = isResult && mode === 'held';
    const label = mode === 'five' ? 'One tile' : row.label;
    const noteRevision = clip ? 'tiles-r1' : row.revision;
    const noteSeconds = row.budgetSeconds + (clip ? 45 : isResult && mode === 'short' ? 60 : 0);
    return [
      String.raw`\noindent Slide ${row.id}\par`,
      String.raw`\typeout{BEGIN TITLE ${row.id}}`,
      clip ? String.raw`\noindent\mbox{Title: ${row.title}\quad\rule{410bp}{2bp}\quad TITLETAIL}\par`
        : String.raw`\noindent Title: ${row.title}\par`,
      String.raw`\typeout{END TITLE ${row.id}}`,
      String.raw`Source: ${row.revision}\par`,
      String.raw`Locator: ${row.locator}\par`,
      String.raw`Track: ${row.section}\par`,
      String.raw`Slot: ${row.budgetSeconds}\par`,
      String.raw`Notes revision: ${noteRevision}\par`,
      String.raw`Notes locator: ${row.locator}\par`,
      String.raw`Notes seconds: ${noteSeconds}\par`,
      String.raw`Cue: ${row.cue}\par`,
      ...(isResult ? [String.raw`Label: ${label}\par`, String.raw`Caption: ${stages[2]}\par`,
        ...(mode !== 'short' ? [String.raw`Figure: ${figure.id} ${figure.revision}\par`,
          String.raw`Figure locator: ${figure.locator}\par`,
          String.raw`\vspace{14bp}\noindent\rule{36bp}{18bp}\par`] : [])] : []),
    ].join('\n');
  });
  return String.raw`\documentclass{article}
\pdfpagewidth=400bp
\pdfpageheight=225bp
\setlength{\oddsidemargin}{-42bp}
\setlength{\topmargin}{-52bp}
\setlength{\headheight}{0pt}
\setlength{\headsep}{0pt}
\setlength{\textwidth}{340bp}
\setlength{\textheight}{200bp}
\setlength{\parindent}{0pt}
\pagestyle{empty}
\begin{document}
\small
${slides.join('\n\\newpage\n')}
\end{document}
`;
}

function raster(cwd, pdf, page) {
  const n = String(page);
  const { stdout } = run('raster', cwd, ['-f', n, '-l', n, '-singlefile', '-gray', '-r', '72', '-'], pdf);
  const header = Buffer.from('P5\n400 225\n255\n');
  assert.deepEqual(stdout.subarray(0, header.length), header);
  assert.equal(stdout.length, header.length + 400 * 225);
  let edgeRows = 0, patchRows = 0;
  for (let y = 0; y < 225; y++) {
    const dark = x => stdout[header.length + y * 400 + x] < 128;
    if (dark(399)) edgeRows++;
    // The 36 x 18 synthetic evidence patch starts at the 30bp left margin.
    if (Array.from({ length: 32 }, (_, x) => dark(32 + x)).every(Boolean)) patchRows++;
  }
  return { edgeRows, patchRows, sha256: sha(stdout) };
}

function renderDeck(root, mode, engine) {
  const cwd = join(root, mode);
  mkdirSync(cwd);
  const source = plan(mode);
  const editable = tex(source, 'editable');
  const exportInput = tex(source, mode);
  const editablePath = join(cwd, 'editable.tex');
  const exportPath = join(cwd, 'export.tex');
  writeFileSync(editablePath, editable, { flag: 'wx' });
  writeFileSync(exportPath, exportInput, { flag: 'wx' });
  assert.notEqual(exportInput, editable);
  assert.deepEqual([...editable.matchAll(/\\noindent Slide (\w+)\\par/g)].map(match => match[1]), source.map(row => row.id));
  assert.deepEqual([...editable.matchAll(/^Label: (.+)\\par$/gm)].map(match => match[1]), [resultLabel]);
  assert.ok(editable.includes(String.raw`Figure: ${figure.id} ${figure.revision}\par`));
  assert.ok(editable.includes(String.raw`\noindent\rule{36bp}{18bp}`));
  const flags = /MiKTeX/i.test(engine) ? ['--disable-installer', '--disable-write18'] :
    ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  run('latex', cwd, [...flags, '-halt-on-error', '-interaction=nonstopmode', 'export.tex']);
  const pdf = bounded(join(cwd, 'export.pdf'), 512 << 10);
  const log = bounded(join(cwd, 'export.log'), 128 << 10);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  const text = run('text', cwd, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf).stdout;
  const pages = text.toString().split('\f');
  assert.equal(pages.pop(), '');
  const exported = pages.map((page, i) => {
    const lines = page.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const get = prefix => {
      const found = lines.filter(line => line.startsWith(prefix));
      assert.ok(found.length <= 1);
      return found[0]?.slice(prefix.length).trim();
    };
    const id = get('Slide ');
    const row = source.find(row => row.id === id);
    assert.ok(row);
    const evidence = id === 'S3' ? raster(cwd, pdf, i + 1) : undefined;
    const title = get('Title: '), label = get('Label: ');
    const titleLog = new RegExp(`BEGIN TITLE ${id}\\r?\\n([\\s\\S]*?)END TITLE ${id}`).exec(log.toString());
    assert.ok(titleLog, `Missing native title log span for ${id}`);
    const overfull = /^Overfull \\hbox /m.test(titleLog[1]);
    const clipped = mode === 'held' && id === 'S3';
    assert.equal(overfull, clipped);
    if (clipped) {
      assert.ok(title?.startsWith(row.title));
      assert.ok(!lines.some(line => line.includes('TITLETAIL')));
      assert.ok(evidence.edgeRows > 0, 'Title rule must actually reach the clipped page edge');
    } else {
      assert.equal(title, row.title);
      if (evidence) assert.equal(evidence.edgeRows, 0);
    }
    assert.equal(get('Track: '), row.section);
    assert.equal(Number(get('Slot: ')), row.budgetSeconds);
    assert.equal(get('Source: '), row.revision);
    assert.equal(get('Locator: '), row.locator);
    assert.equal(get('Notes locator: '), row.locator);
    assert.equal(get('Cue: '), row.cue);
    const caption = get('Caption: ');
    assert.equal(caption, evidence ? stages[2] : undefined);
    const figureLine = get('Figure: ');
    if (evidence) {
      assert.equal(figureLine, mode === 'short' ? undefined : `${figure.id} ${figure.revision}`);
      assert.equal(evidence.patchRows >= 15, mode !== 'short');
      if (mode === 'short') assert.equal(evidence.patchRows, 0);
    } else assert.equal(figureLine, undefined);
    const [figureId, revision] = figureLine?.split(' ') ?? [];
    return { id, revision: get('Source: '), locator: get('Locator: '), label, caption, evidence, clipped: overfull,
      notes: { id, revision: get('Notes revision: '), locator: get('Notes locator: '), seconds: Number(get('Notes seconds: ')) },
      figure: figureLine && evidence.patchRows >= 15 ? { id: figureId, revision, locator: get('Figure locator: ') } : null };
  });
  const pdfSha256 = sha(pdf);
  const findings = exported.flatMap(row => row.clipped ? [{ id: row.id, code: 'title-clipped' }] :
    row.evidence && !row.figure ? [{ id: row.id, code: 'figure-missing' }] : []);
  const budgetSeconds = source.filter(row => row.section === 'main').reduce((n, row) => n + row.budgetSeconds, 0);
  const review = reviewDeck({ source, exported, expectedFigures: [figure], budgetSeconds, pdfSha256,
    render: { pdfSha256, findings } });
  const editableSha256 = sha(bounded(editablePath, 32 << 10));
  const exportSha256 = sha(bounded(exportPath, 32 << 10));
  assert.equal(editableSha256, sha(editable));
  assert.equal(exportSha256, sha(exportInput));
  const staleLabels = exported.flatMap(({ id, label }) => {
    const expected = source.find(row => row.id === id).label;
    return label === expected ? [] : [{ id, expected, actual: label }];
  });
  return { source, exported, review, staleLabels, budgetSeconds, receipt: { editableSha256, exportSha256, pdfSha256,
    logSha256: sha(log), textSha256: sha(text), resultRaster: exported.find(row => row.id === 'S3').evidence } };
}

function stageHtml(isStatic) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Toy tile stages</title><style>
*{box-sizing:border-box}body{margin:0;font:16px sans-serif}main{margin:12px}fieldset{min-inline-size:0;margin:0}
.panel{display:none;margin:12px 0;overflow-wrap:anywhere}#final,#stage1:checked~#panel1,#stage2:checked~#panel2,#stage3:checked~#panel3{display:block}
input:focus-visible{outline:2px solid #15408a}
</style></head><body><main id="${isStatic ? 'static' : 'interactive'}"><h1>Toy tile stages</h1>
${isStatic ? `<p class="panel" id="final">${stages[2]}</p>` : `<fieldset><legend>Stage</legend>
${stages.map((_, i) => `<input type="radio" name="stage" id="stage${i + 1}"${i === 0 ? ' checked' : ''}><label for="stage${i + 1}">${i + 1}</label>`).join('\n')}
${stages.map((caption, i) => `<p class="panel" id="panel${i + 1}">${caption}</p>`).join('\n')}</fieldset>`}</main></body></html>\n`;
}

// Fixed CDP methods over a private pipe. No injected JS, debugging port or remote navigation.
async function withBrowser(cwd, observe) {
  const exe = selected('chromium');
  const profile = mkdtempSync(join(cwd, 'profile-'));
  const child = spawn(exe, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-extensions',
    '--disable-sync', '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${profile}`, 'about:blank'], { cwd, env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(SystemRoot|WINDIR|SystemDrive|ProgramData|ProgramFiles|ProgramFiles\(x86\)|USERPROFILE|APPDATA|LOCALAPPDATA|HOME|PATH)$/i.test(key))), TMP: cwd, TEMP: cwd, TMPDIR: cwd }, shell: false, windowsHide: true,
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const [tx, rx] = child.stdio.slice(3);
  const done = new Promise(resolve => child.once('close', resolve));
  let id = 0, buffer = '', total = 0, failure, waiting;
  function fail(error) {
    failure ??= error;
    waiting?.reject(failure);
  }
  child.on('error', fail).on('exit', () => fail(new Error('Offline browser exited')));
  tx.on('error', fail);
  rx.setEncoding('utf8').on('error', fail).on('data', chunk => {
    total += chunk.length;
    if (total > 2 << 20) { fail(new Error('Browser protocol output exceeded cap')); rx.destroy(); return; }
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\0')) >= 0;) {
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      try {
        const msg = JSON.parse(frame);
        if (!waiting || msg.id !== waiting.id) continue;
        if (msg.error) waiting.reject(new Error(msg.error.message));
        else waiting.resolve(msg.result);
      } catch (error) { fail(error); }
    }
  });
  async function send(method, params = {}, sessionId, timeout = 4000) {
    if (failure) throw failure;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        waiting = { id: ++id, resolve, reject };
        timer = setTimeout(() => reject(new Error(`Browser timed out: ${method}`)), timeout);
        tx.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      });
    } finally { clearTimeout(timer); waiting = undefined; }
  }
  try {
    const { product } = await send('Browser.getVersion');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    await page('Network.enable');
    await page('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
    await page('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await page('Emulation.setDeviceMetricsOverride', { width: 320, height: 420, deviceScaleFactor: 1, mobile: false });
    return { product, ...await observe(page) };
  } finally {
    try { await send('Browser.close', {}, undefined, 1000); } catch { /* Pipe closes on browser exit. */ }
    async function waitExit() {
      const timeout = new AbortController();
      try { return await Promise.race([done.then(() => true), pause(2000, false, { signal: timeout.signal })]); }
      finally { timeout.abort(); }
    }
    if (!await waitExit()) { child.kill(); assert.ok(await waitExit(), 'Disposable browser did not exit'); }
    tx.destroy();
    rx.destroy();
  }
}

async function observeStages(root, pdfCaption) {
  const cwd = join(root, 'stages');
  mkdirSync(cwd);
  return withBrowser(cwd, async page => {
    const inputs = {};
    async function open(name) {
      const file = join(cwd, `${name}.html`);
      const bytes = stageHtml(name === 'static');
      inputs[name] = sha(bytes);
      writeFileSync(file, bytes, { flag: 'wx' });
      assert.equal(sha(bounded(file, 16 << 10)), inputs[name]);
      const url = pathToFileURL(file).href;
      assert.equal((await page('Page.navigate', { url })).errorText, undefined);
      for (let i = 0; i < 25; i++) {
        const { root } = await page('DOM.getDocument');
        if (root.documentURL === url) {
          const match = await page('DOM.querySelector', { nodeId: root.nodeId, selector: `main#${name}` });
          if (match.nodeId) return;
        }
        await pause(20);
      }
      assert.fail('Fixed local document did not load');
    }
    async function key(value, code) {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await page('Input.dispatchKeyEvent', { type, key: value, code: value, windowsVirtualKeyCode: code });
      }
    }
    async function see(caption, focused) {
      const { documents, strings } = await page('DOMSnapshot.captureSnapshot', { computedStyles: [] });
      assert.equal(documents.length, 1);
      const { layout } = documents[0];
      const visible = layout.text.flatMap((index, i) => stages.includes(strings[index]) ?
        [{ caption: strings[index], bounds: layout.bounds[i] }] : []);
      assert.deepEqual(visible.map(item => item.caption), [caption]);
      const [x, y, w, h] = visible[0].bounds;
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 320 && y + h <= 420);
      const { cssContentSize } = await page('Page.getLayoutMetrics');
      assert.ok(cssContentSize.width <= 320 && cssContentSize.height <= 420);
      if (focused) {
        const { root } = await page('DOM.getDocument');
        const match = await page('DOM.querySelector', { nodeId: root.nodeId, selector: `#${focused}:focus` });
        assert.ok(match.nodeId, 'Native focus is not on the expected radio');
      }
      return visible[0];
    }
    await open('interactive');
    await key('Tab', 9);
    const first = await see(stages[0], 'stage1');
    await key('ArrowRight', 39);
    const second = await see(stages[1], 'stage2');
    await key('ArrowRight', 39);
    const third = await see(stages[2], 'stage3');
    await open('static');
    const { root: staticDoc } = await page('DOM.getDocument');
    assert.equal((await page('DOM.querySelector', { nodeId: staticDoc.nodeId, selector: 'input, button, script' })).nodeId, 0);
    const fallback = await see(pdfCaption);
    assert.equal(third.caption, fallback.caption);
    for (const [name, digest] of Object.entries(inputs)) assert.equal(sha(bounded(join(cwd, `${name}.html`), 16 << 10)), digest);
    return { viewport: [320, 420], inputs, stages: [first, second, third], fallback };
  });
}

test('S-0d0e17ba91cd8062: native held deck and original timing, edit, and stage cases (c9677d0a2ad4 e84795741cf3 4510e3c72128 91a29806f064 d30a56f7158f)', {
  skip: missing.length ? `not-tested: select ${missing.join(', ')}` : false, timeout: 120_000,
}, async t => {
  const root = mkdtempSync(join(selected('scratch'), 'observed-viva-timing-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }));
  const version = run('latex', root, ['--version']);
  const engine = (version.stdout.length ? version.stdout : version.stderr).toString().split(/\r?\n/)[0];
  assert.match(engine, /pdfTeX/i);
  assert.match(engine, /MiKTeX|TeX Live/i);
  const held = renderDeck(root, 'held', engine), five = renderDeck(root, 'five', engine), short = renderDeck(root, 'short', engine);
  const trail = deck => deck.exported.map(row => row.id);
  assert.deepEqual(held.source.map(row => row.id), ids);
  assert.deepEqual(trail(held), ['S1', 'S3', 'S2', 'S4', 'B1', 'B2']);
  assert.equal(held.budgetSeconds, 600);
  assert.equal(held.review.mainSeconds, 645);
  assert.deepEqual(held.review.findings, [{ code: 'declared-slide-order-mismatch' }, { id: 'S3', code: 'stale-notes' },
    { id: 'S3', code: 'notes-over-budget' }, { code: 'main-talk-over-budget' }, { id: 'S3', code: 'reported-title-clipped' },
    { code: 'independent-render-review-required' }]);
  assert.deepEqual(trail(five), ids.slice(0, 5));
  assert.equal(five.review.mainSeconds, 600);
  assert.deepEqual(held.staleLabels, []);
  assert.deepEqual(five.staleLabels, [{ id: 'S3', expected: resultLabel, actual: 'One tile' }]);
  assert.ok(five.exported.find(row => row.id === 'S3').figure);
  assert.deepEqual(trail(short), ids);
  assert.equal(short.budgetSeconds, 480);
  assert.equal(short.review.mainSeconds, 540);
  assert.deepEqual(short.staleLabels, []);
  assert.deepEqual(short.review.findings, [{ id: 'S3', code: 'notes-over-budget' },
    { id: 'S3', code: 'figure-revision-or-locator-mismatch' }, { code: 'main-talk-over-budget' },
    { id: 'S3', code: 'reported-figure-missing' }, { code: 'independent-render-review-required' }]);
  for (const deck of [held, five, short]) assert.equal(deck.review.status, 'held');
  const caption = held.exported.find(row => row.id === 'S3').caption;
  const browser = await observeStages(root, caption);
  t.diagnostic(JSON.stringify({ engine, held: { ...held.receipt, review: held.review },
    five: { ...five.receipt, staleLabels: five.staleLabels }, short: { ...short.receipt, review: short.review }, browser,
    manualVisualReview: 'not-run', humanRehearsal: 'not-run', assistiveTechnology: 'not-run', userAndRights: 'not-run' }));
});
