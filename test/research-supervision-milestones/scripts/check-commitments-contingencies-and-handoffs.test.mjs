import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareSupervisorFit, reviewCommitments, reviewContingencies, reviewMethods, reviewPortfolioWeeks, reviewSourceHandoff,
} from '../../../skills/research-supervision-milestones/scripts/check-commitments-contingencies-and-handoffs.mjs';

const asOf = '2034-06-21';
const byId = (rows, id) => rows.find(row => row.id === id);
const observed = (metric, value, date = '2034-06-19') => ({ metric, value, date, evidence: `fictional-${metric}-r1` });
const rule = (metric, operator, threshold) => ({ metric, operator, threshold });
const measure = (metric, unit, operator, baseline, threshold, value) => ({
  ...rule(metric, operator, threshold), unit, baseline, declaredOn: '2034-06-01', observation: observed(metric, value),
});
const hypothesis = (metric, prediction, observationMethod) => ({
  metric, prediction, observationMethod, reviewOn: asOf,
});

test('separate delivered work, guarded outcomes, objective conflicts and hypothesis readiness', () => {
  const complete = receipt => ({ status: 'complete', receipt });
  const scope = { owner: 'Fictional methods lead', objectiveId: 'reproduce' };
  const screening = { ...scope, id: 'screening', task: 'Introduce a screening queue', rationale: 'Reduce review lag',
    delivery: complete('queue-r2'), primary: measure('throughput', 'records/day', '>=', 85, 110, 120),
    guardrail: measure('false-exclusion', 'percent of audited records', '<=', 1, 2, 3),
    hypothesis: hypothesis('throughput', 'Daily screening throughput reaches 110', 'Count reviewed records per day during the pilot') };
  const dashboard = { ...scope, id: 'dashboard', task: 'Add a dashboard', rationale: ' add a dashboard. ',
    delivery: { status: 'pending', receipt: null } };
  const sample = { scope: 'same confirmatory analysis', metric: 'sample-size', unit: 'records', value: 45 };
  const input = { asOf, objectives: [{ id: 'reproduce', mission: 'Make study results reproducible',
    outcome: 'Independent teams can rerun the study' }], workstreams: [
    { ...scope, id: 'harmonize', task: 'Publish a harmonized dataset', rationale: 'Enable reuse by more teams',
      delivery: complete('harmonized-r4'), primary: measure('reuse', 'percent of eligible teams', '>=', 25, 40, 25),
      hypothesis: hypothesis('reuse', 'At least 40 percent of eligible teams reuse it', 'Count distinct teams with a validated reuse record') },
    screening,
    { ...scope, id: 'orph', objectiveId: null, task: 'Format a sample sheet', delivery: complete('sample-sheet-r1'),
      primary: measure('reuse', 'percent', '>=', 25, 40, 45) },
    { ...scope, id: 'design-a', task: 'Propose a sample size', delivery: complete('size-proposal-a'), exactTarget: sample },
    { ...scope, id: 'design-b', task: 'Propose another sample size', delivery: complete('size-proposal-b'),
      exactTarget: { ...sample, value: 65 } },
    { ...scope, id: 'pilot-size', task: 'Propose pilot size', delivery: complete('size-proposal-pilot'),
      exactTarget: { ...sample, scope: 'different pilot', value: 12 } },
    dashboard,
  ] };
  const { rows, conflicts } = reviewCommitments(input);
  const dataset = byId(rows, 'harmonize');
  assert.deepEqual(dataset.delivery, complete('harmonized-r4'));
  assert.equal(dataset.primary.observation.value, dataset.primary.baseline);
  assert.equal(dataset.primary.delta, 0);
  assert.equal(dataset.outcome, 'unmet');
  const queue = byId(rows, 'screening');
  assert.deepEqual(queue.delivery, complete('queue-r2'));
  assert.deepEqual([queue.primary.baseline, queue.primary.threshold, queue.primary.delta, queue.primary.status], [85, 110, 35, 'met']);
  assert.deepEqual([queue.guardrail.baseline, queue.guardrail.threshold, queue.guardrail.delta, queue.guardrail.status], [1, 2, 2, 'unmet']);
  assert.equal(queue.outcome, 'unmet');
  assert.equal(queue.mission, 'Make study results reproducible');
  assert.equal(queue.objectiveOutcome, 'Independent teams can rerun the study');
  assert.equal(byId(rows, 'orph').delivery.status, 'complete');
  assert.equal(byId(rows, 'orph').primary.status, 'met');
  assert.equal(byId(rows, 'orph').outcome, 'unlinked');
  assert.ok(byId(rows, 'orph').reasons.includes('orphan-workstream'));
  assert.deepEqual(conflicts, [{ objectiveId: 'reproduce', scope: sample.scope, metric: sample.metric, unit: sample.unit,
    proposals: [{ id: 'design-a', value: 45 }, { id: 'design-b', value: 65 }] }]);
  assert.equal(byId(rows, 'design-a').outcome, 'unmeasured');
  assert.equal(byId(rows, 'dashboard').readiness, 'unready');
  assert.deepEqual(byId(rows, 'dashboard').reasons, ['missing-independent-rationale', 'missing-testable-review-hypothesis']);
  const dashboardReady = { ...dashboard, rationale: 'Make missing provenance easier to find',
    hypothesis: hypothesis('time', 'Median time to locate provenance drops to four minutes', 'Time the fixture lookup task'),
    primary: { ...measure('time', 'minutes', '<=', 7, 4, 0), observation: null } };
  const amended = reviewCommitments({ ...input, workstreams: [dashboardReady,
    { ...screening, guardrail: { ...screening.guardrail, observation: observed('false-exclusion', 2) } },
  ] }).rows;
  assert.equal(byId(amended, 'dashboard').readiness, 'ready');
  assert.equal(byId(amended, 'dashboard').outcome, 'unmeasured');
  assert.equal(byId(amended, 'screening').outcome, 'met');
  const unmeasured = reviewCommitments({ ...input, workstreams: [
    { ...screening, guardrail: { ...screening.guardrail, observation: null } },
  ] });
  assert.equal(unmeasured.rows[0].outcome, 'unmeasured');
});

