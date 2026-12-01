import { createHash } from 'node:crypto';

const limit = 64 * 1024;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const value = JSON.parse(text, (_key, item, context) => {
    if (typeof item === 'number') {
      requireThat(count(item) && String(item) === context.source, 'Expected an exact nonnegative integer token.');
    }
    return item;
  });
  const scopes = [];
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"[\t\r\n ]*:|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      const keys = scopes.at(-1);
      requireThat(!keys.has(key), 'Duplicate JSON key.');
      keys.add(key);
    }
  }
  return value;
}

function totals(data) {
  const dimensions = ['measure', 'unit', 'population', 'grain', 'period'];
  requireThat(Array.isArray(data) && data.length === 2 && data.every(row =>
    shape(row, ['scope', 'cell']) && shape(row.scope, dimensions) && dimensions.every(key => id(row.scope[key])) &&
    (shape(row.cell, ['status', 'value']) && row.cell.status === 'public' && count(row.cell.value) ||
      shape(row.cell, ['status']) && row.cell.status === 'suppressed')), 'Invalid total cells.');
  const [left, right] = data;
  const mismatches = dimensions.filter(key => left.scope[key] !== right.scope[key]);
  const suppressed = data.flatMap(({ cell }, i) => cell.status === 'suppressed' ? [`/data/${i}/cell`] : []);
  const comparable = !suppressed.length && !mismatches.length;
  return { status: comparable ? 'comparable-as-recorded' : 'reconciliation-withheld', mismatches, suppressed,
    comparison: comparable ? { left: left.cell.value, right: right.cell.value, difference: left.cell.value - right.cell.value } : null };
}

function registry(records, base) {
  requireThat(Array.isArray(records) && records.length <= 64, 'Invalid registry rows.');
  const seen = new Set();
  return records.map((row, i) => {
    requireThat(shape(row, ['id', 'stats']) && id(row.id) && !seen.has(row.id) &&
      (shape(row.stats, []) || shape(row.stats, ['visits']) && (row.stats.visits === null || count(row.stats.visits))), 'Invalid or duplicate registry row.');
    seen.add(row.id);
    const raw = `${base}/${i}/stats`;
    const locator = `${raw}/visits`;
    return { id: row.id, ...(Object.hasOwn(row.stats, 'visits')
      ? { state: row.stats.visits === null ? 'null' : row.stats.visits === 0 ? 'observed-zero' : 'observed', locator, value: row.stats.visits }
      : { state: 'omitted', locator: null, parentLocator: raw, expectedLocator: locator }) };
  });
}

function changes(data) {
  requireThat(shape(data, ['before', 'after']), 'Expected two registry snapshots.');
  const { before, after } = data;
  requireThat([before, after].every(row => shape(row, ['retrievedOn', 'coverage', 'records']) && date(row.retrievedOn)) &&
    before.coverage === 'complete' && after.coverage === 'partial' && before.retrievedOn < after.retrievedOn,
  'Expected a complete snapshot followed by a partial snapshot.');
  const previous = registry(before.records, '/data/before/records');
  const current = new Map(registry(after.records, '/data/after/records').map(row => [row.id, row]));
  const verified = [], unresolved = [];
  for (const old of previous) {
    const now = current.get(old.id);
    if (!now) unresolved.push({ id: old.id, state: 'not-in-captured-page', before: old, after: null });
    else if (count(old.value) && count(now.value) && old.value !== now.value) {
      verified.push({ id: old.id, field: 'visits', before: old, after: now });
    } else if (!count(old.value) || !count(now.value)) {
      unresolved.push({ id: old.id, state: 'field-not-comparable', before: old, after: now });
    }
  }
  return { beforeRetrievedOn: before.retrievedOn, afterRetrievedOn: after.retrievedOn,
    afterCoverage: after.coverage, verified, unresolved };
}

function metrics(data) {
  requireThat(shape(data, ['sourceId', 'record']) && id(data.sourceId) &&
    shape(data.record, ['popularityRank', 'modeledUses', 'model']) && count(data.record.popularityRank) && data.record.popularityRank > 0 &&
    count(data.record.modeledUses) && id(data.record.model), 'Invalid cached metric record.');
  return { sourceId: data.sourceId, fields: [
    { field: 'popularityRank', kind: 'observed', value: data.record.popularityRank, locator: '/data/record/popularityRank' },
    { field: 'modeledUses', kind: 'modeled', value: data.record.modeledUses, locator: '/data/record/modeledUses',
      method: data.record.model, methodLocator: '/data/record/model' },
  ] };
}

function attempts(data) {
  requireThat(Array.isArray(data) && data.length <= 64, 'Invalid registry attempts.');
  return { attempts: data.map((attempt, i) => {
    requireThat(shape(attempt, ['retrievedOn', 'status', 'records']) && date(attempt.retrievedOn) &&
      Array.isArray(attempt.records), 'Invalid attempt.');
    const { retrievedOn, status, records } = attempt;
    const locator = `/data/${i}`;
    if (status !== 'matched') {
      requireThat(['no-match', 'failed', 'partial'].includes(status) && records.length === 0, 'Invalid non-match evidence.');
      return { retrievedOn, status, locator, observation: null };
    }
    requireThat(records.length === 1 && shape(records[0], ['id', 'asOf', 'visits']) && id(records[0].id) &&
      date(records[0].asOf) && records[0].asOf <= retrievedOn && count(records[0].visits), 'Invalid matched record.');
    const { id: recordId, asOf, visits } = records[0];
    return { retrievedOn, status, locator, observation: { recordId, asOf, dateLocator: `${locator}/records/0/asOf`,
      kind: 'observed', state: visits === 0 ? 'observed-zero' : 'observed', value: visits, locator: `${locator}/records/0/visits` } };
  }) };
}

try {
  const [pin] = process.argv.slice(2);
  requireThat(process.argv.length === 3 && !process.stdin.isTTY && /^[0-9a-f]{64}$/.test(pin ?? ''),
    'Pass a retained SHA-256 pin and pipe in one local JSON fixture.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Fixture exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const inputSha256 = createHash('sha256').update(bytes).digest('hex');
  requireThat(inputSha256 === pin, 'Fixture digest does not match the retained pin.');
  const request = parse(bytes);
  const modes = new Map([
    ['totals', totals], ['registry', data => ({ records: registry(data, '/data') })],
    ['changes', changes], ['metrics', metrics], ['attempts', attempts],
  ]);
  requireThat(shape(request, ['schemaVersion', 'kind', 'data']) && request.schemaVersion === 1 && modes.has(request.kind), 'Invalid fixture envelope.');
  const result = modes.get(request.kind)(request.data);
  console.log(JSON.stringify({ schemaVersion: 1, kind: request.kind, inputSha256, ...result }));
  if (result.status === 'reconciliation-withheld') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON fixture.' : error.message);
  process.exitCode = 1;
}
