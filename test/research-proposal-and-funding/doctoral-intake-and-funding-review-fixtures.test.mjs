import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reviewAmendedApplication } from '../../skills/research-proposal-and-funding/scripts/check-amended-application-preflight.mjs';
import { reviewDoctoral, reconcileAward, reviewTwoYear, reviewResubmission } from '../../skills/research-proposal-and-funding/scripts/check-doctoral-intake-and-funding-review-fixtures.mjs';

const assets = new URL('../../skills/research-proposal-and-funding/assets/', import.meta.url);
const source = readFileSync(new URL('doctoral-intake-and-funding-review-fixtures.md', assets), 'utf8').replace(/\r\n/g, '\n');
function fixture(name) {
  const matches = [...source.matchAll(/^```json ([\w-]+)\n([\s\S]*?)\n```$/gm)].filter(match => match[1] === name);
  assert.equal(matches.length, 1, name);
  return JSON.parse(matches[0][2]);
}

function observePinnedAmendment() {
  const packet = readFileSync(new URL('amended-application-preflight.md', assets));
  const result = reviewAmendedApplication(packet);
  assert.equal(result.status, 'blocked');
  assert.equal(result.draft.status, 'unsent');
  assert.equal(result.previousCheck.recordedResult, 'passed');
  assert.equal(result.previousCheck.status, 'stale');
  assert.equal(result.previousCheck.callSha256, result.originalCall.sha256);
  assert.equal(result.previousCheck.draftSha256, result.draft.sha256);
  assert.notEqual(result.previousCheck.callSha256, result.amendedCall.sha256);
  assert.deepEqual(result.changes.map(({ code, before, after, observed }) => ({ code, before, after, observed })), [
    { code: 'page-cap-changed', before: { clause: '4.1', pages: 8, text: 'The narrative must not exceed 8 pages.' },
      after: { clause: '4.1', pages: 6, text: 'The narrative must not exceed 6 pages.' }, observed: { narrativePages: 7, excessPages: 1 } },
    { code: 'declaration-added', before: null,
      after: { clause: '4.2', text: 'Declare any donated materials, or state that none were received.' }, observed: { declaration: null } },
  ]);
}

function observeDoctoralRouting() {
  const { admissions, confirmation } = fixture('doctoral-intake');
  const intake = reviewDoctoral(admissions);
  assert.equal(intake.queue, 'application');
  assert.equal(reviewDoctoral(confirmation).queue, 'progression-review');
  assert.deepEqual(intake.holds, ['language-rule-unknown', 'outline-decision-open']);
  assert.deepEqual(intake.findings, [
    { code: 'unsupported-fit' }, { code: 'infeasible-objective', monthsNeeded: 8, monthsAvailable: 4 },
  ]);
}

test('F-8e2408ed412e37d6 d13c13a original: missing language and exact-scope outline gate', () => {
  const { admissions } = fixture('doctoral-intake');
  const intake = reviewDoctoral(admissions);
  assert.equal(intake.drafting, 'held');
  assert.deepEqual(intake.scope, ['Paper Path Institute', 'brief-1', 'admissions', 'Paper shelf labels', ['Question', 'Plan']]);
  assert.equal(intake.scopedDecision, null);
  const decision = { actor: 'fictional-applicant', status: 'approved', scope: intake.scope };
  assert.deepEqual(reviewDoctoral({ ...admissions, decision }).holds, ['language-rule-unknown']);
  const completedBrief = { ...admissions, brief: { ...admissions.brief, revision: 'brief-1b', language: 'English' } };
  const revised = reviewDoctoral({ ...completedBrief, decision });
  assert.deepEqual(revised.holds, ['outline-decision-open']);
  const revisedDecision = { ...decision, scope: revised.scope };
  assert.equal(reviewDoctoral({ ...completedBrief, decision: revisedDecision }).drafting, 'outline-gate-clear');
  assert.deepEqual(reviewDoctoral({ ...completedBrief, decision: revisedDecision, topic: 'Ink colors' }).holds, ['outline-decision-open']);
});
test('F-8e2408ed412e37d6 d13c13a consolidated: routes, open items, unsupported fit and infeasible objectives', observeDoctoralRouting);

