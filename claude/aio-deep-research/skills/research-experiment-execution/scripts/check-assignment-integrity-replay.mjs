import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';

const pins = {
  plan: '8b56deef9490440d019330e4549d1a57bd5f684fa6df8e2fc861575ebe8913c3',
  eligibility: 'dbaad1c397476dd7b16d22d4c582946fed05e7130fd51e92afd1d4c90e4e45e4',
  assignment: 'fa414f136c37917d6f459c5961f415f712015fd694c037396536f63feead4d45',
  'ratio-assignment': 'd24ec17073d53dce1b54a8f8168858d0687447f06b1ba0ec2065ea17d2428626',
  events: '401ec84e03a8ddfa09d4f0b2970c05ee6981e5d4c7d2e64ea36d01df45c23dc4',
  'cross-events': '451a597db2b4bb892f9e503272ca1018858a490c0e49ac9d992fe2cc5c125cc6',
  metric: '8caa097dbe37380df77f72c40d7a467b6a04733d1364df24bc738c09a4a05de4',
  'stale-definition': '54de2e676a5f4e177bb747259a08507ce4de43d95945c86b724a82f4488a79bb',
};
const cases = {
  clean: ['assignment', 'events', 'metric'],
  'ratio-mismatch': ['ratio-assignment', 'events', 'metric'],
  'cross-arm-exposure': ['assignment', 'cross-events', 'metric'],
  'stale-metric': ['assignment', 'events', 'stale-definition'],
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const shape = (value, fields) => check(value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field)), 'Unexpected record fields.');
const list = value => Array.isArray(value) && value.length <= 16;
const unit = value => typeof value === 'string' && /^u[0-9]{2}$/.test(value);
const revision = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);

function bundledRecords() {
  const fd = openSync(new URL('../assets/assignment-integrity-replay.md', import.meta.url), 'r');
  const bytes = Buffer.alloc(8193);
  let count = 0;
  try {
    check(fstatSync(fd).isFile(), 'Expected regular bundled asset.');
    for (let n; count < bytes.length && (n = readSync(fd, bytes, count, bytes.length - count)) > 0;) count += n;
  } finally {
    closeSync(fd);
  }
  check(count < bytes.length, 'Oversized bundled asset.');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, count));
  const records = new Map();
  for (const [, key, raw] of text.matchAll(/^```replay-([a-z-]+)\r?\n([^\r\n]+)\r?\n```\r?$/gm)) {
    check(Object.hasOwn(pins, key) && !records.has(key), 'Unexpected or duplicate fixture block.');
    check(sha(raw) === pins[key], `Fixture pin mismatch: ${key}.`);
    const value = JSON.parse(raw);
    check(JSON.stringify(value) === raw, 'Expected canonical compact JSON without duplicate keys.');
    records.set(key, value);
  }
  check(records.size === Object.keys(pins).length, 'Missing fixture block.');
  return records;
}

function unitSet(values) {
  check(list(values) && values.every(unit) && new Set(values).size === values.length, 'Invalid or duplicate unit.');
  return new Set(values);
}

function armMap(rows, allowed) {
  check(list(rows), 'Invalid arm rows.');
  const result = new Map();
  for (const row of rows) {
    check(Array.isArray(row) && row.length === 2 && allowed.has(row[0]) && !result.has(row[0]) &&
      ['C', 'T'].includes(row[1]), 'Unknown unit, duplicate row or invalid arm.');
    result.set(...row);
  }
  return result;
}

function wilson(count, size) {
  const rate = count / size;
  const z = 1.959963984540054;
  const a = z * z / size;
  const center = (rate + a / 2) / (1 + a);
  const radius = z * Math.sqrt((rate * (1 - rate) + a / 4) / size) / (1 + a);
  return { assigned: size, conversions: count, rate, interval95: [Math.max(0, center - radius), Math.min(1, center + radius)] };
}

