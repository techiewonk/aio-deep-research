import { jsonDigest as digest } from './fixture-digests.mjs';
import { day } from './fixture-iso-day.mjs';

const unique = values => new Set(values).size === values.length;

export function asOfProfile(rows, cutoff, expectedSources) {
  const cutoffDay = day(cutoff);
  if (!unique(rows.map(row => row.id)) || !unique(expectedSources)) throw new Error('Duplicate filing or source');
  const dispositions = [];
  const sums = new Map();
  const covered = new Set();
  for (const row of rows) {
    const reported = day(row.reported);
    if (day(row.event) > reported || !expectedSources.includes(row.source) ||
        !/^[A-Z]{3}$/.test(row.currency) || !['in', 'out'].includes(row.side) ||
        !Number.isSafeInteger(row.minor) || row.minor < 0) throw new Error('Invalid filing');
    const included = reported <= cutoffDay;
    dispositions.push({ id: row.id, included, reason: included ? null : 'reported-after-cutoff' });
    if (!included) continue;
    covered.add(row.source);
    const key = JSON.stringify([row.source, row.currency]);
    const item = sums.get(key) ?? { source: row.source, currency: row.currency, in: 0, out: 0 };
    item[row.side] += row.minor;
    if (!Number.isSafeInteger(item[row.side])) throw new Error('Unsafe total');
    sums.set(key, item);
  }
  return { inputSha256: digest(rows), cutoff, dispositions, coverage: { expected: [...expectedSources],
    observed: expectedSources.filter(source => covered.has(source)), missing: expectedSources.filter(source => !covered.has(source)) },
    totals: [...sums.values()].map(item => ({ ...item, net: item.in - item.out })) };
}
