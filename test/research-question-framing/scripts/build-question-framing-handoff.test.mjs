import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planQuestionFraming } from '../../../skills/research-question-framing/scripts/build-question-framing-handoff.mjs';

const population = 'first-shift volunteers at the toy map library';
const draft = `How does the tile tray boost engagement/legibility among ${population}?`;
const originalWording = `Why is engagement with the first-shift tile survey low among ${population}?`;
const records = {
  confirm: `At turn 3 the lead confirmed ${population}; no repeat shifts, and test a paper layout cue.`,
  cue: 'In an indoor exercise the paper layout cue reduced blank legend cells compared with a text list.',
  timing: 'The indoor timing exercise compared immediate and end-of-round tips and counted blank legend cells. No outdoor tables were tested.',
  rows: 'All permitted first-shift tray logs list required legend cells and whether they are filled; one log per volunteer during shift one, no repeat shifts.',
  missing: 'No records without the tray are supplied. Access to the untreated storage box has not been confirmed.',
  stakes: 'The mock committee will allocate limited staff time based on whether first-shift volunteers leave legend cells empty. No names may be transcribed.',
  notes: 'Two first-shift tray users described where they expected to find the next tile. The debrief used unlabeled excerpts from a single indoor table.',
  draft,
  desk: 'I match deposits to receipts before morning setup using the sorter’s list. A public portal would help me confirm whether each tile arrived.',
  maker: 'I need to correct my own tile before it goes on the wall this afternoon. The sorter can post fixes, but showing my draft this morning would expose my notes.',
  sorter: 'I decide what goes on the wall. I need resolved entries before every opening. The latest round added window drop-offs; hiding every receipt status led to four desk questions per shift.',
  rule: 'Try anonymous status plus private fixes. At one exposed name, use private status temporarily. At three unresolved questions per shift, add anonymous cues. At one window ticket outside the queue, reopen the stopping decision.',
  initial: originalWording,
  form: 'The first-shift survey logs opens and skipped items but not motivation. One item uses an undefined word.',
  lab: 'Every participant saw the same screen cue; it helped them notice a missed step.',
  field: 'Field invitations arrive through different channels; delivery is not logged.',
  reviews: 'Reviewer A suspects wording ambiguity; B suspects failed invitation delivery. Neither reports a distinguishing observation.',
};
const sources = Object.entries(records).map(([id, excerpt]) => ({ id, excerpt, revision: 'toy-v1', locator: `§${id}` }));
const direct = (value, source) => ({ status: 'direct', value, source });
const inferred = (value, source, bridge) => ({ status: 'inference', value, source, bridge });
const unknown = (reason, source) => ({ status: 'unknown', reason, source });
const probe = (revision, mechanism, details = {}) => ({ revision, mechanism,
  contrast: 'Tip timing × table location', controls: 'Same cards and slot counts', measure: 'Blank legend cells per tile',
  rival: 'Outdoor distractions cancel the effect', expected: 'Immediate tips lower blanks indoors and outdoors',
  rivalExpected: 'Immediate tips lower blanks indoors only', ruleOut: 'Drop field transfer if indoor benefit recurs but outdoor benefit misses one cell',
  inconclusive: 'Hold and check count precision if the indoor contrast is unresolved', ...details });

