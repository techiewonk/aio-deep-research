import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readStudyDesign, reviewStudyDesign, reviewEventTime, reviewTwoPeriod, recognitionPilot }
  from '../../skills/research-study-design/scripts/review-offline-study-design.mjs';
import { replayFirst } from '../../skills/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.mjs';

const readAsset = name => new TextDecoder('utf-8', { fatal: true }).decode(
  readFileSync(new URL(`../../skills/research-study-design/assets/${name}.md`, import.meta.url)));
const markdown = readAsset('offline-study-design-review');
const { data } = readStudyDesign(markdown);
const receipt = reviewStudyDesign(markdown);

function near(actual, expected) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

test('identification respects route, eligible comparisons, placebo and event-time precision', () => {
  const { did, rd, iv } = replayFirst(readAsset('quasi-experimental-identification-and-handoff'));
  assert.deepEqual([did.clean.route, rd.sharp.route, iv.strong.route], ['did', 'rd', 'iv']);
  assert.equal(rd.sharp.placebo.outcomeJump, 0);
  assert.ok(rd.manipulated.blockers.includes('baseline-covariate-imbalance'));
  assert.ok(iv.weak.blockers.includes('weak-first-stage'));
  assert.equal(iv.weak.routine2SLS, null);
  assert.equal(did.invalid.horizons[0].naivePoint, did.clean.horizons[0].matchedPoint);
  assert.equal(did.invalid.horizons[0].matchedPoint, null);
  assert.ok(did.invalid.horizons[0].blockers.includes('no-eligible-comparison-cohort'));
  assert.ok(did.placebo.horizons[0].blockers.includes('failed-pre-period-placebo'));
  for (const d of [did.invalid, did.placebo]) assert.equal(d.horizons[0].causalWording, 'blocked');
  for (const design of [did.clean, rd.sharp, iv.strong]) for (const key of ['estimand', 'estimator', 'uncertainty']) {
    assert.ok(design[key].length > 0);
  }

  const staggered = receipt.eventTime.staggered;
  const [pre, event0, event1] = staggered.horizons;
  assert.deepEqual(staggered.horizons.map(h => h.eventTime), [-2, 0, 1]);
  assert.equal(pre.n, 4);
  assert.equal(pre.placebo, 'inconclusive');
  assert.ok(pre.ci95[0] < -0.5 && pre.ci95[1] > 0.5);
  assert.match(staggered.pretrendInterpretation, /nonsignificant.*does not establish parallel trends/);
  assert.deepEqual(event0.excluded, [{ id: 'later-a', reason: 'anticipation window' }]);
  assert.deepEqual(event1.excluded, [{ id: 'later-a', reason: 'already treated' }]);
  assert.deepEqual(event0.eligible, ['later-b', 'later-c', 'never-d']);
  assert.equal(event0.point, 3);
  assert.equal(event1.point, 4);
  near(event0.se, 1 / Math.sqrt(3));
  near(event1.ci95[1], 4 + 4.303 / Math.sqrt(3));
  assert.equal(staggered.causalWording, 'withheld');

  const cleanData = structuredClone(data.eventTime.staggered);
  cleanData.pairs.forEach((p, i) => { p.treated[0] = 8 + i / 20; });
  const clean = reviewEventTime(cleanData);
  assert.equal(clean.disposition, 'candidate only');
  assert.equal(clean.horizons[0].placebo, 'within tolerance');
  const missing = structuredClone(cleanData);
  missing.pairs.forEach(p => { p.controlAt = 0; });
  const noComparison = reviewEventTime(missing);
  assert.ok(noComparison.blockers.includes('no eligible comparison cohort'));
  assert.equal(noComparison.horizons[1].ci95, null);
  const failed = structuredClone(cleanData);
  failed.pairs.forEach(p => { p.treated[0] -= 2; });
  const failedPlacebo = reviewEventTime(failed);
  assert.ok(failedPlacebo.blockers.includes('failed placebo'));
  for (const branch of [noComparison, failedPlacebo]) assert.equal(branch.causalWording, 'withheld');
});

