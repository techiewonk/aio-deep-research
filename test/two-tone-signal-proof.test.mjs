import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import test from 'node:test';

const rate = 64;
const start = 128;
const end = 192; // half-open absolute sample indices; time is index / rate
const scale = 1e9;
const tones = [{ hz: 5, amplitude: 1 }, { hz: 12, amplitude: 0.5 }];
const eps = 1e-8;
const pin = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const close = (actual, expected, tolerance = eps) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `${actual} != ${expected} (±${tolerance})`);

const ledger = {
  schemaVersion: 1, interval: [start, end], sampleRateHz: rate, window: 'rectangular (weight 1)',
  signal: 'sum of zero-phase sines at t = (sampleIndex - 128) / 64', tones, amplitudeScale: scale,
  rows: Array.from({ length: end - start }, (_, n) => ({ sampleIndex: start + n, amplitudeNano: Math.round(scale *
    tones.reduce((sum, tone) => sum + tone.amplitude * Math.sin(2 * Math.PI * tone.hz * n / rate), 0)) })),
};
const ledgerSha256 = pin(ledger);
const rowIds = ledger.rows.map(row => row.sampleIndex);
const N = ledger.rows.length;
const bins = Array.from({ length: N / 2 + 1 }, (_, k) => {
  let re = 0, im = 0;
  for (const { sampleIndex, amplitudeNano } of ledger.rows) {
    const angle = 2 * Math.PI * k * (sampleIndex - start) / N;
    re += amplitudeNano / scale * Math.cos(angle);
    im -= amplitudeNano / scale * Math.sin(angle);
  }
  const amplitude = Math.hypot(re, im) * (k === 0 || k === N / 2 ? 1 : 2) / N;
  return { hz: k * rate / N, amplitudeNano: Math.round(amplitude * scale) };
});
const peaks = bins.filter((b, k) => k > 0 && k < N / 2 && b.amplitudeNano > scale / 4 &&
  b.amplitudeNano > bins[k - 1].amplitudeNano && b.amplitudeNano > bins[k + 1].amplitudeNano);
const reference = {
  frequency: { ledgerSha256, interval: [start, end], sampleRateHz: rate, window: ledger.window, rowIds, bins },
  time: { ledgerSha256, interval: [start, end], rowIds, points: ledger.rows.map(({ sampleIndex, amplitudeNano }) =>
    ({ sampleIndex, seconds: sampleIndex / rate, amplitudeNano })) },
};
// Replay only a stale time panel: same IDs and amplitudes, translated time domain.
const stale = { frequency: reference.frequency, time: { ...reference.time, interval: [start + N, end + N],
  points: reference.time.points.map(p => ({ ...p, seconds: p.seconds + 1 })) } };

function audit({ frequency, time }) {
  const findings = [];
  for (const panel of [frequency, time]) {
    if (panel.ledgerSha256 !== ledgerSha256 || JSON.stringify(panel.rowIds) !== JSON.stringify(rowIds)) findings.push('ledger-mismatch');
  }
  const [a, b] = ledger.interval;
  if (frequency.interval[0] !== a || frequency.interval[1] !== b || time.interval[0] !== a || time.interval[1] !== b ||
      time.points.some(p => p.seconds !== p.sampleIndex / rate)) findings.push('stale-interval');
  if (time.points.length !== N || time.points.some((p, i) => p.sampleIndex !== rowIds[i] ||
      p.amplitudeNano !== ledger.rows[i].amplitudeNano)) findings.push('time-sample-mismatch');
  if (frequency.sampleRateHz !== rate || frequency.window !== ledger.window) findings.push('sampling-settings-mismatch');
  if (JSON.stringify(frequency.bins) !== JSON.stringify(bins)) findings.push('frequency-bin-mismatch');
  return findings;
}

