import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value);
const ledger = {
  panel: 'A', widthPx: 240, heightPx: 120, widthIn: 2.5, heightIn: 1.25,
  rows: [{ id: 'lo', point: [80, 37] }, { id: 'hi', point: [160, 62], label: 'HI', origin: [227, 55] }],
  overlap: [{ id: 'left-label', label: 'HI', origin: [176, 80] }, { id: 'right-label', label: 'IH', origin: [182, 84] }],
};
const caption = 'Synthetic panel A. Two observations; the high observation has a direct label.\n';
// Static, monochrome position encoding with font-independent outline labels.
const lettering = { H: 'M0 0h2v6h4V0h2v14H6V8H2v6H0Z', I: 'M0 0h8v2H5v10h3v2H0v-2h3V2H0Z' };
const label = ({ id, label, origin: [x, y] }) => `<g id="${id}-label" aria-label="${label}" transform="translate(${x} ${y})">${[...label].map((letter, i) => `<path transform="translate(${12 * i} 0)" d="${lettering[letter]}"/>`).join('')}</g>`;
function svg({ width = 240, missing = false, plot = true, labels = [] } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width / 96}in" height="1.25in" viewBox="0 0 ${width} 120"><title>Synthetic panel A</title><g id="panel-a">${plot ? `<path d="M24 20v80h188" fill="none" stroke="#777"/>${ledger.rows.filter(row => !missing || row.id !== 'hi').map(({ id, point: [x, y] }) => `<rect id="${id}-mark" x="${x - 4}" y="${y - 4}" width="8" height="8"/>`).join('')}` : ''}${labels.map(label).join('')}</g></svg>`;
}
const bad = svg({ missing: true, labels: [ledger.rows[1]] });
const control = svg();
const overscan = svg({ width: 256, plot: false, labels: [ledger.rows[1]] });
const overlap = svg({ labels: ledger.overlap });
const masks = ledger.overlap.map(row => svg({ plot: false, labels: [row] }));

