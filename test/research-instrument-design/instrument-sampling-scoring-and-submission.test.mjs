import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { reviewInterview } from '../../skills/research-instrument-design/scripts/check-interview-field-kit-and-slot-estimator.mjs';
import {
  createSubmissionFixture, reviewConjoint, reviewLearning, reviewPilot, reviewRanking, reviewScreener, reviewSurvey,
} from '../../skills/research-instrument-design/scripts/check-instrument-sampling-conjoint-and-submission.mjs';

test('interview note permissions and evidence separation (synthetic subset only; no human coding pilot)', () => {
  const participants = [
    { id: 'X1', eligible: true, recruited: true, recording: false, notes: true },
    { id: 'X2', eligible: true, recruited: true, recording: false, notes: false },
  ];
  const episode = { participant: 'X1', medium: 'note', kind: 'episode', locator: 'desk-notes@1/X1#1', trigger: 'separate queues', action: 'moved cards' };
  const speculation = { ...episode, kind: 'speculation', locator: 'desk-notes@1/X1#2' };
  const notes = [episode, speculation, { ...episode, medium: 'recording', locator: 'refused-recording' },
    { ...episode, locator: '' }, { ...episode, participant: 'X2', locator: 'refused-note' }];
  const report = reviewInterview({ participants, notes, nextTest: { evidence: [speculation.locator] } });
  assert.deepEqual(report.observations, [episode]);
  assert.deepEqual(report.interpretations, [speculation]);
  assert.deepEqual(report.open.map(row => row.reason), ['medium not permitted', 'missing locator', 'medium not permitted']);
  assert.doesNotMatch(JSON.stringify(report), /refused-(recording|note)/);
  assert.equal(report.followUp, null);
});

test('survey joins reverse scoring, frame coverage, response limits and two separate pilot records', () => {
  const survey = reviewSurvey();
  assert.equal(survey.roster.id, 'workshop-signup@3');
  assert.equal(survey.target.id, 'workshop-attendance@3');
  assert.ok(survey.items.every(item => item.construct === survey.construct));
  assert.deepEqual(survey.items.map(item => [item.id, item.key]), [['NAV-1', 'direct'], ['NAV-2', 'reverse']]);
  assert.deepEqual(survey.score.raw, [5, 2]);
  assert.deepEqual(survey.score.keyed, [5, 4]);
  assert.equal(survey.score.value, 4.5);
  assert.deepEqual(survey.strata.map(s => [s.id, s.frame, s.uncovered, s.invitations, s.responded, s.responseRate]), [
    ['morning', survey.roster.id, 10, 40, 30, 0.75], ['evening', survey.roster.id, 25, 25, 10, 0.4],
  ]);
  assert.deepEqual(survey.undercoverage, ['morning', 'evening']);
  assert.equal(survey.differentialNonresponse, true);
  assert.match(survey.scope, /respondents in each signup stratum only/);

  const { content, logistics } = reviewPilot();
  assert.deepEqual(content.revisions.map(row => [row.issue, row.draftIds]), [['leading', ['CLARITY']], ['double-barrelled', ['EASE', 'CONF']]]);
  assert.deepEqual(content.items.map(row => [row.id, row.construct, row.statement]), [
    ['CLARITY', 'instruction clarity', 'The form instructions were clear.'],
    ['EASE', 'ease of use', 'The form was easy to use.'],
    ['CONF', 'confidence in submission', 'I was confident my form was submitted.'],
  ]);
  assert.equal(content.polarity.original[0], 'strongly agree');
  assert.equal(content.polarity.revised[0], 'strongly disagree');
  assert.deepEqual(content.order.fixtureResponses, { before: [2, 3], after: [4, 5] });
  assert.match(content.order.disposition, /retest/);
  assert.equal(logistics.delivered, 2);
  assert.equal(logistics.denominator, 3);
  assert.deepEqual(logistics.failed, ['INV-B']);
  assert.equal(logistics.delivered + logistics.failed.length, logistics.denominator);
});

test('screener remains pending with stale, disqualifying, cueing, observability and quota findings', () => {
  const report = reviewScreener();
  const issue = reason => report.issues.find(row => row.reason === reason);
  assert.equal(report.status, 'pending');
  assert.equal(report.ownerReview, 'not performed');
  assert.equal(issue('outside-window').field, 'chart.activityScore');
  assert.equal(issue('outside-window').observedDay, 12);
  const bypass = issue('admits-disqualified');
  assert.equal(bypass.branch, 'returning-fast-track');
  assert.deepEqual(bypass.criteria, ['RECENT-ACTIVITY']);
  assert.deepEqual(bypass.quotas, ['NORTH-RECENT']);
  assert.equal(issue('answer-cue').field, 'chart.activityScore');
  assert.doesNotMatch(issue('answer-cue').revision, /qualif|enough/);
  assert.equal(issue('unobservable-before-recruitment').field, 'followup.completed');
  assert.deepEqual(issue('site-quota-infeasible').quotas, ['NORTH-RECENT']);
  assert.ok(report.quota.requested > report.quota.available);
  const repaired = reviewScreener({ fastTrack: false, cueing: false, capacity: 5 });
  assert.equal(repaired.status, 'pending');
  assert.ok(!repaired.issues.some(row => ['answer-cue', 'site-quota-infeasible', 'admits-disqualified'].includes(row.reason)));
  assert.ok(repaired.issues.some(row => row.reason === 'outside-window'));
});