const intervalLabel = ([a, b]) => `[${a / rate}, ${b / rate}) s`;
function page({ frequency, time }) {
  const txt = (x, y, value, attrs = '') => `<text x="${x}" y="${y}" ${attrs}>${value}</text>`;
  const rule = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="axis"/>`;
  const panel = (id, body) => `<svg id="${id}" width="720" height="218" viewBox="0 0 720 218" role="img" aria-labelledby="${id}-title">${body}</svg>`;
  const x = fraction => 74 + 600 * fraction;
  const fixed = number => number.toFixed(6);
  const tx = p => x((p.seconds * rate - time.interval[0]) / (time.interval[1] - time.interval[0]));
  const ty = p => 101 - 38 * p.amplitudeNano / scale;
  const fx = b => x(b.hz / (rate / 2));
  const fy = b => 162 - 108 * b.amplitudeNano / scale;
  const axisTicks = (y, ticks) => ticks.map(([pos, label]) => rule(x(pos), y, x(pos), y + 4) + txt(x(pos), y + 19, label, 'text-anchor="middle"')).join('');
  const timeSvg = panel('time', txt(20, 23, 'Time-domain samples', 'id="time-title" class="title"') +
    txt(700, 23, intervalLabel(time.interval), 'id="time-interval" text-anchor="end"') + txt(400, 23, 'Amplitude (a.u.)') +
    rule(74, 44, 74, 158) + rule(74, 158, 674, 158) + rule(74, 101, 674, 101) +
    [-1.5, 0, 1.5].map(v => txt(64, 105 - v * 38, v, 'text-anchor="end"')).join('') +
    axisTicks(158, [0, 0.25, 0.5, 0.75, 1].map(f => [f, time.interval[0] / rate + f])) +
    txt(374, 203, 'Time (s)', 'text-anchor="middle"') +
    `<polyline id="samples" class="data" points="${time.points.map(p => `${fixed(tx(p))},${fixed(ty(p))}`).join(' ')}"/>`);
  const spectrumSvg = panel('frequency', txt(20, 23, 'One-sided amplitude by frequency bin', 'id="frequency-title" class="title"') +
    txt(700, 23, intervalLabel(frequency.interval), 'id="frequency-interval" text-anchor="end"') +
    txt(400, 23, 'Amplitude (a.u.)') + rule(74, 54, 74, 162) + rule(74, 162, 674, 162) +
    [0, 0.5, 1].map(v => txt(64, 166 - v * 108, v, 'text-anchor="end"')).join('') +
    axisTicks(162, [0, 8, 16, 24, 32].map(hz => [hz / 32, hz])) + txt(374, 203, 'Frequency (Hz)', 'text-anchor="middle"') +
    frequency.bins.map(b => `<line class="data stem" x1="${fixed(fx(b))}" y1="162" x2="${fixed(fx(b))}" y2="${fixed(fy(b))}"/>`).join('') +
    peaks.map(b => txt(fx(b) + 10, fy(b) + 2, `${b.hz} Hz`, 'class="peak"')).join(''));
  // Static proof, not a shipped interactive chart. The inline script only measures layout.
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>Two-tone signal proof</title>
<style>body{background:#fff;color:#171717;font:14px Arial,sans-serif;margin:16px}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0 8px}svg{display:block}text{fill:#171717}.title{font-size:16px;font-weight:bold}.axis{stroke:#aaa}.data{stroke:#262626;stroke-width:2;fill:none}.stem{stroke-linecap:butt}pre{display:none}</style>
<h1>Two-tone signal proof</h1><p>${frequency.sampleRateHz} Hz sampling; ${N} samples; ${frequency.window}</p>${timeSvg}${spectrumSvg}<table><caption>Peak bins</caption><thead><tr><th scope="col">Frequency (Hz)</th><th scope="col">Amplitude (a.u.)</th></tr></thead><tbody>${peaks.map(b => `<tr><td>${b.hz}</td><td>${b.amplitudeNano / scale}</td></tr>`).join('')}</tbody></table><pre id="receipt"></pre>
<script>
const byId = id => document.getElementById(id);
const panel = id => byId(id);
const rect = el => {const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
const point = (el,x,y) => {const p=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return [p.x,p.y]};
const samples = byId('samples');
const dataPoint = p => point(samples,p.x,p.y);
const stems = [...document.querySelectorAll('.stem')];
const attr = (el,name) => el[name].baseVal.value;
const label = el => [el.textContent, rect(el)];
const receipt = {
  viewport:[innerWidth,innerHeight], dpr:devicePixelRatio, ua:navigator.userAgent,
  panels:['time','frequency'].map(id => rect(panel(id))),
  origins:['time','frequency'].map(id => point(panel(id),0,0)),
  labels:['time','frequency'].map(id => [...panel(id).querySelectorAll('text')].map(label)),
  intervals:['time','frequency'].map(id=>byId(id+'-interval').textContent),
  settings:document.querySelector('p').textContent,
  samplePoints:Array.from(samples.points,dataPoint),
  sampleHits:Array.from(samples.points,p=>{const [x,y]=dataPoint(p);return document.elementFromPoint(x,y)===samples}),
  stems:stems.map(el=>[point(el,attr(el,'x1'),attr(el,'y1')),point(el,attr(el,'x2'),attr(el,'y2'))]),
  peakHits:stems.filter(el=>attr(el,'y2')<135).map(el=>{const [x,y]=point(el,attr(el,'x2'),(162+attr(el,'y2'))/2);return document.elementFromPoint(x,y)===el}),
  table:[...document.querySelectorAll('tbody tr')].map(row=>[...row.cells].map(cell=>cell.textContent)),
  tableBounds:rect(document.querySelector('table')),
};
byId('receipt').textContent=btoa(JSON.stringify(receipt));
</script></html>`;
}