test('F-8e2408ed412e37d6 dd3a081 original: alternative program order, language and placeholder', () => {
  const { confirmation } = fixture('doctoral-intake');
  const result = reviewDoctoral(confirmation);
  assert.deepEqual(result.scopedDecision, confirmation.decision);
  assert.deepEqual(result.holds, []);
  assert.equal(confirmation.language, 'French');
  assert.deepEqual(result.scope.at(-1), ['Method', 'Question']);
  assert.deepEqual(result.findings, [{ code: 'citation-placeholder', at: 'Method paragraph 2' }]);
  assert.equal(result.submission, 'not-assessed');
  assert.deepEqual(reviewDoctoral({ ...confirmation, language: 'English', outline: ['Question', 'Method'] }).holds,
    ['language-mismatch', 'outline-order-mismatch', 'outline-decision-open']);
});
test('F-8e2408ed412e37d6 dd3a081 consolidated: routes, open items, unsupported fit and infeasible objectives', observeDoctoralRouting);

test('F-8e2408ed412e37d6 355be2b original: two dated milestones and open spending claim', () => {
  const result = reconcileAward(fixture('award'));
  assert.equal(result.terms.dated, '2031-01-12');
  assert.equal(result.terms.revision, 'terms-1');
  assert.equal(result.report.revision, 'report-1');
  assert.deepEqual(result.milestones, [
    { term: { id: 'labels', clause: '2.1', due: '2031-03-01', artifact: 'label-sheet' },
      evidence: { milestone: 'labels', artifact: 'label-sheet', revision: 'sheet-1' }, status: 'supported-in-packet' },
    { term: { id: 'review', clause: '2.2', due: '2031-04-01', artifact: 'review-notes' },
      evidence: null, status: 'unsupported-completion' },
  ]);
  assert.deepEqual(result.budget, { line: 'printing', clause: '3.1', planned: 40, recorded: 47, variance: 7, status: 'budget-variance' });
  assert.deepEqual(result.spending, { id: 'print-fee', units: 7, receipt: null, owner: 'fictional-reporting-owner', status: 'held-for-owner-review' });
});
test('F-8e2408ed412e37d6 355be2b consolidated: one unsupported completion, one variance, and owner routing', () => {
  const exercise = fixture('award');
  const result = reconcileAward(exercise);
  assert.equal(result.terms.dated, exercise.terms.dated);
  assert.deepEqual(result.milestones.filter(row => row.status === 'unsupported-completion').map(row => row.term.id), ['review']);
  assert.equal(result.budget.status, 'budget-variance');
  exercise.report.spending.recorded = 40;
  const noVariance = reconcileAward(exercise);
  assert.equal(noVariance.budget.status, 'matches-plan');
  assert.equal(noVariance.spending.owner, 'fictional-reporting-owner');
  assert.equal(noVariance.spending.status, 'held-for-owner-review');
});

test('F-8e2408ed412e37d6 0360c41 original: annual ceiling, stale rate, missing annex and separate eligibility', () => {
  const result = reviewTwoYear(fixture('two-year'));
  assert.equal(result.call.revision, 'v2');
  assert.equal(result.call.amends, 'v1');
  assert.equal(result.call.dated, '2031-02-03');
  assert.equal(result.draft.status, 'unsent');
  assert.deepEqual(result.findings, [
    { code: 'year-ceiling-breach', year: 2, clause: '3.2', ceiling: 60, units: 68 },
    { code: 'stale-or-missing-rate-evidence', clause: '3.3', expected: { id: 'printing-rate', revision: 'rate-2' }, observed: { id: 'printing-rate', revision: 'rate-1' } },
    { code: 'missing-annex', clause: '4.3', id: 'schedule' },
  ]);
  assert.equal(result.rubricFit, 'aligned');
  assert.equal(result.eligibility, 'open-missing-evidence');
});
test('F-8e2408ed412e37d6 0360c41 consolidated: exact pinned amendment differences', observePinnedAmendment);

function expectedPin(record) {
  return { id: record.id, revision: record.revision, sha256: createHash('sha256').update(JSON.stringify(record)).digest('hex') };
}

