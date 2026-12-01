import { createHash } from 'node:crypto';

// Offline replay of small held inputs; the caller is responsible for pinning their provenance.
const text = value => typeof value === 'string' && value.length <= 300 && !!value.trim();
const list = (value, max) => Array.isArray(value) && value.length <= max;
const distinct = values => new Set(values).size === values.length;
function requireThat(condition, reason) {
  if (!condition) throw new Error(reason);
}

export function replaySearch({ roundCap, cells, attempts }) {
  requireThat(Number.isInteger(roundCap) && roundCap >= 1 && roundCap <= 3 &&
    list(cells, 20) && cells.length && cells.every(text) && distinct(cells) &&
    list(attempts, 24), 'Invalid held search plan');
  const seen = new Map();
  const lineages = new Set();
  const filled = new Set();
  const unresolved = new Set();
  const byId = new Map();
  const rounds = Array.from({ length: roundCap }, (_, i) => ({ round: i + 1,
    newExact: null, newDeclaredLineages: null }));
  let highest = 0;
  const branches = attempts.map(row => {
    const { id, round, source, kind, query, parent, reason, status, records, sentinel, gap } = row;
    requireThat(text(id) && !byId.has(id) && text(source) && text(reason) && text(query) &&
      Number.isInteger(round) && round >= Math.max(1, highest) && round <= Math.min(highest + 1, roundCap) &&
      ['search', 'follow-up', 'forward', 'backward'].includes(kind) &&
      ['captured', 'blocked'].includes(status), 'Invalid held branch or round cap exceeded');
    const origin = byId.get(parent);
    if (kind === 'search') requireThat(parent === null, 'Search root has a parent');
    else requireThat(origin?.status === 'captured' && origin.round <= round,
      'Expansion needs a captured parent');
    if (kind === 'follow-up') requireThat(origin.round < round && origin.query !== query && cells.includes(gap) &&
      !filled.has(gap), 'Follow-up must change the query and target a remaining gap');
    else requireThat(gap === undefined, 'Gap target belongs on a follow-up');
    if (sentinel !== undefined) requireThat(kind === 'search' && status === 'captured' && text(sentinel),
      'Known-paper check needs a captured search');
    highest = round;
    const branch = { id, round, source, kind, query, parent, status, stopReason: reason };
    if (gap !== undefined) branch.gap = gap;
    byId.set(id, branch);
    if (status === 'blocked') {
      requireThat(records === undefined, 'Blocked branch cannot claim results');
      return branch;
    }
    requireThat(list(records, 40), 'Captured branch needs held results');
    const newExact = new Set();
    const newLineages = new Set();
    const unresolvedHere = new Set();
    for (const record of records) {
      requireThat(text(record?.id) && (record.lineage === null || text(record.lineage)) &&
        (record.cell === null || cells.includes(record.cell)), 'Invalid held result');
      if (!seen.has(record.id)) newExact.add(record.id);
      else requireThat(seen.get(record.id) === record.lineage, 'Conflicting lineage for exact identity');
      seen.set(record.id, record.lineage);
      if (record.lineage === null) {
        unresolvedHere.add(record.id);
        unresolved.add(record.id);
      } else {
        if (!lineages.has(record.lineage)) newLineages.add(record.lineage);
        lineages.add(record.lineage);
      }
      if (record.cell !== null) filled.add(record.cell);
    }
    const tally = rounds[round - 1];
    tally.newExact = (tally.newExact ?? 0) + newExact.size;
    tally.newDeclaredLineages = (tally.newDeclaredLineages ?? 0) + newLineages.size;
    return Object.assign(branch, { records: records.map(({ id, lineage, cell }) => ({ id, lineage, cell })),
      newExact: [...newExact], newDeclaredLineages: [...newLineages], unresolvedLineage: [...unresolvedHere],
      ...(sentinel === undefined ? {} : { knownPaper: { id: sentinel, found: records.some(row => row.id === sentinel) } }) });
  });
  const yields = rounds.map(round => round.newExact);
  const gaps = cells.filter(cell => !filled.has(cell));
  const blocked = branches.filter(branch => branch.status === 'blocked').map(branch => branch.id);
  return { branches, rounds, blocked, gaps, unresolvedLineage: [...unresolved],
    sourceCoverage: blocked.length ? 'blocked-sources-remain' : 'held-attempts-only',
    decliningYield: yields.length > 1 && yields.every(yield_ => yield_ !== null) &&
      yields.slice(1).every((yield_, index) => yields[index] > yield_),
    sufficiency: gaps.length ? 'unconfirmed-missing-cell' : 'not-assessed',
    independence: unresolved.size ? 'unconfirmed-unresolved-lineage' : 'not-assessed',
    stop: highest === roundCap ? { reason: 'round-cap', afterRound: highest } :
      { reason: 'held-input-ended', afterRound: highest } };
}

