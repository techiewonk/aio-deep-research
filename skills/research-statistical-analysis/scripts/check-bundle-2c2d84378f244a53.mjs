import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const label = s => typeof s === 'string' && s.trim() === s && s !== '';
const tick = t => Number.isSafeInteger(t) && t >= 0;
const reading = x => Number.isSafeInteger(x) && Math.abs(x) <= 1e6;
const codes = [0, 1, 2]; // Right-censor, event of interest, competing event.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function survivalReplay({ origin, rows }, method = 'km-all-events') {
  requireThat(label(origin), 'A common time origin is required.');
  requireThat(['km-all-events', 'cumulative-incidence'].includes(method),
    'Use cumulative incidence for competing events; a cause-specific KM complement is not incidence.');
  requireThat(Array.isArray(rows) && rows.length > 0, 'An event ledger is required.');
  const keys = new Set();
  const ledger = rows.map(({ id, origin: rowOrigin, entry, exit, code }) => {
    requireThat(label(id) && !keys.has(id), 'Invalid or duplicate subject key.');
    keys.add(id);
    requireThat(rowOrigin === origin, 'Inconsistent time origin.');
    requireThat(tick(entry) && tick(exit) && entry < exit, 'Require nonnegative entry and exit with entry < exit.');
    requireThat(codes.includes(code), 'Invalid event code.');
    return { id, entry, exit, code };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ledgerSha256 = digest({ version: 1, origin, ledger });
  let supportedUntil = 0;
  for (const { entry, exit } of [...ledger].sort((a, b) => a.entry - b.entry)) {
    requireThat(entry === 0 || entry < supportedUntil, 'Disconnected delayed-entry support; cannot carry forward a step.');
    supportedUntil = Math.max(supportedUntil, exit);
  }
  // Risk sets are for (entry, exit]; tied censors are removed after the event step.
  const times = [...new Set(ledger.map(r => r.exit))].sort((a, b) => a - b);
  let survival = 1;
  let greenwood = 0;
  const incidence = [0, 0];
  const entries = times.map(time => {
    const atRisk = ledger.filter(r => r.entry < time && r.exit >= time).length;
    const exits = ledger.filter(r => r.exit === time);
    const [censored, cause1, cause2] = codes.map(code => exits.filter(r => r.code === code).length);
    incidence[0] += survival * cause1 / atRisk;
    incidence[1] += survival * cause2 / atRisk;
    const events = cause1 + cause2;
    survival *= (atRisk - events) / atRisk;
    if (events < atRisk) greenwood += events / (atRisk * (atRisk - events));
    let interval95 = null;
    if (survival > 0 && survival < 1) {
      const logS = -Math.log(survival);
      const center = Math.log(logS);
      const half = 1.959963984540054 * Math.sqrt(greenwood) / logS;
      interval95 = [Math.exp(-Math.exp(center + half)), Math.exp(-Math.exp(center - half))];
    }
    return { time, atRisk, censored, cause1, cause2, survival, interval95, incidence: [...incidence] };
  });
  return {
    origin, method, ledgerSha256,
    intervalMethod: method === 'km-all-events' ? '95% pointwise log-log Greenwood; null at S=0 or S=1' : null,
    curve: entries.map(({ time, survival, interval95, incidence }) => method === 'km-all-events'
      ? { time, survival, interval95 } : { time, eventFreeSurvival: survival, incidence }),
    riskTable: entries.map(({ time, atRisk, censored, cause1, cause2 }) => ({ time, atRisk, censored, cause1, cause2 })),
  };
}

// Two prespecified discrete event steps, not a general PH test or a Cox fit.
export function twoStepPHReplay({ origin, rows }, times, expectedRevision) {
  requireThat(Array.isArray(times) && times.length === 2 && times.every(tick) && times[0] < times[1],
    'Require two ordered diagnostic times.');
  const groups = ['A', 'B'];
  requireThat(Array.isArray(rows) && rows.every(r => groups.includes(r.group) && [0, 1].includes(r.code)),
    'Diagnostic is limited to two named groups and one event type.');
  const pooled = survivalReplay({ origin, rows });
  const cohorts = groups.map(group => ({ group, ...survivalReplay({ origin, rows: rows.filter(r => r.group === group) }) }));
  const model = 'saturated group-by-time discrete hazard (events / pre-step risk)';
  const diagnosticMethod = 'two prespecified discrete hazard steps; descriptive sign reversal';
  const revision = digest({ version: 1, model, diagnosticMethod, times, pooled: pooled.ledgerSha256,
    strata: cohorts.map(({ group, ledgerSha256 }) => [group, ledgerSha256]) });
  requireThat(expectedRevision === undefined || expectedRevision === revision, 'Stale survival analysis revision.');
  const comparisons = times.map(time => {
    const strata = cohorts.map(({ group, riskTable }) => {
      const step = riskTable.find(r => r.time === time);
      requireThat(step && step.cause1 > 0 && step.cause1 < step.atRisk, 'Diagnostic requires interior event fractions in both groups.');
      return { group, atRisk: step.atRisk, events: step.cause1, hazard: step.cause1 / step.atRisk };
    });
    const [a, b] = strata;
    return { time, strata, direction: Math.sign(a.events * b.atRisk - b.events * a.atRisk) };
  });
  const reversal = comparisons[0].direction * comparisons[1].direction < 0;
  return { revision, model, pooled, strataRisk: cohorts.map(({ group, ledgerSha256, riskTable }) => ({ group, ledgerSha256, riskTable })),
    diagnostic: { revision, method: diagnosticMethod, comparisons,
      flag: reversal ? 'nonproportionality warning: crossing empirical hazards' : 'inconclusive: no crossing seen',
      constantHazardRatio: 'unsupported by this descriptive replay' } };
}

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

const origin = 'fictional enrollment day zero';
function cohort(exits) {
  return { origin, rows: exits.map(([exit, code], i) => ({ id: `s${i + 1}`, origin, entry: 0, exit, code })) };
}
const ph = cohort([
  [1, 1], [1, 1], [1, 1], [2, 1], [3, 0], [3, 0], // A
  [1, 1], [2, 1], [2, 1], [2, 1], [3, 0], [3, 0], // B
]);
ph.rows.forEach((row, i) => { row.group = i < 6 ? 'A' : 'B'; });
const delayed = { origin, rows: [...ph.rows, { id: 'delayed', origin, group: 'B', entry: 1, exit: 3, code: 0 }] };
export const fixtures = {
  tied: cohort([[2, 1], [2, 0], [3, 1], [5, 0]]),
  multiTie: cohort([[1, 1], [1, 1], [1, 0], [3, 1], [3, 0], [4, 0]]),
  ph, delayed,
  competing: cohort([[1, 1], [1, 2], [2, 2], [3, 1], [4, 0]]),
  grouped: [
    ['A', 0, 2, 5], ['A', 1, 4, 5], ['A', 2, null, 5], ['A', null, 6, null],
    ['B', 0, 2, 0], ['B', 1, 0, 1], ['B', 2, 2, 2],
  ].map(([group, x, y, z]) => ({ group, x, y, z })),
  panel: [1, 2, 3, 6].flatMap((slope, a) => [0, 1, 2].map(time => ({
    entity: `e${a + 1}`, time, x: 10 * a + time, y: 20 * a + slope * time,
  }))),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({
    tied: survivalReplay(fixtures.tied), competing: survivalReplay(fixtures.competing, 'cumulative-incidence'),
    grouped: groupedReplay(fixtures.grouped), panel: panelReplay(fixtures.panel),
    multiTie: survivalReplay(fixtures.multiTie), ph: twoStepPHReplay(fixtures.ph, [1, 2]),
    delayed: twoStepPHReplay(fixtures.delayed, [1, 2]),
  }, null, 2));
}