function input() {
  const scope = `${population}; no repeat shifts`;
  const previous = { revision: 'r1', scope, mechanism: 'layout cue' };
  const current = { revision: 'r2', scope, mechanism: 'feedback timing' };
  const citedPopulation = direct(population, 'rows');
  const criteria = { contribution: direct('baseline omissions for staffing decision', 'stakes'),
    policyStakes: direct('committee allocation', 'stakes'), dataAccess: direct('permitted tray logs', 'rows'),
    scopeLimits: direct('no names; first shift only', 'stakes') };
  const common = { criteria, reopen: 'When the missing evidence is documented', schemaWhy: 'Matches this claim type' };
  const role = (id, source, task, outcome, legitimacy, urgency, dependency, power, request) => ({ id,
    task: direct(task, source), outcome: direct(outcome, source), request: request && direct(request, source),
    dimensions: { power, legitimacy: direct(legitimacy, source), urgency: direct(urgency, source), dependency } });
  const warning = (metric, atLeast, action) => ({ metric, atLeast, action, source: 'rule' });
  return { sources, brief: {
    previous, current, confirmation: { ...previous, by: 'toy lead', turn: '3', source: 'confirm' },
    assessments: [{ ...previous, overlap: 'cue comparison and blank-cell measure', limit: 'indoors only',
      rejectionRisk: 'the guidance contrast already exists indoors', source: 'cue' }],
    comparison: direct('Indoor tip timing comparison', 'timing'),
    transfer: inferred('Tips work outdoors', 'timing', 'Assumes distractions do not moderate timing'),
    search: { status: 'failed', reason: 'Toy catalog unavailable' }, probe: probe('r1', 'layout cue'),
  }, objective: {
    id: 'map-review', unit: 'paired reviewers of toy legend tiles',
    desired: [{ id: 'minutes', dimension: 'speed', measure: 'median disputed-batch minutes', direction: 'decrease' },
      { id: 'rate', dimension: 'throughput', measure: 'tiles completed per staffed hour', direction: 'increase' }],
    agreement: { id: 'agreement', measure: 'first-pass match proportion', floor: 0.92, noDegradation: true },
    features: [{ id: 'auto-sort', links: [{ check: 'minutes', why: 'may reduce hand sorting time' }] },
      { id: 'sparkles', links: [{ check: 'appearance', why: 'adds color' }] }],
  }, options: {
    aim: 'Inform whether to allocate staff time to the tray',
    options: [
      { ...common, id: 'effect', kind: 'causal', question: `Does the tray increase legend completion among ${population}?`,
        schemaWhy: 'The staffing question asks about the effect of exposure', design: 'Compare otherwise comparable exposed and untreated shifts',
        reopen: 'Find a permitted untreated cohort and document comparability', criteria: { ...criteria,
          contribution: direct('potential change in completion from adoption', 'stakes'), dataAccess: unknown('Untreated records inaccessible now', 'missing') },
        slots: { population: citedPopulation, exposure: direct('tray users', 'rows'), timing: direct('first shift', 'rows'),
          outcome: direct('filled required cells', 'rows'), comparator: unknown('No observable untreated group', 'missing'),
          identification: unknown('No basis to compare assignment', 'missing') } },
      { ...common, id: 'distribution', kind: 'descriptive', question: `What fraction of legend cells are filled among ${population} using the tray?`,
        schemaWhy: 'This asks for a distribution, not a counterfactual', design: 'Summarize filled-to-required ratios per first-shift log',
        slots: { population: citedPopulation, measure: direct('filled legend cells', 'rows'), denominator: direct('required cells per log', 'rows'),
          coverage: direct('permitted tray logs only', 'rows'), window: direct('first shift only', 'rows') } },
      { ...common, id: 'experience', kind: 'interpretive', question: `How do ${population} describe finding the next tile?`,
        schemaWhy: 'The question concerns accounts, not an exposure contrast', design: 'Code two excerpts for expected tile locations and contrary accounts',
        criteria: { ...criteria, contribution: inferred('Could explain where users look', 'notes', 'Their expectation may guide tray layout') },
        slots: { population: citedPopulation, phenomenon: direct('finding the next tile', 'notes'), context: direct('indoor table', 'notes'),
          accounts: direct('two debrief excerpts', 'notes'), interpretation: direct('accounts of expected locations in supplied excerpts', 'notes') } },
      { ...common, id: 'engagement', kind: 'exploratory', question: `Which signals mark sustained engagement among ${population}?`,
        design: 'Define a signal and obtain observations beyond the first shift', slots: { population: citedPopulation,
          signal: inferred('repeat participation', 'rows', 'A return might reflect engagement'), measure: unknown('No repeat-shift measure', 'rows') } },
    ], wording: { question: draft, population, source: 'draft', edits: [
      { phrase: 'How does the tile tray boost', criterion: 'claim strength', reason: 'boost presupposes an effect', replacement: 'What is the recorded' },
      { phrase: 'engagement/legibility', criterion: 'construct clarity', reason: 'motivation and readability are distinct and neither is measured', replacement: 'legend-cell completion rate with the tile tray' },
    ] },
  }, stakeholders: {
    roles: [role('desk', 'desk', 'match deposits to receipts', 'confirm arrival before setup', 'answers receipt questions', 'morning setup',
      direct('sorter’s receipt list', 'desk'), unknown('No enforcement authority recorded'), 'public portal'),
    role('maker', 'maker', 'correct a tile', 'fix draft privately', 'draft author', 'afternoon wall opening; immediate disclosure risk',
      direct('sorter posts fixes', 'maker'), unknown('No enforcement authority recorded')),
    role('sorter', 'sorter', 'reconcile deposits', 'have resolved entries before each opening', 'responsible for wall display', 'each opening',
      direct('resolved entries', 'sorter'), direct('decides what goes on wall', 'sorter'))],
    conflicts: [{ dimension: 'urgency of disclosure', positions: [
      { role: 'desk', ...direct('public receipt status needed before morning setup', 'desk') },
      { role: 'maker', ...direct('hide drafts this morning', 'maker') },
    ] }], dynamics: {
      boundary: { state: 'changing', ...direct('Window drop-offs added', 'sorter') },
      displayAuthority: { state: 'stable', ...direct('Sorter decides what goes on the wall', 'sorter') },
      queueCoverage: { state: 'unknown', ...unknown('No count of excluded window tickets yet', 'rule') },
      feedback: { state: 'changing', ...direct('Hiding statuses led to four desk questions per shift', 'sorter') },
    }, poles: [{ id: 'transparency', benefit: direct('confirms arrivals', 'desk'), harm: direct('exposes drafts', 'maker'),
      warning: warning('exposedNames', 1, 'use private status temporarily') },
    { id: 'confidentiality', benefit: direct('protects draft notes', 'maker'), harm: direct('obscures receipt status', 'sorter'),
      warning: warning('questionsPerShift', 3, 'add anonymous cues') }],
    revisit: warning('excludedWindowTickets', 1, 'reopen stopping decision'), observed: { exposedNames: 1, questionsPerShift: 2 },
  }, reframing: {
    original: { revision: 'survey-1', wording: originalWording, population, construct: 'latent engagement', source: 'initial' },
    alternatives: [{ id: 'wording', population, wording: `How often is the unclear item skipped by survey openers among ${population}?`,
      construct: 'skips per opener', changedAssumption: 'Use observed skips instead of latent engagement',
      observationBoundary: 'first-shift survey openers only', scopeEffect: 'Cannot describe non-openers or motivation',
      mechanism: 'attention cue and wording clarity', premises: [
        { role: 'ambiguity premise', ...direct('One item uses an undefined word', 'form') },
        { role: 'attention premise', ...direct('Visible cue helped participants notice a missed step', 'lab') },
      ], unsupportedBridge: 'No evidence the cue and clarification interact on library surveys',
      probe: probe('wording', 'attention cue and wording clarity', { contrast: 'Clear wording × on-form cue; track opens separately',
        measure: 'Opens and conditional item skips', controls: 'Fixed invitation channel and form length', rival: 'Invitation reach alone',
        expected: 'Lower conditional skips especially for clear wording with a cue', rivalExpected: 'More opens but no difference in conditional skips',
        ruleOut: 'Drop composite account if cue benefit does not differ by wording and only opens shift', inconclusive: 'Keep bridge unresolved if contrasts are too imprecise' }),
    }, { id: 'recruitment', population, wording: `Do delivered invitations get opened by ${population}?`, construct: 'opens per invited volunteer',
      changedAssumption: 'Delivery must be observed rather than assumed', observationBoundary: 'all invitees in first shift',
      scopeEffect: 'Measures reach, not comprehension among openers', mechanism: 'cue attracts attention to a missed step',
      borrowed: true, violatedAssumption: 'Uniform lab cue exposure is not assured by variable invitation delivery',
      unsupportedBridge: 'Noticing an on-screen cue does not show that recipients open an invitation', premises: [
        { role: 'borrowed cue effect', ...direct('Cue helped participants notice a missed step', 'lab') },
        { role: 'field limitation', ...direct('Delivery differs by channel and is not logged', 'field') },
      ],
    }], disagreement: [direct('Reviewer A suspects wording ambiguity', 'reviews'), direct('Reviewer B suspects failed invitation delivery', 'reviews')],
  } };
}

