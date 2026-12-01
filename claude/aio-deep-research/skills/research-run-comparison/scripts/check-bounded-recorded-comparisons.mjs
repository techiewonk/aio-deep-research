// Pure receipt adapters for already recorded, bounded version-1 inputs.
const label = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(x);
const quantity = x => Number.isFinite(x) && Math.abs(x) <= 1e12;
const natural = x => Number.isSafeInteger(x) && x >= 0;
const digest = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const bounded = (x, max = 128) => Array.isArray(x) && x.length > 0 && x.length <= max;
function requireRecord(ok, field) {
  if (!ok) throw new TypeError(`Invalid ${field}`);
}
function index(rows, name, max) {
  requireRecord(bounded(rows, max), name);
  const map = new Map();
  for (const row of rows) {
    requireRecord(label(row?.id) && !map.has(row.id), `${name} identity`);
    map.set(row.id, row);
  }
  return map;
}
const noDelta = (provenance, reasons) => ({ ...provenance, status: 'incomparable', reasons });
const metricMatches = (a, b) => a?.id === b.id && a.revision === b.revision && a.unit === b.unit && a.role === b.role;

export function matchedLedger(plan, runs, receipts) {
  requireRecord(plan?.schemaVersion === 1 && label(plan.family) && natural(plan.step) && label(plan.axis) &&
    label(plan.evaluationRevision) && label(plan.metric?.id) && label(plan.metric.revision) && label(plan.metric.unit) &&
    ['proxy', 'downstream'].includes(plan.metric.role) && plan.uncertainty === 'none', 'ledger plan (descriptive only)');
  const groups = index(plan.groups, 'contrast groups', 32);
  const registry = runs?.length === 0 && Array.isArray(runs) ? new Map() : index(runs, 'run registry', 1024);
  for (const run of registry.values()) requireRecord(label(run.arm) && natural(run.seed), 'run registry metadata');
  requireRecord(Array.isArray(receipts) && receipts.length <= 1024, 'pair receipts');
  const key = (base, candidate) => `${base}/${candidate}`;
  const byPair = new Map();
  for (const receipt of receipts) {
    requireRecord(receipt?.schemaVersion === 1 && label(receipt.baselineId) && label(receipt.candidateId) && digest(receipt.inputSha256), 'pair receipt');
    const id = key(receipt.baselineId, receipt.candidateId);
    requireRecord(!byPair.has(id), 'duplicate pair receipt');
    byPair.set(id, receipt);
  }
  const contrasts = [];
  const plannedKeys = new Set();
  for (const group of groups.values()) {
    requireRecord(group.id !== 'baseline' && bounded(group.pairs, 32), 'group pair plan');
    const seeds = new Set();
    const pairs = [];
    for (const pair of group.pairs) {
      requireRecord(natural(pair?.seed) && !seeds.has(pair.seed) && label(pair.baselineId) && label(pair.candidateId) &&
        pair.baselineId !== pair.candidateId, 'planned pair');
      seeds.add(pair.seed);
      const id = key(pair.baselineId, pair.candidateId);
      requireRecord(!plannedKeys.has(id), 'repeated planned pair');
      plannedKeys.add(id);
      const row = { seed: pair.seed, baselineId: pair.baselineId, candidateId: pair.candidateId };
      const base = registry.get(pair.baselineId);
      const candidate = registry.get(pair.candidateId);
      const receipt = byPair.get(id);
      const reasons = [];
      if (!base) reasons.push('missing-baseline');
      if (!candidate) reasons.push('missing-candidate');
      if (base && (base.arm !== 'baseline' || base.seed !== pair.seed)) reasons.push('baseline-registry-mismatch');
      if (candidate && (candidate.arm !== group.id || candidate.seed !== pair.seed)) reasons.push('candidate-registry-mismatch');
      if (!reasons.length) {
        if (!receipt) reasons.push('missing-pair-receipt');
        else if (receipt.status !== 'comparable' || !['not-checked', 'declared-single-factor'].includes(receipt.factors?.status) ||
            receipt.step !== plan.step || receipt.axis !== plan.axis || receipt.evaluationRevision !== plan.evaluationRevision ||
            !metricMatches(receipt.metric, plan.metric) || !quantity(receipt.baselineValue) || !quantity(receipt.candidateValue) ||
            receipt.delta !== receipt.candidateValue - receipt.baselineValue) reasons.push('pair-receipt-mismatch');
      }
      pairs.push(reasons.length ? noDelta(row, reasons) : { ...row, status: 'comparable', delta: receipt.delta, inputSha256: receipt.inputSha256 });
    }
    const comparable = pairs.filter(row => row.status === 'comparable').length;
    contrasts.push({ id: group.id, coverage: { comparable, planned: pairs.length }, complete: comparable === pairs.length, pairs });
  }
  const { step, axis, evaluationRevision, metric: { id, revision, unit, role } } = plan;
  const comparison = { step, axis, evaluationRevision, metric: { id, revision, unit, role } };
  return { schemaVersion: 1, family: plan.family, comparison, contrasts, unusedReceipts: [...byPair.keys()].filter(id => !plannedKeys.has(id)),
    figureHandoff: { family: plan.family, metricRole: role, scope: 'Descriptive matched pairs only; no inference or multiplicity adjustment.',
      contrasts: contrasts.map(group => ({ id: group.id, coverage: { ...group.coverage }, complete: group.complete,
        excluded: group.pairs.filter(row => row.status !== 'comparable').map(row => ({ ...row, reasons: [...row.reasons] })) })) } };
}

