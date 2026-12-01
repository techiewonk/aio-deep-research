import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const asset = readFileSync(new URL('../../../skills/research-figure-audit/assets/theme-token-contrast-and-scoped-inventory.md', import.meta.url), 'utf8');
const tokens = [...asset.matchAll(/^\| (Light|Dark) \| `(#\w{6})` \| `(#\w{6})` \| (Pass|Fail) \|$/gm)];
const minimum = 4.5;
const rgb = hex => {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  return Array.from(Buffer.from(hex.slice(1), 'hex'));
};
const linear = value => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
function contrast(fg, bg) {
  if (bg === null) return { status: 'not-tested', reason: 'unknown-composited-background' };
  const [a, b] = [luminance(fg), luminance(bg)];
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return { status: ratio >= minimum ? 'pass' : 'fail', ratio, minimum };
}

test('dbd6e686a689 original and consolidated: the exact default-state dark token pair fails', t => {
  assert.deepEqual(tokens.map(row => row.slice(1)), [
    ['Light', '#262626', '#ffffff', 'Pass'], ['Dark', '#303030', '#202020', 'Fail'],
  ]);
  assert.match(asset, /runtime focus appearance is \*\*not tested\*\*/);
  const reports = tokens.map(([, theme, fg, bg]) => ({
    theme, scope: 'Depth (mm), chart label, default state', foreground: ['--figure-label', fg],
    background: ['--figure-surface', bg], ...contrast(rgb(fg), rgb(bg)), runtimeFocus: 'not-tested',
  }));
  assert.deepEqual(reports.map(r => [r.theme, r.status, r.minimum, r.ratio.toFixed(4)]), [
    ['Light', 'pass', 4.5, '15.1335'], ['Dark', 'fail', 4.5, '1.2345'],
  ]);
  t.diagnostic(JSON.stringify(reports));
});

const scratch = process.env.AIO_FIGURE_FRAGMENT_SCRATCH;
const python = process.env.AIO_FIGURE_FRAGMENT_QT_PYTHON;
function localPath(path, directory) {
  const absoluteLocal = p => p && isAbsolute(p) && !/^[\\/]{2}/.test(p);
  assert.ok(absoluteLocal(path), 'choose an explicit absolute local path');
  assert.ok(directory ? lstatSync(path).isDirectory() : lstatSync(path).isFile());
  const resolved = realpathSync(path);
  assert.ok(absoluteLocal(resolved));
  return resolved;
}
function disposable(run) {
  const root = mkdtempSync(join(localPath(scratch, true), 'figure-fragment-'));
  try { return run(root); } finally { rmSync(root, { recursive: true, force: true, maxRetries: 4 }); }
}

// Only this declared synthetic scope is enumerated. Exclusions are siblings,
// so their names, metadata and bytes are never needed by the comparison.
function compareInventory(root, baselinePath, approvedPin) {
  const bytes = readFileSync(baselinePath);
  assert.equal(sha(bytes), approvedPin, 'approved manifest bytes changed');
  const { scope, files } = JSON.parse(bytes);
  assert.equal(scope, 'figures');
  assert.ok(Object.entries(files).every(([name, pin]) => /^[a-z]+\.txt$/.test(name) && /^[a-f\d]{64}$/.test(pin)));
  const directory = join(root, scope);
  assert.ok(lstatSync(directory).isDirectory());
  const observed = new Map();
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !/^[a-z]+\.txt$/.test(entry.name)) continue;
    observed.set(entry.name, sha(readFileSync(join(directory, entry.name))));
  }
  const records = [];
  for (const name of [...new Set([...Object.keys(files), ...observed.keys()])].sort()) {
    const before = files[name] ?? null;
    const after = observed.get(name) ?? null;
    if (before !== after) records.push({ path: `${scope}/${name}`, kind: before === null ? 'added' : after === null ? 'removed' : 'changed', before, after });
  }
  return { approvedPin, scope, inspected: [...observed.keys()].sort().map(name => `${scope}/${name}`), records };
}