test('correlate contingency branches and trigger a capacity review at confirmed signups, not forecast demand', () => {
  const branch = (id, dependencyId, state, owner, actionId, trigger, closure, consequence) => ({
    id, dependencyId, state, evidence: `${id}-note-r1`, owner, actionId, trigger, closure, consequence,
    respondWithinDays: 2, reviewOn: '2034-06-24',
  });
  const vendor = branch('vendor-delay', 'toy-vendor', 'unresolved', 'Fixture steward', 'switch',
    rule('delivery-delay-days', '>=', 4), rule('validated-batches', '>=', 1), 'Both milestones may slip');
  const recruitment = branch('slow-recruitment', null, 'suspected', 'Roster lead', 'resequence',
    rule('enrollment-lag-days', '>=', 7), rule('roster-ready', '=', 1), 'The planned session may move');
  const access = branch('changed-access', 'toy-access', 'unresolved', 'Access lead', 'resequence',
    rule('authorized-coverage', '<', 0.8), rule('authorized-coverage', '>=', 0.8), 'Validation inputs may be limited');
  const consent = branch('consent-blocker', null, 'confirmed', 'Consent lead', 'hold',
    rule('missing-consent-forms', '>', 0), rule('missing-consent-forms', '=', 0), 'The session is held');
  const input = { asOf, dependencies: [{ id: 'toy-vendor' }, { id: 'toy-access' }],
    milestones: [{ id: 'quality-audit', dependencies: ['toy-vendor'] },
      { id: 'format-freeze', dependencies: ['toy-vendor', 'toy-access'] }],
    actions: [{ id: 'switch', action: 'Prepare an alternate fictional delivery', owner: 'Logistics lead' },
      { id: 'resequence', action: 'Rehearse with fictional records while prerequisites remain unresolved', owner: 'Methods lead' },
      { id: 'hold', action: 'Escalate the hold to the protocol owner', owner: 'Protocol lead' }],
    branches: [vendor, recruitment, consent, { ...access, probability: 0.9 }],
    observations: [observed('delivery-delay-days', 5, '2034-06-18'), observed('enrollment-lag-days', 7),
      observed('missing-consent-forms', 1), observed('authorized-coverage', 0.6)],
    enrollment: { low: 20, high: 60, seats: 40, reviewAt: 35, owner: 'Capacity steward',
      tally: { ...observed('signups', 35), confirmed: false } },
  };
  const current = reviewContingencies(input);
  const { register, sharedActions, capacity } = current;
  assert.deepEqual(register.filter(row => row.dependencyId === 'toy-vendor').map(row => row.affectedMilestones),
    [['quality-audit', 'format-freeze']]);
  const delayed = byId(register, 'vendor-delay');
  assert.equal(delayed.trigger.status, 'met');
  assert.deepEqual(delayed.escalation, { actionId: 'switch', action: input.actions[0].action, owner: 'Logistics lead',
    respondWithinDays: 2, due: '2034-06-20' });
  assert.equal(delayed.closure.status, 'unmeasured');
  const risks = [recruitment, consent, access].map(branch => byId(register, branch.id));
  assert.deepEqual(risks.map(row => row.state), ['suspected', 'confirmed', 'unresolved']);
  for (const [i, original] of [recruitment, consent, access].entries()) {
    const { trigger, closure, escalation, owner, evidence, reviewOn } = risks[i];
    assert.equal(trigger.metric, original.trigger.metric);
    assert.equal(trigger.threshold, original.trigger.threshold);
    assert.equal(trigger.status, 'met');
    assert.equal(closure.metric, original.closure.metric);
    assert.notEqual(closure.status, 'met');
    assert.equal(owner, original.owner);
    assert.equal(evidence, original.evidence);
    assert.equal(reviewOn, original.reviewOn);
    assert.equal(escalation.due, asOf);
    assert.ok(escalation.owner);
  }
  assert.equal('probability' in risks[2], false);
  assert.deepEqual(sharedActions, [{ ...input.actions[1], branches: ['slow-recruitment', 'changed-access'] }]);
  assert.deepEqual(capacity, { low: 20, high: 60, seats: 40, realizedDemand: null, reviewAt: 35,
    owner: 'Capacity steward', tally: null, status: 'awaiting-confirmed-count' });
  const withSignups = value => reviewContingencies({ ...input, enrollment: { ...input.enrollment,
    tally: { ...observed('signups', value), confirmed: true } } }).capacity;
  assert.equal(withSignups(34).status, 'below-trigger');
  assert.deepEqual(withSignups(35), { ...capacity, tally: observed('signups', 35), status: 'review-due' });
  assert.throws(() => reviewContingencies({ ...input, branches: [...input.branches, { ...vendor, id: 'duplicate-vendor' }] }),
    /one branch per dependency/);
});

