// Pure local projections. Inputs describe held records, not permissions or verified source bytes.
import { mixedMatrix, contributionIntake } from './check-anchored-claims-and-measurements.mjs';
import { reportingBiasAudit } from './check-evidence-interpretation-and-disclosure.mjs';

const requireValue = (ok, message) => { if (!ok) throw new TypeError(message); };
const text = x => typeof x === 'string' && x.length > 0 && x.length <= 512 && x.trim() === x;
const id = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x);
const sha = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const anchored = row => id(row?.sourceId) && sha(row.sourceSha256) && text(row.locator);
const anchor = ({ sourceId, sourceSha256, locator }) => ({ sourceId, sourceSha256, locator });
const date = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const distinct = (rows, key = 'id', max = 128) => {
  requireValue(Array.isArray(rows) && rows.length <= max && rows.every(row => id(row?.[key])) &&
    new Set(rows.map(row => row[key])).size === rows.length, `Invalid or duplicate ${key}.`);
};
const scopeKeys = ['population', 'outcome', 'comparator', 'window'];

function normalizeNote(row) {
  requireValue(id(row.paperId) && sha(row.sourceSha256) && (row.supersedes === null || id(row.supersedes)) &&
    text(row.path) && /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.md$/.test(row.path), 'Invalid held note.');
  distinct(row.edges, 'id', 32);
  distinct(row.claims, 'id', 32);
  const edges = row.edges.map(({ id: edgeId, type, target, locator, review }) => {
    requireValue(['discusses-construct', 'authored-by'].includes(type) && id(target) && text(locator) &&
      ['reviewed', 'unreviewed'].includes(review), 'Invalid typed relation.');
    return { id: edgeId, type, target, locator, review };
  }).sort((a, b) => compare(a.id, b.id));
  const claims = row.claims.map(({ id: claimId, topic, proposition, polarity, scope, excerpt, locator }) => {
    requireValue(id(topic) && text(proposition) && ['affirms', 'denies'].includes(polarity) &&
      scopeKeys.every(key => text(scope?.[key])) && text(excerpt) && text(locator) &&
      edges.some(e => e.type === 'discusses-construct' && e.target === topic && e.review === 'reviewed'), 'Invalid or ungrounded claim.');
    return { id: claimId, topic, proposition, polarity, scope: Object.fromEntries(scopeKeys.map(key => [key, scope[key]])), excerpt, locator };
  }).sort((a, b) => compare(a.id, b.id));
  return { id: row.id, paperId: row.paperId, sourceSha256: row.sourceSha256, supersedes: row.supersedes, path: row.path, edges, claims };
}

function indexNotes(notes) {
  distinct(notes);
  requireValue(new Set(notes.map(row => row.path)).size === notes.length, 'Duplicate note path.');
  const byId = new Map(notes.map(row => [row.id, row]));
  const superseded = new Set();
  const papers = new Map();
  for (const row of notes) {
    if (!papers.has(row.paperId)) papers.set(row.paperId, []);
    papers.get(row.paperId).push(row);
    if (row.supersedes !== null) {
      const predecessor = byId.get(row.supersedes);
      requireValue(predecessor?.paperId === row.paperId && predecessor.sourceSha256 !== row.sourceSha256 &&
        !superseded.has(row.supersedes), 'Invalid predecessor or branching revision.');
      superseded.add(row.supersedes);
    }
  }
  for (const versions of papers.values()) {
    const heads = versions.filter(row => !superseded.has(row.id));
    requireValue(heads.length === 1, 'Each paper needs one current revision.');
    let size = 0;
    for (let row = heads[0]; row; row = byId.get(row.supersedes)) size++;
    requireValue(size === versions.length, 'Disconnected or cyclic revision history.');
  }
  return { superseded, papers };
}

function pagesFor(notes) {
  const { superseded, papers } = indexNotes(notes);
  const entry = row => ({ revision: row.id, path: row.path, status: superseded.has(row.id) ? 'superseded' : 'current' });
  const pages = new Map();
  for (const [paper, versions] of papers) pages.set(`papers/${paper}.md`, versions.map(entry));
  for (const row of notes) {
    for (const topic of new Set(row.edges.filter(e => e.review === 'reviewed' && e.type === 'discusses-construct').map(e => e.target))) {
      const page = `concepts/${topic}.md`;
      if (!pages.has(page)) pages.set(page, []);
      pages.get(page).push({ paperId: row.paperId, ...entry(row) });
    }
  }
  return Object.fromEntries([...pages].sort(([a], [b]) => compare(a, b)));
}

