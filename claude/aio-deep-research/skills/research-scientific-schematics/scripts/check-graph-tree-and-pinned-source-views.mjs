import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value);
const bounded = (value, max) => Array.isArray(value) && value.length <= max;
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function index(rows, max) {
  requireThat(bounded(rows, max), 'Invalid record list');
  const map = new Map();
  for (const row of rows) {
    requireThat(id(row?.id) && !map.has(row.id), 'Invalid or duplicate record ID');
    map.set(row.id, row);
  }
  return map;
}

export function auditGraph({ nodes, edges, typePairs, cardinality = [], forbidCycles = true, exceptions = [] }) {
  const byId = index(nodes, 64);
  index(edges, 128);
  const pair = p => Array.isArray(p) && p.length === 2 && p.every(id);
  requireThat(nodes.every(n => id(n.type)) && bounded(typePairs, 128) && typePairs.every(pair) &&
    bounded(cardinality, 64) && typeof forbidCycles === 'boolean' && bounded(exceptions, 64), 'Invalid graph rules');
  const bounds = new Map();
  for (const rule of cardinality) {
    const { type, direction, min, max } = rule;
    const key = `${type}:${direction}`;
    requireThat(id(type) && ['in', 'out'].includes(direction) && Number.isInteger(min) &&
      Number.isInteger(max) && min >= 0 && max >= min && !bounds.has(key), 'Invalid cardinality');
    bounds.set(key, rule);
  }
  const next = new Map(nodes.map(n => [n.id, new Set()]));
  const incoming = new Map(nodes.map(n => [n.id, 0]));
  const outgoing = new Map(incoming);
  const findings = [];
  const add = (rule, instance) => findings.push({ rule, instance });
  const allowed = new Set(typePairs.map(p => p.join(':')));
  for (const { id: edge, from, to } of edges) {
    requireThat(byId.has(from) && byId.has(to), 'Unknown graph endpoint');
    next.get(from).add(to);
    incoming.set(to, incoming.get(to) + 1);
    outgoing.set(from, outgoing.get(from) + 1);
    if (!allowed.has(`${byId.get(from).type}:${byId.get(to).type}`)) add('illegal-type', edge);
  }
  for (const { id: node, type } of nodes) {
    if (!incoming.get(node) && !outgoing.get(node)) add('orphan', node);
    for (const [direction, counts] of [['in', incoming], ['out', outgoing]]) {
      const rule = bounds.get(`${type}:${direction}`);
      const count = counts.get(node);
      if (rule && (count < rule.min || count > rule.max)) add(`cardinality-${direction}`, node);
    }
  }
  if (forbidCycles) {
    function reachable(start) {
      const seen = new Set();
      const todo = [...next.get(start)];
      while (todo.length) {
        const n = todo.pop();
        if (seen.has(n)) continue;
        seen.add(n);
        todo.push(...next.get(n));
      }
      return seen;
    }
    const reach = new Map(nodes.map(n => [n.id, reachable(n.id)]));
    const seen = new Set();
    for (const start of [...byId.keys()].sort()) {
      if (seen.has(start) || !reach.get(start).has(start)) continue;
      const component = [...reach.get(start)].filter(n => reach.get(n).has(start)).sort();
      component.forEach(n => seen.add(n));
      add('forbidden-cycle', component.join(','));
    }
  }
  const keys = new Set(findings.map(f => `${f.rule}:${f.instance}`));
  const scoped = new Map();
  for (const x of exceptions) {
    const key = `${x?.rule}:${x?.instance}`;
    requireThat(keys.has(key) && !scoped.has(key) && typeof x.reason === 'string' &&
      x.reason.trim().length > 0 && x.reason.length <= 200, 'Invalid or unmatched exception');
    scoped.set(key, x.reason);
  }
  return {
    findings: findings.filter(f => !scoped.has(`${f.rule}:${f.instance}`)),
    exceptions: findings.filter(f => scoped.has(`${f.rule}:${f.instance}`))
      .map(f => ({ ...f, reason: scoped.get(`${f.rule}:${f.instance}`) })),
  };
}

export function networkLayout({ nodes, edges, seed }) {
  const byId = index(nodes, 64);
  const degree = new Map([...byId.keys()].sort().map(n => [n, 0]));
  const pairs = new Set();
  requireThat(bounded(edges, 128) && Number.isSafeInteger(seed), 'Invalid network layout input');
  for (const edge of edges) {
    requireThat(Array.isArray(edge) && edge.length === 2, 'Invalid network edge');
    const [a, b] = edge;
    requireThat(degree.has(a) && degree.has(b) && a !== b, 'Invalid network endpoints');
    const key = [a, b].sort().join(':');
    requireThat(!pairs.has(key), 'Duplicate undirected edge');
    pairs.add(key);
    degree.set(a, degree.get(a) + 1);
    degree.set(b, degree.get(b) + 1);
  }
  return { seed, coordinateMeaning: 'layout only (not measurements)', nodes: [...degree].map(([id, degree]) => {
    const digest = hash([seed, id]);
    return { id, degree, x: parseInt(digest.slice(0, 8), 16), y: parseInt(digest.slice(8, 16), 16) };
  }) };
}