test('revised frame needs refreshed work and a current probe without inferring novelty from failed search', () => {
  const record = input();
  let { brief } = planQuestionFraming(record);
  assert.equal(brief.mechanismChanged, true);
  assert.equal(brief.scopeChanged, false);
  assert.equal(brief.confirmation.status, 'prior-only');
  assert.equal(brief.confirmation.turn, '3');
  assert.equal(brief.history[0].status, 'stale-for-current');
  assert.deepEqual(brief.closestWork, []);
  assert.equal(brief.nextProbe, null);
  assert.deepEqual(brief.pending, ['confirm-current-frame', 'refresh-closest-work', 'specify-discriminating-probe']);
  assert.equal(brief.novelty, 'not-established');
  record.brief.assessments.push({ ...record.brief.current, overlap: 'same timing and measure', limit: 'no outdoor tables',
    rejectionRisk: 'prior indoor timing comparison', source: 'timing' });
  record.brief.probe = probe('r2', 'feedback timing');
  ({ brief } = planQuestionFraming(record));
  assert.equal(brief.closestWork[0].citation.locator, '§timing');
  assert.deepEqual(brief.pending, ['confirm-current-frame', 'observe-probe-result']);
  assert.equal(brief.comparison.status, 'direct');
  assert.equal(brief.transfer.status, 'inference');
  assert.equal(brief.transferReadiness, 'provisional');
  assert.equal(brief.nextProbe.status, 'proposed-only');
  assert.equal(brief.nextProbe.ruleOut, record.brief.probe.ruleOut);
  assert.notEqual(brief.nextProbe.expected, brief.nextProbe.rivalExpected);
  assert.equal(brief.novelty, 'not-established');
});

