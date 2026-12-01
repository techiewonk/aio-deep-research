import { createHash } from 'node:crypto';

const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const label = s => typeof s === 'string' && s.trim() === s && s !== '';
const tick = t => Number.isSafeInteger(t) && t >= 0;
const codes = [0, 1, 2]; // Right-censor, event of interest, competing event.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function survivalReplay({ origin, rows }, method = 'cumulative-incidence') {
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
