import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import test from 'node:test';
import { deriveModel, loadFixture, parseFixture, renderProof, timeEdges } from '../../../skills/research-figure-audit/scripts/check-matrix-and-interval-display-parity.mjs';

const source = loadFixture();
const model = deriveModel(source);
const edit = change => {
  const proposed = structuredClone(model);
  change(proposed);
  return proposed;
};

// Independent expected display order/values, not computed by the renderer's join.
const rows = [['R3', 'Flint'], ['R1', 'Sand'], ['R2', 'Clay']];
const columns = [['C2', 'West'], ['C3', 'East'], ['C1', 'North']];
const cells = [[7, 8, 6], [0, 2, 1], [4, 5, null]];
const unsupplied = { group: 'A', week: 3, lower: 5, upper: 7 };
const interpolation = { group: 'A', week: 2, value: 3, status: 'observed' };

function rejectsIntervalAndInterpolation() {
  assert.throws(() => renderProof({ model: edit(p => p.time.intervals.push(unsupplied)) }), /no supplied time intervals/);
  assert.throws(() => renderProof({ model: edit(p => p.time.points.splice(1, 0, interpolation)) }), /must be observed/);
}

test('synthetic input has a bounded canonical schema and unique keyed tracks', () => {
  const canonical = `${JSON.stringify(source)}\n`;
  assert.deepEqual(parseFixture(canonical), source);
  for (const raw of [canonical.replace('"placementMm":127', '"placementMm":118,"placementMm":127'),
    canonical.replace('127}', '127.0}'), canonical.trimEnd(), canonical.replace('"R3","Flint"', '"R2","Flint"'),
    canonical.replace('"C2","C3","C1"', '"C2","C2","C1"'),
    canonical.replace('4,2,7', '4,5,7'), canonical.replace('"unit":"ms"', '"unit":"s"'),
    canonical + ' '.repeat(1024)]) assert.throws(() => parseFixture(raw));
});

test('99620f6aa95d original: both labeled tracks and cells reorder by ID; stale vector rejected', () => {
  assert.deepEqual(model.matrix, { rows, columns, cells });
  const oldRows = [['R1', 'Sand'], ['R2', 'Clay'], ['R3', 'Flint']];
  assert.throws(() => renderProof({ model: edit(p => { p.matrix.rows = oldRows; }) }), /row track/);
});

for (const [axis, stale, message] of [
  ['rows', ['Sand', 'Clay', 'Flint'], /row track/],
  ['columns', ['North', 'West', 'East'], /column track/],
]) {
  test(`99620f6aa95d consolidated: rejects stale ${axis} annotations alone with reordered IDs intact`, () => {
    const bad = edit(p => { p.matrix[axis] = p.matrix[axis].map(([id], i) => [id, stale[i]]); });
    assert.deepEqual(bad.matrix[axis].map(([id]) => id), model.matrix[axis].map(([id]) => id));
    assert.throws(() => renderProof({ model: bad }), message);
    assert.ok(renderProof({ model }).length > 0);
  });
}

test('f1670a86b7cd original: only the supplied two groups, interval estimates and units are accepted', () => {
  assert.deepEqual(model.grouped, { aggregation: 'mean', unit: 'ms', interval: '90 percent CI',
    rows: [['A', 4, 2, 7], ['B', 8, 6, 9]] });
  assert.throws(() => renderProof({ model: edit(p => { p.grouped.aggregation = 'median'; }) }), /aggregation label/);
  assert.throws(() => renderProof({ model: edit(p => { p.grouped.unit = 's'; }) }), /unit label/);
  assert.throws(() => renderProof({ model: edit(p => { p.grouped.rows[0][3] = 8; }) }), /supplied intervals/);
});

test('0b2cac48d494 original: both analysis display models are seeded; false time claims refused before render', () => {
  assert.equal(model.grouped.rows.length, 2);
  assert.deepEqual(model.time.points.map(({ group, week, value, status }) => [group, week, value, status]), [
    ['A', 1, 0, 'observed'], ['A', 3, 6, 'observed'], ['A', 4, 8, 'observed'],
    ['B', 1, 2, 'observed'], ['B', 2, 4, 'observed'], ['B', 3, 3, 'observed'],
  ]);
  assert.deepEqual(timeEdges(model.time.points).map(([a, b]) => [a.group, a.week, b.week]),
    [['A', 3, 4], ['B', 1, 2], ['B', 2, 3]]);
  rejectsIntervalAndInterpolation();
});

for (const prefix of ['f1670a86b7cd', '0b2cac48d494']) {
  test(`${prefix} consolidated: matrix zero is not missing; no unsupplied interval or observed interpolation`, () => {
    assert.equal(model.matrix.cells[1][0], 0);
    assert.equal(model.matrix.cells[2][2], null);
    assert.throws(() => renderProof({ model: edit(p => { p.matrix.cells[2][2] = 0; }) }), /matrix cells/);
    assert.throws(() => renderProof({ model: edit(p => { p.matrix.cells[1][0] = null; }) }), /matrix cells/);
    rejectsIntervalAndInterpolation();
  });
}

