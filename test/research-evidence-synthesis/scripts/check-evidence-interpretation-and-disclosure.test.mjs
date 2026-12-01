import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcomeProfile, translateConstruct, annotateRoles, compareStreams, reportingBiasAudit, synthesisMode }
  from '../../../skills/research-evidence-synthesis/scripts/check-evidence-interpretation-and-disclosure.mjs';

// All records, revisions, locations and review labels are invented classroom examples.
const ref = id => ({ id, revision: 'fictional-v1', locator: `Mock workshop packet, row ${id}` });

test('certainty rationale, denominator disclosure, sparse estimate and review status stay separate', () => {
  const rows = [
    { ...ref('finish'), denominator: { status: 'reported', value: 8 }, events: 1, appraisalScore: 9 },
    { ...ref('return'), denominator: { status: 'suppressed' }, certaintyRationale: 'Short follow-up', appraisalScore: 8 },
    { ...ref('repeat'), denominator: { status: 'reported', value: 12 }, events: 2, releaseEstimate: true,
      estimate: .3, interval: [.04, .91], estimateLimitation: 'Sparse results, wide interval and incomplete follow-up',
      certaintyGrade: 'low (fixture label)', certaintyRationale: 'Limited follow-up and imprecision', reviewStatus: 'pending' },
  ];
  const [missing, suppressed, sparse] = outcomeProfile(rows);
  assert.deepEqual(missing.flags, ['missing certainty rationale']);
  assert.deepEqual(missing.certainty, { grade: null, rationale: null });
  assert.deepEqual(suppressed.flags, ['suppressed denominator']);
  assert.deepEqual(suppressed.denominator, { status: 'suppressed' });
  assert.equal(suppressed.events, null);
  assert.equal(suppressed.estimate.status, 'withheld');
  assert.equal(missing.expertReview, 'not recorded');
  assert.deepEqual([sparse.denominator.value, sparse.events], [12, 2]);
  assert.deepEqual(sparse.estimate, { value: .3, interval: [.04, .91], limitation: rows[2].estimateLimitation });
  assert.equal(sparse.certainty.grade, 'low (fixture label)');
  assert.equal(sparse.expertReview, 'pending');
  assert.equal(Object.hasOwn(sparse, 'recommendation'), false);
  assert.equal(outcomeProfile([{ ...rows[2], releaseEstimate: false }])[0].estimate.status, 'withheld');
  assert.throws(() => outcomeProfile([{ ...rows[0], events: 9 }]), /Invalid permitted aggregate/);
});

test('three author definitions and accounts survive a contestable theme and its negative case', () => {
  const excerpts = [
    { ...ref('A'), studyId: 'Workshop A', account: 'I picked a different puzzle.', authorDefinition: 'freedom to select a task', authorInterpretation: 'Choice encouraged starting.', mappingReason: 'Choice preceded engagement.', relationship: 'supports' },
    { ...ref('B'), studyId: 'Workshop B', account: 'I decided when to take a break.', authorDefinition: 'freedom to pace a task', authorInterpretation: 'Pacing helped some finish.', mappingReason: 'Pacing may be another form of control.', relationship: 'supports' },
    { ...ref('C'), studyId: 'Workshop C', account: 'I could decline hints but I still stopped.', authorDefinition: 'freedom to decline help', authorInterpretation: 'Refusal alone did not sustain participation.', mappingReason: 'Control without adequate help may not sustain engagement.', relationship: 'challenges' },
  ];
  const input = { theme: 'Choice and engagement', reviewerInference: 'Some kinds of control may help in some settings; declining help is a boundary case.', excerpts };
  const output = translateConstruct(input);
  assert.deepEqual(output.translations, excerpts);
  assert.deepEqual(output.negativeCaseIds, ['C']);
  assert.deepEqual(output.interpretation, { attribution: 'reviewer inference', text: input.reviewerInference, status: 'contestable' });
  assert.throws(() => translateConstruct({ ...input, excerpts: excerpts.slice(0, 2) }), /negative case/);
});

test('evidence roles depend on anchored relevance, not venue', () => {
  const rows = [
    { ...ref('R'), role: 'rival', reason: 'Tests the same workshop question in the same age group.' },
    { ...ref('M'), role: 'method analogue', reason: 'Same timing rubric, different research question.' },
    { ...ref('C'), role: 'contextual citation', reason: 'Describes how puzzle clubs typically schedule breaks.' },
    { ...ref('P'), role: 'provisional', reason: 'Age range is not specified in the held record.', venue: 'fictional flagship' },
  ];
  const result = annotateRoles(rows);
  assert.deepEqual(result, rows.map(({ venue, ...entry }) => entry));
  assert.throws(() => annotateRoles([{ ...rows[0], locator: '' }]), /Missing anchor/);
});

