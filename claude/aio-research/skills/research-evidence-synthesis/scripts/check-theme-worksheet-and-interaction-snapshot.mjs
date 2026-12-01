import { createHash } from 'node:crypto';

const pin = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const require = (condition, message) => { if (!condition) throw new Error(message); };
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 4096;
const isPin = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const oneOf = (value, ...allowed) => allowed.includes(value);
function index(rows, label) {
  require(Array.isArray(rows) && rows.length <= 32, `Invalid ${label} list`);
  const byId = new Map();
  for (const row of rows) {
    require(row && text(row.id) && !byId.has(row.id), `Invalid or duplicate ${label} ID`);
    byId.set(row.id, row);
  }
  return byId;
}
function resolve(ids, byId, label) {
  require(Array.isArray(ids) && ids.length <= 32 && new Set(ids).size === ids.length &&
    ids.every(id => byId.has(id)), `Invalid ${label} links`);
  return ids.map(id => byId.get(id));
}

export const outlinePin = outline => pin(outline.map(({ id, title }) => [id, title]));
export const sectionPin = (outlineSha256, sectionId, passages) => pin([outlineSha256, sectionId,
  passages.map(({ id, workId, sourceSha256, locator, excerpt, stance }) => [id, workId, sourceSha256, locator, excerpt, stance])]);

export function surveyWorksheet({ outline, outlineSha256, sections, searches, cap, passages, chain, comparison }) {
  const headings = index(outline, 'outline');
  require(headings.size > 0 && outline.every(row => text(row.title)) && outlinePin(outline) === outlineSha256,
    'Frozen outline mismatch');
  const sectionRows = index(sections, 'section');
  require(sectionRows.size === headings.size && sections.every(row => headings.has(row.id)), 'Outline section mismatch');
  index(searches, 'search');
  const passageRows = index(passages, 'passage');
  require(passages.every(row => text(row.workId) && isPin(row.sourceSha256) && text(row.locator) &&
    text(row.excerpt) && oneOf(row.stance, 'supporting', 'contrary')), 'Invalid passage attribution');
  require(Number.isInteger(cap) && cap > 0 && cap <= 32, 'Invalid search cap');
  const searchStatus = searches.map(({ id, sectionId, source, query, terminal, count, failure }) => {
    require(headings.has(sectionId) && text(source) && text(query), 'Invalid search binding');
    if (terminal === true && Number.isSafeInteger(count) && count >= 0 && failure === null) {
      return { id, sectionId, source, query, count, status: count === 0 ? 'empty' : 'hits' };
    }
    require(terminal === false && count === null && (text(failure) || failure === null), 'Invalid search outcome');
    return { id, sectionId, source, query, count, failure, status: failure === null ? 'unrun' : 'failed' };
  });
  const attempts = searchStatus.filter(row => row.status !== 'unrun').length;
  require(attempts <= cap, 'Search cap exceeded');
  const atCap = attempts === cap;
  const worksheet = outline.map(({ id, title }) => {
    const { passageIds, minimumWorks, approval, followUpId } = sectionRows.get(id);
    const citations = resolve(passageIds, passageRows, 'section passage');
    const currentSha256 = sectionPin(outlineSha256, id, citations);
    require(approval === null || isPin(approval), 'Invalid held approval pin');
    require(Number.isInteger(minimumWorks) && minimumWorks > 0 && minimumWorks <= 32, 'Invalid theme threshold');
    const distinctWorks = new Set(citations.map(row => row.workId)).size;
    const thin = distinctWorks < minimumWorks;
    const followUp = searchStatus.find(row => row.id === followUpId);
    if ((atCap && thin) || followUpId !== null) {
      require(followUp?.sectionId === id && followUp.status === 'unrun', 'Missing same-theme unrun follow-up');
    }
    const approvalStatus = approval === null ? 'not-recorded' : approval === currentSha256 ? 'current' : 'stale';
    const unanswered = searchStatus.some(row => row.sectionId === id && oneOf(row.status, 'unrun', 'failed'));
    return { id, title, citations, currentSha256, approvalStatus, distinctWorks, coverage: thin ? 'thin' : 'meets-toy-threshold',
      followUpId, status: thin || unanswered || approvalStatus !== 'current' ? 'open' : 'approved' };
  });

  // Only a two-edge discovery handoff, not a citation index or an inference about stance.
  const { seedId, edges } = chain;
  require(text(seedId) && Array.isArray(edges) && edges.length === 2, 'Invalid two-edge chain');
  const [backward, forward] = edges;
  require(edges.every(edge => edge && text(edge.citing) && text(edge.cited) && text(edge.locator) &&
    edge.citing !== edge.cited) && backward.citing === seedId && forward.cited === backward.cited &&
    forward.citing !== seedId, 'Invalid citing-to-cited orientation');
  const theme = worksheet.find(row => row.id === comparison.sectionId);
  const [supporting, contrary] = resolve([comparison.supportingId, comparison.contraryId], passageRows, 'comparison passage');
  require(theme && theme.citations.includes(supporting) && theme.citations.includes(contrary) &&
    supporting.workId === seedId && supporting.stance === 'supporting' &&
    contrary.workId === forward.citing && contrary.stance === 'contrary', 'Comparison is not attributed to the seed and discovered work');
  return { outlineSha256, atCap, attempts, cap, searches: searchStatus, sections: worksheet,
    comparison: { sectionId: theme.id, supporting, contrary }, discovery: { seedId, edges: edges.map(edge => ({
      citing: edge.citing, cited: edge.cited, locator: edge.locator, use: 'discovery-only',
    })) }, packetStatus: worksheet.some(row => row.status === 'open') ? 'held' : 'approvals-current' };
}

