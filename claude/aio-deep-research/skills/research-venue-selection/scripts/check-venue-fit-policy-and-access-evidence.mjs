import { buildShortlist, compareMetrics } from './check-evidence-backed-venue-shortlist.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString().startsWith(`${value}T`);
const pin = (row, asOf) => day(asOf) && text(row?.source) && text(row.revision) &&
  day(row.checkedOn) && row.checkedOn <= asOf;
const from = (row, asOf, kind, subject) => pin(row, asOf) && row.kind === kind && row.subject === subject;
const unknown = 'unknown';

// Worklist IDs can repeat across discovery routes. The caller supplies a canonical publication ID.
export function countSimilar(rows, asOf) {
  const byPaper = new Map();
  for (const row of rows) {
    if (!pin(row, asOf) || !text(row.id) || !text(row.venueId) || !text(row.title) ||
        !text(row.articleType) || !text(row.contribution) || !day(row.publishedOn) ||
        row.publishedOn > row.checkedOn) continue;
    const group = byPaper.get(row.id) ?? [];
    group.push(row);
    byPaper.set(row.id, group);
  }
  const counts = new Map();
  const articles = [];
  const conflicts = [];
  for (const [id, [first, ...duplicates]] of byPaper) {
    if (duplicates.some(row => ['venueId', 'articleType', 'contribution', 'publishedOn']
      .some(key => row[key] !== first[key]))) {
      conflicts.push(id);
      continue;
    }
    articles.push(first);
    counts.set(first.venueId, (counts.get(first.venueId) ?? 0) + 1);
  }
  return { articles, counts, conflicts };
}

export function indexEvidence(venueId, index, lookups, asOf) {
  const evidence = lookups.filter(row => from(row, asOf, 'index', venueId) && row.index === index &&
    text(row.edition) && ['confirmed', 'not-listed'].includes(row.state));
  const states = new Set(evidence.map(row => row.state));
  return { state: states.size === 1 ? evidence[0].state : unknown, conflict: states.size > 1, evidence };
}

function officialFee(venueId, fee, asOf) {
  return from(fee, asOf, 'official-fee', venueId) && Number.isFinite(fee.amount) && fee.amount >= 0 &&
    text(fee.currency) ? fee : null;
}

export function accessEvidence({ venueId, issn, directory, articleId, article, fee, asOf }) {
  const listing = from(directory, asOf, 'directory', issn) && directory.venueId === venueId &&
    ['listed', 'not-listed'].includes(directory.state) ? directory : null;
  const metadata = from(article, asOf, 'article-metadata', articleId) && article.issn === issn &&
    article.venueId === venueId ? article : null;
  const charge = officialFee(venueId, fee, asOf);
  return {
    venueId, issn, articleId, listing, directoryInclusion: listing?.state ?? unknown,
    metadata, articleAccessLabel: text(metadata?.accessLabel) ? metadata.accessLabel : unknown,
    // An access label is not a retrieval observation.
    articleAccess: unknown, charge, feeStatus: charge ? 'documented' : unknown,
  };
}

