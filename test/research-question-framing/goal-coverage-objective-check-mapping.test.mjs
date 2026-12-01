import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goalCoverage } from '../../skills/research-question-framing/scripts/check-boundary-worksheet-and-goal-coverage.mjs';

// Only a baseline regression: goalCoverage maps declared checks; it doesn't
// assess numerical guardrails or decide whether a feature serves the objective.
test('goal coverage links required throughput and agreement checks to one objective', () => {
  const id = 'shorter-adjudication-at-fixed-agreement';
  const leaf = (idOfCheck, dimension, outcome) => ({ id: idOfCheck, parent: id, dimension,
    kind: 'descriptive', unit: 'paired archive reviewers', outcome, method: 'matched batch comparison' });
  const goal = {
    id,
    dimensions: ['throughput', 'agreement'],
    allOf: ['rate', 'agreement-choice'],
    choice: { id: 'agreement-choice', anyOf: ['first-pass-agreement'] },
    resources: {},
    leaves: [leaf('rate', 'throughput', 'completed records per staffed hour'),
      leaf('first-pass-agreement', 'agreement', 'exact first-pass matches per double-coded record')],
    precedence: [],
  };
  const result = goalCoverage(goal);
  assert.deepEqual(result.edges, [
    { from: id, to: 'rate', kind: 'AND' },
    { from: id, to: 'agreement-choice', kind: 'AND' },
    { from: 'agreement-choice', to: 'first-pass-agreement', kind: 'OR' },
  ]);
  assert.equal(result.coverageReview, 'mapped');
  assert.equal(result.satisfiesMembership(['rate', 'first-pass-agreement']), true);
  assert.equal(result.satisfiesMembership(['rate']), false);
  const noAgreementMapping = structuredClone(goal);
  noAgreementMapping.leaves[1].dimension = 'throughput';
  assert.deepEqual(goalCoverage(noAgreementMapping).missing, ['agreement']);
});

// The worksheet describes these decisions, but no mapped executable path
// produces or validates the complete records. Do not read prose as assertions.
test.todo('S-3c45cdffa84c114d: bind confirmation and closest work to revision, invalidate a changed mechanism, and hold inferred transfer with a falsifier independent of search coverage');
test.todo('S-99ae05f87b5df659: record direction and fixed agreement floor independently of automation, and flag features with no objective-check link');
test.todo('S-cd189bb68b04a259: compare and rank evidence-linked causal, descriptive, interpretive and exploratory options, preserve unknown and deferred slots, and emit a bounded design choice with distinct claim limits');
test.todo('S-cd189bb68b04a259: pinpoint causal and conflated phrases and repair them without changing population');
test.todo('S-a57e1c03020bcbd1: derive a sourced outcome and salience map from provided excerpts, preserve unknown influence and changing boundaries, and apply reversible tradeoff and stopping thresholds');
test.todo('S-2476d6b1528c3571: retain original frame and population, distinguish measurement and recruitment scope, preserve dissent, and trace borrowed premises and unsupported transfer or composite bridges to competing predictions');
