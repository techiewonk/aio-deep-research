import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { rankChanges, reviewDialog, reviewLocale, reviewMotion, reviewRefresh, reviewSurvey, traceChange } from '../../../skills/research-pilot-readiness/scripts/check-pilot-change-and-interface-replays.mjs';

const guide = readFileSync(new URL('../../../skills/research-pilot-readiness/assets/pilot-change-and-interface-replays.md', import.meta.url), 'utf8');
const [first, second] = [...guide.matchAll(/^```json\r?\n([\s\S]*?)^```$/gm)].map(match => JSON.parse(match[1]));
const firstTest = (name, run) => test(`F-cb6261cbd078018f ${name}`, run);

firstTest('dialog original: missing name and wrong restore target do not mask Escape pass', () => {
  const { name, initialFocus, containment, dismissal, restoration } = reviewDialog(first.dialog);
  assert.deepEqual({ name, initialFocus, containment, dismissal, restoration }, {
    name: 'missing-name', initialFocus: 'recorded-in-dialog', containment: 'pass',
    dismissal: 'pass', restoration: 'wrong-restore-target',
  });
  assert.equal(reviewDialog({ ...first.dialog, restored: 'open-help' }).restoration, 'pass');
});

firstTest('dialog consolidated: wrong restoration with distinct evidence classes', () => {
  const receipt = reviewDialog(first.dialog);
  assert.equal(receipt.restoration, 'wrong-restore-target');
  assert.deepEqual(receipt.evidence, {
    automated: 'fixture-replay', manualRetest: first.dialog.manualRetest,
    untested: ['Firefox + NVDA', 'Safari + VoiceOver'],
  });
  assert.equal(receipt.evidence.manualRetest.status, 'not-run');
});

firstTest('survey original: pending blocks; mock approval permits the seeded retest', () => {
  const { pending, mockApproval, retest, ...plan } = first.survey;
  const blocked = reviewSurvey({ ...plan, approval: pending, retest });
  assert.equal(blocked.disposition, 'blocked');
  assert.equal(blocked.retest, null);
  const approved = reviewSurvey({ ...plan, approval: mockApproval });
  assert.equal(approved.disposition, 'mock-test-permitted');
  assert.equal(approved.retest, null);
  const observed = reviewSurvey({ ...plan, approval: mockApproval, retest });
  assert.equal(observed.disposition, 'stop-and-revert-in-fixture');
  assert.deepEqual(observed.stop, { metric: 'unit-errors', limit: 2 });
  assert.deepEqual(observed.reversion, { revision: 'survey-r1' });
  assert.deepEqual(observed.retest, retest);
});

firstTest('survey consolidated: approval and observations are revision-bound and separate', () => {
  const { pending, mockApproval, retest, ...plan } = first.survey;
  for (const approval of [pending, { ...mockApproval, revision: 'survey-r1' }, { ...mockApproval, locator: '' }]) {
    assert.equal(reviewSurvey({ ...plan, approval, retest }).disposition, 'blocked');
  }
  const stale = reviewSurvey({ ...plan, approval: mockApproval, retest: { ...retest, revision: 'survey-r1' } });
  assert.equal(stale.retest, null);
  const receipt = reviewSurvey({ ...plan, approval: mockApproval, retest });
  assert.deepEqual(receipt, { ...plan, approval: mockApproval, retest, disposition: 'stop-and-revert-in-fixture' });
});

function checkUsabilityLink() {
  const { issues, proposal, pilot } = first.usability;
  const ranked = rankChanges(first.weights, issues);
  assert.deepEqual(ranked.map(({ id, score }) => [id, score]), [['layout', 18], ['labels', 14], ['hint', 7]]);
  assert.equal(ranked[0].feasible, false);
  const trace = traceChange(ranked, proposal, pilot);
  assert.deepEqual(trace, { ...proposal, sourceLocators: ['toy-ui-r1#duration', 'toy-notes-r1#line-3'], pilot });
  assert.equal(traceChange(ranked, proposal, { ...pilot, revision: 'toy-ui-r1' }), null);
  return ranked;
}

