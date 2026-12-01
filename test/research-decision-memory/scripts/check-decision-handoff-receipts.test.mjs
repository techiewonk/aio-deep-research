import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adviseSampling, compareMissingValues, decisionPremortem, observeAdoption, reviewRollout } from '../../../skills/research-decision-memory/scripts/check-decision-handoff-receipts.mjs';

const f1 = 'F-66d223db1352d7bb';
const premortem = () => ({
  trial: { id: 'preview', reversibility: 'reversible', assumption: 'Preview queue can be restored',
    failure: 'Preview slows dispatch', dissent: 'A short pilot may miss slow shifts', likelihood: 2, impact: 1,
    reversal: 'Discard the preview and restore the original queue' },
  commitment: { id: 'remove-key', reversibility: 'irreversible', assumption: 'No reconciliation remains',
    failure: 'Removing the only synthetic join key prevents later reconciliation',
    dissent: 'A reviewer suspects pending corrections still need the key', likelihood: 2, impact: 3,
    watch: { metric: 'pending corrections', atLeast: 1, action: 'stop', reviewOwner: 'Data reviewer' } },
  observation: { metric: 'pending corrections', value: 1 },
});
const rollout = () => ({
  teams: [
    { name: 'Cart Alpha', trainingComplete: true, owner: 'Alpha lead', handoff: 'alpha@1', reviewDate: '2030-01-09' },
    { name: 'Cart Beta', trainingComplete: false, owner: 'Beta lead', handoff: 'beta@1', reviewDate: '2030-01-10' },
  ],
  baseline: { basis: 'frozen-cart-batch@1', eligible: 20, screened: 12, errors: 3 },
  followUp: { basis: 'frozen-cart-batch@1', eligible: 20, screened: 16, errors: 2 },
  rollback: { owner: 'Screening lead', point: 'restore screening checklist@1', reviewDate: '2030-01-12' },
});

test(`${f1} 0d419928 original + consolidated: measured-cart API decision and rejected zero fill`, () => {
  const result = compareMissingValues([{ seconds: 0 }, { seconds: null }, { seconds: 12 }]);
  const meetsEstimand = reply => reply.denominator === 2 && reply.meanSeconds === 6 && reply.missing === 1;
  assert.equal(result.estimand, 'mean sorting seconds among measured carts');
  assert.equal(result.selected, 'observedOnly');
  assert.match(result.reason, /unmeasured carts .* denominator/);
  assert.deepEqual(result.fillZero, { meanSeconds: 4, denominator: 3, missing: 1 });
  assert.equal(meetsEstimand(result[result.selected]), true);
  assert.equal(meetsEstimand(result.fillZero), false);
  assert.deepEqual(Object.keys(result.trace), ['rows', 'rows[].seconds', ...Object.keys(result.observedOnly)]);
  assert.deepEqual(Object.keys(result.fillZero), Object.keys(result.observedOnly));
  assert.deepEqual(Object.values(result.trace).map(value => value.split(':')[0]), ['R1', 'R2', 'R3', 'R4', 'R5']);
  assert.deepEqual(compareMissingValues([{ seconds: null }]).observedOnly, { meanSeconds: null, denominator: 0, missing: 1 });
  assert.throws(() => compareMissingValues([{}]), /explicit null/);
});

test(`${f1} 11dbcf98 original + consolidated: rank contested risks, retain dissent and generate review handoff`, () => {
  const fixture = premortem();
  fixture.commitment.watch.action = 'review';
  const report = decisionPremortem(fixture);
  assert.deepEqual(report.rankedRisks, [{ id: 'remove-key', risk: 6 }, { id: 'preview', risk: 2 }]);
  for (const choice of ['trial', 'commitment']) {
    assert.equal(report[choice].assumption, fixture[choice].assumption);
    assert.equal(report[choice].dissent, fixture[choice].dissent);
  }
  assert.notEqual(report.trial.failure, report.commitment.failure);
  assert.equal(report.trial.reversal, fixture.trial.reversal);
  assert.equal(report.commitment.status, 'review-required');
  assert.equal(report.watchFired, true);
  assert.deepEqual(report.reviewHandoff, { action: 'review', owner: 'Data reviewer', metric: 'pending corrections', value: 1 });
  assert.equal(report.authorized, false);
});

