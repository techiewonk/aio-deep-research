import assert from 'node:assert/strict';
import test from 'node:test';
import { planProspectiveSample } from '../../../skills/research-sample-justification/scripts/plan-prospective-sample-size.mjs';

const noLoss = Object.freeze({ numerator: 0, denominator: 1 });
const oneFifth = Object.freeze({ numerator: 1, denominator: 5 });
const reference = Object.freeze({
  design: 'independent', revision: 'fictional-course-v1', outcome: 'Quiz score (points)', unit: 'Learner',
  effect: 0.5, effectBasis: 'Fictional half-point planning difference', sd: 1,
  varianceBasis: 'Fictional known common SD in quiz points', alpha: 0.05, targetPower: 0.8, attrition: noLoss,
});
const recruitmentScenario = Object.freeze({ ...reference, revision: 'fictional-course-v2', effect: 0.63,
  effectBasis: 'Fictional 0.63-point planning difference', attrition: oneFifth });

function assertSmallestPlan(plan, power) {
  assert.ok(plan.powerAtOneFewerPerGroupOrPair < power);
  assert.ok(plan.powerAtUnclusteredTarget >= power);
}

// S-4cdded8488df2a26: one design group shares the same declarations and model.
test('prospective z-test reference and sensitivity preserve alpha and recompute attainable power', () => {
  const plan = planProspectiveSample(reference);
  const smaller = planProspectiveSample({ ...reference, revision: 'fictional-course-sensitivity',
    effect: 0.4, effectBasis: 'Fictional 0.4-point planning difference' });
  // Reference critical z=1.95996398. Standard-normal tail values at
  // 63/arm are about 0.8013 and 0.000001; their sum exceeds 0.8.
  assert.ok(Math.abs(plan.criticalZ - 1.95996398454) < 1e-9);
  assert.deepEqual(plan.analyzable, { perArm: 63, total: 126 });
  assert.ok(Math.abs(plan.plannedPower - 0.8013) < 0.0001);
  assert.ok(smaller.analyzable.perArm > plan.analyzable.perArm);
  assert.equal(smaller.assumptions.alpha, reference.alpha);
  assert.equal(smaller.assumptions.targetPower, plan.assumptions.targetPower);
  assertSmallestPlan(plan, reference.targetPower);
  assertSmallestPlan(smaller, reference.targetPower);
  assert.throws(() => planProspectiveSample({ ...reference, alpha: undefined }), /alpha/);
});

test('rounded analyzable counts, attrition and ICC are kept distinct; unsupported designs fail closed', () => {
  const plan = planProspectiveSample(recruitmentScenario);
  assert.deepEqual(plan.analyzable, { perArm: 40, total: 80 });
  assert.deepEqual(plan.recruits, { perArm: 50, total: 100 });
  assertSmallestPlan(plan, 0.8);
  assert.ok(plan.plannedPower > 0.803 && plan.plannedPower < 0.806);
  assert.equal(plan.plannedPower, planProspectiveSample({ ...recruitmentScenario, attrition: noLoss }).plannedPower);
  const { test: model, alternative, analysisSd, attritionUnit, ...declared } = plan.assumptions;
  assert.deepEqual(declared, recruitmentScenario);
  assert.match(model, /two-sided known-common-SD equal-allocation/);
  assert.equal(alternative, 'nonzero mean difference');
  assert.equal(analysisSd, recruitmentScenario.sd);
  assert.equal(attritionUnit, 'individuals within each arm');
  assert.throws(() => planProspectiveSample({ ...recruitmentScenario, attrition: { numerator: 1, denominator: 1 } }), /less than one/);

  const clusterDeclaration = { ...recruitmentScenario, revision: 'fictional-course-clusters',
    design: 'clustered', unit: 'Learners grouped into course sections', clusterSize: 10 };
  const zero = planProspectiveSample({ ...clusterDeclaration, icc: 0 });
  const correlated = planProspectiveSample({ ...clusterDeclaration, icc: 0.05 });
  assert.equal(zero.designEffect, 1);
  assert.deepEqual(zero.analyzable, plan.analyzable);
  assert.deepEqual(zero.recruits, plan.recruits);
  assert.equal(zero.plannedPower, plan.plannedPower);
  assert.equal(correlated.designEffect, 1.45);
  assert.deepEqual(correlated.unclusteredAnalyzable, plan.analyzable);
  assert.deepEqual(correlated.analyzableClusters, { perArm: 6, total: 12 });
  assert.deepEqual(correlated.recruitmentClusters, { perArm: 8, total: 16 });
  assert.deepEqual(correlated.recruits, { perArm: 80, total: 160 });
  assert.ok(correlated.plannedPower >= reference.targetPower);
  assert.ok(correlated.recruits.total > zero.recruits.total);

  for (const [design, needed, valid] of [['survival', 'eventProbability', 0.3], ['non-inferiority', 'margin', 0.2]]) {
    for (const declaration of [{ design }, { design, [needed]: 0 }]) {
      assert.deepEqual(planProspectiveSample(declaration), {
        design, status: 'blocked', missingOrInvalid: [needed], analyzable: null, recruits: null,
      });
    }
    assert.deepEqual(planProspectiveSample({ design, [needed]: valid }), {
      design, status: 'unsupported', missingOrInvalid: [], analyzable: null, recruits: null,
    });
  }
});

test('paired plans require within-pair variance and count complete pairs rather than independent arms', () => {
  const { sd, ...base } = reference;
  const paired = { ...base, revision: 'fictional-course-pairs', design: 'paired', unit: 'Matched learner pair',
    varianceBasis: 'Fictional known difference variance of one squared point', attrition: oneFifth };
  const direct = planProspectiveSample({ ...paired, differenceVariance: 1 });
  const derived = planProspectiveSample({ ...paired, marginalSd: sd, correlation: 0.5 });
  assert.deepEqual(direct.analyzable, { pairs: 32 });
  assert.deepEqual(direct.recruits, { pairs: 40 });
  assert.equal(direct.assumptions.attritionUnit, 'complete pairs');
  assert.deepEqual(derived.analyzable, direct.analyzable);
  assert.equal(derived.plannedPower, direct.plannedPower);
  assertSmallestPlan(direct, 0.8);
  assert.throws(() => planProspectiveSample(paired), /differenceVariance.*correlation/);
  assert.throws(() => planProspectiveSample({ ...paired, marginalSd: 1 }), /correlation/);
  assert.throws(() => planProspectiveSample({ ...paired, differenceVariance: 1, marginalSd: 1, correlation: 0.5 }), /not both/);
});
