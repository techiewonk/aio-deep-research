import assert from 'node:assert/strict';
import test from 'node:test';
import {
  budgetThreshold, compareLinearCosts, incrementalAppraisal, rankSensitivity,
} from '../../skills/research-topic-feasibility/scripts/check-resource-cost-and-rank-appraisal.mjs';
import { planEvidence } from '../../skills/research-topic-feasibility/scripts/check-evidence-tiers-and-concept-screening.mjs';

// Open criteria (criteriaSha256 prefixes): no full executable replay for these behaviors.
// 6c447444: choose and assign a resource from evidenced bottleneck impact, then reverse on the paired observation.
// 8f96adfc: gate a matched design on the join falsifier and provisionally route descriptive work to the cheaper fallback.
// f656a017: trace both designs to objective, evidence and tests while rejecting the orphan from allocation.
// 3ea4b329 / 6c201391: use-specific readiness tiers and missing-evidence gates for questionnaire and assistive-tool observations.
// 35a9fd24: distinct reviewer, mandatory timestamp rejection, eligible fallback ranking and rationale.
// 3bb0d166 / 6330f94e: cross uncertainty levels, exclude the inconsistent combination with rationale,
// distinguish proposed indicators from observations, and compare preferences only across admissible scenarios.
// 8c1ceedd: separate sourced confidence from impact, trace downstream effects and propose a reversible check.
// 46db236c / 75f83dd3: dated scope comparisons with pending inclusion and incomplete-export lower bounds,
// reconciled counts and a prioritized reading queue under a cap without scope approval.
// 6367fa9c: apply the evidence gates to explicit minimum, extension, validation and combined effort plans.
// 0051a93f / 10ee7bae / 113344fb: unknown coverage and access gating, conflicting preferences and tentative
// emotional benefits, and a transferred burden/isolated complaint with a role-specific behavioral pilot check.

const basis = { currencyUnit: 'mock-credit', quantityUnit: 'sample', rateDate: '2026-03-03' };
const batch = { ...basis, fixed: 120, charges: [7] };
const manual = { ...basis, fixed: 60, charges: [13] };

test('linear sampling costs block mixed units and change ordering at the in-range crossover', () => {
  // d665b8da and bee25429 (plus crossover from the a1f9c31a consolidated criterion).
  const range = { min: 0, max: 20 };
  assert.deepEqual(compareLinearCosts(batch, { ...manual, quantityUnit: 'box' }, range), {
    status: 'blocked', reason: 'incompatible-units-or-rate-basis',
  });
  const result = compareLinearCosts(batch, manual, range);
  assert.equal(result.status, 'crossing');
  assert.equal(result.crossing, 10);
  assert.deepEqual(result.around, [
    { quantity: 9, costs: [183, 177], lower: 'b' },
    { quantity: 10, costs: [190, 190], lower: 'tie' },
    { quantity: 11, costs: [197, 203], lower: 'a' },
  ]);
  const restricted = compareLinearCosts(batch, manual, { min: 11, max: 20 });
  assert.equal(restricted.status, 'no-crossing');
  assert.equal(restricted.crossing, null);
  assert.deepEqual(restricted.around, []);
  assert.deepEqual(restricted.endpoints.map(({ lower }) => lower), ['a', 'a']);
});

test('a fixed cap separates affordable quantities and rejects a quote when delivery is included', () => {
  // a1f9c31a and bee25429: both sampling plans evaluated at one fixed cap.
  const last = budgetThreshold(batch, 200, 11);
  assert.equal(last.maximumQuantity, 11);
  assert.deepEqual(last.boundary, { atLimit: 197, next: 204 });
  assert.equal(last.quoteFits, true);
  assert.equal(budgetThreshold(batch, 200, 12).quoteFits, false);
  assert.equal(budgetThreshold(manual, 200, 11).quoteFits, false);
  assert.equal(budgetThreshold(manual, 200, 9).quoteFits, true);
  const delivered = budgetThreshold({ ...basis, fixed: 200, charges: [14, 2] }, 500, 20);
  assert.equal(delivered.maxUnitCostAtQuantity, 15);
  assert.equal(delivered.unitCost, 16);
  assert.equal(delivered.quotedTotal, 520);
  assert.equal(delivered.quoteFits, false);
});

