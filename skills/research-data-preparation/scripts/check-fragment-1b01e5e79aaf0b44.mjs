import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const hash = value => sha256(JSON.stringify(value));
const token = /^[A-Za-z0-9_-]{1,64}$/;
const csvRules = 'toy-csv-v1:ascii,comma,unquoted,ordered,lf-or-crlf';

// Intentionally narrow. No quoting, trimming, type coercion, or sorting.
export function parseToyCsv(text) {
  if (typeof text !== 'string' || text.length > 64 * 1024) throw new Error('Unsupported CSV input');
  const normalized = text.replaceAll('\r\n', '\n');
  const lines = normalized.replace(/\n$/, '').split('\n');
  const [columns, ...rows] = lines.map(line => line.split(','));
  if (!columns.every(value => token.test(value)) || new Set(columns).size !== columns.length || !rows.length ||
      rows.some(row => row.length !== columns.length || row.some(value => value !== '' && !token.test(value)))) {
    throw new Error('CSV violates toy-csv-v1');
  }
  return { columns, rows };
}

export function lockToyCsv(text) {
  return { rules: csvRules, rawSha256: sha256(text), logicalSha256: hash([csvRules, parseToyCsv(text)]) };
}

export function verifyToyCsvLock(lock, text) {
  const observed = lockToyCsv(text);
  const reusable = lock?.rules === observed.rules && lock.logicalSha256 === observed.logicalSha256;
  return { reusable, status: reusable ? 'reusable' : 're-lock-required', observed };
}

function group(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[field];
    if (typeof key !== 'string' || !token.test(key)) throw new Error(`Invalid ${field} key`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
}

function unique(rows, field) {
  const groups = group(rows, field);
  if ([...groups.values()].some(matches => matches.length > 1)) throw new Error(`Duplicate ${field} key`);
  return new Map([...groups].map(([key, [row]]) => [key, row]));
}

export function joinToyTables(observations, stations, zoneCsv) {
  const { columns, rows } = parseToyCsv(zoneCsv);
  if (columns.join(',') !== 'zone,label' || rows.some(([, label]) => !label)) throw new Error('Invalid zone schema');
  unique(observations, 'observation');
  const zones = rows.map(([zone, label]) => ({ zone, label }));
  const output = [];
  const worklists = [];

  function leftJoin(left, right, key, enrich) {
    const l = group(left.filter(row => row[key] !== null), key);
    const r = group(right, key);
    const groups = [...new Set([...l.keys(), ...r.keys()])].map((value, index) => ({
      id: `group-${index + 1}`, left: l.get(value)?.length ?? 0, right: r.get(value)?.length ?? 0,
    }));
    // A missing key produced by stage one stays unmatched in stage two.
    const missing = left.filter(row => row[key] === null).length;
    if (missing) groups.push({ id: 'missing', left: missing, right: 0 });
    if (groups.some(row => row.left > 1 && row.right > 1)) throw new Error(`Undeclared many-to-many: ${key}`);
    if (groups.some(row => row.right > 1)) throw new Error(`Expected many-to-one: ${key}`);
    let matchedLeft = 0;
    const result = left.map(row => {
      const match = r.get(row[key])?.[0];
      if (match) matchedLeft++;
      return enrich(row, match);
    });
    worklists.push({ kind: 'join-grain-worklist', schemaVersion: 1, join: 'left', cardinality: 'many-to-one',
      leftSha256: hash(left), rightSha256: hash(right), outputSha256: hash(result),
      leftRows: left.length, rightRows: right.length, outputRows: result.length, groups });
    return { result, counts: { matchedLeft, unmatchedLeft: left.length - matchedLeft,
      unmatchedRight: groups.filter(row => !row.left).reduce((sum, row) => sum + row.right, 0) } };
  }

  for (const { station, zone } of stations) {
    if (typeof station !== 'string' || typeof zone !== 'string' || !token.test(station) || !token.test(zone)) throw new Error('Invalid station sheet');
  }
  if (observations.some(row => typeof row.station !== 'string' || !token.test(row.station))) throw new Error('Invalid observation sheet');
  const byStation = leftJoin(observations, stations, 'station', (row, match) => ({ ...row, zone: match?.zone ?? null }));
  const byZone = leftJoin(byStation.result, zones, 'zone', (row, match) => ({ ...row, label: match?.label ?? '' }));
  output.push('observation,station,zone,label', ...byZone.result.map(row => [row.observation, row.station, row.zone, row.label].join(',')));
  const csv = output.join('\n') + '\n';
  const { rows: exported } = parseToyCsv(csv);
  const matched = exported.filter(([, , , label]) => label !== '').length;
  return { csv, worklists, receipt: { stations: byStation.counts, zones: byZone.counts,
    export: { rows: exported.length, matched, unmatched: exported.length - matched, sha256: sha256(csv) } } };
}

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

export function sampleMatrixReceipt({ study, samples, platforms, matrix }) {
  const isToken = value => typeof value === 'string' && token.test(value);
  if (![study?.id, study?.revision].every(isToken) || platforms.some(row => !isToken(row.release))) {
    throw new Error('Missing study or platform revision pin');
  }
  const sampleById = unique(samples, 'sample');
  const platformById = unique(platforms, 'platform');
  unique(matrix, 'sample');
  const seen = new Set();
  const linked = [], issues = [];
  matrix.forEach((row, index) => {
    const sample = sampleById.get(row.sample);
    if (!sample) {
      issues.push({ kind: 'orphan-matrix-row', sample: row.sample, index });
      return;
    }
    seen.add(row.sample);
    const platform = platformById.get(sample.platform);
    if (sample.study !== study.id || sample.studyRevision !== study.revision) {
      issues.push({ kind: 'study-revision-mismatch', sample: row.sample, expected: study.revision, actual: sample.studyRevision });
    } else if (!platform || row.platform !== sample.platform) {
      issues.push({ kind: 'platform-link-mismatch', sample: row.sample, expected: sample.platform, actual: row.platform });
    } else if (row.release !== platform.release || sample.release !== platform.release) {
      issues.push({ kind: 'platform-release-mismatch', sample: row.sample, expected: platform.release,
        matrixRelease: row.release, sampleRelease: sample.release });
    } else {
      linked.push({ sample: row.sample, index, platform: platform.platform, release: platform.release });
    }
  });
  for (const sample of samples) if (!seen.has(sample.sample)) issues.push({ kind: 'sample-without-matrix-row', sample: sample.sample });
  return { inputs: { studySha256: hash(study), samplesSha256: hash(samples), platformsSha256: hash(platforms), matrixSha256: hash(matrix) },
    counts: { matrix: matrix.length, samples: samples.length, linked: linked.length, flaggedRows: matrix.length - linked.length, missingRows: samples.length - seen.size },
    linked, issues };
}
