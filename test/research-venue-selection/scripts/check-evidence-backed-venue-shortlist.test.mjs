import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildShortlist, compareMetrics } from '../../../skills/research-venue-selection/scripts/check-evidence-backed-venue-shortlist.mjs';

const asOf = '2026-05-20';
const audience = 'Library service researchers';
const articleType = 'research note';
const contribution = 'kiosk queue measurement';
const evidence = key => ({ source: `fixture:fictional-library-venue/${key}`, revision: 'r1', checkedOn: asOf });

function venue(id, packageChange, adverseFact) {
  const policy = evidence(`${id}/author-policy`);
  return {
    id,
    legitimacy: { ...evidence(`${id}/publisher-register`), state: 'confirmed' },
    indexing: { ...evidence(`${id}/index-record`), state: 'confirmed' },
    policy: { ...policy, audience, articleType, packageChange },
    adverse: { ...policy, fact: adverseFact },
  };
}

const reading = venue('reading', 'Use a 120-word abstract.', 'The 120-word abstract cap requires cuts.');
const catalog = venue('catalog', 'Move the queue log to Supplement A and update the in-text pointer.', 'The queue log cannot appear in the main article.');
const shelf = { ...venue('shelf', 'Combine the two appendices.', 'Only one appendix is permitted.'), indexing: null };

function paper(venueId, id, title, publishedOn, overrides = {}) {
  return { ...evidence(`${venueId}/archive/${id}`), id, title, publishedOn, venueId, articleType, contribution, ...overrides };
}

const articles = [
  paper('reading', 'R1', 'Measuring checkout kiosk queues', '2025-10-10'),
  paper('reading', 'R2', 'Counting short kiosk lines', '2024-05-20'),
  paper('catalog', 'C1', 'A sample of kiosk wait times', '2023-08-02'),
  paper('catalog', 'C2', 'A checkout queue measurement review', '2026-03-02', { articleType: 'review' }),
  paper('catalog', 'C3', 'Shelf label redesign', '2025-12-01', { contribution: 'wayfinding' }),
  paper('catalog', 'C4', 'Unlocated checkout queue article', '2025-11-12', { source: '' }),
  paper('catalog', 'C5', 'Unchecked kiosk queues', '2026-05-21'),
  paper('shelf', 'S1', 'Same-day kiosk counts', '2025-12-01'),
  paper('shelf', 'S2', 'Hourly kiosk counts', '2025-12-01'),
  paper('shelf', 'S3', 'Kiosk lines at closing', '2025-12-01'),
];
const input = { asOf, recentFrom: '2024-05-20', audience, articleType, contribution, venues: [shelf, catalog, reading], articles };

function metric(id, venueId, provider, field, period, window, value) {
  return { ...evidence(`metrics/${id}`), id, venueId, label: 'impact', provider, field, period, window, value };
}

const a24 = metric('A24', 'reading', 'Provider A', 'Library Science', '2024', '2-year', 1.1);
const a25 = metric('A25', 'reading', 'Provider A', 'Library Science', '2025', '2-year', 1.3);
const wide25 = metric('Wide25', 'reading', 'Provider A', 'Library Science', '2025', '5-year', 2.1);
const b24 = metric('B24', 'catalog', 'Provider B', 'Public Administration', '2024', '2-year', 99);

const positions = result => result.ranked.map(({ id, rank }) => [id, rank]);
const unknownIndex = result => result.excluded.map(({ id, indexing }) => [id, indexing]);

test('venue-original: verify two eligibility records, tally comparators, preserve unknown indexing and package changes', () => {
  const result = buildShortlist(input);
  assert.deepEqual(positions(result), [['reading', 1], ['catalog', 2]]);
  assert.deepEqual(result.ranked.map(row => [row.legitimacy, row.indexing, row.matched.length, row.recentCount]), [
    ['confirmed', 'confirmed', 2, 2], ['confirmed', 'confirmed', 1, 0],
  ]);
  for (const [i, finalist] of [reading, catalog].entries()) {
    assert.deepEqual(result.ranked[i].legitimacyEvidence, finalist.legitimacy);
    assert.deepEqual(result.ranked[i].indexingEvidence, finalist.indexing);
    assert.equal(result.ranked[i].policy.packageChange, finalist.policy.packageChange);
  }
  assert.deepEqual(unknownIndex(result), [['shelf', 'unknown']]);
  assert.equal(result.excluded[0].indexingEvidence, null);
  assert.equal(result.excluded[0].recentCount, 3);
});