test('comparison flags a discrepancy without counting predictions or unreviewed records as observations', () => {
  const rows = [
    { ...ref('measurement'), kind: 'observation', status: 'reviewed', scope: 'minutes per puzzle in mock class', value: 11 },
    { ...ref('prediction'), kind: 'simulation', status: 'reviewed', scope: 'minutes per puzzle in mock class', value: 8 },
    { ...ref('pending'), kind: 'observation', status: 'unreviewed', scope: 'minutes per puzzle in mock class', value: 12 },
    { ...ref('route'), kind: 'decision', status: 'reviewed', scope: 'minutes per puzzle in mock class' },
  ];
  const output = compareStreams(rows);
  assert.equal(output.reviewedObservationRecords, 1);
  assert.deepEqual(output.discrepancies, [{ observation: 'measurement', simulation: 'prediction', observationValue: 11, prediction: 8 }]);
  assert.deepEqual(output.streams[2], { ...ref('pending'), kind: 'observation', status: 'unreviewed', scope: rows[2].scope });
});

test('diagnostic views agree on withholding and eligible unavailable records remain in denominators', () => {
  const studies = [
    { ...ref('a'), availability: 'available', status: 'assessed', reason: 'Held spread diagnostic flags possible asymmetry.' },
    { ...ref('b'), availability: 'available', status: 'assessed', reason: 'Point trace present in diagnostic packet.' },
    { ...ref('c'), availability: 'unavailable', status: 'plausible', reason: 'Summary listed without supporting results.' },
    { ...ref('d'), availability: 'unavailable', status: 'unassessed', reason: 'Eligible entry but no extract.' },
  ];
  const diagnostic = { status: 'withheld', reason: 'too few eligible points for the test', pointIds: ['a', 'b'] };
  const output = reportingBiasAudit({ studies, diagnostic });
  assert.deepEqual(output.ledger, studies);
  assert.deepEqual(output.counts, { eligible: 4, assessed: 2, plausible: 1, unassessed: 1 });
  assert.deepEqual(output.points, [ref('a'), ref('b')]);
  assert.equal(output.ledger[0].reason, 'Held spread diagnostic flags possible asymmetry.');
  const message = 'Test withheld: too few eligible points for the test. No cause or absence of bias established.';
  assert.deepEqual(output.diagnosticViews, { caption: message, table: message, text: message });
  assert.throws(() => reportingBiasAudit({ studies, diagnostic: { ...diagnostic, pointIds: ['d'] } }), /point reference/);
});

test('incomplete coverage and a disconnected comparison network trigger a descriptive stop, independently of population fit', () => {
  const target = 'first-year workshop leaders';
  const unreviewed = { ...ref('mock register, section 1'), scope: target, fit: 'unreviewed' };
  const mismatch = { ...ref('mock guidance, appendix 2'), scope: 'returning workshop leaders', fit: 'mismatch' };
  const input = { channels: [{ ...ref('catalog'), status: 'complete' }, { ...ref('archive'), status: 'incomplete' }],
    comparisons: [['printed', 'chalkboard'], ['projector', 'handout']], populations: [unreviewed, mismatch], target,
    stopReason: 'The held archive is incomplete and no pair connects the comparison sets.' };
  const output = synthesisMode(input);
  assert.deepEqual(output.searchGaps, [ref('archive')]);
  assert.equal(output.exhaustiveConclusion, 'not established');
  assert.equal(output.networkConclusion, 'blocked');
  assert.deepEqual(output.components, input.comparisons);
  assert.equal(output.networkReason, 'Disconnected comparison network');
  assert.equal(output.mode, 'descriptive only');
  assert.equal(output.stopReason, input.stopReason);
  assert.equal(output.target, target);
  assert.equal(output.rollup, 'held');
  assert.deepEqual(output.applicability, [unreviewed]);
  const { fit, ...scopeAnchor } = mismatch;
  assert.deepEqual(output.mismatchWaypoint, [scopeAnchor]);
  assert.equal(synthesisMode({ ...input, populations: [{ ...unreviewed, fit: 'direct' }, mismatch] }).rollup, 'direct evidence only');
});
