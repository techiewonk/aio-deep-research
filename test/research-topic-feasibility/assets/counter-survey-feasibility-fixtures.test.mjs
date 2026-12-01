import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const bytes = readFileSync(new URL('../../../skills/research-topic-feasibility/assets/counter-survey-feasibility-fixtures.md', import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'), '1ed9137ab09ed3959fdc09f9b819ca16c53f0d1afd52baa9b0b6e1e286d265ed');
const jsonBlocks = [...bytes.toString('utf8').matchAll(/^```json\r?\n([\s\S]*?)^```\r?$/gm)];
assert.equal(jsonBlocks.length, 1);
const plan = JSON.parse(jsonBlocks[0][1]);
const { failure, scanner, cleanData, reviewerHours, branchGate } = plan.constraints;

function resolveBranch(branch, waves) {
  const missingWaves = branch.requiredWaves.filter(wave => !waves.includes(wave));
  const eligible = missingWaves.length === 0 && branch.access === 'approved-for-this-use';
  return { status: eligible ? 'eligible-under-declarations' : 'held', missingWaves };
}

function checkOneWaveGate() {
  assert.deepEqual(branchGate.availableWaves, ['W1']);
  const [descriptive, longitudinal] = branchGate.branches;
  assert.deepEqual(branchGate.branches.map(b => b.id), ['describe-w1', 'longitudinal']);
  for (const branch of branchGate.branches) {
    assert.equal(branch.dataset, branchGate.sharedDataset);
    assert.deepEqual(resolveBranch(branch, branchGate.availableWaves), {
      status: branch.status, missingWaves: branch.missingWaves,
    });
  }
  assert.equal(descriptive.status, 'eligible-under-declarations');
  assert.equal(resolveBranch({ ...descriptive, access: 'unknown-for-this-use' }, ['W1']).status, 'held');
  assert.equal(longitudinal.status, 'held');
  assert.deepEqual(longitudinal.missingWaves, ['W2']);
  assert.deepEqual(resolveBranch({ ...longitudinal, access: 'approved-for-this-use' }, ['W1']), {
    status: 'held', missingWaves: ['W2'],
  });
  const { substitute } = branchGate;
  assert.equal(substitute.replaces, longitudinal.id);
  assert.notEqual(substitute.question, longitudinal.question);
  assert.deepEqual(substitute.requiredWaves, ['W1']);
  assert.equal(substitute.classification, 'scoped-change');
  assert.equal(substitute.status, 'proposed-not-approved');
  assert.match(substitute.reason, /cross-corridor contrast does not estimate within-corridor change over time/);
}

test('c4fb3ff5 original: failures, possible mechanisms and separate closure checks', () => {
  assert.equal(new Set(failure.symptom.scheduledRuns).size, 2);
  assert.match(failure.symptom.observation, /Both scheduled runs returned no corridor summary/);
  assert.equal(failure.blockedDeliverable, 'weekly-corridor-summary');
  assert.equal(failure.rootCause, 'unknown');
  const [schema, template] = failure.possibilities;
  assert.deepEqual(failure.possibilities.map(p => p.mechanism), ['input-schema-drift', 'template-field-mismatch']);
  for (const possibility of failure.possibilities) {
    assert.equal(possibility.symptomId, failure.symptom.id);
    assert.equal(possibility.status, 'unconfirmed');
    assert.equal(possibility.closureCheck.status, 'proposed');
  }
  assert.match(schema.closureCheck.comparison, /header with the report template fixed/);
  assert.match(schema.closureCheck.signal, /new header fails a required-column check/);
  assert.match(template.closureCheck.comparison, /template with the same schema-valid synthetic rows/);
  assert.match(template.closureCheck.signal, /old template fails to bind a required field/);
});

test('ca800887 original: scanner relief preserves the sample; a cut changes scope', () => {
  const { baseline, alternatives } = scanner;
  assert.ok(baseline.forms / baseline.formsPerHour > baseline.timeCapHours);
  const [faster, reduced] = alternatives;
  assert.deepEqual(alternatives.map(a => a.id), ['faster-scanner', 'reduced-sample']);
  assert.equal(faster.forms, baseline.forms);
  assert.ok(faster.formsPerHour > baseline.formsPerHour);
  assert.ok(reduced.forms < baseline.forms);
  assert.equal(reduced.formsPerHour, baseline.formsPerHour);
  for (const option of alternatives) {
    const hours = option.forms / option.formsPerHour;
    assert.equal(option.hours, hours);
    assert.ok(hours <= baseline.timeCapHours);
    assert.equal(option.classification, option.forms === baseline.forms ? 'constraint-relief' : 'scoped-change');
  }
  assert.deepEqual(alternatives.map(a => a.incrementalCostUnits), [40, 0]);
  assert.match(faster.residualValidity, /Full planned sample; verify legibility/);
  assert.match(reduced.residualValidity, /lower precision and fewer observations/);
});

test('f8969141 original: clean-data counterfactual and safe competing-bottleneck check', () => {
  const { baselineCapacity, afterFreeingOneWorker: after, safeTest } = cleanData;
  const throughput = capacity => Math.min(cleanData.demand, ...Object.values(capacity));
  assert.match(cleanData.symptom, /miss the weekly cutoff/);
  assert.deepEqual(cleanData.competingMechanisms, ['normalization', 'review']);
  assert.ok(baselineCapacity.normalization < baselineCapacity.review);
  assert.equal(after.assignedTo, 'normalization');
  assert.ok(after.capacity.normalization > baselineCapacity.normalization);
  assert.equal(after.capacity.review, baselineCapacity.review);
  assert.ok(after.capacity.review < after.capacity.normalization);
  assert.equal(after.limitingStage, 'review');
  assert.equal(after.throughput, throughput(after.capacity));
  assert.ok(after.throughput > throughput(baselineCapacity) && after.throughput < cleanData.demand);
  assert.equal(safeTest.status, 'proposed');
  assert.equal(safeTest.data, 'synthetic-batches-only');
  assert.equal(safeTest.heldFixed, 'normalization');
  assert.equal(safeTest.varied, 'review');
  assert.equal(safeTest.predictedThroughput, throughput({ ...after.capacity, review: safeTest.reviewCapacity }));
  assert.ok(safeTest.predictedThroughput > after.throughput);
  assert.match(safeTest.interpretation, /if it stays at 6, revisit normalization/);
});

test('02457f96 original: compatible demand and confirmed supply leave a 2–8 hour gap', () => {
  assert.equal(reviewerHours.unit, 'reviewer-hours');
  assert.equal(reviewerHours.window, 'R03 review week');
  assert.deepEqual(reviewerHours.demand, [18, 24]);
  const confirmed = reviewerHours.supply.filter(r => r.status === 'confirmed');
  assert.deepEqual(confirmed.map(r => r.hours), [8, 8]);
  assert.deepEqual(reviewerHours.supply.filter(r => r.status === 'unconfirmed').map(r => r.id), ['reviewer-c']);
  const secured = confirmed.reduce((total, r) => total + r.hours, 0);
  assert.equal(reviewerHours.securedHours, secured);
  assert.deepEqual(reviewerHours.gap, reviewerHours.demand.map(d => d - secured));
  assert.deepEqual(reviewerHours.gap, [2, 8]);
});

test('0678c8be original: shared dataset advances description, not within-corridor change', () => {
  const [descriptive, longitudinal] = branchGate.branches;
  assert.equal(branchGate.sharedDataset, 'counter-panel');
  assert.deepEqual(branchGate.branches.map(b => b.dataset), ['counter-panel', 'counter-panel']);
  assert.deepEqual(branchGate.availableWaves, ['W1']);
  assert.deepEqual(descriptive.requiredWaves, ['W1']);
  assert.deepEqual(longitudinal.requiredWaves, ['W1', 'W2']);
  assert.equal(resolveBranch(descriptive, branchGate.availableWaves).status, descriptive.status);
  assert.equal(descriptive.status, 'eligible-under-declarations');
  assert.deepEqual(resolveBranch(longitudinal, branchGate.availableWaves), { status: 'held', missingWaves: ['W2'] });
  assert.equal(branchGate.substitute.replaces, longitudinal.id);
  assert.equal(branchGate.substitute.classification, 'scoped-change');
  assert.match(longitudinal.question, /change within corridors between W1 and W2/);
  assert.match(branchGate.substitute.reason, /cross-corridor contrast does not estimate within-corridor change over time/);
});

for (const id of ['c4fb3ff5', 'ca800887', 'f8969141', '02457f96', '0678c8be']) {
  test(`${id} consolidated: one-wave authorized description only; substitute not approved`, checkOneWaveGate);
}

const { review, priorityMemo: memo, assumptionRegister: register } = plan;

function checkReviewCount() {
  const { proposedQuestion: question, overlapInventory, studies } = review;
  const registrations = overlapInventory.filter(entry => entry.type === 'registered');
  assert.equal(registrations.length, 1);
  const [near] = registrations;
  assert.equal(near.relation, 'near-match');
  assert.equal(near.outcome, question.outcome);
  assert.equal(near.windowDays, question.windowDays);
  assert.notEqual(near.setting, question.setting);
  assert.match(review.incrementalScope, /citywide registration, restrict pedestrian counts to school-front corridors at day 30/);
  assert.equal(question.windowDays, 30);
  assert.equal(studies.length, 5);
  assert.equal(new Set(studies.map(s => s.id)).size, 5);
  const matches = studies.filter(s => s.outcome === question.outcome && s.windowDays === question.windowDays);
  assert.equal(matches.length, 3);
  assert.deepEqual(review.potentiallyPoolable, matches.map(s => s.id));
}

test('455397fa original: three of five share the window; scope is incremental and pooling uncertain', () => {
  checkReviewCount();
  assert.match(review.incrementalScope, /verify the registration has not already planned this subgroup/);
  assert.equal(review.poolingDecision, 'unconfirmed');
  assert.deepEqual(review.remainingChecks, ['effect definition', 'extractable variance', 'independent samples', 'risk of bias']);
});

test('455397fa consolidated: near-match, declared window and exactly three candidates', () => {
  checkReviewCount();
  const published = review.overlapInventory.find(entry => entry.type === 'published-review');
  assert.notEqual(published.outcome, review.proposedQuestion.outcome);
  assert.equal(published.relation, 'different-outcome');
});

function checkPriority() {
  assert.deepEqual(memo.order, ['data-access', 'rerun', 'archive-cover']);
  const [access, rerun, irrelevant] = memo.order.map(id => memo.items.find(item => item.id === id));
  assert.deepEqual([access, rerun, irrelevant].map(item => item.burdenHours), [1, 12, 1]);
  assert.deepEqual([access, rerun, irrelevant].map(item => item.impact), ['direct-selection-gate', 'informative-after-access', 'immaterial']);
  assert.notEqual(memo.preferred, memo.fallback);
  assert.match(access.reason, /denial makes the preferred topic ineligible and moves selection to the fallback/);
  assert.match(rerun.reason, /refine the feasibility estimate, but cannot resolve access/);
  assert.match(irrelevant.reason, /changes neither eligibility nor topic ranking/);
  for (const item of memo.items) {
    assert.deepEqual(Object.keys(item).sort(), ['burdenHours', 'id', 'impact', 'reason']);
    assert.doesNotMatch(item.reason, /\d\s*%|\b0\.\d+\b/);
  }
}

test('b778bd05 original: qualitative reversal rationale and burden per item', checkPriority);
test('b778bd05 consolidated: access before expensive rerun, immaterial unknown last', checkPriority);

const [sampling, evidenced] = register.assumptions;
function readiness(attached) {
  if (attached?.assumptionId !== sampling.id || attached.planRevision !== plan.revision
      || attached.owner !== sampling.owner || !attached.evidenceId || attached.status !== 'passed') return 'open';
  return 'validated-in-example';
}

function checkAssumptions() {
  assert.equal(plan.revision, 'counter-plan-v1');
  assert.deepEqual(register.assumptions.map(a => a.planRevision), [plan.revision, plan.revision]);
  assert.equal(sampling.id, 'sampling-frame');
  assert.equal(sampling.evidence, null);
  assert.equal(evidenced.evidence.planRevision, plan.revision);
  assert.ok(evidenced.evidence.id);
  assert.ok(sampling.rank < evidenced.rank);
  assert.equal(sampling.owner, 'sampling lead');
  assert.match(sampling.validationTest, /compare the frame against the synthetic corridor roster.*every planned stratum/i);
  assert.equal(sampling.gateId, register.gate.id);
  assert.equal(register.gate.blocks, 'sampling plan sign-off');
  assert.equal(register.gate.validation, null);
  assert.equal(readiness(register.gate.validation), register.gate.status);
  assert.equal(register.gate.status, 'open');
}

test('78444fc3 original: higher-ranked unverified sampling assumption keeps gate open', checkAssumptions);
test('78444fc3 consolidated: only an attached current validation can lift the hold', () => {
  checkAssumptions();
  const { stale, current } = register.counterfactualRecords;
  assert.equal(readiness(stale), 'open');
  assert.equal(readiness({ ...current, evidenceId: '' }), 'open');
  assert.equal(readiness({ ...current, assumptionId: evidenced.id }), 'open');
  assert.equal(readiness(current), 'validated-in-example');
});