function pending(rows) {
  distinct(rows);
  return rows.map(({ id: task, topic, note, locator }) => {
    requireValue(id(topic) && text(note) && text(locator), 'Invalid pending follow-up.');
    return { id: task, topic, note, locator, status: 'pending' };
  }).sort((a, b) => compare(a.id, b.id));
}

// Import only new revisions or path changes to held revisions. The snapshot can be serialized between imports.
export function refreshClaimIndex(previous, { notes, followUps = previous?.followUps ?? [] }) {
  requireValue(previous === null || previous?.schemaVersion === 1, 'Invalid prior snapshot.');
  const prior = previous?.notes ?? [];
  distinct(prior);
  distinct(notes);
  const merged = new Map(prior.map(row => [row.id, normalizeNote(row)]));
  const before = pagesFor([...merged.values()].sort((a, b) => compare(a.id, b.id)));
  for (const raw of notes) {
    const next = normalizeNote(raw);
    const existing = merged.get(next.id);
    requireValue(!existing || JSON.stringify({ ...existing, path: next.path }) === JSON.stringify(next), 'Held revision changed; import a new revision.');
    merged.set(next.id, next);
  }
  const ordered = [...merged.values()].sort((a, b) => compare(a.id, b.id));
  const pages = pagesFor(ordered);
  const changedPages = Object.keys(pages).filter(page => JSON.stringify(before[page]) !== JSON.stringify(pages[page]));
  return { snapshot: { schemaVersion: 1, notes: ordered, followUps: pending(followUps) }, pages, changedPages };
}

export function queryClaimIndex(snapshot, { topic, author = null }) {
  requireValue(snapshot?.schemaVersion === 1 && id(topic) && (author === null || id(author)), 'Invalid claim query.');
  distinct(snapshot.notes);
  const notes = snapshot.notes.map(normalizeNote);
  const { superseded } = indexNotes(notes);
  const revisions = notes.flatMap(row => {
    const edges = row.edges.filter(e => e.review === 'reviewed' && ((e.type === 'discusses-construct' && e.target === topic) ||
      (e.type === 'authored-by' && (author === null || e.target === author))));
    if (!edges.some(e => e.type === 'discusses-construct') || (author !== null && !edges.some(e => e.type === 'authored-by'))) return [];
    return [{ paperId: row.paperId, revision: row.id, sourceSha256: row.sourceSha256, path: row.path,
      status: superseded.has(row.id) ? 'superseded' : 'current', edges, claims: row.claims.filter(claim => claim.topic === topic) }];
  });
  const claims = revisions.flatMap(row => row.claims.map(claim => ({ ...claim, paperId: row.paperId, revision: row.revision })));
  const contradicts = claims.flatMap((a, i) => claims.slice(i + 1).filter(b => a.paperId !== b.paperId &&
    a.proposition === b.proposition && a.polarity !== b.polarity && scopeKeys.every(key => a.scope[key] === b.scope[key]))
    .map(b => [a, b].map(({ revision, id: claimId }) => ({ revision, claimId }))));
  return { revisions, contradicts, followUps: pending(snapshot.followUps).filter(row => row.topic === topic) };
}

