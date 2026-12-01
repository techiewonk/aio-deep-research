import { createHash } from 'node:crypto';

const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isText = value => typeof value === 'string' && value.trim() !== '' && value.length <= 512;
const isList = value => Array.isArray(value) && value.length <= 64;
const unique = values => [...new Set(values)].sort();
function requireRecord(condition, message) {
  if (!condition) throw new Error(message);
}
function indexed(rows, label, valid = () => true) {
  requireRecord(isList(rows), `Invalid ${label} list`);
  const map = new Map();
  for (const row of rows) {
    requireRecord(isText(row?.id) && !map.has(row.id) && valid(row), `Invalid or duplicate ${label}`);
    map.set(row.id, row);
  }
  return map;
}

export function previewHandoff(draft, { permitted, dummyToken } = {}) {
  const { checkpointSha256, checklist, actions, decisions, observations, inaccessible, questions } = draft;
  requireRecord(isDigest(checkpointSha256), 'Missing checkpoint digest');
  requireRecord(isList(permitted) && permitted.every(isText) && (dummyToken === undefined || isText(dummyToken)), 'Invalid handoff projection options');
  requireRecord(isList(checklist) && checklist.every(isText) && new Set(checklist).size === checklist.length, 'Invalid blocker checklist');
  const allow = new Set(permitted);
  const canSee = id => isText(id) && allow.has(id) && !(dummyToken && id.includes(dummyToken));
  let redactionOccurred = false;
  const scrub = text => {
    if (!dummyToken || !text.includes(dummyToken)) return text;
    redactionOccurred = true;
    return text.replaceAll(dummyToken, '[removed]');
  };
  if (dummyToken && Object.hasOwn(draft, 'privateNote')) redactionOccurred = true;
  const ranks = new Set();
  const ranked = [...indexed(actions, 'action', row => {
    if (!Number.isSafeInteger(row.rank) || row.rank < 1 || ranks.has(row.rank) || !isText(row.label) || !['completed', 'pending'].includes(row.state)) return false;
    ranks.add(row.rank);
    return true;
  }).values()].sort((a, b) => a.rank - b.rank).map(row => ({
    id: scrub(row.id), rank: row.rank, label: scrub(row.label), state: row.state,
    locator: canSee(row.locator) ? row.locator : null,
  }));
  const published = [...indexed(decisions, 'decision', row => isText(row.rationale) && ['current', 'rejected', 'superseded'].includes(row.state)).values()]
    .filter(row => row.state !== 'superseded').map(row => ({ id: scrub(row.id), state: row.state, rationale: scrub(row.rationale) }));
  const reports = new Map();
  requireRecord(isList(observations), 'Invalid handoff observations');
  for (const row of observations) {
    requireRecord(isText(row?.id) && ['blocker', 'lesson'].includes(row.kind), 'Invalid observation');
    if (!canSee(row.pointer)) continue;
    const key = JSON.stringify([row.kind, row.id]);
    const merged = reports.get(key) ?? { id: scrub(row.id), kind: row.kind, pointers: [] };
    merged.pointers = unique([...merged.pointers, row.pointer]);
    reports.set(key, merged);
  }
  const restrictions = [...indexed(inaccessible, 'inaccessible item', row => isText(row.reportTo)).values()]
    .map(row => ({ id: scrub(row.id), status: 'inaccessible', reportTo: scrub(row.reportTo) }));
  const pendingQuestions = [...indexed(questions, 'question', row => isText(row.text)).values()]
    .map(row => ({ id: scrub(row.id), text: scrub(row.text) }));
  const blockers = checklist.map(id => reports.get(JSON.stringify(['blocker', id])) ?? { id: scrub(id), kind: 'blocker', pointers: [] });
  const projected = { checkpointSha256, actions: ranked, decisions: published, questions: pendingQuestions,
    blockers, observations: [...reports.values()], restrictions, redactionOccurred };
  requireRecord(!dummyToken || !JSON.stringify(projected).includes(dummyToken), 'Unsafe dummy-token projection');
  return projected;
}

// The recipient gets only the projected brief and its allowed pointer IDs, not the draft.
export function readHandoff(brief, { permitted, checkpointSha256 }) {
  requireRecord(isList(permitted) && permitted.every(isText) && isDigest(checkpointSha256), 'Invalid recipient context');
  const allow = new Set(permitted);
  const checkpointMatches = checkpointSha256 === brief.checkpointSha256;
  const pending = brief.actions.filter(row => row.state === 'pending').sort((a, b) => a.rank - b.rank);
  const unavailable = pending.filter(row => !checkpointMatches || !allow.has(row.locator)).map(row => row.id);
  const blockers = brief.blockers.map(({ id, pointers }) => ({ id, status: pointers.some(p => allow.has(p)) ? 'open' : 'unknown' }));
  return {
    next: pending.length && !unavailable.includes(pending[0].id) ? pending[0] : null,
    completed: brief.actions.filter(row => row.state === 'completed').map(row => row.id),
    notRecoverable: unavailable, blockers, restrictions: brief.restrictions,
    ready: pending.length > 0 && !unavailable.length && blockers.every(row => row.status !== 'unknown'),
  };
}

