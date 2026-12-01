import { id, count, keys } from './bounded-keyed-receipt-guards.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function compareStoredSeries(left, right, tolerance) {
  const valid = series => id(series?.id) && keys(series.rows) && series.rows.length >= 2 &&
    series.rows.every(row => count(row.value));
  if (!valid(left) || !valid(right) || left.id === right.id || !count(tolerance) ||
      !same(left.rows.map(r => r.id), right.rows.map(r => r.id))) return { status: 'unassessed' };
  const changes = left.rows.slice(1).map((row, i) => ({ to: row.id, left: row.value - left.rows[i].value,
    right: right.rows[i + 1].value - right.rows[i].value }));
  return { status: 'compared', series: [left, right], changes, tolerance,
    direction: changes.every(d => Math.sign(d.left) === Math.sign(d.right)) ? 'pass' : 'fail',
    magnitude: changes.every(d => Math.abs(Math.abs(d.left) - Math.abs(d.right)) <= tolerance) ? 'pass' : 'fail' };
}