const rasterTool = process.env.ZERO_MISSING_PDFTOPPM;
const textTool = process.env.ZERO_MISSING_PDFTOTEXT;
const skip = rasterTool === undefined && textTool === undefined ? 'explicit Poppler paths not configured' : false;
function runRenderer(file, args, pdf, limit) {
  for (const tool of [rasterTool, textTool]) {
    assert.ok(tool && isAbsolute(tool) && statSync(tool).isFile(), 'set both reviewed Poppler paths explicitly');
  }
  assert.ok(pdf.length < 16_384);
  const result = spawnSync(file, args, { input: pdf, maxBuffer: limit, timeout: 10_000, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString('utf8'));
  return result.stdout;
}
const labels = pdf => runRenderer(textTool, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf, 16_384).toString('utf8');
function raster(pdf) {
  const header = 'P5\n400 480\n255\n';
  const bytes = runRenderer(rasterTool, ['-gray', '-singlefile', '-r', '72', '-'], pdf, 220_000);
  assert.equal(bytes.subarray(0, header.length).toString('ascii'), header, 'fixed 400 pt page at 72 dpi');
  assert.equal(bytes.length, header.length + 400 * 480);
  return (x, y) => bytes[header.length + y * 400 + x];
}
const dark = (at, x, y) => assert.ok(at(x, y) < 110, `expected ink at ${x},${y}`);
const blank = (at, x, y) => assert.equal(at(x, y), 255, `unexpected ink at ${x},${y}`);
let cached;
function control() {
  if (cached) return cached;
  const pdf = renderProof();
  return cached = { pdf, text: labels(pdf), at: raster(pdf) };
}

test('99620f6aa95d original: placed matrix text and ink keep row and column track alignment', { skip }, () => {
  const { text, at } = control();
  const matchingLine = pattern => {
    const line = text.split(/\r?\n/).find(value => pattern.test(value));
    assert.ok(line, String(pattern));
    return Array.from(line.matchAll(/\S+/g), match => match.index);
  };
  const ids = matchingLine(/^\s*C2 +C3 +C1\s*$/);
  const tracks = matchingLine(/^\s*West +East +North\s*$/);
  const matrixRows = [/^\s*R3 +Flint +7 +8 +6\s*$/, /^\s*R1 +Sand +0 +2 +1\s*$/, /^\s*R2 +Clay +4 +5 +X\s*$/];
  for (const pattern of matrixRows) {
    const indexes = matchingLine(pattern);
    assert.ok(indexes.slice(2).every((x, i) => Math.abs(x - ids[i]) <= 3));
    assert.ok(indexes[1] - indexes[0] >= 4, 'row ID and tag occupy separate tracks');
  }
  assert.ok(tracks.every((x, i) => Math.abs(x - ids[i]) <= 4));
  dark(at, 188, 93); // high value after both axes reorder
  assert.ok(at(188, 116) >= 232 && at(188, 116) < 252, 'zero is shaded as a measured value');
  blank(at, 333, 139); // missing cell has an X but no fill
});

function checkGroupedLabel(text) {
  assert.match(text, /^\s*Mean by group: supplied 90 percent CI\s*$/m, 'wrong grouped aggregation/interval label');
  assert.match(text, /^\s*Duration ms\s*$/m, 'wrong grouped axis units');
}

test('f1670a86b7cd original: raster locates both groups’ centers and bounds; rendered label misstatement rejected', { skip }, () => {
  const { pdf, text, at } = control();
  checkGroupedLabel(text);
  // Equal-width ASCII replacements preserve PDF stream length and xrefs; only the printed word changes.
  const badLabel = Buffer.from(pdf.toString('ascii').replace('Mean by group:', 'Mode by group:'), 'ascii');
  const mislabelled = labels(badLabel);
  assert.equal(mislabelled, text.replace('Mean by group:', 'Mode by group:'));
  assert.throws(() => checkGroupedLabel(mislabelled), /wrong grouped aggregation/);
  assert.match(text, /^\s*A\s*$[\s\S]*?^\s*B\s*$/m);
  for (const [x, y] of [[149, 216], [193, 216], [259, 216], [237, 241], [281, 241], [303, 241],
    [155, 219], [250, 219], [243, 244], [297, 244]]) dark(at, x, y);
  for (const [x, y] of [[146, 219], [262, 219], [234, 244], [306, 244], [182, 216], [273, 241]]) blank(at, x, y);
});

function measurePlacementMm(at) {
  // Quiet scan line on both variants; pixel centers at 72 dpi come from the actual placed frame.
  const darkPixels = Array.from({ length: 400 }, (_, x) => x).filter(x => at(x, 295) < 140);
  assert.equal(darkPixels.length, 2, 'expected two unoccluded frame strokes');
  return (darkPixels[1] - darkPixels[0]) * 25.4 / 72;
}
function checkPlacement(mm) {
  assert.ok(Math.abs(mm - 127) <= 25.4 / 72, `wrong physical placement width: ${mm} mm`);
}

test('f1670a86b7cd original: rejects a wrong placed width inside the same-size page', { skip }, () => {
  const controlMm = measurePlacementMm(control().at);
  const narrow = renderProof({ wrongWidth: true });
  checkGroupedLabel(labels(narrow));
  const wrongMm = measurePlacementMm(raster(narrow));
  assert.equal(controlMm, 127);
  assert.ok(Math.abs(wrongMm - 114.3) < 0.01);
  checkPlacement(controlMm);
  assert.throws(() => checkPlacement(wrongMm), /wrong physical placement width/);
});

test('0b2cac48d494 original: render both analyses, with a visible measured zero and no gap bridging', { skip }, () => {
  const { text, at } = control();
  checkGroupedLabel(text);
  assert.match(text, /Mean duration by week: ms/);
  assert.match(text, /A solid\s+B dashed/);
  dark(at, 193, 216); // independent between-group panel
  for (const [x, y] of [[105, 422], [237, 374], [303, 358], [105, 406], [171, 390], [237, 398],
    [270, 366]]) dark(at, x, y);
  for (const [x, y] of [[171, 398], [137, 410], [204, 386], [303, 398], [237, 367], [237, 382]]) blank(at, x, y);
});
