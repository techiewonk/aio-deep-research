import { joinToyTables } from './check-keyed-workbook-csv-joins.mjs';
import { parseToyCsv } from './check-toy-csv-lock.mjs';
import { jsonDigest as digest, sha256 } from './fixture-digests.mjs';

const unique = values => new Set(values).size === values.length;

export function codebook({ observations, rooms, factorsCsv, descriptions }) {
  if (!unique(observations.map(row => row.observation))) throw new Error('Duplicate observation');
  if (observations.some(({ minutes, code, eligible }) => (minutes !== null && !Number.isSafeInteger(minutes)) ||
      (code !== null && !Number.isSafeInteger(code)) || typeof eligible !== 'boolean')) throw new Error('Invalid observation fields');
  if (parseToyCsv(factorsCsv).rows.some(([, factor]) => !/^\d+$/.test(factor) || !Number.isSafeInteger(Number(factor)))) {
    throw new Error('Invalid factor');
  }
  const retained = observations.filter(row => row.eligible);
  const excluded = observations.filter(row => !row.eligible).map(row => ({ id: row.observation, reason: 'not-eligible' }));
  const join = joinToyTables(retained, rooms, factorsCsv);
  const byId = new Map(retained.map(row => [row.observation, row]));
  const rows = parseToyCsv(join.csv).rows.map(([id, , , factor]) => {
    const { minutes, code } = byId.get(id);
    const multiplier = factor === '' ? null : Number(factor);
    const adjusted = multiplier === null || minutes === null ? null : minutes * multiplier;
    if (adjusted !== null && !Number.isSafeInteger(adjusted)) throw new Error('Unsafe derived value');
    return { id, minutes, code, factor: multiplier, adjusted };
  });
  const output = JSON.stringify(rows);
  const outputSha256 = sha256(output);
  const sources = { observations: digest(observations), rooms: digest(rooms), factors: sha256(factorsCsv), descriptions: digest(descriptions) };
  const fields = [
    ['id', ['observations#/observation']], ['minutes', ['observations#/minutes']],
    ['code', ['observations#/code', 'descriptions#/']],
    ['factor', ['observations#/station', 'rooms#/station', 'rooms#/zone', 'factors#/zone', 'factors#/label']],
    ['adjusted', ['observations#/minutes', 'field:factor']],
  ].map(([name, locators]) => {
    const unresolved = name === 'code' ? [...new Set(rows.map(row => row.code))]
      .filter(code => code !== null && !Object.hasOwn(descriptions, code)).sort((a, b) => a - b) : [];
    const entry = { id: `toy-lesson:${name}`, name, locators, outputSha256,
      missing: rows.filter(row => row[name] === null).length, unresolved,
      ...(name === 'code' && { descriptions }),
      ...(name === 'adjusted' && { expression: 'minutes * factor; null if either operand is null' }) };
    return { ...entry, fieldSha256: digest(entry) };
  });
  const joins = join.worklists.map((worklist, i) => {
    const counts = join.receipt[i === 0 ? 'stations' : 'zones'];
    return { worklist, ...counts, matchRate: worklist.leftRows ? counts.matchedLeft / worklist.leftRows : null };
  });
  const receipt = { sources, outputSha256, filters: [{ field: 'eligible', inputRows: observations.length,
    outputRows: retained.length, excluded }], joins, joinedExportSha256: join.receipt.export.sha256 };
  return { output, receipt, json: JSON.stringify({ receipt, fields }), jsonl: fields.map(row => JSON.stringify(row)).join('\n') + '\n' };
}