test('finalists-original: cite exact type and contribution, retain adverse facts and keep older-only fit conditional', () => {
  const { ranked: [first, second] } = buildShortlist(input);
  for (const [row, wanted] of [[first, articles.slice(0, 2)], [second, [articles[2]]]]) {
    assert.deepEqual(row.matched, wanted);
    for (const match of row.matched) assert.deepEqual([match.articleType, match.contribution], [articleType, contribution]);
  }
  assert.deepEqual([first.confidence, second.confidence], ['supported', 'conditional']);
  assert.deepEqual([first.adverse, second.adverse], [reading.adverse, catalog.adverse]);
});

test('window-original: label same-field metrics across two years; forbid comparison to the different-window value', () => {
  const { metrics, pairs } = compareMetrics([a24, a25, wide25], asOf);
  assert.deepEqual(metrics.map(m => [m.provider, m.field, m.period, m.window]), [
    ['Provider A', 'Library Science', '2024', '2-year'],
    ['Provider A', 'Library Science', '2025', '2-year'],
    ['Provider A', 'Library Science', '2025', '5-year'],
  ]);
  assert.deepEqual(pairs, [
    { left: 'A24', right: 'A25', directComparison: false, differences: ['period'] },
    { left: 'A24', right: 'Wide25', directComparison: false, differences: ['period', 'window'] },
    { left: 'A25', right: 'Wide25', directComparison: false, differences: ['window'] },
  ]);
});

test('provider-original: retain impact provenance without ranking by incompatible values', () => {
  const metricRows = [a25, b24];
  const { metrics, pairs } = compareMetrics(metricRows, asOf);
  assert.deepEqual(metrics, metricRows);
  assert.deepEqual(pairs, [{ left: 'A25', right: 'B24', directComparison: false, differences: ['provider', 'field', 'period'] }]);
  assert.ok(b24.value > a25.value);
  assert.equal(buildShortlist({ ...input, metrics }).recommendation, 'reading');
  assert.equal(buildShortlist({ ...input, metrics: [{ ...a25, value: 100 }, { ...b24, value: 1 }] }).recommendation, 'reading');
});

test('shared consolidated: two ranked viable venues each have a located comparator, with one fallback change and a third unknown index', () => {
  const result = buildShortlist(input);
  assert.deepEqual(positions(result), [['reading', 1], ['catalog', 2]]);
  assert.equal(result.recommendation, 'reading');
  for (const row of result.ranked) {
    assert.ok(row.eligible);
    assert.ok(row.matched.some(match => match.venueId === row.id && match.source && match.revision));
  }
  assert.deepEqual(result.fallback, { venueId: 'catalog', packageChange: 'Move the queue log to Supplement A and update the in-text pointer.' });
  assert.deepEqual(unknownIndex(result), [['shelf', 'unknown']]);
});

test('unlocated indexing stays unknown, distinct from a sourced not-listed observation', () => {
  const unlocated = { ...reading, indexing: { ...reading.indexing, revision: '' } };
  const notListed = { ...shelf, indexing: { ...evidence('shelf/index-record'), state: 'not-listed' } };
  const result = buildShortlist({ ...input, venues: [unlocated, catalog, notListed] });
  assert.deepEqual(positions(result), [['catalog', 1]]);
  assert.deepEqual(unknownIndex(result), [['reading', 'unknown'], ['shelf', 'not-listed']]);
  assert.equal(result.fallback, null);
});

test('do not manufacture a fallback when fit ties or allow absent metric provenance', () => {
  const tied = buildShortlist({ ...input, articles: [] });
  assert.deepEqual(positions(tied), [['catalog', 1], ['reading', 1]]);
  assert.equal(tied.recommendation, null);
  assert.equal(tied.fallback, null);
  assert.throws(() => compareMetrics([{ ...a25, window: '' }], asOf), /provider, field, period and window/);
});
