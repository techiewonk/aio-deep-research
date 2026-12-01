import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { paperProfile } from '../../skills/research-study-appraisal/scripts/check-paper-profiles-coverage-and-teaching-brief.mjs';
import {
  conservationEvidence, enrichNote, interventionEvidence, notePreview, outcomeBias,
  populationApplicability, reconcileBias, selectedAppraisal, studyFlow,
} from '../../skills/research-study-appraisal/scripts/check-study-flow-bias-and-note-preview-appraisal.mjs';

const source = {
  'shelves-r2': {
    abstract: ['A new shelf label was compared with the usual label.'],
    methods: ['A randomized shelf-label comparison reused counts from an older observational report.'],
    results: ['12 of 20 labelled shelves were found, versus 7 of 19 with the usual label.',
      'Only 5 of 13 were found under the more restrictive count; the advantage was not robust.',
      'The older observational series reported 16 of 32.'],
    discussion: ['Unreviewed text.'],
  },
  'trial-r1': { results: ['The shelf-count endpoint lacked 11 of 20 reports in one arm and 1 of 20 in the other.',
    'The return-time endpoint had complete logs, but prespecification is not described.',
    'Located passages support the supplied design and measurement judgments.'] },
  'comparison-r1': { methods: ['Matched cases were identified using predefined criteria.', 'Controls were listed without a recruitment source.'] },
  'follow-up-r1': { results: ['40 observations were enrolled in each group.', 'Thirty versus two observations were lost.'] },
  'meadow-r1': { surveys: ['No temporal counts exist for the Lantern Finch.', 'Records for the Paper Wren cluster along roads.',
    'The occupied survey grid estimate is 90 square kilometres.', 'Survey A estimated a 35% decline in the same grid over ten years.',
    'Survey B estimated a 10% decline in the same grid over ten years.',
    'With stable cover the modeled chance of persistence at ten years was 0.8.',
    'With declining cover the modeled chance of persistence at ten years was 0.5.'] },
  'timing-r1': { methods: ['Only two sampling windows were represented.'],
    results: ['Between-person variability was 18% coefficient of variation.', 'Holdout prediction error was 3 score units RMSE.'] },
  'cohort-r1': { abstract: ['An existing record series linked Option K with a higher survey score.'] },
  'pilot-r1': { abstract: ['A small randomized pilot compared Option K and a control on a proxy score.'] },
};
const p = (revision, section, line) => ({ revision, section, line, quote: source[revision][section][line - 1] });

test('mixed-design profile retains reported quantities, robustness, reused evidence and attribution', () => {
  const rev = 'shelves-r2';
  const profile = paperProfile(source, rev, 'deep', ['abstract', 'methods', 'results'], [
    { ...p(rev, 'methods', 1), id: 'design', kind: 'methods', citationKey: 'shelf-labels' },
    { ...p(rev, 'results', 1), id: 'main', role: 'primary', design: 'randomized', numerator: 12, denominator: 20,
      comparator: { numerator: 7, denominator: 19 }, attribution: 'author' },
    { ...p(rev, 'results', 2), id: 'restrictive', role: 'robustness', design: 'randomized', numerator: 5, denominator: 13,
      qualification: 'adverse robustness result', attribution: 'author' },
    { ...p(rev, 'results', 3), id: 'old', role: 'reused', design: 'observational', numerator: 16, denominator: 32, attribution: 'author' },
    { ...p(rev, 'results', 1), id: 'review', attribution: 'reader', concern: 'The comparison may not transfer to other shelf types.' },
    { ...p(rev, 'discussion', 1), id: 'author-limitations', attribution: 'author' },
  ]);
  const [design, main, robustness, reused, review, unknown] = profile.fields;
  assert.equal(design.citationKey, 'shelf-labels');
  assert.deepEqual([main.role, main.numerator, main.denominator, main.locator], ['primary', 12, 20, p(rev, 'results', 1)]);
  assert.deepEqual(main.comparator, { numerator: 7, denominator: 19 });
  assert.deepEqual([robustness.role, robustness.qualification, robustness.denominator, robustness.locator.line],
    ['robustness', 'adverse robustness result', 13, 2]);
  assert.deepEqual([reused.role, reused.design, reused.denominator, reused.locator.line], ['reused', 'observational', 32, 3]);
  assert.notEqual(review.attribution, main.attribution);
  assert.deepEqual(unknown, { id: 'author-limitations', status: 'unknown', unchecked: ['discussion'] });
});

