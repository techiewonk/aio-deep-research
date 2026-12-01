import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 500;
const timestamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/Z$/, '.000Z');

function rows(value, label, min = 0) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= 32 &&
    value.every(row => row && typeof row === 'object' && !Array.isArray(row)), `Invalid ${label} rows`);
  return value;
}

function ids(values, label) {
  requireThat(Array.isArray(values) && values.length <= 32 && values.every(token) &&
    new Set(values).size === values.length, `Invalid or repeated ${label} IDs`);
  return values;
}

function index(value, label, min = 0) {
  const entries = rows(value, label, min);
  ids(entries.map(row => row.id), label);
  return new Map(entries.map(row => [row.id, row]));
}

function cite(ref) {
  requireThat(ref && token(ref.source) && token(ref.revision) && text(ref.locator), 'Invalid evidence locator');
  return { source: ref.source, revision: ref.revision, locator: ref.locator };
}

export function mapResearchFlow({ revision, nodes, edges }) {
  requireThat(token(revision), 'Invalid map revision');
  const endpoints = index(nodes, 'node', 2);
  const mappedNodes = [...endpoints.values()].map(({ id, boundary, kind, anchor }) => {
    requireThat(token(boundary) && ['importer', 'raw', 'redacted'].includes(kind), 'Invalid node kind or trust boundary');
    return { id, kind, boundary, anchor: cite(anchor) };
  });
  const outputs = [...index(edges, 'edge', 1).values()].map(({ id, from, to, owner, control }) => {
    const source = endpoints.get(from);
    const destination = endpoints.get(to);
    requireThat(source?.kind === 'importer' && destination && ['raw', 'redacted'].includes(destination.kind),
      'An edge must link an importer to a declared output');
    const evidence = control === null ? null : cite(control);
    requireThat(owner === null || token(owner), 'Invalid control owner');
    const blockers = [];
    if (owner === null) blockers.push('missing-owner');
    if (!evidence) blockers.push('missing-control-evidence');
    else if (evidence.revision !== revision) blockers.push('stale-control-evidence');
    return { id, from, to, crossesBoundary: source.boundary !== destination.boundary,
      owner, evidence, blockers, status: blockers.length ? 'blocked' : 'documented-not-authorized' };
  });
  requireThat(mappedNodes.filter(node => node.kind !== 'importer').every(node => outputs.some(edge => edge.to === node.id)),
    'Every declared destination needs an edge');
  return { revision, nodes: mappedNodes, edges: outputs, exportPerformed: false };
}

export function prepareIncidentHandoff({ exportId, severity, timeline, custody, unknowns, escalationOwner,
  notificationOwner, institutionalAuthority }) {
  requireThat([exportId, severity, escalationOwner, institutionalAuthority].every(token) &&
    (notificationOwner === null || token(notificationOwner)), 'Invalid incident routing');
  const facts = [...index(timeline, 'event', 1).values()].map(({ id, at, fact, evidence }) => {
    requireThat(timestamp(at) && text(fact), 'Invalid event fact or timestamp');
    return { id, at, fact, evidence: cite(evidence) };
  }).sort((a, b) => a.at.localeCompare(b.at));
  const held = rows(custody, 'custody', 1).map(({ holder, at, evidence }) => {
    requireThat(token(holder) && timestamp(at), 'Invalid custody record');
    return { holder, at, evidence: cite(evidence) };
  });
  const unresolved = [...index(unknowns, 'unknown').values()].map(({ id, issue, evidence }) => {
    requireThat(text(issue), 'Invalid uncertainty');
    return { id, issue, evidence: cite(evidence), state: 'unknown' };
  });
  return { exportId, declaredSeverity: severity, timeline: facts, custody: held, unknowns: unresolved,
    escalationOwner, notification: { owner: notificationOwner, ownerGap: notificationOwner === null,
      decision: 'pending', sent: false }, disposition: { authority: institutionalAuthority, status: 'required' } };
}

const privacyStates = new Map([
  ['verification', ['current', 'open']], ['retention-exception', ['current', 'uncertain']],
  ['processor-exhibit', ['current', 'missing']], ['inventory', ['current', 'missing']],
  ['processor-terms', ['current', 'missing']], ['access-risk', ['mitigated', 'unresolved']],
  ['reidentification-risk', ['mitigated', 'unresolved']],
]);

export function preparePrivacyHandoff({ id, activity, authority, owner, dueAt, processor, rules, items }) {
  requireThat([id, authority, owner].every(token) && timestamp(dueAt) &&
    ['deletion-request', 'transfer-review', 'linkage-review'].includes(activity) &&
    (activity === 'linkage-review' ? processor === null : token(processor)), 'Invalid privacy review routing');
  const ruleIndex = index(rules, 'rule', 1);
  const findings = [...index(items, 'privacy item', 1).values()].map(row => {
    requireThat(privacyStates.get(row.kind)?.includes(row.state) && token(row.owner) && timestamp(row.dueAt),
      'Invalid privacy evidence state or follow-up');
    const ruleRefs = ids(row.ruleIds, 'applicable rule').map(ruleId => {
      requireThat(ruleIndex.has(ruleId), 'Unknown supplied rule');
      return { id: ruleId, evidence: cite(ruleIndex.get(ruleId).evidence) };
    });
    requireThat(ruleRefs.length > 0, 'Missing supplied rule reference');
    return { id: row.id, kind: row.kind, state: row.state, owner: row.owner, dueAt: row.dueAt,
      evidence: cite(row.evidence), rules: ruleRefs };
  });
  const open = findings.filter(row => !['current', 'mitigated'].includes(row.state));
  const escalation = open.filter(row => row.kind.endsWith('-risk')).map(row => ({
    itemId: row.id, authority, owner: row.owner, dueAt: row.dueAt, evidence: row.evidence,
  }));
  return { id, activity, authority, processor, owner, dueAt, findings, openItems: open.map(row => row.id), escalation,
    review: 'open', complianceDetermined: false, deletionPerformed: false, transferPerformed: false };
}

