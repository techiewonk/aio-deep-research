import assert from 'node:assert/strict';
import test from 'node:test';
import {
  prioritize, scoreRubric, classifyMethods, compareProfiles, reliabilityRegister,
  cohortMeasures, applicabilityDossier, maturityMatrix, journalClub,
} from '../../../skills/research-study-appraisal/scripts/check-claim-linked-appraisal-worklist.mjs';

// Local, fictional training records only. Locators name sections of the seeded revision.
const passage = {
  allocation: 'desk-report@1:Methods.1',
  interviews: 'desk-report@1:Methods.2',
  verifyA: 'desk-report@1:Methods.3',
  verifyB: 'desk-report@1:Methods.4',
  blinding: 'desk-report@1:Methods.5',
  sampleA: 'desk-report@1:Methods.6',
  sampleB: 'desk-report@1:Methods.7',
  figure: 'desk-report@1:Figure.1.caption',
};
const excerpts = {
  [passage.allocation]: 'Offices received their ordinary checklists; the allocation procedure is not described further.',
  [passage.interviews]: 'The study included coded interviews about desk workflow.',
  [passage.verifyA]: 'All Flag A outputs were cross-checked against the same archived ledger.',
  [passage.verifyB]: 'Only selected Flag B outputs were checked against supervisor notes.',
  [passage.blinding]: 'Flag B interpretation is described but blinding is not reported.',
  [passage.sampleA]: 'Flag A was assessed on archived files from central offices only; all eligible files there were used.',
  [passage.sampleB]: 'Flag B was assessed on archived files from central offices only.',
  [passage.figure]: 'Figure 1 compares Flag A with Flag B by office; vertical axis is flagged items per 100 reviewed files.',
};

test('priority preserves eligibility and uncertainty independently of visibility', () => {
  const claim = 'desk checklist claim';
  const rows = [
    { id: 'concept', eligibility: 'include', access: 'available', role: 'conceptual', direct: false, validation: 'none', visibility: 900, novelty: 2, reproducibility: 0, locator: 'concept@1:Background.1' },
    { id: 'replication', eligibility: 'include', access: 'available', role: 'replication', direct: true, validation: 'verified-independent', visibility: 2, novelty: 0, reproducibility: 2, locator: 'repeat@1:Results.1' },
    { id: 'eligible-low', eligibility: 'include', access: 'available', role: 'context', direct: false, validation: 'none', visibility: 10, novelty: 0, reproducibility: 0, locator: 'notes@1:Methods.1' },
    { id: 'inaccessible', eligibility: 'pending', access: 'unavailable', role: 'possible-replication', direct: true, novelty: 2, reproducibility: 2, reviseWith: 'Exact methods and results needed to confirm the independent comparison.' },
  ].map(row => ({ claim, ...row }));
  const result = prioritize(claim, rows);
  assert.deepEqual(result.ranked, ['replication', 'concept', 'eligible-low']);
  assert.deepEqual(result.worklist.map(row => [row.id, row.eligibility, row.priority]), [
    ['concept', 'include', 'low'], ['replication', 'include', 'high'],
    ['eligible-low', 'include', 'low'], ['inaccessible', 'pending', 'uncertain'],
  ]);
  assert.match(result.worklist[3].reviseWith, /methods and results/);
  assert.notEqual(result.worklist[0].role, result.worklist[1].role);
  assert.notEqual(result.worklist[0].validation, result.worklist[1].validation);
});