test('only a located TODO is replaced; complete note, curated content and unsupported methods survive', () => {
  const rev = 'shelves-r2';
  const raw = '# Nota\r\n## Abstract\r\nRésumé preserved verbatim.\r\n## Summary\r\nTODO\r\n\r\n## Methods\r\nTODO\r\n## Links\r\n- catalog-a\r\n- catalog-b\r\n';
  const complete = '# Complete\n## Summary\nAlready reviewed.\n## Methods\nAlready recorded.\n';
  const sourcePassage = p(rev, 'abstract', 1);
  const assignments = { Summary: sourcePassage, Methods: p(rev, 'methods', 1) };
  const run = note => enrichNote(note, source, rev, ['abstract'], assignments);
  const [part, full] = [raw, complete].map(run);
  const start = raw.indexOf('TODO');
  assert.deepEqual(part.changes, [{ section: 'Summary', start, before: 'TODO', after: sourcePassage.quote, evidence: sourcePassage }]);
  assert.equal(part.preview, raw.slice(0, start) + sourcePassage.quote + raw.slice(start + 4));
  assert.deepEqual(part.skips, [{ section: 'Methods', reason: 'no checked passage for section' }]);
  assert.equal(full.preview, complete);
  assert.equal(full.skips.length, 2);
  assert.deepEqual(full.changes, []);
  assert.deepEqual(run(part.preview).changes, []);
  assert.equal(run(part.preview).preview, part.preview);
  assert.throws(() => enrichNote(raw, source, rev, ['abstract'], { Summary: { ...sourcePassage, quote: 'unsupported' } }), /Unchecked passage/);
});

test('stale Spanish note and unresolved figure both block preview while mock storage stays unchanged', () => {
  const sha = value => createHash('sha256').update(value).digest('hex');
  const original = 'Una nota.';
  const revised = 'Una nota corregida.';
  const source = 'Toy source r1';
  const plan = '{"language":"es","figures":["figure-1"]}';
  const annotations = [{ text: 'Keep this marginal note.' }];
  const store = new Map([['shelf-note', original]]);
  const receipt = { pins: { note: sha(original), source: sha(source), plan: sha(plan) },
    language: { code: 'es', status: 'reviewed' }, figures: [{ id: 'figure-1', status: 'unresolved' }],
    decision: 'reviewed', annotations };
  const run = (note, r) => notePreview({ note, source, plan, receipt: r, noSave: true });
  const result = run(revised, receipt);
  assert.equal(result.ready, false);
  assert.equal(result.disposition, 'no-save');
  assert.deepEqual(result.holds, ['Unmatched note', 'Unresolved figure: figure-1']);
  assert.deepEqual(result.annotations, annotations);
  const resolved = { ...receipt, figures: [{ id: 'figure-1', status: 'reviewed', reason: 'Verified in mock review.' }] };
  assert.equal(run(original, resolved).ready, true);
  assert.deepEqual(run(revised, resolved).holds, ['Unmatched note']);
  assert.deepEqual(notePreview({ note: original, source: 'r2', plan: `${plan} `, receipt: resolved }).holds,
    ['Unmatched source', 'Unmatched plan']);
  assert.deepEqual([...store], [['shelf-note', original]]);
});

const studies = [{ id: 'a', judgments: { missingness: 'low', measurement: 'low' } },
  { id: 'b', judgments: { missingness: 'high', measurement: 'some-concerns' } },
  { id: 'c', judgments: { missingness: null, measurement: 'low' } },
  { id: 'd', judgments: { missingness: 'low' } },
  { id: 'e', judgments: { missingness: 'low', measurement: 'high' } }];
const domains = ['missingness', 'measurement'];
const totals = (included, rated, low, concerns, high, blank, absent) => ({ included, rated,
  counts: { low, 'some-concerns': concerns, high, 'missing-judgment': blank, 'missing-domain': absent } });

test('four-study figure includes blanks and missing domains and refuses a conflicting tally', () => {
  const four = studies.slice(0, 4);
  const expected = { included: 4, assessed: 4, domains: {
    missingness: totals(4, 3, 2, 0, 1, 1, 0), measurement: totals(4, 3, 2, 1, 0, 0, 1),
  } };
  const result = reconcileBias(four, domains, expected);
  assert.match(result.figure, /^c \| \? \| L$/m);
  assert.match(result.figure, /^d \| L \| -$/m);
  assert.match(result.figure, /^missingness: LLH\? \(3\/4 rated\)$/m);
  assert.match(result.figure, /^measurement: LLC- \(3\/4 rated\)$/m);
  assert.throws(() => reconcileBias(four, domains, { ...expected, assessed: 3 }), /Conflicting/);
  assert.throws(() => reconcileBias(four, domains, { ...expected, domains: {
    ...expected.domains, measurement: totals(4, 3, 1, 1, 1, 0, 1),
  } }), /Conflicting/);
});

