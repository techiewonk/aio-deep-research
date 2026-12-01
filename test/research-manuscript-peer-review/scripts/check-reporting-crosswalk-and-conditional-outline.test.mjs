import assert from 'node:assert/strict';
import test from 'node:test';
import { criteriaPin, outlineRevision, renderRevision, reviewOutline, reviewReporting } from
  '../../../skills/research-manuscript-peer-review/scripts/check-reporting-crosswalk-and-conditional-outline.mjs';

const body = quote => ({ region: 'body', quote });
const heading = body('## Methods');
const allocation = body('A shuffled card selected each puzzle activity.');
const flow = { region: 'figure', quote: 'Figure 1. Twelve fictional participants began; eleven returned their puzzle.' };
const abstract = { region: 'graphical-abstract', quote: 'Puzzle completion was recorded at ten minutes.' };
const fixedWindow = body('The puzzle activity ran for a fixed ten minutes without an interim review.');
const moveSpacer = body('Participants used a common puzzle sheet.');
const render = (design, pages) => {
  const result = { design, window: 'fixed', pages };
  return { ...result, revision: renderRevision(result) };
};
const locate = (render, page, line) => ({ revision: render.revision, page, line, ...render.pages[page - 1][line - 1] });
const checklist = (prior, items) => ({ revision: prior.revision, rulePin: criteriaPin,
  countersigners: ['fictional-checker', 'fictional-second-checker'], items });
const evidence = (id, locator) => ({ id, locator, kind: 'evidence' });
const approveOutline = (design, items) => {
  const revision = outlineRevision(design, items);
  return { revision, items, decision: { revision, status: 'approved', reviewer: 'fictional-outline-checker' } };
};
const prior = render('trial', [[heading, allocation, fixedWindow, flow], [abstract]]);
const final = render('trial', [[heading, fixedWindow, moveSpacer], [flow, abstract]]);
const priorChecklist = checklist(prior, [
  { id: 'flow', locator: locate(prior, 1, 4) }, { id: 'allocation', locator: locate(prior, 1, 2) },
]);
const fixture = { rulePin: criteriaPin, prior, final, priorChecklist, currentChecks: [
  { id: 'early-stop', kind: 'not-applicable', locator: locate(final, 1, 2) },
  evidence('outcome-window', locate(final, 2, 2)),
] };
const report = reviewReporting(fixture);
const rows = Object.fromEntries(report.items.map(item => [item.id, item]));

// Four original checks in fragment one.
test('countersigned figure locator is stale after pagination changes', () => {
  assert.equal(rows.flow.state, 'open');
  assert.equal(rows.flow.reason, 'locator-moved-recheck');
  assert.equal(rows.flow.locator, null);
  assert.deepEqual(rows.flow.priorLocator, locate(prior, 1, 4));
  assert.deepEqual(rows.flow.candidate, locate(final, 2, 1));
});

test('new revision removes checked paragraph and unsupported N/A requests rationale', () => {
  assert.deepEqual(rows.allocation.priorLocator, locate(prior, 1, 2));
  assert.equal(rows.allocation.reason, 'prior-passage-absent');
  assert.equal(rows.allocation.locator, null);
  assert.equal(rows['early-stop'].reason, 'unsupported-na');
  assert.match(rows['early-stop'].closureCheck, /justified N\/A/u);
  assert.deepEqual(rows['early-stop'].candidate, locate(final, 1, 2));
});

test('fictional venue disallows a graphical abstract as sole evidence for the outcome window', () => {
  const item = rows['outcome-window'];
  assert.equal(item.state, 'open');
  assert.equal(item.reason, 'venue-location-not-allowed');
  assert.deepEqual(item.allowedRegions, ['body']);
  assert.deepEqual(item.candidate, locate(final, 2, 2));
  assert.equal(item.locator, null);
});

test('fresh confirmation locates trial flow without closing unreported allocation', () => {
  const rechecked = reviewReporting({ ...fixture, currentChecks: [...fixture.currentChecks, evidence('flow', locate(final, 2, 1))] });
  assert.equal(rechecked.status, 'open');
  assert.equal(rechecked.items[0].status, 'reported');
  assert.deepEqual(rechecked.items[0].locator, locate(final, 2, 1));
  assert.equal(rechecked.items[1].status, 'unreported');
  assert.equal(rechecked.items[1].state, 'open');
});

// Four original checks in fragment two.
test('generic Methods heading does not answer missing-analysis handling', () => {
  const item = reviewReporting({ ...fixture, currentChecks: [evidence('analysis-handling', locate(final, 1, 1))] })
    .items.find(({ id }) => id === 'analysis-handling');
  assert.equal(item.status, 'unreported');
  assert.equal(item.reason, 'invalid-or-nonsubstantive-locator');
  assert.equal(item.locator, null);
  assert.match(item.closureCheck, /author.*missing observations/u);
});

