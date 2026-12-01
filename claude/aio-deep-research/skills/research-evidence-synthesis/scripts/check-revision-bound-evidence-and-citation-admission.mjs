// Local projections over held fictional records. No retrieval or external verification.
import { createHash } from 'node:crypto';
import { sourceRevisionImpact } from './check-search-coverage-and-evidence-handoffs.mjs';
import { competingClaims, conversionPlan } from './check-anchored-claims-and-measurements.mjs';

const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
const text = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 4096;
const id = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(v);
const sha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const digest = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
function dated(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false;
  const parsed = new Date(v);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === v;
}
const list = v => Array.isArray(v) && v.length <= 64;
function index(rows, label, validate = () => true) {
  requireValue(list(rows), `Invalid ${label} list`);
  const byId = new Map();
  for (const row of rows) {
    requireValue(id(row?.id) && !byId.has(row.id) && validate(row), `Invalid or duplicate ${label}`);
    byId.set(row.id, row);
  }
  return byId;
}
const anchor = row => id(row.sourceId) && sha(row.sourceSha256) && text(row.locator);
const uniqueIds = refs => list(refs) && refs.every(id) && new Set(refs).size === refs.length;
const normalized = v => v.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Fuzzy candidates guide review only; catalog identity, date, and agreed revision admit a record.
export function corpusCitationAudit({ cutoff, catalog, exports, queries, citations }) {
  requireValue(dated(cutoff), 'Invalid corpus cutoff');
  const works = index(catalog, 'catalog work', r => text(r.title) && normalized(r.title));
  index(exports, 'corpus export', r => sha(r.sha256));
  index(queries, 'title query', r => text(r.title) && normalized(r.title));
  index(citations, 'draft citation', r => id(r.workId) && sha(r.sourceSha256));
  const candidates = new Map(), dispositions = [];
  for (const batch of exports) {
    index(batch.records, 'export row', r => works.has(r.id) && sha(r.sourceSha256) && dated(r.publishedOn));
    for (const row of batch.records) {
      if (!candidates.has(row.id)) candidates.set(row.id, []);
      const entry = { ...row, exportId: batch.id, exportSha256: batch.sha256 };
      dispositions.push(entry);
      candidates.get(row.id).push(entry);
    }
  }
  const cache = new Map();
  const tokens = v => new Set(normalized(v).split(' '));
  const titleReview = queries.map(({ id, title }) => {
    const key = normalized(title);
    if (!cache.has(key)) {
      const query = tokens(title);
      const near = catalog.filter(w => {
        const other = tokens(w.title);
        return [...query].filter(t => other.has(t)).length / new Set([...query, ...other]).size >= 0.6;
      });
      const exact = near.filter(w => normalized(w.title) === key);
      const matches = exact.length ? exact : near;
      cache.set(key, { candidates: matches.map(r => r.id), status: matches.length > 1 ? 'ambiguous' :
        exact.length === 1 ? 'exact-title-only' : matches.length === 1 ? 'fuzzy-review' : 'no-match' });
    }
    return { id, ...cache.get(key) };
  });
  const revisions = new Map();
  for (const [work, rows] of candidates) {
    const agreement = new Set(rows.map(r => JSON.stringify([r.publishedOn, r.sourceSha256]))).size === 1;
    for (const row of rows) row.status = row.publishedOn > cutoff ? 'after-cutoff' : !agreement ? 'cross-index-conflict' : 'held';
    if (rows.every(r => r.status === 'held')) revisions.set(work, rows[0].sourceSha256);
  }
  const pool = [...revisions].sort(([a], [b]) => a < b ? -1 : 1);
  const poolSha256 = digest([cutoff, pool]);
  return { cutoff, dispositions, titleReview, pool, poolSha256, citations: citations.map(r => ({ ...r,
    status: r.poolSha256 !== poolSha256 ? 'stale-pool' : !revisions.has(r.workId) ? 'outside-pool' :
      revisions.get(r.workId) !== r.sourceSha256 ? 'revision-mismatch' : 'matches-held-pool',
  })) };
}