test('five-study figure, caption and prose reconcile while using distinct denominator scopes', () => {
  const expected = { included: 5, assessed: 5, domains: {
    missingness: totals(5, 4, 3, 0, 1, 1, 0), measurement: totals(5, 4, 2, 1, 1, 0, 1),
  } };
  const result = reconcileBias(studies, domains, expected);
  assert.match(result.figure, /Included studies: 5; studies with any rating: 5/);
  assert.match(result.figure, /missingness: LLLH\? \(4\/5 rated\)/);
  assert.match(result.figure, /measurement: LLCH- \(4\/5 rated\)/);
  assert.match(result.caption, /5 included studies \(5 with any rating\)/);
  assert.match(result.prose, /Of 5 included studies, 5 had at least one rating/);
  for (const text of [result.caption, result.prose]) {
    assert.match(text, /missingness: 4\/5 rated, 1 missing judgment, 0 missing domain/);
    assert.match(text, /measurement: 4\/5 rated, 0 missing judgment, 1 missing domain/);
  }
});

test('separate trial outcomes preserve high-risk missingness and unresolved signaling', () => {
  const rev = 'trial-r1';
  const low = { judgment: 'low', passage: p(rev, 'results', 3) };
  const common = { randomization: low, deviations: low, measurement: low };
  const [count, timing] = outcomeBias(source, rev, [
    { id: 'shelf-count', domains: { ...common, 'missing-data': { judgment: 'high', passage: p(rev, 'results', 1) },
      'selective-reporting': low }, signaling: [] },
    { id: 'return-time', domains: { ...common, 'missing-data': { judgment: 'low', passage: p(rev, 'results', 2) } },
      signaling: [{ domain: 'selective-reporting', item: 'prespecification', passage: p(rev, 'results', 2) }] },
  ]);
  assert.equal(count.overall, 'high');
  assert.equal(count.domains.filter(d => d.judgment === 'low').length, 4);
  assert.deepEqual(count.domains.find(d => d.judgment === 'high').locator, p(rev, 'results', 1));
  assert.equal(timing.overall, 'unresolved');
  assert.deepEqual(timing.signaling, [{ domain: 'selective-reporting', item: 'prespecification', status: 'unresolved',
    locator: p(rev, 'results', 2) }]);
  assert.match(timing.profile, /2019-08-22/);
});

test('versioned selected-item scoring discloses the basis and preserves critical limitations', () => {
  const cc = selectedAppraisal(source, 'comparison-r1', 'case-control-v1', {
    'case-definition': { judgment: 'met', note: 'Predefined.', passage: p('comparison-r1', 'methods', 1) },
    'control-recruitment': { judgment: 'unclear', note: 'Recruitment source unreported.', passage: p('comparison-r1', 'methods', 2) },
  });
  assert.equal(cc.profile, 'case-control-v1');
  assert.match(cc.basis, /unclear excluded/);
  assert.deepEqual([cc.earned, cc.rated, cc.possible], [1, 1, 2]);
  assert.equal(cc.criticalLimitations[0].points, null);
  assert.equal(cc.criticalLimitations[0].judgment, 'unclear');
  assert.deepEqual(cc.criticalLimitations[0].locator, p('comparison-r1', 'methods', 2));
  const follow = selectedAppraisal(source, 'follow-up-r1', 'follow-up-v1', {
    'group-counts': { judgment: 'met', note: 'Group totals reported.', passage: p('follow-up-r1', 'results', 1) },
    'balanced-follow-up': { judgment: 'not-met', note: 'Differential attrition: 30/40 versus 2/40.', passage: p('follow-up-r1', 'results', 2) },
  });
  assert.deepEqual([follow.earned, follow.rated, follow.possible], [1, 2, 2]);
  assert.match(follow.criticalLimitations[0].note, /Differential attrition/);
  assert.deepEqual(follow.criticalLimitations[0].locator, p('follow-up-r1', 'results', 2));
});

