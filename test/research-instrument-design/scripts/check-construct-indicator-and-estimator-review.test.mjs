import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  estimateCardStripArea, reviewCardAssessment, reviewRetention, reviewRelationship,
} from '../../../skills/research-instrument-design/scripts/check-construct-indicator-and-estimator-review.mjs';

const mergeDuplicates = { retention: 'retention', persistence: 'retention', recovery: 'recovery' };

function observeConstructConsolidation(receipt) {
  assert.deepEqual(receipt.scores[0].scored[1], { id: 'lost', facet: 'persistence', raw: 1, keyed: 3 });
  assert.deepEqual(receipt.scores[1].scored[1], { id: 'lost', facet: 'persistence', raw: null, keyed: null });
  assert.deepEqual(receipt.scores[1].missing, ['lost']);
  assert.deepEqual(receipt.orphanIndicators, ['color']);
  assert.ok(receipt.scores.every(row => row.scored.every(item => item.id !== 'color')));
  assert.deepEqual(receipt.aggregate, { permitted: false, reasons: ['missing applicable item', 'no supported common scale across retention and recovery'] });
  assert.equal(receipt.merge.rareRetained, true);
  assert.deepEqual(receipt.assignments[1], { id: 'backup-only', before: ['recovery'], after: ['recovery'] });
}

test('06f44fe1 original: facet-level polarity, missingness, and proxy limits block comparison', () => {
  const receipt = reviewRetention(mergeDuplicates);
  assert.match(receipt.scoringRule, /4 − raw; missing stays null/);
  assert.match(receipt.proxyLimit, /not recovery via backup/);
  assert.match(receipt.confoundCheck, /availability/);
  assert.match(receipt.validityCheck, /real construct validity remains open/);
  observeConstructConsolidation(receipt);
});

test('65538c64 original: pairwise duplicate merge preserves the rare decision; drop and collapse both fail', () => {
  const receipt = reviewRetention(mergeDuplicates);
  assert.deepEqual(receipt.pairwise.map(({ left, right, redundantInFixture }) => [left, right, redundantInFixture]), [
    ['retention', 'persistence', true], ['retention', 'recovery', false], ['persistence', 'recovery', false],
  ]);
  assert.deepEqual(receipt.merge, { permitted: true, rareRetained: true, supportedMapping: true });
  assert.deepEqual(receipt.assignments[0].after, ['retention']);
  for (const recovery of [null, 'retention']) {
    const rejected = reviewRetention({ ...mergeDuplicates, recovery });
    assert.deepEqual(rejected.merge, { permitted: false, rareRetained: false, supportedMapping: false });
  }
  observeConstructConsolidation(receipt);
});

test('78ac6d7b original: units, interaction and assumptions are separate from temporal order', () => {
  const earlier = reviewRelationship(7), later = reviewRelationship(9);
  assert.equal(earlier.temporalOrder, 'exposure precedes outcome');
  assert.equal(later.temporalOrder, 'precedence not established');
  assert.equal(reviewRelationship(8).temporalOrder, 'precedence not established');
  for (const [receipt, hour] of [[earlier, 7], [later, 9]]) {
    assert.deepEqual(receipt.exposure, { name: 'card-review time', unit: 'minutes', hour });
    assert.deepEqual(receipt.outcome, { name: 'retained cards', unit: 'cards', hour: 8 });
    assert.equal(receipt.clockUnit, 'hours since fixture start');
    assert.equal(receipt.model, 'retainedCards ~ reviewMinutes + queueType + reviewMinutes:queueType');
    assert.deepEqual(receipt.moderator, { name: 'queue type', levels: ['standard', 'alternate'] });
    assert.deepEqual(receipt.causalAssumptions, { exchangeability: 'not assessed', consistency: 'not assessed', positivity: 'not assessed' });
    assert.equal(receipt.causalConclusion, null);
  }
  observeConstructConsolidation(reviewRetention(mergeDuplicates));
});

test('c4e55ebd original: retention overlap, distinguishing backup-only case, and orphan indicator', () => {
  const receipt = reviewRetention(mergeDuplicates);
  assert.equal(receipt.construct, 'synthetic card retention');
  assert.match(receipt.facets.retention, /after reload; link reachability is not required/);
  assert.match(receipt.facets.persistence, /after reload; link reachability is not required/);
  assert.match(receipt.facets.recovery, /backup path when the primary path is absent/);
  assert.deepEqual(receipt.pairwise[0], {
    left: 'retention', right: 'persistence', both: ['routine', 'both'], leftOnly: [], rightOnly: [], redundantInFixture: true,
  });
  assert.deepEqual(receipt.pairwise[1], {
    left: 'retention', right: 'recovery', both: ['both'], leftOnly: ['routine'], rightOnly: ['backup-only'], redundantInFixture: false,
  });
  assert.deepEqual(receipt.items.map(({ id, facet }) => [id, facet]), [
    ['stored', 'retention'], ['lost', 'persistence'], ['backup', 'recovery'], ['color', null],
  ]);
  observeConstructConsolidation(receipt);
});

