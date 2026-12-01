import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replayWatchlist, reviewMetricSeries } from '../../../skills/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.mjs';

const doi = '10.99999/mock-paper';
const other = '10.99999/mock-other';
const hit = (route, id = doi) => ({ id, route });
const date = n => `2026-01-0${n}`;
const snapshot = (source, n, items, overrides = {}) => ({ source, status: 'complete', observedOn: date(n),
  query: 'q1', cursor: `${source}-cursor-${n}`, ref: `${source}-export-${n}`, items, ...overrides });
const window = (n, snapshots, screened = []) => ({ reviewOn: date(n), snapshots, screened });
const replay = (sources, windows) => replayWatchlist({ sources, windows, maxAgeDays: 1 });
const additions = result => result.reports.map(report => report.newScreening);

test('F1: two seed DOI alerts and one query alert produce one screening item across two windows', () => {
  const result = replay(['citations', 'query'], [
    window(1, [snapshot('citations', 1, [hit('seed:10.99999/seed-a')]), snapshot('query', 1, [hit('query:q1')])]),
    window(2, [snapshot('citations', 2, [hit('seed:10.99999/seed-b', `https://doi.org/${doi.toUpperCase()}`)])]),
  ]);
  assert.deepEqual(additions(result), [[doi], []]);
  assert.deepEqual(result.queue, [doi]);
  assert.deepEqual(result.items[0].provenance, [
    { source: 'citations', route: 'seed:10.99999/seed-a', ref: 'citations-export-1' },
    { source: 'query', route: 'query:q1', ref: 'query-export-1' },
    { source: 'citations', route: 'seed:10.99999/seed-b', ref: 'citations-export-2' },
  ]);
});

test('F1: simulated review separates changed, current-and-unchanged, and expired unavailable', () => {
  const sources = ['added', 'same', 'expired'];
  const first = sources.map(s => snapshot(s, 1, [hit(s)]));
  const result = replay(sources, [window(1, first), window(3, [
    snapshot('added', 3, [hit('added'), hit('added', other)]), snapshot('same', 2, [hit('same')]), first[2],
  ])]);
  assert.deepEqual(result.reports[1].coverage.map(row => row.status), ['changed', 'current-and-unchanged', 'unavailable']);
  assert.deepEqual(result.reports[1].coverage[2], { source: 'expired', status: 'unavailable', reason: 'stale', cursor: 'expired-cursor-1' });
});

test('F1: partial replay keeps its old cursor and complete replay never promotes a lead twice', () => {
  const first = window(1, [snapshot('ended', 1, [hit('feed:e')]), snapshot('working', 1, [])]);
  const second = window(2, [snapshot('ended', 2, [hit('unusable-lead', other)], { status: 'partial' }),
    snapshot('working', 2, [hit('feed:w'), hit('feed:w')])]);
  const result = replay(['ended', 'working'], [first, second]);
  assert.deepEqual(result, replay(['ended', 'working'], JSON.parse(JSON.stringify([first, second]))));
  assert.deepEqual(additions(result), [[doi], []]);
  assert.deepEqual(result.queue, [doi]);
  assert.deepEqual(result.reports[1].coverage[0], { source: 'ended', status: 'unavailable', reason: 'partial', cursor: 'ended-cursor-1' });
  assert.equal(result.sources[1].cursor, 'working-cursor-2');
  assert.equal(result.items[0].provenance.length, 2);
});

test('F1: screened duplicate stays out of the queue while both feed references survive', () => {
  const result = replay(['feed'], [window(1, [snapshot('feed', 1, [hit('feed')])], [doi]),
    window(2, [snapshot('feed', 2, [hit('feed'), hit('feed', other)])])]);
  assert.deepEqual(additions(result), [[doi], [other]]);
  assert.deepEqual(result.queue, [other]);
  assert.ok(result.items[0].screened);
  assert.deepEqual(result.items[0].provenance.map(p => p.ref), ['feed-export-1', 'feed-export-2']);
});

test('shared watchlist: repeated DOI gets one intake, two routes, retained failed cursor and a reset baseline', () => {
  const windows = [window(1, [snapshot('a', 1, [hit('seed:a')]), snapshot('b', 1, [])]),
    window(2, [snapshot('a', 2, [], { status: 'failed' }), snapshot('b', 2, [hit('query:b')], { query: 'q2' })])];
  const result = replay(['a', 'b'], windows);
  assert.deepEqual(replay(['a', 'b'], JSON.parse(JSON.stringify(windows))), result);
  assert.deepEqual(additions(result), [[doi], []]);
  assert.deepEqual(result.queue, [doi]);
  assert.deepEqual(result.items[0].provenance.map(p => p.route), ['seed:a', 'query:b']);
  assert.deepEqual(result.reports[1].coverage[0], { source: 'a', status: 'unavailable', reason: 'failed', cursor: 'a-cursor-1' });
  assert.equal(result.sources[0].cursor, 'a-cursor-1');
  assert.equal(result.reports[1].coverage[1].status, 'baseline');
  assert.equal(result.reports[1].coverage[1].revised, true);
  assert.equal(result.sources[1].baseline.query, 'q2');
  assert.equal(result.sources[1].priorCoverage[0].query, 'q1');
});

