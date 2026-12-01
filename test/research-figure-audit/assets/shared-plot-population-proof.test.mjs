import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import test from 'node:test';

const asset = new URL('../../../skills/research-figure-audit/assets/shared-plot-population-proof.md', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = {
  'population-ledger': 'a9440638844961a08865c652da29edc61c704b43cef2ad5bb919ab60155237b9',
  'population-mask': '58d45aede3fc070b763246b59a2ed82714c62803015f192a3a99a69be60e7362',
  'population-drift-mask': '0971918db4f2bdc853378166828605bb537e5f3f3b65895bfeab44d3e83272c1',
};

function rawBlock(bytes, name) {
  // Latin-1 is a one-byte view used only to locate the exact captured bytes.
  const source = bytes.toString('latin1');
  const starts = [...source.matchAll(new RegExp(`^\x60{3}${name}(?=\\s|$)`, 'gm'))];
  assert.equal(starts.length, 1, `${name}: expected one block`);
  const match = /^```[^\r\n]+\n([\s\S]*?\n)```\n/.exec(source.slice(starts[0].index));
  assert.ok(match && match[0].startsWith(`\x60\x60\x60${name}\n`), `${name}: invalid fence`);
  return Buffer.from(match[1], 'latin1');
}

function records(bytes, header, rowSyntax) {
  assert.ok(bytes.length <= 1024 && bytes.every(c => c === 10 || (c >= 32 && c <= 126)), 'bounded ASCII/LF only');
  const [actualHeader, ...lines] = bytes.toString('ascii').split('\n');
  assert.equal(actualHeader, header);
  assert.equal(lines.pop(), '', 'expected terminal LF');
  assert.ok(lines.length > 0 && lines.length <= 32, 'bounded row count');
  const seen = new Set();
  return lines.map(line => {
    const match = rowSyntax.exec(line);
    assert.ok(match && match[0] === line, 'invalid row syntax');
    const [, id, ...fields] = match;
    assert.ok(!seen.has(id), `duplicate ID: ${id}`);
    seen.add(id);
    return [id, ...fields];
  });
}

function parseLedger(bytes) {
  const integer = '(NA|0|-?[1-9][0-9]{0,4})';
  const value = s => s === 'NA' ? null : Number(s);
  return records(bytes, 'id,category,x,y', new RegExp(`^(s[0-9]{2}),(alpha|beta),${integer},${integer}$`))
    .map(([id, category, x, y]) => ({ id, category, x: value(x), y: value(y) }));
}

function parseMask(bytes, ledger) {
  const rows = records(bytes, 'id,include', /^(s[0-9]{2}),([01])$/);
  assert.deepEqual(rows.map(([id]) => id), ledger.map(({ id }) => id), 'mask must name every ledger ID in order');
  return new Set(rows.filter(([, include]) => include === '1').map(([id]) => id));
}

function inputs() {
  const bytes = readFileSync(asset);
  assert.ok(bytes.length < 16_384, 'bounded proof asset');
  const [rawLedger, rawMask, rawDrift] = Object.entries(pins).map(([name, expected]) => {
    const block = rawBlock(bytes, name);
    assert.equal(sha(block), expected, `${name}: changed exact bytes`);
    return block;
  });
  const ledger = parseLedger(rawLedger);
  return { ledger, mask: parseMask(rawMask, ledger), drift: parseMask(rawDrift, ledger) };
}

const ids = rows => rows.map(row => row.id);

function population(ledger, mask) {
  const retained = [];
  const excluded = [];
  for (const { id, category, x, y } of ledger) {
    const channels = Object.entries({ x, y });
    const missing = channels.filter(([, value]) => value === null).map(([channel]) => channel);
    const invalid = channels.filter(([, value]) => value !== null && value <= 0).map(([channel]) => channel);
    if (!mask.has(id)) excluded.push([id, 'mask']);
    else if (missing.length) excluded.push([id, 'missing', ...missing]);
    else if (invalid.length) excluded.push([id, 'log-domain', ...invalid]);
    else retained.push({ id, category, x: Math.log10(x), y: Math.log10(y) });
  }
  return { selected: [...mask], excluded, retained };
}

function annotate(marks) {
  return { n: marks.length, alpha: marks.filter(row => row.category === 'alpha').length,
    beta: marks.filter(row => row.category === 'beta').length };
}

function distribution(ledger, mask) {
  const { retained, ...trace } = population(ledger, mask);
  const stacks = new Map();
  const dots = retained.map(({ id, category, x }) => {
    const stack = stacks.get(x) ?? 0;
    stacks.set(x, stack + 1);
    return { id, category, x, stack };
  });
  const bins = Array.from({ length: 5 }, (_, lo) => {
    const contributors = dots.filter(({ x }) => x >= lo && x < lo + 1).map(({ id }) => id);
    return { lo, hi: lo + 1, contributors, count: contributors.length, density: contributors.length / dots.length };
  });
  assert.deepEqual(bins.flatMap(bin => bin.contributors).sort(), ids(dots).sort(), 'each dot belongs to exactly one bin');
  return { ...trace, dots, bins, annotation: annotate(dots) };
}

function relationship(ledger, mask) {
  const { retained: points, ...trace } = population(ledger, mask);
  return { ...trace, points, annotation: annotate(points) };
}

function comparePopulations(left, right) {
  const findings = [];
  for (const [stage, a, b] of [['selection', left.selected, right.selected], ['contribution', ids(left.dots), ids(right.points)]]) {
    const missing = a.filter(id => !b.includes(id));
    const unexpected = b.filter(id => !a.includes(id));
    if (missing.length || unexpected.length) findings.push({ stage, missing, unexpected });
  }
  return findings;
}

const exclusions = [
  ['s06', 'log-domain', 'x'], ['s07', 'log-domain', 'y'], ['s08', 'missing', 'x'],
  ['s09', 'missing', 'y'], ['s10', 'mask'], ['s11', 'mask'],
];
const annotation = { n: 5, alpha: 4, beta: 1 };

function proof() {
  const { ledger, mask, drift } = inputs();
  return { left: distribution(ledger, mask), right: relationship(ledger, mask), changed: relationship(ledger, drift) };
}

test('both panels agree on exact retained IDs, log transforms, exclusions and mark counts', () => {
  const { left, right } = proof();
  const selected = ['s01', 's02', 's03', 's04', 's05', 's06', 's07', 's08', 's09'];
  for (const panel of [left, right]) {
    assert.deepEqual(panel.selected, selected);
    assert.deepEqual(panel.excluded, exclusions);
    assert.deepEqual(panel.annotation, annotation);
  }
  assert.deepEqual(left.dots.map(({ id, x, stack }) => [id, x, stack]), [
    ['s01', 0, 0], ['s02', 1, 0], ['s03', 1, 1], ['s04', 2, 0], ['s05', 4, 0],
  ]);
  assert.deepEqual(right.points.map(({ id, x, y }) => [id, x, y]), [
    ['s01', 0, 1], ['s02', 1, 2], ['s03', 1, 3], ['s04', 2, 1], ['s05', 4, 2],
  ]);
  assert.deepEqual(left.bins.map(({ lo, hi, contributors, count, density }) => [lo, hi, contributors, count, density]), [
    [0, 1, ['s01'], 1, 0.2], [1, 2, ['s02', 's03'], 2, 0.4], [2, 3, ['s04'], 1, 0.2],
    [3, 4, [], 0, 0], [4, 5, ['s05'], 1, 0.2],
  ]);
  assert.equal(left.bins.reduce((sum, { density }) => sum + density, 0), 1);
  assert.deepEqual(comparePopulations(left, right), []);
});

test('an equal-count, equal-geometry selection swap fails membership in both stages', () => {
  const { left, right, changed } = proof();
  const geometry = points => points.map(({ category, x, y }) => [category, x, y]).sort();
  assert.equal(changed.selected.length, right.selected.length);
  assert.deepEqual(changed.annotation, right.annotation);
  assert.deepEqual(changed.excluded, [['s02', 'mask'], ...exclusions.slice(0, -1)]);
  assert.deepEqual(geometry(changed.points), geometry(right.points));
  assert.deepEqual(comparePopulations(left, changed), [
    { stage: 'selection', missing: ['s02'], unexpected: ['s11'] },
    { stage: 'contribution', missing: ['s02'], unexpected: ['s11'] },
  ]);
});

test('exact-byte inputs and strict parser reject ambiguous or incomplete data', () => {
  const bytes = readFileSync(asset);
  assert.throws(() => rawBlock(Buffer.concat([bytes, bytes]), 'population-mask'), /one block/);
  const raw = rawBlock(bytes, 'population-ledger');
  const ledger = parseLedger(raw);
  for (const mutation of [raw.subarray(0, -1), Buffer.from(raw.toString().replace('alpha,1,10', 'alpha,01,10')),
    Buffer.from(raw.toString().replace('s02,', 's01,')), Buffer.from(raw.toString().replaceAll('\n', '\r\n'))]) {
    assert.notEqual(sha(mutation), pins['population-ledger']);
    assert.throws(() => parseLedger(mutation));
  }
  const complete = rawBlock(bytes, 'population-mask').toString('ascii');
  for (const mask of ['id,include\ns01,1\n', 'id,include\ns01,true\n', 'id,include\ns01,1\ns01,0\n',
    complete.replace('s01,1\ns02,1', 's02,1\ns01,1'), complete.replace('s11,0', 's12,0')]) {
    assert.throws(() => parseMask(Buffer.from(mask), ledger));
  }
});

// The renderer receives only this synthetic, monochrome, one-page PDF. Row IDs
// are deliberately not encoded in its mark geometry; population audit is separate.
const width = 620;
const height = 294;
function pdf(left, right) {
  const ops = [];
  const text = (x, y, size, label) => {
    const escaped = label.replace(/[()\\]/g, '\\$&');
    ops.push(`0.13 g BT /F1 ${size} Tf ${x} ${y} Td (${escaped}) Tj ET`);
  };
  const rect = (x, y, w, h, gray) => ops.push(`${gray} g ${x} ${y} ${w} ${h} re f`);
  const rule = (x, y, xx, yy) => ops.push(`0.67 G 0.75 w ${x} ${y} m ${xx} ${yy} l S`);
  const mark = (x, y) => rect(x - 4, y - 4, 8, 8, 0.13);
  const counts = ({ n, alpha, beta }) => `n=${n}   Alpha=${alpha}   Beta=${beta}`;
  text(34, 267, 19, 'Shared population across two views');
  text(34, 239, 13, 'A. Distribution of channel X');
  text(334, 239, 13, 'B. Relationship of channels X and Y');
  text(34, 220, 11, counts(left.annotation));
  text(334, 220, 11, counts(right.annotation));
  text(11, 161, 10, 'Density');
  text(309, 194, 10, 'log10 Y');
  for (const [value, label] of [[0, '0'], [0.2, '0.2'], [0.4, '0.4']]) {
    rule(52, 81 + 170 * value, 266, 81 + 170 * value);
    text(32, 78 + 170 * value, 9, label);
  }
  for (let i = 0; i <= 3; i++) {
    rule(348, 81 + 30 * i, 568, 81 + 30 * i);
    text(333, 78 + 30 * i, 9, String(i));
  }
  for (let i = 0; i <= 5; i++) text(52 + 42 * i, 67, 9, String(i));
  for (let i = 0; i <= 4; i++) text(352 + 42 * i, 67, 9, String(i));
  text(122, 49, 10, 'log10 X');
  text(422, 49, 10, 'log10 X');
  const exclusionsByReason = reason => left.excluded.filter(([, recorded]) => recorded === reason).length;
  const total = left.selected.length + exclusionsByReason('mask');
  text(34, 23, 11, `Both views: ${total} rows; ${left.selected.length} selected; ${exclusionsByReason('missing')} missing; ${exclusionsByReason('log-domain')} outside the log domain.`);
  for (const bin of left.bins) if (bin.count) rect(56 + 42 * bin.lo, 81, 38, 170 * bin.density, 0.65);
  for (const dot of left.dots) mark(54 + 42 * dot.x, 184 + 11 * dot.stack);
  // Stable drawing order by coordinate, intentionally independent of ID order.
  const points = [...right.points].sort((a, b) => a.x - b.x || a.y - b.y);
  for (const point of points) mark(354 + 42 * point.x, 81 + 30 * point.y);
  const stream = ops.join('\n') + '\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(body);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${body}xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(body)}\n%%EOF\n`);
}

function checkPixels(bytes) {
  const header = Buffer.from(`P5\n${width} ${height}\n255\n`);
  assert.ok(bytes.subarray(0, header.length).equals(header), 'expected synthetic one-page grayscale raster');
  assert.equal(bytes.length, header.length + width * height);
  const pixel = (x, y) => bytes[header.length + (height - 1 - y) * width + x];
  const region = (x0, y0, x1, y1, matches) => {
    const hit = new Set();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (matches(pixel(x, y))) hit.add(`${x},${y}`);
    return hit;
  };
  const expectedRects = rectangles => {
    const hit = new Set();
    for (const [x0, y0, w, h] of rectangles) {
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) hit.add(`${x},${y}`);
    }
    return hit;
  };
  const ink = level => level < 80;
  assert.deepEqual(region(48, 175, 267, 206, ink), expectedRects([
    [50, 180, 8, 8], [92, 180, 8, 8], [92, 191, 8, 8], [134, 180, 8, 8], [218, 180, 8, 8],
  ]), 'rendered dot footprints');
  assert.deepEqual(region(348, 85, 570, 181, ink), expectedRects([
    [350, 107, 8, 8], [392, 137, 8, 8], [392, 167, 8, 8], [434, 107, 8, 8], [518, 137, 8, 8],
  ]), 'rendered relationship footprints');
  // Grid rules are slightly lighter than the bars; ignore the baseline row.
  assert.deepEqual(region(54, 82, 265, 154, gray => gray >= 100 && gray < 170), expectedRects([
    [56, 82, 38, 33], [98, 82, 38, 67], [140, 82, 38, 33], [224, 82, 38, 33],
  ]), 'rendered density footprints, including empty bin');
}