test('ec12844a original and consolidated: scoped estimate, equivalent m and cm, and explained rejection', () => {
  const metres = estimateCardStripArea(2, 'm');
  assert.deepEqual(metres, {
    status: 'estimated', normalizedLength: { value: 2, unit: 'm' }, estimate: { value: 1, unit: 'm²' },
    assumptions: ['Rectangular strip', 'Fixed width of 0.5 m', 'No gaps or overlap'],
    applicability: 'Length from 0 to 10 m inclusive',
  });
  assert.deepEqual(estimateCardStripArea(200, 'cm'), metres);
  assert.deepEqual(estimateCardStripArea(-1, 'm'), {
    status: 'not applicable', reason: 'Length outside 0–10 m', estimate: null, applicability: metres.applicability,
  });
  assert.equal(estimateCardStripArea(1000, 'cm').estimate.value, 5);
  assert.equal(estimateCardStripArea(1001, 'cm').status, 'not applicable');
  assert.equal(estimateCardStripArea(Infinity, 'm').reason, 'Length must be a finite number');
  assert.equal(estimateCardStripArea(2, 'in').reason, 'Length unit must be m or cm');
});

const assessmentCases = [
  { checks: [true, false, false], score: 1, comparison: 'below', category: 'fewer than two checks',
    proposedAction: null, annotation: 'annotate failed checks', rationale: 'Locate which checks did not pass.' },
  { checks: [true, true, false], score: 2, comparison: 'equal', category: 'exactly two checks',
    proposedAction: 'exclude card from review', annotation: 'annotate boundary case', rationale: 'Keep the exact tie visible for fixture review.' },
  { checks: [true, true, true], score: 3, comparison: 'above', category: 'all three checks',
    proposedAction: 'exclude card from review', annotation: 'annotate all checks passed', rationale: 'Record that every fixture check passed.' },
];

function observeActionConsolidation() {
  for (const { checks, score, comparison, category, proposedAction, annotation, rationale } of assessmentCases) {
    const proposed = reviewCardAssessment(checks, 'proposed-routing');
    const revised = reviewCardAssessment(checks, 'fixture-annotations');
    const row = { comparison, category, proposedAction, action: annotation, rationale };
    for (const receipt of [proposed, revised]) {
      assert.equal(receipt.score, score);
      assert.deepEqual(receipt.actionTable.find(entry => entry.comparison === receipt.comparison), row);
      assert.equal(receipt.category, category);
    }
    assert.equal(proposed.proposedAction, proposedAction);
    assert.equal(proposed.action, null);
    assert.equal(revised.action, annotation);
  }
  for (const policy of ['proposed-routing', 'fixture-annotations']) {
    const { score, comparison, category, proposedAction, action, reason } = reviewCardAssessment([true, true], policy);
    assert.deepEqual({ score, comparison, category, proposedAction, action, reason }, {
      score: null, comparison: null, category: null, proposedAction: null, action: null, reason: 'incomplete or invalid checks',
    });
  }
}

test('0e38d47d original: unsupported exclusion is withheld at and above the boundary; revise to notes only', () => {
  for (const { checks } of assessmentCases.slice(1)) {
    const original = reviewCardAssessment(checks, 'proposed-routing');
    assert.equal(original.proposedAction, 'exclude card from review');
    assert.equal(original.reason, 'unsupported cutoff for consequential action');
    assert.equal(original.action, null);
    assert.match(reviewCardAssessment(checks, 'fixture-annotations').action, /^annotate /);
  }
  observeActionConsolidation();
});

test('5fbf8cf9 original: adjacent slots and tie have distinct justified annotations, never a forced incomplete category', () => {
  const results = assessmentCases.map(row => reviewCardAssessment(row.checks, 'fixture-annotations'));
  assert.deepEqual(results.map(row => row.action), assessmentCases.map(row => row.annotation));
  assert.deepEqual(results.map(row => row.reason), assessmentCases.map(row => row.rationale));
  assert.equal(reviewCardAssessment([true, true, null], 'fixture-annotations').category, null);
  observeActionConsolidation();
});

test('e1d1beed original: explicit cutoff rationale, expected classes, and missing-data withholding', () => {
  for (const { checks, comparison, category } of assessmentCases) {
    const result = reviewCardAssessment(checks, 'fixture-annotations');
    assert.equal(result.cutoff, 2);
    assert.equal(result.cutoffRationale, 'Two of three checks is a fixture-only boundary for testing the exact tie; no validation for consequential routing.');
    assert.equal(result.comparison, comparison);
    assert.equal(result.category, category);
  }
  assert.equal(reviewCardAssessment(new Array(3), 'fixture-annotations').action, null);
  observeActionConsolidation();
});
