import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessPilotFit, assessReadiness, compareScenarioWorlds, makeReversalBrief,
  planEffortTiers, reconcileReconnaissance, reviewDesignFit, triageFailure,
} from '../../../skills/research-topic-feasibility/scripts/check-feasibility-triage-and-pilot-readiness.mjs';

const anchor = id => ({ id, locator: `Fictional worksheet, ${id}` });

test('evidenced bottlenecks compete for one resource; a failed join check reverses it', () => {
  const input = {
    revision: 'sheet-v1', resource: 'analyst-day', objectives: [{ id: 'map-returns', outcome: 'Describe library return delays' }],
    evidence: ['match-survey', 'tally-survey', 'join-replay', 'tally-replay'].map(anchor),
    options: [
      { id: 'tally', objective: 'map-returns', bottleneck: 'manual sorting', impact: 4, cost: 1, evidence: ['tally-survey'],
        weakest: { id: 'tally-codes', statement: 'Paper categories can be tallied consistently', basis: 'observed', evidence: ['tally-survey'] },
        check: { id: 'tally-check', premise: 'tally-codes', metric: 'agreeing tallies out of 20', minimum: 18, protocol: 'Independently tally the same 20 slips twice' } },
      { id: 'match', objective: 'map-returns', bottleneck: 'missing counter-to-shelf linkage', impact: 9, cost: 3, evidence: ['match-survey'],
        weakest: { id: 'join-keys', statement: 'Counter and shelf keys join reliably', basis: 'assumption', evidence: [] },
        check: { id: 'join-check', premise: 'join-keys', metric: 'unique matches out of 20', minimum: 18, protocol: 'Replay an inner join on 20 toy return slips and count unique matches' } },
      { id: 'orphan-sorter', objective: null, impact: 100 },
    ],
    observations: [{ id: 'tally-check', value: 19, evidence: 'tally-replay' }],
  };
  const initial = makeReversalBrief(input);
  assert.deepEqual(initial.allocation, { resource: 'analyst-day', to: 'match', use: 'test-only', check: 'join-check' });
  assert.equal(initial.firmRecommendation, null);
  assert.deepEqual(initial.provisionalFallback, { id: 'tally', use: 'exploratory-only' });
  assert.deepEqual(initial.rejected, [{ id: 'orphan-sorter', reason: 'unlinked-objective' }]);
  assert.deepEqual(initial.branches.map(({ id, objective, evidence, weakest, reversal, status }) =>
    [id, objective, evidence[0], weakest.id, weakest.basis, reversal.id, status]), [
    ['match', 'map-returns', 'match-survey', 'join-keys', 'assumption', 'join-check', 'conditional'],
    ['tally', 'map-returns', 'tally-survey', 'tally-codes', 'observed', 'tally-check', 'supported'],
  ]);
  assert.equal(initial.branches[0].reversal.condition, 'below-minimum');
  assert.equal(initial.branches[0].reversal.minimum, 18);
  const applyJoin = value => makeReversalBrief({ ...input, revision: 'sheet-v2', observations: [
    ...input.observations, { id: 'join-check', value, evidence: 'join-replay' },
  ] });
  const reversed = applyJoin(17);
  assert.deepEqual(reversed.allocation, { resource: 'analyst-day', to: 'tally', use: 'planned-work', check: 'tally-check' });
  assert.equal(reversed.branches[0].status, 'falsified');
  assert.equal(reversed.firmRecommendation, 'tally');
  assert.equal(reversed.revision, 'sheet-v2');
  assert.equal(applyJoin(18).firmRecommendation, 'match');
  assert.throws(() => makeReversalBrief({ ...input, observations: [{ id: 'orphan-sorter', value: 20, evidence: 'join-replay' }] }), TypeError);
});

