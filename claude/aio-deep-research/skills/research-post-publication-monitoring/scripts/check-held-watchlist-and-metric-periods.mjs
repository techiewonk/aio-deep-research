function requireInput(condition, message) {
  if (!condition) throw new TypeError(message);
}

const text = value => typeof value === 'string' && value.length <= 256 && value.trim() === value && value.length > 0;
const bounded = (value, max) => Array.isArray(value) && value.length <= max;

function day(value) {
  const time = typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) ? Date.parse(value) : NaN;
  requireInput(Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value, 'Expected a calendar date');
  return time / 86_400_000;
}

function identity(value) {
  requireInput(text(value), 'Expected an identifier');
  const normalized = value.toLowerCase().replace(/^https:\/\/doi\.org\//, '');
  requireInput(/^(10\.\d{4,9}\/[-a-z0-9._;()/:]+|preprint:[a-z0-9._-]+)$/.test(normalized),
    'Expected a DOI or explicit preprint identifier');
  return normalized;
}

// Replay ordered, held JSON-shaped windows. No I/O or external actions.
export function replayWatchlist({ sources, windows, maxAgeDays }) {
  requireInput(bounded(sources, 32) && sources.length > 0 && sources.every(text) &&
    new Set(sources).size === sources.length && bounded(windows, 64) &&
    Number.isInteger(maxAgeDays) && maxAgeDays >= 0 && maxAgeDays <= 365, 'Invalid replay bounds');
  const states = new Map(sources.map(source => [source, { cursor: null, baseline: null, priorCoverage: [] }]));
  const items = new Map();
  let previousReview = -Infinity;
  const reports = [];
  for (const { reviewOn, snapshots, screened = [] } of windows) {
    const reviewDay = day(reviewOn);
    requireInput(reviewDay > previousReview && bounded(snapshots, sources.length) && bounded(screened, 256), 'Invalid window');
    previousReview = reviewDay;
    const bySource = new Map();
    for (const row of snapshots) {
      requireInput(states.has(row.source) && !bySource.has(row.source) &&
        ['complete', 'capped', 'partial', 'failed'].includes(row.status), 'Invalid or duplicate source snapshot');
      bySource.set(row.source, row);
    }
    const newScreening = [];
    const coverage = [];
    const seenBefore = new Set(items.keys());
    const observedAgain = new Set();
    for (const [source, state] of states) {
      const row = bySource.get(source);
      const unavailable = reason => coverage.push({ source, status: 'unavailable', reason, cursor: state.cursor });
      if (!row || row.status === 'failed' || row.status === 'partial') {
        unavailable(row?.status ?? 'missing');
        continue;
      }
      const age = reviewDay - day(row.observedOn);
      if (age < 0 || age > maxAgeDays || (state.baseline && row.observedOn < state.baseline.observedOn)) {
        unavailable(age < 0 ? 'future' : 'stale');
        continue;
      }
      requireInput(text(row.query) && text(row.cursor) && text(row.ref) && bounded(row.items, 256), 'Invalid held snapshot');
      const returned = new Set();
      for (const { id: raw, route } of row.items) {
        const id = identity(raw);
        requireInput(text(route), 'Missing provenance route');
        returned.add(id);
        if (seenBefore.has(id)) observedAgain.add(id);
        if (!items.has(id)) {
          items.set(id, { id, firstSeenOn: reviewOn, screened: false,
            reconciliationRequired: id.startsWith('preprint:'), provenance: [] });
          newScreening.push(id);
        }
        const provenance = items.get(id).provenance;
        if (!provenance.some(p => p.source === source && p.route === route && p.ref === row.ref)) {
          provenance.push({ source, route, ref: row.ref });
        }
      }
      const ids = [...returned].sort();
      const prior = state.baseline;
      const revised = Boolean(prior && prior.query !== row.query);
      if (revised) state.priorCoverage.push(prior);
      const status = !prior || revised ? 'baseline' :
        prior.limit === row.status && JSON.stringify(prior.ids) === JSON.stringify(ids) ? 'current-and-unchanged' : 'changed';
      state.cursor = row.cursor;
      state.baseline = { query: row.query, observedOn: row.observedOn, ref: row.ref, limit: row.status, ids };
      coverage.push({ source, status, revised, cursor: state.cursor, ...state.baseline });
    }
    for (const raw of screened) {
      const id = identity(raw);
      requireInput(items.has(id), 'Screening disposition refers to an unknown item');
      items.get(id).screened = true;
    }
    reports.push({ reviewOn, coverage, newScreening, seenBefore: [...observedAgain] });
  }
  return { reports, sources: [...states].map(([source, state]) => ({ source, ...state })),
    items: [...items.values()], queue: [...items.values()].filter(item => !item.screened).map(item => item.id) };
}

// One local three-period review. Each later period is compared to the first period of its own source.
export function reviewMetricSeries({ periods, thresholdBps, reviewer, overlapRef }) {
  requireInput(Array.isArray(periods) && periods.length === 3 && text(reviewer) && text(overlapRef) &&
    Number.isInteger(thresholdBps) && thresholdBps > 0 && thresholdBps <= 10_000, 'Invalid review parameters');
  const coverageIssues = [{ reason: 'unresolved-source-overlap', ref: overlapRef }];
  const comparisons = [];
  const proposedReviews = [];
  const first = new Map();
  const series = [];
  let previousEnd = -Infinity;
  for (const { start, end, rows } of periods) {
    const startDay = day(start), endDay = day(end);
    requireInput(startDay > previousEnd && endDay >= startDay && Array.isArray(rows) && rows.length === 2,
      'Expected three non-overlapping two-source periods');
    previousEnd = endDay;
    const duration = endDay - startDay + 1;
    const sources = new Set();
    const separate = [];
    for (const row of rows) {
      const { source, ref, metric, population, attributionDays, numerator, denominator } = row;
      requireInput([source, ref, metric, population].every(text) && !sources.has(source) &&
        Number.isInteger(attributionDays) && attributionDays > 0 && attributionDays <= 365 &&
        Number.isSafeInteger(numerator) && Number.isSafeInteger(denominator) &&
        denominator > 0 && numerator >= 0 && numerator <= denominator, 'Invalid source observation');
      sources.add(source);
      const observation = { source, ref, metric, population, attributionDays, numerator, denominator };
      separate.push(observation);
      if (series.length === 0) {
        first.set(source, { ...observation, duration });
        continue;
      }
      const baseline = first.get(source);
      requireInput(baseline, 'Source changed across periods');
      const link = { source, baselineRef: baseline.ref, ref };
      const reasons = [];
      if (duration !== baseline.duration) reasons.push('period-length-shift');
      if (attributionDays !== baseline.attributionDays) reasons.push('attribution-window-shift');
      if (metric !== baseline.metric) reasons.push('metric-shift');
      if (population !== baseline.population || denominator !== baseline.denominator) reasons.push('denominator-shift');
      if (reasons.length) {
        comparisons.push({ ...link, status: 'not-comparable', reasons });
        continue;
      }
      const delta = BigInt(numerator) - BigInt(baseline.numerator);
      const breached = (delta < 0n ? -delta : delta) * 10_000n > BigInt(thresholdBps) * BigInt(denominator);
      comparisons.push({ ...link, status: breached ? 'threshold-breach' : 'within-threshold' });
      if (breached) proposedReviews.push({ ...link, reviewer, status: 'proposed-only' });
    }
    if (separate[0].attributionDays !== separate[1].attributionDays) {
      coverageIssues.push({ reason: 'different-attribution-windows', start, refs: separate.map(row => row.ref) });
    }
    series.push({ start, end, rows: separate });
  }
  return { coverageIssues, series, comparisons, proposedReviews, pooledTrend: null, causalClaim: null };
}
