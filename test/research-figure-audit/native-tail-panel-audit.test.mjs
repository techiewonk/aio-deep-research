import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value);
const textTool = process.env.FIGURE_PROOF_PDFTOTEXT;
const rasterTool = process.env.FIGURE_PROOF_PDFTOPPM;
const pdfScratch = process.env.AIO_NATIVE_PANEL_SCRATCH;
const chrome = process.env.AIO_TRUSTED_CHROMIUM;
const chromeScratch = process.env.AIO_CHROMIUM_SCRATCH;
const limit = 1024 * 1024;
const ledgerBytes = [
  '{"unit":"mm","A":[["P01",7],["P02",13]],"B":[["P03",10],["P04",17]],"C":[["P05",9],["P06",15]]}',
  '{"unit":"mm","A":[["P01",7],["P02",13]],"B":[["P03",12],["P04",17]],"C":[["P05",9],["P06",15]]}',
];
const ledgerPins = [
  '1284a54e8aff011197479413eff02286987fb1ac222ea7a8974ef5a9728a39ef',
  '155ab85ed58b100958e6107f7bdf01ef6584f549ed708df8dee8e1df558d5202',
];
function ledger(revision) {
  const raw = ledgerBytes[revision];
  assert.equal(sha(raw), ledgerPins[revision]);
  return JSON.parse(raw);
}
const ids = ['A', 'B', 'C'];
const source = (book, id) => json({ id, unit: book.unit, rows: book[id] });
const rowText = ([key, value], unit) => `${key} ${value} ${unit}`;
const offset = id => 98 * ids.indexOf(id);

