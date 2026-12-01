import { jsonDigest as hash } from './fixture-digests.mjs';

const calendars = {
  '360_day': Array(12).fill(30),
  noleap: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
};

export function climateReceipt(scenario, baseline, plan) {
  if (plan.alignment !== 'declared-month-end') {
    throw new Error(scenario.calendar !== baseline.calendar
      ? 'Cross-calendar comparison requires declared month-end alignment'
      : 'This fixture requires declared month-end alignment');
  }
  if (plan.scenario.model !== plan.baseline.model) throw new Error('Scenario and baseline model differ');
  const weights = Object.entries(plan.weights);
  if (!weights.length || weights.some(([, weight]) => !Number.isFinite(weight) || weight <= 0)) throw new Error('Invalid spatial weights');
  const select = (series, pin) => {
    for (const field of ['model', 'experiment', 'revision', 'calendar', 'unit']) {
      if (typeof pin[field] !== 'string' || series[field] !== pin[field]) throw new Error(`Series pin mismatch: ${field}`);
    }
    const days = Object.hasOwn(calendars, pin.calendar) ? calendars[pin.calendar] : null;
    if (!days || !['K', 'degC'].includes(pin.unit) || !/^\d{4}$/.test(pin.year)) throw new Error('Unsupported calendar, unit or period');
    const grid = new Map();
    for (const { date, cell, value } of series.rows) {
      const match = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/.exec(date);
      if (!match || match[1] !== pin.year || +match[3] !== days[+match[2] - 1] ||
          !plan.months.includes(match[2]) || !Object.hasOwn(plan.weights, cell) || !Number.isFinite(value)) throw new Error('Outside pinned comparison grid');
      const key = JSON.stringify([match[2], cell]);
      if (grid.has(key)) throw new Error('Duplicate comparison cell');
      grid.set(key, pin.unit === 'K' ? value - 273.15 : value);
    }
    if (grid.size !== plan.months.length * weights.length) throw new Error('Incomplete comparison grid');
    return grid;
  };
  if (!plan.months.length || new Set(plan.months).size !== plan.months.length) throw new Error('Invalid comparison months');
  const a = select(scenario, plan.scenario);
  const b = select(baseline, plan.baseline);
  let sum = 0, denominator = 0;
  for (const month of plan.months) for (const [cell, weight] of weights) {
    const key = JSON.stringify([month, cell]);
    sum += weight * (a.get(key) - b.get(key));
    denominator += weight;
  }
  return { planSha256: hash(plan), scenarioSha256: hash(scenario), baselineSha256: hash(baseline),
    scenario: { ...plan.scenario }, baseline: { ...plan.baseline }, months: [...plan.months],
    cellsCompared: a.size, weightTotal: denominator, unit: 'degC', anomaly: sum / denominator };
}
