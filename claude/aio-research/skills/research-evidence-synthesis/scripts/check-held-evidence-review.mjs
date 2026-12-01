// Pure checks on held, fictional records. Interpretations and source roles are declared by the caller.
import { createHash } from 'node:crypto';
import { adjudicate, scopedBrief } from './check-revision-bound-evidence-and-citation-admission.mjs';

const text = value => typeof value === 'string' && value.length <= 4000 && value.trim().length > 0;
const year = value => Number.isSafeInteger(value) && value > 0 && value <= 9999;
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function index(rows, validate) {
  requireValue(Array.isArray(rows) && rows.length > 0 && rows.length <= 64, 'Expected a bounded record list');
  const byId = new Map();
  for (const row of rows) {
    requireValue(text(row?.id) && !byId.has(row.id) && validate(row), 'Invalid or duplicate record');
    byId.set(row.id, row);
  }
  return byId;
}
// Match the extraction readingLedger locator for one full-text theme, without its ledger.
function exact({ source, line, quote }) {
  const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
  requireValue(id(source?.sourceId) && id(source.version) && typeof source.text === 'string', 'Invalid held text');
  const bytes = Buffer.from(source.text);
  const sha256 = source.sha256;
  requireValue(bytes.length <= 1024 * 1024 && createHash('sha256').update(bytes).digest('hex') === sha256,
    'Invalid or mismatched snapshot');
  requireValue(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) === source.text,
    'Held text must round-trip as UTF-8');
  const body = source.text.split(/\r?\n/);
  requireValue(Number.isSafeInteger(line) && line >= 1 && typeof quote === 'string' && quote.trim() &&
    body[line - 1] === quote, 'Expected exact held passage');
  return { sourceId: source.sourceId, version: source.version, sha256, line, quote };
}

export function closeReading({ readings, laterContext }) {
  requireValue(Array.isArray(readings) && readings.length === 2 && year(laterContext.year) &&
    text(laterContext.proposedInference), 'Expected two readings and dated context');
  const interpretations = [...index(readings, r => year(r.year) && text(r.inference)).values()]
    .map(r => ({ id: r.id, primaryYear: r.year, text: exact(r.passage), inference: r.inference }));
  const [a, b] = interpretations;
  requireValue(a.inference !== b.inference && (a.text.sourceId !== b.text.sourceId || a.text.line !== b.text.line),
    'Expected different readings and passage locators');
  requireValue(interpretations.every(r => laterContext.year > r.primaryYear), 'Context is not later than both passages');
  const context = exact(laterContext.passage);
  requireValue(interpretations.every(r => r.text.sourceId !== context.sourceId), 'Expected a separate contextual source');
  return { interpretations, context: { text: context, year: laterContext.year, role: 'later-context-only' },
    rejectedInference: { inference: laterContext.proposedInference, reason: 'later-context-does-not-establish-earlier-meaning' } };
}

export function detailCoverage({ details }) {
  const classes = ['adverse-finding', 'exposure-boundary', 'dependency'];
  const records = [...index(details, r => classes.includes(r.category) &&
    (r.summary !== null || text(r.omissionReason))).values()];
  requireValue(classes.every(category => records.some(r => r.category === category)), 'Missing required detail category');
  return records.map(r => ({ id: r.id, category: r.category, source: exact(r.source),
    summary: r.summary === null ? null : exact(r.summary), status: r.summary === null ? 'omitted' : 'retained',
    omissionReason: r.summary === null ? r.omissionReason : null }));
}

export function publishedComparison({ tables, contrasts }) {
  requireValue(Array.isArray(tables) && tables.length === 2, 'Expected two versioned tables');
  const [left, right] = [...index(tables, t => text(t.version)).values()].map(t => ({
    id: t.id, version: t.version, rows: index(t.rows, r => text(r.locator) && text(r.label) &&
      ['single', 'merged'].includes(r.definitionStatus) && typeof r.sparse === 'boolean' &&
      (r.count === null || (Number.isSafeInteger(r.count) && r.count >= 0)))
  }));
  function row(table, id) {
    const found = table.rows.get(id);
    requireValue(found, 'Unknown table row');
    const { locator, label, definitionStatus, sparse, count } = found;
    return { tableId: table.id, version: table.version, rowId: id, locator, label, definitionStatus, sparse, count };
  }
  return [...index(contrasts, r => text(r.leftId) && text(r.rightId)).values()].map(c => {
    const a = row(left, c.leftId), b = row(right, c.rightId);
    const reasons = [];
    if ([a, b].some(r => r.count === null)) reasons.push('undisclosed-count');
    if ([a, b].some(r => r.sparse)) reasons.push('sparse-category');
    if ([a, b].some(r => r.definitionStatus === 'merged')) reasons.push('merged-label');
    if (a.label !== b.label) reasons.push('different-labels');
    return { id: c.id, left: a, right: b, reasons, contrast: reasons.length ? 'withheld' : 'not-assessed',
      equivalence: 'not-inferred' };
  });
}

