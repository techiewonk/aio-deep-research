import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import test from 'node:test';

const groups = ['A', 'B'];
const weeks = [1, 2, 3, 4];
const header = 'id,group,week,units\n';
const ledgerSha256 = '7f051f467c6ed64af2195981d10c252252981ac190559e1437d2b16213f4c87d';

function parseLedger(raw) {
  assert.ok(raw.length <= 512 && raw.startsWith(header) && raw.endsWith('\n'));
  const ids = new Set();
  const records = raw.slice(header.length, -1).split('\n');
  assert.ok(records.length <= 16);
  return records.map(line => {
    const match = /^(r[0-9]{2}),([AB]),([1-4]),(NA|[0-6])$/.exec(line);
    assert.ok(match && match[0] === line, 'noncanonical ledger record');
    const [, id, group, week, units] = match;
    assert.ok(!ids.has(id), 'duplicate ledger ID');
    ids.add(id);
    return { id, group, week: Number(week), value: units === 'NA' ? null : Number(units) };
  });
}

function ledger() {
  const source = readFileSync(new URL('../../../skills/research-figure-audit/assets/zero-missing-plot-parity.md', import.meta.url), 'utf8');
  const blocks = [...source.replace(/\r\n/g, '\n').matchAll(/^```zero-missing-ledger\n([^`]+)^```$/gm)];
  assert.equal(blocks.length, 1);
  const raw = blocks[0][1];
  assert.equal(createHash('sha256').update(raw).digest('hex'), ledgerSha256);
  return parseLedger(raw);
}

function derive(rows) {
  const distribution = Object.fromEntries(groups.map(group => [group,
    rows.filter(row => row.group === group && row.value !== null).map(({ id, value }) => [id, value]) ]));
  const matrix = groups.flatMap(group => weeks.map(week => {
    const slot = rows.filter(row => row.group === group && row.week === week);
    const measured = slot.filter(row => row.value !== null);
    return {
      group, week,
      value: measured.length ? measured.reduce((sum, row) => sum + row.value, 0) / measured.length : null,
      ids: measured.map(row => row.id),
      missingIds: slot.filter(row => row.value === null).map(row => row.id),
    };
  }));
  const points = matrix.filter(cell => cell.value !== null).map(({ group, week, value, ids }) =>
    ({ group, week, value, ids, status: 'observed' }));
  return { distribution, matrix, points };
}

function edgesFor(points) {
  return points.flatMap(left => {
    const right = points.find(p => p.group === left.group && p.week === left.week + 1);
    return right ? [[left, right]] : [];
  });
}

// Claims entering the observed-point layer must match the ledger-derived cells exactly.
// The fixture supplies no interval input, so this layer has no supported interval claims.
function validateObserved(rows, proposed, intervals = []) {
  assert.deepEqual(intervals, [], 'no source interval supplied');
  const expected = derive(rows).points;
  assert.ok(Array.isArray(proposed) && proposed.length <= groups.length * weeks.length);
  const seen = new Set();
  for (const point of proposed) {
    const match = expected.find(cell => cell.group === point.group && cell.week === point.week);
    assert.ok(match, 'no measured cell for observed claim');
    const key = `${point.group}/${point.week}`;
    assert.ok(!seen.has(key), 'duplicate observed cell');
    seen.add(key);
    assert.deepEqual(point, match, 'observed value, status and contributing IDs must match ledger');
  }
  assert.equal(seen.size, expected.length, 'missing observed cells');
}

const rows = ledger();
const model = derive(rows);
const cells = model.matrix.map(({ group, week, value, ids, missingIds }) => [group, week, value, ids, missingIds]);

test('ledger parsing rejects ambiguous, duplicate, or out-of-grid records', () => {
  for (const bad of ['r01,A,1,00', 'r01,A,1,', 'r01,A,1, 0', 'r01,A,1,0\r', 'r01,A,1,0 ',
    'r01,C,1,0', 'r01,A,5,0', 'r01,A,1,NaN', 'r01,A,1,1e0', 'r01,A,1,0,extra', 'r01,A,1,0\nr01,B,2,0']) {
    assert.throws(() => parseLedger(`${header}${bad}\n`));
  }
  assert.throws(() => parseLedger(`${header}r01,A,1,0`));
});

test('b7043f4b9112 original: grouped distributions and matrix keep the declared grains', () => {
  assert.deepEqual(model.distribution, {
    A: [['r01', 0], ['r02', 0], ['r04', 4], ['r05', 5], ['r06', 2]],
    B: [['r07', 3], ['r08', 0], ['r09', 2]],
  });
  assert.deepEqual(cells, [
    ['A', 1, 0, ['r01', 'r02'], []], ['A', 2, null, [], ['r03']],
    ['A', 3, 4.5, ['r04', 'r05'], []], ['A', 4, 2, ['r06'], []],
    ['B', 1, 3, ['r07'], []], ['B', 2, 0, ['r08'], []],
    ['B', 3, 2, ['r09'], []], ['B', 4, null, [], []],
  ]);
});

test('17827759ae89 original: time points match matrix values and IDs and no edge crosses missingness', () => {
  const pointTuple = ({ group, week, value, ids }) => [group, week, value, ids];
  assert.deepEqual(model.points.map(pointTuple), [
    ['A', 1, 0, ['r01', 'r02']], ['A', 3, 4.5, ['r04', 'r05']], ['A', 4, 2, ['r06']],
    ['B', 1, 3, ['r07']], ['B', 2, 0, ['r08']], ['B', 3, 2, ['r09']],
  ]);
  assert.deepEqual(model.points.map(pointTuple), cells.filter(cell => cell[2] !== null).map(cell => cell.slice(0, 4)));
  assert.deepEqual(edgesFor(model.points).map(edge => edge.map(({ group, week }) => `${group}/${week}`)), [
    ['A/3', 'A/4'], ['B/1', 'B/2'], ['B/2', 'B/3'],
  ]);
});

test('b7043f4b9112 and 17827759ae89 consolidated: reject fabricated bounds, interpolation and ID drift', () => {
  const { points } = model;
  assert.throws(() => renderPdf({ intervals: [{ group: 'A', week: 3, lower: 4, upper: 5 }] }),
    /no source interval supplied/);
  for (const invented of [
    { group: 'A', week: 2, value: 2.25, ids: ['r03'], status: 'observed' },
    { group: 'B', week: 4, value: 0, ids: [], status: 'observed' },
  ]) assert.throws(() => renderPdf({ points: [...points, invented] }), /no measured cell/);
  const [zero, ...rest] = points;
  assert.throws(() => renderPdf({ points: [{ ...zero, ids: ['r02', 'r02'] }, ...rest] }), /contributing IDs/);
  assert.throws(() => renderPdf({ points: [{ ...zero, value: 1 }, ...rest] }), /must match ledger/);
  assert.ok(renderPdf({ points, intervals: [] }).length > 0);
});

const width = 520;
const height = 414;
const weekX = week => 127 + 103 * (week - 1);
const timeY = value => 262 - 13 * value;
const distX = value => 124 + 54 * value;
const matrixY = group => group === 'A' ? 326 : 359;

// One static page, no external resources or inputs beyond the pinned fixture.
export function renderPdf({ points = model.points, intervals = [] } = {}) {
  validateObserved(rows, points, intervals);
  const draw = [];
  const y = top => height - top;
  const text = (x, top, value, size = 10, gray = 0.12) => {
    assert.match(String(value), /^[A-Za-z0-9 =.,:/-]+$/);
    draw.push(`BT /F1 ${size} Tf ${gray} g ${x} ${y(top)} Td (${value}) Tj ET`);
  };
  const line = (x1, y1, x2, y2, gray = 0.12, weight = 1, dash = '') => {
    draw.push(`${gray} G ${weight} w [${dash}] 0 d ${x1} ${y(y1)} m ${x2} ${y(y2)} l S`);
  };
  const rect = (x, top, w, h, gray) => draw.push(`${gray} g ${x} ${y(top + h)} ${w} ${h} re f`);
  const mark = (group, x, top) => {
    if (group === 'B') return rect(x - 4, top - 4, 8, 8, 0.12);
    const h = y(top);
    draw.push(`0.12 g ${x + 4} ${h} m ${x + 4} ${h + 5.33} ${x - 4} ${h + 5.33} ${x - 4} ${h} c ` +
      `${x - 4} ${h - 5.33} ${x + 4} ${h - 5.33} ${x + 4} ${h} c f`);
  };
  text(22, 25, 'Zero is measured. Missing is not.', 16);
  text(22, 49, '1. Distribution: measured units by group', 12);
  for (const [group, top] of [['A', 77], ['B', 108]]) {
    const data = model.distribution[group];
    text(22, top + 3, `${group}  n=${data.length}`);
    const repeats = new Map();
    for (const [, value] of data) {
      const stack = repeats.get(value) ?? 0;
      mark(group, distX(value), top - stack * 12);
      repeats.set(value, stack + 1);
    }
  }
  line(113, 119, 456, 119, 0.66, 0.6);
  for (let value = 0; value <= 6; value++) text(distX(value) - 3, 132, value);

  text(22, 158, '2. Time: mean units by group and week', 12);
  mark('A', 341, 155);
  text(352, 158, 'A solid');
  mark('B', 407, 155);
  text(418, 158, 'B dashed');
  line(102, 178, 102, 269, 0.66, 0.6);
  line(102, 269, 451, 269, 0.66, 0.6);
  for (const value of [0, 2, 4, 6]) text(84, timeY(value) + 3, value);
  for (const week of weeks) text(weekX(week) - 3, 283, week);
  text(70, 283, 'Week');
  for (const [a, b] of edgesFor(points)) line(weekX(a.week), timeY(a.value), weekX(b.week), timeY(b.value),
    0.12, 2, a.group === 'B' ? '5 4' : '');
  for (const { group, week, value } of points) mark(group, weekX(week), timeY(value));
  text(weekX(4) + 9, timeY(2) + 3, 'A');
  text(weekX(3) + 9, timeY(2) + 3, 'B');

  text(22, 310, '3. Matrix: mean units by group and week', 12);
  for (const week of weeks) text(weekX(week) - 3, 322, week);
  for (const group of groups) text(72, matrixY(group) + 19, group);
  for (const { group, week, value } of model.matrix) {
    const x = weekX(week);
    const top = matrixY(group);
    if (value === null) {
      line(x - 5, top + 10, x + 5, top + 20);
      line(x + 5, top + 10, x - 5, top + 20);
    } else {
      const shade = Number((0.93 - value * 0.115).toFixed(3));
      rect(x - 41, top, 82, 28, shade);
      text(x - (value % 1 === 0 ? 3 : 7), top + 18, value, 11, shade < 0.47 ? 1 : 0.12);
    }
  }
  text(22, 403, 'X = missing. Dots: one measured row. Time and matrix: one mean per group-week.');

  const content = `${draw.join('\n')}\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

const rasterTool = process.env.ZERO_MISSING_PDFTOPPM;
const textTool = process.env.ZERO_MISSING_PDFTOTEXT;
const skip = rasterTool === undefined && textTool === undefined ? 'explicit Poppler paths not configured' : false;
function runRenderer(file, args, pdf, maxBuffer) {
  for (const tool of [rasterTool, textTool]) {
    assert.ok(tool && isAbsolute(tool) && statSync(tool).isFile(), 'configure both reviewed Poppler executables by absolute path');
  }
  assert.ok(pdf.length < 16_384);
  const result = spawnSync(file, args, { input: pdf, timeout: 10_000, maxBuffer, windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString('utf8'));
  return result.stdout;
}

let preview;
function rendered() {
  if (preview) return preview;
  const pdf = renderPdf();
  const pgm = runRenderer(rasterTool, ['-gray', '-r', '72', '-singlefile', '-'], pdf, 300_000);
  const expectedHeader = `P5\n${width} ${height}\n255\n`;
  assert.equal(pgm.subarray(0, expectedHeader.length).toString('latin1'), expectedHeader);
  assert.equal(pgm.length, expectedHeader.length + width * height);
  const labels = runRenderer(textTool, ['-layout', '-enc', 'UTF-8', '-', '-'], pdf, 16_384).toString('utf8');
  return preview = { pixel: (x, y) => pgm[expectedHeader.length + y * width + x], labels };
}

function checkMatrix(pixel, labels) {
  // Fixed coordinates here are independent of the renderer's position functions.
  for (const [x, y] of [[127, 340], [230, 373]]) {
    assert.ok(pixel(x + 22, y) >= 229 && pixel(x + 22, y) <= 244, 'zero has a light filled cell');
  }
  for (const [x, y] of [[230, 340], [436, 373]]) {
    assert.equal(pixel(x + 22, y), 255, 'missing has a white cell');
    assert.ok(pixel(x - 3, y - 2) < 200 && pixel(x + 2, y - 2) < 200, 'missing has a two-stroke X');
  }
  assert.ok(pixel(355, 340) >= 97 && pixel(355, 340) <= 112, '4.5 lands in a darker cell');
  assert.match(labels, /^\s*A +0 +4\.5 +2\s*$/m);
  assert.match(labels, /^\s*B +3 +0 +2\s*$/m);
  assert.match(labels, /X = missing\. Dots: one measured row\. Time and matrix: one mean per group-week\./);
}

test('b7043f4b9112 original: raster confirms grouped dots and matrix encodings', { skip }, () => {
  const { pixel, labels } = rendered();
  for (const [x, y] of [[124, 77], [124, 65], [232, 77], [340, 77], [394, 77],
    [124, 108], [232, 108], [286, 108]]) assert.ok(pixel(x, y) < 64, `expected dot at ${x},${y}`);
  for (const [x, y] of [[124, 53], [178, 77], [124, 96], [178, 108], [340, 108]]) {
    assert.equal(pixel(x, y), 255, `unexpected dot at ${x},${y}`);
  }
  assert.match(labels, /A\s+n=5/);
  assert.match(labels, /B\s+n=3/);
  checkMatrix(pixel, labels);
});

test('17827759ae89 original: raster confirms an interior line break, observed zeroes and missing matrix cells', { skip }, () => {
  const { pixel, labels } = rendered();
  for (const [x, y] of [[127, 262], [333, 203], [436, 236], [127, 223], [230, 262], [333, 236], [384, 220]]) {
    assert.ok(pixel(x, y) < 100, `expected time mark or solid segment at ${x},${y}`);
  }
  for (const [x, y] of [[230, 233], [201, 241], [255, 225], [436, 262], [400, 253]]) {
    assert.equal(pixel(x, y), 255, `unexpected bridge, observation, or extension at ${x},${y}`);
  }
  // Sample both B dash trains away from endpoints or other marks.
  for (const [x, y, dy] of [[127, 223, 39], [230, 262, -26]]) {
    const dashed = Array.from({ length: 31 }, (_, i) => pixel(x + 15 + i, Math.round(y + (15 + i) * dy / 103)));
    assert.ok(dashed.filter(gray => gray < 100).length >= 8 && dashed.filter(gray => gray === 255).length >= 8);
  }
  assert.match(labels, /A solid/);
  assert.match(labels, /B dashed/);
  checkMatrix(pixel, labels);
});