test('389bc30015ca original and consolidated: read-only scoped approved inventory comparison', {
  skip: !scratch && 'Set AIO_FIGURE_FRAGMENT_SCRATCH to a reviewed local scratch directory',
}, t => disposable(root => {
  mkdirSync(join(root, 'figures'));
  mkdirSync(join(root, 'excluded'));
  const approved = Buffer.from(JSON.stringify({ scope: 'figures', files: {
    'old.txt': sha('retired'), 'plot.txt': sha('draft'), 'same.txt': sha('steady'),
  } }, null, 2) + '\n');
  const pin = '1d8b0ed019c4352a2f0d00bc2e49ff6b763bf68e2eaccbf70fe6764c7cf38a0a';
  const baselinePath = join(root, 'approved.json');
  writeFileSync(baselinePath, approved, { flag: 'wx' });
  const baselineMtime = lstatSync(baselinePath).mtimeMs;
  for (const [path, bytes] of Object.entries({
    'figures/new.txt': 'new', 'figures/plot.txt': 'revised', 'figures/same.txt': 'steady',
    'excluded/private.txt': 'unapproved synthetic changes',
  })) writeFileSync(join(root, path), bytes, { flag: 'wx' });
  const result = compareInventory(root, baselinePath, pin);
  assert.deepEqual(result.inspected, ['figures/new.txt', 'figures/plot.txt', 'figures/same.txt']);
  assert.deepEqual(result.records, [
    { path: 'figures/new.txt', kind: 'added', before: null, after: sha('new') },
    { path: 'figures/old.txt', kind: 'removed', before: sha('retired'), after: null },
    { path: 'figures/plot.txt', kind: 'changed', before: sha('draft'), after: sha('revised') },
  ]);
  assert.deepEqual(readFileSync(baselinePath), approved);
  assert.equal(lstatSync(baselinePath).mtimeMs, baselineMtime);
  assert.throws(() => compareInventory(root, baselinePath, '0'.repeat(64)), /approved manifest bytes changed/);
  t.diagnostic(JSON.stringify(result));
}));