test('method-free objective ties together speed, throughput and a fixed agreement guardrail', () => {
  const record = input();
  const { objective } = planQuestionFraming(record);
  assert.deepEqual(objective.checks.map(({ parent, dimension, direction, floor }) => [parent, dimension, direction ?? floor]), [
    ['map-review', 'speed', 'decrease'], ['map-review', 'throughput', 'increase'], ['map-review', 'agreement', 0.92],
  ]);
  assert.deepEqual(objective.requiresAll, ['minutes', 'rate', 'agreement']);
  assert.deepEqual(objective.edges.slice(1), [{ from: 'map-review', to: 'rate', kind: 'AND' },
    { from: 'map-review', to: 'agreement-guardrail', kind: 'AND' }, { from: 'agreement-guardrail', to: 'agreement', kind: 'OR' }]);
  assert.equal(objective.checks[2].noDegradation, true);
  assert.equal(objective.features[0].supportedLinks[0].check, 'minutes');
  assert.equal(objective.features[1].status, 'unrelated-to-objective');
  record.objective.features = [];
  assert.equal(planQuestionFraming(record).objective.objective, objective.objective);
  record.objective.agreement.floor = 1.2;
  assert.throws(() => planQuestionFraming(record), /fixed agreement/);
});

test('readiness ranks scoped formulations and repairs exact wording without altering the population', () => {
  const record = input();
  const { options } = planQuestionFraming(record);
  const [description, interpretive, exploratory, causal] = options.ranked;
  assert.deepEqual(options.ranked.map(row => row.id), ['distribution', 'experience', 'engagement', 'effect']);
  assert.equal(options.selection.id, 'distribution');
  assert.equal(options.selection.design, 'Summarize filled-to-required ratios per first-shift log');
  assert.equal(description.allowedClaim, 'describe observed records, not effects');
  assert.equal(interpretive.allowedClaim, 'interpret observed accounts, not prevalence or effects');
  assert.match(interpretive.schemaWhy, /accounts/);
  assert.equal(exploratory.slots.measure.status, 'unknown');
  assert.equal(exploratory.readiness, 'pending-with-current-evidence');
  assert.deepEqual(causal.gaps, ['comparator', 'identification', 'dataAccess']);
  assert.equal(causal.slots.comparator.status, 'unknown');
  assert.equal(causal.slots.comparator.citation.locator, '§missing');
  assert.equal(causal.readiness, 'pending-with-current-evidence');
  assert.notEqual(causal.allowedClaim, description.allowedClaim);
  assert.equal(causal.reopen, 'Find a permitted untreated cohort and document comparability');
  assert.notEqual(causal.criteria.policyStakes.value, causal.criteria.contribution.value);
  assert.equal(causal.criteria.contribution.citation.revision, 'toy-v1');
  for (const row of options.ranked) for (const slot of Object.values(row.slots)) {
    if (slot.status !== 'unknown') assert.ok(slot.citation.locator);
  }
  assert.deepEqual(options.wording.spans.map(({ start, end, criterion }) => [draft.slice(start, end), criterion]), [
    ['How does the tile tray boost', 'claim strength'], ['engagement/legibility', 'construct clarity'],
  ]);
  assert.equal(options.wording.revision, `What is the recorded legend-cell completion rate with the tile tray among ${population}?`);
  record.options.wording.edits[0].phrase = population;
  assert.throws(() => planQuestionFraming(record), /outside the population/);
});

