import { createHash } from 'node:crypto';

export const pin = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const words = text => text.trim() ? text.trim().split(/\s+/u).length : 0;

// Only a completed, exhaustive replay of this bounded local catalog can establish zero matches.
export function titleBasis(catalog, expectedPin, query) {
  if (!Array.isArray(catalog) || catalog.length > 24 || typeof query !== 'string' || !query.trim() ||
      catalog.some(row => typeof row?.topic !== 'string' || !row.topic.trim() || !row.ref) || pin(catalog) !== expectedPin) {
    return { label: 'unresolved', refs: [] };
  }
  const refs = catalog.filter(row => row.topic === query).map(row => row.ref);
  return { label: refs.length ? 'grounded' : 'brainstorming', refs };
}

export function outlineHandoff(claims, held, gapRef) {
  const eligible = ref => held.find(item => item.ref === ref && item.depth === 'full-text' && item.locator);
  const outline = [], blocked = [];
  for (const claim of claims) {
    const support = eligible(claim.ref);
    if (!support) blocked.push({ id: claim.id, owner: claim.owner });
    else outline.push({ id: claim.id, section: claim.section, ref: support.ref, locator: support.locator });
  }
  const gap = eligible(gapRef);
  return { outline, blocked, gap: gap?.gap ? { text: gap.gap, ref: gap.ref, locator: gap.locator } : null };
}

// Extends the existing page-plan check: compare explicit section and figure allotments,
// rather than interpreting planned space as a rendered page count.
export function sectionGate(sections, figures, adjudications) {
  const unique = records => new Set(records.map(row => row.id)).size === records.length;
  const space = n => Number.isSafeInteger(n) && n > 0;
  if (![sections, figures, adjudications].every(unique) ||
      sections.some(s => !space(s.planned) || !space(s.limit)) || figures.some(f => !space(f.planned))) {
    throw new TypeError('Expected unique IDs and positive whole quarter-pages');
  }
  const quarterPages = sections.reduce((sum, s) => sum + s.planned, 0);
  const figureQuarters = figures.reduce((sum, f) => sum + f.planned, 0);
  const findings = sections.filter(s => s.planned > s.limit).map(s => ['section-over', s.id]);
  if (quarterPages + figureQuarters > 24) findings.push(['venue-over', 'total']);
  if (figureQuarters > 8) findings.push(['figure-allotment-over', 'figures']);
  for (const f of figures) {
    const entry = adjudications.find(c => c.id === f.claimId);
    if (entry?.status !== 'resolved' || !entry.locator) findings.push(['figure-claim-open', f.id]);
  }
  return { quarterPages, figureQuarters, findings, ready: findings.length === 0 };
}

// Reviewers supply the locatable text and reviewed wording. This is exact-string replay,
// not an inference about whether arbitrary prose overstates the underlying result.
export function abstractPreview(source, candidate, review, cap) {
  if (!Number.isSafeInteger(cap) || cap < 1 || !review.primaryInterval?.trim()) throw new TypeError('Expected venue cap and reviewed interval');
  const mode = source.abstract.trim() === '[abstract pending]' ? 'replacement' : 'refinement';
  const count = words(candidate);
  const findings = [];
  if (count > cap) findings.push('word-cap');
  if (!candidate.includes(review.primaryInterval)) findings.push('missing-primary-interval');
  if (review.secondaryOverstatement && candidate.includes(review.secondaryOverstatement)) findings.push('secondary-overstatement');
  return { mode, count, findings, proposed: review.proposed, sourceChanged: false };
}

export function disagreementLead(records) {
  if (records.length !== 2 || records[0].ref === records[1].ref ||
      records.some(r => !r.ref || !r.locator || !r.scope || !r.observation)) {
    return { status: 'open', lead: null };
  }
  const attributed = records.map(r => `${r.ref} (${r.locator}) reports ${r.observation} for ${r.scope}.`);
  return { status: 'draft-only', lead: `${attributed.join(' ')} These records alone do not explain the difference.`, release: 'withheld' };
}

export function outreachHold({ drafts, claims, reporting, reuse, embargo }) {
  const findings = [];
  for (const draft of drafts) {
    for (const id of draft.claimIds) {
      const claim = claims.find(row => row.id === id);
      if (!claim?.locator || !draft.body.includes(claim.scope) || !draft.body.includes(claim.uncertainty)) {
        findings.push(['claim-trace-incomplete', draft.id, id]);
      }
    }
    if (draft.headlineKind !== 'bounded') findings.push(['headline-withheld', draft.id]);
    if (draft.quote) findings.push(['quote-withheld', draft.id]);
  }
  for (const item of reporting) if (!item.locator) findings.push(['reporting-open', item.id]);
  for (const item of reuse) {
    if (!item.alt || !item.locator || item.permission !== 'granted') findings.push(['reuse-open', item.id]);
  }
  if (embargo !== 'cleared') findings.push(['embargo-open']);
  return { findings, release: 'withheld', delivery: 'not-attempted' };
}

// This local handoff never approves a release. The review fingerprint covers the
// audience, evidence revision, draft and visual; permissions are separate records.
export function communicationBrief(ledger, questions, artifact, reviewed) {
  const rows = questions.map(({ id, resultId }) => ({ id, result: ledger.results.find(r => r.id === resultId && r.locator) ?? null }));
  const key = pin([ledger, questions, artifact]);
  return { rows, key, ownerReview: reviewed === key ? 'matching-record' : 'pending', publication: 'withheld' };
}

// A bounded preflight for already enumerated literal labels, not a TeX parser.
export function fragmentReview(labels, suggestions) {
  const byLabel = new Map();
  for (const { label, fragment, line } of labels) {
    if (!/^[a-zA-Z0-9:._-]+$/u.test(label) || !fragment || !Number.isSafeInteger(line) || line < 1) {
      throw new TypeError('Expected located literal labels');
    }
    if (!byLabel.has(label)) byLabel.set(label, []);
    byLabel.get(label).push({ fragment, line });
  }
  return {
    blockers: [...byLabel].filter(([, locations]) => locations.length > 1)
      .map(([label, locations]) => ({ label, locations })),
    suggestions: [...suggestions], compilation: 'not-run',
  };
}

export function applyVenueRule(profile, venue, section, approvedPin) {
  if (profile.venue !== venue || pin(profile) !== approvedPin) return { status: 'stale', section };
  if (profile.rule !== 'limitations-first') return { status: 'unsupported-rule', section };
  if (section.blocks.filter(block => block.role === 'limitations').length !== 1) return { status: 'rule-not-applicable', section };
  return { status: 'proposed', section: { ...section, blocks: [
    ...section.blocks.filter(block => block.role === 'limitations'),
    ...section.blocks.filter(block => block.role !== 'limitations'),
  ] } };
}