export function capabilityBrief({ claim, excerpts, proposedRecommendation }) {
  requireValue(text(claim) && text(proposedRecommendation), 'Expected a claim and its dependent recommendation');
  const classes = ['public-manual', 'fixture-authorized-note'];
  const evidence = [...index(excerpts, r => classes.includes(r.sourceClass) && ['supports', 'opposes'].includes(r.stance)).values()]
    .map(({ id, sourceClass, stance, passage }) => ({ id, sourceClass, stance, passage: exact(passage) }));
  requireValue(classes.every(c => evidence.some(r => r.sourceClass === c)), 'Missing source class');
  const disputed = evidence.some(r => r.stance === 'supports' && evidence.some(other =>
    other.stance === 'opposes' && other.sourceClass !== r.sourceClass && other.passage.sourceId !== r.passage.sourceId));
  return { claim, evidence, status: disputed ? 'disputed' : 'not-adjudicated',
    dependentRecommendation: { proposed: proposedRecommendation, status: disputed ? 'withheld' : 'not-assessed' } };
}

export function policyBrief({ windows, targetScope, excerpts, proposedRecommendation, unresolvedCheck }) {
  const classes = ['ordinance', 'news-account', 'local-dataset'];
  requireValue(text(proposedRecommendation) && text(unresolvedCheck), 'Expected a proposed next step and a reversal check');
  const observations = [...index(excerpts, r => classes.includes(r.sourceClass) && text(r.authority)).values()]
    .map(({ id, sourceClass, authority, stance, scope, windowId, on, passage }) => {
      const { sourceId, version, sha256, line, quote } = exact(passage);
      return { id, sourceClass, authority, stance, scope, windowId, on, sourceId, version, sourceSha256: sha256,
        locator: `line ${line}`, excerpt: quote };
    });
  requireValue(classes.every(c => observations.some(r => r.sourceClass === c)), 'Missing source class');
  const result = scopedBrief({ windows, targetScope, observations });
  requireValue(result.missing.length && result.strongestAlternatives.length, 'Expected incomplete coverage and opposition in scope');
  const supports = observations.filter(r => r.scope === targetScope && r.stance === 'supports');
  requireValue(supports.length, 'Expected supporting evidence in scope');
  return { ...result, targetScope, discrepancy: { supportingIds: supports.map(r => r.id),
    opposingIds: result.strongestAlternatives.map(r => r.id) },
    scopedRecommendation: { scope: targetScope, proposed: proposedRecommendation, status: 'provisional-for-review' },
    unresolvedCheck: { description: unresolvedCheck, windowIds: result.missing.map(w => w.id), couldReverse: true },
    stoppingReason: 'supplied-excerpts-only; missing-window-unresolved' };
}

// Narrow confidence transition for a shared supporting basis and unresolved independent contradiction.
export function confidenceLedger({ prior, sources, findings, propositions }) {
  requireValue(prior?.rating === 'moderate' && text(prior.revision) && text(prior.claimId) && text(prior.rationale),
    'Expected a revision-bound moderate prior');
  const result = adjudicate({ sources, findings, propositions });
  const claim = result.claims.find(c => c.id === prior.claimId);
  requireValue(claim && !result.unsupported.some(r => r.claimId === prior.claimId), 'Claim or its evidence basis unavailable');
  const contributions = result.families.flatMap(family => {
    const rows = claim.evidence.filter(r => family.includes(r.sourceId));
    return rows.length ? [{ basisFamily: family, evidence: rows }] : [];
  });
  const support = contributions.filter(g => g.evidence.some(r => r.disposition === 'declared-support'));
  const supportCohorts = new Set(support.flatMap(g => g.evidence.map(r => r.cohort)));
  const contradictions = contributions.filter(g => !support.includes(g)).flatMap(g =>
    g.evidence.filter(r => r.disposition === 'same-scope-contradiction' && !supportCohorts.has(r.cohort)));
  requireValue(support.some(g => new Set(g.evidence.filter(r => r.disposition === 'declared-support')
    .map(r => r.sourceId)).size >= 2) && contradictions.length, 'Expected shared support and a separate same-scope contradiction');
  return { prior, contributions, unresolvedContradictions: contradictions,
    final: { rating: 'low', rationale: 'Reports sharing a declared evidence basis contribute once; a separate same-scope contradiction remains unresolved.' } };
}