// Equal field weights, not a provider's proprietary teaching score.
export function summarizeSyllabi(fields, titles, syllabi) {
  requireThat(list(fields, 12) && fields.length && fields.every(text) && distinct(fields) &&
    list(titles, 24) && titles.length && titles.every(text) && distinct(titles) &&
    list(syllabi, 240), 'Invalid syllabus corpus');
  const fieldCounts = new Map(fields.map(field => [field, 0]));
  const titleCounts = new Map(titles.map(title => [title, new Map(fields.map(field => [field, 0]))]));
  const pairs = new Map();
  const seen = new Set();
  for (const { id, field, assigned } of syllabi) {
    requireThat(text(id) && !seen.has(id) && fieldCounts.has(field) && list(assigned, titles.length) &&
      assigned.every(title => titleCounts.has(title)) && distinct(assigned), 'Invalid or duplicate syllabus');
    seen.add(id);
    fieldCounts.set(field, fieldCounts.get(field) + 1);
    const ordered = [...assigned].sort();
    for (const [i, title] of ordered.entries()) {
      const counts = titleCounts.get(title);
      counts.set(field, counts.get(field) + 1);
      for (const other of ordered.slice(i + 1)) {
        const key = JSON.stringify([title, other]);
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
      }
    }
  }
  const sampledFields = fields.filter(field => fieldCounts.get(field) > 0);
  requireThat(sampledFields.length, 'No sampled syllabi');
  const rows = titles.map(title => {
    const counts = titleCounts.get(title);
    return { title, syllabusCount: [...counts.values()].reduce((sum, count) => sum + count, 0),
      fieldCoverage: fields.map(field => ({ field, assigned: counts.get(field), sampled: fieldCounts.get(field) })),
      normalizedFieldRate: sampledFields.reduce((sum, field) => sum + counts.get(field) / fieldCounts.get(field), 0) /
        sampledFields.length };
  });
  const rank = key => [...rows].sort((a, b) => b[key] - a[key]).map(row => row.title);
  return { sampleSize: seen.size, normalizedFieldDenominator: sampledFields.length, rows,
    syllabusCountOrder: rank('syllabusCount'), normalizedFieldRateOrder: rank('normalizedFieldRate'),
    coAssignments: [...pairs].map(([pair, syllabusCount]) => ({ titles: JSON.parse(pair), syllabusCount })) };
}

// Rank by simple undirected degree. A bridge is an edge whose removal disconnects its endpoints.
function graphMetrics(nodes, links) {
  const neighbors = new Map(nodes.map(node => [node, new Set()]));
  const edges = [];
  for (const [a, b] of links) {
    if (a === b || neighbors.get(a).has(b)) continue;
    neighbors.get(a).add(b);
    neighbors.get(b).add(a);
    edges.push([a, b]);
  }
  const bridges = edges.filter(([a, b]) => {
    const visited = new Set([a]);
    const pending = [a];
    while (pending.length) {
      const current = pending.pop();
      for (const neighbor of neighbors.get(current)) {
        if (current === a && neighbor === b || visited.has(neighbor)) continue;
        if (neighbor === b) return false;
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
    return true;
  });
  const degreeOrder = [...neighbors].map(([id, adjacent]) => ({ id, degree: adjacent.size }))
    .sort((a, b) => b.degree - a.degree);
  return { degreeOrder, bridges, bridgeCount: bridges.length };
}

export function replayPatentFamilies(bytes, sha256) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length <= 16384, 'Expected at most 16 KiB of held patent bytes');
  requireThat(createHash('sha256').update(bytes).digest('hex') === sha256, 'Patent snapshot SHA-256 mismatch');
  const { schemaVersion, publications, citations } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  requireThat(schemaVersion === 1 && list(publications, 48) && publications.length && list(citations, 192),
    'Invalid patent snapshot');
  const byPublication = new Map();
  for (const { id, family } of publications) {
    requireThat(text(id) && text(family) && !byPublication.has(id), 'Invalid or duplicate publication');
    byPublication.set(id, family);
  }
  const directed = citations.map(({ citing, cited }, index) => {
    requireThat(byPublication.has(citing) && byPublication.has(cited) && citing !== cited, 'Invalid directed citation');
    return { citing, cited, locator: { sha256, pointer: `/citations/${index}` } };
  });
  const links = directed.map(({ citing, cited }) => [citing, cited]);
  const publicationGraph = graphMetrics([...byPublication.keys()], links);
  const familyGraph = graphMetrics([...new Set(byPublication.values())], links.map(link => link.map(id => byPublication.get(id))));
  return { directed, publicationGraph, familyGraph, bridgeDelta: familyGraph.bridgeCount - publicationGraph.bridgeCount,
    technicalSupport: 'not-inferred' };
}
