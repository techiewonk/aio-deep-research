const text = value => typeof value === 'string' && value.trim().length > 0;

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(`${value}T`);
}

function located(record, asOf) {
  return text(record?.source) && text(record.revision) && date(record.checkedOn) && record.checkedOn <= asOf;
}

function uniqueIds(records) {
  return records.every(record => text(record.id)) && new Set(records.map(record => record.id)).size === records.length;
}

export function buildShortlist({ asOf, recentFrom, audience, articleType, contribution, venues, articles }) {
  if (!date(asOf) || !date(recentFrom) || recentFrom > asOf ||
      ![audience, articleType, contribution].every(text) || !uniqueIds(venues) || !uniqueIds(articles)) {
    throw new TypeError('Expected valid review dates, manuscript scope and unique record IDs');
  }

  const decisions = venues.map(venue => {
    const legitimacy = located(venue.legitimacy, asOf) && venue.legitimacy.state === 'confirmed'
      ? 'confirmed' : 'unknown';
    const indexing = located(venue.indexing, asOf) && ['confirmed', 'not-listed'].includes(venue.indexing.state)
      ? venue.indexing.state : 'unknown';
    const matched = articles.filter(article => article.venueId === venue.id &&
      article.articleType === articleType && article.contribution === contribution &&
      located(article, asOf) && text(article.title) && date(article.publishedOn) &&
      article.publishedOn <= article.checkedOn);
    const recentCount = matched.filter(article => article.publishedOn >= recentFrom).length;
    const eligible = legitimacy === 'confirmed' && indexing === 'confirmed' &&
      located(venue.policy, asOf) && venue.policy.articleType === articleType &&
      venue.policy.audience === audience && text(venue.policy.packageChange) &&
      located(venue.adverse, asOf) && text(venue.adverse.fact);
    return {
      id: venue.id, eligible,
      legitimacy, legitimacyEvidence: venue.legitimacy ?? null,
      indexing, indexingEvidence: venue.indexing ?? null,
      policy: venue.policy ?? null, adverse: venue.adverse ?? null,
      matched, recentCount, confidence: !eligible ? 'unresolved' : recentCount ? 'supported' : 'conditional',
    };
  });

  const byFit = (a, b) => b.recentCount - a.recentCount || b.matched.length - a.matched.length;
  let rank;
  const ranked = decisions.filter(row => row.eligible).sort(byFit).map((row, i, sorted) => {
    if (i === 0 || byFit(sorted[i - 1], row) !== 0) rank = i + 1;
    return { ...row, rank };
  });
  const first = ranked.filter(row => row.rank === 1);
  const second = ranked.filter(row => row.rank === 2);
  return {
    ranked,
    excluded: decisions.filter(row => !row.eligible),
    recommendation: first.length === 1 ? first[0].id : null,
    fallback: first.length === 1 && second.length === 1
      ? { venueId: second[0].id, packageChange: second[0].policy.packageChange } : null,
  };
}

export function compareMetrics(metrics, asOf) {
  const dimensions = ['label', 'provider', 'field', 'period', 'window'];
  if (!date(asOf) || !uniqueIds(metrics) || metrics.some(row =>
    !located(row, asOf) || !Number.isFinite(row.value) || !dimensions.every(key => text(row[key])))) {
    throw new TypeError('Every metric requires a finite value, a dated source revision, provider, field, period and window');
  }
  const pairs = metrics.flatMap((left, i) => metrics.slice(i + 1).map(right => {
    const differences = dimensions.filter(key => left[key] !== right[key]);
    return { left: left.id, right: right.id, directComparison: differences.length === 0, differences };
  }));
  return { metrics, pairs };
}
