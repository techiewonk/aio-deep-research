import { reportingCrosswalk } from './check-manuscript-evidence-handoffs.mjs';
import { checkEditorialProfile } from './check-editorial-profile-uncertainty-gate.mjs';
import { reviewDerivatives } from './check-derivative-and-methods-provenance.mjs';
import { reviewVenueEdit } from './check-revision-bound-manuscript-preflight.mjs';
import { sha256 } from './check-offline-manuscript-text-and-page-checks.mjs';

const digest = value => sha256(JSON.stringify(value));
const count = value => Number.isSafeInteger(value) && value >= 0;
const text = value => typeof value === 'string' && value.trim().length > 0;

export function trialReportingPreview(report) {
  if (report.family !== 'trial' || !['individual', 'cluster'].includes(report.assignmentUnit)) {
    throw new TypeError('Expected an individual or cluster trial report record');
  }
  const base = reportingCrosswalk(report);
  const rows = ['randomized', 'analyzed'].map(field => ({
    item: `flow.${field}`, locator: `/flow/${field}`,
    status: report.flow?.[field] == null ? 'missing' : count(report.flow[field]) ? 'observed' : 'invalid',
    value: report.flow?.[field] ?? null,
  }));
  rows.push({ item: 'approval', locator: '/approval', status: 'unverified',
    reference: report.approval?.reference ?? null, reason: 'A manuscript entry is not an approval record.' });
  rows.push({ item: 'cluster-count', locator: '/clusterCount',
    ...(report.assignmentUnit === 'individual' ? { status: 'not-applicable', reason: 'Assignment is individual, not by cluster.' }
      : { status: count(report.clusterCount) ? 'observed' : 'missing-or-invalid' }) });
  const blockers = [...base.blockers, 'approval-unverified'];
  if (rows.at(-1).status === 'missing-or-invalid') blockers.push('cluster-count-missing-or-invalid');
  return { ...base, blockers, reportSha256: digest(report), rows };
}

