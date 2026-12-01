import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  confirmatoryFixture, confirmatoryGate, jointFixture, jointPlan, jointReceipt,
  envelopeFixture, modelConvergence, modelFixture, validityEnvelope,
} from '../../../skills/research-sensitivity-analysis/scripts/check-joint-sensitivity-envelope-and-experiment-gates.mjs';

function consolidateExperiment() {
  const input = confirmatoryFixture();
  input.run.panels[1].ids.pop();
  input.run.panels[1].denominator = 3;
  input.run.looks = [2, 4];
  input.run.guardrails[0].value = 1;
  const receipt = confirmatoryGate(input);
  assert.equal(receipt.status, 'nonconfirmatory');
  assert.equal(receipt.nominal.favorable, true);
  assert.deepEqual(receipt.blockers, ['unplanned-interim-look', 'population-drift:detail', 'denominator-drift:detail', 'failed-guardrail:misroutes']);
}

test('F1 panel populations and undeclared look: original', () => {
  const input = confirmatoryFixture();
  input.run.panels[1].ids.pop();
  input.run.panels[1].denominator = 3;
  input.run.looks = [2, 4];
  const receipt = confirmatoryGate(input);
  assert.equal(receipt.status, 'nonconfirmatory');
  assert.equal(receipt.nominal.pValue, 0.01);
  assert.deepEqual(receipt.population.observed.map(x => [x.id, x.ids.length, x.denominator]), [['summary', 4, 4], ['detail', 3, 3]]);
  assert.deepEqual(receipt.blockers, ['unplanned-interim-look', 'population-drift:detail', 'denominator-drift:detail']);
});

test('F1 allocation and failed guardrail with retained family and look: original', () => {
  const input = confirmatoryFixture();
  input.run.assigned = { candidate: 3, reference: 1 };
  input.run.looks = [2, 4];
  input.run.guardrails[0].value = 1;
  const receipt = confirmatoryGate(input);
  assert.equal(receipt.status, 'nonconfirmatory');
  assert.deepEqual(receipt.blockers, ['unplanned-interim-look', 'allocation-drift', 'failed-guardrail:misroutes']);
  assert.deepEqual(receipt.family, { planned: input.plan.family, observed: input.run.family });
  assert.deepEqual(receipt.stopping, { policy: 'fixed-final-only', plannedFinal: 4, stoppedAt: 4, looks: [2, 4] });
  assert.deepEqual(receipt.allocation.observed, { candidate: 3, reference: 1 });
  assert.deepEqual(receipt.guardrails.observed, [{ id: 'misroutes', value: 1 }]);
});

test('F1 favorable result with three concurrent blockers: consolidated', consolidateExperiment);

