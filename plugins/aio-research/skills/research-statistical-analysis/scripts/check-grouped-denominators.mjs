import { pathToFileURL } from 'node:url';

const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const label = s => typeof s === 'string' && s.trim() === s && s !== '';
const reading = x => Number.isSafeInteger(x) && Math.abs(x) <= 1e6;

export function groupedReplay(rows) {
  requireThat(Array.isArray(rows) && rows.length > 0, 'A grouped table is required.');
  const cols = ['x', 'y', 'z'];
  const groups = new Map();
  for (const row of rows) {
    requireThat(label(row.group) && cols.every(k => row[k] === null || reading(row[k])),
      'Use bounded integers or explicit null for missing data.');
    if (!groups.has(row.group)) groups.set(row.group, []);
    groups.get(row.group).push(row);
  }
  return [...groups].map(([group, records]) => {
    const distributions = Object.fromEntries(cols.map(k => {
      const values = records.map(r => r[k]).filter(v => v !== null).sort((a, b) => a - b);
      return [k, { n: values.length, missing: records.length - values.length, values }];
    }));
    const correlations = cols.flatMap((a, i) => cols.slice(i + 1).map(b => {
      const pairs = records.filter(r => r[a] !== null && r[b] !== null);
      const n = pairs.length;
      const key = `${a}:${b}`;
      if (n < 2) return { key, n, r: null, warning: 'fewer than two complete pairs' };
      const center = k => {
        const values = pairs.map(r => r[k]);
        const avg = mean(values);
        return values.map(v => v - avg);
      };
      const u = center(a);
      const v = center(b);
      const ss = xs => sum(xs.map(x => x ** 2));
      if (ss(u) === 0 || ss(v) === 0) return { key, n, r: null, warning: 'constant variable on complete pairs' };
      return { key, n, r: sum(u.map((x, j) => x * v[j])) / Math.sqrt(ss(u) * ss(v)), warning: null };
    }));
    return { group, n: records.length, distributions, correlations };
  });
}

export const fixtures = {
  grouped: [
    ['A', 0, 2, 5], ['A', 1, 4, 5], ['A', 2, null, 5], ['A', null, 6, null],
    ['B', 0, 2, 0], ['B', 1, 0, 1], ['B', 2, 2, 2],
  ].map(([group, x, y, z]) => ({ group, x, y, z })),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({
    grouped: groupedReplay(fixtures.grouped),
  }, null, 2));
}