const html = [reference, stale].map(page);

test('exact time samples and both bin peaks reconcile to one synthetic ledger', () => {
  assert.deepEqual(ledger.interval, [128, 192]);
  assert.deepEqual(rowIds, Array.from({ length: 64 }, (_, i) => 128 + i));
  assert.equal(ledger.sampleRateHz, 64);
  assert.equal(ledger.window, 'rectangular (weight 1)');
  assert.equal(ledgerSha256, 'ae81261d13c3e8ebe040acc4744acec3ef09fb5df673094264ec6fbb6367b01c');
  assert.equal(pin(reference), '75c417957d46a4c32b422cb3898aeec4e1a99b36b487e4e15d906284d7d1af4b');
  assert.equal(pin(html[0]), '66c065e01837565e6bd6c057541aca3966473265f5cd010f1b9f0073f6768d13');
  assert.deepEqual(audit(reference), []);
  assert.equal(reference.time.points[0].seconds, 2);
  assert.equal(reference.time.points.at(-1).seconds, 2.984375);
  assert.deepEqual(bins.map(b => b.hz), Array.from({ length: 33 }, (_, i) => i));
  assert.deepEqual(peaks.map(p => p.hz), [5, 12]);
  close(peaks[0].amplitudeNano / scale, 1);
  close(peaks[1].amplitudeNano / scale, 0.5);
  for (const b of bins.filter(b => b.hz !== 5 && b.hz !== 12)) close(b.amplitudeNano / scale, 0);
});

test('separate stale time-interval negative preserves samples and frequency results', () => {
  assert.equal(pin(stale), '225a7ded998ac23af230ae16e5c865dc8871f97bc72d96bc9dd037fea0e67e3c');
  assert.equal(pin(html[1]), '6e268f8c331e82c0651a93f21dd8567c1aeeb6c24186ecd284a0e3a32d0aced7');
  assert.equal(stale.frequency, reference.frequency);
  assert.deepEqual(stale.time.points.map(p => [p.sampleIndex, p.amplitudeNano]), reference.time.points.map(p => [p.sampleIndex, p.amplitudeNano]));
  assert.equal(intervalLabel(stale.time.interval), '[3, 4) s');
  assert.deepEqual(audit(stale), ['stale-interval']);
});

const browser = process.env.TWO_TONE_PROOF_CHROMIUM;
function readRender(profile, markup) {
  const dataUrl = `data:text/html;base64,${Buffer.from(markup).toString('base64')}`;
  assert.ok(dataUrl.length < 28000, 'fixture must fit a bounded Windows command line');
  const output = execFileSync(browser, [
    '--headless', '--dump-dom', '--window-size=800,800', '--force-device-scale-factor=1', '--disable-gpu',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-extensions',
    '--disable-default-apps', '--disable-crash-reporter', '--disable-breakpad', '--no-pings', '--metrics-recording-only',
    '--proxy-server=http://blocked.invalid:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND',
    dataUrl,
  ], { encoding: 'utf8', timeout: 25000, maxBuffer: 1024 * 1024, windowsHide: true });
  const match = /<pre id="receipt">([A-Za-z0-9+/=]+)<\/pre>/.exec(output);
  assert.ok(match, 'browser did not return fixture geometry');
  return JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
}