test('successful two-period fit does not override either concurrent change or prior sensitivity', () => {
  const { plan, fit, sensitivity, identification, causalWording } = receipt.twoPeriod.confounded;
  assert.deepEqual(plan, data.twoPeriod.confounded.plan);
  assert.equal(fit.status, 'computed');
  assert.equal(fit.point, 2.5);
  near(fit.se, Math.sqrt(5 / 12));
  near(fit.ci95[0], 2.5 - 3.182 * Math.sqrt(5 / 12));
  assert.ok(sensitivity[0].posteriorMean > 0 && sensitivity[1].posteriorMean < 0);
  assert.deepEqual(identification.blockers, [
    { id: 'weekend-hours-r2', reason: 'concurrent treated-cohort change' },
    { reason: 'prior sensitivity changes threshold disposition' },
  ]);
  assert.equal(causalWording, 'withheld');
  const noRival = structuredClone(data.twoPeriod.confounded);
  noRival.concurrentChanges = [];
  assert.equal(reviewTwoPeriod(noRival).identification.disposition, 'hold');
  noRival.plan.priors[1].mean = 2;
  assert.equal(reviewTwoPeriod(noRival).identification.disposition, 'candidate only');
  assert.equal(reviewTwoPeriod({ ...noRival, concurrentChanges: identification.concurrentChanges }).identification.disposition, 'hold');
});

test('checklist revisions and specification holds never invent registration, approval, or researcher choice', () => {
  const [obs, rnd] = receipt.reporting;
  assert.deepEqual([obs.revision, rnd.revision], ['classroom-observation-r2', 'classroom-allocation-r3']);
  assert.equal(obs.approval.disposition, 'reference supplied, unverified');
  assert.deepEqual(rnd.registration, { required: true, reference: null, disposition: 'open' });
  assert.deepEqual(rnd.approval, { required: true, reference: null, disposition: 'open' });
  assert.equal(rnd.authorization, 'not assessed');
  const spec = receipt.specification;
  assert.deepEqual(spec.expectation, { role: 'hypothesis, not observed finding', text: data.specification.expectation });
  assert.deepEqual(spec.inspectedPanel, { records: 2, pretreatment: 0, hasComparison: false });
  assert.deepEqual(spec.strategyReviews.map(s => s.blockers), [
    ['no pretreatment observations', 'no comparison group', 'missing assignment metadata'],
    ['no comparison group', 'missing assignment metadata'],
  ]);
  assert.deepEqual(spec.questions.map(q => [q.id, q.estimand, q.design, q.status]), [
    ['effect', 'Average effect on restart minutes in adopting desks', 'timing', 'open'],
    ['summary', 'Mean logged post-rollout restart minutes', 'post-only', 'feasible for review'],
  ]);
  assert.deepEqual(spec.offered.map(x => x.id), ['post-only', 'conceptual']);
  assert.deepEqual(spec.offered[1].deviations, ['Original inputs missing', 'Alternative measure and setting; not an exact replication']);
  assert.deepEqual(spec.confirmation.candidates.map(x => [x.id, x.revision]), [
    ['post-only', spec.revision], ['conceptual', spec.revision],
  ]);
  assert.equal(spec.confirmation.status, 'awaiting researcher');
  assert.equal(spec.confirmation.selected, null);
});

test('site timing and funnel conversion surface independent capacity losses without clearance', () => {
  const r = receipt.capacity;
  assert.equal(r.nominalCapacity, 120);
  assert.deepEqual(r.scenarios.map(s => [s.expected, s.shortfall]), [[98, 0], [74, 16]]);
  assert.deepEqual(r.scenarios.map(s => [s.sites[1].start, s.sites[1].days]), [['2030-01-05', 6], ['2030-01-08', 3]]);
  assert.equal(r.stages[0].expected, 120);
  near(r.stages[1].expected, 84);
  assert.deepEqual(r.failedAssumptions, ['toy conversion assumption E:4']);
  assert.equal(r.readiness, 'blocked');
  assert.equal(r.clearance, 'not assessed');
});

test('instrument revision and fieldwork preserve accountability, exceptions, and restrictions', () => {
  const r = receipt.fieldwork;
  assert.deepEqual(r.cycles.map(c => c.revision), ['guide-r1', 'guide-r2']);
  assert.equal(r.change.requestReference, 'circle note C:2');
  assert.equal(r.change.approvalOwner, 'school project review lead');
  assert.deepEqual(r.pooling.map(p => [p.id, p.canPoolByVersion]), [['restart score trend', false], ['unchanged access tally', true]]);
  assert.deepEqual(r.fieldwork.conflicts, [data.fieldwork.fieldwork.accounts]);
  assert.equal(r.fieldwork.positionality, data.fieldwork.fieldwork.positionality);
  assert.deepEqual(r.fieldwork.interviewReview, [{ id: 'after-school group', disposition: 'blocked' }]);
  assert.equal(r.fieldwork.authorization, 'none issued');
});