const width = 360, height = 180;
const source = Object.freeze({ values: Object.freeze([4, 7]), unit: 'mm', provenance: 'Source: synthetic tray readings' });
const chart = (label, surface, ink, includeSource = true) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="180" viewBox="0 0 360 180">${
    surface ? `<rect width="360" height="180" fill="${surface}"/>` : ''
  }<g id="depth-chart" font-family="sans-serif" font-size="16" fill="${ink}">
  <text id="unit" x="24" y="38" fill="${label}">Depth (${source.unit})</text>
  ${source.values.map((value, i) => `<text x="24" y="${74 + 38 * i}">${'AB'[i]}</text>
  <rect x="54" y="${59 + 38 * i}" width="${18 * value}" height="16" fill="#777777"/>
  <text x="${65 + 18 * value}" y="${73 + 38 * i}">${value}</text>`).join('\n  ')}
  ${includeSource ? `<text id="source" x="24" y="153">${source.provenance}</text>` : ''}
  </g></svg>`;
const qt = `
import sys
from PySide6.QtCore import QByteArray, QRectF, qVersion
from PySide6.QtGui import QImage, QPainter
from PySide6.QtWidgets import QApplication
from PySide6.QtSvg import QSvgRenderer
app = QApplication(['theme-proof', '-platform', 'offscreen'])
svg = QSvgRenderer(QByteArray(sys.stdin.buffer.read(4096)))
box = QRectF(0, 0, 360, 180)
assert svg.isValid() and svg.viewBox() == box.toRect()
image = QImage(360, 180, QImage.Format.Format_RGBA8888)
image.fill(0)
painter = QPainter(image)
svg.render(painter, box)
painter.end()
sys.stderr.write('Qt ' + qVersion() + '\\n')
sys.stdout.buffer.write(bytes(image.constBits()))
`;
function render(svg, root) {
  assert.ok(Buffer.byteLength(svg) <= 4096);
  const result = spawnSync(localPath(python, false), ['-I', '-c', qt], {
    cwd: root, input: svg, timeout: 15_000, maxBuffer: 512 * 1024, windowsHide: true,
  });
  const stderr = result.stderr?.toString() ?? '';
  assert.equal(result.status, 0, result.error?.message ?? stderr);
  assert.match(stderr, /^Qt \d+/m);
  const data = result.stdout;
  assert.equal(data.length, width * height * 4);
  const pixel = (x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
  return { engine: stderr.trim(), svgSha256: sha(svg), rasterSha256: sha(data), pixel };
}
const rgba = hex => [...rgb(hex), 255];
const equalPixel = (a, b) => a.every((v, i) => v === b[i]);
function countPixels(image, [left, top, right, bottom], color) {
  let count = 0;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    if (equalPixel(image.pixel(x, y), color)) count++;
  }
  return count;
}
const renderOptions = { skip: (!python || !scratch) && 'Set AIO_FIGURE_FRAGMENT_QT_PYTHON and AIO_FIGURE_FRAGMENT_SCRATCH to reviewed local paths' };

test('02102ab4782d original and consolidated: rendered chart parity with a failed dark placement', renderOptions, t => disposable(root => {
  assert.equal(tokens.length, 2);
  const builds = tokens.map(([, theme, label, surface], i) => {
    const ink = i ? '#f5f5f5' : '#262626';
    const svg = chart(label, surface, ink);
    const { pixel, ...proof } = render(svg, root);
    const withoutSource = render(chart(label, surface, ink, false), root);
    const values = [66, 104].map(y => {
      let x = 54;
      while (x < width && equalPixel(pixel(x, y), rgba('#777777'))) x++;
      assert.deepEqual(pixel(53, y), rgba(surface));
      return (x - 54) / 18;
    });
    const unit = svg.match(/id="unit"[^>]*>Depth \(([^)]+)\)<\/text>/)?.[1];
    const provenance = svg.match(/id="source"[^>]*>([^<]+)<\/text>/)?.[1];
    const region = [24, 135, 350, 158];
    const sourceInkPixels = countPixels({ pixel }, region, rgba(ink));
    assert.ok(sourceInkPixels > 0);
    assert.equal(countPixels(withoutSource, region, rgba(surface)), (350 - 24) * (158 - 135));
    assert.deepEqual(pixel(23, 153), rgba(surface));
    assert.equal(contrast(rgb(ink), pixel(23, 153).slice(0, 3)).status, 'pass');
    assert.deepEqual(pixel(23, 38), rgba(surface));
    assert.ok(countPixels({ pixel }, [24, 19, 140, 42], rgba(label)) > 0, 'unit label paints at intended size');
    const labelContrast = contrast(rgb(label), pixel(23, 38).slice(0, 3));
    return { theme, ...proof, values, unit, provenance, sourceInkPixels, labelContrast, status: labelContrast.status };
  });
  for (const build of builds) {
    assert.deepEqual([build.values, build.unit, build.provenance], [[4, 7], 'mm', 'Source: synthetic tray readings']);
  }
  assert.deepEqual(builds.map(({ theme, status }) => [theme, status]), [['Light', 'pass'], ['Dark', 'fail']]);
  t.diagnostic(JSON.stringify({ sizePx: [width, height], builds }));
}));

test('12092fb5054e original and consolidated: transparent image supplies no composited contrast', renderOptions, t => disposable(root => {
  const { pixel, ...proof } = render(chart('#303030', null, '#f5f5f5'), root);
  assert.deepEqual(pixel(23, 38), [0, 0, 0, 0]);
  assert.ok(countPixels({ pixel }, [24, 19, 140, 42], rgba('#303030')) > 0);
  const observation = contrast(rgb('#303030'), pixel(23, 38)[3] === 255 ? pixel(23, 38).slice(0, 3) : null);
  assert.deepEqual(observation, { status: 'not-tested', reason: 'unknown-composited-background' });
  t.diagnostic(JSON.stringify({ sizePx: [width, height], ...proof, observation }));
}));