test('stakeholder outcomes, conflict and thresholds retain source and unknowns', () => {
  const record = input();
  let { stakeholders } = planQuestionFraming(record);
  assert.deepEqual(stakeholders.outcomes.map(row => row.outcome.citation.excerpt), [records.desk, records.maker, records.sorter]);
  const [desk, maker, sorter] = stakeholders.outcomes;
  assert.notEqual(desk.featureRequest.value, desk.task.value);
  assert.notEqual(desk.featureRequest.value, desk.outcome.value);
  assert.equal(desk.salience.dependency.citation.locator, '§desk');
  assert.equal(maker.salience.power.status, 'unknown');
  assert.equal(maker.salience.power.value, undefined);
  assert.equal(sorter.salience.power.status, 'direct');
  assert.equal(stakeholders.conflicts[0].dimension, 'urgency of disclosure');
  assert.deepEqual(stakeholders.conflicts[0].positions.map(row => row.citation.locator), ['§desk', '§maker']);
  assert.equal(stakeholders.dynamics.boundary.state, 'changing');
  assert.equal(stakeholders.dynamics.boundary.citation.locator, '§sorter');
  assert.equal(stakeholders.dynamics.queueCoverage.state, 'unknown');
  assert.equal(stakeholders.dynamics.displayAuthority.state, 'stable');
  assert.deepEqual(stakeholders.tradeoffs.map(row => [row.benefit.citation.id, row.harm.citation.id, row.warning.citation.id]),
    [['desk', 'maker', 'rule'], ['maker', 'sorter', 'rule']]);
  assert.deepEqual(stakeholders.practiceReview, ['use private status temporarily']);
  assert.equal(stakeholders.stopReview.status, 'unobserved');
  record.stakeholders.observed = { exposedNames: 0, questionsPerShift: 3, excludedWindowTickets: 1 };
  ({ stakeholders } = planQuestionFraming(record));
  assert.deepEqual(stakeholders.practiceReview, ['add anonymous cues']);
  assert.equal(stakeholders.stopReview.status, 'reached');
  assert.equal(stakeholders.stopReview.action, 'reopen stopping decision');
});

test('reframes preserve the original while making changed measurements, borrowed premises and tests inspectable', () => {
  const record = input();
  const { reframing } = planQuestionFraming(record);
  const [measurement, recruitment] = reframing.alternatives;
  assert.equal(reframing.original.wording, originalWording);
  assert.equal(measurement.fromRevision, 'survey-1');
  assert.deepEqual(measurement.constructChange, { from: 'latent engagement', to: 'skips per opener' });
  assert.equal(measurement.population, recruitment.population);
  assert.equal(recruitment.population, population);
  assert.notEqual(measurement.changedAssumption, recruitment.changedAssumption);
  assert.notEqual(measurement.observationBoundary, recruitment.observationBoundary);
  assert.notEqual(measurement.scopeEffect, recruitment.scopeEffect);
  assert.equal(reframing.disagreement.status, 'unresolved');
  assert.equal(reframing.disagreement.positions.length, 2);
  assert.deepEqual(measurement.premises.map(row => [row.role, row.citation.locator]), [['ambiguity premise', '§form'], ['attention premise', '§lab']]);
  assert.equal(measurement.unsupportedBridge, 'No evidence the cue and clarification interact on library surveys');
  assert.equal(measurement.nextProbe.mechanism, measurement.mechanism);
  assert.match(measurement.nextProbe.rivalExpected, /no difference in conditional skips/);
  assert.notEqual(measurement.nextProbe.expected, measurement.nextProbe.rivalExpected);
  assert.equal(measurement.readiness, 'candidate-for-probe-review');
  assert.equal(recruitment.premises[0].citation.locator, '§lab');
  assert.match(recruitment.violatedAssumption, /Uniform lab cue exposure/);
  assert.match(recruitment.unsupportedBridge, /does not show/);
  assert.equal(recruitment.transfer, 'untested');
  record.reframing.alternatives[1].population = 'all library patrons';
  assert.throws(() => planQuestionFraming(record), /preserved population/);
});