export function interactionEvidence({ snapshotSha256, release, denominatorSize, pairs, evidence }) {
  require(isPin(snapshotSha256) && text(release), 'Invalid snapshot or release');
  const pairRows = index(pairs, 'candidate pair');
  const records = index(evidence, 'evidence');
  require(Number.isInteger(denominatorSize) && denominatorSize > 0 && pairRows.size === denominatorSize,
    'Candidate denominator mismatch');
  const used = new Set();
  const endpointKeys = new Set();
  const rows = pairs.map(({ id, from, to, unmappedIds, coverage, evidenceIds }) => {
    const endpointKey = JSON.stringify([from, to]);
    require(text(from) && text(to) && from !== to && !endpointKeys.has(endpointKey), 'Invalid or duplicate directed endpoints');
    endpointKeys.add(endpointKey);
    require(Array.isArray(unmappedIds) && unmappedIds.length <= 2 && new Set(unmappedIds).size === unmappedIds.length &&
      unmappedIds.every(value => value === from || value === to), 'Invalid unmapped endpoint IDs');
    require(oneOf(coverage, 'available', 'unavailable'), 'Invalid coverage');
    const linked = resolve(evidenceIds, records, 'edge evidence');
    for (const row of linked) {
      require(row.pairId === id && !used.has(row.id) && text(row.type) && text(row.locator) && text(row.release) &&
        oneOf(row.stance, 'supports', 'contradicts') && oneOf(row.review, 'corroborated', 'provisional'),
      'Invalid or misbound evidence record');
      used.add(row.id);
    }
    const evidence = linked.map(({ id, type, locator, release: sourceRelease, stance, review }) => ({
      id, type, locator, release: sourceRelease, stance, review, currency: sourceRelease === release ? 'current' : 'stale',
    }));
    const current = evidence.filter(row => row.currency === 'current');
    const supports = current.filter(row => row.stance === 'supports');
    const contradicts = current.some(row => row.stance === 'contradicts');
    const status = unmappedIds.length ? 'unmapped' : coverage === 'unavailable' ? 'coverage-unavailable' :
      supports.length && contradicts ? 'conflicting' : supports.some(row => row.review === 'corroborated') ? 'supported' :
        supports.length ? 'provisional' : current.length ? 'contrary-only' : evidence.length ? 'stale-only' : 'not-assessed';
    return { id, from, to, unmappedIds: [...unmappedIds], coverage, evidence, status };
  });
  require(used.size === records.size, 'Unlinked evidence IDs');
  require(snapshotSha256 === pin([release, pairs, evidence]), 'Held snapshot mismatch');
  return { snapshotSha256, release, denominatorSize, rows,
    supportedIds: rows.filter(row => row.status === 'supported').map(row => row.id),
    quarantine: rows.filter(row => row.status === 'unmapped').map(({ id, unmappedIds }) => ({ id, unmappedIds })),
    biologicalAbsence: 'not-inferred' };
}