test('fictional usability and derivation records do not promote clinical readiness across tiers or uses', () => {
  const use = 'Describe waiting room navigation';
  const evidence = [
    { ...anchor('derive'), use, tier: 'derivation', finding: 'Toy item scores computed in the derivation sample' },
    { ...anchor('lab'), use, tier: 'lab-usability', finding: 'Prototype labels legible on a mock bench' },
    { ...anchor('human'), use, tier: 'human-usability', finding: 'Two fictional volunteers navigated a mock lobby' },
    { ...anchor('other'), use: 'Different use', tier: 'effectiveness', finding: 'Unrelated toy comparison' },
  ];
  const questionnaire = assessReadiness({ use, kind: 'questionnaire', evidence: [evidence[0]] });
  const device = assessReadiness({ use, kind: 'assistive-device', evidence: evidence.slice(1) });
  for (const result of [questionnaire, device]) {
    assert.equal(result.status, 'exploratory');
    assert.equal(result.clinicalRecommendation, null);
    assert.deepEqual(result.missing, ['independent-validation', 'effectiveness', 'administration-burden', 'workflow-fit']);
    assert.deepEqual(result.tiers.find(row => row.tier === 'effectiveness').evidence, []);
  }
  assert.deepEqual(questionnaire.tiers.filter(row => row.evidence.length).map(row => row.tier), ['derivation']);
  assert.deepEqual(device.tiers.filter(row => row.evidence.length).map(row => row.tier), ['lab-usability', 'human-usability']);
  assert.equal(device.tiers.find(row => row.tier === 'human-usability').evidence[0].finding, evidence[2].finding);
  assert.deepEqual(assessReadiness({ use, kind: 'questionnaire', evidence: [evidence[0],
    { ...anchor('burden'), use, tier: 'administration-burden', finding: 'Recorded time in mock sessions' },
  ] }).missing, ['independent-validation', 'effectiveness', 'workflow-fit']);
});

test('a distinct mock reviewer ranks fallbacks only after checking design-critical fields', () => {
  const input = { submitter: 'mock-finder', reviewer: 'mock-methods-reviewer',
    requiredFields: ['branch', 'treatment-timestamp', 'return-date'], candidates: [
      { ...anchor('thin'), coverage: .45, fields: ['branch', 'treatment-timestamp', 'return-date'] },
      { ...anchor('wide'), coverage: .98, fields: ['branch', 'return-date'] },
      { ...anchor('medium'), coverage: .6, fields: ['branch', 'treatment-timestamp', 'return-date'] },
    ] };
  const review = reviewDesignFit(input);
  assert.equal(review.reviewer, 'mock-methods-reviewer');
  assert.equal(review.initialLead, 'wide');
  assert.equal(review.fallback, 'medium');
  assert.deepEqual(review.rejected.map(({ id, missing, rationale }) => [id, missing, rationale]),
    [['wide', ['treatment-timestamp'], 'missing-required-fields']]);
  assert.deepEqual(review.eligible.map(({ id, rank, rationale }) => [id, rank, rationale]),
    [['medium', 1, 'meets-design-fields'], ['thin', 2, 'meets-design-fields']]);
  assert.throws(() => reviewDesignFit({ ...input, reviewer: input.submitter }), TypeError);
});

test('two binary uncertainties generate four judgments and a reversal only across admissible worlds', () => {
  const scenario = (levels, indicator, a, b) => ({ levels, consistent: true, rationale: 'Declared physically possible',
    indicator, scores: [{ id: 'handoff', score: a }, { id: 'cart', score: b }] });
  const input = { axes: [{ id: 'lift', levels: ['open', 'closed'] }, { id: 'service', levels: ['rolling', 'stationary'] }],
    options: [{ id: 'handoff' }, { id: 'cart' }], cases: [
      scenario(['open', 'rolling'], 'Observe queue time at the lift', 1, 5),
      scenario(['open', 'stationary'], 'Observe stationary intake time', 3, 3),
      scenario(['closed', 'stationary'], 'Observe wait at the ground-floor desk', 5, 2),
      { levels: ['closed', 'rolling'], consistent: false, rationale: 'The rolling service crosses floors and the lift is its only route.' },
    ] };
  const result = compareScenarioWorlds(input);
  assert.deepEqual(result.excluded, [{ combination: ['closed', 'rolling'], rationale: input.cases[3].rationale }]);
  assert.equal(result.admissible.length, 3);
  assert.deepEqual(result.admissible.map(row => row.indicator), input.cases.slice(0, 3).map(row => ({ measure: row.indicator, status: 'proposed' })));
  assert.deepEqual(result.reversals, [{ from: ['open', 'rolling'], to: ['closed', 'stationary'], preferred: ['cart', 'handoff'] }]);
  assert.throws(() => compareScenarioWorlds({ ...input, cases: input.cases.slice(1) }), TypeError);
});

