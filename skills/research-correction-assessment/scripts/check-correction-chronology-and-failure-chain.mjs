// Pure checks for supplied correction records. Locators are labels, not fetched evidence.
const text = value => typeof value === 'string' && value.trim().length > 0;
const revision = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const orderedTime = value => typeof value === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export function correctionTimeline(events) {
  const ids = new Set();
  for (const event of events) {
    if (!text(event.id) || ids.has(event.id) || !orderedTime(event.at) || !text(event.locator)) {
      throw new TypeError('Timeline requires unique IDs, canonical UTC times and locators');
    }
    if (!['ticket-closed', 'supplement-unavailable', 'supplement-available', 'independent-verification'].includes(event.kind)) {
      throw new TypeError('Unknown timeline event');
    }
    if (['supplement-available', 'independent-verification'].includes(event.kind) && !revision(event.revision)) {
      throw new TypeError('Availability and verification must identify exact revision bytes');
    }
    ids.add(event.id);
  }
  const chronology = [...events].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1);
  const supplement = chronology.filter(event => event.kind.startsWith('supplement-')).at(-1);
  // An unavailable record at the same timestamp leaves the availability ambiguous.
  const verified = supplement?.kind === 'supplement-available' &&
    !chronology.some(event => event.at === supplement.at && event.kind.startsWith('supplement-') &&
      (event.kind !== supplement.kind || event.revision !== supplement.revision)) &&
    chronology.some(event => event.kind === 'independent-verification' && event.at > supplement.at &&
      event.revision === supplement.revision && event.passed === true);
  return {
    chronology,
    administrativeStatus: chronology.some(event => event.kind === 'ticket-closed') ? 'closed' : 'not-recorded-closed',
    scientificResolution: verified ? 'verification-recorded' : 'pending',
    evidenceMode: 'supplied-records-only',
  };
}

const located = edge => edge.support === 'observed' && text(edge.locator);

function walk(start, index, other, include = () => true) {
  const seen = new Set([start]);
  const pending = [start];
  while (pending.length) {
    for (const edge of index.get(pending.pop())) {
      if (include(edge) && !seen.has(edge[other])) {
        seen.add(edge[other]);
        pending.push(edge[other]);
      }
    }
  }
  return seen;
}

export function assessFailureChain({ nodes, edges, causeId, resultId }) {
  const types = new Map();
  for (const node of nodes) {
    if (!text(node.id) || types.has(node.id) || !['cause', 'failure-mode', 'result', 'downstream-effect'].includes(node.type)) {
      throw new TypeError('Invalid or duplicate failure-chain node');
    }
    types.set(node.id, node.type);
  }
  if (types.get(causeId) !== 'cause' || types.get(resultId) !== 'result') {
    throw new TypeError('Specify a cause and affected result');
  }
  const outgoing = new Map([...types.keys()].map(id => [id, []]));
  const incoming = new Map([...types.keys()].map(id => [id, []]));
  const ids = new Set();
  for (const edge of edges) {
    if (!text(edge.id) || ids.has(edge.id) || !types.has(edge.from) || !types.has(edge.to) ||
        !['observed', 'hypothetical', 'unsupported'].includes(edge.support)) {
      throw new TypeError('Invalid or duplicate failure-chain edge');
    }
    ids.add(edge.id);
    outgoing.get(edge.from).push(edge);
    incoming.get(edge.to).push(edge);
  }
  // Topological check includes unsupported edges: a proposed cycle is still a cycle.
  const degree = new Map([...incoming].map(([id, links]) => [id, links.length]));
  const ready = [...types.keys()].filter(id => degree.get(id) === 0);
  let visited = 0;
  while (ready.length) {
    visited++;
    for (const { to } of outgoing.get(ready.pop())) {
      degree.set(to, degree.get(to) - 1);
      if (degree.get(to) === 0) ready.push(to);
    }
  }
  const cycle = visited !== types.size;
  const reachable = walk(causeId, outgoing, 'to');
  const ancestors = walk(resultId, incoming, 'from');
  const observed = walk(causeId, outgoing, 'to', located);
  const observedAncestors = walk(resultId, incoming, 'from', located);
  const failureMode = [...observed].some(id => types.get(id) === 'failure-mode' && observedAncestors.has(id));
  const evidence = edges.filter(edge => observed.has(edge.from) && observedAncestors.has(edge.to) && located(edge))
    .map(({ id, from, to, locator }) => ({ id, from, to, locator }));
  const unsupportedRootEdges = edges.filter(edge => ancestors.has(edge.to) && !located(edge)).map(edge => edge.id);
  const unsupportedDownstreamEffects = [...reachable].filter(id => types.get(id) === 'downstream-effect' && !observed.has(id));
  return {
    cycle,
    evidence,
    unsupportedRootEdges,
    unsupportedDownstreamEffects,
    rootCause: !cycle && failureMode && !unsupportedRootEdges.length ? 'supported-by-supplied-evidence' : 'pending',
    evidenceMode: 'supplied-records-only',
  };
}