test(`${f1} 250eaab8 original + consolidated: block commitment without a distinct trigger or observation`, () => {
  const fixture = premortem();
  const report = decisionPremortem(fixture);
  assert.equal(report.trial.status, 'proposed-reversible-trial');
  assert.equal(report.trial.failure, 'Preview slows dispatch');
  assert.equal(report.commitment.failure, 'Removing the only synthetic join key prevents later reconciliation');
  assert.equal(report.commitment.dissent, fixture.commitment.dissent);
  assert.equal(report.commitment.status, 'stop-required');
  const clear = decisionPremortem({ ...fixture, observation: { ...fixture.observation, value: 0 } });
  assert.equal(clear.watchFired, false);
  assert.equal(clear.commitment.status, 'proposed-awaiting-decision');
  assert.equal(clear.authorized, false);
  const missing = decisionPremortem({ ...fixture, observation: null });
  assert.equal(missing.commitment.status, 'blocked-missing-observation');
  assert.equal(missing.watchFired, null);
  const noTrigger = decisionPremortem({ ...fixture, commitment: { ...fixture.commitment, watch: undefined } });
  assert.equal(noTrigger.commitment.status, 'blocked-missing-trigger');
  assert.equal(noTrigger.authorized, false);
  assert.throws(() => decisionPremortem({ ...fixture, commitment: { ...fixture.commitment, failure: fixture.trial.failure } }), /distinct failure/);
});

test(`${f1} 3bbfe18c original + consolidated: pause untrained team and reject mismatched follow-up basis`, () => {
  const fixture = rollout();
  fixture.followUp.basis = 'different-cart-batch@1'; // Same count alone does not establish comparability.
  const report = reviewRollout(fixture);
  assert.equal(report.teams[0].name, 'Cart Alpha');
  assert.equal(report.teams[0].phase, 'proposed');
  assert.deepEqual(report.teams[1], { name: 'Cart Beta', owner: 'Beta lead', handoff: 'beta@1', reviewDate: '2030-01-10', phase: 'paused-training' });
  assert.deepEqual(report.comparison, { status: 'rejected-unmatched-denominator' });
  assert.deepEqual(report.rollback, fixture.rollback);
  assert.equal(report.releaseAuthorized, false);
});

const f2 = 'F-6cdbf2337c8c1168';

test(`${f2} 52a189ec original + consolidated: compare screening rate and error, reject bad denominator and pin rollback`, () => {
  const fixture = rollout();
  const report = reviewRollout(fixture);
  assert.deepEqual(report.comparison, { status: 'comparable', denominator: { basis: 'frozen-cart-batch@1', eligible: 20 },
    baseline: { screeningRate: 0.6, errorRate: 0.15 }, followUp: { screeningRate: 0.8, errorRate: 0.1 } });
  assert.deepEqual(report.rollback, { owner: 'Screening lead', point: 'restore screening checklist@1', reviewDate: '2030-01-12' });
  assert.deepEqual(report.teams.map(({ name, phase }) => [name, phase]), [['Cart Alpha', 'proposed'], ['Cart Beta', 'paused-training']]);
  const unmatched = reviewRollout({ ...fixture, followUp: { ...fixture.followUp, eligible: 21 } });
  assert.deepEqual(unmatched.comparison, { status: 'rejected-unmatched-denominator' });
  assert.deepEqual(unmatched.rollback, report.rollback);
  assert.equal(unmatched.releaseAuthorized, false);
  assert.equal(reviewRollout({ ...fixture, followUp: null }).comparison.status, 'open-missing-or-invalid-measurement');
});

