import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const skill = new URL('../../skills/research-deck-assembly/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const local = path => process.platform === 'win32' ? /^[a-z]:[/\\]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
const vars = ['CHROMIUM', 'PDFLATEX', 'PDFTOTEXT', 'PDFTOPPM', 'POWERSHELL'];
const chosen = Object.fromEntries(vars.map(key => [key, process.env[`AIO_F147_${key}`]]));
const scratch = process.env.AIO_F147_SCRATCH;

function required(...keys) {
  const missing = keys.filter(key => !chosen[key]);
  return !scratch ? 'Set AIO_F147_SCRATCH to an offline scratch directory' : missing.length ? `Opt in with ${missing.map(key => `AIO_F147_${key}`).join(', ')}` : false;
}

function workspace(t) {
  assert.ok(local(scratch) && local(realpathSync(scratch)));
  const root = mkdtempSync(join(scratch, 'f147-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 }));
  const read = (name, max = 4 << 20) => {
    const path = join(root, name), size = statSync(path).size;
    assert.ok(size > 0 && size <= max, `Unexpected size: ${name}`);
    return readFileSync(path);
  };
  const put = (name, bytes) => { writeFileSync(join(root, name), bytes); return sha(read(name)); };
  function run(tool, args, status = 0) {
    const executable = tool === 'node' ? process.execPath : chosen[tool];
    assert.ok(local(executable) && local(realpathSync(executable)) && statSync(executable).isFile());
    const env = { ...process.env, TMPDIR: root, TEMP: root, TMP: root, SOURCE_DATE_EPOCH: '1700000000' };
    const result = spawnSync(executable, args, { cwd: root, env, encoding: 'utf8', timeout: 20000, maxBuffer: 4 << 20, windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr || result.stdout);
    return result;
  }
  function browser(name, flags) {
    const profile = mkdtempSync(join(root, 'profile-'));
    return run('CHROMIUM', ['--headless', '--no-first-run', '--no-default-browser-check', '--disable-default-apps',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
      '--disable-domain-reliability', '--disable-quic', '--metrics-recording-only', '--proxy-server=http://127.0.0.1:9',
      '--host-resolver-rules=MAP * ~NOTFOUND', `--user-data-dir=${profile}`, '--force-device-scale-factor=1',
      '--window-size=800,600', ...flags, pathToFileURL(join(root, name)).href]);
  }
  function capture(name, html, observe) {
    const path = `${name}.html`, png = `${name}.png`;
    const instrumented = html.replace('</body>', `<script>document.documentElement.dataset.observation = encodeURIComponent(JSON.stringify((${observe})()));</script></body>`);
    assert.notEqual(instrumented, html);
    const input = put(path, instrumented);
    const rendered = browser(path, ['--dump-dom', `--screenshot=${join(root, png)}`]);
    const obs = rendered.stdout.match(/data-observation="([^"]+)"/);
    assert.ok(obs, rendered.stdout.slice(0, 200));
    const bytes = read(png);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [800, 600]);
    assert.equal(sha(read(path)), input);
    return { observed: JSON.parse(decodeURIComponent(obs[1])), input, raster: sha(bytes), png, path };
  }
  const cli = (script, args, status) => run('node', [fileURLToPath(new URL(`scripts/${script}`, skill)), ...args], status);
  return { root, read, put, run, browser, capture, cli };
}

const html = (css, content) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${css}</style></head><body>${content}</body></html>`;

test('bilingual heading and density are measured again on the revised render', { skip: required('CHROMIUM') }, t => {
  const { capture } = workspace(t);
  const render = (id, heading, paragraph) => capture(id, html(`*{box-sizing:border-box}body{margin:0;background:white;color:black;font-family:Arial,sans-serif}
    main{width:500px;height:320px;padding:20px;overflow:hidden}h1{margin:0;white-space:nowrap;font-size:${id === 'before' ? 70 : 30}px}p{margin:10px 0 0;font:20px/25px Arial}`,
  `<main><h1>${heading}</h1><p>${paragraph}</p></main>`), () => {
    const main = document.querySelector('main'), h = main.querySelector('h1'), p = main.querySelector('p');
    return { headingClipped: h.scrollWidth > h.clientWidth, verticalOverflow: p.getBoundingClientRect().bottom > main.getBoundingClientRect().bottom,
      lines: p.clientHeight / Number.parseFloat(getComputedStyle(p).lineHeight), heading: h.innerText, body: p.innerText };
  });
  const line = 'Three sample cards are counted. <span lang="fr">Trois cartes sont comptées.</span>';
  const bad = render('before', 'Sample card walkthrough / <span lang="fr">Présentation des cartes</span>', `${line} `.repeat(10));
  const good = render('after', 'Cards / <span lang="fr">Cartes</span>', line);
  const findings = ({ observed }) => [observed.headingClipped && 'heading-clipped', observed.verticalOverflow && 'paragraph-overflow', observed.lines > 4 && 'paragraph-over-four-lines'].filter(Boolean);
  assert.deepEqual(findings(bad), ['heading-clipped', 'paragraph-overflow', 'paragraph-over-four-lines']);
  assert.deepEqual(findings(good), []);
  assert.equal(good.observed.heading, 'Cards / Cartes');
  assert.equal(good.observed.body, 'Three sample cards are counted. Trois cartes sont comptées.');
  assert.notEqual(bad.input, good.input);
  assert.notEqual(bad.raster, good.raster);
  const summary = view => ({ input: view.input, raster: view.raster, findings: findings(view), lines: view.observed.lines });
  t.diagnostic(JSON.stringify({ bad: summary(bad), good: summary(good) }));
});

function redBounds(ppm) {
  const match = /^P6\s+(\d+)\s+(\d+)\s+255\r?\n/.exec(ppm.subarray(0, 64).toString('ascii'));
  assert.ok(match);
  const width = Number(match[1]), height = Number(match[2]);
  assert.equal(ppm.length, match[0].length + width * height * 3);
  let left = width, top = height, right = -1, bottom = -1, count = 0;
  for (let y = 0, i = match[0].length; y < height; y++) for (let x = 0; x < width; x++, i += 3) {
    if (ppm[i] < 220 || ppm[i + 1] > 50 || ppm[i + 2] > 50) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); count++;
  }
  assert.ok(count > 500);
  return { left, right, top, bottom };
}

test('compiled Beamer frame records figure–citation collision and clears after moving the figure', {
  skip: required('PDFLATEX', 'PDFTOTEXT', 'PDFTOPPM'), timeout: 60000,
}, t => {
  const { put, read, run } = workspace(t);
  const evidence = String.raw`\begin{thebibliography}{1}\bibitem{fixture} Card count ledger, synthetic revision 1.\end{thebibliography}`;
  const source = put('evidence.tex', `${evidence}\n`);
  const version = run('PDFLATEX', ['--version']).stdout;
  assert.match(version, /MiKTeX|TeX Live/);
  const flags = /MiKTeX/.test(version) ? ['--disable-installer', '--disable-write18'] : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
  function render(id, figY) {
    const tex = put(`${id}.tex`, String.raw`\documentclass{beamer}
\setbeamertemplate{navigation symbols}{}
\begin{document}
\begin{frame}[plain]{Fixture result}
\setlength{\unitlength}{1pt}
\begin{picture}(220,100)
\put(18,${figY}){\color[rgb]{1,0,0}\rule{110pt}{15pt}}
\put(25,22){\color{black}Evidence \cite{fixture}}
\end{picture}
\end{frame}
\begin{frame}[plain]{Sources}\input{evidence.tex}\end{frame}
\end{document}
`);
    for (let i = 0; i < 2; i++) run('PDFLATEX', [...flags, '-interaction=nonstopmode', '-halt-on-error', `${id}.tex`]);
    assert.doesNotMatch(read(`${id}.log`).toString(), /undefined|Rerun to get/);
    const pdf = sha(read(`${id}.pdf`));
    const text = run('PDFTOTEXT', ['-layout', `${id}.pdf`, '-']).stdout;
    assert.match(text, /Evidence\s+\[1\]/);
    assert.match(text, /Card count ledger, synthetic revision 1\./);
    const bbox = run('PDFTOTEXT', ['-f', '1', '-l', '1', '-bbox', `${id}.pdf`, '-']).stdout;
    const citationWords = [...bbox.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(Evidence|\[1\])<\/word>/g)];
    assert.deepEqual(citationWords.map(m => m[5]), ['Evidence', '[1]']);
    const citation = { left: +citationWords[0][1], right: +citationWords[1][3],
      top: Math.min(...citationWords.map(m => +m[2])), bottom: Math.max(...citationWords.map(m => +m[4])) };
    run('PDFTOPPM', ['-f', '1', '-l', '1', '-r', '72', `${id}.pdf`, id]);
    const pixels = read(`${id}-1.ppm`), figure = redBounds(pixels);
    const collision = figure.left < citation.right && figure.right > citation.left && figure.top < citation.bottom && figure.bottom > citation.top;
    assert.equal(sha(read('evidence.tex')), source);
    assert.equal(sha(read(`${id}.pdf`)), pdf);
    return { frame: 1, tex, pdf, raster: sha(pixels), citation, figure, collision };
  }
  const failing = render('collision', 20), fixed = render('separated', 48);
  assert.equal(failing.collision, true);
  assert.equal(fixed.collision, false);
  assert.deepEqual(failing.citation, fixed.citation);
  assert.notEqual(failing.raster, fixed.raster);
  t.diagnostic(JSON.stringify({ source, failing, fixed }));
});

test('exact defense deck prints in order; notes match and an inserted hidden claim fails replay', {
  skip: required('CHROMIUM', 'PDFTOTEXT'), timeout: 45000,
}, t => {
  const w = workspace(t);
  cpSync(new URL('assets/synthetic/', skill), w.root, { recursive: true });
  const deck = 'kit/public/deck.html';
  const build = (mode, status) => w.cli('deck.mjs', [mode, w.root, 'outline.json', 'notes.json', 'kit'], status);
  build('build');
  const replay = JSON.parse(build('verify').stdout), approved = w.read(deck);
  const outline = JSON.parse(w.read('outline.json'));
  const noteSource = JSON.parse(w.read('notes.json'));
  const noteOutput = JSON.parse(w.read('kit/private/speaker-notes.json'));
  assert.deepEqual(replay.slideOrder, ['intro', 'result', 'close']);
  assert.deepEqual(noteOutput.notes, noteSource.notes);
  assert.equal(sha(w.read(outline.heldEvidence.name)), outline.heldEvidence.sha256);
  const hidden = 'The cards predict every future count.';
  const tampered = approved.toString().replace(`<p>${outline.slides[0].statement}</p>`, `<p hidden>${hidden}</p>`);
  assert.ok(tampered.includes(hidden));
  w.put(deck, `${tampered}${' '.repeat(approved.length - Buffer.byteLength(tampered))}`);
  assert.match(build('verify', 1).stderr, /Deck replay differs/);
  assert.equal(w.put(deck, approved), replay.exportSha256);
  assert.doesNotMatch(approved.toString(), /<[^>]*\bhidden\b|The cards predict|SYNTHETIC-PRIVATE-NOTE-41/);
  assert.ok(noteOutput.notes.some(note => note.text.includes('SYNTHETIC-PRIVATE-NOTE-41')));
  w.browser(deck, ['--no-pdf-header-footer', `--print-to-pdf=${join(w.root, 'defense.pdf')}`]);
  const pdf = sha(w.read('defense.pdf'));
  const pages = w.run('PDFTOTEXT', ['-layout', 'defense.pdf', '-']).stdout.split('\f').map(p => p.trim()).filter(Boolean);
  assert.equal(pages.length, replay.slideOrder.length);
  for (const [i, slide] of outline.slides.entries()) {
    assert.ok(pages[i].includes(slide.title), pages[i]);
    assert.ok(pages[i].replace(/\s+/g, ' ').includes(slide.statement), pages[i]);
    assert.ok(!pages[i].includes(hidden) && !pages[i].includes('SYNTHETIC-PRIVATE-NOTE-41'));
  }
  assert.match(pages[1], /Evidence paired-result.*\/meanDifference/);
  assert.equal(sha(w.read(deck)), replay.exportSha256);
  t.diagnostic(JSON.stringify({ deck: replay.exportSha256, pdf, evidence: outline.heldEvidence.sha256 }));
});

test('matching rendered HTML slides differ in native text and screenshot-only structure', {
  skip: required('CHROMIUM'), timeout: 45000,
}, t => {
  const w = workspace(t);
  const css = 'html,body{margin:0;background:white;color:black;font:32px Arial}main{padding:42px}img{display:block;width:800px;height:600px}';
  const observe = () => ({ claimed: document.body.dataset.classification,
    objects: Array.from(document.body.querySelectorAll('main, h1, p, img'), node => node.tagName),
    text: document.body.innerText.trim(), screenshot: !!document.querySelector('img')?.naturalWidth });
  const native = w.capture('native', html(css, '<main><h1>Card count</h1><p>Three cards · Fixture ledger 1</p></main>').replace('<body>', '<body data-classification="editable">'), observe);
  const screenshot = w.capture('flattened', html(css, `<img alt="Card count slide" src="data:image/png;base64,${w.read(native.png).toString('base64')}">`).replace('<body>', '<body data-classification="editable">'), observe);
  const classify = ({ observed }) => observed.objects.includes('H1') && observed.objects.includes('P') ? 'editable' : observed.screenshot ? 'screenshot-only' : 'unknown';
  assert.equal(classify(native), native.observed.claimed);
  assert.equal(screenshot.observed.claimed, 'editable');
  assert.equal(classify(screenshot), 'screenshot-only');
  assert.deepEqual(screenshot.observed.objects, ['IMG']);
  assert.equal(screenshot.observed.text, '');
  assert.match(native.observed.text, /Three cards · Fixture ledger 1/);
  assert.equal(native.raster, screenshot.raster);
  t.diagnostic(JSON.stringify({ native, screenshot }));
});

const windowsOcr = String.raw`param([string]$Image)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1'
} | Select-Object -First 1
function Wait-Result($operation, [type]$resultType) {
  $task = $method.MakeGenericMethod($resultType).Invoke($null, @($operation))
  if (-not $task.Wait(5000)) { throw 'Windows OCR operation timed out' }
  $task.Result
}
$language = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object LanguageTag -eq 'en-US' | Select-Object -First 1
if (-not $language) { throw 'Preinstalled en-US Windows OCR is required' }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
$file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Image)) ([Windows.Storage.StorageFile])
$stream = Wait-Result ($file.OpenAsync([Windows.Storage.FileAccessMode,Windows.Storage,ContentType=WindowsRuntime]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
try {
  $decoder = Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Wait-Result ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  try {
    $result = Wait-Result ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    foreach ($line in $result.Lines) { $line.Text }
  } finally { $bitmap.Dispose() }
} finally { $stream.Dispose() }
`;

test('real raster OCR and measured legend clipping hold one deck; the public derivative omits the private note', {
  skip: process.platform !== 'win32' ? 'This observation requires preinstalled Windows OCR' : required('CHROMIUM', 'POWERSHELL'), timeout: 45000,
}, t => {
  const w = workspace(t);
  cpSync(new URL('assets/synthetic/', skill), w.root, { recursive: true });
  w.cli('deck.mjs', ['build', w.root, 'outline.json', 'notes.json', 'kit']);
  const replay = JSON.parse(w.cli('deck.mjs', ['verify', w.root, 'outline.json', 'notes.json', 'kit']).stdout);
  const notes = w.read('kit/private/speaker-notes.json'), approved = w.read('kit/public/deck.html');
  const marker = 'SYNTHETIC-PRIVATE-NOTE-41';
  assert.ok(notes.includes(Buffer.from(marker)));
  assert.ok(!approved.includes(Buffer.from(marker)));
  assert.equal(sha(approved), replay.exportSha256);
  const { heldEvidence } = JSON.parse(w.read('outline.json'));
  const evidence = w.read(heldEvidence.name);
  assert.equal(sha(evidence), heldEvidence.sha256);
  const reviewedText = String(JSON.parse(evidence).meanDifference);
  assert.equal(reviewedText, '1');
  // The private scratch review copy allows only the inline observation script; the published candidate is unchanged.
  const clipped = approved.toString().replace("style-src 'unsafe-inline';", "style-src 'unsafe-inline'; script-src 'unsafe-inline';").replace('</style>', `
    header,main>section:not(#s-result){display:none}#s-result figcaption{width:7ch;overflow:hidden;white-space:nowrap}
    .ocr-fixture{font:bold 50px Arial;color:black;background:white;margin:12px 0}</style>`)
    .replace('<figure>', '<p class="ocr-fixture">Readout 24</p><figure>');
  const view = w.capture('clipped', clipped, () => {
    const legend = document.querySelector('#s-result figcaption');
    return { overflows: legend.scrollWidth > legend.clientWidth, overflow: getComputedStyle(legend).overflowX, slide: legend.closest('section').id };
  });
  assert.deepEqual(view.observed, { overflows: true, overflow: 'hidden', slide: 's-result' });
  w.put('ocr.ps1', windowsOcr);
  const output = w.run('POWERSHELL', ['-NoProfile', '-NonInteractive', '-File', 'ocr.ps1', join(w.root, view.png)]).stdout;
  const numericLines = output.split(/\r?\n/).flatMap(line => /^Readout\s+(\d+)$/i.exec(line.trim())?.slice(1) ?? []);
  assert.deepEqual(numericLines, ['24'], output);
  const [ocrText] = numericLines;
  assert.notEqual(ocrText, reviewedText);
  assert.equal(sha(w.read(view.png)), view.raster);
  w.put('review.json', JSON.stringify({ schemaVersion: 1, kind: 'human-declared-deck-visual-review', deckSha256: view.input,
    findings: replay.slideOrder.map(slideId => slideId === 'result' ? { slideId, legend: 'clipped', numeric: { status: 'conflict', ocrText, reviewedText } } : { slideId, legend: 'unknown', numeric: null }) }));
  const report = JSON.parse(w.cli('visual-evidence.mjs', [w.root, view.path, 'review.json', view.input, 'result', ...replay.slideOrder], 2).stdout);
  assert.equal(report.deckSha256, view.input);
  assert.deepEqual(report.slides.find(s => s.slideId === 'result')?.reasons, ['legend-clipped', 'numeric-conflict']);
  t.diagnostic(JSON.stringify({ clippedDeck: view.input, raster: view.raster, reviewedEvidence: heldEvidence.sha256,
    ocrText, reviewedText, notes: sha(notes), derivative: replay.exportSha256 }));
});
