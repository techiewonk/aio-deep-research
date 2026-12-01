import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtureHash = '9355a33df4e60d368b5cab3fd0961413d9a0c4efe46303c9cf25d02804dc12ba';
const size = (value, length) => assert.ok(Array.isArray(value) && value.length === length, 'fixture array shape');
const keys = (value, names) => assert.deepEqual(Object.keys(value), names.split(' '), 'fixture fields');
const measure = value => assert.ok(Number.isInteger(value) && value >= 0 && value <= 10, 'bounded measurement');
const permutation = (ids, expected) => {
  size(ids, expected.length);
  assert.deepEqual([...ids].sort(), [...expected].sort(), 'expected unique ID permutation');
};

// Deliberately not a general-purpose JSON/Markdown reader. Round-trip equality
// rejects duplicate keys, noncanonical numbers, and whitespace inside the record.
export function parseFixture(raw) {
  assert.ok(typeof raw === 'string' && raw.length <= 1024 && /^[\x20-\x7e]+\n$/.test(raw) && raw.endsWith('\n'));
  const fixture = JSON.parse(raw);
  assert.equal(`${JSON.stringify(fixture)}\n`, raw, 'noncanonical fixture');
  keys(fixture, 'matrix grouped time placementMm');
  const { matrix, grouped, time, placementMm } = fixture;
  keys(matrix, 'rows columns cells rowTrack columnTrack rowOrder columnOrder');
  assert.deepEqual(matrix.rows, ['R1', 'R2', 'R3']);
  assert.deepEqual(matrix.columns, ['C1', 'C2', 'C3']);
  for (const [ids, track, order] of [[matrix.rows, matrix.rowTrack, matrix.rowOrder],
    [matrix.columns, matrix.columnTrack, matrix.columnOrder]]) {
    permutation(order, ids);
    size(track, ids.length);
    for (const entry of track) {
      size(entry, 2);
      assert.ok(typeof entry[1] === 'string' && /^[A-Z][a-z]{2,7}$/.test(entry[1]));
    }
    permutation(track.map(([id]) => id), ids);
    assert.equal(new Set(track.map(([, tag]) => tag)).size, ids.length, 'distinct annotation tags');
  }
  size(matrix.cells, 3);
  for (const row of matrix.cells) {
    size(row, 3);
    for (const value of row) if (value !== null) measure(value);
  }
  keys(grouped, 'aggregation unit interval rows');
  assert.equal(grouped.interval, '90 percent CI');
  keys(time, 'aggregation unit weeks rows');
  assert.deepEqual(time.weeks, [1, 2, 3, 4]);
  for (const panel of [grouped, time]) {
    assert.equal(panel.aggregation, 'mean');
    assert.equal(panel.unit, 'ms');
    size(panel.rows, 2);
  }
  for (const [i, group] of ['A', 'B'].entries()) {
    const interval = grouped.rows[i];
    const series = time.rows[i];
    size(interval, 4);
    size(series, 5);
    assert.equal(interval[0], group);
    assert.equal(series[0], group);
    const [, center, lower, upper] = interval;
    for (const value of [center, lower, upper]) measure(value);
    assert.ok(lower < center && center < upper, 'bounds must bracket estimate');
    for (const value of series.slice(1)) if (value !== null) measure(value);
  }
  assert.equal(placementMm, 127);
  return fixture;
}