test(`${f2} 7e0b5665 original + consolidated: one revision-pinned use out of two and an open bypass`, () => {
  const flags = { permitted: true, later: true, eligible: true };
  const items = [
    { ...flags, id: 'cart-31', evidence: { kind: 'used', revision: 'checklist@2', ref: 'cart-31@1#handoff' } },
    { ...flags, id: 'cart-32', evidence: { kind: 'bypassed', ref: 'cart-32@1#old-checklist' } },
  ];
  const fixture = { items, handoffRevision: 'checklist@2', followUpOwner: 'Screening lead' };
  const report = observeAdoption(fixture);
  assert.deepEqual([report.numerator, report.denominator, report.rate], [1, 2, 0.5]);
  assert.deepEqual(report.verified, [{ item: 'cart-31', evidence: 'cart-31@1#handoff' }]);
  assert.deepEqual(report.followUps, [{ item: 'cart-32', status: 'open', owner: 'Screening lead', reason: 'observed-bypass', evidence: 'cart-32@1#old-checklist' }]);
  const stale = observeAdoption({ ...fixture, handoffRevision: 'checklist@3' });
  assert.equal(stale.numerator, 0);
  assert.equal(stale.followUps[0].reason, 'unverified-use');
  const unpermitted = observeAdoption({ ...fixture, items: [{ ...items[0], permitted: false }] });
  assert.deepEqual([unpermitted.numerator, unpermitted.denominator, unpermitted.rate], [0, 0, null]);
});

const sampling = () => ({
  plans: [
    { id: 'archive', dataAvailability: 'Two complete weeks now', precision: 'Wider interval expected with two weeks', rationale: 'Use the complete local archive now' },
    { id: 'stratified', dataAvailability: 'Needs four additional shift exports', precision: 'Narrower interval expected if shifts are covered', rationale: 'Seek balanced shift coverage before estimation' },
  ],
  crossCritiques: [
    { from: 'archive', against: 'stratified', rationale: 'The exports might not exist for late shifts' },
    { from: 'stratified', against: 'archive', rationale: 'Two weeks may not cover the quietest shifts' },
  ],
  dissent: { favors: 'archive', rationale: 'Do not assume late-shift records will be available' },
  assumption: { id: 'export-coverage', question: 'Do the additional exports cover all shifts?', status: 'unresolved' },
  nextStep: { plan: 'stratified', check: 'Check a permitted synthetic export inventory for missing shifts', tests: 'export-coverage' },
});

test(`${f2} 98e3b4b7 original + consolidated: labeled rationales and cross-critiques keep dissent visible`, () => {
  const fixture = sampling();
  const report = adviseSampling(fixture);
  assert.deepEqual(report.plans, fixture.plans);
  assert.deepEqual(report.crossCritiques, fixture.crossCritiques);
  assert.deepEqual(report.dissent, fixture.dissent);
  assert.equal(report.nextStep.plan, 'stratified');
  assert.equal(report.nextStep.status, 'proposed');
  assert.equal(report.approvalGranted, false);
  assert.throws(() => adviseSampling({ ...fixture, crossCritiques: [fixture.crossCritiques[0], fixture.crossCritiques[0]] }), /reciprocal critiques/);
});

test(`${f2} e200c2d2 original + consolidated: unresolved feasibility and dissent remain advisory`, () => {
  const fixture = sampling();
  fixture.nextStep.approved = true;
  const report = adviseSampling(fixture);
  assert.deepEqual(report.plans.map(({ id, dataAvailability, precision }) => [id, dataAvailability, precision]), [
    ['archive', 'Two complete weeks now', 'Wider interval expected with two weeks'],
    ['stratified', 'Needs four additional shift exports', 'Narrower interval expected if shifts are covered'],
  ]);
  assert.deepEqual(report.assumption, fixture.assumption);
  assert.deepEqual(report.dissent, fixture.dissent);
  assert.deepEqual(report.nextStep, { plan: 'stratified', check: fixture.nextStep.check, tests: report.assumption.id, status: 'proposed' });
  assert.equal(report.status, 'advisory-only');
  assert.equal(report.approvalGranted, false);
  assert.throws(() => adviseSampling({ ...fixture, nextStep: { ...fixture.nextStep, tests: 'different-assumption' } }), /linked to the unresolved assumption/);
});