function versions(a, b) {
  requireRecord(label(a?.version) && label(b?.version) && a.version !== b.version, 'distinct input versions');
  return { baselineVersion: a.version, candidateVersion: b.version };
}

export function trajectoryReceipt(a, b) {
  const provenance = versions(a, b);
  function read(record) {
    const { frames, timeUnit, frameUnit, valueUnit, window } = record;
    requireRecord(bounded(frames, 512) && [timeUnit, frameUnit, valueUnit].every(label) &&
      quantity(window?.start) && quantity(window.end) && window.start < window.end, 'trajectory metadata');
    let previous = { frame: -1, time: -Infinity };
    const points = frames.map(row => {
      requireRecord(natural(row?.frame) && row.frame > previous.frame && quantity(row.time) && row.time > previous.time && quantity(row.value), 'ordered trajectory frames');
      previous = row;
      return { frame: row.frame, time: row.time, value: row.value };
    });
    const selected = points.filter(row => row.time >= window.start && row.time <= window.end);
    return { timeUnit, frameUnit, valueUnit, window: { start: window.start, end: window.end }, points, selected };
  }
  const left = read(a), right = read(b);
  const keep = ({ timeUnit, frameUnit, valueUnit, window, points }) => ({ timeUnit, frameUnit, valueUnit, window,
    timing: points.map(({ frame, time }) => ({ frame, time })) });
  const report = { ...provenance, baseline: keep(left), candidate: keep(right) };
  const reasons = [];
  if (left.timeUnit !== right.timeUnit || left.frameUnit !== right.frameUnit || left.valueUnit !== right.valueUnit) reasons.push('trajectory-unit-mismatch');
  if (left.window.start !== right.window.start || left.window.end !== right.window.end) reasons.push('window-mismatch');
  if ([left, right].some(row => row.selected[0]?.time !== row.window.start || row.selected.at(-1)?.time !== row.window.end)) reasons.push('window-endpoint-not-recorded');
  if (!reasons.length && (left.selected.length !== right.selected.length || left.selected.some((row, i) => row.time !== right.selected[i].time))) reasons.push('sampling-grid-mismatch');
  return reasons.length ? noDelta(report, reasons) : { ...report, status: 'comparable', method: 'recorded-window-endpoint',
    delta: right.selected.at(-1).value - left.selected.at(-1).value };
}

export function crystalReceipt(a, b) {
  const provenance = versions(a, b);
  const reasons = [];
  for (const [name, record] of [['baseline', a], ['candidate', b]]) {
    requireRecord(label(record.energyReference) && typeof record.lengthUnit === 'string' && typeof record.angleUnit === 'string', 'crystal metadata');
    if (record.lengthUnit === 'deg' && record.angleUnit === 'angstrom') reasons.push(`${name}-lattice-units-swapped`);
    else if (record.lengthUnit !== 'angstrom' || record.angleUnit !== 'deg') reasons.push(`${name}-lattice-unit-mismatch`);
  }
  if (a.energyReference !== b.energyReference) reasons.push('energy-reference-mismatch');
  return reasons.length ? noDelta(provenance, reasons) : { ...provenance, status: 'metadata-aligned', scope: 'No phase calculation performed.' };
}

