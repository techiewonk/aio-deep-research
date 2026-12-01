import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const pins = {
  'threshold-label-ledger': '644e6e80d24a71368963dfb1f6ddcc4edfc6cdc95bd5eaae4ebc3c3aa30525b2',
  'threshold-export-ledger': 'e5a909c18725ca4f3f798416b4a2326d19a086a95111b088997fd73bdf1745d1',
  'exclusive-membership-ledger': '9fff1ce11e61ba701d582112dabe3450a4d88896e15260cf55f2cf5fa1c0ce02',
  'parent-count-ledger': '9556a6d27b5e9aaa38f1b6e970bb9be663e4554b90392ce101e7899b747754f7',
};

export function readPinnedLedger(kind) {
  assert.ok(Object.hasOwn(pins, kind), 'unknown fixture');
  const markdown = readFileSync(new URL('../assets/plot-threshold-and-set-accounting.md', import.meta.url));
  assert.ok(markdown.length <= 8192, 'oversized fixture document');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(markdown).replace(/\r\n/g, '\n');
  const blocks = [...source.matchAll(/^```([a-z-]+-ledger)\n([^`]+)^```$/gm)].filter(match => match[1] === kind);
  assert.equal(blocks.length, 1, 'expected one ledger block');
  const body = blocks[0][2];
  assert.equal(createHash('sha256').update(body).digest('hex'), pins[kind], 'fixture digest mismatch');
  return body;
}

function records(raw, header, grammar) {
  assert.ok(typeof raw === 'string' && raw.length <= 1024 && raw.startsWith(header) && raw.endsWith('\n'),
    'invalid ledger framing');
  const rows = raw.slice(header.length, -1).split('\n');
  assert.ok(rows.length <= 24, 'too many rows');
  return rows.map(row => {
    const match = grammar.exec(row);
    assert.ok(match && match[0] === row, 'noncanonical ledger record');
    return match.slice(1);
  });
}

export const thresholdPolicy = Object.freeze({ x: 'effect', y: 'adjusted', effectMin: 1.5, adjustedMax: 0.01,
  zeroFloor: 0.00001, missing: 'omit' });
const title = `Synthetic threshold plot: ${thresholdPolicy.x} vs -log10(${thresholdPolicy.y})`;
const cutoffs = `Cutoffs: abs(effect) >= ${thresholdPolicy.effectMin}; adjusted <= ${thresholdPolicy.adjustedMax}`;
const pToken = 'NA|0|0\\.0{0,4}1';
const thresholdRow = new RegExp(`^(f[0-9]{2}),(Twin|-),(-?[0-2]\\.[0-9]),(${pToken}),(${pToken})$`);
const toP = token => token === 'NA' ? null : Number(token);
const x = effect => Math.round(240 + 60 * effect);
const y = score => 300 - 36 * score;

export function thresholdPlot(raw) {
  const rows = records(raw, 'id,label,effect,raw,adjusted\n', thresholdRow).map(([id, label, effect, p, adjusted]) =>
    ({ id, label, effect: Number(effect), raw: toP(p), adjusted: toP(adjusted) })).sort((a, b) => a.id.localeCompare(b.id));
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length, 'duplicate feature ID');
  assert.ok(rows.every(row => Math.abs(row.effect) <= 2 && !Object.is(row.effect, -0)), 'effect outside canonical bounds');
  const excluded = [];
  const marks = [];
  for (const row of rows) {
    const value = row[thresholdPolicy.y];
    if (value === null) {
      excluded.push(row.id);
      continue;
    }
    const plotted = value === 0 ? thresholdPolicy.zeroFloor : value;
    const score = -Math.log10(plotted);
    const effect = row[thresholdPolicy.x];
    const passes = Math.abs(effect) >= thresholdPolicy.effectMin && value <= thresholdPolicy.adjustedMax;
    marks.push({ id: row.id, plotted, score, passes, at: [x(effect), y(score)] });
  }
  const labeled = rows.filter(row => row.label === 'Twin');
  assert.equal(labeled.length, 2, 'expected two overlapping label candidates');
  const candidates = labeled.map(row => {
    const point = marks.find(mark => mark.id === row.id);
    assert.ok(point, 'label candidate must have a plotted mark');
    return { id: row.id, label: row.label, from: point.at };
  }).sort((a, b) => a.from[0] - b.from[0] || a.id.localeCompare(b.id));
  assert.ok(candidates[1].from[0] - candidates[0].from[0] < 22 && candidates[1].from[1] === candidates[0].from[1],
    'fixture labels must overlap at the same default offset');
  const mid = Math.round((candidates[0].from[0] + candidates[1].from[0]) / 2);
  const leaders = candidates.map((candidate, i) => ({ ...candidate, to: [mid + (i === 0 ? -48 : 46), 83] }));
  return { title, cutoffs, rows, marks, excluded, leaders };
}

export function exclusiveIntersections(raw, minimum = 1) {
  assert.ok(Number.isInteger(minimum) && minimum >= 1 && minimum <= 24, 'invalid display minimum');
  const names = ['A', 'B', 'C'];
  const sets = names.map(() => new Set());
  for (const [set, item] of records(raw, 'set,item\n', /^([ABC]),([a-z][a-z0-9]{0,7})$/)) {
    sets[names.indexOf(set)].add(item);
  }
  assert.ok(sets.every(set => set.size > 0), 'all three sets must be present');
  const union = [...new Set(sets.flatMap(set => [...set]))].sort();
  const cells = Array.from({ length: 7 }, (_, i) => ({ mask: i + 1, items: [] }));
  for (const item of union) {
    const mask = sets.reduce((bits, set, i) => set.has(item) ? bits | (1 << i) : bits, 0);
    cells[mask - 1].items.push(item);
  }
  const rows = cells.map(({ mask, items }) => ({ sets: names.filter((_, i) => mask & (1 << i)).join('+'),
    items, count: items.length }));
  return { sourceTotals: Object.fromEntries(names.map((name, i) => [name, sets[i].size])), unionTotal: union.length,
    rows, visible: rows.filter(row => row.count >= minimum) };
}

export function parentShares(raw) {
  const [parent, ...children] = records(raw, 'category,count\n', /^([A-Z][a-z]{1,12}),(0|[1-9][0-9]?)$/);
  assert.ok(parent[0] === 'Parent' && children.length >= 2 &&
    new Set([parent, ...children].map(([name]) => name)).size === children.length + 1, 'invalid parent/child shape');
  const total = children.reduce((sum, [, count]) => sum + Number(count), 0);
  assert.ok(total > 0 && Number(parent[1]) === total, `parent total ${parent[1]} does not match child sum ${total}`);
  return { parent: parent[0], total, rows: children.map(([category, count]) => ({ category, count: Number(count),
    share: Number(count) / total })) };
}

// Constrained, font-only PDF export for the two synthetic point-plot fixtures.
export const page = Object.freeze({ width: 480, height: 390 });
export function renderThresholdPdf(raw) {
  const model = thresholdPlot(raw);
  const { width, height } = page;
  const sy = top => height - top;
  const draw = [];
  const text = (left, top, value, size = 10) => {
    assert.match(String(value), /^[ A-Za-z0-9:;()>=<.,-]+$/);
    draw.push(`BT /F1 ${size} Tf 0.12 g ${left} ${sy(top)} Td (${String(value).replace(/[()]/g, '\\$&')}) Tj ET`);
  };
  const line = (x1, t1, x2, t2, gray, weight, dash = '') => {
    draw.push(`${gray} G ${weight} w [${dash}] 0 d ${x1} ${sy(t1)} m ${x2} ${sy(t2)} l S`);
  };
  const mark = (left, top, passes) => {
    const h = sy(top);
    if (!passes) draw.push(`0.12 g ${left - 4} ${h - 4} 8 8 re f`);
    else draw.push(`0.12 g ${left + 4} ${h} m ${left + 4} ${h + 5.33} ${left - 4} ${h + 5.33} ${left - 4} ${h} c ` +
      `${left - 4} ${h - 5.33} ${left + 4} ${h - 5.33} ${left + 4} ${h} c f`);
  };
  text(22, 28, model.title, 16);
  text(22, 48, model.cutoffs);
  text(22, 65, '-log10(adjusted)');
  line(60, 111, 60, 300, 0.52, 0.75);
  line(60, 300, 420, 300, 0.52, 0.75);
  for (const tick of [0, 1, 2, 3, 4, 5]) text(44, y(tick) + 3, tick);
  for (const tick of [-3, -2, -1, 0, 1, 2, 3]) text(x(tick) - 5, 315, tick);
  text(225, 331, 'effect');
  line(60, y(-Math.log10(thresholdPolicy.adjustedMax)), 420, y(-Math.log10(thresholdPolicy.adjustedMax)), 0.54, 0.8, '3 3');
  for (const cut of [-thresholdPolicy.effectMin, thresholdPolicy.effectMin]) line(x(cut), 111, x(cut), 300, 0.54, 0.8, '3 3');
  for (const [i, leader] of model.leaders.entries()) {
    const [tx, ty] = leader.to;
    line(...leader.from, tx, ty, 0.26, 1.2);
    text(i === 0 ? tx - 43 : tx, ty - 4, `${leader.label} ${leader.id}`, 9);
  }
  for (const { at, passes } of model.marks) mark(...at, passes);
  mark(27, 348, true);
  text(37, 351, 'Passes both');
  mark(120, 348, false);
  text(130, 351, 'Does not pass both');
  text(22, 373, `Adjusted zero plotted at 1e-5. Missing adjusted omitted: ${model.excluded.join(', ')}.`);

  const stream = `${draw.join('\n')}\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let output = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(output);
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(output);
  output += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  output += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(output, 'ascii');
}