test('conjoint rejects unavailable pairs and keeps the estimand and independent unit explicit', () => {
  const report = reviewConjoint();
  assert.deepEqual(report.support, ['paper:day', 'digital:day', 'paper:evening']);
  assert.deepEqual(report.rejected.map(({ focal, comparator }) => [focal.mode, focal.time, comparator]), [
    ['digital', 'evening', 'desk pickup'], ['digital', 'evening', 'self-service shelf'],
  ]);
  assert.equal(report.tasks.length, 96);
  assert.ok(report.tasks.every(t => report.support.includes(`${t.focal.mode}:${t.focal.time}`)));
  for (const rows of Map.groupBy(report.tasks, row => row.respondent).values()) {
    assert.equal(rows.length, 4);
    for (const comparator of report.comparators) assert.equal(rows.filter(row => row.comparator === comparator).length, 2);
  }
  const realized = r => r.tasks.map(t => [t.focal.mode, t.focal.time, t.comparator, t.focalPosition]);
  assert.deepEqual(realized(report), realized(reviewConjoint()));
  assert.notDeepEqual(realized(report), realized(reviewConjoint({ seed: 3 })));
  assert.deepEqual(report.subgroups.map(g => [g.group, g.marginalMeans, g.amceDay.value]), [
    ['new', { paper: 0.375, digital: 0.75 }, 0.5], ['returning', { paper: 0.625, digital: 0.25 }, -0.25],
  ]);
  for (const g of report.subgroups) {
    assert.equal(g.amceDay.reference, 'paper');
    assert.equal(g.amceDay.time, 'day');
    assert.notEqual(g.marginalMeans.digital - g.marginalMeans.paper, g.amceDay.value);
    const { independentUnit, respondentCount, taskCount, respondentSE, naiveTaskSE } = g.digitalMeanPrecision;
    assert.equal(independentUnit, 'respondent');
    assert.equal(respondentCount, 4);
    assert.equal(taskCount, 16);
    assert.ok(Math.abs(respondentSE - 0.25) < 1e-10);
    assert.ok(Math.abs(naiveTaskSE - Math.sqrt(0.1875 / 15)) < 1e-10);
  }
  assert.deepEqual(report.amie, { terms: ['mode', 'time'], status: 'not-identified', missing: 'digital:evening' });
});

test('corrected fixture submission is idempotent and a denied destination receives nothing', () => {
  const { submit, instrument, destination, readSink } = createSubmissionFixture();
  const draft = { id: 'trial-1', version: instrument, sink: destination };
  const corrected = { ...draft, answers: { format: 'paper' } };
  assert.deepEqual(submit({ ...draft, answers: {} }), { status: 'invalid', field: 'format', message: 'Select paper or digital.' });
  assert.deepEqual(readSink(destination), []);
  assert.deepEqual(submit({ ...corrected, sink: 'unapproved' }), { status: 'denied' });
  assert.deepEqual(readSink(destination), []);
  const initial = submit(corrected);
  assert.equal(initial.status, 'accepted-fixture-only');
  const expectedDigest = createHash('sha256').update(JSON.stringify([instrument, draft.id, destination, 'paper'])).digest('hex');
  assert.deepEqual(initial.receipt, { id: draft.id, instrument, destination, payloadSha256: expectedDigest });
  for (let i = 0; i < 2; i++) assert.deepEqual(submit(corrected), { status: 'replayed', receipt: initial.receipt });
  assert.equal(submit({ ...corrected, version: 'desk-workshop-form@2' }).status, 'invalid-fixture');
  assert.equal(submit({ ...corrected, answers: { format: 'digital' } }).status, 'conflicting-retry');
  assert.deepEqual(readSink(destination), [initial.receipt]);
  assert.deepEqual(readSink('unapproved'), []);
});

test('ranking merges duplicate setup axes and a binding resource changes the winner', () => {
  const { initial, overlap, addedConstraint, excluded, revised } = reviewRanking();
  assert.deepEqual(initial, [{ id: 'portable-counter', score: 10 }, { id: 'wall-shelf', score: 7 }]);
  assert.deepEqual(overlap.axes, ['ease', 'simplicity']);
  assert.equal(addedConstraint.maximum, 2);
  assert.deepEqual(excluded, [{ id: 'portable-counter', slots: 4 }]);
  assert.deepEqual(revised, [{ id: 'wall-shelf', score: 3.5 }]);
});

test('learning inference excludes engagement, unauthorized logs, misleading items and untaught objectives', () => {
  const report = reviewLearning();
  assert.deepEqual(report.intervention.objectives, ['SORT']);
  assert.deepEqual(report.endpoints, [
    { id: 'login-count', objective: 'LOGIN', issues: ['engagement-not-learning', 'unauthorized-source'], result: null },
    { id: 'caption-answer', objective: 'SORT', issues: ['unrelated-answer-cue', 'fixture-ceiling'], result: null },
    { id: 'novel-sort', objective: 'SORT', issues: [], result: '4/6 correct on this task only' },
    { id: 'merge-cards', objective: 'MERGE', issues: ['untaught-objective'], result: null },
  ]);
  assert.match(report.scope, /not improvement, transfer, or a causal lesson effect/);
});