function replay(name, records) {
  const selected = ['plan', 'eligibility', ...cases[name]];
  const [plan, eligibility, assignment, events, metric] = selected.map(key => records.get(key));
  shape(plan, ['schemaVersion', 'protocolRevision', 'allocation', 'eligibilityRevision', 'assignmentRevision', 'eventRevision', 'metricRevision', 'window']);
  shape(eligibility, ['revision', 'eligible', 'excluded']);
  shape(assignment, ['revision', 'eligibilityRevision', 'rows']);
  shape(events, ['revision', 'assignmentRevision', 'window', 'exposures', 'conversions']);
  shape(metric, ['revision', 'eventRevision', 'unit', 'event', 'aggregation', 'window']);
  const revisions = Object.fromEntries(['protocolRevision', 'eligibilityRevision', 'assignmentRevision', 'eventRevision', 'metricRevision', 'window']
    .map(key => [key, plan[key]]));
  check(plan.schemaVersion === 1 && Object.values(revisions).every(revision) && revision(metric.revision) &&
    Array.isArray(plan.allocation) && plan.allocation.length === 2 && plan.allocation.every(size => size === 4), 'Invalid replay plan or revision.');
  check(eligibility.revision === plan.eligibilityRevision && assignment.eligibilityRevision === eligibility.revision &&
    assignment.revision === plan.assignmentRevision && events.assignmentRevision === assignment.revision &&
    events.revision === plan.eventRevision && events.window === plan.window, 'Eligibility, assignment or event revision mismatch.');
  check(metric.unit === 'assigned-unit' && metric.event === 'conversion' && metric.aggregation === 'any', 'Unsupported conversion definition.');

  const eligible = unitSet(eligibility.eligible);
  const excluded = unitSet(eligibility.excluded);
  check(![...excluded].some(id => eligible.has(id)) && eligible.size === 8, 'Invalid eligible roster.');
  const assigned = armMap(assignment.rows, eligible);
  check(assigned.size === eligible.size, 'Eligible unit missing assignment.');
  const exposure = armMap(events.exposures, assigned);
  const conversions = unitSet(events.conversions);
  check([...conversions].every(id => assigned.has(id)), 'Conversion is outside the assigned roster.');

  const sizes = { C: 0, T: 0 };
  for (const arm of assigned.values()) sizes[arm]++;
  const blockers = [];
  if (sizes.C !== plan.allocation[0] || sizes.T !== plan.allocation[1]) blockers.push('sample-ratio-mismatch');
  if ([...exposure].some(([id, arm]) => assigned.get(id) !== arm)) blockers.push('cross-arm-exposure');
  if (metric.revision !== plan.metricRevision || metric.eventRevision !== events.revision || metric.window !== events.window) {
    blockers.push('stale-metric-definition');
  }
  const receipt = { schemaVersion: 1, case: name, revisions, observedMetricRevision: metric.revision,
    inputSha256: Object.fromEntries(selected.map(key => [key, pins[key]])), assignedCounts: sizes, blockers };
  if (blockers.length) return { ...receipt, status: 'blocked' };

  const counts = { C: 0, T: 0 };
  for (const id of conversions) counts[assigned.get(id)]++;
  const control = wilson(counts.C, sizes.C);
  const treatment = wilson(counts.T, sizes.T);
  const effect = treatment.rate - control.rate;
  return { ...receipt, status: 'completed', result: { control, treatment,
    riskDifference: { estimate: effect, method: 'newcombe-wilson', interval95: [
      effect - Math.hypot(treatment.rate - treatment.interval95[0], control.interval95[1] - control.rate),
      effect + Math.hypot(treatment.interval95[1] - treatment.rate, control.rate - control.interval95[0]),
    ] } } };
}

try {
  const [name, ...extra] = process.argv.slice(2);
  check(Object.hasOwn(cases, name) && !extra.length, `Select one case: ${Object.keys(cases).join(', ')}.`);
  const receipt = replay(name, bundledRecords());
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