export function assessVenues({ asOf, recentFrom, manuscript, criteria, venues, papers, metrics = [] }) {
  const { articles, counts, conflicts } = countSimilar(papers, asOf);
  const { audience, articleType, contribution } = manuscript;
  if (!Array.isArray(manuscript.design) || (criteria.maxFee != null &&
      (!Number.isFinite(criteria.maxFee) || criteria.maxFee < 0 || !text(criteria.currency)))) {
    throw new TypeError('Expected manuscript design and, if capped, a nonnegative budget with currency');
  }
  const baseline = buildShortlist({ asOf, recentFrom, audience, articleType, contribution, venues, articles });
  const fitByVenue = new Map([...baseline.ranked, ...baseline.excluded].map(row => [row.id, row]));
  const decisions = venues.map(venue => {
    const fit = fitByVenue.get(venue.id);
    const nearest = fit.matched.find(row => row.id === venue.nearestId) ?? null;
    const exactFit = Boolean(nearest && text(venue.delta));
    const rule = from(venue.rule, asOf, 'article-rule', venue.id) &&
      venue.rule.articleType === manuscript.articleType && text(venue.rule.requirement) ? venue.rule : null;
    const missingDesign = rule && !manuscript.design.includes(rule.requirement) ? rule.requirement : null;
    const scope = from(venue.scope, asOf, 'official-scope', venue.id) ? venue.scope : null;
    const fee = officialFee(venue.id, venue.fee, asOf);
    const legitimacy = from(venue.independent, asOf, 'independent-legitimacy', venue.id) &&
      venue.independent.state === 'confirmed' && text(venue.independent.publisher) && text(scope?.publisher) &&
      venue.independent.publisher !== scope?.publisher && venue.independent.publisher !== fee?.publisher
      ? venue.independent : null;
    const indexing = indexEvidence(venue.id, criteria.index, venue.lookups ?? [], asOf);
    const intake = from(venue.intake, asOf, 'official-intake', venue.id) &&
      ['accepting', 'closed'].includes(venue.intake.state) ? venue.intake.state : unknown;
    const reasons = [];
    if (intake === 'closed') reasons.push('closed');
    if (missingDesign) reasons.push('missing-design');
    if (text(scope?.audience) && scope.audience !== manuscript.audience) reasons.push('scope-mismatch');
    if (criteria.openAccess && scope?.access === 'closed-access') reasons.push('not-open-access');
    if (fee && fee.currency === criteria.currency && fee.amount > criteria.maxFee) reasons.push('over-budget');
    if (criteria.requireIndex && indexing.state === 'not-listed') reasons.push('index-not-listed');
    const unresolved = [];
    if (intake === unknown) unresolved.push('intake');
    if (scope?.audience !== manuscript.audience || (criteria.openAccess && scope.access !== 'open-access')) {
      unresolved.push('scope-or-access');
    }
    if (criteria.maxFee != null && fee?.currency !== criteria.currency) unresolved.push('comparable-fee');
    if (criteria.requireIndependent && !legitimacy) unresolved.push('independent-legitimacy');
    if (criteria.requireIndex && indexing.state !== 'confirmed') unresolved.push('indexing');
    if (criteria.requireDesignRule && !rule) unresolved.push('article-type-rule');
    if (!exactFit) unresolved.push('contribution-fit');
    const plan = text(venue.plan?.change) && Number.isInteger(venue.plan.effort) && venue.plan.effort >= 0
      ? venue.plan : null;
    if (!plan) unresolved.push('package-change');
    // Missing active status prevents action, but not a conditional fallback based on verified fit.
    const viable = !reasons.length && unresolved.every(item => item === 'intake');
    return {
      id: venue.id, similarCount: counts.get(venue.id) ?? 0, matched: fit.matched, recentCount: fit.recentCount,
      nearest, contributionGate: { status: exactFit ? 'supported' : unknown, delta: exactFit ? venue.delta : null },
      rule, missingDesign, scope, fee, legitimacy, indexing, intake, intakeEvidence: venue.intake ?? null,
      editorialChance: unknown, conjecture: text(venue.deskRisk) ? venue.deskRisk : null,
      plan, reasons, unresolved, viable, actionable: !reasons.length && !unresolved.length,
    };
  });
  const byFitAndRework = (a, b) => b.recentCount - a.recentCount ||
    b.matched.length - a.matched.length || a.plan.effort - b.plan.effort;
  const ranked = decisions.filter(row => row.viable).sort(byFitAndRework).map((row, i, sorted) => ({
    ...row, rank: sorted.findIndex(other => byFitAndRework(row, other) === 0) + 1,
  }));
  const first = ranked.filter(row => row.rank === 1);
  const second = ranked.filter(row => row.rank === 2);
  return {
    decisions, ranked, conflicts, metrics: compareMetrics(metrics, asOf),
    actionable: ranked.filter(row => row.actionable).map(row => row.id),
    fallback: first.length === 1 && second.length === 1 ? {
      id: second[0].id, change: second[0].plan.change, conditional: !second[0].actionable,
    } : null,
  };
}

export function comparePreprints({ journal, servers, asOf }) {
  const dimensions = ['license', 'moderation', 'updates', 'anonymization'];
  const planned = pin(journal, asOf) ? journal : null;
  return servers.map(server => {
    const policy = pin(server, asOf) ? server : null;
    const checks = Object.fromEntries(dimensions.map(key => {
      const allowed = planned?.allowed?.[key];
      const offered = policy?.policy?.[key];
      const status = Array.isArray(allowed) && allowed.length && allowed.every(text) && text(offered)
        ? allowed.includes(offered) ? 'compatible' : 'incompatible' : 'unverified';
      return [key, { allowed: allowed ?? null, offered: offered ?? null, status }];
    }));
    const statuses = Object.values(checks).map(check => check.status);
    return {
      id: server.id, journal: planned, server: policy, checks,
      status: statuses.includes('incompatible') ? 'incompatible' :
        statuses.includes('unverified') ? 'unverified' : 'compatible',
      upload: false,
    };
  });
}

export function reviseRequirements({ oldProfile, newProfile, manuscript, asOf }) {
  const profiles = [oldProfile, newProfile];
  if (!profiles.every(profile => pin(profile, asOf) && text(profile.venueId) && text(profile.articleType) &&
      Number.isInteger(profile.abstractLimit?.words) && profile.abstractLimit.words > 0 &&
      text(profile.abstractLimit.section) && Array.isArray(profile.declarations) &&
      profile.declarations.every(rule => text(rule.id) && text(rule.section)) &&
      new Set(profile.declarations.map(rule => rule.id)).size === profile.declarations.length) ||
      oldProfile.venueId !== newProfile.venueId || oldProfile.articleType !== newProfile.articleType ||
      oldProfile.revision === newProfile.revision) throw new TypeError('Expected two located revisions for one venue and type');
  if (!Number.isInteger(manuscript.abstractWords) || manuscript.abstractWords < 0 ||
      !Array.isArray(manuscript.passages)) throw new TypeError('Expected manuscript abstract count and passage rows');
  return profiles.map((profile, i) => {
    const at = section => ({ source: profile.source, revision: profile.revision, checkedOn: profile.checkedOn, section });
    return {
      profile, stale: i === 0,
      abstract: { limit: profile.abstractLimit.words, observed: manuscript.abstractWords,
        status: manuscript.abstractWords <= profile.abstractLimit.words ? 'pass' : 'over-limit',
        policy: at(profile.abstractLimit.section) },
      declarations: profile.declarations.map(rule => {
        const passage = manuscript.passages.find(row => row.id === rule.id && text(row.locator) && text(row.text));
        return { id: rule.id, policy: at(rule.section), passage: passage ?? null,
          status: passage ? 'located' : 'missing-passage' };
      }),
    };
  });
}