test('observational confounding placeholder is pending without final prose', () => {
  const outline = render('observational', [[body('[TODO] Identify potential confounders.')]]);
  const submitted = render('observational', [[heading, moveSpacer]]);
  const obs = reviewReporting({ rulePin: criteriaPin, prior: outline, final: submitted,
    priorChecklist: checklist(outline, []), approvedOutline: approveOutline('observational', ['confounding']) });
  assert.equal(obs.finalRevision, submitted.revision);
  assert.deepEqual(obs.items.map(({ id, state, status, reason, locator }) => [id, state, status, reason, locator]), [
    ['confounding', 'open', 'pending', 'outline-placeholder-only', null],
  ]);
});

test('outline approval does not survive removal of the sole allocation paragraph', () => {
  const approvedOutline = approveOutline('trial', ['allocation']);
  const fromApprovedOutline = reviewReporting({ ...fixture, approvedOutline });
  assert.throws(() => reviewReporting({ ...fixture, approvedOutline: { ...approvedOutline, items: ['flow'] } }), /outline approval/u);
  const allocationReview = fromApprovedOutline.items.find(({ id }) => id === 'allocation');
  assert.equal(fromApprovedOutline.finalRevision, final.revision);
  assert.notEqual(fromApprovedOutline.priorRevision, final.revision);
  assert.deepEqual(allocationReview.priorLocator, locate(prior, 1, 2));
  assert.equal(allocationReview.state, 'open');
  assert.equal(allocationReview.reason, 'prior-passage-absent');
  assert.equal(allocationReview.locator, null);
  assert.ok(!final.pages.flat().some(({ quote }) => quote === allocation.quote));
});

const descriptive = { objective: 'descriptive' };
const causal = { objective: 'causal', comparator: { mention: 'Compare against a usual activity.' } };
test('conditional outline original: descriptive N/A and causal partial do not excuse recruitment', () => {
  assert.deepEqual(reviewOutline(descriptive).findings.map(({ id, status }) => [id, status]), [
    ['identification', 'inapplicable'], ['recruitment', 'absent'],
  ]);
  assert.deepEqual(reviewOutline(causal).findings.map(({ id, status }) => [id, status]), [
    ['identification', 'partial'], ['recruitment', 'absent'],
  ]);
});

// This one consolidated assertion genuinely applies to all seven reporting units.
test('reporting consolidated: three open findings, pinned rule, distinct requests', () => {
  assert.equal(report.status, 'open');
  assert.equal(report.criteriaPin, criteriaPin);
  assert.match(report.criteriaPin, /^[a-f0-9]{64}$/u);
  assert.deepEqual([rows.allocation, rows.flow, rows['early-stop']].map(({ state, reason, criteriaPin, closureCheck }) =>
    [state, reason, criteriaPin, closureCheck]), [
    ['open', 'prior-passage-absent', criteriaPin, 'Supply the final Methods passage describing allocation.'],
    ['open', 'locator-moved-recheck', criteriaPin, 'Recheck the participant flow at its current location in the final body or numbered figure.'],
    ['open', 'unsupported-na', criteriaPin, 'Supply the stopping rules or a justified N/A with a final passage documenting a fixed window.'],
  ]);
});

test('outline consolidated: identification is scope-dependent and recruitment gets its own request', () => {
  const a = reviewOutline(descriptive);
  const b = reviewOutline(causal);
  assert.match(a.findings[0].nextCheck, /does not estimate a causal contrast/u);
  assert.equal(a.findings[0].status, 'inapplicable');
  assert.equal(b.findings[0].status, 'partial');
  assert.match(b.findings[0].nextCheck, /comparator group.*selected/u);
  for (const reviewed of [a, b]) {
    assert.equal(reviewed.findings[1].id, 'recruitment');
    assert.equal(reviewed.findings[1].status, 'absent');
    assert.match(reviewed.findings[1].nextCheck, /population.*recruitment approach/u);
  }
});

test('stale approvals and locators cannot be passed off as current', () => {
  assert.throws(() => reviewReporting({ ...fixture, rulePin: 'stale' }), /criteria pin/u);
  assert.throws(() => reviewReporting({ ...fixture, final: { ...final, revision: prior.revision } }), /revision mismatch/u);
  assert.throws(() => reviewReporting({ ...fixture, priorChecklist: { ...priorChecklist, revision: final.revision } }), /countersignature/u);
  const stale = reviewReporting({ ...fixture, currentChecks: [evidence('flow', locate(prior, 1, 4))] });
  assert.equal(stale.items[0].state, 'open');
  assert.equal(stale.items[0].locator, null);
});

test('a scoped N/A requires both rationale and current support', () => {
  const rationale = 'The stated fixed window has no interim decision point.';
  const na = (locator, value) => reviewReporting({ ...fixture, currentChecks: [
    { id: 'early-stop', kind: 'not-applicable', rationale: value, locator },
  ] }).items.find(({ id }) => id === 'early-stop');
  assert.equal(na(locate(prior, 1, 3), rationale).reason, 'unsupported-na');
  assert.equal(na(locate(final, 1, 2), '').reason, 'unsupported-na');
  assert.equal(na(locate(final, 1, 2), rationale).status, 'inapplicable');
});
