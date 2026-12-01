import assert from 'node:assert/strict';
import test from 'node:test';
import {
  corroborationWatch, jointSampleLedger, pairwiseLedger, resourceCrossover, resourceThreshold,
} from '../../skills/research-topic-feasibility/scripts/check-precommitment-decision-worksheets.mjs';
import { screenConcepts } from '../../skills/research-topic-feasibility/scripts/check-evidence-tiers-and-concept-screening.mjs';

// Open (both exact criteria must be covered; guide examples alone do not qualify):
// 12aabfaa: No evaluated option brief links objectives, premise status, rejected alternative,
//           reversal check and an unallocated method in a versioned recommendation.
// 72a3e09a: planEvidence requires a comparison; it cannot classify a development-only
//           prediction plan as internal-only or list its missing independent cohort and fields.
// cc99c288: screenConcepts supports declared overlap/denied access but has no necessary-field
//           availability ledger or distinct missing-field blocking reason.
// 60fb3a35: A pilot label is not a gate for an unverified prerequisite and a defined,
//           unrun comparative proof task with measure and pass/fail conditions.
// 89d19fba: The joint screen does not evaluate core-function minima and an authorized
//           recruitment route as separate blockers despite a metric gain.
// 1f5dc66e: No evaluated restriction register binds evidence, approval dependency and
//           next review to the held longitudinal branch; the one-wave gate is fixture-only.
// 302cd4e6: No evaluated diagnosis separates missing import permission from the format
//           hypothesis and permits only a synthetic probe while keeping the import blocked.
// 843b4464: No evaluated three-way binding/preference/assumption classification records
//           sources and scopes and rejects an unauthorized relaxation.
// c0621440: No evaluated register maps confirmed/pending/unavailable resources to a
//           reduced design, deferred and dropped work, narrowed claim and pending sign-off.

const event = (id, a, b, outcome, rater, reference) => ({ id, a, b, outcome, rater, reference });
const initialRatings = ids => Object.freeze(ids.map(id => Object.freeze({ id, rating: 0, uncertainty: 1 })));

function checkRatings(actual, expected) {
  assert.deepEqual(actual.map(row => row.id), expected.map(([id]) => id));
  actual.forEach(({ id, rating, uncertainty }, index) => {
    const [, expectedRating, expectedUncertainty] = expected[index];
    assert.ok(Math.abs(rating - expectedRating) < 1e-12, `${id}: rating ${rating} vs ${expectedRating}`);
    assert.ok(Math.abs(uncertainty - expectedUncertainty) < 1e-12, `${id}: SD ${uncertainty} vs ${expectedUncertainty}`);
  });
}

function checkEventTrail(receipt, inputEvents) {
  assert.deepEqual(receipt.replay.map(({ ratingsAfter, ...entry }) => entry), inputEvents);
}

test('e64c9a8e: replay a win and tie from frozen ratings, preserving order and rejecting duplicate IDs', () => {
  // IDs intentionally sort in the opposite order from the declared events.
  const win = event('win-z', 'A', 'B', 'a', 'reviewer-a', 'note-win');
  const tie = event('tie-a', 'A', 'B', 'tie', 'reviewer-b', 'note-tie');
  const input = { revision: 'ratings-v1', candidates: initialRatings(['A', 'B']), events: [win, tie], pairs: [], budget: 1, used: 0 };
  const receipt = pairwiseLedger(input);
  assert.equal(receipt.model, 'gaussian-contrast-v1');
  checkEventTrail(receipt, [win, tie]);
  checkRatings(receipt.replay[0].ratingsAfter, [['A', 1 / 3, Math.sqrt(2 / 3)], ['B', -1 / 3, Math.sqrt(2 / 3)]]);
  checkRatings(receipt.replay[1].ratingsAfter, [['A', 0.2, Math.sqrt(0.6)], ['B', -0.2, Math.sqrt(0.6)]]);
  assert.deepEqual(receipt.ratings, receipt.replay[1].ratingsAfter);
  assert.throws(() => pairwiseLedger({ ...input, events: [win, { ...tie, id: win.id }] }), /duplicate event id/);
});