function packet(snapshot) {
  requireValue(id(snapshot.id), 'Invalid packet revision');
  const evidence = index(snapshot.evidence, 'packet evidence', r => id(r.sourceId) && sha(r.sourceSha256) &&
    (r.stance === 'failed' ? text(r.reason) : ['supporting', 'contrary'].includes(r.stance) && anchor(r) && text(r.excerpt)));
  const rows = [...evidence.values()].map(r => r.stance === 'failed' ?
    { id: r.id, sourceId: r.sourceId, sourceSha256: r.sourceSha256, stance: r.stance, reason: r.reason } :
    { id: r.id, sourceId: r.sourceId, sourceSha256: r.sourceSha256, stance: r.stance, locator: r.locator, excerpt: r.excerpt });
  const pins = new Map(rows.map(r => [r.id, digest(r)]));
  index(snapshot.claims, 'packet claim', r => uniqueIds(r.evidenceIds) && r.evidenceIds.length &&
    r.evidenceIds.every(key => evidence.has(key)) && r.evidenceIds.some(key => evidence.get(key).stance === 'supporting'));
  const claims = snapshot.claims.map(r => ({ id: r.id, exportId: snapshot.id,
    dependencies: r.evidenceIds.map(id => ({ id, sha256: pins.get(id) })),
    paragraph: r.evidenceIds.map(key => {
      const row = evidence.get(key);
      return row.stance === 'failed' ? `Unavailable (${row.sourceId}@${row.sourceSha256}): ${row.reason}` :
        `${row.stance} (${row.sourceId}@${row.sourceSha256}, ${row.locator}): ${row.excerpt}`;
    }).join('\n'),
  }));
  return { id: snapshot.id, records: [...pins].map(([id, sha256]) => ({ id, sha256 })), evidence: rows, claims };
}

export function sealPacket(snapshot) {
  const rendered = packet(snapshot);
  return { rendered, sha256: digest(rendered) };
}

export function auditPacket(before, after, renderedReceipt) {
  const prior = packet(before), current = packet(after);
  requireValue(JSON.stringify(before.claims) === JSON.stringify(after.claims), 'Use the same claim dependencies for a revision replay');
  const impact = sourceRevisionImpact(prior, current, prior.claims);
  const validPrior = renderedReceipt?.rendered && renderedReceipt.sha256 === digest(prior) &&
    digest(renderedReceipt.rendered) === renderedReceipt.sha256;
  return { ...impact, evidence: current.evidence,
    renderedStatus: !validPrior ? 'invalid-receipt' : impact.changes.length ? 'stale-packet' : 'evidence-current' };
}

export function sessionManifest(manifest) {
  requireValue(id(manifest.id) && manifest.schemaVersion === 1 && uniqueIds(manifest.required) && manifest.required.length &&
    (manifest.decision === null || text(manifest.decision)), 'Invalid session manifest');
  const outputs = index(manifest.outputs, 'session output', r => sha(r.sha256) && list(r.rows) && r.sha256 === digest(r.rows));
  const missing = manifest.required.filter(key => !outputs.has(key));
  const selected = manifest.required.filter(key => outputs.has(key)).map(key => outputs.get(key));
  return { id: manifest.id, missing, outputs: selected, decision: manifest.decision,
    status: missing.length ? 'incomplete' : selected.every(r => r.rows.length === 0) ? 'complete-empty' : 'complete' };
}

export function reconcileReferences({ pairs, snapshots, target, measurements }) {
  index(pairs, 'reference pair');
  index(snapshots, 'reference snapshot', r => sha(r.sha256) && text(r.release) && dated(r.asOf));
  const coverage = new Map(pairs.map(r => [r.id, []]));
  for (const snapshot of snapshots) {
    const vocabulary = index(snapshot.vocabulary, 'severity label', row => text(row.definition));
    index(snapshot.records, 'reference record', r => coverage.has(r.pairId) && vocabulary.has(r.label) && text(r.locator));
    for (const r of snapshot.records) coverage.get(r.pairId).push({ ...r, snapshotId: snapshot.id, release: snapshot.release,
      sourceSha256: snapshot.sha256, asOf: snapshot.asOf, definition: vocabulary.get(r.label).definition });
  }
  requireValue(list(measurements) && measurements.length > 0, 'Expected bounded measurement rows');
  const comparison = conversionPlan(target, measurements);
  return { pairs: [...coverage].map(([id, records]) => ({ id, records,
    coverage: snapshots.map(s => ({ snapshotId: s.id, status: records.some(r => r.snapshotId === s.id) ? 'reported' : 'uncovered' })),
    status: records.length ? 'reported-labels-not-harmonized' : 'unknown' })),
    comparison, pooling: comparison.some(r => r.disposition === 'withheld') ? 'blocked' : 'not-assessed', recommendation: null };
}