test('F2: two feed exports preserve both DOI provenance records and flag a new preprint', () => {
  const preprint = 'preprint:mock-7.v2';
  const result = replay(['feed-a', 'feed-b'], [
    window(1, [snapshot('feed-a', 1, [hit('feed:a')])]),
    window(2, [snapshot('feed-b', 2, [hit('feed:b', `https://doi.org/${doi}`), hit('feed:b', preprint)])]),
  ]);
  assert.deepEqual(additions(result), [[doi], [preprint]]);
  assert.deepEqual(result.items[0].provenance, [
    { source: 'feed-a', route: 'feed:a', ref: 'feed-a-export-1' },
    { source: 'feed-b', route: 'feed:b', ref: 'feed-b-export-2' },
  ]);
  assert.deepEqual(result.items[1], { id: preprint, firstSeenOn: date(2), screened: false, reconciliationRequired: true,
    provenance: [{ source: 'feed-b', route: 'feed:b', ref: 'feed-b-export-2' }] });
});

test('F2: capped absence does not erase seen identity and query revision records old coverage', () => {
  const rows = [snapshot('query', 1, [hit('query:q1')], { status: 'capped' }),
    snapshot('query', 2, [hit('query:q1', other)], { status: 'capped' }),
    snapshot('query', 3, [hit('query:q1')], { status: 'capped' }),
    snapshot('query', 4, [hit('query:q2', other)], { query: 'q2' })];
  const result = replay(['query'], rows.map((row, i) => window(i + 1, [row])));
  assert.deepEqual(additions(result), [[doi], [other], [], []]);
  assert.deepEqual(result.reports[1].coverage[0].ids, [other]);
  assert.deepEqual(result.reports[2].seenBefore, [doi]);
  assert.equal(result.items[0].firstSeenOn, date(1));
  assert.equal(result.reports[3].coverage[0].status, 'baseline');
  assert.equal(result.sources[0].baseline.query, 'q2');
  assert.deepEqual(result.sources[0].priorCoverage, [
    { query: 'q1', observedOn: date(3), ref: 'query-export-3', limit: 'capped', ids: [doi] },
  ]);
});

test('F2: two citing snapshots keep distinct seed edges and distinguish failure from an empty result', () => {
  const result = replay(['citations', 'failed', 'empty'], [
    window(1, [snapshot('citations', 1, [hit('seed:10.99999/a')]), snapshot('failed', 1, []), snapshot('empty', 1, [])]),
    window(2, [snapshot('citations', 2, [hit('seed:10.99999/b')]), snapshot('failed', 2, [], { status: 'failed' }),
      snapshot('empty', 2, [])]),
  ]);
  assert.deepEqual(additions(result), [[doi], []]);
  assert.deepEqual(result.items[0].provenance, [
    { source: 'citations', route: 'seed:10.99999/a', ref: 'citations-export-1' },
    { source: 'citations', route: 'seed:10.99999/b', ref: 'citations-export-2' },
  ]);
  const [, failed, empty] = result.reports[1].coverage;
  assert.deepEqual(failed, { source: 'failed', status: 'unavailable', reason: 'failed', cursor: 'failed-cursor-1' });
  assert.equal(empty.status, 'current-and-unchanged');
  assert.deepEqual(empty.ids, []);
});

const frozenMetricInput = () => {
  const row = (source, n, attributionDays, numerator, denominator = 100) => ({ source,
    ref: `${source}-period-${n}`, metric: 'mock-activity-rate', population: `${source}-set`, attributionDays, numerator, denominator });
  return { reviewer: 'fixture-reviewer', thresholdBps: 500, overlapRef: 'held-ambiguous-overlap', periods: [
    { start: date(1), end: date(2), rows: [row('a', 1, 7, 10), row('b', 1, 14, 50)] },
    { start: date(3), end: date(4), rows: [row('a', 2, 7, 25), row('b', 2, 14, 55)] },
    { start: date(5), end: date(6), rows: [row('a', 3, 7, 80, 200), row('b', 3, 14, 50)] },
  ] };
};

test('F2 metric original: preserve separate totals for different windows and flag unresolved overlap', () => {
  const input = frozenMetricInput();
  const report = reviewMetricSeries(input);
  assert.deepEqual(report.series, input.periods);
  assert.deepEqual(report.coverageIssues, [
    { reason: 'unresolved-source-overlap', ref: 'held-ambiguous-overlap' },
    ...input.periods.map(p => ({ reason: 'different-attribution-windows', start: p.start, refs: p.rows.map(row => row.ref) })),
  ]);
  assert.ok(report.series.every(p => !Object.hasOwn(p, 'total')));
  assert.equal(report.pooledTrend, null);
});

test('F2 metric consolidated: only the comparable breach gets a named proposed review', () => {
  const report = reviewMetricSeries(frozenMetricInput());
  assert.deepEqual(report.comparisons.map(c => c.status), [
    'threshold-breach', 'within-threshold', 'not-comparable', 'within-threshold',
  ]);
  assert.deepEqual(report.comparisons[2], { source: 'a', baselineRef: 'a-period-1', ref: 'a-period-3',
    status: 'not-comparable', reasons: ['denominator-shift'] });
  assert.deepEqual(report.proposedReviews, [{ source: 'a', baselineRef: 'a-period-1', ref: 'a-period-2',
    reviewer: 'fixture-reviewer', status: 'proposed-only' }]);
  assert.equal(report.coverageIssues[0].reason, 'unresolved-source-overlap');
  assert.equal(report.pooledTrend, null);
  assert.equal(report.causalClaim, null);
});
