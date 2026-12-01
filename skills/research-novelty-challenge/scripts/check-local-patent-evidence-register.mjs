import { createHash } from 'node:crypto';

const text = value => typeof value === 'string' && value.isWellFormed() && value.length <= 4096 && value.trim() !== '';
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/u.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function requireRecord(ok, message) {
  if (!ok) throw new TypeError(message);
}

function list(rows, label) {
  requireRecord(Array.isArray(rows) && rows.length <= 256, `Expected a bounded ${label} list.`);
  return rows;
}

function index(rows, key, label) {
  const result = new Map();
  for (const row of rows) {
    const id = key(row);
    requireRecord(!result.has(id), `Duplicate ${label}.`);
    result.set(id, row);
  }
  return result;
}

function source({ sourceId, locator, excerpt, revisionSha256 } = {}) {
  requireRecord(token(sourceId) && text(locator) && text(excerpt) &&
    revisionSha256 === createHash('sha256').update(excerpt, 'utf8').digest('hex'), 'Missing evidence locator or invalid excerpt pin.');
  return { sourceId, locator, excerpt, revisionSha256 };
}

function observation({ value, evidence } = {}) {
  requireRecord(text(value), 'Missing recorded value.');
  return { value, evidence: source(evidence) };
}

function member({ type, jurisdiction, publicationId, familyId, title, classifications, assignees, status, claims, ownershipDispute }, asOf) {
  requireRecord(['design', 'utility'].includes(type) && token(jurisdiction) && token(publicationId) && token(familyId) &&
    text(title), 'Invalid patent identity or missing supplied family ID.');
  requireRecord(date(status?.capturedOn) && status.capturedOn <= asOf, 'Invalid register capture date.');
  const claimRows = list(claims, 'claim').map(({ number, evidence }) => {
    requireRecord(Number.isSafeInteger(number) && number > 0, 'Invalid claim number.');
    return { number, evidence: source(evidence) };
  });
  index(claimRows, row => row.number, 'claim number');
  return {
    id: `${type}:${jurisdiction}:${publicationId}`, type, jurisdiction, publicationId, familyId, title,
    status: { capturedOn: status.capturedOn, ...observation(status) },
    classifications: list(classifications, 'classification').map(observation),
    assignees: list(assignees, 'assignee').map(observation), claims: claimRows,
    ownership: { state: 'unresolved', dispute: ownershipDispute == null ? null : observation(ownershipDispute) },
    applicability: 'unreviewed',
  };
}

function coverageRow({ state, reason, evidence } = {}) {
  requireRecord(['incomplete', 'no-gap-recorded'].includes(state) && text(reason), 'Invalid coverage observation.');
  return { state, reason, evidence: source(evidence) };
}

function citationRow({ from, paperId, evidence }, byId) {
  requireRecord(byId.has(from) && (paperId === null || token(paperId)), 'Invalid patent-to-paper reference.');
  return { from, to: paperId === null ? null : `paper:${paperId}`, type: 'patent-to-paper',
    state: paperId === null ? 'unresolved' : 'linked-in-export', evidence: source(evidence) };
}

// Replay only supplied evidence. A local excerpt pin is not external verification.
export function buildPatentRegister({ asOf, records, coverage, citations }) {
  requireRecord(date(asOf), 'Invalid report date.');
  const { from, through } = coverage?.register ?? {};
  requireRecord(date(from) && date(through) && from <= through && through <= asOf, 'Invalid register coverage window.');
  const rows = list(records, 'patent').map(row => member(row, asOf));
  const byId = index(rows, row => row.id, 'typed patent ID');
  const families = new Map();
  for (const row of rows) {
    if (!families.has(row.familyId)) families.set(row.familyId, []);
    families.get(row.familyId).push(row);
  }
  return {
    schemaVersion: 1, kind: 'local-patent-evidence-register', asOf,
    familyCount: families.size, families: [...families].map(([id, members]) => ({ id, members })),
    citations: list(citations, 'citation').map(row => citationRow(row, byId)),
    coverage: { register: { from, through, ...coverageRow(coverage.register) },
      classification: coverageRow(coverage.classification), nonPatentIndex: coverageRow(coverage.nonPatentIndex) },
    imageSearch: 'unperformed', ownership: 'unresolved', applicability: 'unreviewed', freedomToOperate: 'not-assessed',
  };
}

// Traversal is over an explicit local tree, not a classification search.
export function replayClassification({ rootId, classes, neighborIds }) {
  const rows = list(classes, 'class').map(({ id, parentId, evidence, records }) => {
    requireRecord(token(id) && (parentId === null || token(parentId)), 'Invalid class or parent ID.');
    const entries = list(records, 'class record').map(({ id, eligible, evidence }) => {
      requireRecord(token(id) && typeof eligible === 'boolean', 'Expected a recorded eligibility flag.');
      return { id, eligible, evidence: source(evidence) };
    });
    index(entries, row => row.id, 'class record ID');
    return { id, parentId, evidence: source(evidence), records: entries };
  });
  const byId = index(rows, row => row.id, 'class ID');
  requireRecord(byId.has(rootId), 'Unknown traversal root.');
  const children = new Map(rows.map(row => [row.id, []]));
  const validated = new Set();
  for (const row of rows) {
    if (row.parentId !== null) {
      requireRecord(byId.has(row.parentId), 'Unknown class parent.');
      children.get(row.parentId).push(row.id);
    }
    const path = new Set();
    for (let current = row; current && !validated.has(current.id); current = byId.get(current.parentId)) {
      requireRecord(!path.has(current.id), 'Cyclic class hierarchy.');
      path.add(current.id);
    }
    for (const id of path) validated.add(id);
  }
  const pending = [rootId];
  const visited = new Set();
  while (pending.length) {
    const id = pending.pop();
    visited.add(id);
    pending.push(...[...children.get(id)].reverse());
  }
  const neighbors = list(neighborIds, 'neighbor');
  requireRecord(new Set(neighbors).size === neighbors.length, 'Duplicate boundary class.');
  const excludedNeighbors = neighbors.map(id => {
    requireRecord(byId.has(id) && !visited.has(id), 'Boundary class must be known and outside traversal.');
    const { parentId, evidence, records } = byId.get(id);
    return { id, parentId, evidence, reason: 'outside-selected-subtree', eligibleRecords: records.filter(row => row.eligible) };
  });
  return { rootId, traversal: [...visited].map(id => byId.get(id)), excludedNeighbors };
}

// Only replay declared mappings. Never infer a feature match or legal clearance.
export function buildPatentClaimMap(input, features) {
  const register = buildPatentRegister(input);
  const members = new Map(register.families.flatMap(family => family.members).map(row => [row.id, row]));
  const rows = list(features, 'feature').map(({ id, matches }) => {
    requireRecord(token(id), 'Invalid feature ID.');
    const claims = list(matches, 'feature match').map(({ memberId, claimNumber }) => {
      const claim = members.get(memberId)?.claims.find(row => row.number === claimNumber);
      requireRecord(claim, 'Feature match needs an exact member and numbered claim.');
      return { memberId, claimNumber, evidence: claim.evidence };
    });
    index(claims, row => `${row.memberId}:${row.claimNumber}`, 'feature claim match');
    return { id, state: claims.length ? 'mapped-in-export' : 'unresolved', claims };
  });
  index(rows, row => row.id, 'feature ID');
  return { register, features: rows };
}
