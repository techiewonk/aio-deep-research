import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  compareRepairs, disposeClaim, gateApplicability, rankLimitations, reconcileChange,
  recordInterventionDisposition, traceDesignDependencies, traceIntervention,
} from '../../../skills/research-claim-interpretation/scripts/check-claim-disposition-and-evidence-dependency-trace.mjs';

const pin = (id, revision = 'v1') => ({ id, revision });

test('fidelity preserves an undelivered component and separates effect from mechanism observation', () => {
  const components = [
    { id: 'guide-card', delivery: 'delivered', observation: 'fidelity/v1/card' },
    { id: 'practice-round', delivery: 'undelivered', observation: 'fidelity/v1/practice' },
  ];
  const outcomes = [{ ref: 'outcomes/v1/score', observation: 'Toy score rose by 2 points.' }];
  const mechanismObservations = [
    { ref: 'observations/v1/card-use', componentId: 'guide-card', observation: 'Card was opened; comprehension was not measured.' },
  ];
  assert.deepEqual(traceIntervention({ components, outcomes, mechanismObservations }), {
    fidelity: components, outcomeTrace: outcomes, mechanismTrace: mechanismObservations,
    mechanismProof: 'not-established-by-this-audit',
  });
  const effectOnly = traceIntervention({ components, outcomes, mechanismObservations: [] });
  assert.deepEqual(effectOnly.mechanismTrace, []);
  assert.equal(effectOnly.mechanismProof, 'not-established-by-this-audit');
});

test('selection bias outranks rounding; only bias has a linked, feasibility-pending design', () => {
  const limitations = [
    { id: 'rounding', ref: 'limits/v1/rounding', priority: 1, impact: 'Display precision only.' },
    { id: 'selection-bias', ref: 'limits/v1/selection', priority: 3, impact: 'Volunteer-only enrollment limits transfer.',
      followUp: { design: 'Sample from the full fictional club roster.', rationale: 'Include people who would not volunteer.' } },
  ];
  const { ranked, followUp } = rankLimitations(limitations);
  assert.deepEqual(ranked.map(({ id }) => id), ['selection-bias', 'rounding']);
  assert.deepEqual(followUp, [{
    limitationId: 'selection-bias', limitationRef: 'limits/v1/selection',
    design: 'Sample from the full fictional club roster.', rationale: 'Include people who would not volunteer.', feasibility: 'pending',
  }]);
  assert.equal(limitations[0].id, 'rounding');
});

function reviewedInputs() {
  const bytes = Buffer.from('board A: 8; board B: 6\n');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const run = { id: 'board-run', bytes, sha256, qc: 'passed' };
  const claim = { ...pin('board-claim', 'v2'), sentence: 'Board A lifts scores for every group.' };
  const review = {
    ...pin('mock-review'), run: pin(run.id, sha256), claim: pin(claim.id, claim.revision),
    independence: 'fixture-independent', verdict: 'narrow', submittedSentence: claim.sentence,
    approvedSentence: 'In the toy record, board A scored 2 points higher than board B.',
  };
  return { run, claim, review };
}

test('byte integrity does not substitute for missing, stale or mismatched independent review', () => {
  const { run, claim, review } = reviewedInputs();
  for (const candidate of [undefined, { ...review, claim: pin(claim.id, 'v1') },
    { ...review, run: pin(run.id, '0'.repeat(64)) }, { ...review, submittedSentence: 'Other wording.' },
    { ...review, independence: 'fixture-self-review' }]) {
    const receipt = disposeClaim({ run, claim, review: candidate });
    assert.equal(receipt.integrity, 'passed');
    assert.equal(receipt.disposition, 're-review');
    assert.equal(receipt.fixtureEligibleSentence, null);
  }
  assert.equal(disposeClaim({ run, claim }).reviewState, 'missing');
  const narrowed = disposeClaim({ run, claim, review });
  assert.deepEqual(narrowed, {
    links: { run: pin(run.id, run.sha256), claim: pin(claim.id, 'v2'), review: pin('mock-review') },
    integrity: 'passed', reviewState: 'fixture-current', disposition: 'narrow',
    fixtureEligibleSentence: review.approvedSentence,
  });
  assert.notEqual(narrowed.fixtureEligibleSentence, claim.sentence);
});

