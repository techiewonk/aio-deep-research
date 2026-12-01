import { record, id, list, counts } from './synthetic-integrity-fixture-guards.mjs';

export function auditArchive(rows, destination, tree) {
  list(rows);
  const types = new Set(list(destination.types));
  const fields = new Set(list(destination.fields));
  const frequency = counts(rows.filter(row => id(row?.id)).map(row => row.id));
  const issues = [], converted = [], unsupported = [], lost = [];
  for (const [index, row] of rows.entries()) {
    const duplicate = frequency.get(row?.id) > 1;
    const keys = record(row?.metadata) ? Object.keys(row.metadata).sort() : null;
    const malformed = !record(row) || !id(row.id) || !id(row.type) || !keys || keys.length > 64;
    if (duplicate) issues.push({ index, id: row.id, reason: 'duplicate' });
    if (malformed) issues.push({ index, reason: 'malformed' });
    if (duplicate || malformed) continue;
    const supported = types.has(row.type);
    if (!supported) unsupported.push({ id: row.id, type: row.type });
    for (const field of keys) {
      if (!supported || !fields.has(field)) lost.push({ id: row.id, field });
    }
    if (supported) converted.push({ id: row.id, type: row.type,
      metadata: Object.fromEntries(keys.filter(field => fields.has(field)).map(field => [field, row.metadata[field]])) });
  }
  let treeCheck = { state: 'unknown' };
  if (tree !== undefined) {
    const tips = [];
    let visited = 0;
    const walk = (node, depth) => {
      if (++visited > 256 || depth > 16) throw new RangeError('Tree exceeds fixture bounds');
      if (id(node)) tips.push(node);
      else if (Array.isArray(node) && node.length >= 2) list(node).forEach(child => walk(child, depth + 1));
      else throw new TypeError('Invalid toy tree node');
    };
    walk(tree, 0);
    const included = new Set(converted.map(row => row.id));
    const missingTips = [...included].filter(value => !tips.includes(value));
    const unexpectedTips = [...new Set(tips)].filter(value => !included.has(value));
    const duplicateTips = [...counts(tips)].filter(([, n]) => n > 1).map(([key]) => key);
    treeCheck = { state: missingTips.length || unexpectedTips.length || duplicateTips.length ? 'failed' : 'verified',
      missingTips, unexpectedTips, duplicateTips };
  }
  return { converted, reconciledIds: converted.map(row => row.id), issues, unsupported, lost, treeCheck };
}