test('F1 interaction recovery on pinned points and rank range: original', () => {
  const { weights, scenarios } = jointFixture();
  const receipt = jointReceipt(weights, scenarios);
  assert.deepEqual(receipt.design.cells, [[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  assert.deepEqual(receipt.design.decompositionWeights, [250, 250, 250, 250]);
  assert.equal(receipt.designSha256, createHash('sha256').update(JSON.stringify(receipt.design)).digest('hex'));
  assert.deepEqual(receipt.coefficients, { intercept: 0, x: 1, y: 0, interaction: 3 });
  assert.equal(receipt.interactionVariance, 9);
  assert.deepEqual(receipt.rankRange, { x: [1, 2], y: [1, 2] });
});

test('F1 asymmetric tail contrast and declared priority: consolidated', () => {
  const { weights, scenarios } = jointFixture();
  const receipt = jointReceipt(weights, scenarios);
  assert.deepEqual(receipt.design.jointWeights, [480, 20, 20, 480]);
  assert.deepEqual(receipt.design.independenceWeights, [250, 250, 250, 250]);
  assert.deepEqual(receipt.design.quantiles, [0.05, 0.95]);
  assert.equal(receipt.coefficients.interaction, 3);
  assert.deepEqual(receipt.tailIntervals, { joint: [2, 4], independent: [-4, 4] });
  assert.deepEqual(receipt.rankScenarios, [{ id: 'nominal', x: [1, 1], y: [2, 2] },
    { id: 'measurement-alternative', x: [2, 2], y: [1, 1] }]);
  assert.deepEqual(receipt.measurementPriority.factors, ['x', 'y']);
  assert.equal(receipt.measurementPriority.rule, 'measure a stable first-ranked factor; otherwise measure x and y jointly');
  assert.deepEqual(jointReceipt(weights, scenarios.slice(0, 1)).measurementPriority.factors, ['x']);
});

test('F1 coupled one-axis check rejected; reproducible joint plan: original', () => {
  const { weights } = jointFixture();
  const plan = jointPlan(weights);
  assert.equal(plan.coupled, true);
  assert.equal(plan.oneAtATimeSufficient, false);
  assert.match(plan.rationale, /differs from the product of its marginals/);
  assert.equal(plan.method, 'enumerate all four paired support points with declared joint weights');
  assert.equal(plan.design.sampling, 'deterministic full factorial; no seed');
  assert.equal(plan.design.weightDenominator, 1000);
  assert.equal(jointPlan([250, 250, 250, 250]).coupled, false);
});

test('F1 joint plan pins settings and declares fields realized by the receipt: consolidated', () => {
  const { weights, scenarios } = jointFixture();
  const plan = jointPlan(weights);
  assert.equal(plan.oneAtATimeSufficient, false);
  assert.match(plan.method, /paired support/);
  assert.deepEqual(plan.design.jointWeights, weights);
  assert.equal(plan.design.quantileRule, 'smallest response with cumulative mass at least p');
  assert.deepEqual(plan.requiredOutputs, ['designSha256', 'coefficients', 'interactionVariance', 'tailIntervals', 'rankScenarios', 'rankRange', 'measurementPriority']);
  const receipt = jointReceipt(weights, scenarios);
  assert.deepEqual(receipt.design, plan.design);
  assert.ok(plan.requiredOutputs.every(key => Object.hasOwn(receipt, key)));
});

test('F1 equal-sized substitutions and estimand drift fail; missing is not zero', () => {
  const input = confirmatoryFixture();
  assert.equal(confirmatoryGate(input).status, 'no-recorded-blockers');
  input.run.panels[1].ids[0] = 'other-cart';
  input.run.panels[1].estimand = 'per-visit-mean';
  delete input.run.guardrails[0].value;
  assert.deepEqual(confirmatoryGate(input).blockers, ['population-drift:detail', 'estimand-drift:detail', 'missing-or-invalid-guardrail:misroutes']);
  const { weights, scenarios } = jointFixture();
  delete scenarios[0].values[2];
  assert.throws(() => jointReceipt(weights, scenarios), /all four design cells/);
});

function consolidateEnvelope() {
  const receipt = validityEnvelope(envelopeFixture());
  assert.deepEqual(receipt.observedFailure, [[1, 1]]);
  assert.ok([[1, 0], [0, 1]].every(at => receipt.demonstrated.some(point => String(point) === String(at))));
  assert.deepEqual(receipt.unchecked, [[2, 1], [2, 2]]);
  assert.equal(receipt.monitor.variable, 'sorting-delay');
  assert.deepEqual(receipt.transitions.map(x => [x.axis, x.bracket, x.uncertainty]), [
    ['mix-shift', [0, 1], 'transition localized only to these tested levels; no interior sampled'],
    ['load-shift', [0, 1], 'transition localized only to these tested levels; no interior sampled'],
  ]);
}

test('F2 four-cell one-axis passes hide joint failure: original', () => {
  const input = envelopeFixture();
  input.observations = input.observations.slice(0, 4);
  const receipt = validityEnvelope(input);
  assert.deepEqual(receipt.demonstrated, [[0, 0], [0, 1], [1, 0]]);
  assert.deepEqual(receipt.observedFailure, [[1, 1]]);
  assert.deepEqual(receipt.unchecked, [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]]);
  assert.deepEqual(receipt.monitor, { variable: 'sorting-delay', unit: 'seconds per cart', estimand: 'mean-delay-per-assigned-cart', maximum: 10 });
});

test('F2 joint failure, unchecked corner, monitor and boundary uncertainty: consolidated', consolidateEnvelope);

test('F2 two concordant models share unchallenged dependence; retain dissent: original', () => {
  const input = modelFixture();
  const receipt = modelConvergence(input);
  assert.deepEqual(receipt.agreeing, ['a', 'b']);
  assert.deepEqual(receipt.dissenting, ['c']);
  assert.deepEqual(receipt.observedBaseline.map(x => [x.model, x.observation.lower, x.observation.upper]), [
    ['a', 4, 5], ['b', 6, 7], ['c', 12, 13],
  ]);
  assert.equal(receipt.interpretation, 'agreement-under-shared-unstressed-assumption');
  assert.deepEqual(receipt.dependencies, [{ assumption: 'unchanged-arrival-mix', at: [2, 2], unstressed: true,
    stress: ['a', 'b'].map(model => ({ model, observation: { at: [2, 2], status: 'unchecked' } })),
  }]);
  input.models[0].observations.push({ at: [2, 2], lower: 11, upper: 12, estimand: input.monitor.estimand });
  const partial = modelConvergence(input).dependencies[0];
  assert.deepEqual(partial.stress.map(x => x.observation.status), ['fail', 'unchecked']);
  assert.equal(partial.unstressed, true);
});

test('F2 passing high single-axis edges do not clear the unobserved high-high corner: original', () => {
  const receipt = validityEnvelope(envelopeFixture());
  assert.deepEqual(receipt.grid.map(x => [x.at, x.status]), [
    [[0, 0], 'pass'], [[0, 1], 'pass'], [[0, 2], 'pass'], [[1, 0], 'pass'], [[1, 1], 'fail'],
    [[1, 2], 'uncertain'], [[2, 0], 'pass'], [[2, 1], 'unchecked'], [[2, 2], 'unchecked'],
  ]);
  assert.deepEqual(receipt.demonstrated, [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]]);
  assert.deepEqual(receipt.uncertain, [[1, 2]]);
  assert.deepEqual(receipt.transitions.map(x => [x.before.at, x.before.lower, x.before.upper, x.after.at, x.after.lower, x.after.upper, x.bracket]), [
    [[0, 1], 6, 8, [1, 1], 11, 13, [0, 1]], [[1, 0], 5, 6, [1, 1], 11, 13, [0, 1]],
  ]);
});

test('F2 interval validity rejects incompatible or missing bounds and distinguishes zero', () => {
  const input = envelopeFixture();
  const row = input.observations[0];
  row.lower = row.upper = 0;
  assert.deepEqual(validityEnvelope(input).grid[0], { at: [0, 0], status: 'pass', lower: 0, upper: 0 });
  delete row.upper;
  assert.throws(() => validityEnvelope(input), /ordered bounds/);
  row.upper = 0;
  row.estimand = 'mean-delay-per-completed-cart';
  assert.throws(() => validityEnvelope(input), /declared estimand/);
});

test('F2 early stop and denominator drift cannot clear without the required declarations: original', () => {
  const input = confirmatoryFixture();
  input.run.stoppedAt = 3;
  input.run.looks = [3];
  input.run.panels[1].denominator = 3;
  const receipt = confirmatoryGate(input);
  assert.equal(receipt.status, 'nonconfirmatory');
  assert.deepEqual(receipt.blockers, ['early-stop', 'unplanned-interim-look', 'denominator-drift:detail']);
  assert.deepEqual(receipt.stopping, { policy: 'fixed-final-only', plannedFinal: 4, stoppedAt: 3, looks: [3] });
  assert.deepEqual(receipt.family.planned.members, ['sorting-speed', 'sorting-accuracy']);
  assert.deepEqual(receipt.guardrails.planned, [{ id: 'misroutes', maximum: 0 }]);
  for (const [field, blocker] of [['final', 'missing-stop-schedule'], ['family', 'missing-family-plan'], ['guardrails', 'missing-guardrail-plan']]) {
    const missing = confirmatoryFixture();
    delete missing.plan[field];
    const blocked = confirmatoryGate(missing);
    assert.equal(blocked.status, 'nonconfirmatory');
    assert.deepEqual(blocked.blockers, [blocker]);
  }
});

test('F2 favorable experiment with population drift, interim look and failed guardrail: consolidated', consolidateExperiment);
