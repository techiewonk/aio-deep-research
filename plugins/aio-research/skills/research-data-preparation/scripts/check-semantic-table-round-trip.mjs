import { day } from './fixture-iso-day.mjs';

function tagged(value, schema) {
  return typeof value === 'string' && Object.hasOwn(schema.missing, value);
}

export function compareObserved(a, b, schema) {
  if ([a, b].some(value => tagged(value, schema) || !Number.isFinite(value))) throw new Error('Comparison requires observed numbers');
  return a - b;
}

export function semanticExport(rows, schema, requestedWeight) {
  if (!['sampling', 'frequency'].includes(schema.weightType) || requestedWeight !== schema.weightType) throw new Error('Weight type mismatch');
  const origin = day(schema.dateOrigin);
  const accepted = [], rejected = [];
  for (const { id, date, value, category, weight } of rows) {
    let dateOffset;
    try { dateOffset = (day(date) - origin) / 86400000; }
    catch { rejected.push({ id, reason: 'invalid-date', raw: date }); continue; }
    if ((!Number.isFinite(value) && !tagged(value, schema)) || !Object.hasOwn(schema.categories, category) ||
        !Number.isFinite(weight) || weight <= 0 || (schema.weightType === 'frequency' && !Number.isSafeInteger(weight))) throw new Error('Invalid semantic value');
    accepted.push({ id, dateOffset, value, category, weight });
  }
  return JSON.stringify({ schema, accepted, rejected });
}

export function reopenSemantic(bytes) {
  const { schema, accepted, rejected } = JSON.parse(bytes);
  const origin = day(schema.dateOrigin);
  return { schema, rejected, rows: accepted.map(({ dateOffset, ...row }) => ({ ...row,
    date: new Date(origin + dateOffset * 86400000).toISOString().slice(0, 10) })) };
}
