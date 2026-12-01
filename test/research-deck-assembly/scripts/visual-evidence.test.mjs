import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const optIns = ['AIO_TEST_DECK_LINEAGE_CHROMIUM', 'AIO_TEST_PDFTOTEXT', 'AIO_TEST_SCRATCH'];
const missing = optIns.filter(name => !process.env[name]);
const checker = fileURLToPath(new URL('../../../skills/research-deck-assembly/scripts/visual-evidence.mjs', import.meta.url));
const sha = data => createHash('sha256').update(data).digest('hex');
const json = data => `${JSON.stringify(data, null, 2)}\n`;
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const marker = 'SYNTHETIC CONFIDENTIAL NOTE 5069';
const draft = { revision: 'A', slotSeconds: 300, slides: [
  { id: 'intro', title: 'Paper guide trial', text: 'We tried a paper guide on two empty boxes.', budgetSeconds: 60 },
  { id: 'result', title: 'Labels stayed in place', text: 'Measured value: 1', budgetSeconds: 155 },
  { id: 'close', title: 'Next check', text: 'Repeat the trial on a full box.', budgetSeconds: 85 },
  { id: 'backup', title: 'Backup setup', text: 'Both boxes were empty at the start.', budgetSeconds: 0 },
] };
const revised = { revision: 'B', slotSeconds: 300, slides: [
  draft.slides[0], { ...draft.slides[1], title: 'Result applies to empty boxes', budgetSeconds: 145 },
  { ...draft.slides[2], text: 'Try a full box before making a broader claim.', budgetSeconds: 95 },
  draft.slides[3],
] };
const legend = 'Legend: the left mark denotes the test and the right mark denotes the comparison.';
const anchor = (plan, slide) => `Slide ${slide.id} / Revision ${plan.revision}`;

function local(name, value, dir = false) {
  const isLocal = path => process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
  assert.ok(isLocal(value), `${name}: select a trusted absolute local path`);
  const path = realpathSync(value);
  assert.ok(isLocal(path), `${name}: resolved path must be local`);
  assert.ok(dir ? lstatSync(path).isDirectory() : lstatSync(path).isFile(), `${name}: unexpected file type`);
  if (!dir && process.platform === 'win32') assert.match(path, /\.exe$/i);
  return path;
}