const TREE_STYLE = Object.freeze({ rootPolicy: 'unrooted-splits/display-input-root',
  order: 'lexical-by-first-tip', indent: '  ', branchLengths: 'annotate-not-scale', missingLength: 'unknown' });
export function inspectTree(text) {
  requireThat(typeof text === 'string' && text.length <= 4096, 'Invalid tree input');
  let cursor = 0;
  const tips = new Set();
  const skip = () => { while (/\s/.test(text[cursor] ?? '')) cursor++; };
  const take = symbol => { skip(); if (text[cursor] !== symbol) return false; cursor++; return true; };
  const token = re => {
    skip();
    const match = text.slice(cursor).match(re)?.[0];
    if (match) cursor += match.length;
    return match;
  };
  function node(depth) {
    requireThat(depth <= 32, 'Tree too deep');
    let label = null, support = null, children = [];
    if (take('(')) {
      children.push(node(depth + 1));
      while (take(',')) children.push(node(depth + 1));
      requireThat(children.length >= 2 && take(')'), 'Invalid children');
      support = token(/^\d+(?:\.\d+)?/) ?? null;
    } else {
      label = token(/^[A-Za-z][A-Za-z0-9_-]{0,31}/);
      requireThat(label && !tips.has(label) && tips.size < 64, 'Invalid or duplicate tip');
      tips.add(label);
    }
    const length = take(':') ? token(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/) : null;
    requireThat(length !== undefined && (length === null || Number.isFinite(Number(length))), 'Invalid branch length');
    children.sort((a, b) => a.leaves[0] < b.leaves[0] ? -1 : 1);
    return { label, support, length, children, leaves: label ? [label] : children.flatMap(c => c.leaves).sort() };
  }
  const root = node(0);
  requireThat(take(';'), 'Missing tree terminator');
  skip();
  requireThat(cursor === text.length && root.children.length > 0, 'Invalid tree tail or root');
  const leaves = [...tips].sort();
  const splits = new Set();
  const lines = [];
  function visit(n, depth) {
    const side = n.leaves;
    const other = leaves.filter(tip => !side.includes(tip));
    if (side.length >= 2 && other.length >= 2) splits.add([side.join(','), other.join(',')].sort().join('|'));
    const length = !depth && n.length === null ? 'not applicable' : n.length ?? TREE_STYLE.missingLength;
    const caption = n.label ?? (depth ? 'split' : 'root');
    lines.push(`${TREE_STYLE.indent.repeat(depth)}${caption} [length=${length}${n.support === null ? '' : `; support=${n.support}`}]`);
    for (const child of n.children) visit(child, depth + 1);
  }
  visit(root, 0);
  return { leaves, splits: [...splits].sort(), style: TREE_STYLE, text: lines.join('\n') };
}

export function compareTrees(a, b) {
  const left = inspectTree(a), right = inspectTree(b);
  const missing = left.leaves.filter(t => !right.leaves.includes(t));
  const added = right.leaves.filter(t => !left.leaves.includes(t));
  return { missing, added, equivalent: !missing.length && !added.length &&
    JSON.stringify(left.splits) === JSON.stringify(right.splits) };
}

const word = '[a-z][a-z0-9-]{0,31}';
const forms = [
  ['import', new RegExp(`^import (${word})$`)],
  ['dynamic', new RegExp(`^dynamic (${word})$`)],
  ['branch', new RegExp(`^if (${word}) (${word}) -> (${word})$`)],
  ['loop', new RegExp(`^for (${word}) in (${word}) -> (${word})$`)],
  ['early-return', new RegExp(`^early-return (${word}) -> (${word})$`)],
  ['callback', new RegExp(`^callback (${word}) -> (${word})$`)],
  ['exception', new RegExp(`^on-error (${word}) -> (${word})$`)],
  ['call', new RegExp(`^call (${word}) -> (${word})$`)],
  ['return', new RegExp(`^return-from (${word}) -> (${word})$`)],
];

// Pin all reviewed source text and package placement, not just claimed edges.
export function snapshotDigest(components) {
  index(components, 32);
  const paths = new Set();
  for (const c of components) {
    requireThat(id(c.package) && typeof c.path === 'string' && c.path.length <= 128 &&
      /^[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)*\.flow$/.test(c.path) && !paths.has(c.path) &&
      typeof c.source === 'string' && c.source.length <= 4096 && !c.source.includes('\r'), 'Invalid source component');
    paths.add(c.path);
  }
  return hash(components.map(c => [c.id, c.package, c.path, c.source]).sort((a, b) => a[0] < b[0] ? -1 : 1));
}