test('offline observing QA checks budget and incompatibility; mask reorders and defers targets', () => {
  const { budget, masked, unknown } = receipt.observing;
  assert.equal(budget.windowMinutes, 60);
  assert.deepEqual(budget.rows.map(r => r.minutes), [29, 34, 26]);
  assert.equal(budget.requestedMinutes, 89);
  assert.equal(budget.compatibleMinutes, 63);
  assert.equal(budget.compatibleOverBudget, true);
  assert.equal(budget.used, 34);
  assert.deepEqual(budget.deferred.map(r => [r.id, r.reason]), [
    ['fictional-patch-c', 'incompatible row'], ['fictional-patch-a', 'time budget'],
  ]);
  assert.deepEqual(masked.proposed, ['fictional-patch-c', 'fictional-patch-a']);
  assert.deepEqual(masked.deferred, [{ id: 'fictional-patch-b', reason: 'flagged grid cell', maskRevision: 'classroom-sky-mask-r2' }]);
  assert.equal(masked.used, 55);
  assert.equal(unknown.decision, 'orientation rejected');
  assert.deepEqual(unknown.proposed, []);
  for (const x of [budget, masked, unknown]) assert.equal(x.scope, 'offline proposal only');
});

test('matching preserves the analysis plan and education outcomes stay distinct from fidelity', () => {
  const match = receipt.balance;
  assert.deepEqual(match.plan, data.matching.plan);
  assert.deepEqual(match.pairs, [['e1', 'u1'], ['e2', 'u2'], ['e3', 'u3']]);
  assert.deepEqual(match.balance.map(b => [b.covariate, b.postSmd, b.status]), [
    ['baseline', 0, 'within threshold'], ['workload', 7, 'imbalanced'],
  ]);
  assert.equal(match.disposition, 'blocked');
  assert.equal(match.causalWording, 'withheld');
  const school = receipt.education;
  assert.deepEqual(school.outOfObjective, ['colors']);
  assert.equal(school.unitError, true);
  assert.deepEqual(school.outcome, { contrast: 1, unit: 'classroom', interpretation: 'descriptive, one independent classroom per arm', interval: null });
  assert.deepEqual(school.fidelity.map(r => [r.id, r.fraction]), [['oak', 0.5], ['elm', 1]]);
});

test('thumbnail recognition, diary missingness and usability help each remain distinct in their decisions', () => {
  const { recognition, diary, usability } = receipt;
  assert.equal(recognition.plan.unitLabel, 'points');
  assert.deepEqual(recognition.plan.variants.map(v => v.placement), ['below title', 'beside score']);
  assert.deepEqual(recognition.scores.map(s => s.correct), [6, 7]);
  assert.equal(recognition.selection, null);
  assert.equal(recognition.disposition, 'revise both');
  const onePassing = structuredClone(data.recognition);
  onePassing.readout.rows[1].correct = 8;
  assert.equal(recognitionPilot(onePassing).selection, 'beside');
  onePassing.readout.sequence = onePassing.plan.sequence;
  assert.throws(() => recognitionPilot(onePassing), /Invalid matched pilot/);
  assert.deepEqual(diary.workload, { entries: 4, minutes: 18 });
  assert.deepEqual([diary.observedParticipants, diary.plannedParticipants, diary.observedParticipantWeeks, diary.scheduledParticipantWeeks], [2, 2, 3, 4]);
  assert.deepEqual(diary.coverage[0].weeks[0], { week: 'w1', observedWorkload: { entries: 2, minutes: 7 } });
  assert.deepEqual(diary.coverage[1].weeks[1], { week: 'w2', observedWorkload: null });
  assert.equal(usability.comparisonBlocked, true);
  assert.ok(usability.confounds.includes('unequal polish'));
  assert.equal(usability.requirement.stimulusRevision, 'toy-catalog-r3');
  assert.deepEqual(usability.requirement.sameTasks, data.usability.tasks);
  assert.deepEqual(usability.observations.map(r => [r.completed, r.unaidedCompletion]), [[true, false], [true, true]]);
  assert.deepEqual(usability.analysisQueue, [{ attempt: 'attempt1', task: 'find', issue: 'Moderator pointed to the search control', route: 'moderation and task-friction review' }]);
});