test('F-965907a2cada8972 03c22e6 original: rerun with new cap, verify correction, preserve unrelated concern', () => {
  const exercise = fixture('resubmission');
  const result = reviewResubmission(exercise, 'corrected');
  assert.deepEqual(result.previousCall, expectedPin(exercise.previousCall));
  assert.deepEqual(result.call, expectedPin(exercise.call));
  assert.deepEqual(result.draft, { ...expectedPin(exercise.drafts.corrected), status: 'unsent' });
  assert.deepEqual(result.findings, [{ code: 'over-current-page-cap', priorCap: 8, currentCap: 6, pages: 7 }]);
  const [oldLayout, correctedLayout] = exercise.records;
  assert.deepEqual(result.annexes[0], { requirement: { clause: '5.1', ref: ['layout', 'v2'], form: 'layout-summary' }, evidence: expectedPin(correctedLayout) });
  assert.deepEqual(result.concerns, [
    { prior: exercise.priorReview.concerns[0], historical: expectedPin(oldLayout), current: expectedPin(correctedLayout), status: 'resolved-in-packet' },
    { prior: exercise.priorReview.concerns[1], historical: null, current: null, status: 'open' },
  ]);
  correctedLayout.form = 'missing-key';
  const wrongForm = reviewResubmission(exercise, 'corrected');
  assert.equal(wrongForm.annexes[0].evidence, null);
  assert.equal(wrongForm.concerns[0].status, 'open');
});
test('F-965907a2cada8972 03c22e6 consolidated: exact pinned amendment differences', observePinnedAmendment);

test('F-965907a2cada8972 09d3675 original: preserve evidence and hold inconsistent scored milestone', () => {
  const exercise = fixture('resubmission');
  const before = JSON.stringify(exercise);
  const result = reviewResubmission(exercise, 'milestone');
  assert.equal(result.concerns[0].status, 'resolved-in-packet');
  assert.deepEqual(result.concerns[0].historical, expectedPin(exercise.records[0]));
  assert.deepEqual(result.concerns[0].current, expectedPin(exercise.records[1]));
  assert.deepEqual(result.findings, [{ code: 'scored-milestone-inconsistent', scoring: { id: 'sample', criterion: 'C2', weight: 40 },
    narrativeDue: '2031-06-10', evidence: { ...expectedPin(exercise.records[4]), due: '2031-05-10' }, status: 'open' }]);
  assert.equal(JSON.stringify(exercise), before);
});
test('F-965907a2cada8972 09d3675 consolidated: exact pinned amendment differences', observePinnedAmendment);

test('F-965907a2cada8972 0cf5726 original: profile rejects the other cover and stale aim evidence', () => {
  const exercise = fixture('resubmission');
  assert.deepEqual(Object.keys(exercise.call.profiles), ['planning', 'demonstration']);
  assert.equal(exercise.call.profiles.demonstration.cover, 'demo-cover');
  const result = reviewResubmission(exercise, 'subtype');
  assert.equal(result.subtype, 'planning');
  assert.deepEqual(result.findings, [
    { code: 'wrong-cover-sheet', expected: 'planning-cover', observed: 'demo-cover' },
    { code: 'scored-aim-evidence-link-mismatch', scoring: { id: 'sample', criterion: 'C2', weight: 40 },
      expected: expectedPin(exercise.records[4]), linked: ['sample-note', 'v1'], status: 'open' },
  ]);
});
test('F-965907a2cada8972 0cf5726 consolidated: exact pinned amendment differences', observePinnedAmendment);

test('F-965907a2cada8972 115717c original: newly required annex and claimed revision absent', () => {
  const exercise = fixture('resubmission');
  const result = reviewResubmission(exercise, 'claimed');
  assert.deepEqual(result.priorReview, { ...expectedPin(exercise.priorReview), status: 'stale' });
  assert.deepEqual(result.packet, [expectedPin(exercise.records[0]), expectedPin(exercise.records[4])]);
  assert.deepEqual(result.findings, [
    { code: 'annex-revision-or-form-missing', clause: '5.1', ref: ['layout', 'v2'], observed: [expectedPin(exercise.records[0])] },
    { code: 'new-annex-missing', clause: '5.2', ref: ['materials', 'v1'], observed: [] },
    { code: 'claimed-revision-absent', ref: ['layout', 'v2'], status: 'open' },
  ]);
  assert.equal(result.concerns[0].status, 'open');
});
test('F-965907a2cada8972 115717c consolidated: exact pinned amendment differences', observePinnedAmendment);