export function reviewAgreementPackage({ id, activeRevision, priorRevision = null, revisions, expectedClauses, suppliedExhibits,
  paraphrases, annotations, qualifiedReviewer }) {
  const versions = index(revisions, 'revision', 1);
  const clauseSets = new Map([...versions.values()].map(({ id: revision, clauses }) => [revision,
    new Map([...index(clauses, 'clause').values()].map(clause => {
      requireThat(text(clause.locator) && text(clause.text) && typeof clause.ambiguous === 'boolean', 'Invalid clause excerpt');
      return [clause.id, { id: clause.id, revision, locator: clause.locator, text: clause.text,
        ambiguous: clause.ambiguous, exceptions: ids(clause.exceptions, 'exception'), exhibits: ids(clause.exhibits, 'exhibit') }];
    }))]));
  const current = clauseSets.get(activeRevision);
  requireThat(token(id) && current && token(qualifiedReviewer), 'Invalid agreement review routing');
  const prior = clauseSets.get(priorRevision);
  requireThat(priorRevision === null || (prior && priorRevision !== activeRevision), 'Invalid comparison revision');
  const clauseChanges = [];
  for (const clause of current.values()) {
    const previous = prior?.get(clause.id);
    if (previous && previous.text !== clause.text) clauseChanges.push({ prior: previous, current: clause });
  }
  const supplied = new Set(ids(suppliedExhibits, 'supplied active exhibit'));
  const followup = [];
  for (const clauseId of ids(expectedClauses, 'expected clause')) {
    if (!current.has(clauseId)) followup.push({ kind: 'clause-not-found', clauseId, revision: activeRevision });
  }
  for (const clause of current.values()) {
    if (clause.ambiguous) followup.push({ kind: 'ambiguous-clause', clause });
    for (const exhibit of clause.exhibits) {
      if (!supplied.has(exhibit)) followup.push({ kind: 'missing-exhibit', exhibit, clause });
    }
  }
  for (const { clauseId, text: summary, exceptions } of rows(paraphrases, 'paraphrase')) {
    const clause = current.get(clauseId);
    requireThat(clause && text(summary), 'Invalid paraphrase or clause reference');
    const represented = new Set(ids(exceptions, 'represented exception'));
    const omittedExceptions = clause.exceptions.filter(exception => !represented.has(exception));
    if (omittedExceptions.length) followup.push({ kind: 'paraphrase-loses-exception', summary, omittedExceptions, clause });
  }
  const reviews = [...index(annotations, 'annotation').values()].map(({ id: reviewId, reviewer, revision, clauseId, position }) => {
    const clause = clauseSets.get(revision)?.get(clauseId);
    requireThat(clause && token(reviewer) && token(position), 'Invalid review or clause reference');
    const status = revision === activeRevision ? 'current' : 'stale';
    return { id: reviewId, reviewer, position, status, carriesForward: status === 'current', clause };
  });
  const activeByClause = new Map();
  for (const review of reviews.filter(row => row.status === 'current')) {
    const peers = activeByClause.get(review.clause.id) ?? new Map();
    requireThat(!peers.has(review.reviewer), 'Duplicate current review for clause and reviewer');
    peers.set(review.reviewer, review);
    activeByClause.set(review.clause.id, peers);
  }
  const adjudication = [];
  for (const [clauseId, peers] of activeByClause) {
    const positions = [...peers.values()];
    if (new Set(positions.map(review => review.position)).size > 1) {
      adjudication.push({ clause: current.get(clauseId), annotationIds: positions.map(review => review.id),
        status: 'unresolved', owner: qualifiedReviewer });
    }
  }
  return { id, activeRevision, clauseChanges, reviews, adjudication,
    followup: followup.map(item => ({ ...item, reviewer: qualifiedReviewer, status: 'pending' })),
    transfer: { status: 'hold', review: 'pending', reviewer: qualifiedReviewer, authorized: false, performed: false } };
}

export function readBundledGovernanceCase() {
  const doc = readFileSync(new URL('../assets/research-flow-and-governance-handoffs.md', import.meta.url), 'utf8');
  const fixture = /^```json\r?\n([\s\S]+?)^```$/m.exec(doc);
  if (!fixture) throw new Error('Missing bundled governance case');
  return JSON.parse(fixture[1]);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { flow, incident, privacy, agreement } = readBundledGovernanceCase();
  console.log(JSON.stringify({ flow: mapResearchFlow(flow), incident: prepareIncidentHandoff(incident),
    privacy: privacy.map(preparePrivacyHandoff), agreement: reviewAgreementPackage(agreement) }, null, 2));
}
