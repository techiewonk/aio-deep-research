import { jsonDigest as hash, sha256 } from './fixture-digests.mjs';
import { group, token, unique } from './fixture-tokens.mjs';
import { parseToyCsv } from './check-toy-csv-lock.mjs';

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