test('f2c5f2fc, 7c60090e, a843817d; pairwise consolidation: preserve cycle, gaps and dissent, and budget only the best eligible pair', () => {
  const events = [
    event('j1', 'A', 'B', 'a', 'reviewer-1', 'note-ab'),
    event('j2', 'B', 'C', 'a', 'reviewer-2', 'note-bc'),
    event('j3', 'C', 'A', 'a', 'reviewer-3', 'note-ca'),
  ];
  const input = {
    revision: 'preferences-v1', candidates: initialRatings(['A', 'B', 'C', 'D']), events, budget: 1, used: 0,
    pairs: [
      { a: 'A', b: 'D', information: 100, eligible: false, reason: 'scope-mismatch' },
      { a: 'C', b: 'D', information: 3, eligible: true, reason: 'low-resolution' },
      { a: 'B', b: 'D', information: 9, eligible: true, reason: 'same-scope-new-comparison' },
    ],
  };
  const cycle = pairwiseLedger(input);
  checkEventTrail(cycle, events);
  assert.deepEqual(cycle.cyclicCandidates, ['A', 'B', 'C']);
  assert.deepEqual(cycle.missing, [['A', 'D'], ['B', 'D'], ['C', 'D']]);
  assert.deepEqual(cycle.conflicts, []);
  assert.equal(cycle.ranking, 'diagnostic-scores-only');

  const opposing = [...events, event('j4', 'A', 'B', 'b', 'reviewer-4', 'note-ba-independent')];
  const receipt = pairwiseLedger({ ...input, events: opposing });
  checkEventTrail(receipt, opposing);
  assert.deepEqual(receipt.conflicts, [{ pair: ['A', 'B'], eventIds: ['j1', 'j4'] }]);
  checkRatings(receipt.ratings, [['A', -1 / 6, Math.sqrt(11 / 24)], ['B', 1 / 6, Math.sqrt(11 / 24)], ['C', 0, Math.sqrt(0.5)], ['D', 0, 1]]);
  assert.equal(receipt.consensus, 'not-assessed');
  assert.equal(receipt.ranking, 'diagnostic-scores-only');
  assert.equal(receipt.status, 'suggestion-only');
  assert.equal(receipt.remaining, 1);
  assert.deepEqual(receipt.suggestion, {
    pair: ['B', 'D'], information: 9, eligibilityBasis: 'same-scope-new-comparison',
    rationale: 'highest-declared-eligible-information; ties use frozen candidate order',
  });

  const nextEvents = [...opposing, event('j5', 'B', 'D', 'tie', 'reviewer-5', 'note-bd')];
  const exhausted = pairwiseLedger({ ...input, revision: 'preferences-v2', events: nextEvents, used: 1 });
  checkEventTrail(exhausted, nextEvents);
  assert.deepEqual(exhausted.missing, [['A', 'D'], ['C', 'D']]);
  assert.equal(exhausted.consensus, 'not-assessed');
  assert.equal(exhausted.remaining, 0);
  assert.equal(exhausted.status, 'budget-exhausted');
  assert.equal(exhausted.suggestion, null);
});

test('057f4aaf: only the joint sample forecast breaches the floor; remeasure before fallback', () => {
  const receipt = jointSampleLedger({
    baseline: { recruits: 100, attritionBps: 1000 }, adverse: { recruits: 90, attritionBps: 2000 },
    floor: 75, fallbackOwner: 'sampling-lead', nextMeasurementDate: '2030-04-12',
  });
  assert.equal(receipt.floor, 75);
  assert.deepEqual(receipt.cases.map(({ id, usable, belowFloor, status }) => [id, usable, belowFloor, status]), [
    ['baseline', 90, false, 'forecast'], ['lower-recruitment', 81, false, 'forecast'],
    ['higher-attrition', 80, false, 'forecast'], ['joint', 72, true, 'forecast'],
  ]);
  assert.equal(receipt.jointOnlyBreach, true);
  assert.deepEqual(receipt.contingency, {
    owner: 'sampling-lead', nextMeasurementDate: '2030-04-12', measure: ['recruits', 'attritionBps'],
    reviewIf: 'updated forecast is below usable floor', status: 'proposed-not-triggered',
  });
});