firstTest('usability original: ranked issues preserve infeasible row and link selected pilot check', checkUsabilityLink);
firstTest('usability consolidated (both register criteria): keep infeasibility rationale and source locators', () => {
  const ranked = checkUsabilityLink();
  assert.equal(ranked[0].rationale, 'Layout component unavailable in the pilot fixture');
  assert.deepEqual(ranked[0].locators, ['toy-ui-r1#layout']);
});

firstTest('interview original: unequal impact leads to one question revision with unchanged trace', () => {
  const { issues, proposal, pilot } = first.interview;
  const before = structuredClone(issues);
  const ranked = rankChanges(first.weights, issues);
  assert.deepEqual(ranked.map(({ id, impact, score }) => [id, impact, score]), [['timing', 4, 13], ['examples', 2, 8]]);
  assert.deepEqual(traceChange(ranked, proposal, pilot), {
    issueId: 'timing', item: 'question-2', revision: 'toy-guide-r2',
    sourceLocators: ['toy-transcript-r1#L5-L7', 'toy-transcript-r1#L14'], pilot,
  });
  assert.deepEqual(issues, before);
});

const secondTest = (name, run) => test(`F-f9f0ab0a2c9d28c7 ${name}`, run);

secondTest('slow refresh original: focus disappears during loading and completion stays silent', () => {
  const { refresh, motion } = second;
  assert.deepEqual(reviewRefresh(refresh), {
    build: 'toy-filters-r1', elapsedMs: 2500,
    focus: 'focused-control-removed', completion: 'unannounced-completion',
  });
  const [ready, loading, complete] = refresh.frames;
  assert.equal(reviewRefresh({ ...refresh, frames: [ready, loading, { ...complete, announcement: '8 results' }] })
    .completion, 'announcement-in-trace');
  assert.equal(reviewMotion(motion).transition, 'nonessential-motion-remains');
});

secondTest('locale original: RTL expanded text clips and date stays in base format', () => {
  assert.deepEqual(reviewLocale(second.locale), {
    build: 'toy-enrollment-r1', locale: 'ar-XB (RTL pseudo-locale)', dir: 'rtl', device: '320px phone model',
    consent: 'clipped-consent', date: 'wrong-date-format', untested: ['ar-EG on Android', 'ar-SA on iOS'],
  });
  const { consent, date } = second.locale;
  const alternate = reviewLocale({ ...second.locale, consent: { ...consent, availablePx: 314 },
    date: { ...date, observed: date.expected } });
  assert.equal(alternate.consent, 'fits-in-model');
  assert.equal(alternate.date, 'matches-fixture');
});

secondTest('motion original: equivalent progress status does not excuse a decorative transition', () => {
  const { motion } = second;
  assert.deepEqual(reviewMotion(motion), {
    build: 'toy-filters-r1', status: 'equivalent-status', transition: 'nonessential-motion-remains',
  });
  assert.deepEqual(reviewMotion({ ...motion, reducedTransitionMs: 0, reducedProgressStatus: '' }), {
    build: 'toy-filters-r1', status: 'missing-equivalent-status', transition: 'no-motion-in-model',
  });
});

secondTest('skip-link original (model only): preserve tab order and restoration failure', () => {
  const trace = second.tabTrace;
  assert.equal(trace.browserTarget, 'Firefox (target only)');
  assert.equal(trace.build, first.dialog.build);
  assert.deepEqual(trace.tabOrder, ['skip-to-main', 'open-help', 'footer-help']);
  assert.equal(trace.afterSkip, 'main');
  assert.deepEqual(trace.dialogTabOrder, ['dialog-close', 'dialog-cancel']);
  assert.equal(reviewDialog({ ...first.dialog, restored: trace.afterEscape }).restoration, 'wrong-restore-target');
  assert.equal(trace.screenReader, 'untested');
});

secondTest('dialog consolidated (refresh and skip-link units): distinguish evidence and retain restoration failure', () => {
  const traced = reviewDialog({ ...first.dialog, restored: second.tabTrace.afterEscape });
  assert.equal(traced.restoration, 'wrong-restore-target');
  assert.equal(traced.evidence.automated, 'fixture-replay');
  assert.equal(traced.evidence.manualRetest.status, 'not-run');
  assert.deepEqual(traced.evidence.untested, ['Firefox + NVDA', 'Safari + VoiceOver']);
});