test('evidence rubric retains zero, unknown, N/A, disagreement, and a gate-blocked high score', () => {
  const rating = (score, locator) => ({ state: 'rated', score, locator });
  const draft = (id, track, pairs, gate) => ({
    id, track, presentation: { score: 2, locator: `${id}@1:layout` },
    gates: { leakage: { state: gate, locator: `${id}@1:split`, reason: gate === 'pass' ? 'Separate archive keys' : 'Overlap not checked' } },
    reviewers: pairs.map(([methods, trace, cost], i) => ({ id: `fixture-rater-${i + 1}`, ratings: {
      methods: rating(methods, `${id}@1:methods`), trace: rating(trace, `${id}@1:trace`),
      ...(cost === null ? {} : { cost: cost === 'na' ? { state: 'na', reason: 'No budget required for this revision.', locator: `${id}@1:scope` } : rating(cost, `${id}@1:cost`) }),
    } })),
  });
  const drafts = [
    draft('A', 'pilot', [[2, 0, 'na'], [1, 0, 'na']], 'pass'),
    draft('B', 'pilot', [[0, 2, 'na'], [0, 2, 'na']], 'pass'),
    draft('C', 'pilot', [[0, 2, null], [2, 1, 1]], 'pass'),
    draft('D', 'pilot', [[2, 2, 2], [2, 2, 2]], 'unknown'),
    draft('E', 'proposal', [[2, 2, 'na'], [2, 2, 'na']], 'pass'),
  ];
  const base = scoreRubric(drafts, 'pilot', { methods: 3, trace: 1, cost: 1 }, ['leakage']);
  const alternate = scoreRubric(drafts, 'pilot', { methods: 1, trace: 3, cost: 1 }, ['leakage']);
  assert.deepEqual(base.ranked, ['A', 'B']);
  assert.deepEqual(alternate.ranked, ['B', 'A']);
  const [a, , c, d, e] = base.records;
  assert.equal(a.reviewers[0].rows.trace.score, 0);
  assert.equal(a.reviewers[0].rows.cost.state, 'na');
  assert.deepEqual([a.reviewers[0].rated, a.reviewers[0].applicable, a.reviewers[0].score], [4, 4, 1.5]);
  assert.deepEqual(a.disagreement, [{ key: 'methods', min: 1, max: 2 }]);
  assert.deepEqual(alternate.records[0].disagreement, a.disagreement);
  assert.deepEqual([c.reviewers[0].rated, c.reviewers[0].applicable, c.reviewers[0].rows.cost.state], [4, 5, 'unknown']);
  assert.equal(c.score, null);
  assert.equal(c.disposition, 'incomplete');
  assert.equal(c.reviewers[0].rows.methods.locator, 'C@1:methods');
  assert.deepEqual(c.feedback.map(row => row.kind), ['missing', 'disagreement', 'disagreement', 'weak']);
  assert.equal(d.score, 2);
  assert.ok(d.score > a.score);
  assert.equal(d.disposition, 'gate-blocked');
  assert.deepEqual(d.feedback[0], { kind: 'gate', key: 'leakage' });
  assert.equal(e.disposition, 'other-track');
  assert.equal(e.presentation.score, 2);
});

test('methods beat a trial label; comparison does not overwrite individual bias or applicability', () => {
  const classified = classifyMethods({
    title: 'Desk checklist trial', assignment: { kind: 'routine', detailsReported: false, locator: passage.allocation },
    interviews: { coded: true, locator: passage.interviews },
  });
  assert.deepEqual([classified.primary, classified.secondary, classified.confidence], ['observational', 'qualitative', 'provisional']);
  assert.deepEqual(classified.rubrics, ['observational-methods', 'qualitative-methods']);
  assert.deepEqual(classified.locators.map(locator => excerpts[locator]), [excerpts[passage.allocation], excerpts[passage.interviews]]);
  assert.equal(classified.rejected[0].design, 'randomized');
  assert.match(classified.review, /allocation procedure/);
  assert.equal(classifyMethods({ assignment: { kind: 'routine' } }).primary, 'unresolved');

  const tools = [
    { id: 'A', population: 'central office', populationLocator: passage.sampleA,
      selection: { judgment: 'low', locator: passage.sampleA },
      index: { judgment: 'low', locator: passage.verifyA },
      verification: { method: 'all against ledger', locator: passage.verifyA } },
    { id: 'B', population: 'central office', populationLocator: passage.sampleB,
      selection: { judgment: 'unclear', locator: passage.sampleB },
      index: { judgment: 'unclear', locator: passage.blinding },
      verification: { method: 'subset against notes', locator: passage.verifyB } },
  ];
  const { profiles, comparisons } = compareProfiles(tools, 'all offices');
  assert.deepEqual(profiles[0].bias.selection, { judgment: 'low', locator: passage.sampleA });
  assert.deepEqual(profiles[0].applicability.selection, { finding: 'mismatch', locator: passage.sampleA });
  assert.deepEqual(profiles[1].bias.index, { judgment: 'unclear', locator: passage.blinding });
  assert.deepEqual(profiles[1].applicability.selection, { finding: 'mismatch', locator: passage.sampleB });
  assert.match(excerpts[profiles[1].bias.index.locator], /blinding is not reported/);
  assert.equal(comparisons.length, 1);
  assert.deepEqual(comparisons[0].tools, ['A', 'B']);
  assert.equal(comparisons[0].finding, 'unequal');
  assert.deepEqual(comparisons[0].locators.map(locator => excerpts[locator]), [excerpts[passage.verifyA], excerpts[passage.verifyB]]);
  const unknown = compareProfiles([tools[0], { ...tools[1], verification: {} }], 'all offices');
  assert.equal(unknown.comparisons[0].finding, 'unknown');
});