export function loadFixture() {
  const doc = readFileSync(new URL('../assets/matrix-and-interval-display-parity.md', import.meta.url), 'utf8');
  assert.ok(doc.length <= 8192);
  const blocks = [...doc.replace(/\r\n/g, '\n').matchAll(/^```matrix-interval-fixture\n([^`]+)^```$/gm)];
  assert.equal(blocks.length, 1, 'one bounded source fixture');
  const raw = blocks[0][1];
  assert.equal(createHash('sha256').update(raw).digest('hex'), fixtureHash, 'fixture pin');
  return parseFixture(raw);
}

export function deriveModel({ matrix, grouped, time }) {
  const align = (track, order) => {
    const byId = new Map(track);
    return order.map(id => [id, byId.get(id)]);
  };
  const points = time.rows.flatMap(([group, ...values]) => values.flatMap((value, i) =>
    value === null ? [] : [{ group, week: time.weeks[i], value, status: 'observed' }]));
  return {
    matrix: {
      rows: align(matrix.rowTrack, matrix.rowOrder), columns: align(matrix.columnTrack, matrix.columnOrder),
      cells: matrix.rowOrder.map(row => matrix.columnOrder.map(col =>
        matrix.cells[matrix.rows.indexOf(row)][matrix.columns.indexOf(col)])),
    },
    grouped: structuredClone(grouped),
    time: { aggregation: time.aggregation, unit: time.unit, points, intervals: [] },
  };
}

export function timeEdges(points) {
  return points.flatMap(left => {
    const right = points.find(point => point.group === left.group && point.week === left.week + 1);
    return right ? [[left, right]] : [];
  });
}

function checkModel(expected, proposed) {
  assert.deepEqual(proposed.matrix.rows, expected.matrix.rows, 'row track must match reordered IDs and tags');
  assert.deepEqual(proposed.matrix.columns, expected.matrix.columns, 'column track must match reordered IDs and tags');
  assert.deepEqual(proposed.matrix.cells, expected.matrix.cells, 'matrix cells must follow both axes');
  assert.equal(proposed.grouped.aggregation, expected.grouped.aggregation, 'grouped aggregation label');
  assert.equal(proposed.grouped.unit, expected.grouped.unit, 'grouped unit label');
  assert.deepEqual(proposed.grouped, expected.grouped, 'grouped bounds and estimates must match supplied intervals');
  assert.deepEqual(proposed.time.intervals, [], 'no supplied time intervals');
  assert.deepEqual(proposed.time.points, expected.time.points, 'time points must be observed source values');
  assert.deepEqual(proposed.time, expected.time, 'time analysis labels and shape');
}

// Static grayscale proof: a placed 360 pt frame inside an unchanged 400 pt page.
// It has no executable content, external resources, or imported artwork.
export function renderProof({ model, wrongWidth = false } = {}) {
  const fixture = loadFixture();
  const expected = deriveModel(fixture);
  const display = model ?? expected;
  checkModel(expected, display);
  const w = 400, h = 480;
  const scale = fixture.placementMm * 72 / 25.4 / 360 * (wrongWidth ? 0.9 : 1);
  const draw = [`q ${scale.toFixed(6)} 0 0 ${scale.toFixed(6)} 20 20 cm`];
  const y = top => 440 - top;
  const text = (x, top, value, size = 10, ink = 0.12) => {
    assert.match(String(value), /^[A-Za-z0-9 .:%-]+$/);
    draw.push(`BT /F1 ${size} Tf ${ink} g ${x} ${y(top)} Td (${value}) Tj ET`);
  };
  const line = (x1, t1, x2, t2, ink = 0.12, weight = 1, dash = '') =>
    draw.push(`${ink} G ${weight} w [${dash}] 0 d ${x1} ${y(t1)} m ${x2} ${y(t2)} l S`);
  const box = (x, top, width, height, ink, fill = true) => draw.push(fill
    ? `${ink} g ${x} ${y(top + height)} ${width} ${height} re f`
    : `${ink} G 1 w [] 0 d ${x} ${y(top + height)} ${width} ${height} re S`);
  const mark = (group, x, top) => {
    if (group === 'B') return box(x - 4, top - 4, 8, 8, 0.12);
    const c = y(top);
    draw.push(`0.12 g ${x + 4} ${c} m ${x + 4} ${c + 5.33} ${x - 4} ${c + 5.33} ${x - 4} ${c} c ` +
      `${x - 4} ${c - 5.33} ${x + 4} ${c - 5.33} ${x + 4} ${c} c f`);
  };
  const { matrix, grouped, time } = display;
  box(0, 0, 360, 440, 0.35, false);
  text(18, 24, 'Annotated matrix', 14);
  const colX = [150, 223, 296];
  matrix.columns.forEach(([id, tag], j) => {
    text(colX[j] - 7, 44, id);
    text(colX[j] - 12, 57, tag, 9);
  });
  matrix.rows.forEach(([id, tag], i) => {
    const top = 68 + 23 * i;
    text(18, top + 11, id);
    text(49, top + 11, tag);
    matrix.cells[i].forEach((value, j) => {
      const x = colX[j];
      if (value !== null) box(x - 25, top, 50, 17, Number((0.95 - value * 0.085).toFixed(3)));
      text(x - 3, top + 12, value ?? 'X', 10, value >= 6 ? 1 : 0.12);
    });
  });
  text(18, 146, 'X: missing. Darker cells indicate higher values.', 9);

  const title = value => value[0].toUpperCase() + value.slice(1);
  text(18, 172, `${title(grouped.aggregation)} by group: supplied ${grouped.interval}`, 14);
  const intervalX = value => 85 + 22 * value;
  for (const [i, [group, center, lower, upper]] of grouped.rows.entries()) {
    const top = 199 + i * 25;
    text(45, top + 3, group);
    line(intervalX(lower), top, intervalX(upper), top, 0.12, 2);
    for (const bound of [lower, upper]) line(intervalX(bound), top - 4, intervalX(bound), top + 4);
    mark(group, intervalX(center), top);
  }
  line(85, 239, 305, 239, 0.7, 0.6);
  for (const tick of [0, 2, 4, 6, 8, 10]) text(intervalX(tick) - 3, 252, tick, 9);
  text(166, 266, `Duration ${grouped.unit}`, 10);

  text(18, 293, `${title(time.aggregation)} duration by week: ${time.unit}`, 14);
  mark('A', 214, 308); text(223, 311, 'A solid', 9);
  mark('B', 278, 308); text(287, 311, 'B dashed', 9);
  const weekX = week => 85 + 66 * (week - 1), timeY = value => 402 - value * 8;
  for (const tick of [0, 2, 4, 6, 8]) {
    line(85, timeY(tick), 285, timeY(tick), 0.85, 0.6);
    text(65, timeY(tick) + 3, tick, 9);
  }
  for (const week of fixture.time.weeks) text(weekX(week) - 3, 421, week, 9);
  text(36, 421, 'Week', 9);
  for (const [left, right] of timeEdges(time.points)) {
    line(weekX(left.week), timeY(left.value), weekX(right.week), timeY(right.value), 0.12, 2,
      left.group === 'B' ? '4 4' : '');
  }
  for (const { group, week, value } of time.points) mark(group, weekX(week), timeY(value));
  text(293, 341, 'A');
  text(226, 381, 'B');
  draw.push('Q');

  const content = `${draw.join('\n')}\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${offsets.join('')}` +
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`, 'ascii');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 2, 'Usage: node check-matrix-and-interval-display-parity.mjs');
  process.stdout.write(renderProof());
}
