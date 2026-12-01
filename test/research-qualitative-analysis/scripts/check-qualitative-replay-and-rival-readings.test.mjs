import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readQualitativeReplay } from '../../../skills/research-qualitative-analysis/scripts/check-qualitative-replay-and-rival-readings.mjs';

const replay = readQualitativeReplay();

// Feedback/version units reuse test/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.test.mjs in the pool.
test('same goal, separate abandonment triggers; requests do not establish adoption', () => {
  const r = replay.switching;
  assert.equal(r.goal, 'Keep track of lending notes');
  assert.deepEqual(r.abandonment.map(({ id, trigger }) => [id, trigger]), [
    ['switch:1', 'duplicate notes after sync'], ['switch:2', 'no keyboard export'],
  ]);
  assert.ok(r.abandonment.every(episode => episode.used && episode.stopped && episode.text));
  assert.deepEqual(r.nonAdoption.map(r => r.id), ['switch:4']);
  assert.deepEqual(r.requests.map(r => r.id), ['switch:3']);
  assert.deepEqual(r.adoption, { criterion: 'Offline editing would motivate adoption', evidence: [], status: 'untested' });
});

test('version both text transforms and preserve raw locators for lost lexical contrasts', () => {
  const r = replay.normalization;
  assert.deepEqual([r.languageTagsVersion, r.baselineVersion, r.alternateVersion],
    ['declared-language/1', 'nfc/1', 'nfd-drop-marks-nfc/1']);
  assert.deepEqual(r.tokens.map(({ locator, language, raw, baseline, alternate }) => [locator, language, raw, baseline, alternate]), [
    ['tokens:1', 'es', 'sí', 'sí', 'si'], ['tokens:2', 'es', 'si', 'si', 'si'],
    ['tokens:3', 'fr', 'où', 'où', 'ou'], ['tokens:4', 'fr', 'ou', 'ou', 'ou'],
  ]);
  assert.deepEqual(r.comparisons, [
    { locators: ['tokens:1', 'tokens:2'], distinction: 'affirmation versus condition', baselineDistinct: true, alternateDistinct: false },
    { locators: ['tokens:3', 'tokens:4'], distinction: 'place versus disjunction', baselineDistinct: true, alternateDistinct: false },
  ]);
});

test('interview handoff requires the permitted line, exact quote, and matching question', () => {
  const r = replay.interview;
  assert.deepEqual(r.handoff.map(({ id, status, answer }) => [id, status, answer]), [
    ['Q1', 'source-matched-in-fixture', { locator: 'interview:2', quote: 'The menu was out of reach, so I wrote the code on paper.' }],
    ['Q2', 'unanswered', null],
  ]);
  assert.deepEqual(r.rejected, [
    { id: 'Q1', reason: 'quotation-mismatch' }, { id: 'Q3', reason: 'locator-not-permitted' },
    { id: 'Q2', reason: 'prompt-mismatch' },
  ]);
  assert.doesNotMatch(JSON.stringify(r), /always preferred paper|found another way/);
  assert.deepEqual(r.brief, {
    barrier: { text: 'The menu was out of reach', locator: 'interview:2', status: 'stated' },
    workaround: { text: 'I wrote the code on paper', locator: 'interview:2', status: 'stated' },
    goal: { text: 'Keep the code available later', context: 'interview:2', status: 'inferred',
      followUp: 'What did you expect to do with the paper code?' },
  });
});

test('sampling separates canonical threads, popularity, capture lineage and unavailable coverage', () => {
  const r = replay.social;
  assert.deepEqual([r.cap, r.selectedCaptures, r.distinctEligibleThreads, r.mostLikedCapture], [4, 4, 2, 'capture:1']);
  assert.deepEqual(r.coverage.map(c => [c.exportId, c.alias, c.from, c.through, c.state, c.eligibleBeforeCap, c.selected]), [
    ['forum', 'lending index', '2030-01-01', '2030-01-07', 'saved', 3, 2],
    ['video', 'loan tracker', '2030-01-04', '2030-01-09', 'saved', 3, 2],
    ['video', 'index notes', '2030-01-01', '2030-01-03', 'failed', null, null],
  ]);
  assert.deepEqual(r.threads.map(({ thread, evidence }) => [thread, evidence.map(c => [c.id, c.parent, c.likes, c.likesStatus, c.replies])]), [
    ['origin:a', [['capture:1', 'forum:a', 300, 'observed', 'inaccessible'],
      ['capture:2', 'video:b', null, 'withheld', 'saved'], ['capture:3', 'video:c', 0, 'observed', 'saved']]],
    ['origin:d', [['capture:4', 'forum:d', 1, 'observed', 'saved']]],
  ]);
  assert.deepEqual(r.unavailable, [{ query: 1, parent: 'video:e', reason: 'comments unavailable' }]);
  assert.equal(r.populationPrevalence, null);
});

