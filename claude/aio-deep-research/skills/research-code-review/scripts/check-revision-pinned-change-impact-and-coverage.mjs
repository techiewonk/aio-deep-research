import { createHash } from 'node:crypto';

export const digest = (text) => createHash('sha256').update(text).digest('hex');
export const snapshot = (files) => digest(JSON.stringify(Object.entries(files).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));

// The caller supplies located evidence, not guesses from dynamic references.
export function inventory(files, entries, edges) {
  const loc = ({ path, line, text }) => {
    if (!Object.hasOwn(files, path) || files[path].split('\n')[line - 1] !== text) {
      throw new Error(`stale location: ${path}:${line}`);
    }
  };
  for (const entry of entries) {
    loc(entry.at);
    if (!['declared', 'inferred'].includes(entry.kind) || !Object.hasOwn(files, entry.path)) throw new Error('invalid entry');
  }
  const parents = new Map();
  const children = new Map();
  const unresolved = [];
  for (const edge of edges) {
    loc(edge.at);
    const from = edge.at.path;
    if (edge.kind === 'unresolved') { unresolved.push(edge); continue; }
    if (edge.kind === 'external') continue;
    if (edge.kind !== 'internal' || !Object.hasOwn(files, edge.to)) throw new Error('invalid internal edge');
    parents.set(edge.to, [...(parents.get(edge.to) ?? []), from]);
    children.set(from, [...(children.get(from) ?? []), edge.to]);
  }
  const done = new Set();
  const active = new Set();
  const cycles = [];
  function visit(node) {
    if (active.has(node)) { cycles.push([...active].slice([...active].indexOf(node)).concat(node)); return; }
    if (done.has(node)) return;
    active.add(node);
    for (const child of children.get(node) ?? []) visit(child);
    active.delete(node);
    done.add(node);
  }
  for (const path of Object.keys(files)) visit(path);
  return { revision: snapshot(files), entries, edges, unresolved, cycles, parents };
}

export function consumersOf(topology, change) {
  if (change.precision === 'file-only') return { status: 'unknown', manualDispositionRequired: true };
  if (change.precision !== 'symbol' || !change.before || !change.after) throw new Error('missing symbol pair');
  const reached = new Map();
  const queue = [change.path];
  for (const dependency of queue) {
    for (const consumer of topology.parents.get(dependency) ?? []) {
      if (consumer === change.path || reached.has(consumer)) continue;
      reached.set(consumer, { consumer, dependency, kind: dependency === change.path ? 'direct' : 'transitive' });
      queue.push(consumer);
    }
  }
  return { status: 'mapped-path-candidates', candidates: [...reached.values()] };
}

export function coverage(revision, candidates, observations) {
  const rows = candidates.map((candidate) => {
    const { id, required, status, evidenceRevision, evidence } = candidate;
    const observation = observations.find((o) => o.consumer === id && o.revision === revision && o.outcome === 'pass' && o.assertion && o.fixture && o.command);
    const pinnedExclusion = status === 'excluded' && evidenceRevision === revision && evidence;
    const disposition = pinnedExclusion ? 'excluded' : observation ? 'verified'
      : ['inaccessible', 'hypothesis'].includes(status) ? status : 'unrun';
    return { ...candidate, disposition, observation, blocking: required && !['verified', 'excluded'].includes(disposition) };
  });
  return { rows, blockers: rows.filter((row) => row.blocking).map((row) => row.id) };
}

export function invariantBlockers(rules, checks) {
  return rules.filter(({ id, assertion }) => !checks.some((check) =>
    check.rule === id && check.assertion === assertion && check.status === 'passed')).map(({ id }) => id);
}

export function reviewSlice(intendedBase, actualBase, head, expectedPaths, earlierPaths) {
  const base = snapshot(actualBase);
  const changed = [...new Set([...Object.keys(actualBase), ...Object.keys(head)])]
    .filter((path) => actualBase[path] !== head[path]).sort();
  const unexpected = changed.filter((path) => !expectedPaths.includes(path));
  const missing = expectedPaths.filter((path) => !changed.includes(path));
  const wrongBase = base !== snapshot(intendedBase);
  return { base, head: snapshot(head), wrongBase, changed, unexpected, missing,
    replayed: wrongBase ? unexpected.filter((path) => earlierPaths.includes(path)) : [],
    clear: !wrongBase && !unexpected.length && !missing.length };
}