export function adjudicate({ sources, findings, propositions }) {
  const bySource = index(sources, 'adjudication source', r => sha(r.sha256) && dated(r.asOf) && text(r.attribution) &&
    ['report', 'dataset', 'derivative'].includes(r.kind) && ['held', 'unavailable'].includes(r.availability) && uniqueIds(r.basisIds));
  const allBasis = new Map();
  function lineage(key, ancestors = []) {
    requireValue(bySource.has(key) && !ancestors.includes(key), 'Unknown or cyclic evidence basis');
    if (!allBasis.has(key)) allBasis.set(key, [...new Set([key,
      ...bySource.get(key).basisIds.flatMap(ref => lineage(ref, [...ancestors, key]))])]);
    return allBasis.get(key);
  }
  for (const key of bySource.keys()) lineage(key);
  index(propositions, 'proposition');
  index(findings, 'finding', r => anchor(r) && bySource.get(r.sourceId)?.sha256 === r.sourceSha256 &&
    propositions.some(p => p.id === r.claimId) && id(r.cohort));
  const families = [];
  for (const keys of allBasis.values()) {
    const merged = new Set(keys);
    for (let i = families.length - 1; i >= 0; i--) {
      if (keys.some(key => families[i].has(key))) for (const key of families.splice(i, 1)[0]) merged.add(key);
    }
    families.push(merged);
  }
  const located = findings.map(r => ({ ...r, basisIds: allBasis.get(r.sourceId),
    unavailableBasisIds: allBasis.get(r.sourceId).filter(key => bySource.get(key).availability === 'unavailable') }));
  const compared = competingClaims(propositions, located.filter(r => !r.unavailableBasisIds.length));
  return { sources, families: families.map(f => [...f]), unsupported: located.filter(r => r.unavailableBasisIds.length)
    .map(r => ({ ...r, disposition: 'unsupported' })), claims: compared.map(p => {
    const cohorts = new Map();
    for (const row of p.evidence) {
      if (!cohorts.has(row.cohort)) cohorts.set(row.cohort, []);
      cohorts.get(row.cohort).push(row.id);
    }
    const opposite = p.evidence.some(r => r.finding === 'supports') && p.evidence.some(r => r.finding === 'incompatible');
    return { ...p, sharedCohorts: [...cohorts].filter(([, ids]) => ids.length > 1), verdict: opposite ? 'unresolved' : 'not-adjudicated',
      comparability: p.evidence.filter(r => r.scopeGap?.length).map(r => ({ findingId: r.id, fields: r.scopeGap,
        sourceId: r.sourceId, sourceSha256: r.sourceSha256, locator: r.locator })) };
  }) };
}

export function mapNeeds(passages) {
  index(passages, 'need passage', r => anchor(r) && text(r.excerpt) && text(r.subgroup) &&
    (r.kind === 'prevalence' || (r.kind === 'documented-missed-referral' && text(r.transition))));
  return { gaps: passages.filter(r => r.kind === 'documented-missed-referral'),
    burdenOnly: passages.filter(r => r.kind === 'prevalence'), generalFailure: 'not-inferred' };
}

export function scopedBrief({ windows, targetScope, observations }) {
  const byWindow = index(windows, 'coverage window', r => dated(r.start) && dated(r.end) && r.start <= r.end &&
    text(r.channel) && ['supplied', 'missing'].includes(r.status));
  requireValue(text(targetScope) && windows.length, 'Missing target scope or windows');
  index(observations, 'dated observation', r => anchor(r) && text(r.excerpt) && dated(r.on) && text(r.scope) &&
    ['supports', 'opposes', 'context'].includes(r.stance) && byWindow.get(r.windowId)?.status === 'supplied' &&
    r.on >= byWindow.get(r.windowId).start && r.on <= byWindow.get(r.windowId).end);
  const missing = windows.filter(w => w.status === 'missing' || !observations.some(r => r.windowId === w.id));
  const direct = observations.filter(r => r.stance === 'opposes' && r.scope === targetScope);
  return { windows, observations, missing, coverage: missing.length ? 'partial' : 'supplied-windows-only',
    strongestAlternatives: direct, alternativeBasis: 'direct opposition in declared scope; no ranking among ties',
    populationInference: 'withheld' };
}

const cell = value => String(value).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');

