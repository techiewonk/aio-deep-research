import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const skills = new URL('../../skills/', import.meta.url);
const deckSkill = 'research-deck-assembly';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const recordSha = value => sha(JSON.stringify(value));
const publicFile = 'public/deck.html';
const marker = 'FICTIONAL-PRIVATE-REHEARSAL-537';
const jargon = 'The paired arithmetic mean of the within-pair differences was 1 fixture unit (n = 3).';
const plain = 'Across three pairs, the difference was 1 unit on average.';
const originalImagePin = 'b4d09d3304ae41116c038a313ffdfe5ef088c52e4fa4d308afa982c9fdfe5062';
const revisedImagePin = '4efbdf86e6c626d28ef027632a516c10f1d3fdc3428189a4aaa1b80c20582599';

function cli(skill, script, args, { status = 0, input } = {}) {
  const program = fileURLToPath(new URL(`${skill}/scripts/${script}`, skills));
  const result = spawnSync(process.execPath, [program, ...args], { input, encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr || result.stdout);
  return result;
}

function workspace(t) {
  const root = mkdtempSync(join(process.env.DECK_NOTES_PROOF_TMPDIR ?? tmpdir(), 'deck-notes-proof-'));
  let teardown;
  t.after(async () => {
    try { await teardown?.(); }
    finally { rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  });
  const beforeCleanup = fn => { teardown = fn; };
  for (const fixture of ['synthetic', 'visual-evidence']) {
    cpSync(new URL(`${deckSkill}/assets/${fixture}/`, skills), root, { recursive: true });
  }
  const read = name => readFileSync(join(root, name));
  const json = name => JSON.parse(read(name));
  const put = (name, bytes) => {
    writeFileSync(join(root, name), bytes, { flag: 'wx' });
    return { name, sha256: sha(read(name)) };
  };
  const putJson = (name, value) => put(name, `${JSON.stringify(value, null, 2)}\n`);
  const assemble = (mode, out, outline, notes, status) => cli(deckSkill, 'deck.mjs', [mode, root, outline, notes, out], { status });
  const review = (deckName, reviewName, pin, ids, status) => JSON.parse(cli(deckSkill, 'visual-evidence.mjs',
    [root, deckName, reviewName, pin, 'result', ...ids], { status }).stdout);
  return { root, read, json, put, putJson, assemble, review, beforeCleanup };
}

// A monochrome placement marker, not a second dataset. Its visible geometry and dimensions differ from v1.
function revisedPng() {
  const chunk = (type, bytes) => {
    const body = Buffer.concat([Buffer.from(type), bytes]);
    const size = Buffer.alloc(4), crc = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, crc]);
  };
  const width = 120, height = 44;
  const header = Buffer.from([0, 0, 0, width, 0, 0, 0, height, 8, 0, 0, 0, 0]);
  const pixels = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    const row = y * (width + 1);
    pixels[row] = 0;
    if (y >= 12 && y < 32) pixels.fill(25, row + 69, row + 93);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

function reviewedClaim(w, outline, suffix, wording) {
  const work = w.json('claims.json');
  const [claim] = work.claims;
  work.manuscriptRevision = `synthetic-wording-${suffix}`;
  claim.text = wording;
  work.reviews[0].claimSha256 = recordSha([claim.id, work.manuscriptRevision, claim.kind, claim.text]);
  outline.slides.find(slide => slide.id === 'result').statement = wording;
  outline.claimWorklist = w.putJson(`claims-${suffix}.json`, work);
  outline.claimReceipt = w.put(`claims-${suffix}-receipt.json`, cli('research-claim-audit', 'claim-coverage.mjs',
    [join(w.root, outline.claimWorklist.name)]).stdout);
}

function buildRevisions(w) {
  const original = w.json('outline.json');
  reviewedClaim(w, original, 'jargon', jargon);
  original.figure.caption = 'Legend: the swatches mark figure placement only; they show no study values.';
  const beforeOutline = w.putJson('before-outline.json', original);
  const beforeNotes = w.json('notes.json');
  beforeNotes.notes.find(note => note.slideId === 'result').text = `Explain the two placement swatches, then the paired mean. ${marker}`;
  const oldNotes = w.putJson('before-notes.json', beforeNotes);
  w.assemble('build', 'before-kit', beforeOutline.name, oldNotes.name);
  const frozen = ['before-outline.json', 'before-notes.json', `before-kit/${publicFile}`,
    'before-kit/private/speaker-notes.json', 'before-kit/private/build-receipt.json', 'figure.png']
    .map(name => [name, sha(w.read(name))]);

  const outline = structuredClone(original);
  reviewedClaim(w, outline, 'plain', plain);
  const revised = w.put('revised-marker.png', revisedPng());
  outline.useRevision = 'synthetic-presentation-use-v2';
  Object.assign(outline.figure, revised, { width: 120, height: 44,
    caption: 'Legend: the black square marks placement only; it shows no study values.', alt: 'A black square on the right.' });
  const rights = w.json('figure-rights.json');
  rights.releaseRevision = outline.useRevision;
  const [figure] = rights.figures;
  figure.figureSha256 = revised.sha256;
  const [component] = figure.components;
  Object.assign(component, { sourceRevision: 'synthetic-marker-v2', sourceSha256: revised.sha256 });
  Object.assign(component.rights, { ...component.rights, sourceRevision: component.sourceRevision, sourceSha256: revised.sha256,
    releaseRevision: outline.useRevision, figureSha256: revised.sha256, evidenceRef: 'Original monochrome placement marker for this fixture.' });
  outline.figure.rightsWorklist = w.putJson('revised-rights.json', rights);
  outline.figure.rightsReceipt = w.put('revised-rights-receipt.json', cli('research-figure-audit', 'check-figure-rights.mjs',
    [join(w.root, outline.figure.rightsWorklist.name)]).stdout);
  const nextOutline = w.putJson('next-outline.json', outline);
  const stale = w.json('before-kit/private/build-receipt.json');
  assert.equal(stale.notesInputSha256, oldNotes.sha256);
  assert.equal(stale.figure.sha256, sha(w.read(original.figure.name)));
  assert.notEqual(outline.figure.sha256, stale.figure.sha256);
  const buildReviewed = (out, notes, noteProof) => {
    // Replay preflight; deck.mjs itself has no figure pin in its v1 notes schema.
    assert.equal(sha(w.read(notes)), noteProof.notesSha256, 'note bytes differ');
    assert.equal(noteProof.figureSha256, sha(w.read(outline.figure.name)), 'stale-note: result');
    return w.assemble('build', out, nextOutline.name, notes);
  };
  assert.throws(() => buildReviewed('stale-kit', oldNotes.name,
    { notesSha256: stale.notesInputSha256, figureSha256: stale.figure.sha256 }), /stale-note: result/);
  assert.ok(!existsSync(join(w.root, 'stale-kit')));

  const freshNotes = structuredClone(beforeNotes);
  freshNotes.notes.find(note => note.slideId === 'result').text = `${plain} The black square is only a placement marker. ${marker}`;
  const nextNotes = w.putJson('next-notes.json', freshNotes);
  const noteProof = { notesSha256: nextNotes.sha256, figureSha256: revised.sha256 };
  assert.throws(() => buildReviewed('stale-kit', oldNotes.name, noteProof), /note bytes differ/);
  assert.throws(() => buildReviewed('stale-kit', nextNotes.name, { notesSha256: nextNotes.sha256 }), /stale-note: result/);
  assert.ok(!existsSync(join(w.root, 'stale-kit')));
  buildReviewed('next-kit', nextNotes.name, noteProof);
  const replay = JSON.parse(w.assemble('verify', 'next-kit', nextOutline.name, nextNotes.name).stdout);
  const receipt = w.json('next-kit/private/build-receipt.json');
  assert.equal(receipt.outlineSha256, nextOutline.sha256);
  assert.equal(receipt.notesInputSha256, nextNotes.sha256);
  assert.equal(receipt.figure.sha256, outline.figure.sha256);
  assert.equal(receipt.figure.rightsReceiptSha256, outline.figure.rightsReceipt.sha256);
  assert.equal(replay.exportSha256, sha(w.read(`next-kit/${publicFile}`)));
  assert.match(w.read(`before-kit/${publicFile}`).toString(), /paired arithmetic mean/);
  assert.match(w.read(`next-kit/${publicFile}`).toString(), /Across three pairs, the difference was 1 unit on average\./);
  assert.doesNotMatch(w.read(`next-kit/${publicFile}`).toString(), /arithmetic mean/);
  for (const [name, digest] of frozen) assert.equal(sha(w.read(name)), digest, name);
  return { outline, replay, receipt };
}

function checkTiming(w, { outline, replay, receipt }) {
  const data = w.json(outline.heldEvidence.name);
  assert.equal(data.pairCount, 3);
  assert.equal(data.differences.length, data.pairCount);
  assert.equal(data.differences.reduce((a, b) => a + b) / data.pairCount, data.meanDifference);
  assert.equal(data.meanDifference, 1);
  const notes = w.json('next-kit/private/speaker-notes.json').notes;
  assert.deepEqual(notes.map(row => row.slideId), replay.slideOrder);
  assert.ok(notes.find(row => row.slideId === 'result').text.startsWith(plain));
  const [result] = receipt.results;
  assert.equal(result.evidenceSha256, sha(w.read(outline.heldEvidence.name)));
  assert.equal(result.sourceRevision, 'synthetic-ledger-v1');
  assert.equal(result.locator, '/meanDifference');
  // The synthetic replay has no thesis file: anchor the checker’s thesis slot to the exact claim worklist.
  const thesisSha256 = sha(w.read(outline.claimWorklist.name));
  const deckSha256 = replay.exportSha256;
  const { claimId, evidenceSha256 } = result;
  const timing = { intro: 12, result: 25, close: 8 };
  const brief = { schemaVersion: 1, kind: 'defense-brief-worklist', thesisSha256, deckSha256, budgetSeconds: 45,
    claims: [{ id: claimId, thesisSha256, evidenceSha256, status: 'verified' }],
    slides: notes.map(note => ({ id: note.slideId, kind: note.slideId === 'result' ? 'evidence' : 'orientation',
      notesSha256: sha(note.text), speechSeconds: timing[note.slideId],
      references: note.slideId === 'result' ? [{ claimId, evidenceSha256 }] : [], visual: null })) };
  const check = status => JSON.parse(cli('research-viva-preparation', 'check-defense-brief.mjs', [],
    { input: JSON.stringify(brief), status }).stdout);
  assert.deepEqual(brief.slides.map(({ id, speechSeconds }) => [id, speechSeconds]), [['intro', 12], ['result', 25], ['close', 8]]);
  assert.equal(check(0).totalSeconds, 45);
  brief.slides[1].references[0].evidenceSha256 = sha('different evidence bytes');
  assert.deepEqual(check(1).findings, [{ slideId: 'result', code: 'claim-not-current' }]);
  const publicHtml = w.read(`next-kit/${publicFile}`).toString();
  assert.ok(notes.some(note => note.text.includes(marker)));
  assert.ok(!publicHtml.includes(marker));
  assert.equal(sha(Buffer.from(publicHtml.match(/src="data:image\/png;base64,([^"]+)"/)[1], 'base64')), receipt.figure.sha256);
}

test('originals: plain-language result, source-pinned timings, stale figure-note rejection and refreshed replay', t => {
  const w = workspace(t);
  checkTiming(w, buildRevisions(w));
});

test('image-only numeric result: conflicting, unknown or stale declarations withhold a numeric note', t => {
  const w = workspace(t);
  assert.equal(sha(w.read('seed.html')), originalImagePin);
  assert.equal(sha(w.read('corrected.html')), revisedImagePin);
  const visibleResult = { deckSha256: revisedImagePin, slideId: 'result', text: '42' };
  const numericNote = (report, declaration, observation) => {
    const numeric = declaration.findings.find(row => row.slideId === report.numericSlideId)?.numeric;
    return report.status === 'declared-checks-clear' && report.deckSha256 === declaration.deckSha256 && observation &&
      observation.deckSha256 === report.deckSha256 && observation.slideId === report.numericSlideId &&
      numeric?.status === 'match' && numeric.reviewedText === observation.text ? `The image reads ${observation.text}.` : null;
  };
  const seedDeclaration = w.json('seed-review.json');
  const seed = w.review('seed.html', 'seed-review.json', originalImagePin, ['intro', 'result'], 2);
  assert.equal(seed.basis, 'human-declarations-only');
  assert.deepEqual(seed.slides[1].reasons, ['legend-clipped', 'numeric-conflict']);
  assert.equal(numericNote(seed, seedDeclaration, { ...visibleResult, deckSha256: originalImagePin }), null);
  const stale = w.review('corrected.html', 'seed-review.json', revisedImagePin, ['intro', 'result'], 2);
  assert.ok(stale.slides.every(slide => slide.reasons.includes('stale-review')));
  assert.equal(numericNote(stale, seedDeclaration, visibleResult), null);
  const confirmedDeclaration = w.json('corrected-review.json');
  const review = structuredClone(confirmedDeclaration);
  review.findings[1].numeric = { status: 'unknown', ocrText: '42', reviewedText: null };
  w.putJson('unconfirmed.json', review);
  const unconfirmed = w.review('corrected.html', 'unconfirmed.json', revisedImagePin, ['intro', 'result'], 2);
  assert.deepEqual(unconfirmed.slides[1].reasons, ['numeric-unknown']);
  assert.equal(numericNote(unconfirmed, review, visibleResult), null);
  const confirmed = w.review('corrected.html', 'corrected-review.json', revisedImagePin, ['intro', 'result'], 0);
  assert.equal(numericNote(confirmed, confirmedDeclaration), null);
  assert.equal(numericNote(confirmed, confirmedDeclaration, { ...visibleResult, deckSha256: originalImagePin }), null);
  assert.equal(numericNote(confirmed, confirmedDeclaration, { ...visibleResult, text: '24' }), null);
  // The positive arm stipulates a manual inspection; a separate test renders the same pinned bytes.
  const confirmedNote = numericNote(confirmed, confirmedDeclaration, visibleResult);
  assert.equal(confirmedNote, 'The image reads 42.');
  const sourceSha256 = sha(w.read('corrected.html').toString().match(/<svg\b[\s\S]*?<\/svg>/)[0]);
  const imageTiming = { schemaVersion: 1, kind: 'defense-brief-worklist', thesisSha256: sourceSha256,
    deckSha256: revisedImagePin, budgetSeconds: 30, claims: [], slides: [
      { id: 'intro', kind: 'orientation', notesSha256: sha('Introduce the example.'), speechSeconds: 10, references: [], visual: null },
      { id: 'result', kind: 'orientation', notesSha256: sha(confirmedNote), speechSeconds: 20, references: [],
        visual: { exportSha256: sourceSha256, review: { status: 'checked', deckSha256: revisedImagePin, exportSha256: sourceSha256 } } },
    ] };
  assert.deepEqual(imageTiming.slides.map(row => row.id), confirmed.slides.map(row => row.slideId));
  const timed = cli('research-viva-preparation', 'check-defense-brief.mjs', [], { input: JSON.stringify(imageTiming) });
  assert.equal(JSON.parse(timed.stdout).totalSeconds, 30);
  assert.equal(sha(w.read('seed.html')), originalImagePin);
});

function browserExecutable() {
  const configured = process.env.DECK_NOTES_PROOF_CHROMIUM;
  if (configured) {
    assert.ok(isAbsolute(configured) && existsSync(configured), 'Expected an absolute path to a trusted local Chromium executable');
    return configured;
  }
  return undefined;
}

async function openRenderer(t, executable, { root, beforeCleanup }) {
  const child = spawn(executable, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-default-apps', '--disable-domain-reliability', '--metrics-recording-only', '--disable-quic',
    '--proxy-server=http://127.0.0.1:9', '--host-resolver-rules=MAP * ~NOTFOUND',
    `--user-data-dir=${join(root, 'chromium-profile')}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  const exited = new Promise(resolve => { child.once('exit', resolve); child.once('error', resolve); });
  beforeCleanup(async () => {
    try { await send('Browser.close', {}, undefined, 2000); } catch { /* Chromium may exit before replying. */ }
    let timer;
    await Promise.race([exited, new Promise(resolve => { timer = setTimeout(resolve, 2500); })]);
    clearTimeout(timer);
    child.kill();
    for (const stream of child.stdio) stream?.destroy();
  });
  const [sendPipe, receivePipe] = child.stdio.slice(3);
  const pending = new Map();
  let sequence = 0, buffer = '', errors = '';
  child.stderr.setEncoding('utf8').on('data', text => { errors = (errors + text).slice(-4000); });
  const failed = error => { for (const waiter of pending.values()) waiter.reject(error); };
  child.on('error', failed);
  sendPipe.on('error', failed);
  receivePipe.on('error', failed);
  child.once('exit', (code, signal) => failed(new Error(`Chromium exited (${code ?? signal}): ${errors}`)));
  receivePipe.setEncoding('utf8').on('data', data => {
    buffer += data;
    for (let end; (end = buffer.indexOf('\0')) >= 0;) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiter = pending.get(message.id);
      if (waiter) {
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result);
      }
    }
  });
  function send(method, params = {}, sessionId, timeout = 7000) {
    const id = ++sequence;
    let timer;
    return new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`${method} timed out: ${errors}`)), timeout);
      pending.set(id, { resolve, reject });
      sendPipe.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    }).finally(() => { clearTimeout(timer); pending.delete(id); });
  }
  const version = await send('Browser.getVersion');
  const { width, height } = { width: 1024, height: 1320 };
  t.diagnostic(`${version.product}, viewport ${width} × ${height}, scale 1`);
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const session = (method, params) => send(method, params, sessionId);
  await session('Network.enable');
  await session('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*', 'ftp://*'] });
  await session('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await session('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return async (name, inspect) => {
    const url = pathToFileURL(join(root, name)).href;
    const navigation = await session('Page.navigate', { url });
    assert.equal(navigation.errorText, undefined);
    const evalPage = async expression => {
      const response = await session('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      assert.equal(response.exceptionDetails, undefined, JSON.stringify(response.exceptionDetails));
      return response.result.value;
    };
    for (let i = 0; i < 100; i++) {
      if (await evalPage(`document.URL === ${JSON.stringify(url)} && document.readyState === 'complete'`)) break;
      if (i === 99) assert.fail(`Local page did not load: ${name}`);
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    const output = await evalPage(`(${inspect})()`);
    const { data } = await session('Page.captureScreenshot', { format: 'png' });
    const screenshot = Buffer.from(data, 'base64');
    assert.equal(screenshot.readUInt32BE(16), width);
    assert.equal(screenshot.readUInt32BE(20), height);
    if (process.env.DECK_NOTES_PROOF_TMPDIR) {
      // Keep only synthetic screenshots in the caller's scratch area for independent visual inspection.
      writeFileSync(join(process.env.DECK_NOTES_PROOF_TMPDIR, `deck-proof-${name.replaceAll('/', '-')}.png`), screenshot);
    }
    return output;
  };
}

test('offline render: clipped image-only legend and notes-free derivative from refreshed editable inputs', { timeout: 45000 }, async t => {
  const executable = browserExecutable();
  if (!executable) return t.skip('No trusted preinstalled Chromium found; no visual result inferred');
  const w = workspace(t);
  const { replay, receipt } = buildRevisions(w);
  const render = await openRenderer(t, executable, w);
  const imageSlide = () => {
    const slide = document.querySelector('#s-result');
    const legend = slide.querySelector('.legend');
    const svg = slide.querySelector('svg');
    return { overflow: legend.scrollWidth > legend.clientWidth, clip: getComputedStyle(legend).overflowX,
      label: legend.textContent.trim(), imageWidth: svg.getBoundingClientRect().width,
      pathWidth: svg.querySelector('path').getBBox().width, text: slide.innerText, svgText: svg.querySelectorAll('text').length };
  };
  const seed = await render('seed.html', imageSlide);
  const corrected = await render('corrected.html', imageSlide);
  assert.equal(seed.overflow, true);
  assert.equal(seed.clip, 'hidden');
  assert.equal(corrected.overflow, false);
  assert.equal(seed.label, '■ Sample group');
  assert.equal(corrected.label, seed.label);
  for (const view of [seed, corrected]) {
    assert.equal(view.svgText, 0);
    assert.equal(view.imageWidth, 96);
    assert.ok(view.pathWidth > 0);
    assert.doesNotMatch(view.text, /\b(?:42|24)\b/);
  }

  const original = w.read(`before-kit/${publicFile}`);
  const derivative = w.read(`next-kit/${publicFile}`);
  const clippedDraft = derivative.toString().replace('figcaption{margin-top:6px}',
    'figcaption{margin-top:6px;width:6ch;overflow:hidden;white-space:nowrap}');
  assert.notEqual(clippedDraft, derivative.toString());
  const clippedPin = w.put('clipped-copy.html', clippedDraft).sha256;
  w.putJson('clipped-copy-review.json', { schemaVersion: 1, kind: 'human-declared-deck-visual-review', deckSha256: clippedPin,
    findings: replay.slideOrder.map(slideId => slideId === 'result' ? { slideId, legend: 'clipped',
      numeric: { status: 'conflict', ocrText: '7', reviewedText: '1' } } : { slideId, legend: 'clear', numeric: null }) });
  const held = w.review('clipped-copy.html', 'clipped-copy-review.json', clippedPin, replay.slideOrder, 2);
  assert.equal(held.basis, 'human-declarations-only');
  assert.deepEqual(held.slides.find(row => row.slideId === 'result').reasons, ['legend-clipped', 'numeric-conflict']);
  const inspectDeck = async () => {
    const legend = document.querySelector('figcaption');
    const image = document.querySelector('img');
    await image.decode();
    return { order: [...document.querySelectorAll('main section')].map(s => s.id.slice(2)),
      legend: legend.innerText, clip: getComputedStyle(legend).overflowX, overflow: legend.scrollWidth > legend.clientWidth,
      text: document.body.innerText, width: image.naturalWidth, height: image.naturalHeight,
      png: image.currentSrc.split(',')[1] };
  };
  const clipped = await render('clipped-copy.html', inspectDeck);
  const clean = await render(`next-kit/${publicFile}`, inspectDeck);
  assert.equal(clipped.overflow, true);
  assert.equal(clipped.clip, 'hidden');
  assert.equal(clean.overflow, false);
  assert.equal(clean.legend, 'Legend: the black square marks placement only; it shows no study values.');
  assert.deepEqual(clean.order, replay.slideOrder);
  assert.ok(clean.text.includes(plain));
  assert.ok(!clean.text.includes(marker));
  assert.ok(!derivative.includes(Buffer.from(marker)));
  assert.ok(w.read('next-kit/private/speaker-notes.json').includes(Buffer.from(marker)));
  assert.equal(clean.width, 120);
  assert.equal(clean.height, 44);
  assert.equal(sha(Buffer.from(clean.png, 'base64')), receipt.figure.sha256);
  assert.equal(sha(derivative), replay.exportSha256);
  assert.deepEqual(w.read(`before-kit/${publicFile}`), original);
});