test('matched topics preserve representative passages and flag association loss across distinct variants', () => {
  const d = replay.textRoutes.discovery;
  assert.equal(d.origin, 'supplied-fictional-assignments');
  assert.deepEqual(d.strata, ['desk', 'remote']);
  const [primary, alternateSeed, alternateCount] = d.variants;
  assert.deepEqual(d.variants.map(v => [v.seed, v.k, v.topics.labels.id]), [[3, 2, 'a'], [8, 2, 'd'], [3, 3, 'g']]);
  assert.deepEqual(primary.topics.access.association, { numerator: [1, 0], denominator: [3, 3], difference: 1 / 3 });
  assert.deepEqual(primary.topics.access.representatives, [
    { locator: 'survey:3', stratum: 'desk', passage: 'Keyboard navigation stopped.' },
  ]);
  assert.deepEqual(primary.topics.labels.representatives.map(row => row.locator), ['survey:1', 'survey:2', 'survey:4']);
  for (const variant of [alternateSeed, alternateCount]) {
    assert.deepEqual(variant.topics.access, { status: 'absent', association: null });
    assert.deepEqual(variant.topics.labels.association, primary.topics.labels.association);
  }
  assert.deepEqual(d.sensitivity, [
    { seed: 8, k: 2, changed: 'seed', lost: ['access'], sameMembers: ['labels'] },
    { seed: 3, k: 3, changed: 'topic-count', lost: ['access'], sameMembers: ['labels'] },
  ]);
});

test('fictional reference agreement cannot fill human agreement or prediction slots', () => {
  const { measurement, prediction } = replay.textRoutes;
  assert.deepEqual([measurement.origin, measurement.exactMatches, measurement.pairs, measurement.humanAgreement],
    ['fictional-reference-labels', 1, 4, null]);
  assert.deepEqual(prediction, { status: 'not-evaluated', referenceRows: [['held-out:1', 'access'], ['held-out:2', 'other']],
    predictions: null, metric: null });
});

test('framing traces recurrent and sparse passages plus rival reading without ranking significance', () => {
  const r = replay.framing;
  assert.deepEqual(r.recurrence, { efficiency: 3, access: 1, eligible: 4 });
  assert.deepEqual(r.efficiency.map(({ locator, text }) => [locator, text]), [
    ['memo:1', 'Save time at the lending desk.'], ['memo:2', 'Fewer steps per kit.'], ['memo:3', 'Cut pickup time.'],
  ]);
  assert.deepEqual(r.access, [{ locator: 'memo:4', frame: 'access', text: 'The shortcut leaves the menu out of reach.' }]);
  assert.deepEqual(r.rival.locators, ['memo:1', 'memo:2', 'memo:3', 'memo:4']);
  assert.match(r.rival.interpretation, /access benefit.*excludes others/);
  assert.match(r.decision, /recurring language, not the most consequential/);
  assert.equal(r.significanceRank, null);
});

test('split stages every affected unit including contrary evidence without implying owner review', () => {
  const r = replay.coding;
  assert.deepEqual(r.split, { label: 'access', replacements: ['navigation', 'reach'] });
  assert.deepEqual([r.old, r.proposed, r.ownerReview, r.promotion], ['codes/1', 'codes/2', null, 'pending-owner-review-and-recoding']);
  assert.deepEqual(r.affected.map(({ locator, contrary }) => [locator, contrary]), [['coding:1', false], ['coding:2', true]]);
  assert.deepEqual(r.contrary, [r.affected[1]]);
  assert.deepEqual(r.oldMap, { version: 'codes/1', statusForProposedCodebook: 'stale' });
});

test('crisp crossover sensitivity exposes moved cases, contradictions and separate ratios', () => {
  const q = replay.qca;
  assert.equal(q.rule, 'membership-at-or-above-anchor');
  assert.equal(q.useRemainders, false);
  assert.equal(q.conjunction, '11');
  const summarize = run => run.table.map(({ config, rows, contradictory }) => [config, rows.map(r => [r.locator, r.outcome]), contradictory]);
  assert.deepEqual(q.primary.anchors, [6, 6]);
  assert.deepEqual(summarize(q.primary), [
    ['00', [['set:5', 0]], false], ['01', [['set:3', 1]], false], ['10', [['set:4', 1]], false],
    ['11', [['set:1', 1], ['set:2', 0]], true],
  ]);
  assert.deepEqual(q.sensitivity.anchors, [5, 6]);
  assert.deepEqual(summarize(q.sensitivity), [
    ['00', [['set:5', 0]], false], ['10', [['set:4', 1]], false],
    ['11', [['set:1', 1], ['set:2', 0], ['set:3', 1]], true],
  ]);
  const ratio = (numerator, denominator) => ({ numerator, denominator, value: numerator / denominator });
  assert.deepEqual(q.primary.necessity, { consistency: ratio(1, 3), coverage: ratio(1, 2) });
  assert.deepEqual(q.primary.sufficiency, { consistency: ratio(1, 2), coverage: ratio(1, 3) });
  assert.deepEqual(q.sensitivity.necessity, { consistency: ratio(2, 3), coverage: ratio(2, 3) });
  assert.deepEqual(q.sensitivity.sufficiency, { consistency: ratio(2, 3), coverage: ratio(2, 3) });
});