const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${actual} to be near ${expected}`);

test('joint perturbations produce average-rank ties, reference correlations and a first unstable pair', () => {
  // 2d22071a.
  const options = [{ id: 'A', scores: [1, 0] }, { id: 'B', scores: [.6, .6] }, { id: 'C', scores: [0, 1] }];
  const { baseline, scenarios, firstUnstablePair } = rankSensitivity(options, [.75, .25], [[.6, .4], [.25, .75]]);
  const ranked = ({ rows }) => rows.map(({ id, rank }) => [id, rank]);
  assert.deepEqual(ranked(baseline), [['A', 1], ['B', 2], ['C', 3]]);
  assert.deepEqual(scenarios[0].ties, [['A', 'B']]);
  assert.deepEqual(ranked(scenarios[0]), [['A', 1.5], ['B', 1.5], ['C', 3]]);
  closeTo(scenarios[0].rho, .866025403784);
  assert.deepEqual(scenarios[1].ties, []);
  assert.deepEqual(ranked(scenarios[1]), [['C', 1], ['B', 2], ['A', 3]]);
  closeTo(scenarios[1].rho, -1);
  assert.deepEqual(firstUnstablePair, { perturbation: 1, pair: ['A', 'B'], from: -1, to: 0 });
});

test('three designs against no change separate welfare, sponsor transfers and an unpriced burden', () => {
  // 4c1bd165 and 6c97cdf4. All supplied rows are intervention-minus-no-change deltas, in the same units and horizon.
  const rates = { welfareRate: .10, sponsorRate: .25 };
  const access = { id: 'access', period: 1, kind: 'resource', amount: 132, sponsorAmount: 25 };
  const setup = { id: 'setup', period: 0, kind: 'resource', amount: -100, sponsorAmount: -100 };
  const grant = { id: 'grant', period: 0, kind: 'transfer', amount: 20, sponsorAmount: 20 };
  const a = incrementalAppraisal([setup, grant, access, { ...access }], { ...rates, vary: { id: 'access', period: 1 } });
  const withoutGrant = incrementalAppraisal([setup, access], rates);
  closeTo(a.welfare, 20);
  closeTo(a.welfare, withoutGrant.welfare);
  closeTo(a.sponsorCash, -60);
  closeTo(withoutGrant.sponsorCash, -80);
  assert.deepEqual(a.duplicates, [{ id: 'access', period: 1 }]);
  const { requiredAmount, ...assumption } = a.breakEven;
  assert.deepEqual(assumption, { id: 'access', period: 1, assumedAmount: 132 });
  closeTo(requiredAmount, 110);
  closeTo(incrementalAppraisal([setup, grant, { ...access, amount: requiredAmount }], rates).welfare, 0);

  const b = incrementalAppraisal([
    { ...setup, amount: -40, sponsorAmount: -40 },
    { ...access, amount: 55, sponsorAmount: 0 },
  ], rates);
  closeTo(b.welfare, 10);
  assert.equal(b.sponsorCash, -40);
  assert.deepEqual(b.duplicates, []);
  const c = incrementalAppraisal([
    { ...setup, amount: -10, sponsorAmount: -10 },
    { id: 'reduced-evening-review-burden', kind: 'unpriced', period: 1, amount: null, sponsorAmount: 0 },
  ], rates);
  assert.equal(c.welfare, -10);
  assert.equal(c.sponsorCash, -10);
  assert.deepEqual(c.unpriced, [{ id: 'reduced-evening-review-burden', period: 1 }]);
});

test('inaccessible cohorts, overlapping participants and unmatched layer keys cannot elevate exploratory evidence', () => {
  // 0f75cd83, 22b0ba89 and 2f50bdeb0. Toy archive records only.
  const dossier = {
    revision: 'syn-archive-v1', discovery: 'syn-discovery', comparison: 'syn-comparison',
    observation: 'syn-observation', sharedFinding: 'syn-shared-finding',
    cohorts: [
      { id: 'syn-discovery', source: 'syn-archive-a', access: 'granted', compatibility: 'compatible',
        reference: { id: 'syn-discovery-note', status: 'verified' }, keys: ['syn-p1', 'syn-p2'] },
      { id: 'syn-comparison', source: 'syn-archive-b', access: 'granted', compatibility: 'compatible',
        reference: { id: 'syn-comparison-note', status: 'verified' }, keys: ['syn-p2', 'syn-p3'] },
      { id: 'syn-external', source: 'syn-archive-c', access: 'denied', compatibility: 'compatible',
        reference: { id: 'syn-external-note', status: 'verified' }, keys: null },
    ],
    layers: [{ id: 'syn-joined-layer', keys: ['syn-p1', 'syn-p9'] }],
    secondary: { id: 'syn-secondary-note', status: 'unverified' },
  };
  const held = planEvidence(dossier);
  assert.deepEqual(held.validation.map(({ cohort, milestone, reasons, overlappingKeys }) =>
    ({ cohort, milestone, reasons, overlappingKeys })), [
    { cohort: 'syn-comparison', milestone: 'blocked', reasons: ['participant-overlap'], overlappingKeys: ['syn-p2'] },
    { cohort: 'syn-external', milestone: 'blocked', reasons: ['access-denied'], overlappingKeys: [] },
  ]);
  assert.deepEqual(held.integration, [{
    layer: 'syn-joined-layer', duplicates: [], missing: ['syn-p2'], unmatched: ['syn-p9'], status: 'dropped',
  }]);
  assert.equal(held.secondary.status, 'dropped');
  assert.deepEqual(held.secondary.reasons, ['unverified-reference']);
  assert.equal(held.scope, 'exploratory');
  assert.deepEqual(held.pivot, { to: 'minimum-exploratory', retainedOutputs: ['syn-observation', 'syn-shared-finding'] });
  assert.deepEqual(held.outputs, [
    { id: 'syn-observation', kind: 'observational-association', cohorts: ['syn-discovery'], label: 'hypothesis-generating' },
    { id: 'syn-shared-finding', cohorts: ['syn-discovery', 'syn-comparison'], label: 'exploratory' },
  ]);

  const aligned = structuredClone(dossier);
  aligned.layers[0].keys = ['syn-p1', 'syn-p2'];
  aligned.cohorts[1].keys = ['syn-p3', 'syn-p4'];
  const eligible = planEvidence(aligned);
  assert.equal(eligible.integration[0].status, 'eligible-for-review');
  assert.equal(eligible.validation[0].milestone, 'eligible-for-review');
  assert.deepEqual(eligible.outputs, held.outputs);
});