test('prospective failure triage separates evidence from projected impact and names an early reversible probe', () => {
  const releaseCheck = { action: 'Ask for a disposable export preview', signal: 'Preview lacks the return month',
    before: 'Before committing analysis time', undo: 'Discard the preview and keep the paper tally slot' };
  const result = triageFailure({ missed: 'Assume April handoff was missed', evidence: [anchor('release-log')], hypotheses: [
    { id: 'staffing', evidence: [], mechanism: 'Potential rota gap', delayDays: 8, impactBasis: 'Toy estimate if shift is vacant',
      path: ['rota', 'coding', 'methods appendix'], check: { action: 'Pencil in a shift', signal: 'Shift unfilled', before: 'Before coding', undo: 'Erase pencil slot' } },
    { id: 'release', evidence: ['release-log'], mechanism: 'Fictional export release slipped', delayDays: 3, impactBasis: 'Toy schedule interval',
      path: ['export', 'merge', 'returns summary'], check: releaseCheck },
  ] });
  assert.deepEqual(result.byConfidence, ['release', 'staffing']);
  assert.deepEqual(result.byImpact, ['staffing', 'release']);
  assert.equal(result.firstCheck, 'release');
  assert.deepEqual(result.hypotheses.map(row => [row.confidence, row.status, row.path.at(-1)]), [
    ['unsupported', 'prospective-hypothesis', 'methods appendix'], ['documented-risk-signal', 'prospective-hypothesis', 'returns summary'],
  ]);
  assert.deepEqual(result.hypotheses[1].earlyCheck, releaseCheck);
  assert.deepEqual(result.hypotheses[1].evidence, ['release-log']);
});

test('dated review reconnaissance reconciles a cross-export duplicate without making an incomplete scope exhaustive', () => {
  const fixture = { readCap: 2, scopes: [{ id: 'returns', angle: 'Counter returns' }, { id: 'all', angle: 'All library traffic' }],
    records: [
      { id: 'slips', priority: 1, screen: { returns: 'include', all: 'include' } },
      { id: 'tokens', priority: 3, screen: { returns: 'unclear' } },
      { id: 'visits', priority: 2, screen: { all: 'include' } },
    ], exports: [
      { id: 'a', scope: 'returns', date: '2026-03-03', reported: 2, complete: true, records: ['slips', 'tokens'] },
      { id: 'b', scope: 'all', date: '2026-03-04', reported: 7, complete: false, records: ['slips', 'visits'] },
    ] };
  const result = reconcileReconnaissance(fixture);
  assert.deepEqual([result.imported, result.knownUnique, result.duplicates], [4, 3, 1]);
  assert.deepEqual(result.sourceCounts.map(row => [row.date, row.reported, row.knownUnique, row.notImported, row.countBasis]), [
    ['2026-03-03', 2, 2, 0, 'complete-export'], ['2026-03-04', 7, 2, 5, 'lower-bound'],
  ]);
  assert.deepEqual(result.comparisons.map(row => [row.id, row.include, row.unclear, row.fitsReadCap]),
    [['returns', 1, 1, true], ['all', 2, 0, true]]);
  assert.equal(result.selectedScope, 'returns');
  assert.equal(result.scopeApproved, false);
  assert.deepEqual(result.readNext.map(row => [row.id, row.rating]), [['tokens', 'unclear'], ['slips', 'include']]);
  const reduced = reconcileReconnaissance({ ...fixture, readCap: 1 });
  assert.equal(reduced.readNext.length, 1);
  assert.equal(reduced.deferred.length, 1);
});

const cohort = (id, keys, access = 'granted') => ({ id, keys, access,
  source: `${id}-source`, compatibility: 'compatible', reference: { id: `${id}-ref`, status: 'verified' } });

test('effort tiers cannot create a validation or integration output without the prerequisite records', () => {
  const input = { revision: 'syn-depot-v1', discovery: 'syn-depot', comparison: 'syn-satellite',
    observation: 'syn-catalog-observation', sharedFinding: null,
    cohorts: [cohort('syn-depot', ['syn-card-a', 'syn-card-b']), cohort('syn-satellite', null, 'denied')],
    layers: [{ id: 'syn-labels', keys: ['syn-card-a', 'syn-card-z'] }], secondary: { id: 'syn-note', status: 'unverified' } };
  const result = planEffortTiers(input);
  assert.equal(result.preferred, 'minimum-exploratory');
  assert.deepEqual(result.tiers.map(row => [row.id, row.withheld.map(gate => gate.kind)]), [
    ['minimum-exploratory', []], ['extension', ['integration']], ['validation', ['validation']], ['combined', ['integration', 'validation']],
  ]);
  for (const tier of result.tiers) {
    assert.deepEqual(tier.planned, []);
    assert.deepEqual(tier.exploratory.map(row => [row.id, row.label]), [['syn-catalog-observation', 'hypothesis-generating']]);
  }
  assert.deepEqual(result.validation[0].reasons, ['access-denied']);
  assert.deepEqual(result.integration[0].unmatched, ['syn-card-z']);
  const aligned = planEffortTiers({ ...input, cohorts: [input.cohorts[0], cohort('syn-satellite', ['syn-card-c'])],
    layers: [{ id: 'syn-labels', keys: ['syn-card-b', 'syn-card-a'] }] });
  assert.deepEqual(aligned.tiers.at(-1).planned.map(row => [row.kind, row.label]), [
    ['integration', 'proposed-not-performed'], ['validation', 'proposed-not-performed'],
  ]);
});