function checkRender(r, displayStart) {
  assert.equal(r.dpr, 1);
  assert.deepEqual(r.intervals, [`[${displayStart}, ${displayStart + 1}) s`, '[2, 3) s']);
  assert.equal(r.settings, '64 Hz sampling; 64 samples; rectangular (weight 1)');
  assert.deepEqual(r.table, [['5', '1'], ['12', '0.5']]);
  const [tableLeft, tableTop, tableRight, tableBottom] = r.tableBounds;
  assert.ok(tableLeft >= 0 && tableTop >= r.panels[1][3] && tableRight <= r.viewport[0] && tableBottom <= r.viewport[1]);
  for (const [i, bounds] of r.panels.entries()) {
    const [left, top, right, bottom] = bounds;
    assert.equal(right - left, 720);
    assert.equal(bottom - top, 218);
    assert.ok(left >= 0 && top >= 0 && right <= r.viewport[0] && bottom <= r.viewport[1]);
    for (const [j, [label, [l, t, rr, b]]] of r.labels[i].entries()) {
      assert.ok(l >= left && t >= top && rr <= right && b <= bottom && rr > l && b > t, `clipped label: ${label}`);
      for (const [other, [ol, ot, or, ob]] of r.labels[i].slice(j + 1)) {
        assert.ok(rr <= ol || or <= l || b <= ot || ob <= t, `labels overlap: ${label} / ${other}`);
      }
    }
  }
  assert.deepEqual(r.labels[0].slice(6, 11).map(([v]) => v), [0, .25, .5, .75, 1].map(v => String(displayStart + v)));
  assert.deepEqual(r.labels[1].slice(-2).map(([v]) => v), ['5 Hz', '12 Hz']);
  assert.equal(r.samplePoints.length, N);
  assert.deepEqual(r.sampleHits, Array(N).fill(true));
  const [[tx, ty], [fx, fy]] = r.origins;
  for (const [i, [x, y]] of r.samplePoints.entries()) {
    close((x - tx - 74) / 600 + displayStart, ledger.rows[i].sampleIndex / rate + displayStart - 2, 1e-6);
    close((101 - y + ty) / 38, ledger.rows[i].amplitudeNano / scale, 1e-6);
  }
  assert.equal(r.stems.length, 33);
  assert.deepEqual(r.peakHits, [true, true]);
  for (const [i, [[x0, y0], [x1, y1]]] of r.stems.entries()) {
    close(x0, x1, 1e-4);
    close(y0 - fy, 162, 1e-4);
    close((x1 - fx - 74) * 32 / 600, bins[i].hz, 1e-6);
    close((y0 - y1) / 108, bins[i].amplitudeNano / scale, 1e-6);
  }
}

test('opt-in offline Chromium measures both exact panels and the stale replay', { skip: !browser && 'set TWO_TONE_PROOF_CHROMIUM to an explicitly selected local executable' }, t => {
  const scratch = process.env.TWO_TONE_PROOF_SCRATCH;
  assert.ok(isAbsolute(browser) && statSync(browser).isFile(), 'select an absolute browser executable path');
  assert.ok(scratch && isAbsolute(scratch) && statSync(scratch).isDirectory(), 'select an existing absolute scratch directory');
  const results = html.map((markup, i) => {
    const profile = mkdtempSync(join(realpathSync(scratch), 'two-tone-'));
    try {
      const measured = readRender(profile, markup);
      checkRender(measured, 2 + i);
      return measured;
    } finally {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  });
  assert.deepEqual(results.map(r => r.intervals.every(value => value === intervalLabel(ledger.interval))), [true, false]);
  assert.deepEqual(results[0].stems, results[1].stems);
  assert.deepEqual(results[0].samplePoints, results[1].samplePoints);
  for (const [i, r] of results.entries()) {
    t.diagnostic(JSON.stringify({ variant: i === 0 ? 'reference' : 'stale', htmlSha256: pin(html[i]),
      ua: r.ua, viewport: r.viewport, dpr: r.dpr, panels: r.panels, intervals: r.intervals,
      timeVertices: r.sampleHits.length, firstVertex: r.samplePoints[0], lastVertex: r.samplePoints.at(-1),
      frequencyBins: r.stems.length, peakTips: [r.stems[5][1], r.stems[12][1]] }));
  }
});