test('the rendered input is pinned and cannot distinguish identical observable geometry', () => {
  const { left, right, changed } = proof();
  const input = pdf(left, right);
  assert.equal(sha(input), 'b77a222b470b86391b69af349707d6fa0daa0c0669c307505383e6fecf0a57dd');
  assert.deepEqual(pdf(left, changed), input, 'identical observable geometry does not imply the same IDs');
});

const { FIGURE_PROOF_PDFTOPPM: rasterTool, FIGURE_PROOF_PDFTOTEXT: textTool } = process.env;
test('Poppler renders the synthetic marks and extracts both panel annotations', {
  skip: !rasterTool && !textTool ? 'explicit trusted Poppler paths not supplied' : false,
}, t => {
  for (const exe of [rasterTool, textTool]) {
    assert.ok(exe && isAbsolute(exe) && statSync(exe).isFile(), 'both tools must name an absolute executable path');
  }
  const { left, right } = proof();
  const input = pdf(left, right);
  const options = { input, timeout: 10_000, maxBuffer: 512 * 1024, windowsHide: true };
  const pixels = execFileSync(rasterTool, ['-f', '1', '-l', '1', '-gray', '-r', '72', '-aa', 'no', '-aaVector', 'no', '-singlefile', '-'], options);
  checkPixels(pixels);
  const labels = execFileSync(textTool, ['-layout', '-', '-'], options).toString('utf8');
  assert.match(labels, /A\. Distribution of channel X +B\. Relationship of channels X and Y/);
  assert.match(labels, /n=5 +Alpha=4 +Beta=1 +n=5 +Alpha=4 +Beta=1/);
  assert.match(labels, /Both views: 11 rows; 9 selected; 2 missing; 2 outside the log domain\./);
  assert.match(labels, /log10 Y/);
  assert.equal([...labels.matchAll(/log10 X/g)].length, 2);
  t.diagnostic(`synthetic PDF sha256=${sha(input)}; ${width}x${height} PGM sha256=${sha(pixels)}; exact mark footprints and PDF annotations verified`);
});