test('exact recurrence does not resolve observed bias or missing methods', () => {
  const [biased, unclear] = reliabilityRegister([
    { claim: 'shorter queue', result: 'r1', rerun: 'exact', limits: [
      { kind: 'observed-bias', domain: 'selection', locator: 'queue@1:Methods.1', direction: 'up', directionLocator: 'queue@1:Appendix.1' },
      { kind: 'observed-bias', domain: 'recording', locator: 'queue@1:Methods.2', direction: 'down', directionLocator: 'queue@1:Appendix.2' },
      { kind: 'observed-bias', domain: 'timing', locator: 'queue@1:Methods.3', direction: 'down', need: 'Paired timing audit for direction.' },
    ] },
    { claim: 'shorter queue', result: 'r2', rerun: 'not-run', limits: [{ kind: 'missing-reporting', domain: 'assignment', need: 'Obtain assignment protocol.' }] },
  ]);
  assert.equal(biased.rerun, 'exact');
  assert.equal(biased.disposition, 'observed-bias');
  assert.deepEqual(biased.limits.map(row => row.direction), ['up', 'down', 'unknown']);
  assert.match(biased.confidenceRationale, /selection, recording, timing/);
  assert.equal(Object.hasOwn(biased, 'netBias'), false);
  assert.equal(unclear.disposition, 'unclear-methods');
  assert.match(unclear.limits[0].need, /assignment protocol/);
});

test('denominators, applicability and maturity remain separate', () => {
  const measures = cohortMeasures({
    incident: { events: 12, participantYears: 600, population: 'at-risk registrations', period: 'training year' },
    prevalence: { cases: 20, examined: 400, population: 'all checked registrations', period: 'end of training year' },
    followUpComplete: false, eligibleAtStart: 400, crude: { value: 2, locator: 'desk-register@1:Table.1' },
    plannedStrata: [{ stratum: 'central', value: 1, locator: 'desk-register@1:Table.2' }, { stratum: 'branch', value: 3, locator: 'desk-register@1:Table.3' }],
  });
  assert.deepEqual([measures.incidence.events, measures.incidence.participantYears, measures.incidence.value, measures.incidence.unit], [12, 600, 2, 'events per 100 participant-years']);
  assert.deepEqual([measures.prevalence.cases, measures.prevalence.examined, measures.prevalence.value, measures.prevalence.unit], [20, 400, 5, '% examined at snapshot']);
  assert.equal(measures.cumulativeRisk.state, 'withheld');
  assert.equal(Object.hasOwn(measures.cumulativeRisk, 'value'), false);
  assert.deepEqual(measures.estimates.map(row => [row.kind, row.value]), [['crude', 2], ['prespecified-stratum', 1], ['prespecified-stratum', 3]]);

  const dossier = applicabilityDossier({
    target: { population: 'all offices', locator: 'charter@1:Scope.1' },
    usualPractice: { locator: 'desk-guidance@1:Rules.1' },
    frequency: { locator: 'desk-register@1:Table.1' },
    trial: { population: 'central office', locator: 'pilot@1:Methods.1' },
    precedent: { state: 'not-supplied', reviewLocator: 'oversight-worklist@1:Gap.1' },
  });
  assert.equal(new Set(Object.values(dossier.records).map(row => row.locator ?? row.reviewLocator)).size, 5);
  assert.equal(dossier.trialApplicability, 'mismatch');
  assert.equal(dossier.precedentStatus, 'missing-scope-matched-precedent');
  assert.equal(dossier.approval, 'not-assessed');
  assert.match(dossier.next, /scope-matched oversight determination/);

  const maturity = maturityMatrix([
    { id: 'queue marker discovery', locator: 'queue-marker@1:Results.1', registry: 'listed' },
    { id: 'queue marker internal check', locator: 'queue-marker@2:Results.1', internalValidation: true, registry: 'not-listed' },
    { id: 'queue marker independent repeat', locator: 'independent-office@1:Results.1', independentReplication: true, registry: 'status-unknown' },
  ]);
  assert.deepEqual(maturity.map(row => row.stage), ['discovery', 'internal-validation', 'independent-replication']);
  assert.deepEqual(maturity.map(row => row.registry), ['listed', 'not-listed', 'status-unknown']);
  assert.ok(maturity.every(row => row.establishedUse === 'withheld'));
});

test('20-minute reading brief preserves a sourced figure and an open plot reading', () => {
  const brief = journalClub({
    context: 'Which desk flag finds more records for follow-up?', methods: { locator: passage.allocation },
    figure: { locator: passage.figure, axes: ['office', 'flagged items per 100 reviewed files'], comparison: 'Flag A versus Flag B', point: { readable: false, value: 99 } },
    limitation: { issue: 'uneven verification', locator: passage.verifyB },
  });
  assert.equal(brief.sections.reduce((n, [, minutes]) => n + minutes, 0), 20);
  assert.match(excerpts[brief.walkthrough.locator], /per 100 reviewed files/);
  assert.deepEqual(brief.walkthrough.axes, ['office', 'flagged items per 100 reviewed files']);
  assert.equal(brief.walkthrough.comparison, 'Flag A versus Flag B');
  assert.equal(brief.prompts.length, 2);
  assert.notEqual(brief.prompts[0].question, brief.prompts[1].question);
  assert.ok(brief.prompts.every(prompt => prompt.locator === passage.verifyB && prompt.question.includes('uneven verification')));
  assert.deepEqual(brief.walkthrough.point, { state: 'open', need: 'Readable revised plot or exact source table cell.' });
});