test('recall cannot substitute for fresh leakage or sampling transfer', () => {
  const learner = 'Fictional trainee Indigo';
  const dates = { asOf, recheckOn: '2034-06-28' };
  const attempt = (exercise, result, date, extra = {}) => ({ exercise, result, date, evidence: `${exercise}-r1`, ...extra });
  const cases = [
    { module: 'held-out-analysis', recall: 'recite-leakage', transfer: 'new-site-split', misconception: 'Split rows rather than sites' },
    { module: 'sampling-review', recall: 'recite-sampling', transfer: 'new-stratum-exercise', misconception: 'Ignored a stratum' },
  ];
  for (const scenario of cases) {
    const input = { ...dates, learner, module: scenario.module, knownExercises: ['practice-set'],
      recall: attempt(scenario.recall, 'pass', '2034-06-12'),
      transfer: attempt(scenario.transfer, 'fail', '2034-06-19', { misconception: scenario.misconception }) };
    const result = reviewMethods(input);
    assert.equal(result.recall.result, 'pass');
    assert.equal(result.transfer.fresh, true);
    assert.equal(result.transfer.result, 'fail');
    assert.equal(result.transfer.misconception, scenario.misconception);
    assert.equal(result.mastery, 'not-demonstrated');
    assert.equal(result.module, scenario.module);
    assert.equal(result.moduleStatus, 'blocked');
    assert.deepEqual(result.recheck, { date: dates.recheckOn, kind: 'fresh-transfer', status: 'proposed' });
    assert.equal(reviewMethods({ ...input, transfer: attempt('practice-set', 'pass', '2034-06-19') }).moduleStatus, 'blocked');
    const pass = reviewMethods({ ...input, transfer: attempt('another-fresh-set', 'pass', '2034-06-19') });
    assert.equal(pass.mastery, 'demonstrated');
    assert.equal(pass.moduleStatus, 'eligible');
    assert.equal(pass.recheck, null);
  }
});

test('portfolio distinguishes repeated sightings from unknown weeks and retains pending follow-up', () => {
  const inventory = [{ id: 'atlas', items: ['index', 'annotation', 'layout'] }];
  const fixed = (id, checkpoint, fields) => ({ id, checkpoint, owner: `${id}-steward`, due: null, ...fields });
  const blocked = fixed('annotation', 'annotation-r1', { state: 'blocked',
    blocker: { id: 'glossary-needed', owner: 'Fictional curator', since: '2034-06-06' } });
  const unreadable = fixed('annotation', null, { state: 'blocked', blocker: blocked.blocker,
    followUp: { owner: 'Fictional curator', date: '2034-06-24' } });
  const week = (asOf, item) => ({ asOf, initiatives: [{ id: 'atlas', revision: `atlas-${asOf}`,
    escalationOwner: 'Fictional library lead', wipLimit: 2, items: [
      fixed('index', 'index-r1', { state: 'complete' }), item, fixed('layout', 'layout-r1', { state: 'queued' }),
    ] }] });
  const input = { inventory, weeks: [week('2034-06-07', blocked), week('2034-06-14', blocked), week(asOf, unreadable)] };
  const result = reviewPortfolioWeeks(input);
  const [current] = result.snapshots.at(-1).initiatives;
  assert.deepEqual(current.reviewed.map(row => row.id), ['index', 'layout']);
  const pending = { id: 'annotation', owner: 'annotation-steward', due: null, followUp: unreadable.followUp };
  assert.deepEqual(current.notReviewed, [pending]);
  assert.deepEqual(current.progress, { complete: 1, total: 3, ratio: 1 / 3 });
  assert.deepEqual(result.pendingFollowUps, [{ initiative: 'atlas', ...pending }]);
  assert.deepEqual(result.unknownCoverage, [{ asOf, initiative: 'atlas', item: 'annotation' }]);
  assert.deepEqual(result.repeatedBlockers, [{ initiative: 'atlas', item: 'annotation', blocker: 'glossary-needed',
    observedWeeks: ['2034-06-07', '2034-06-14'] }]);
  assert.deepEqual(result.snapshots.at(-1).blockers, []);
});

