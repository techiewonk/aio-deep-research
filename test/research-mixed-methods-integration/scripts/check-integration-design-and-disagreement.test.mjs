import assert from 'node:assert/strict';
import test from 'node:test';
import { disagreementRegister, planIntegration } from '../../../skills/research-mixed-methods-integration/scripts/check-integration-design-and-disagreement.mjs';

// Fictional wayfinding records, containing neither identities nor health information.
const anchor = id => ({ id, locator: `fictional-wayfinding#${id}`, revision: 'fixture-1' });
const survey = { ...anchor('survey'), construct: 'ease of finding the blue desk', population: 'visiting patients',
  role: 'patient', window: 'week-2', unit: 'individual response' };
const providerInterviews = { ...survey, ...anchor('interview'), population: 'desk providers',
  role: 'provider', window: 'week-1' };
const explain = { question: 'Why did a few survey responses report unexpected difficulty finding the blue desk?',
  objective: 'explain-survey-pattern', survey, interview: null, unresolvedOutliers: ['survey-case-a', 'survey-case-b'] };

test('F-20d3bfddc4164498 00b4272f: perspective and timing differences bar direct comparison and pooling', () => {
  const memo = planIntegration({ ...explain, interview: providerInterviews });
  assert.deepEqual(memo.alignment, { mismatches: ['population', 'role', 'window'], concurrentInterviews: false, directComparisonEligible: false });
  assert.deepEqual(memo.strands, { survey, interview: providerInterviews });
  assert.equal(memo.selected.connection.method, 'follow-up-recruitment');
  assert.ok(memo.limitations.includes('Unresolved role difference'));
  assert.ok(memo.limitations.includes('Unresolved window difference'));
  assert.equal(memo.pooledInference, null);
  const comparisonQuestion = { ...explain, question: 'How do the two perspectives compare?', objective: 'compare-perspectives' };
  const contextual = planIntegration({ ...comparisonQuestion, interview: providerInterviews });
  assert.equal(contextual.selected.connection.method, 'contextual-juxtaposition');
  const aligned = planIntegration({ ...comparisonQuestion, interview: { ...survey, ...anchor('aligned-interview') } });
  assert.equal(aligned.alignment.directComparisonEligible, true);
  assert.equal(aligned.selected.connection.method, 'side-by-side-comparison');
  assert.equal(aligned.pooledInference, null);
});

test('F-20d3bfddc4164498 3f64617b: decision question changes priority and the point of connection', () => {
  const explanatory = planIntegration(explain);
  assert.deepEqual(explanatory.alternatives.map(({ order, status }) => [order, status]),
    [['survey-first', 'selected'], ['interview-first', 'not selected for this objective']]);
  assert.equal(explanatory.selected.priority, 'quantitative');
  assert.equal(explanatory.selected.connection.stage, 'after-survey-analysis');
  const exploratory = planIntegration({ ...explain, question: 'What wayfinding difficulties should a future questionnaire capture?',
    objective: 'develop-survey-measure', survey: null, interview: providerInterviews, unresolvedOutliers: [] });
  assert.deepEqual(exploratory.alternatives.map(({ order, status }) => [order, status]),
    [['survey-first', 'not selected for this objective'], ['interview-first', 'selected']]);
  assert.equal(exploratory.selected.priority, 'qualitative');
  assert.deepEqual(exploratory.selected.connection, { stage: 'after-interview-analysis', method: 'instrument-building', uses: 'interview themes' });
});

test('F-20d3bfddc4164498 a97122c9: outliers connect to planned follow-up, not a direct merge', () => {
  const memo = planIntegration(explain);
  assert.equal(memo.status, 'proposed-design');
  assert.equal(memo.strands.interview, null);
  assert.equal(memo.alignment.concurrentInterviews, false);
  assert.equal(memo.alignment.directComparisonEligible, false);
  assert.equal(memo.selected.connection.method, 'follow-up-recruitment');
  assert.deepEqual(memo.jointDisplay, {
    columns: ['case or proposition', 'survey finding and scope', 'interview finding and scope', 'link basis', 'interpretation and limits'],
    linkage: 'follow-up-recruitment', surveyFollowUpTargets: ['survey-case-a', 'survey-case-b'],
    interviewFollowUp: 'pending; do not substitute contextual interviews for linked follow-up', combineRows: false,
  });
  assert.equal(memo.pooledInference, null);
  const changed = planIntegration({ ...explain, unresolvedOutliers: ['survey-case-c'] });
  assert.deepEqual(changed.jointDisplay.surveyFollowUpTargets, ['survey-case-c']);
});

const assessment = (id, fields = {}) => ({ ...anchor(id), definition: 'arrival at the blue desk',
  scope: 'visiting patients in week-2', stance: 'supports', explanation: 'Clear from the main entrance.', ...fields });
const cases = [
  { id: 'p1', proposition: 'Signs suffice at the main entrance', first: assessment('s1'), second: assessment('i1') },
  { id: 'p2', proposition: 'Signs suffice at the side entrance', first: assessment('s2', { explanation: 'The sign is visible from the door.' }),
    second: assessment('i2', { stance: 'opposes', explanation: 'From the side entrance, the sign is visible but its arrow is ambiguous.' }) },
  { id: 'p3', proposition: 'The map gets visitors to the desk', first: assessment('s3'),
    second: assessment('i3', { definition: 'arrival at the lobby', explanation: 'The map ends at the lobby.' }) },
  { id: 'p4', proposition: 'Floor markings help locate the desk', first: assessment('s4'), second: null },
];

test('F-20d3bfddc4164498 dbc6b9d1: agreement uses only comparable pairs and retains dissent', () => {
  const { entries, total, numerator, denominator, agreement } = disagreementRegister(cases);
  assert.deepEqual({ total, numerator, denominator, agreement }, { total: 4, numerator: 1, denominator: 2, agreement: 0.5 });
  assert.deepEqual(entries.map(row => [row.id, row.state, row.comparable]), [
    ['p1', 'agreement', true], ['p2', 'substantive-disagreement', true],
    ['p3', 'definition-mismatch', false], ['p4', 'missing-second-source', false],
  ]);
  assert.deepEqual(entries[1].second, cases[1].second);
  assert.equal(entries[2].second.definition, 'arrival at the lobby');
  assert.equal(entries[3].second, null);
  assert.equal(disagreementRegister(cases.slice(2)).agreement, null);
  const differentScope = { ...cases[0], second: assessment('i1', { scope: 'week-1' }) };
  assert.equal(disagreementRegister([differentScope]).entries[0].state, 'scope-mismatch');
  assert.throws(() => disagreementRegister([cases[0], cases[0]]), /duplicate proposition/);
});