const samples = Buffer.alloc(360 * 180, 64);
for (let y = 45; y < 135; y++) samples.fill(192, y * 360 + 90, y * 360 + 270);
// Only this fixed page and raw grayscale image are written; both placements use object 5.
function placedRaster() {
  const stream = (spec, bytes) => Buffer.concat([Buffer.from(`<< ${spec} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from('\nendstream')]);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 144] /Resources << /XObject << /Seed 5 0 R >> >> /Contents 4 0 R >>',
    stream('', Buffer.from('q 72 0 0 36 18 54 cm /Seed Do Q\nq 144 0 0 72 126 36 cm /Seed Do Q')),
    stream('/Type /XObject /Subtype /Image /Width 360 /Height 180 /ColorSpace /DeviceGray /BitsPerComponent 8', samples),
  ];
  const parts = [Buffer.from('%PDF-1.4\n')];
  let offset = parts[0].length;
  const entries = objects.map((obj, i) => {
    const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(obj), Buffer.from('\nendobj\n')]);
    const entry = `${String(offset).padStart(10, '0')} 00000 n \n`;
    parts.push(part);
    offset += part.length;
    return entry;
  });
  parts.push(Buffer.from(`xref\n0 6\n0000000000 65535 f \n${entries.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return Buffer.concat(parts);
}
const pdf = placedRaster();
const pins = {
  source: '7e9d2d2d0dc3ec6823265feb97ec67a941042db38d162e41c3fafa882ca6d2ad',
  caption: '7cd179dae6be490b87035c72534908cba10d96d159a535847be63d5500e8de57',
  bad: 'bda0f44a99354027f19cd84ca35c8d91be8e97b71628714be92bb93f829b08f1',
  control: 'c95ff895b7ffbea11112c4eaa6b96ad17c858add3a7d902bfd3693b51d92b320',
  overscan: 'c2978eec956a7d73f945ca7f0db555eaa1e6957de2ec28ac44f643a21f5cd27a',
  overlap: '745a7586f14373ee3f7128dbf2ddff9b2fbdb914a7afadbfe69ee290b8552f00',
  masks: ['7ef54e38f78a536b65f07593c1a325e0aa31751ff38f4f8961629e1033257777',
    '67390536a1c391bfb3c5b50da73a85a143e29321da58544eb5ab2b618f9b9569'],
  pdf: '193c80913dd1e181ed469053b28c2203751a2039974b6cdfa7cb923cd74f35b5',
  samples: 'cef6fa05d32a7f6e80468715c795048dd3b1d0e69098da3a1e431bded91b4880',
};
function run(bin, args, input) {
  assert.ok(isAbsolute(bin), 'select an explicit trusted executable path');
  const result = spawnSync(bin, args, { input, maxBuffer: 1024 * 1024, timeout: 15_000, windowsHide: true });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr.toString());
  return result;
}
const skillScript = name => new URL(`../../skills/research-figure-audit/scripts/${name}.mjs`, import.meta.url);
const check = (script, args, input, status) => {
  const result = spawnSync(process.execPath, [fileURLToPath(skillScript(script)), ...args],
    { input, timeout: 15_000, maxBuffer: 1024 * 1024 });
  assert.equal(result.status, status, result.error?.message ?? result.stderr.toString());
  return JSON.parse(result.stdout);
};

test('exact source, caption and defective SVG hash correctly; final-size independent review remains not-tested', t => {
  const observed = { source: sha(json(ledger)), caption: sha(caption), bad: sha(bad), control: sha(control), overscan: sha(overscan),
    overlap: sha(overlap), masks: masks.map(sha), pdf: sha(pdf), samples: sha(samples) };
  t.diagnostic(json(observed));
  assert.deepEqual(observed, pins);
  const root = mkdtempSync(join(process.env.FIGURE_PROOF_SCRATCH ?? tmpdir(), 'figure-missing-mark-'));
  try {
    const put = (file, contents) => { const path = join(root, file); writeFileSync(path, contents); return path; };
    put('export.svg', bad);
    put('ledger.json', json(ledger));
    put('caption.txt', caption);
    const worklist = put('worklist.json', json({ schemaVersion: 1, figures: [{ id: 'panel-a',
      export: { name: 'export.svg', sha256: pins.bad }, source: { name: 'ledger.json', sha256: pins.source },
      caption: { name: 'caption.txt', sha256: pins.caption } }] }));
    const audit = check('audit-figures', [root, worklist], undefined, 0);
    assert.equal(audit.status, 'files-match');
    assert.deepEqual(audit.findings.map(f => f.status), ['matches', 'matches', 'matches']);

    const context = { placement: 'full SVG viewport, panel A', width: 2.5, height: 1.25, unit: 'in' };
    const review = (name, hash) => {
      const request = json({ schemaVersion: 1, figure: name, views: [{ id: 'independent', context }] });
      const receipt = json({ schemaVersion: 1, requestSha256: sha(request), figureSha256: hash,
        reviewerId: 'synthetic-placeholder', views: [{ id: 'independent', context, status: 'not-tested', observation: null, findings: [] }] });
      return check('check-final-size-review', [root, put('request.json', request), '-'], receipt, 1);
    };
    put('overlap.svg', overlap);
    for (const [name, hash] of [['export.svg', pins.bad], ['overlap.svg', pins.overlap]]) {
      const receipt = review(name, hash);
      assert.equal(receipt.figureSha256, hash);
      assert.equal(receipt.status, 'blocked');
      assert.deepEqual(receipt.blockers, [{ reason: 'not-tested', view: 'independent' }]);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

const python = process.env.FIGURE_PROOF_QT_PYTHON;
// Fixed, self-generated SVG only. No file URLs, fonts, external resources or screenshots of a desktop.
const qt = `
import sys
from PySide6.QtCore import QByteArray, QRectF, qVersion
from PySide6.QtGui import QImage, QPainter
from PySide6.QtWidgets import QApplication
from PySide6.QtSvg import QSvgRenderer
app = QApplication(['figure-proof', '-platform', 'offscreen'])
width, crop = map(int, sys.argv[1:])
assert width in (240, 256) and crop in (0, 144)
svg = QSvgRenderer(QByteArray(sys.stdin.buffer.read(4096)))
assert svg.isValid() and svg.viewBox() == QRectF(0, 0, width, 120).toRect()
image = QImage(width, 120, QImage.Format.Format_RGB32)
image.fill(0xffffffff)
painter = QPainter(image)
svg.render(painter, QRectF(0, 0, width, 120))
painter.end()
if crop:
    image = image.copy(0, 0, crop, 120)
image = image.convertToFormat(QImage.Format.Format_Grayscale8)
sys.stderr.write('Qt ' + qVersion() + '\\n')
sys.stdout.buffer.write(bytes(image.constBits()))
`;
function render(svg, width = 240, crop = 0) {
  const { stdout, stderr } = run(python, ['-I', '-c', qt, `${width}`, `${crop}`], svg);
  assert.equal(stdout.length, (crop || width) * 120);
  const version = stderr.toString().trim().split(/\r?\n/).find(line => /^Qt \d/.test(line));
  assert.ok(version, 'record the actual rendering engine version');
  return { version, width: crop || width, height: 120, get: (x, y) => stdout[y * (crop || width) + x], sha256: sha(stdout) };
}
const qtSkip = python ? false : 'not-tested: select a trusted preinstalled absolute Python path with PySide6';
function count(box, predicate) {
  const [l, t, r, b] = box;
  let n = 0;
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) if (predicate(x, y)) n++;
  return n;
}
const ink = (raster, box) => count(box, (x, y) => raster.get(x, y) < 128);

test('exact SVG at 2.5 × 1.25 in: match bytes but locate one absent mark and one viewport-clipped label', { skip: qtSkip }, t => {
  assert.equal(sha(bad), pins.bad);
  const [actual, positive, wide] = [render(bad), render(control), render(overscan, 256)];
  const lo = [76, 33, 84, 41], hi = [156, 58, 164, 66];
  assert.equal(ink(actual, lo), 64);
  assert.equal(ink(positive, hi), 64);
  assert.equal(ink(actual, hi), 0);
  const labelBox = [227, 55, 247, 69];
  const visible = [227, 55, 240, 69], beyond = [240, 55, 247, 69];
  const visibleInk = ink(actual, visible), clippedInk = ink(wide, beyond);
  assert.deepEqual([visibleInk, clippedInk], [68, 48]);
  assert.equal(count(visible, (x, y) => actual.get(x, y) !== wide.get(x, y)), 0, 'wide mask agrees on every in-bounds label sample');
  const contains = ([l, t, r, b], x, y) => x >= l && x < r && y >= t && y < b;
  assert.equal(count([0, 0, 240, 120], (x, y) => {
    if (actual.get(x, y) === positive.get(x, y)) return false;
    assert.ok(contains(hi, x, y) || contains(visible, x, y), `unplanned difference at ${x},${y}`);
    return true;
  }), 64 + visibleInk);
  const findings = [
    { code: 'missing-mark', source: 'ledger.json#/rows/1 (hi), panel A', export: 'export.svg#panel-a, expected hi-mark', boundsPx: hi, actualInk: 0, controlInk: 64 },
    { code: 'clipped-label', source: 'ledger.json#/rows/1/label (HI), panel A', export: 'export.svg#hi-label, viewport edge x=240', boundsPx: labelBox, visibleInk, clippedInk },
  ];
  t.diagnostic(json({ engine: actual.version, sizeIn: [2.5, 1.25], sampleDpi: 96, exportSha256: pins.bad,
    imageSha256: [actual.sha256, positive.sha256, wide.sha256], findings }));
});

test('cropped screenshot excludes the measured full-size label overlap', { skip: qtSkip }, t => {
  assert.equal(sha(overlap), pins.overlap);
  const full = render(overlap), crop = render(overlap, 240, 144);
  const [a, b] = masks.map(bytes => render(bytes));
  const cropBox = [0, 0, 144, 120], fullBox = [0, 0, 240, 120];
  assert.equal(count(cropBox, (x, y) => crop.get(x, y) !== full.get(x, y)), 0);
  const xs = [], ys = [];
  const overlapInk = count(fullBox, (x, y) => {
    if (a.get(x, y) >= 128 || b.get(x, y) >= 128) return false;
    assert.ok(full.get(x, y) < 128);
    xs.push(x); ys.push(y);
    return true;
  });
  assert.equal(count(cropBox, (x, y) => a.get(x, y) < 128 || b.get(x, y) < 128), 0);
  const overlapBounds = [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
  t.diagnostic(json({ engine: full.version, exportSha256: pins.overlap, fullSha256: full.sha256, cropSha256: crop.sha256,
    cropBox, cropOutcome: 'not-in-frame', overlapInk, overlapBounds, maskSha256: [a.sha256, b.sha256],
    source: ['ledger.json#/overlap/0', 'ledger.json#/overlap/1'], export: ['overlap.svg#left-label-label', 'overlap.svg#right-label-label'] }));
  assert.deepEqual([overlapInk, overlapBounds], [8, [182, 84, 196, 94]]);
});

const pdftoppm = process.env.FIGURE_PROOF_PDFTOPPM;
const pdfimages = process.env.FIGURE_PROOF_PDFIMAGES;
const resolution = (widthIn, xPpi, yPpi) => widthIn == null ? 'unknown-physical-size' : Math.min(xPpi, yPpi) >= 300 ? 'pass' : 'undersampled';
test('actual two-width raster evidence: only 2 in fails; source pixels alone have unknown size', {
  skip: pdftoppm && pdfimages ? false : 'not-tested: select trusted preinstalled pdftoppm and pdfimages paths',
}, t => {
  assert.equal(sha(pdf), pins.pdf);
  assert.equal(sha(samples), pins.samples);
  const versions = [[pdftoppm, 'pdftoppm'], [pdfimages, 'pdfimages']].map(([bin, name]) => {
    const { stderr, stdout } = run(bin, ['-v']);
    const version = `${stderr}\n${stdout}`.trim().split(/\r?\n/)[0];
    assert.ok(version.startsWith(`${name} version `));
    return version;
  });
  const renderArgs = ['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', '72', '-'];
  const page = run(pdftoppm, renderArgs, pdf).stdout;
  const header = Buffer.from('P5\n288 144\n255\n');
  assert.deepEqual(page.subarray(0, header.length), header);
  assert.equal(page.length, header.length + 288 * 144);
  const at = (x, y) => page[header.length + y * 288 + x];
  const listArgs = ['-list', '-'];
  const records = run(pdfimages, listArgs, pdf).stdout.toString().split(/\r?\n/).filter(line => /^\s*\d/.test(line));
  assert.equal(records.length, 2);
  const placements = records.map((line, i) => {
    const [pageId, image, type, w, h, color, components, bits, , , object, generation, x, y] = line.trim().split(/\s+/);
    assert.deepEqual([pageId, image, type, w, h, color, components, bits, object, generation],
      ['1', `${i}`, 'image', '360', '180', 'gray', '1', '8', '5', '0']);
    const [left, top, width, height] = i === 0 ? [18, 54, 72, 36] : [126, 36, 144, 72];
    const mid = top + height / 2;
    assert.ok(Math.abs(at(left + width / 2, mid) - 192) <= 2, 'seeded raster center is rendered');
    assert.ok(Math.abs(at(left + 4, mid) - 64) <= 2, 'seeded raster margin is rendered');
    // Accept one edge pixel of renderer-dependent painting while measuring both run lengths.
    const paintedW = count([left - 2, mid, left + width + 2, mid + 1], (px, py) => at(px, py) < 240);
    const paintedH = count([left + 4, top - 2, left + 5, top + height + 2], (px, py) => at(px, py) < 240);
    assert.ok(Math.abs(paintedW - width) <= 1 && Math.abs(paintedH - height) <= 1);
    assert.deepEqual([+x, +y], [360 / (width / 72), 180 / (height / 72)]);
    return { page: 1, image: i, object: 5, widthIn: width / 72, heightIn: height / 72,
      measuredPx: [paintedW, paintedH], xPpi: +x, yPpi: +y, outcome: resolution(width / 72, +x, +y) };
  });
  const unplaced = { sourceSha256: pins.samples, pixels: [360, 180], widthIn: null, heightIn: null,
    xPpi: null, yPpi: null, outcome: resolution(null, null, null) };
  assert.deepEqual([...placements.map(p => p.outcome), unplaced.outcome], ['pass', 'undersampled', 'unknown-physical-size']);
  t.diagnostic(json({ versions, renderArgs, listArgs, minPpi: 300, pdfSha256: pins.pdf, pagePgmSha256: sha(page), placements, unplaced }));
});
