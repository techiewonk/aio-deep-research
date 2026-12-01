import { createHash } from 'node:crypto';
import { token, tick, index } from './strict-clock-export-fixture-guards.mjs';

function readExport({ bytes, sha256 }) {
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > 65536 ||
      createHash('sha256').update(bytes).digest('hex') !== sha256) throw new TypeError('Invalid export pin');
  const rows = index(JSON.parse(bytes), 256);
  for (const { inScope, effectiveDay, value } of rows.values()) {
    if (typeof inScope !== 'boolean' || !tick(effectiveDay) || !token(value)) throw new TypeError('Invalid export row');
  }
  return rows;
}

export function reconcileExports(left, right) {
  const before = readExport(left), after = readExport(right);
  const counts = { matched: 0, timing: 0, scope: 0, missing: 0, unexplained: 0 };
  const rows = [...new Set([...before.keys(), ...after.keys()])].map(id => {
    const a = before.get(id), b = after.get(id);
    const disposition = a?.inScope === false || b?.inScope === false ? 'scope' : !a || !b ? 'missing' :
      a.value !== b.value ? 'unexplained' : a.effectiveDay !== b.effectiveDay ? 'timing' : 'matched';
    counts[disposition]++;
    return { id, disposition, presentIn: a && b ? 'both' : a ? 'left' : 'right' };
  });
  return { pins: { left: left.sha256, right: right.sha256 }, rows, counts,
    totals: { left: before.size, right: after.size, union: rows.length } };
}
