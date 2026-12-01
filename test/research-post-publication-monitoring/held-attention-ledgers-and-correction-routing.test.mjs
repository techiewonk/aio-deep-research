import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewMetricSeries } from '../../skills/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.mjs';
import {
  annualImpact, attentionLedger, classificationReceipt, discoveryLedger, draftPrivateDigest,
  reviewQueueCapacity, reviewWatchlistDelta,
} from '../../skills/research-post-publication-monitoring/scripts/check-held-attention-ledgers-and-correction-routing.mjs';

const work = '10.99999/mock-work';
const alias = `https://doi.org/${work.toUpperCase()}`;
const other = '10.99999/mock-other';
const day = n => `2030-04-${String(n).padStart(2, '0')}`;

test('queue exposure must be known before ranking or routing a breach', () => {
  const a = { queue: 'indexing', ref: 'export-a', load: 9, capacity: 10, thresholdBps: 8_000 };
  const b = { queue: 'screening', ref: 'export-b', load: 100, capacity: null, thresholdBps: 7_500 };
  assert.deepEqual(reviewQueueCapacity([a, b], 'fixture-reviewer'), {
    ranks: [{ ...a, rank: 1, breach: true }], withheld: [{ ...b, reason: 'missing-exposure' }],
    proposedReviews: [{ queue: 'indexing', ref: 'export-a', reviewer: 'fixture-reviewer', status: 'proposed-only' }],
  });
  assert.deepEqual(reviewQueueCapacity([{ ...a, load: 8 }], 'fixture-reviewer').proposedReviews, []);
});

test('a changed exposure definition blocks routing even when the denominator count is unchanged', () => {
  const row = (source, n, numerator, population) => ({ source, ref: `${source}-${n}`, metric: 'mock-queue-rate',
    population, attributionDays: 1, numerator, denominator: 100 });
  const report = reviewMetricSeries({ reviewer: 'fixture-reviewer', thresholdBps: 500, overlapRef: 'overlap-unresolved',
    periods: [1, 2, 3].map(n => ({ start: day(n), end: day(n), rows: [
      row('a', n, [10, 25, 90][n - 1], n === 3 ? 'eligible-plus-pending' : 'eligible'), row('b', n, 10, 'eligible-b'),
    ] })) });
  assert.deepEqual(report.comparisons[2], { source: 'a', baselineRef: 'a-1', ref: 'a-3', status: 'not-comparable',
    reasons: ['denominator-shift'] });
  assert.deepEqual(report.proposedReviews, [{ source: 'a', baselineRef: 'a-1', ref: 'a-2', reviewer: 'fixture-reviewer', status: 'proposed-only' }]);
  assert.deepEqual(report.coverageIssues, [{ reason: 'unresolved-source-overlap', ref: 'overlap-unresolved' }]);
  assert.equal(report.pooledTrend, null);
  assert.equal(report.causalClaim, null);
});

test('annual snapshots preserve a missing year and category changes without imputing values', () => {
  const first = { year: 2027, capturedOn: '2028-01-01', source: 'export-2027', category: 'Mock-A', value: 0.8, quartile: 'Q3' };
  const gap = { year: 2028, capturedOn: null, source: 'coverage-note', category: null, value: null, quartile: null };
  const last = { year: 2029, capturedOn: '2030-01-01', source: 'export-2029', category: 'Mock-B', value: 1.2, quartile: 'Q2' };
  assert.deepEqual(annualImpact([last, first, gap]), [first, gap, last]);
});

test('one held ledger distinguishes event types, alias repeats, missing scope, measured zero and unknown values', () => {
  const coverage = { start: '2030-03-02', end: day(30) };
  const span30 = { start: day(1), end: day(30) };
  const mention = { work, kind: 'mention', source: 'feed-a', ref: 'a:1', eventId: 'event-1', eventOn: day(5), capturedOn: day(29), coverage: null };
  const repeat = { ...mention, work: alias, ref: 'a:2', capturedOn: day(30) };
  const citation = { ...mention, kind: 'citation', source: 'feed-b', ref: 'b:1', capturedOn: day(30), coverage: span30 };
  const correction = { ...mention, kind: 'correction', ref: 'a:3', eventId: 'event-2', eventOn: day(20) };
  const snapshot = { work, source: 'feed-b', ref: 'b:2', capturedOn: day(30), coverage: span30 };
  const zero = { ...snapshot, kind: 'citation', availability: 'measured', value: 0 };
  const unknown = { ...snapshot, source: 'feed-a', ref: 'a:4', kind: 'mention', coverage: null, availability: 'unavailable', value: null };
  const usage = { ...snapshot, ref: 'b:3', kind: 'usage', coverage, availability: 'suppressed', value: null };
  const ledger = attentionLedger([mention, repeat, repeat, citation, correction, zero, { ...zero, work: alias, ref: 'b:4' }, unknown, usage]);
  assert.equal(ledger.length, 6);
  assert.deepEqual(ledger.slice(0, 3).map(x => [x.kind, x.eventOn, x.route]), [
    ['mention', day(5), 'observation'], ['citation', day(5), 'observation'], ['correction', day(20), 'notice-review'],
  ]);
  assert.deepEqual(ledger[0].captures, [
    { ref: 'a:1', capturedOn: day(29), coverage: null, coverageIssue: 'unknown-scope' },
    { ref: 'a:2', capturedOn: day(30), coverage: null, coverageIssue: 'unknown-scope' },
  ]);
  assert.deepEqual(ledger[1].captures, [{ ref: 'b:1', capturedOn: day(30), coverage: span30, coverageIssue: null }]);
  assert.equal(ledger[2].captures[0].capturedOn, day(29));
  assert.deepEqual(ledger.slice(3).map(x => [x.work, x.kind, x.source, x.value, x.availability]), [
    [work, 'citation', 'feed-b', 0, 'measured'], [work, 'mention', 'feed-a', null, 'unavailable'],
    [work, 'usage', 'feed-b', null, 'suppressed'],
  ]);
  assert.deepEqual(ledger[3].captures.map(x => x.ref), ['b:2', 'b:4']);
  assert.deepEqual(ledger[3].captures[1], { ref: 'b:4', capturedOn: day(30), coverage: span30, coverageIssue: null });
  assert.deepEqual(ledger[4].captures[0], { ref: 'a:4', capturedOn: day(30), coverage: null, coverageIssue: 'unknown-scope' });
  assert.throws(() => attentionLedger([zero, { ...zero, value: 1 }]), /Conflicting repeat/);
});

