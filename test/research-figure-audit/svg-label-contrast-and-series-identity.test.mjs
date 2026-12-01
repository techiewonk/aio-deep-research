import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

// Three series of synthetic paper counts. No CSS, inherited ink, or external assets.
const series = [
  { id: 'A', stroke: '#b82020', points: '20,74 60,66 100,58', keyY: 24 },
  { id: 'B', stroke: '#186d2e', points: '20,50 60,42 100,34', keyY: 48 },
  { id: 'C', stroke: '#5344bb', points: '20,26 60,18 100,10', keyY: 72 },
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function figure({ repairLabel = false, repairSeries = false } = {}) {
  const traces = series.map(({ id, stroke, points, keyY }) => {
    const dash = id === 'C' ? '2 4' : id === 'B' && repairSeries ? '10 5' : 'none';
    const style = `stroke="${stroke}" stroke-width="2" stroke-dasharray="${dash}"`;
    return `  <polyline id="trace-${id}" points="${points}" fill="none" ${style}/>
  <line id="key-${id}" x1="120" y1="${keyY}" x2="156" y2="${keyY}" ${style}/>
  <text x="162" y="${keyY}" fill="#222222">${id}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="185" height="125" viewBox="0 0 185 125">
  <defs><linearGradient id="fade"><stop stop-color="#ffffff" stop-opacity="0.25"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.75"/></linearGradient></defs>
  <rect id="flat" width="185" height="100" fill="#ffffff"/>
  <path d="M16 8 V78 H104" stroke="#666666" fill="none"/>
${traces.join('\n')}
  <text id="count-label" x="20" y="94" font-size="12" fill="${repairLabel ? '#222222' : '#aaaaaa'}">Paper count</text>
  <rect id="unknown" y="100" width="185" height="25" fill="url(#fade)"/>
  <text id="gradient-label" x="20" y="117" font-size="12" fill="#555555">Review note</text>
</svg>`;
}

// Read the generated export, not the knobs passed to its builder. Exact local
// fixtures only: this is not a parser or layout engine for arbitrary SVG.
function attributes(svg, id) {
  const tags = svg.match(/<[^<>]+>/g).filter(tag => tag.includes(` id="${id}"`));
  assert.equal(tags.length, 1, id);
  return Object.fromEntries([...tags[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
}

const opaque = /^#[0-9a-f]{6}$/;
function luminance(hex) {
  assert.match(hex, opaque);
  return [1, 3, 5].reduce((y, offset, i) => {
    const srgb = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    return y + linear * [0.2126, 0.7152, 0.0722][i];
  }, 0);
}

function contrast(svg, label, surface) {
  const foreground = attributes(svg, label).fill;
  const background = attributes(svg, surface).fill;
  if (!opaque.test(background)) return { label, status: 'not-tested', reason: 'unknown-composited-background' };
  const ys = [luminance(foreground), luminance(background)];
  const ratio = (Math.max(...ys) + 0.05) / (Math.min(...ys) + 0.05);
  return { label, ratio, status: ratio < 4.5 ? 'fail' : 'pass' };
}

function differentiation(svg) {
  const traces = ['A', 'B', 'C'].map(id => {
    const trace = attributes(svg, `trace-${id}`);
    const key = attributes(svg, `key-${id}`);
    for (const property of ['stroke', 'stroke-width', 'stroke-dasharray']) assert.equal(trace[property], key[property]);
    return { id, points: trace.points, stroke: trace.stroke, style: trace['stroke-dasharray'] };
  });
  const [a, b] = traces;
  const deltaY = Math.abs(luminance(a.stroke) - luminance(b.stroke));
  assert.notEqual(a.stroke, b.stroke);
  assert.ok(deltaY < 0.0001, 'the seeded hue-only pair must have near-identical relative luminance');
  const styles = traces.map(trace => trace.style);
  return { traces, deltaY, styles, status: new Set(styles).size === styles.length ? 'pass' : 'fail' };
}

test('three-series export fails hue-independent identity, then passes with unchanged data and distinct dashes', t => {
  const baseline = figure();
  const revision = figure({ repairSeries: true });
  const first = differentiation(baseline);
  const second = differentiation(revision);
  assert.deepEqual(first.styles, ['none', 'none', '2 4']);
  assert.deepEqual(second.styles, ['none', '10 5', '2 4']);
  assert.deepEqual([first.status, second.status], ['fail', 'pass']);
  const data = ({ traces }) => traces.map(({ id, points, stroke }) => [id, points, stroke]);
  assert.deepEqual(data(first), data(second));
  assert.deepEqual(data(second), series.map(({ id, points, stroke }) => [id, points, stroke]));
  assert.equal(contrast(baseline, 'count-label', 'flat').ratio, contrast(revision, 'count-label', 'flat').ratio);
  t.diagnostic(JSON.stringify({ baselineSha256: sha(baseline), revisedSha256: sha(revision), deltaY: first.deltaY,
    initialStyles: first.styles, revisedStyles: second.styles, initial: first.status, revised: second.status }));
});

test('label contrast and hue-only identity fail independently; composited gradient stays not tested', t => {
  const results = [
    {}, { repairSeries: true }, { repairLabel: true }, { repairSeries: true, repairLabel: true },
  ].map(options => {
    const svg = figure(options);
    assert.match(attributes(svg, 'unknown').fill, /^url\(#fade\)$/);
    assert.match(svg, /stop-opacity="0\.25".*stop-opacity="0\.75"/);
    return { sha256: sha(svg), label: contrast(svg, 'count-label', 'flat'), series: differentiation(svg).status,
      gradient: contrast(svg, 'gradient-label', 'unknown') };
  });
  assert.deepEqual(results.map(r => [r.label.status, r.series]), [
    ['fail', 'fail'], ['fail', 'pass'], ['pass', 'fail'], ['pass', 'pass'],
  ]);
  for (const result of results) {
    assert.deepEqual(result.gradient, { label: 'gradient-label', status: 'not-tested', reason: 'unknown-composited-background' });
  }
  t.diagnostic(JSON.stringify(results));
});
