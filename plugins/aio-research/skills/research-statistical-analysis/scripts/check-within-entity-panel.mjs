import { pathToFileURL } from 'node:url';

const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const label = s => typeof s === 'string' && s.trim() === s && s !== '';
const tick = t => Number.isSafeInteger(t) && t >= 0;
const reading = x => Number.isSafeInteger(x) && Math.abs(x) <= 1e6;

export function panelReplay(rows) {
  requireThat(Array.isArray(rows) && rows.length > 0, 'A panel is required.');
  const groups = new Map();
  for (const { entity, time, x, y } of rows) {
    requireThat(label(entity) && tick(time) && reading(x) && reading(y), 'Malformed panel row.');
    if (!groups.has(entity)) groups.set(entity, new Map());
    const periods = groups.get(entity);
    requireThat(!periods.has(time), 'Duplicate entity-time key; estimation blocked.');
    periods.set(time, { x, y });
  }
  const n = rows.length;
  const g = groups.size;
  const df = n - g - 1;
  requireThat(g >= 4 && df > 0 && [...groups.values()].every(p => p.size >= 2), 'Insufficient panel replication.');
  const within = [...groups.values()].map(periods => {
    const records = [...periods.values()];
    const mx = mean(records.map(r => r.x));
    const my = mean(records.map(r => r.y));
    return records.map(({ x, y }) => [x - mx, y - my]);
  });
  const sxx = sum(within.flat().map(([x]) => x ** 2));
  requireThat(sxx > 0, 'No within-entity predictor variation.');
  const slope = sum(within.flat().map(([x, y]) => x * y)) / sxx;
  const residuals = within.map(records => records.map(([x, y]) => [x, y - slope * x]));
  const scores = residuals.map(records => sum(records.map(([x, e]) => x * e)));
  const rss = sum(residuals.flat().map(([, e]) => e ** 2));
  const correction = (g / (g - 1)) * ((n - 1) / df);
  return { estimand: 'descriptive entity-fixed-effects within slope', clusterUnit: 'entity', n, g, df, slope,
    correction, clusteredSE: Math.sqrt(correction * sum(scores.map(s => s ** 2)) / sxx ** 2),
    iidSE: Math.sqrt(rss / df / sxx), didClaim: null };
}

export const fixtures = {
  panel: [1, 2, 3, 6].flatMap((slope, a) => [0, 1, 2].map(time => ({
    entity: `e${a + 1}`, time, x: 10 * a + time, y: 20 * a + slope * time,
  }))),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({
    panel: panelReplay(fixtures.panel),
  }, null, 2));
}