test('exact run and review links distinguish confirm, supplement-or-pivot and narrow', () => {
  const broad = reviewedInputs();
  const claim = { ...pin('descriptive-claim'), sentence: broad.review.approvedSentence };
  const review = { ...broad.review, ...pin('mock-descriptive-review'), claim: pin(claim.id),
    verdict: 'confirm', submittedSentence: claim.sentence };
  const confirmed = disposeClaim({ run: broad.run, claim, review });
  assert.equal(confirmed.disposition, 'confirm');
  assert.deepEqual(confirmed.links, { run: broad.review.run, claim: pin(claim.id), review: pin(review.id) });
  assert.equal(confirmed.fixtureEligibleSentence, claim.sentence);
  const failed = { ...broad.run, id: 'failed-attempt', qc: 'failed' };
  const failedReview = { ...review, run: pin(failed.id, failed.sha256) };
  assert.deepEqual(disposeClaim({ run: failed, claim, review: failedReview }), {
    links: { run: failedReview.run, claim: pin(claim.id), review: pin(review.id) },
    integrity: 'blocked', reviewState: 'not-reached', disposition: 'supplement-or-pivot', fixtureEligibleSentence: null,
  });
  assert.equal(disposeClaim({ run: { ...broad.run, bytes: Buffer.from('changed') }, claim, review }).integrity, 'blocked');
  assert.equal(disposeClaim(broad).disposition, 'narrow');
});

test('unsupported fictional endpoint bridge preserves only the earlier association milestone', () => {
  const prior = { ...pin('retrospective-association'), scope: 'synthetic records only' };
  const bridge = { ...pin('endpoint-bridge'), from: 'placeholder surrogate', to: 'placeholder clinical endpoint', status: 'unsupported' };
  const receipt = gateApplicability({ prior, bridge });
  assert.deepEqual(receipt, {
    retainedMilestone: prior, bridge: { ...bridge, decision: 'blocked' },
    blockers: ['unsupported-endpoint-link', 'no-current-applicability-review'], clinicalUse: 'withheld',
  });
  const review = { ...pin('mock-applicability'), bridge: pin(bridge.id), independence: 'fixture-independent', verdict: 'supports-bridge' };
  assert.deepEqual(gateApplicability({ prior, bridge, review }).blockers, ['unsupported-endpoint-link']);
  assert.deepEqual(gateApplicability({ prior, bridge: { ...bridge, status: 'supported', revision: 'v2' }, review }).blockers,
    ['no-current-applicability-review']);
});

test('low exposure and a failed guardrail both survive an apparent lift; human disposition stays pending', () => {
  const lift = { value: 2, ref: 'trial/v1/lift' };
  const exposure = { observed: 3, minimum: 8, ref: 'trial/v1/exposure' };
  const guardrail = { status: 'failed', ref: 'trial/v1/guardrail' };
  const result = recordInterventionDisposition({ lift, exposure, guardrail });
  assert.deepEqual(result, {
    lift, exposure, guardrail,
    limits: [{ kind: 'low-exposure', ...exposure }, { kind: 'guardrail-not-passed', ...guardrail }],
    efficacy: 'withheld', disposition: 'pending-human-review',
  });
  assert.equal(recordInterventionDisposition({ lift, exposure: { ...exposure, observed: 8 }, guardrail }).efficacy, 'withheld');
  assert.equal(recordInterventionDisposition({ lift, exposure, guardrail: { ...guardrail, status: 'passed' } }).efficacy, 'withheld');
});

test('toy energy decomposition reconciles arithmetic without assigning a shared driver causal credit', () => {
  const weather = { id: 'weather', terms: ['volume', 'intensity'] };
  const input = { before: { volume: 100, intensity: 2 }, after: { volume: 120, intensity: 2.5 },
    observedChange: 100, sharedDrivers: [weather, { id: 'shift-count', terms: ['volume'] }] };
  assert.deepEqual(reconcileChange(input), {
    baselineTotal: 200, endTotal: 300, arithmeticChange: 100, observedChange: 100, volume: 40, intensity: 60, residual: 0,
    reconciled: true, overlaps: [weather], counterfactual: 'untested',
  });
  const mismatch = reconcileChange({ ...input, observedChange: 101 });
  assert.equal(mismatch.reconciled, false);
  assert.equal(mismatch.residual, 1);
});