test('pilot fit traces transferred work, conflicting preferences and hearsay without generalizing', () => {
  const check = (id, actor) => ({ id, actor, behavior: 'Complete a toy request without help', measure: 'Unaided completions out of five',
    passMinimum: 4, setup: 'Use a local mock request form and five fictional trial slips',
    discriminator: 'Compare unaided completions with the current paper handoff' });
  const fixture = { coverage: null, observations: [
    { ...anchor('handoff'), actor: 'reader', kind: 'workaround', bearer: 'librarian', task: 'Transcribe a slip',
      finding: 'Reader hands a slip to librarian', burden: 'Librarian rekeys the identifier' },
    { ...anchor('privacy'), actor: 'reader', kind: 'preference', issue: 'entry', choice: 'paper', finding: 'Reader prefers a paper slip' },
    { ...anchor('speed'), actor: 'librarian', kind: 'preference', issue: 'entry', choice: 'digital', finding: 'Librarian prefers digital entry' },
    { ...anchor('complaint'), actor: 'reader', kind: 'complaint', finding: 'One person reports excessive waiting without timing data' },
  ], priorities: [{ id: 'simple', actor: 'reader', need: 'Unaided request entry' },
    { id: 'typing', actor: 'librarian', need: 'Avoid retyping' }], proposals: [
    { id: 'self-entry', priority: 'simple', evidence: ['handoff', 'privacy'], change: 'Offer a mock self-entry form',
      barrier: 'Unaided access not yet checked', check: check('reader-check', 'reader'), emotionalBenefit: 'May reduce embarrassment' },
    { id: 'import-slip', priority: 'typing', evidence: ['handoff', 'speed'], change: 'Use a prefilled slip',
      barrier: 'Desk workflow not yet checked', check: check('librarian-check', 'librarian') },
  ] };
  const result = assessPilotFit(fixture);
  assert.equal(result.status, 'exploratory');
  assert.deepEqual(result.coverage, { status: 'unknown' });
  assert.deepEqual(result.unmet.map(row => row.id), ['simple', 'typing']);
  assert.deepEqual(result.burdens, [{ evidence: 'handoff', actor: 'reader', bearer: 'librarian',
    task: 'Transcribe a slip', burden: 'Librarian rekeys the identifier', transferred: true }]);
  assert.deepEqual(result.conflicts[0].positions.map(row => [row.actor, row.choice]), [['reader', 'paper'], ['librarian', 'digital']]);
  assert.equal(result.complaints[0].status, 'unconfirmed-report');
  assert.equal(result.inference, 'local-only');
  assert.deepEqual(result.actions.map(row => [row.evidence, row.check.actor, row.access]), [
    [['handoff', 'privacy'], 'reader', 'test-required'], [['handoff', 'speed'], 'librarian', 'test-required'],
  ]);
  assert.equal(result.actions[0].check.discriminator, fixture.proposals[0].check.discriminator);
  assert.equal(result.actions[0].emotionalBenefit.status, 'tentative');
  const afterProbe = (value, coverage) => assessPilotFit({ ...fixture, coverage, proposals: fixture.proposals.map(row => ({
    ...row, check: { ...row.check, observed: { value, locator: 'Fictional trial slip' } },
  })) });
  assert.equal(afterProbe(5, null).status, 'exploratory');
  assert.equal(afterProbe(3, { observed: 5, eligible: 5 }).actions[1].access, 'barrier-remains');
  assert.equal(afterProbe(4, { observed: 5, eligible: 5 }).status, 'eligible-for-pilot-review');
});