export function measurementBrief({ releases, ratings, expectedJurisdictions, outlook }) {
  distinct(releases);
  distinct(ratings);
  requireValue(Array.isArray(expectedJurisdictions) && expectedJurisdictions.length <= 128 && expectedJurisdictions.every(id) &&
    new Set(expectedJurisdictions).size === expectedJurisdictions.length && text(outlook), 'Invalid coverage scope or outlook.');
  const measures = releases.map(row => {
    requireValue(anchored(row) && expectedJurisdictions.includes(row.jurisdiction) && id(row.series) &&
      date(row.releaseDate) && date(row.asOf) && row.asOf <= row.releaseDate && text(row.coverage) &&
      text(row.unit) && Number.isFinite(row.value) && (row.supersedes === null || id(row.supersedes)), 'Invalid release.');
    const { id: releaseId, jurisdiction, series, releaseDate, asOf, coverage, unit, value, supersedes } = row;
    return { id: releaseId, jurisdiction, series, releaseDate, asOf, coverage, unit, value, supersedes, ...anchor(row) };
  }).sort((a, b) => compare(a.releaseDate, b.releaseDate) || compare(a.id, b.id));
  const superseded = new Set();
  for (const row of measures) {
    if (row.supersedes === null) continue;
    const prior = measures.find(r => r.id === row.supersedes);
    requireValue(prior && !superseded.has(prior.id) && prior.releaseDate < row.releaseDate &&
      ['jurisdiction', 'series', 'asOf', 'coverage', 'unit'].every(key => row[key] === prior[key]), 'Inconsistent release lineage.');
    superseded.add(prior.id);
  }
  const ratingMatrix = mixedMatrix(ratings.map(row => {
    requireValue(anchored(row) && expectedJurisdictions.includes(row.jurisdiction) && text(row.scale) && Number.isFinite(row.value), 'Invalid rating.');
    return { id: row.id, ...anchor(row), jurisdiction: row.jurisdiction, field: 'rating', kind: 'numeric', unit: row.scale, value: row.value };
  }));
  const incomparable = [...new Set(measures.map(row => row.series))].filter(series =>
    new Set(measures.filter(row => row.series === series).map(row => JSON.stringify([row.coverage, row.unit]))).size > 1);
  return { releases: measures.map(row => ({ ...row, status: superseded.has(row.id) ? 'superseded' : 'current' })),
    incompatibleDefinitionSeries: incomparable, ratings: ratingMatrix, pooling: 'withheld',
    missingReleases: expectedJurisdictions.filter(name => !measures.some(row => row.jurisdiction === name)).map(jurisdiction => ({ jurisdiction, status: 'unresolved' })),
    outlook: { statement: outlook, status: 'unresolved', reason: 'No supporting outlook evidence evaluated.' } };
}

export function intakeReceipts({ jobId, transferScope, exports, reviewedSupport }) {
  distinct(exports);
  distinct(reviewedSupport);
  requireValue(id(jobId) && text(transferScope) && exports.length > 0, 'Invalid held job or scope.');
  requireValue(reviewedSupport.every(row => anchored(row) && text(row.claim)), 'Expected separately anchored support records.');
  const receipts = exports.map((entry, index) => {
    requireValue(entry.jobId === jobId && entry.transferScope === transferScope && date(entry.receivedOn) &&
      (!index || entry.receivedOn >= exports[index - 1].receivedOn) &&
      (entry.stage === 'partial' || (entry.stage === 'final' && index === exports.length - 1)), 'Inconsistent held export receipt.');
    distinct(entry.contributions);
    const saved = contributionIntake(entry);
    return { id: saved.id, stage: entry.stage, receivedOn: entry.receivedOn, ...anchor(saved), claims: saved.contributions.map(row => {
      const support = reviewedSupport.find(item => item.id === row.id && item.claim === row.claim && item.sourceSha256 !== saved.sourceSha256);
      return { id: row.id, claim: row.claim, exportLocator: row.locator,
        disposition: support ? 'linked-to-held-review' : 'quarantined', support: support ? anchor(support) : null };
    }) };
  });
  return { jobId, transferScope, receipts, dispatch: 'not performed' };
}

export function auditHeldSmallStudyEffects({ studies, diagnostic }) {
  distinct(studies);
  requireValue(Array.isArray(diagnostic?.pointIds) && diagnostic.pointIds.length <= studies.length, 'Invalid diagnostic point set.');
  const eligiblePoints = studies.filter(row => row.availability === 'available' && row.status === 'assessed' &&
    Number.isFinite(row.effect) && Number.isFinite(row.spread) && row.spread > 0);
  requireValue(diagnostic.pointIds.every(point => eligiblePoints.some(row => row.id === point)), 'Expected assessed points with effect and positive spread.');
  // A local minimum gate, not a general warrant for any particular statistical test.
  const enough = diagnostic.pointIds.length >= 10;
  const supplied = enough && diagnostic.finding === 'small-study-effects-reported' && anchored(diagnostic);
  const statement = supplied ? 'Held diagnostic reports small-study effects (association only)' :
    !enough ? 'Fewer than 10 assessed points in the diagnostic' : 'No anchored qualifying result supplied';
  const audit = reportingBiasAudit({ studies, diagnostic: { pointIds: diagnostic.pointIds, status: supplied ? 'supplied' : 'withheld', reason: statement } });
  return { ...audit, diagnosticStatus: supplied ? 'supplied' : 'withheld', diagnosticSource: supplied ? anchor(diagnostic) : null,
    points: audit.points.map(point => {
      const { effect, spread } = eligiblePoints.find(row => row.id === point.id);
      return { ...point, effect, spread };
    }) };
}