test('subgroup narrowing and associational weakening abandon distinct commitments', () => {
  const original = { population: 'all', relation: 'causal', contrast: 'guide A vs B', outcome: 'score' };
  const subgroup = { ...original, id: 'subgroup', population: 'practice club', sentence: 'Guide A raised scores in the practice club.' };
  const association = { ...original, id: 'association', relation: 'association', sentence: 'Guide A use was associated with higher scores across groups.' };
  const [a, b] = compareRepairs(original, [subgroup, association]);
  assert.deepEqual(a.retained, ['relation', 'contrast', 'outcome']);
  assert.deepEqual(a.changed, [{ key: 'population', from: 'all', to: 'practice club' }]);
  assert.deepEqual(b.retained, ['population', 'contrast', 'outcome']);
  assert.deepEqual(b.changed, [{ key: 'relation', from: 'causal', to: 'association' }]);
  for (const candidate of [a, b]) {
    assert.equal(candidate.retainsUniversalCausation, false);
    assert.equal(candidate.warranted, 'not-assessed');
  }
});

function dependencyFixture(dep) {
  return {
    inputs: [{ ...dep, state: 'current' }, { ...pin('independent-counts'), state: 'current' }],
    results: [
      { ...pin('contrast'), inputs: [dep] }, { ...pin('subgroup-contrast'), inputs: [dep] },
      { ...pin('count'), inputs: [pin('independent-counts')] },
    ],
    claims: [
      { ...pin('causal-claim'), results: [pin('contrast')] }, { ...pin('subgroup-claim'), results: [pin('subgroup-contrast')] },
      { ...pin('descriptive-claim'), results: [pin('count')] },
    ],
    revocations: [],
  };
}

test('an assumption failure blocks affected checks and survives a protocol revision', () => {
  const dependency = pin('sample-assumption');
  const fixture = dependencyFixture(dependency);
  const reason = 'Enrollment did not cover the intended sample.';
  fixture.inputs[0] = { ...dependency, state: 'failed', reason };
  const failed = traceDesignDependencies(fixture);
  assert.equal(failed.claims[0].advancement, 'blocked');
  assert.deepEqual(failed.claims[0].warnings, [{ dependency, revision: 'v1', reason }]);
  fixture.inputs[0] = { ...pin(dependency.id, 'v2'), state: 'current' };
  fixture.revocations.push({ input: dependency, revision: 'protocol-v2', reason });
  const revised = traceDesignDependencies(fixture);
  assert.equal(revised.claims[0].downstreamCheck, 'invalidated');
  assert.deepEqual(revised.claims[0].warnings, [{ dependency, revision: 'protocol-v2', reason }]);
  assert.deepEqual(revised.claims[2], failed.claims[2]);
  assert.equal(revised.claims[2].state, 'unchanged');
});

test('one shared QC revocation stales both branches but leaves the unrelated descriptive result unchanged', () => {
  const dependency = pin('shared-input');
  const fixture = dependencyFixture(dependency);
  const before = traceDesignDependencies(fixture);
  assert.ok(before.claims.every(({ state }) => state === 'unchanged'));
  const revoked = { input: dependency, revision: 'qc-v2', reason: 'Synthetic input QC withdrawn.' };
  fixture.revocations.push(revoked);
  const after = traceDesignDependencies(fixture);
  assert.deepEqual(after.history, [revoked]);
  assert.deepEqual(after.claims.map(({ state }) => state), ['stale', 'stale', 'unchanged']);
  for (const affected of after.claims.slice(0, 2)) {
    assert.equal(affected.advancement, 'blocked');
    assert.equal(affected.downstreamCheck, 'invalidated');
    assert.deepEqual(affected.warnings, [{ dependency, revision: revoked.revision, reason: revoked.reason }]);
  }
  assert.deepEqual(after.claims[2], before.claims[2]);
});