export function searchHandoff(brief, query) {
  requireRecord(isText(query), 'Invalid search text');
  const contains = text => text.toLowerCase().includes(query.toLowerCase());
  return {
    decisions: brief.decisions.filter(row => row.state === 'current' && [row.id, row.rationale].some(contains)),
    pendingActions: brief.actions.filter(row => row.state === 'pending' && [row.id, row.label].some(contains)),
    questions: brief.questions.filter(row => [row.id, row.text].some(contains)),
  };
}

export function planReplay(stages, catalog, previous = [], observedFailures = []) {
  const graph = indexed(stages, 'stage', row => isText(row.outputType) && isDigest(row.paramsSha256) && isDigest(row.environmentSha256) && isList(row.inputs) && isList(row.edges));
  requireRecord(graph.size > 0, 'Empty replay graph');
  const data = indexed(catalog, 'catalog entry', row => isDigest(row.sha256));
  const receipts = indexed(previous, 'prior receipt', row => isDigest(row.inputSha256) && isDigest(row.receiptSha256));
  requireRecord(isList(observedFailures) && observedFailures.every(id => graph.has(id)), 'Unknown failure stage');
  const failures = new Set(observedFailures);
  const visiting = new Set();
  const planned = new Map();
  function visit(id) {
    if (planned.has(id)) return planned.get(id);
    requireRecord(!visiting.has(id), 'Cyclic replay graph');
    visiting.add(id);
    const stage = graph.get(id);
    requireRecord(stage.inputs.every(key => data.has(key)) && new Set(stage.inputs).size === stage.inputs.length, `Invalid catalog binding for ${id}`);
    const inputs = unique(stage.inputs).map(key => [key, data.get(key).sha256]);
    const seen = new Set();
    const deps = stage.edges.map(edge => {
      const upstream = graph.get(edge?.from);
      requireRecord(upstream && upstream.outputType === edge.type && !seen.has(edge.from), `Invalid or type-incompatible edge for ${id}`);
      seen.add(edge.from);
      return visit(edge.from);
    }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const inputSha256 = sha([id, stage.outputType, stage.paramsSha256, stage.environmentSha256, inputs, deps.map(dep => [dep.id, dep.inputSha256, dep.priorReceipt?.receiptSha256 ?? null])]);
    const prior = receipts.get(id);
    const status = deps.some(dep => ['failed', 'skipped'].includes(dep.status)) ? 'skipped'
      : failures.has(id) ? 'failed'
      : deps.every(dep => dep.status === 'reusable') && prior?.inputSha256 === inputSha256 ? 'reusable' : 'reopen';
    const row = { id, status, inputSha256, inputs, dependencies: deps.map(dep => dep.id), priorReceipt: status === 'reusable' ? prior : null };
    visiting.delete(id);
    planned.set(id, row);
    return row;
  }
  const rows = [...graph.keys()].map(visit);
  return { rows, status: rows.every(row => row.status === 'reusable') ? 'reuse-candidates-only' : 'incomplete' };
}

export function previewInventory(records, sources, captures, tag) {
  requireRecord(isList(records) && isText(tag), 'Invalid inventory input');
  const approved = indexed(records.filter(row => row?.approved === true), 'approved note', row => isText(row.identity) && isList(row.tags) && row.tags.every(isText) && isList(row.links));
  const revisions = indexed(sources, 'source', row => isDigest(row.sha256));
  const captureIndex = indexed(captures, 'capture');
  const stale = [], dangling = [], identities = new Map(), referenced = new Set();
  for (const row of approved.values()) {
    const group = identities.get(row.identity) ?? { identity: row.identity, notes: [], tags: [] };
    group.notes.push(row.id);
    group.tags = unique([...group.tags, ...row.tags]);
    identities.set(row.identity, group);
    for (const link of row.links) {
      requireRecord(isText(link?.id) && isDigest(link.sha256), 'Invalid approved source link');
      referenced.add(link.id);
      const source = revisions.get(link.id);
      if (!source) dangling.push({ note: row.id, source: link.id });
      else if (source.sha256 !== link.sha256) stale.push({ note: row.id, source: link.id });
    }
  }
  const groups = [...identities.values()].map(group => ({ ...group, notes: unique(group.notes) }));
  return {
    mode: 'preview-only', stale, dangling,
    unprocessed: [...captureIndex.keys()].filter(id => !referenced.has(id)).sort(),
    mergeProposals: groups.filter(group => group.notes.length > 1).map(({ identity, notes }) => ({ identity, notes })),
    search: groups.filter(group => group.tags.includes(tag)).map(({ identity }) => identity).sort(),
  };
}