test('per-arm arithmetic catches offsetting count errors and routes design-specific reporting', () => {
  const arms = [{ id: 'a', allocated: 20, missing: 3, analyzed: 18 }, { id: 'b', allocated: 20, missing: 2, analyzed: 17 }];
  const trial = studyFlow({ design: 'randomized', arms, allocationTotal: 40, criteria: { allocation: 'pass' } });
  const observational = studyFlow({ design: 'observational', criteria: { selection: 'pass' } });
  assert.match(trial.framework, /CONSORT/);
  assert.deepEqual(trial.issues, ['a: allocated must equal missing + analyzed', 'b: allocated must equal missing + analyzed']);
  assert.equal(trial.disposition, 'blocked');
  assert.deepEqual(trial.checks, [{ item: 'allocation', status: 'pass' }, { item: 'arm-flow', status: 'open' }]);
  assert.match(observational.framework, /STROBE/);
  assert.deepEqual(observational.checks, [{ item: 'selection', status: 'pass' }, { item: 'confounding', status: 'open' }]);
  assert.equal(observational.disposition, 'open');
});

test('fictional conservation records separate no trend from conflict and vary a review-only rule', () => {
  const survey = n => p('meadow-r1', 'surveys', n);
  const species = [{ id: 'lantern-finch', coverage: { roadBiased: false, passage: survey(1) },
    trends: [], scenarios: [], missingCriteria: ['trend'] },
  { id: 'paper-wren', coverage: { roadBiased: true, passage: survey(2) },
    area: { value: 90, unit: 'km²', passage: survey(3) },
    trends: [{ changePct: -35, passage: survey(4) }, { changePct: -10, passage: survey(5) }],
    scenarios: [{ name: 'stable', assumption: 'stable cover', projectedViability: 0.8, passage: survey(6) },
      { name: 'declining', assumption: 'declining cover', projectedViability: 0.5, passage: survey(7) }],
    missingCriteria: ['population size'] }];
  const [missing, conflict] = conservationEvidence(source, species, 20);
  const [stillMissing, sensitivity] = conservationEvidence(source, species, 40);
  assert.deepEqual([missing.trendStatus, missing.priority, stillMissing.priority], ['data-deficient', 'unranked', 'unranked']);
  assert.deepEqual([conflict.trendStatus, conflict.priority, sensitivity.trendStatus, sensitivity.priority],
    ['conflicting-estimates', 'rule-sensitive', 'conflicting-estimates', 'below-review-trigger']);
  assert.deepEqual(conflict.coverage, { bias: 'road-biased', locator: survey(2) });
  assert.deepEqual(conflict.area.locator, survey(3));
  assert.deepEqual(conflict.estimates.map(e => e.locator), [survey(4), survey(5)]);
  assert.deepEqual(conflict.scenarioReview.map(s => [s.assumption, s.projectedViability]), [['stable cover', 0.8], ['declining cover', 0.5]]);
  assert.deepEqual(conflict.missingCriteria, ['population size']);
  assert.ok([missing, conflict, stillMissing, sensitivity].every(s => s.formalCategory === null && s.status === 'provisional'));
});

test('applicability separates model metrics and abstract evidence types without clinical recommendations', () => {
  const measures = { variability: { value: 18, units: '% CV', passage: p('timing-r1', 'results', 1) },
    error: { value: 3, units: 'score units RMSE', passage: p('timing-r1', 'results', 2) },
    timing: { sparse: true, passage: p('timing-r1', 'methods', 1) }, subgroup: 'unvalidated night schedule' };
  const model = populationApplicability(source, measures);
  assert.deepEqual(model.betweenPersonVariability, { value: 18, units: '% CV', locator: measures.variability.passage });
  assert.deepEqual(model.predictionError, { value: 3, units: 'score units RMSE', locator: measures.error.passage });
  assert.deepEqual(model.timing, { sparse: true, locator: measures.timing.passage });
  assert.deepEqual([model.externalCalibration, model.subgroup, model.applicability, model.recommendation],
    ['not supplied', 'unvalidated night schedule', 'withhold', null]);
  const claims = interventionEvidence(source, [
    { design: 'observational', claim: 'Record-series signal', passage: p('cohort-r1', 'abstract', 1),
      limitation: 'Abstract association does not rule out confounding.' },
    { design: 'intervention', claim: 'Pilot signal', passage: p('pilot-r1', 'abstract', 1),
      limitation: 'Small pilot on a proxy; clinical outcomes and safety not established.' },
  ]);
  assert.deepEqual(claims.map(c => c.evidence), ['observational association', 'intervention evidence']);
  assert.match(claims[0].limitation, /confounding/);
  assert.match(claims[1].limitation, /proxy/);
  assert.ok(claims.every(c => c.clinicalRecommendation === 'insufficient'));
});