// Static fixture instrumentation only: no devtools injection or input from a real deck.
const measurement = `addEventListener('load', () => {
  const slides = Array.from(document.querySelectorAll('section'), s => {
    const legend = s.querySelector('figcaption');
    const heading = s.querySelector('h1');
    const body = s.querySelector('.body');
    return { id: s.id, anchor: s.querySelector('.anchor').textContent, heading: heading.textContent,
      body: body.textContent, editable: heading.isContentEditable && body.isContentEditable,
      legend: legend ? { available: legend.clientWidth, needed: legend.scrollWidth,
        overflow: getComputedStyle(legend).overflowX } : null };
  });
  document.documentElement.dataset.observed = encodeURIComponent(JSON.stringify(slides));
}, { once: true });`;
const measurementCsp = createHash('sha256').update(measurement).digest('base64');
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function render(plan, { omitBackup = false, clipped = false, privateNotes = null } = {}) {
  const slides = plan.slides.filter(slide => !omitBackup || slide.id !== 'backup');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${measurementCsp}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Synthetic conference deck</title>
<style>
@page{size:720px 405px;margin:0}*{box-sizing:border-box}body{margin:0;font:18px/1.3 Arial,sans-serif}
section{width:700px;height:370px;padding:28px;break-inside:avoid}section:not(:last-child){break-after:page}
h1,p,figure{margin:0 0 12px}h1{font-size:28px}figcaption{width:${clipped ? 52 : 644}px;font-size:16px;overflow:hidden;white-space:nowrap}
</style></head><body><main>${slides.map(slide => `<section id="${slide.id}">
<p class="anchor">${anchor(plan, slide)}</p><h1 contenteditable="true">${escape(slide.title)}</h1>
<p class="body" contenteditable="true">${escape(slide.text)}</p>
${slide.id === 'result' ? `<figure><figcaption>${legend}</figcaption></figure>` : ''}
${privateNotes ? `<aside>${escape(privateNotes.entries.find(entry => entry.id === slide.id).privateText)}</aside>` : ''}
</section>`).join('\n')}</main><script>${measurement}</script></body></html>`;
}

function notes(plan, durations) {
  return { sourceSha256: sha(json(plan)), entries: plan.slides.map((slide, i) => ({
    id: slide.id, title: slide.title, cue: slide.text, seconds: durations[i],
    privateText: slide.id === 'result' ? marker : `Synthetic cue for ${slide.id}.`,
  })) };
}

function checkTiming(planBytes, noteBytes) {
  const plan = JSON.parse(decode(planBytes)), detail = JSON.parse(decode(noteBytes));
  assert.equal(detail.sourceSha256, sha(planBytes), 'notes are for a different editable plan revision');
  assert.deepEqual(detail.entries.map(({ id, title, cue }) => [id, title, cue]),
    plan.slides.map(({ id, title, text }) => [id, title, text]), 'note cue differs from edited source');
  assert.ok(detail.entries.every(({ id, seconds }) => Number.isSafeInteger(seconds) && (id === 'backup' ? seconds === 0 : seconds > 0)));
  assert.equal(plan.slides.reduce((sum, slide) => sum + slide.budgetSeconds, 0), plan.slotSeconds);
  const seconds = detail.entries.reduce((sum, note) => sum + note.seconds, 0);
  const slideOverruns = detail.entries.flatMap((entry, i) => {
    const overBy = entry.seconds - plan.slides[i].budgetSeconds;
    return overBy > 0 ? [{ slideId: entry.id, overBy }] : [];
  });
  return { seconds, overBy: Math.max(0, seconds - plan.slotSeconds), slideOverruns };
}

function parity(plan, pages) {
  const findings = pages.length !== plan.slides.length ? ['slide-count'] : [];
  for (const [index, slide] of plan.slides.entries()) {
    const page = pages[index];
    if (!page) findings.push(`missing:${slide.id}`);
    else if (page[0] !== anchor(plan, slide) || page[1] !== slide.title || page[2] !== slide.text) findings.push(`content:${slide.id}`);
  }
  return findings;
}

function ioFor(t) {
  const [chrome, text, scratch] = optIns.map((name, i) => local(name, process.env[name], i === 2));
  const root = mkdtempSync(join(scratch, 'native-deck-notes-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 }));
  const path = name => join(root, name);
  const env = { TMP: root, TEMP: root, TMPDIR: root, HOME: root, USERPROFILE: root,
    ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
      LOCALAPPDATA: root, APPDATA: root } : {}) };
  const write = (name, data) => writeFileSync(path(name), data, { flag: 'wx' });
  function read(name) {
    const entry = lstatSync(path(name));
    assert.ok(entry.isFile() && entry.size > 0 && entry.size <= 2 ** 20, `Expected a bounded file: ${name}`);
    return readFileSync(path(name));
  }
  function run(exe, args, status = 0) {
    const res = spawnSync(exe, args, { cwd: root, env, shell: false, windowsHide: true, timeout: 20_000, maxBuffer: 2 ** 20 });
    assert.ifError(res.error);
    assert.equal(res.signal, null);
    assert.equal(res.status, status, res.stderr?.toString('utf8').slice(0, 1600));
    return res.stdout;
  }
  function browser(name, flag) {
    const profile = mkdtempSync(path('profile-'));
    const sourcePin = sha(read(name));
    const result = run(chrome, [
      '--headless', '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
      '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only', '--disable-breakpad', '--no-pings',
      '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
      `--user-data-dir=${profile}`, '--window-size=800,1200', '--force-device-scale-factor=1',
      '--no-pdf-header-footer', '--print-to-pdf-no-header', flag, pathToFileURL(path(name)).href,
    ]);
    assert.equal(sha(read(name)), sourcePin);
    return { result, sourcePin };
  }
  function observe(name) {
    const { result, sourcePin } = browser(name, '--dump-dom');
    const attr = /<html\b[^>]*\bdata-observed="([^"]+)"/iu.exec(decode(result));
    assert.ok(attr, 'Chromium did not return a native layout observation');
    return { sourcePin, slides: JSON.parse(decodeURIComponent(attr[1])) };
  }
  function print(html, output) {
    const { sourcePin } = browser(html, `--print-to-pdf=${path(output)}`);
    const pdf = read(output);
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    const result = run(text, ['-layout', '-enc', 'UTF-8', '-eol', 'unix', path(output), '-']);
    const pages = decode(result).split('\f');
    assert.equal(pages.pop().trim(), '', 'Missing physical page delimiters');
    const lines = pages.map(page => page.split('\n').map(line => line.trim()).filter(Boolean));
    assert.ok(lines.length > 0 && lines.every(page => page.length > 0));
    assert.equal(sha(read(output)), sha(pdf));
    return { sourcePin, pdfSha256: sha(pdf), textSha256: sha(result), pages: lines };
  }
  function review(name, pin, slides, finding, status) {
    write('review.json', json({ schemaVersion: 1, kind: 'human-declared-deck-visual-review', deckSha256: pin,
      findings: slides.map(({ id, legend }) => ({ slideId: id, legend: isClipped(legend) ? 'clipped' : 'clear',
        numeric: id === 'result' ? finding : null })) }));
    return JSON.parse(decode(run(process.execPath,
      [checker, root, name, 'review.json', pin, 'result', ...slides.map(({ id }) => id)], status)));
  }
  return { write, read, observe, print, review };
}

const isClipped = legend => legend?.overflow === 'hidden' && legend.needed > legend.available;

function checkView(plan, observed, clipExpected) {
  assert.deepEqual(observed.slides.map(({ id, anchor, heading, body, editable }) => [id, anchor, heading, body, editable]),
    plan.slides.map(slide => [slide.id, anchor(plan, slide), slide.title, slide.text, true]));
  const result = observed.slides.find(slide => slide.id === 'result').legend;
  assert.ok(result?.available > 0 && result.needed > 0);
  assert.equal(result.overflow, 'hidden');
  assert.equal(result.needed > result.available, clipExpected, 'native legend clipping differs from expectation');
  return result;
}

function verifyPair(read, pin, pdfName) {
  const manifestBytes = read('pair-b.json');
  assert.equal(sha(manifestBytes), pin, 'pair manifest changed');
  const manifest = JSON.parse(decode(manifestBytes));
  assert.equal(manifest.revision, 'B');
  for (const [role, name] of Object.entries({ plan: 'plan-b.json', source: 'editable-b.html', pdf: pdfName, notes: 'notes-b.json' })) {
    assert.equal(sha(read(name)), manifest[role], `pinned ${role} differs`);
  }
  return manifest;
}

test('native deck notes: missing backup, stale export, edited timing, legend and notes-free PDF', {
  skip: missing.length ? `Native check open: select ${missing.join(', ')}` : false,
  timeout: 150_000,
}, t => {
  const io = ioFor(t);
  const draftNotes = notes(draft, [60, 180, 85, 0]);
  const updatedNotes = notes(revised, [60, 145, 95, 0]);
  for (const [tag, plan, note] of [['a', draft, draftNotes], ['b', revised, updatedNotes]]) {
    io.write(`plan-${tag}.json`, json(plan));
    io.write(`notes-${tag}.json`, json(note));
  }
  const a = io.read('plan-a.json'), b = io.read('plan-b.json');
  const aNotes = io.read('notes-a.json'), bNotes = io.read('notes-b.json');
  assert.deepEqual([JSON.parse(decode(a)), JSON.parse(decode(b))], [draft, revised]);
  const oldTiming = checkTiming(a, aNotes), newTiming = checkTiming(b, bNotes);
  assert.deepEqual(oldTiming, { seconds: 325, overBy: 25, slideOverruns: [{ slideId: 'result', overBy: 25 }] });
  assert.deepEqual(newTiming, { seconds: 300, overBy: 0, slideOverruns: [] });
  assert.throws(() => checkTiming(b, aNotes), /different editable plan revision/);
  assert.throws(() => checkTiming(b, Buffer.from(json({ ...draftNotes, sourceSha256: sha(b) }))), /cue differs from edited source/);

  // Build both projections from the same allowlisted synthetic slides; never simply hide notes with CSS.
  io.write('private-a.html', render(draft, { omitBackup: true, clipped: true, privateNotes: draftNotes }));
  io.write('public-a.html', render(draft, { omitBackup: true, clipped: true }));
  io.write('editable-b.html', render(revised));
  const privatePdf = io.print('private-a.html', 'private-a.pdf');
  const priorPdf = io.print('public-a.html', 'public-a.pdf');
  const currentPdf = io.print('editable-b.html', 'deck-b.pdf');
  assert.deepEqual([privatePdf.pages.length, priorPdf.pages.length, currentPdf.pages.length], [3, 3, 4]);
  assert.deepEqual(parity(draft, priorPdf.pages), ['slide-count', 'missing:backup']);
  assert.deepEqual(parity(revised, priorPdf.pages), ['slide-count', 'content:intro', 'content:result', 'content:close', 'missing:backup']);
  assert.deepEqual(parity(revised, currentPdf.pages), []);

  const stale = io.observe('public-a.html'), current = io.observe('editable-b.html');
  assert.equal(stale.sourcePin, priorPdf.sourcePin);
  assert.equal(current.sourcePin, currentPdf.sourcePin);
  const clipped = checkView({ ...draft, slides: draft.slides.slice(0, -1) }, stale, true);
  const clear = checkView(revised, current, false);
  assert.equal(current.slides.length, 4);
  assert.notEqual(current.slides.length, priorPdf.pages.length);

  assert.match(decode(aNotes), new RegExp(marker));
  assert.match(decode(io.read('private-a.html')), new RegExp(marker));
  assert.match(privatePdf.pages[1].join('\n'), new RegExp(marker));
  const publicText = [decode(io.read('public-a.html')), decode(io.read('editable-b.html')),
    priorPdf.pages.flat().join('\n'), currentPdf.pages.flat().join('\n')];
  for (const { privateText } of draftNotes.entries) {
    assert.ok(publicText.every(body => !body.includes(privateText)), 'private cue escaped into a public source or extracted PDF');
  }
  for (const [index, page] of privatePdf.pages.entries()) {
    assert.deepEqual(page.filter(line => line !== draftNotes.entries[index].privateText), priorPdf.pages[index]);
  }

  // This is a stipulated OCR claim compared against Poppler's text-layer result, not a live OCR run.
  const extracted = /^Measured value: (\d+)$/.exec(priorPdf.pages[1][2])?.[1];
  assert.equal(extracted, '1');
  const seededOcr = '7';
  const compare = ocr => ocr === extracted ? 'match' : 'conflict';
  assert.equal(compare(seededOcr), 'conflict');
  assert.equal(compare('1'), 'match');
  const held = io.review('public-a.html', stale.sourcePin, stale.slides,
    { status: compare(seededOcr), ocrText: seededOcr, reviewedText: extracted }, 2);
  assert.equal(held.basis, 'human-declarations-only');
  assert.equal(held.status, 'held');
  assert.deepEqual(held.slides.map(({ slideId, reasons }) => [slideId, reasons]),
    [['intro', []], ['result', ['legend-clipped', 'numeric-conflict']], ['close', []]]);

  const manifest = { revision: 'B', plan: sha(b), source: current.sourcePin, pdf: currentPdf.pdfSha256, notes: sha(bNotes) };
  const pairBytes = json(manifest);
  io.write('pair-b.json', pairBytes);
  assert.deepEqual(verifyPair(io.read, sha(pairBytes), 'deck-b.pdf'), manifest);
  assert.throws(() => verifyPair(io.read, sha(pairBytes), 'public-a.pdf'), /pinned pdf differs/);
  assert.notEqual(priorPdf.pdfSha256, currentPdf.pdfSha256);
  t.diagnostic(JSON.stringify({
    criteria: ['e7fa0db77b65', 'c0a07e3a6528'],
    draft: { planSha256: sha(a), notesSha256: sha(aNotes), timing: oldTiming, parity: parity(draft, priorPdf.pages),
      sourceSha256: stale.sourcePin, pdfSha256: priorPdf.pdfSha256, textSha256: priorPdf.textSha256, legend: clipped },
    edited: { ...manifest, pairSha256: sha(pairBytes), textSha256: currentPdf.textSha256, timing: newTiming, legend: clear },
    privateControl: { sourceSha256: privatePdf.sourcePin, pdfSha256: privatePdf.pdfSha256, textSha256: privatePdf.textSha256 },
    numeric: { seededOcr, extracted, status: compare(seededOcr) },
    notRun: ['live OCR', 'measured rehearsal', 'manual review and assistive technology', 'user testing', 'rights approval'],
  }));
});
