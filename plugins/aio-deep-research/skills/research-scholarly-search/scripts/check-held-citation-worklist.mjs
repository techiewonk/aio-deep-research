import { createHash } from 'node:crypto';
import { deriveCitationReceipt } from './check-held-citation-projection.mjs';

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const pair = (a, b) => JSON.stringify([a, b]);
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$/u.test(value);
const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = value => Buffer.from(JSON.stringify(value));
const statuses = new Set(['complete', 'unavailable', 'partial', 'unqueried']);
const check = (condition, message) => { if (!condition) throw new Error(message); };
const bounded = (rows, max) => Array.isArray(rows) && rows.length <= max;

export function rankLeadRoutes(routes) {
  check(bounded(routes, 256), 'invalid route count');
  const leads = new Map();
  for (const [i, { lead, seed, via, reason }] of routes.entries()) {
    check([lead, seed, via, reason].every(token) && seed !== lead, `invalid route at row ${i + 1}`);
    if (!leads.has(lead)) leads.set(lead, []);
    leads.get(lead).push({ seed, via, reason, row: i + 1 });
  }
  return [...leads].map(([lead, paths]) => ({ lead, seedCount: new Set(paths.map(p => p.seed)).size, paths }))
    .sort((a, b) => b.seedCount - a.seedCount || compare(a.lead, b.lead));
}

export function deriveWorklist({ asOfYear, works, sourceCoverage, references, similarity = [] }) {
  check(Number.isInteger(asOfYear) && asOfYear >= 1 && asOfYear <= 9999, 'invalid snapshot year');
  check(bounded(works, 64) && works.length >= 2 && bounded(references, 256) && bounded(similarity, 256), 'invalid work or edge count');
  const ids = new Set();
  for (const { id, year, field } of works) {
    check(token(id) && !ids.has(id) && (year === null || Number.isInteger(year) && year >= 1 && year <= asOfYear) &&
      (field === null || token(field)), 'invalid work metadata');
    ids.add(id);
  }
  check(bounded(sourceCoverage, 256) && sourceCoverage.length > 0, 'invalid source coverage');
  const seenBranches = new Set();
  const coverage = sourceCoverage.map(({ source, work, direction, status, reason }, i) => {
    const key = JSON.stringify([source, work, direction]);
    check(token(source) && ids.has(work) && ['backward', 'forward'].includes(direction) && statuses.has(status) &&
      (status === 'complete' ? reason === null : token(reason)) && !seenBranches.has(key), 'invalid or duplicate coverage branch');
    seenBranches.add(key);
    return { source, work, direction, status, reason, row: i + 1 };
  });
  const occurrences = new Map();
  const exclusions = [];
  for (const [i, { citing, cited, role }] of references.entries()) {
    const row = i + 1;
    check([citing, cited].every(token) && (role === null || token(role)), `invalid source reference at row ${row}`);
    const key = pair(citing, cited);
    if (!ids.has(citing) || !ids.has(cited)) {
      exclusions.push({ row, citing, cited, reason: 'unresolved-endpoint' });
    } else if (citing === cited) {
      exclusions.push({ row, citing, cited, reason: 'self-loop' });
    } else {
      if (!occurrences.has(key)) occurrences.set(key, []);
      else exclusions.push({ row, citing, cited, reason: 'duplicate' });
      occurrences.get(key).push({ row, role });
    }
  }
  const hold = bytes([2, [...ids], similarity, [...ids].map(id => [id, 'unqueried'])]);
  const tsv = Buffer.from(['citing\tcited', ...[...occurrences.keys()].map(key => JSON.parse(key).join('\t'))].join('\n'));
  const projected = deriveCitationReceipt(hold, pin(hold), tsv, pin(tsv));
  const edges = projected.citations.map(({ citing, cited }) => ({ citing, cited, type: 'citation', evidence: occurrences.get(pair(citing, cited)) }));
  const degrees = new Map([...ids].map(id => [id, { incoming: 0, outgoing: 0 }]));
  for (const { citing, cited } of edges) {
    degrees.get(citing).outgoing++;
    degrees.get(cited).incoming++;
  }
  const ranks = rows => rows.map(({ works, weight, via }) => ({ works, weight, via }))
    .sort((a, b) => b.weight - a.weight || compare(a.works[0], b.works[0]) || compare(a.works[1], b.works[1]));
  return {
    schemaVersion: 1, asOfYear, snapshotSha256: pin(bytes([asOfYear, works, sourceCoverage, references, similarity])), directed: true,
    nodes: works.map(({ id, year, field }) => ({ id, year, field, age: year === null ? null : asOfYear - year, ...degrees.get(id) }))
      .sort((a, b) => compare(a.id, b.id)),
    directedEdgeCount: projected.directedEdgeCount, edges, exclusions, coverage,
    sharedReferences: ranks(projected.bibliographicCoupling), coCitation: ranks(projected.coCitation),
    similarityOnly: projected.similarityOnly.map(({ works }) => ({ works, type: 'similarity-only' })),
    normalization: { value: null, reason: 'no-field-and-age-benchmark' },
    scientificSupport: 'not-assessed',
  };
}