test('source decision holds validation pending access and reopens on a measured coverage miss', () => {
  const input = { asOf, decision: { id: 'source-choice-r1', source: 'Fictional Atlas', evidence: 'choice-note-r2', date: '2034-06-01' },
    access: { owner: 'Archive steward', receipt: null },
    validation: { owner: 'Coverage reviewer', threshold: rule('coverage', '>=', 0.85), observation: observed('coverage', 0.8) },
  };
  const held = reviewSourceHandoff(input);
  assert.deepEqual(held.access, { owner: 'Archive steward', status: 'pending', receipt: null });
  assert.deepEqual(held.validation, { owner: 'Coverage reviewer', requires: 'access', threshold: input.validation.threshold,
    observation: null, coverage: 'unmeasured', status: 'blocked' });
  assert.deepEqual(held.decision, { ...input.decision, status: 'held' });
  const accessible = { ...input, access: { ...input.access, receipt: { evidence: 'access-r2', date: '2034-06-16' } } };
  assert.equal(reviewSourceHandoff({ ...accessible, validation: { ...input.validation, observation: null } }).validation.status, 'ready');
  const reopened = reviewSourceHandoff(accessible);
  assert.equal(reopened.access.status, 'complete');
  assert.equal(reopened.validation.status, 'evaluated');
  assert.equal(reopened.validation.coverage, 'unmet');
  assert.deepEqual(reopened.decision, { ...input.decision, status: 'reopen' });
  const atThreshold = reviewSourceHandoff({ ...accessible, validation: { ...input.validation, observation: observed('coverage', 0.85) } });
  assert.equal(atThreshold.validation.coverage, 'met');
  assert.equal(atThreshold.decision.status, 'held');
  assert.throws(() => reviewSourceHandoff({ ...accessible, validation: { ...input.validation,
    observation: observed('coverage', 0.8, '2034-06-14') } }), /post-access coverage/);
});

test('supervisor fit separates topic evidence, dated official availability, capacity and unsent text', () => {
  const official = (ref, status) => ({ sourceKind: 'official-program', status, ref, date: '2034-06-01' });
  const pub = (ref, topics) => ({ ref, topics, date: '2034-05-11' });
  const first = { id: 'fictional-aster', name: 'Aster Lantern', publications: [pub('paper-aster-r1', ['catalogs', 'replication'])],
    availability: official('program-aster-r2', 'accepting-inquiries'), capacity: null };
  const second = { id: 'fictional-celadon', name: 'Celadon Spindle', publications: [pub('paper-celadon-r2', ['catalogs', 'indexing'])],
    availability: official('program-celadon-r4', 'not-accepting-inquiries'), capacity: null };
  const input = { asOf, topics: ['catalogs', 'replication'], candidates: [first, second] };
  const result = compareSupervisorFit({ ...input, draftFor: first.id });
  assert.deepEqual(result.candidates.map(row => row.fit), [
    { matchedTopics: ['catalogs', 'replication'], totalRequested: 2,
      evidence: [{ ref: 'paper-aster-r1', date: '2034-05-11', matchedTopics: ['catalogs', 'replication'] }] },
    { matchedTopics: ['catalogs'], totalRequested: 2,
      evidence: [{ ref: 'paper-celadon-r2', date: '2034-05-11', matchedTopics: ['catalogs'] }] },
  ]);
  assert.deepEqual(result.candidates.map(row => row.availability), [first.availability, second.availability]);
  assert.deepEqual(result.candidates.map(row => row.capacity), [{ status: 'unknown' }, { status: 'unknown' }]);
  assert.deepEqual(result.draft, { candidate: first.id, state: 'local-unsent-draft', subject: 'Research supervision inquiry',
    body: 'Hello Aster Lantern, I am exploring catalogs, replication and would like to ask about possible supervision and current capacity.' });
  assert.equal(compareSupervisorFit(input).draft, null);
  assert.throws(() => compareSupervisorFit({ ...input, draftFor: second.id }), /draft candidate/);
});