export function inspectSnapshot({ revision, components }) {
  requireThat(revision === snapshotDigest(components), 'Snapshot pin mismatch');
  const map = index(components, 32);
  const records = [];
  for (const c of components) {
    const flowTargets = new Set();
    for (const [offset, raw] of c.source.split('\n').entries()) {
      const text = raw.trim();
      if (!text) continue;
      const [kind, re] = forms.find(([, re]) => re.test(text)) ?? [];
      requireThat(re, 'Unsupported source statement');
      const args = text.match(re).slice(1);
      const status = kind === 'dynamic' || kind === 'callback' ? 'unverified' :
        ['import', 'call', 'return'].includes(kind) && !map.has(args[0]) ? 'missing-component' : 'source-bound';
      const target = args.at(-1);
      if (['branch', 'loop', 'early-return', 'exception', 'callback'].includes(kind)) {
        const key = `${kind}:${target}`;
        requireThat(!flowTargets.has(key), 'Ambiguous flow edge identity');
        flowTargets.add(key);
      }
      const column = raw.indexOf(text) + 1;
      records.push({ revision, component: c.id, kind, args, status,
        span: { path: c.path, line: offset + 1, column, endColumn: column + text.length }, text });
    }
  }
  return { revision, records };
}

export function reopenedFlow(previous, current) {
  const old = inspectSnapshot(previous);
  const now = inspectSnapshot(current);
  const key = r => `${r.component}:${r.kind}:${r.args.at(-1)}`;
  const byKey = new Map(now.records.filter(r => r.kind === 'branch').map(r => [key(r), r]));
  return old.records.filter(r => r.kind === 'branch').flatMap(before => {
    const after = byKey.get(key(before));
    return !after || before.text !== after.text ? [{ status: 'reopen', before, after: after ?? null }] : [];
  });
}

export function checkSequence(snapshot, caller, claimed) {
  const { records } = inspectSnapshot(snapshot);
  requireThat(snapshot.components.some(c => c.id === caller), 'Unknown sequence caller');
  const events = records.filter(r => r.component === caller && ['call', 'return'].includes(r.kind));
  const pending = [];
  let balanced = events.length > 0;
  for (const event of events) {
    const target = event.args[0];
    if (event.kind === 'call') pending.push(target);
    else if (pending.pop() !== target) balanced = false;
  }
  const claim = claimed?.events;
  const matches = claimed?.revision === snapshot.revision && bounded(claim, 128) && claim.length === events.length && events.every((r, i) => {
    const e = claim[i];
    return e?.kind === r.kind && e.target === r.args[0] && e.path === r.span.path && e.line === r.span.line;
  });
  return { valid: balanced && !pending.length && matches && events.every(e => e.status === 'source-bound'), events };
}

export function linkedViews({ current, proposed, links, states, transitions }) {
  const active = inspectSnapshot(current), draft = inspectSnapshot(proposed);
  const before = index(current.components, 32), after = index(proposed.components, 32);
  const state = new Set(states);
  requireThat(bounded(states, 32) && states.every(id) && state.size === states.length &&
    bounded(links, 128) && bounded(transitions, 128), 'Invalid view input');
  const issues = [];
  const rows = [...before.keys(), ...[...after.keys()].filter(k => !before.has(k))].sort().map(key => ({
    id: key, current: before.get(key)?.package ?? null, proposed: after.get(key)?.package ?? null,
  }));
  const packageNodes = new Set(proposed.components.map(c => c.package));
  const acceptedLinks = [];
  for (const { package: group, component } of links) {
    const entry = after.get(component);
    if (!entry || !packageNodes.has(group) || entry.package !== group) {
      issues.push({ rule: 'invalid-cross-view-link', package: group, component });
    } else acceptedLinks.push({ package: group, component });
  }
  const acceptedTransitions = [];
  for (const [from, to] of transitions) {
    if (!state.has(from) || !state.has(to)) issues.push({ rule: 'undeclared-state', from, to });
    else acceptedTransitions.push([from, to]);
  }
  const imports = records => records.filter(r => r.kind === 'import' && r.status === 'source-bound');
  for (const r of draft.records.filter(r => r.status === 'missing-component')) {
    issues.push({ rule: 'missing-component', component: r.args[0], span: r.span });
  }
  return {
    currentRevision: active.revision, proposedRevision: draft.revision,
    components: rows, packages: [...packageNodes].sort(), links: acceptedLinks, transitions: acceptedTransitions,
    currentImports: imports(active.records), proposedImports: imports(draft.records),
    unresolved: draft.records.filter(r => r.status === 'unverified'), issues,
    text: [
      ...[...packageNodes].sort().map(p => `Context ${p}`),
      ...rows.map(r => `Component ${r.id} (current=${r.current ?? 'absent'}, proposed=${r.proposed ?? 'absent'})`),
      ...acceptedLinks.map(r => `Context ${r.package} contains component ${r.component}`),
      ...imports(draft.records).map(r => `Component ${r.component} imports ${r.args[0]} [${r.span.path}:${r.span.line}]`),
      ...acceptedTransitions.map(([a, b]) => `State ${a} -> ${b}`),
    ].join('\n'),
  };
}