export function energyReceipt(a, b, assumptions) {
  const provenance = versions(a, b);
  requireRecord(label(assumptions?.version) && quantity(assumptions.costPerGridKWh) && assumptions.costPerGridKWh >= 0, 'cost assumptions');
  const cost = { version: assumptions.version, basis: 'fictional-credit-per-grid-kWh', costPerGridKWh: assumptions.costPerGridKWh };
  const report = { ...provenance, cost };
  const reasons = [];
  const fields = ['demand', 'generation', 'grid', 'charge', 'discharge', 'storageEnd'];
  for (const [name, record, expected] of [['baseline', a, 'base'], ['candidate', b, 'low-generation']]) {
    requireRecord(label(record.basis) && bounded(record.hours, 168) && natural(record.initialStorage) && quantity(record.initialStorage), 'scenario metadata');
    if (record.scenario !== expected || record.costVersion !== cost.version) reasons.push(`${name}-assumption-mismatch`);
    for (const field of fields) if (record.units?.[field] !== 'kWh') reasons.push(`${name}-${field}-unit-mismatch`);
    let previousHour;
    for (const row of record.hours) {
      requireRecord(natural(row?.hour) && (previousHour === undefined || row.hour === previousHour + 1) &&
        fields.every(field => quantity(row[field]) && natural(row[field])), 'hourly integer energy record');
      previousHour = row.hour;
    }
  }
  if (a.basis !== b.basis || a.initialStorage !== b.initialStorage || a.hours.length !== b.hours.length ||
      a.hours.some((row, i) => row.hour !== b.hours[i].hour || row.demand !== b.hours[i].demand)) reasons.push('scenario-basis-mismatch');
  if (reasons.length) return noDelta(report, reasons);
  if (a.hours.some((row, i) => b.hours[i].generation > row.generation) || !a.hours.some((row, i) => b.hours[i].generation < row.generation)) {
    return noDelta(report, ['not-low-generation']);
  }
  function balance(record) {
    let storage = record.initialStorage;
    let gridKWh = 0;
    const hours = record.hours.map(row => {
      const supplyResidualKWh = row.generation + row.grid + row.discharge - row.demand - row.charge;
      const storageResidualKWh = storage + row.charge - row.discharge - row.storageEnd;
      storage = row.storageEnd;
      gridKWh += row.grid;
      return { hour: row.hour, supplyResidualKWh, storageResidualKWh };
    });
    return { scenario: record.scenario, hours, gridKWh };
  }
  const base = balance(a), low = balance(b);
  const balances = { ...report, balances: [base, low] };
  if (balances.balances.some(row => row.hours.some(hour => hour.supplyResidualKWh || hour.storageResidualKWh))) {
    return noDelta(balances, ['energy-balance-mismatch']);
  }
  return { ...balances, status: 'comparable', costDelta: (low.gridKWh - base.gridKWh) * cost.costPerGridKWh };
}

export function buildingReceipt(a, b, observed) {
  const provenance = versions(a, b);
  function measure(row, kind) {
    requireRecord(label(row?.version) && label(row.weather) && label(row.period) && row.kind === kind &&
      row.energyUnit === 'kWh' && row.areaUnit === 'm2' && quantity(row.energy) && row.energy >= 0 && quantity(row.grossArea) && row.grossArea > 0,
      'building performance record');
    const intensity = row.energy / row.grossArea;
    requireRecord(Number.isFinite(intensity), 'building intensity');
    return { version: row.version, kind, weather: row.weather, period: row.period, intensity };
  }
  const baseline = measure(a, 'prediction'), candidate = measure(b, 'prediction');
  const measuredBaseline = measure(observed, 'observation');
  const report = { ...provenance, predictions: [baseline, candidate], measuredBaseline, unit: 'kWh/m2',
    observationScope: 'Context only; no prediction-versus-observation delta.' };
  const reasons = [];
  if (a.weather !== b.weather) reasons.push('weather-mismatch');
  if (a.period !== b.period) reasons.push('period-mismatch');
  return reasons.length ? noDelta(report, reasons) : { ...report, status: 'comparable', delta: candidate.intensity - baseline.intensity };
}