test('fixed discovery grid leaves one missed capture unknown and keeps evidence types separate', () => {
  const questions = ['Fixed Q1', 'Fixed Q2'];
  const surfaces = ['fixture surface A', 'fixture surface B'];
  const dates = [day(2), day(3)];
  const captures = dates.flatMap(capturedOn => surfaces.flatMap(surface => questions.map(question => ({
    capturedOn, surface, question, ref: `${capturedOn}/${surface}/${question}`,
    mentioned: false, citations: [], proxies: [],
  })))).slice(0, 7);
  captures[0].mentioned = true;
  captures[1].citations = [alias];
  captures[2].proxies = ['mock catalog listing'];
  captures[2].citations = [other];
  const ledger = discoveryLedger({ work, questions, surfaces, dates, captures });
  assert.equal(ledger.length, 8);
  assert.deepEqual(ledger.map(r => [r.question, r.surface, r.capturedOn]),
    dates.flatMap(d => surfaces.flatMap(s => questions.map(q => [q, s, d]))));
  assert.deepEqual(ledger.slice(0, 4).map(r => [r.mentioned, r.exactCitation, r.proxies]), [
    [true, false, []], [false, true, []], [false, false, ['mock catalog listing']], [false, false, []],
  ]);
  assert.deepEqual(ledger[7], { question: questions[1], surface: surfaces[1], capturedOn: dates[1],
    status: 'unknown', ref: null, mentioned: null, exactCitation: null, proxies: null });
});

test('dated private digest excludes duplicate leads and stale updates; source appears once', () => {
  const update = { work, eventOn: day(4), capturedOn: day(5), status: 'source-confirmed', sourceRef: 'held-update', note: 'Mock update' };
  const lead = { ...update, status: 'lead', sourceRef: 'held-lead' };
  const stale = { ...update, eventOn: day(1), sourceRef: 'held-stale' };
  const { status: _, ...expected } = update;
  assert.deepEqual(draftPrivateDigest({ start: day(2), end: day(6), audience: 'fixture-review',
    records: [lead, { ...lead, work: alias }, update, { ...update, work: alias }, stale] }), {
    start: day(2), end: day(6), audience: 'fixture-review', status: 'private-draft', delivery: 'not-sent', updates: [expected],
  });
});

test('fictional variant metadata preserves conflicting labels and review levels at one release', () => {
  const assertions = [
    { source: 'fixture-a', ref: 'assertion-1', reviewLevel: 'level-A', classification: 'label-a' },
    { source: 'fixture-b', ref: 'assertion-2', reviewLevel: 'level-B', classification: 'label-b' },
  ];
  assert.deepEqual(classificationReceipt({ record: 'fictional-human-variant-no-sequence', release: 'fixture-release-1', assertions }), {
    record: 'fictional-human-variant-no-sequence', release: 'fixture-release-1', assertions, conflict: true,
    selectedClassification: null, recommendation: null,
  });
});

test('a correction on one alias selectively reopens dependent claims and leaves other paths intact', () => {
  const alternate = '10.99999/mock-alternate';
  const studies = [{ study: 'study-a', aliases: [work, alternate] }, { study: 'study-b', aliases: [other] }];
  const a = { work, ref: 'evidence-a' };
  const b = { work: alternate, ref: 'evidence-b' };
  const c = { work: other, ref: 'evidence-c' };
  const correction = { work: `https://doi.org/${alternate.toUpperCase()}`, ref: 'held-correction', observedOn: day(6) };
  assert.deepEqual(reviewWatchlistDelta({ studies, claims: [{ claim: 'claim-a', paths: [a, b, c] },
    { claim: 'claim-b', paths: [c] }], correction }), {
    correction: { study: 'study-a', ref: 'held-correction', observedOn: day(6) }, claims: [
      { claim: 'claim-a', status: 'reopened', evidence: [{ ...a, study: 'study-a', status: 'recheck' },
        { ...b, study: 'study-a', status: 'recheck' }, { ...c, study: 'study-b', status: 'retained' }],
      trackedStudies: ['study-a', 'study-b'], unaffectedStudies: ['study-b'] },
      { claim: 'claim-b', status: 'unchanged', evidence: [{ ...c, study: 'study-b', status: 'retained' }],
        trackedStudies: ['study-b'], unaffectedStudies: ['study-b'] },
    ],
  });
});