export function surveyComparison({ version, papers, briefs, schema, profile, comparisons, draft }) {
  requireValue(id(version) && id(profile.id) && Number.isSafeInteger(profile.minimumTables) && profile.minimumTables > 0 &&
    profile.minimumTables <= 64 && Number.isSafeInteger(profile.maxRowsPerTable) && profile.maxRowsPerTable > 0 &&
    profile.maxRowsPerTable <= 64, 'Invalid survey revision or profile');
  const catalog = index(papers, 'survey paper', p => sha(p.sha256) && ['abstract', 'full-text'].includes(p.depth));
  index(briefs, 'subsection brief', b => sha(b.sha256) && text(b.taxonomy));
  const briefsById = new Map(briefs.map(b => [b.id, b]));
  const tables = index(schema, 'table schema', t => text(t.label) && text(t.unit) && uniqueIds(t.subsections) &&
    t.subsections.length && t.subsections.every(key => briefsById.has(key)));
  const fields = new Map();
  for (const t of schema) fields.set(t.id, index(t.fields, 'comparison field', f =>
    ['abstract', 'full-text'].includes(f.depth) && typeof f.mandatory === 'boolean'));
  index(comparisons, 'survey comparison', r => tables.get(r.tableId)?.subsections.includes(r.subsectionId) && text(r.unit));
  index(draft, 'draft comparison sentence', r => id(r.comparisonId) && text(r.sentence));
  const rows = comparisons.map(r => {
    const paper = catalog.get(r.citationKey), table = tables.get(r.tableId), brief = briefsById.get(r.subsectionId);
    const rules = fields.get(table.id);
    const anchors = index(r.anchors, 'comparison anchor', a => rules.has(a.id) && text(a.value) && text(a.locator) && sha(a.sourceSha256));
    const blockers = [], gaps = [];
    if (!paper) blockers.push('unknown-citation-key');
    if (r.unit !== table.unit) blockers.push('incompatible-unit');
    const values = [...rules.values()].map(f => {
      const a = anchors.get(f.id);
      const fillable = paper && (f.depth === 'abstract' || paper.depth === 'full-text');
      const current = fillable && a?.sourceSha256 === paper.sha256;
      if (!current) {
        gaps.push({ field: f.id, reason: !paper ? 'unknown-citation-key' : !fillable ? 'reading-depth' :
          a ? 'stale-anchor' : 'missing-anchor' });
        if (f.mandatory) blockers.push(`mandatory-anchor:${f.id}`);
      }
      return { id: f.id, value: current ? a.value : null, locator: current ? a.locator : null };
    });
    return { id: r.id, tableId: r.tableId, subsectionId: r.subsectionId, briefSha256: brief.sha256,
      taxonomy: brief.taxonomy, citationKey: r.citationKey, sourceSha256: paper?.sha256 ?? null,
      unit: r.unit, values, gaps, blockers, routeTo: blockers.length ? r.subsectionId : null };
  });
  const rowById = new Map(rows.map(r => [r.id, r]));
  const crosswalk = draft.map(d => {
    const row = rowById.get(d.comparisonId);
    requireValue(row, 'Unknown draft comparison');
    return { ...d, status: row.blockers.length || d.sourceSha256 !== row.sourceSha256 || d.version !== version ? 'held' : 'linked',
      taxonomy: row.taxonomy, subsectionId: row.subsectionId, citationKey: row.citationKey,
      sourceSha256: row.sourceSha256, fields: row.values };
  });
  const appendix = [], layoutIssues = [];
  for (const table of schema) {
    const included = rows.filter(r => r.tableId === table.id && !r.blockers.length);
    if (!included.length) continue;
    if (included.length > profile.maxRowsPerTable) { layoutIssues.push({ id: table.id, reason: 'too-many-rows' }); continue; }
    const headings = [...fields.get(table.id).keys(), 'Citation'];
    const line = values => `| ${values.map(cell).join(' | ')} |`;
    appendix.push({ id: table.id, rowIds: included.map(r => r.id), markdown: [
      `### ${cell(table.label)} (${cell(table.unit)})`, '', line(headings), line(headings.map(() => '---')),
      ...included.map(r => line([...r.values.map(f => f.value ?? ''), r.citationKey])),
    ].join('\n') });
  }
  const minimumMet = appendix.length >= profile.minimumTables;
  return { version, profile, index: rows, crosswalk, appendix, layoutIssues, minimumMet,
    status: minimumMet && !layoutIssues.length && rows.every(r => !r.blockers.length) &&
      crosswalk.every(r => r.status === 'linked') ? 'ready-on-held-records' : 'held' };
}