export function reconcileNetworkMap(input, { seed, held, clusterMethod }) {
  const graph = deriveWorklist(input);
  const known = new Set(graph.nodes.map(({ id }) => id));
  check(known.has(seed) && bounded(held, 256), 'invalid map seed or held edge count');
  check(token(clusterMethod?.name) && token(clusterMethod?.revision), 'expected a named cluster method with revision');
  const source = new Map(graph.edges.map(edge => [pair(edge.citing, edge.cited), edge]));
  const reconciliation = held.map(({ citing, cited, provider }, i) => {
    check(known.has(citing) && known.has(cited) && citing !== cited && token(provider), `invalid held edge at row ${i + 1}`);
    const exact = source.get(pair(citing, cited));
    const corroborated = exact ?? source.get(pair(cited, citing));
    return {
      row: i + 1, provider, declared: { citing, cited },
      status: exact ? 'source-matched' : corroborated ? 'reversed-rejected' : 'provider-only',
      sourceEdge: corroborated ? { citing: corroborated.citing, cited: corroborated.cited,
        referenceRows: corroborated.evidence.map(item => item.row) } : null,
    };
  });
  return {
    graph, seed, clusterMethod: { name: clusterMethod.name, revision: clusterMethod.revision, status: 'recorded-not-run' },
    reconciliation,
  };
}

// Node-link JSON for the directed citation layer; graph attributes retain exclusions and limits.
export function exportCitationGraph(graph) {
  const { schemaVersion, snapshotSha256, coverage, exclusions, directedEdgeCount } = graph;
  return JSON.stringify({
    directed: true, multigraph: false,
    graph: { schemaVersion, snapshotSha256, directedEdgeCount, coverage, exclusions },
    nodes: graph.nodes,
    edges: graph.edges.map(({ citing: source, cited: target, type, evidence }) => ({ source, target, type, evidence })),
  });
}

export function compareWorklistDegrees(before, after) {
  const signature = snapshot => JSON.stringify(snapshot.coverage.map(({ source, work, direction, status, reason }) =>
    JSON.stringify([source, work, direction, status, reason])).sort(compare));
  if (signature(before) !== signature(after)) return { status: 'noncomparable', reason: 'coverage-changed', trends: null };
  if ([...before.coverage, ...after.coverage].some(branch => branch.status !== 'complete')) {
    return { status: 'noncomparable', reason: 'coverage-incomplete', trends: null };
  }
  if (JSON.stringify(before.nodes.map(n => n.id)) !== JSON.stringify(after.nodes.map(n => n.id))) {
    return { status: 'noncomparable', reason: 'node-set-changed', trends: null };
  }
  return { status: 'comparable', trends: after.nodes.map(({ id, incoming, outgoing }, i) => ({
    id, incoming: incoming - before.nodes[i].incoming, outgoing: outgoing - before.nodes[i].outgoing,
  })) };
}