test('2a78bb64, 945db6ac: itemize both capacity boundaries and compare either side of the cost crossover', () => {
  const samples = resourceThreshold({ setup: 120, unit: 7, cap: 200 });
  assert.equal(samples.maxCount, 11);
  assert.deepEqual(samples.lastFit, { count: 11, setup: 120, variable: 77, total: 197, fits: true });
  assert.deepEqual(samples.firstOver, { count: 12, setup: 120, variable: 84, total: 204, fits: false });
  const assays = resourceThreshold({ setup: 35, unit: 8, cap: 80 });
  assert.equal(assays.maxCount, 5);
  assert.deepEqual(assays.lastFit, { count: 5, setup: 35, variable: 40, total: 75, fits: true });
  assert.deepEqual(assays.firstOver, { count: 6, setup: 35, variable: 48, total: 83, fits: false });
  const crossing = resourceCrossover({ setup: 10, unit: 4 }, { setup: 22, unit: 2 });
  assert.equal(crossing.strictReversal, true);
  assert.deepEqual([crossing.below, crossing.at, crossing.above], [
    { count: 5, aTotal: 30, bTotal: 32, cheaper: 'a' },
    { count: 6, aTotal: 34, bTotal: 34, cheaper: 'tie' },
    { count: 7, aTotal: 38, bTotal: 36, cheaper: 'b' },
  ]);
});

test('249fce12, 7a6fcd60: copies share one origin; the independent contradiction stays visible and both fixtures defer', () => {
  const reshares = [1, 2, 3].map(index => ({
    id: `reshare-${index}`, origin: 'post-a', lineage: 'trace-post-a', date: '2030-04-10', stance: 'support',
  }));
  const contrary = { id: 'report-b', origin: 'observation-b', lineage: 'trace-observation-b', date: '2030-04-11', stance: 'contradict' };
  for (const copies of [reshares, reshares.slice(0, 2)]) {
    const watch = corroborationWatch({ revision: 'watch-v1', minimum: 3, reports: [...copies, contrary] });
    assert.equal(watch.minimum, 3);
    assert.equal(watch.originCount, 2);
    assert.equal(watch.supporting, 1);
    assert.deepEqual(watch.origins, [{ id: 'post-a', records: copies }, { id: 'observation-b', records: [contrary] }]);
    assert.deepEqual(watch.contradictory, [contrary]);
    assert.equal(watch.status, 'defer');
  }
});

test('24c23c38: separate novelty and feasibility evidence yields stop, prerequisite hold and narrow', () => {
  const viable = {
    coherent: true, differentiation: 'differentiated', closestWork: 'syn-prior-census',
    distinctionEvidence: 'syn-distinct-outcome', access: 'granted', resourceFit: 'fits', scope: 'full',
    pilot: { check: 'syn-check-outcome-coverage', couldChangeIf: 'syn-coverage-target-met' },
  };
  const [duplicate, inaccessible, narrower] = screenConcepts([
    { ...viable, id: 'syn-duplicate', differentiation: 'duplicate', distinctionEvidence: null },
    { ...viable, id: 'syn-inaccessible', access: 'denied',
      pilot: { check: 'syn-check-intended-use', couldChangeIf: 'syn-access-confirmed' } },
    { ...viable, id: 'syn-narrower', scope: 'narrower' },
  ]);
  assert.deepEqual([duplicate.closestWork, duplicate.differentiation, duplicate.access, duplicate.resourceFit, duplicate.disposition],
    ['syn-prior-census', 'duplicate', 'granted', 'fits', 'stop']);
  assert.deepEqual([inaccessible.closestWork, inaccessible.distinctionEvidence, inaccessible.access, inaccessible.disposition],
    ['syn-prior-census', 'syn-distinct-outcome', 'denied', 'hold']);
  assert.deepEqual(inaccessible.development, { check: 'syn-check-intended-use', couldChangeIf: 'syn-access-confirmed', status: 'not-run' });
  assert.deepEqual([narrower.closestWork, narrower.distinctionEvidence, narrower.access, narrower.resourceFit, narrower.scope, narrower.disposition],
    ['syn-prior-census', 'syn-distinct-outcome', 'granted', 'fits', 'narrower', 'narrow']);
});