function checkedPath(path, isFile, name) {
  assert.ok(isAbsolute(path), `Select an absolute ${name} path`);
  assert.ok(isFile ? statSync(path).isFile() : statSync(path).isDirectory(), `Use an existing ${name}`);
  return path;
}
function scratch(t, root, prefix) {
  const dir = mkdtempSync(join(checkedPath(root, false, 'disposable scratch directory'), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}
function poppler(t, exe, name, dir) {
  checkedPath(exe, true, name);
  function run(argv, input) {
    const p = spawnSync(exe, argv, {
      input, cwd: dir, shell: false, windowsHide: true, timeout: 10_000, maxBuffer: limit,
    });
    assert.ifError(p.error);
    assert.equal(p.status, 0, p.stderr.toString('utf8'));
    assert.equal(p.signal, null);
    return p;
  }
  const v = run(['-v']);
  const banner = Buffer.concat([v.stdout, v.stderr]).toString('utf8').trim().split(/\r?\n/u)[0];
  assert.match(banner, new RegExp(`^${name} version `, 'i'));
  t.diagnostic(banner);
  return (argv, bytes) => {
    const p = run(argv, bytes);
    if (p.stderr.length) t.diagnostic(p.stderr.toString('utf8').trim());
    return p.stdout;
  };
}

// First-party PDF/PGM and row-keyed calibration mark pattern from the nearby
// clipped-two-panel-proof and paired-panel-composition-width tests.
function pdf(stream, width = 300) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} 100] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let body = '%PDF-1.4\n';
  const xref = objects.map((object, i) => {
    const start = body.length;
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${body}xref\n0 6\n0000000000 65535 f \n${xref.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`, 'ascii');
}
function pdfText(value, x, y, size) {
  assert.match(value, /^[\x20-\x7e]+$/u);
  return `BT /F ${size} Tf ${x} ${y} Td <${Buffer.from(value, 'ascii').toString('hex')}> Tj ET\n`;
}
const markY = value => 26 + value * 2;
const markX = i => 28 + i * 38;
const fullCrop = [0, 0, 90, 90];
function request(book, id) {
  const bytes = source(book, id);
  return { id, bytes, sourceSha256: sha(bytes), crop: fullCrop };
}
function blockers(book, entry) {
  const [x, y, w, h] = entry.crop;
  return [
    ...(entry.sourceSha256 !== sha(source(book, entry.id)) || entry.sourceSha256 !== sha(entry.bytes)
      ? ['swapped-source'] : []),
    ...(!entry.crop.every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > 90 || y + h > 90
      ? ['crop-out-of-bounds'] : []),
  ];
}
function layer(book, entry, { labelVisible = true, xLimit = 84 } = {}) {
  const problems = blockers(book, entry);
  if (problems.length) throw new Error(problems.join(', '));
  const { id, unit, rows } = JSON.parse(entry.bytes);
  const marks = rows.map(([, value], i) => `${markX(i) - 3} ${markY(value) - 3} 6 6 re f\n`).join('');
  const labels = rows.map((row, i) => pdfText(rowText(row, unit), 10, 14 - i * 9, 8)).join('');
  const commands = `q ${entry.crop.join(' ')} re W n\n${labelVisible ? 0 : 1} g\n`
    + pdfText(id, 8, 76, 12) + '0 g\n' + labels
    + `0.6 G 0.75 w 14 24 m 14 68 l S 14 24 m ${xLimit} 24 l S\n`
    + `q 14 25 ${xLimit - 14} 44 re W n 0 g\n${marks}Q\nQ\n`;
  return { id, sourceSha256: entry.sourceSha256, commands };
}
function compose(layers, width) {
  return pdf(layers.map(({ id, commands }) => `q 1 0 0 1 ${offset(id)} 0 cm\n${commands}Q\n`).join(''), width);
}
function extraction(run, bytes) {
  return new TextDecoder('utf-8', { fatal: true }).decode(run(['-layout', '-enc', 'UTF-8', '-', '-'], bytes));
}
function raster(run, bytes) {
  const pgm = run(['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', '144', '-aaVector', 'no', '-'], bytes);
  const match = /^P5\n(\d+) (\d+)\n255\n/u.exec(pgm.subarray(0, 40).toString('latin1'));
  assert.ok(match, 'Expected a native grayscale PGM');
  const [width, height] = match.slice(1).map(Number);
  assert.equal(height, 200);
  assert.equal(pgm.length, match[0].length + width * height);
  const pixels = pgm.subarray(match[0].length);
  return {
    widthPt: width / 2,
    sha256: sha(pgm),
    ink(x0, y0, x1, y1) {
      assert.ok(x0 >= 0 && x1 * 2 <= width && y0 >= 0 && y1 * 2 <= height);
      let count = 0;
      for (let y = height - y1 * 2; y < height - y0 * 2; y++) {
        for (let x = x0 * 2; x < x1 * 2; x++) if (pixels[y * width + x] < 96) count++;
      }
      return count;
    },
  };
}
function finding(image, book, id, x = offset(id)) {
  return {
    label: image.ink(x + 7, 75, x + 20, 88),
    observations: book[id].filter(([, value], i) => {
      const y = markY(value), mx = x + markX(i);
      return image.ink(mx - 2, y - 2, mx + 2, y + 2) >= 48;
    }).map(([key]) => key),
  };
}
function mappedRows(extracted) {
  return [...extracted.matchAll(/\bP\d{2} \d+ mm\b/gu)].map(([row]) => row).sort();
}
const rowsOf = book => ids.flatMap(id => book[id].map(row => rowText(row, book.unit))).sort();
function measure(t, run, name, bytes) {
  const image = raster(run, bytes);
  t.diagnostic(json({ name, pdfSha256: sha(bytes), pgmSha256: image.sha256, widthPt: image.widthPt }));
  return image;
}

test('cfcad635b361 / 0606eb238ff3 / 39252d9f1114: native panel audits and exact-build retest', {
  skip: !(textTool && rasterTool && pdfScratch) && 'Open: set trusted Poppler paths and AIO_NATIVE_PANEL_SCRATCH',
}, t => {
  const dir = scratch(t, pdfScratch, 'panel-poppler-');
  const extract = poppler(t, textTool, 'pdftotext', dir);
  const rasterize = poppler(t, rasterTool, 'pdftoppm', dir);
  const book = ledger(0);
  const [a, b, c] = ids.map(id => layer(book, request(book, id)));
  const vector = compose([a, b]);
  const control = measure(t, rasterize, 'two-panel control', vector);
  assert.equal(control.widthPt, 300);
  assert.deepEqual(mappedRows(extraction(extract, vector)), rowsOf(book).slice(0, 4));
  const controlA = finding(control, book, 'A');
  const controlB = finding(control, book, 'B');
  assert.deepEqual(controlA.observations, ['P01', 'P02']);
  assert.deepEqual(controlB.observations, ['P03', 'P04']);
  assert.ok(controlA.label > 0 && controlB.label > 0);

  // Only the raster export uses the narrowed B axis. Rasterize its separate
  // transient paint stream; the delivered vector PDF remains unchanged.
  const clippedSource = compose([a, layer(book, request(book, 'B'), { xLimit: 56 })]);
  const clipped = measure(t, rasterize, 'raster-only B axis limit', clippedSource);
  assert.deepEqual(mappedRows(extraction(extract, clippedSource)), rowsOf(book).slice(0, 4));
  const clippedA = finding(clipped, book, 'A'), clippedB = finding(clipped, book, 'B');
  assert.deepEqual(clippedA, controlA);
  assert.deepEqual(clippedB, { ...controlB, observations: ['P03'] });
  const hiddenInRaster = controlB.observations.filter(id => !clippedB.observations.includes(id));
  assert.deepEqual(hiddenInRaster, ['P04']);
  t.diagnostic(json({ controlA, controlB, clippedA, clippedB, hiddenInRaster }));
  const swappedDigest = { ...request(book, 'B'), sourceSha256: a.sourceSha256 };
  assert.throws(() => layer(book, swappedDigest), /^Error: swapped-source$/u);

  const narrow = compose([a, layer(book, request(book, 'B'), { labelVisible: false })], 288);
  const narrowImage = measure(t, rasterize, 'white-on-white B and wrong-width export', narrow);
  assert.deepEqual(mappedRows(extraction(extract, narrow)), rowsOf(book).slice(0, 4));
  assert.deepEqual(finding(narrowImage, book, 'A'), controlA);
  assert.deepEqual(finding(narrowImage, book, 'B'), { ...controlB, label: 0 });
  const approvalBlockers = [
    ...(finding(narrowImage, book, 'B').label === 0 ? ['B-label-indistinguishable'] : []),
    ...(narrowImage.widthPt !== 300 ? ['wrong-physical-width'] : []),
  ];
  assert.equal(narrowImage.widthPt, 288);
  assert.deepEqual(approvalBlockers, ['B-label-indistinguishable', 'wrong-physical-width']);
  t.diagnostic(json({ approval: 'open', blockers: approvalBlockers }));

  const nativePanels = [];
  function renderPanel(panel, data) {
    nativePanels.push(panel.id);
    const bytes = pdf(panel.commands, 90);
    const measured = measure(t, rasterize, `standalone panel ${panel.id}`, bytes);
    return { panel, finding: finding(measured, data, panel.id, 0), rasterSha256: measured.sha256 };
  }
  const cached = [a, b, c].map(panel => renderPanel(panel, book));
  const first = compose(cached.map(({ panel }) => panel));
  const firstImage = measure(t, rasterize, 'first three-panel composition', first);
  assert.deepEqual(mappedRows(extraction(extract, first)), rowsOf(book));
  assert.deepEqual(ids.map(id => finding(firstImage, book, id)), cached.map(entry => entry.finding));
  assert.deepEqual(nativePanels, ids);

  const revised = ledger(1);
  const correct = request(revised, 'B');
  const wrong = request(revised, 'C');
  const badCrop = [0, 0, 91, 90];
  assert.throws(() => layer(revised, { ...wrong, id: 'B' }), /^Error: swapped-source$/u);
  assert.throws(() => layer(revised, { ...correct, crop: badCrop }), /^Error: crop-out-of-bounds$/u);
  assert.throws(() => layer(revised, { ...wrong, id: 'B', crop: badCrop }), /^Error: swapped-source, crop-out-of-bounds$/u);
  assert.deepEqual(nativePanels, ids, 'Rejected requests did not reach a panel render');
  const repaired = [cached[0], renderPanel(layer(revised, correct), revised), cached[2]];
  assert.deepEqual(nativePanels, [...ids, 'B']);
  assert.strictEqual(repaired[0], cached[0]);
  assert.strictEqual(repaired[2], cached[2]);
  assert.notEqual(repaired[1].rasterSha256, cached[1].rasterSha256);
  for (const [index, entry] of repaired.entries()) {
    assert.equal(entry.panel.sourceSha256, sha(source(revised, ids[index])));
  }
  const final = compose(repaired.map(({ panel }) => panel));
  const firstKey = sha(first), finalKey = sha(final);
  assert.notEqual(finalKey, firstKey, 'Earlier exact-build review target cannot be reused');
  const finalImage = measure(t, rasterize, 'fresh final exact-build retest', final);
  assert.notEqual(finalImage.sha256, firstImage.sha256);
  assert.equal(finalImage.widthPt, 300);
  assert.deepEqual(mappedRows(extraction(extract, final)), rowsOf(revised));
  assert.deepEqual(ids.map(id => finding(finalImage, revised, id)), repaired.map(entry => entry.finding));
  assert.deepEqual(finding(finalImage, book, 'B').observations, ['P04'], 'Old B position is gone');
  t.diagnostic(json({ firstKey, finalKey, finalHumanReview: 'open: no exact-build sight review' }));
});

// Same private, offline DevTools pipe pattern as mobile-keyboard-observed-proof.
// No TCP debugging port, request URLs, fixture paths, or user files are accepted.
function devtools(browser) {
  let buffer = '', bytes = 0, next = 0, failure;
  const pending = new Map();
  function fail(error) {
    failure ??= error;
    for (const callback of pending.values()) callback(failure);
  }
  browser.on('error', fail);
  browser.on('close', () => fail(new Error('Chromium closed before DevTools completed')));
  const [, , , commands, replies] = browser.stdio;
  commands.on('error', fail);
  replies.on('error', fail);
  replies.setEncoding('utf8').on('data', chunk => {
    bytes += Buffer.byteLength(chunk);
    if (bytes > limit) {
      fail(new Error('DevTools output exceeded 1 MiB'));
      browser.kill();
      return;
    }
    buffer += chunk;
    try {
      for (let end; (end = buffer.indexOf('\0')) !== -1;) {
        const msg = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        const key = msg.id ?? `${msg.sessionId}:${msg.method}`;
        pending.get(key)?.(msg.error ? new Error(msg.error.message) : null, msg.result ?? msg.params);
      }
    } catch (error) {
      fail(error);
      browser.kill();
    }
  });
  function wait(key) {
    if (failure) return Promise.reject(failure);
    return new Promise((resolve, reject) => {
      function finish(error, value) {
        clearTimeout(timer);
        pending.delete(key);
        if (error) reject(error);
        else resolve(value);
      }
      const timer = setTimeout(() => finish(new Error(`DevTools timeout: ${key}`)), 4000);
      pending.set(key, finish);
    });
  }
  return {
    call(method, params = {}, sessionId) {
      if (failure) return Promise.reject(failure);
      const id = ++next;
      const response = wait(id);
      commands.write(json({ id, method, params, sessionId }) + '\0');
      return response;
    },
    event(method, sessionId) { return wait(`${sessionId}:${method}`); },
  };
}
function page(book, wrongTooltip = false) {
  const records = ids.flatMap(id => book[id]);
  return `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Panel values fixture</title>
<style>body{font:16px system-ui;margin:16px} button{min-height:44px} button:focus-visible{outline:2px solid} table{text-align:left}</style>
<h1>Panel values</h1>
<div aria-label="Select an observation">${records.map(([id]) => `<button type="button" id="${id}" aria-describedby="tip">${id}</button>`).join(' ')}</div>
<figure>
<figcaption>Selected observation (mm), scale 0 to 20</figcaption>
<meter id="mark" min="0" max="20" value="0" aria-label="Selected observation in millimeters" hidden></meter>
<p id="tip" role="tooltip" hidden></p>
</figure>
<table><caption>Selected observation</caption><thead><tr><th scope="col">ID</th><th scope="col">Value</th></tr></thead>
<tbody><tr><th scope="row" id="selected">None</th><td id="value"></td></tr></tbody></table>
<template id="ledger">${records.map(row => rowText(row, book.unit)).join('\n')}</template>
<script>
const records = ${json(records)};
const unit = ${json(book.unit)};
const el = id => document.getElementById(id);
window.selectedByTrustedClick = false;
for (const [id, value] of records) {
  el(id).addEventListener('click', event => {
    window.selectedByTrustedClick = event.isTrusted;
    el('selected').textContent = id;
    el('value').textContent = value + ' ' + unit;
    el('mark').value = value;
    el('mark').hidden = false;
    el('tip').textContent = id + ' ' + (value + (${wrongTooltip} && id === 'P03' ? 1 : 0)) + ' ' + unit;
    el('tip').hidden = false;
  });
}
</script>`;
}
function panelParity(observed, extracted, book) {
  const pinned = rowsOf(book);
  const expected = rowText(book.B[0], book.unit);
  return [
    ...(json(observed.rows) !== json(pinned) ? ['browser-ledger-mismatch'] : []),
    ...(json(mappedRows(extracted)) !== json(pinned) ? ['publication-ledger-mismatch'] : []),
    ...(observed.fallback !== expected ? ['fallback-mismatch'] : []),
    ...(observed.mark !== book.B[0][1] ? ['mark-mismatch'] : []),
    ...(observed.tooltip !== expected || !observed.tipVisible ? ['tooltip-mismatch'] : []),
  ];
}

test('a80e26d3fcec: offline 320-pixel keyboard selection and native publication parity', {
  skip: !(textTool && pdfScratch && chrome && chromeScratch)
    && 'Open: select trusted pdftotext and headless Chromium and both disposable scratch roots',
}, async t => {
  const dir = scratch(t, pdfScratch, 'panel-parity-poppler-');
  const extract = poppler(t, textTool, 'pdftotext', dir);
  const profile = scratch(t, chromeScratch, 'panel-chromium-');
  checkedPath(chrome, true, 'preinstalled Chromium executable');
  const browser = spawn(chrome, [
    '--headless', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run',
    '--disable-background-networking', '--disable-component-update', '--disable-extensions',
    '--disable-sync', '--disable-default-apps', '--host-resolver-rules=MAP * ~NOTFOUND',
    '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', 'about:blank',
  ], { cwd: profile, shell: false, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => browser.once('close', resolve));
  const pipe = devtools(browser);
  const deadline = setTimeout(() => browser.kill(), 35_000);
  try {
    const { product } = await pipe.call('Browser.getVersion');
    async function readBrowser(html) {
      const { targetId } = await pipe.call('Target.createTarget', { url: 'about:blank' });
      try {
        const { sessionId } = await pipe.call('Target.attachToTarget', { targetId, flatten: true });
        const call = (method, params) => pipe.call(method, params, sessionId);
        async function js(expression) {
          const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true });
          assert.equal(exceptionDetails, undefined, result.description);
          return result.value;
        }
        await call('Network.enable');
        await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
        await call('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
        await call('Page.enable');
        await call('Page.bringToFront');
        const [navigation] = await Promise.all([
          call('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` }),
          pipe.event('Page.loadEventFired', sessionId),
        ]);
        assert.equal(navigation.errorText, undefined);
        assert.deepEqual(await js('[innerWidth, navigator.onLine, document.documentElement.scrollWidth]'), [320, false, 320]);
        assert.equal(await js('document.getElementById("tip").hidden'), true);
        async function press(key, windowsVirtualKeyCode) {
          for (const type of ['keyDown', 'keyUp']) {
            await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode,
              ...(type === 'keyDown' && key === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}),
            });
          }
        }
        for (const id of ['P01', 'P02', 'P03']) {
          await press('Tab', 9);
          assert.equal(await js('document.activeElement.id'), id);
        }
        await press('Enter', 13);
        assert.equal(await js('window.selectedByTrustedClick'), true);
        assert.equal(await js('document.activeElement.id'), 'P03');
        const observed = await js(`(() => {
          const el = id => document.getElementById(id);
          const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
          return {
            rows: el('ledger').content.textContent.trim().split('\\n').sort(),
            tooltip: el('tip').innerText, tipVisible: visible(el('tip')),
            mark: visible(el('mark')) ? el('mark').value : null,
            fallback: visible(el('value')) ? el('selected').innerText + ' ' + el('value').innerText : null
          };
        })()`);
        t.diagnostic(json({ product, htmlSha256: sha(html), viewport: 320, online: false, focus: 'P03', observed }));
        return observed;
      } finally {
        await pipe.call('Target.closeTarget', { targetId }).catch(() => {});
      }
    }
    const before = ledger(0), after = ledger(1);
    const publication = book => compose(ids.map(id => layer(book, request(book, id))));
    const oldPdf = publication(before), newPdf = publication(after);
    assert.notEqual(sha(oldPdf), sha(newPdf));
    const oldText = extraction(extract, oldPdf), newText = extraction(extract, newPdf);
    assert.deepEqual(mappedRows(oldText), rowsOf(before));
    assert.deepEqual(mappedRows(newText), rowsOf(after));
    const initial = await readBrowser(page(before));
    const refreshed = await readBrowser(page(after));
    assert.deepEqual(panelParity(initial, oldText, before), []);
    assert.deepEqual(panelParity(refreshed, oldText, after), ['publication-ledger-mismatch']);
    assert.deepEqual(panelParity(refreshed, newText, after), []);
    const changedTooltip = await readBrowser(page(after, true));
    assert.deepEqual(panelParity(changedTooltip, newText, after), ['tooltip-mismatch']);
    t.diagnostic(json({ oldPdfSha256: sha(oldPdf), newPdfSha256: sha(newPdf), assistiveTechnology: 'open: not tested' }));
  } finally {
    clearTimeout(deadline);
    let reapTimer;
    const reaped = Promise.race([closed, new Promise((_, reject) => {
      reapTimer = setTimeout(() => reject(new Error('Chromium did not close within 5 seconds')), 5000);
    })]);
    const kill = setTimeout(() => browser.kill(), 1500);
    try {
      if (browser.pid && browser.exitCode === null && browser.signalCode === null) {
        await Promise.race([reaped, pipe.call('Browser.close').catch(() => {})]);
      }
      await reaped;
    } finally {
      clearTimeout(kill);
      clearTimeout(reapTimer);
    }
  }
});
