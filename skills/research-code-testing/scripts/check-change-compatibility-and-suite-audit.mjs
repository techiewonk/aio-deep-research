import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { classifyFault } from './check-testing-rules-and-execution-receipts.mjs';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Exactly one token per toy file; never evaluate source text or edit the checkout.
const scripts = {
  'a.js': 'oldLabel();', 'b.js': 'oldLabel();', 'c.js': 'oldLabel();',
  'note.js': '"oldLabel";',
};
const approved = ['a.js', 'b.js', 'c.js'];
function classify(bytes) {
  if (/^(?:oldLabel|newLabel)\(\);$/.test(bytes)) return 'call';
  if (bytes === '"oldLabel";') return 'literal';
  throw new Error('outside fixture grammar');
}
export function renameReplay(edited) {
  if (new Set(edited).size !== edited.length || edited.some(file => !approved.includes(file))) {
    throw new Error('outside approved scope');
  }
  const preview = Object.entries(scripts).map(([file, before]) => {
    const disposition = approved.includes(file) ? 'proposed' : 'excluded-literal';
    const proposed = disposition === 'proposed' ? 'newLabel();' : before;
    return { file, disposition, before, proposed };
  });
  const after = Object.fromEntries(preview.map(row => [row.file,
    edited.includes(row.file) ? row.proposed : row.before]));
  const unresolved = [], excludedLiterals = [];
  for (const [file, bytes] of Object.entries(after)) {
    const kind = classify(bytes);
    if (kind === 'call' && bytes === 'oldLabel();') unresolved.push(file);
    if (kind === 'literal') excludedLiterals.push(file);
  }
  return { preview, beforeSha256: digest(scripts), afterSha256: digest(after), after,
    unresolved, excludedLiterals, disposition: unresolved.length ? 'blocked' : 'reconciled' };
}

export function readRecord(row, reader) {
  if (![1, 2].includes(row.version)) throw new Error('unsupported record version');
  if (reader === 1 && row.version !== 1) throw new Error('legacy reader cannot read v2');
  if (![1, 2].includes(reader)) throw new Error('unsupported reader');
  if (row.version === 2 && (typeof row.units !== 'string' || !row.units.trim())) {
    throw new Error('v2 requires units');
  }
  return { id: row.id, revision: row.revision, value: row.value, units: row.units ?? 'unknown',
    receipt: row.receipt, provenance: row.provenance };
}
export function checkRecordRoundTrip(records, { loseProvenance = false } = {}) {
  const canonical = records.map(row => readRecord(row, 2));
  const staged = canonical.map(row => ({ ...row, version: 2 }));
  staged.forEach(row => readRecord(row, 2));
  const restored = staged.map((row, i) => {
    const { version, units, ...fields } = row;
    const original = records[i];
    const base = { ...fields, version: original.version };
    if (Object.hasOwn(original, 'units')) base.units = units;
    if (loseProvenance && original.version === 1) delete base.provenance;
    return base;
  });
  const mismatches = restored.flatMap((row, i) => {
    const original = records[i];
    const fields = [...new Set([...Object.keys(original), ...Object.keys(row)])]
      .filter(key => Object.hasOwn(original, key) !== Object.hasOwn(row, key) ||
        !isDeepStrictEqual(original[key], row[key]));
    return fields.length ? [{ id: original.id, revision: original.revision, fields }] : [];
  });
  return { canonical, staged, restored, mismatches, release: mismatches.length ? 'blocked' : 'eligible-in-fixture' };
}

export function checkFilter(order, staleCache) {
  const records = [{ id: 'a', tag: 'stone' }, { id: 'b', tag: 'wood' }];
  // The only build control is that fixture records satisfy the input shape.
  const build = records.every(row => typeof row.id === 'string' && typeof row.tag === 'string') ? 'pass' : 'fail';
  const cache = new Map();
  const checks = order.map(tag => {
    const key = staleCache ? 'all-filters' : tag;
    if (!cache.has(key)) cache.set(key, records.filter(row => row.tag === tag).map(row => row.id));
    const observed = cache.get(key);
    const expected = tag === 'stone' ? ['a'] : ['b'];
    return { tag, expected, observed, match: isDeepStrictEqual(expected, observed) };
  });
  return { build, checks, unwiredIntegration: 'untested' };
}

export function auditSuite(tests, baseline, faults) {
  return tests.map(candidate => {
    const baselinePass = candidate.assert(baseline);
    const fault = faults[candidate.behavior];
    const detects = row => classifyFault({ baselinePass: row.assert(baseline),
      applicable: fault !== undefined, completed: true, sameBehavior: false,
      assertionsPass: fault !== undefined && row.assert(fault) }) === 'caught';
    const catchesFault = detects(candidate);
    const survivor = candidate.duplicateOf && tests.find(row =>
      row.id === candidate.duplicateOf && !row.duplicateOf && !row.weakness &&
      row.behavior === candidate.behavior && row.path === candidate.path && detects(row));
    const disposition = candidate.weakness || !baselinePass ? 'replace' :
      catchesFault && survivor ? 'remove' : 'keep';
    return { id: candidate.id, behavior: candidate.behavior, disposition, baselinePass, catchesFault,
      survivor: disposition === 'remove' ? survivor.id : null, weakness: candidate.weakness ?? null };
  });
}

export function sameCoverageScope(a, b) {
  return ['revision', 'fixture', 'instrumentation', 'selection'].every(key =>
    typeof a[key] === 'string' && a[key].length > 0 && a[key] === b[key]);
}