// Only the initial plain paragraph after optional YAML. Its heading-free, blank-
// delimited scope excludes later blocks even if they look like ordinary prose.
// Inline syntax is limited to the exact token forms below. Defer unknown markup.
const opaque = /`[^`\r\n]+`|\$[^$\r\n]+\$|\[@[\w:-]+\]/gu;
const plainLine = /^(?!\d+[.)] )[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’"“”。，；、：？！:;!?()—–-]*$/u;
const quotation = /(^|[ (，。；：])"([^"\r\n]+)"(?=$|[ .,;:!?。，；：？！)])/gu;

export function proseNormalizationPreview(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 65536) throw new TypeError('Expected at most 64 KiB of local Markdown bytes');
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const parts = source.split(/(\r\n|\n|\r)/u);
  let first = 0;
  if (/^﻿?---[\t ]*$/u.test(parts[0])) {
    first = 2;
    while (first < parts.length && !/^(---|\.\.\.)[\t ]*$/u.test(parts[first])) first += 2;
    first += 2;
    while (first < parts.length && !parts[first].trim()) first += 2;
  }
  let end = first;
  while (end < parts.length && parts[end].trim()) end += 2;
  const make = (status, preview) => ({ status, sourceSha256: sha256(bytes), changed: !bytes.equals(preview), preview });
  const lines = parts.slice(first, end).filter((_, i) => i % 2 === 0);
  if (!lines.length || lines.some(line => line.endsWith(' ') || !plainLine.test(line.replace(opaque, 'X')))) {
    return make('out-of-scope', Buffer.from(bytes));
  }
  const paragraph = lines.join(' ');
  // Split before replacing quotes; no quoted span may cross a protected token.
  let candidate = '', cursor = 0;
  const quotes = segment => segment.replace(quotation,
    (whole, boundary, contents) => /\p{Script=Han}/u.test(contents) ? `${boundary}“${contents}”` : whole);
  for (const token of paragraph.matchAll(opaque)) {
    candidate += quotes(paragraph.slice(cursor, token.index)) + token[0];
    cursor = token.index + token[0].length;
  }
  candidate += quotes(paragraph.slice(cursor));
  const lastLine = first + (lines.length - 1) * 2;
  return make('preview', Buffer.from(parts.slice(0, first).join('') + candidate + parts.slice(lastLine + 1).join('')));
}

export function surveyDraftGate({ taxonomy, evidence }) {
  const { sections, assignments } = taxonomy;
  const categories = new Map(sections.map(({ id, category }) => [id, category]));
  if (!sections.length || categories.size !== sections.length ||
      new Set(categories.values()).size !== sections.length ||
      sections.some(({ id, category }) => !text(id) || !text(category))) {
    throw new TypeError('Expected distinct taxonomy sections and categories');
  }
  const approved = new Map(assignments.map(({ paper, category }) => [paper, category]));
  if (approved.size !== assignments.length || assignments.some(({ paper, category }) => !text(paper) ||
      !sections.some(section => section.category === category))) throw new TypeError('Invalid taxonomy assignments');
  const packs = new Map(sections.map(({ id }) => [id, { id, support: [], dissent: [] }]));
  const findings = [];
  for (const { section, paper, stance, locator } of evidence) {
    if (!packs.has(section) || !text(paper) || !text(locator) || !['support', 'contradicts'].includes(stance)) {
      throw new TypeError('Expected a located evidence assignment');
    }
    const expected = approved.get(paper);
    if (expected !== categories.get(section)) {
      findings.push({ code: expected ? 'misplaced-paper' : 'unassigned-paper', section, paper, locator, expected: expected ?? null });
      continue;
    }
    packs.get(section)[stance === 'support' ? 'support' : 'dissent'].push({ paper, locator });
  }
  return { taxonomySha256: digest(taxonomy), evidenceSha256: digest(evidence), findings,
    sections: [...packs.values()].map(pack => ({ ...pack, status: pack.support.length ? 'support-recorded' : 'blocked-no-support' })) };
}

// Compare per-check inputs rather than expiring every check on a manifest edit.
// Each chapter owns its agreed figure list and exact roster; artifact bodies are
// not returned. Use only the declared source availability, never its payload.
export function handoffReview({ prior, current, plan, editClaims }) {
  const issues = [];
  const permittedFigures = new Set();
  const lookup = (rows, id) => Object.hasOwn(rows, id) ? rows[id] : null;
  const checks = plan.map(({ chapter, figures, sourceIds }) => {
    const claims = [...new Set(editClaims.filter(claim => claim.chapter === chapter).map(claim => claim.editor))];
    if (claims.length !== 1) issues.push({ chapter, code: claims.length ? 'duplicate-edit-claim' : 'edit-claim-missing', claims });
    const before = lookup(prior.chapters, chapter), after = lookup(current.chapters, chapter);
    const missing = [], restricted = [];
    const listed = figures.map(id => {
      const record = lookup(current.figures, id);
      if (!record) missing.push(id);
      else if (record.access !== 'permitted') restricted.push(id);
      else permittedFigures.add(id);
      return record?.access === 'permitted' ? [id, sha256(record.artifact)] : [id, record?.access ?? 'missing'];
    });
    if (missing.length) issues.push({ chapter, code: 'agreed-figure-missing', ids: missing });
    if (restricted.length) issues.push({ chapter, code: 'agreed-figure-restricted', ids: restricted });
    const source = snapshot => sourceIds.map(id => {
      const row = lookup(snapshot.sources, id);
      return [id, row?.access ?? 'missing', row?.access === 'permitted' ? row.revision : null];
    });
    const active = source(current);
    const unavailable = active.filter(([, access]) => access !== 'permitted').map(([id]) => id);
    if (unavailable.length) issues.push({ chapter, code: 'source-unavailable', ids: unavailable });
    const beforeFigures = figures.map(id => {
      const row = lookup(prior.figures, id);
      return row?.access === 'permitted' ? [id, sha256(row.artifact)] : [id, row?.access ?? 'missing'];
    });
    const chapterChanged = before === null || after === null || sha256(before) !== sha256(after);
    const evidenceChanged = chapterChanged || digest(source(prior)) !== digest(active);
    return { chapter, editableSha256: after === null ? null : sha256(after),
      coverage: { agreed: figures.length, permitted: figures.length - missing.length - restricted.length },
      editScope: claims.length === 1 ? { status: 'single-claim-recorded', editor: claims[0] } : { status: 'held' },
      composition: chapterChanged ? 'stale' : 'unchanged',
      evidence: evidenceChanged || unavailable.length ? 'stale' : 'unchanged',
      figures: digest(listed) !== digest(beforeFigures) || missing.length || restricted.length ? 'stale' : 'unchanged' };
  });
  const next = ['duplicate-edit-claim', 'edit-claim-missing', 'source-unavailable', 'agreed-figure-missing', 'agreed-figure-restricted']
    .map(code => issues.find(issue => issue.code === code)).find(Boolean);
  const stale = checks.find(row => [row.composition, row.evidence, row.figures].includes('stale'));
  return { issues, checks, permittedFigures: [...permittedFigures],
    next: next ? { chapter: next.chapter, action: next.code } : stale ? { chapter: stale.chapter, action: 'recheck-stale-bindings' } : null };
}

const gapMove = 'Narrow the established topic to an unanswered comparison before stating the question.';
export function auditGapMove({ exemplar, permit, line, proposal, editorialBriefs }) {
  const { proposedRules } = checkEditorialProfile({ ...editorialBriefs,
    exemplars: [{ ...exemplar, proposedRule: gapMove }],
    permits: permit?.scope === 'structure-only' ? [permit] : [], originalApproval: null, revisionApproval: null });
  if (!proposedRules.length) return { finding: 'exemplar-permission-missing-or-stale', card: null };
  const excerpt = exemplar.text.split(/\r\n|\n/u)[line - 1];
  if (!Number.isSafeInteger(line) || line < 1 || !/^Yet no comparison records [\p{L} ]+\.$/u.test(excerpt ?? '')) {
    return { finding: 'gap-transition-unresolved', card: null };
  }
  if (proposal?.kind !== 'abstract-move' || proposal.description !== gapMove || gapMove.includes(excerpt)) {
    return { finding: 'unlabeled-or-nonabstract-transfer', card: null };
  }
  return { finding: null, card: { source: { ...proposedRules[0].source, line }, move: gapMove,
    note: 'Structure only. Do not copy source wording or treat it as manuscript evidence.' } };
}

export function audienceFidelity({ source, drafts }) {
  const { claim, limitationLocator, claimLocator } = source;
  if (!text(source.revision) || !text(claimLocator) || !text(limitationLocator) ||
      !text(claim) || /[\r\n]/u.test(claim) || !claim.includes('associated with')) {
    throw new TypeError('Expected a located single-line observational claim and limitation');
  }
  const pinned = { ...source, revision: digest([source.revision, claim, claimLocator, limitationLocator]) };
  const report = reviewDerivatives(pinned, drafts);
  const derivatives = report.derivatives.map(draft => {
    // Check only the declared literal causal escalation. Do not certify a rewrite
    // that lacks this token or whose declared fact fields match.
    const venue = reviewVenueEdit(claim, draft.prose, {
      sourceSha256: sha256(claim), subgroupClause: source.limitation, fillerPrefix: '\u0000',
    });
    const findings = draft.findings.map(f => ({ ...f, sourceLocator: f.field === 'limitation' ? limitationLocator : claimLocator }));
    if (!draft.prose.includes(source.limitation) && !findings.some(f => f.field === 'limitation')) {
      findings.push({ code: 'limitation-literal-not-found', field: 'limitation', sourceLocator: limitationLocator });
    }
    for (const finding of venue.findings.filter(f => f.code === 'association-to-cause')) {
      findings.push({ ...finding, sourceLocator: claimLocator });
    }
    return { ...draft, findings, semanticReview: 'unverified' };
  });
  return { ...report, derivatives, export: null, release: 'held-for-exact-authorization' };
}
