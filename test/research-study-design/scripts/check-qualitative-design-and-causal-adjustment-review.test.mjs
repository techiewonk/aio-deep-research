import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reviewQualitative, reviewEmpirical, reviewDiscovery, reviewToyAdjustment } from '../../../skills/research-study-design/scripts/check-qualitative-design-and-causal-adjustment-review.mjs';

const markdown = readFileSync(new URL('../../../skills/research-study-design/assets/qualitative-design-and-causal-adjustment-review.md', import.meta.url), 'utf8');
const blocks = [...markdown.matchAll(/^```qualitative-design-and-causal-adjustment-review\r?\n([\s\S]*?)^```$/gm)];
assert.equal(blocks.length, 1);
const fixture = JSON.parse(blocks[0][1]);
const f1 = 'F-7e92e0c836e90a51';

function assertMethods(receipt) {
  assert.deepEqual(receipt.approaches.map(({ id, tradition, checks }) => [id, tradition, checks]), [
    ['experience', 'phenomenology', ['reflexive memo', 'source-linked readings']],
    ['process', 'grounded theory', ['constant comparison of incidents', 'negative-case review of emerging categories']],
  ]);
  assert.match(receipt.approaches[0].rationale, /meaning of restarting/);
  assert.match(receipt.approaches[1].rationale, /how resumption routines form/);
}

function assertPromptLink(receipt) {
  assert.equal(receipt.pilot.status, 'linked-synthetic-revision');
  assert.deepEqual(receipt.pilot.responses.map(q => [q.id, q.stance]), [['q1', 'supports'], ['q6', 'contrary']]);
  assert.deepEqual(receipt.pilot.revision, {
    id: 'p1', revision: 'guide-r2', trigger: 'q6',
    text: 'What difference, if any, did the cue make when you started and when you resumed?',
  });
}

function assertScope(receipt) {
  assert.equal(receipt.identification, 'blocked-missing-pretreatment');
  assert.equal(receipt.hypothesis, 'A cue reduces restart time relative to no cue.');
  assert.deepEqual(receipt.syntheticConfirmation, {
    revision: 'spec-r2', scope: 'descriptive-post-only', source: 'post-only toy desk log',
    deviation: 'Archived baseline unavailable; substitute observed post-only desk times.',
  });
}

test(`${f1} a57b878f original: retain repeated excerpts and contrary case without corroboration`, () => {
  const { evidence } = reviewQualitative(fixture.qualitative);
  assert.deepEqual(evidence.quotes, fixture.qualitative.quotes);
  assert.deepEqual(evidence.quotes.filter(q => q.stance === 'supports').map(q => q.locator), ['A:1', 'A:2', 'A:3', 'A:4', 'A:5']);
  assert.deepEqual(evidence.contrary, [fixture.qualitative.quotes[5]]);
  assert.equal(evidence.participantCount, 2);
  assert.equal(evidence.crossParticipantSupport, 'not-observed');
});

test(`${f1} a57b878f consolidated: either missing participatory condition rejects; one supporting person`, () => {
  for (const missing of ['interpretationRole', 'participantAccess']) {
    const participatory = { participantAccess: true, interpretationRole: true, [missing]: false };
    const result = reviewQualitative({ ...fixture.qualitative, participatory });
    assert.deepEqual(result.participation, { status: 'reject', missing: [missing] });
    assert.deepEqual(result.evidence.supportingParticipants, ['toy-a']);
  }
  assert.equal(reviewQualitative({ ...fixture.qualitative, participatory: { participantAccess: true, interpretationRole: true } }).participation.status, 'eligible-for-consideration');
});

test(`${f1} b17d6639 original: justify traditions and different credibility checks`, () => {
  assertMethods(reviewQualitative(fixture.qualitative));
});

test(`${f1} b17d6639 consolidated: distinct approaches with a contradiction-triggered revision`, () => {
  const receipt = reviewQualitative(fixture.qualitative);
  assertMethods(receipt);
  assertPromptLink(receipt);
});

test(`${f1} d29a2a10 original: guide, pilot contradiction, codebook revision, and interpretation checks`, () => {
  const receipt = reviewQualitative(fixture.qualitative);
  assertMethods(receipt);
  assertPromptLink(receipt);
  assert.deepEqual(receipt.pilot.prompt, { id: 'p1', revision: 'guide-r1', text: 'How did the cue help?' });
  assert.deepEqual(receipt.pilot.codebook, { before: 'codes-r1: cue as facilitator',
    after: 'codes-r2: separate initial cue use from resumption barriers', trigger: 'q6' });
});

test(`${f1} d29a2a10 consolidated: distinct approaches and specific supported prompt change`, () => {
  const receipt = reviewQualitative(fixture.qualitative);
  assertMethods(receipt);
  assertPromptLink(receipt);
  const unlinked = structuredClone(fixture.qualitative);
  unlinked.pilot.responses = ['q1'];
  assert.equal(reviewQualitative(unlinked).pilot.status, 'open');
  assert.equal(reviewQualitative(unlinked).pilot.revision, null);
  delete unlinked.pilot;
  assert.equal(reviewQualitative(unlinked).pilot.status, 'open');
});

test(`${f1} 2a1fb2e8 original: infeasible source, feasible surrogate, and unresolved limits`, () => {
  const receipt = reviewEmpirical(fixture.empirical);
  assertScope(receipt);
  assert.equal(receipt.intendedSource, 'archived desk panel with baseline restart times');
  assert.deepEqual(receipt.surrogate.rows, [{ desk: 'toy-east', minutes: 6 }, { desk: 'toy-west', minutes: 9 }]);
  assert.deepEqual(receipt.unknowns, ['baseline desk differences', 'change over time']);
});

test(`${f1} 2a1fb2e8 consolidated: no pretreatment; keep hypothesis and review only revised feasible scope`, () => {
  const record = structuredClone(fixture.empirical);
  assertScope(reviewEmpirical(record));
  record.review.scope = 'causal-effect';
  assert.equal(reviewEmpirical(record).syntheticConfirmation, null);
  record.review = null;
  assert.equal(reviewEmpirical(record).syntheticConfirmation, null);
});

const f2 = 'F-7f3b44d84396ce2c';

test(`${f2} f047e455 original: one answerable question, one provisional; only exact reviewed intent handed off`, () => {
  const record = structuredClone(fixture.empirical);
  const result = reviewDiscovery(record);
  assert.deepEqual(result.availability.map(({ id, status, missing }) => [id, status, missing]), [
    ['observed', 'answerable-descriptively', null], ['effect', 'provisional', 'pretreatment records'],
  ]);
  assert.deepEqual(result.handoff, [{ id: 'background', question: 'observed', kind: 'literature',
    query: 'Reporting post-only restart-time logs' }]);
  assert.equal(result.searches, 'not-performed');
  record.discovery.intents[0].query = 'Unreviewed replacement';
  assert.deepEqual(reviewDiscovery(record).handoff, []);
});

test(`${f2} f047e455 consolidated: current descriptive-only scope with deviation; no causal confirmation`, () => {
  const record = structuredClone(fixture.empirical);
  assertScope(reviewDiscovery(record).specification);
  record.discovery.review.revision = 'spec-r1';
  assert.deepEqual(reviewDiscovery(record).handoff, []);
  assertScope(reviewDiscovery(record).specification);
  record.surrogate.rows = [];
  assert.equal(reviewDiscovery(record).availability[0].status, 'provisional');
  assert.equal(reviewDiscovery(record).specification.syntheticConfirmation, null);
});

function assertReopened(receipt) {
  assert.equal(receipt.revision, 'graph-r2');
  assert.equal(receipt.validity.status, 'reopen-stale-adjustment');
  assert.equal(receipt.validity.totalEffectWording, 'blocked');
}

test(`${f2} 148a71e1 original: post-exposure mediator and collider rejected for the total effect`, () => {
  const result = reviewToyAdjustment(fixture.adjustment, ['C', 'M', 'R']);
  assert.equal(result.estimand, 'toy-desk total effect of X on Y');
  assert.deepEqual(result.roles.M, { timing: 'post-exposure', role: 'mediator',
    rationale: 'Would remove the X -> M -> Y route from the total effect' });
  assert.deepEqual(result.roles.R, { timing: 'post-exposure', role: 'collider', rationale: 'Would open X -> R <- U -> Y' });
  assert.deepEqual(result.plannedCheck, { status: 'reject', missing: [], excluded: [
    { node: 'M', reason: result.roles.M.rationale }, { node: 'R', reason: result.roles.R.rationale },
  ] });
});

test(`${f2} 148a71e1 consolidated: new collider makes prior adjustment stale and blocks wording`, () => {
  const result = reviewToyAdjustment(fixture.adjustment);
  assertReopened(result);
  assert.equal(result.roles.R.role, 'collider');
  assert.deepEqual(result.plannedCheck.excluded, [{ node: 'R', reason: 'Would open X -> R <- U -> Y' }]);
});

test(`${f2} 1a9610f9 original: graph revision invalidates prior control decision, not just graph label`, () => {
  const { previous } = fixture.adjustment;
  const baseline = reviewToyAdjustment({ ...fixture.adjustment, current: previous });
  assert.equal(baseline.plannedCheck.status, 'valid-in-toy-graph-only');
  assert.equal(baseline.roles.R.role, 'confounder');
  const revised = reviewToyAdjustment(fixture.adjustment);
  assertReopened(revised);
  assert.equal(revised.plannedCheck.status, 'reject');
  assert.equal(revised.validity.timingAudit.observed, null);
  const current = { ...fixture.adjustment.current, revision: previous.revision };
  assert.equal(reviewToyAdjustment({ ...fixture.adjustment, current }).validity.status, 'reopen-stale-adjustment');
});

test(`${f2} 1a9610f9 consolidated: remove collider without clearing stale review or causal wording`, () => {
  const result = reviewToyAdjustment(fixture.adjustment, ['C']);
  assertReopened(result);
  assert.equal(result.plannedCheck.status, 'valid-in-toy-graph-only');
});

test(`${f2} 2f78de02 original: C blocks backdoor; neither mediator nor collider improves adjustment`, () => {
  const result = reviewToyAdjustment(fixture.adjustment, ['C']);
  assert.deepEqual(result.candidate, ['C']);
  assert.deepEqual(result.roles.C, { timing: 'pre-exposure', role: 'confounder', rationale: 'Blocks X <- C -> Y' });
  assert.equal(result.roles.M.role, 'mediator');
  assert.deepEqual(result.plannedCheck, { status: 'valid-in-toy-graph-only', missing: [], excluded: [] });
  assert.deepEqual(reviewToyAdjustment(fixture.adjustment, []).plannedCheck.missing, ['C']);
  assert.deepEqual(reviewToyAdjustment(fixture.adjustment, ['C', 'R']).plannedCheck, {
    status: 'reject', missing: [], excluded: [{ node: 'R', reason: 'Would open X -> R <- U -> Y' }],
  });
});

test(`${f2} 2f78de02 consolidated: collider revision reopens review; unsupported graphs remain blocked`, () => {
  assertReopened(reviewToyAdjustment(fixture.adjustment));
  const record = structuredClone(fixture.adjustment);
  record.current.edges.pop();
  const result = reviewToyAdjustment(record);
  assert.equal(result.candidate, null);
  assert.equal(result.validity.totalEffectWording, 'blocked');
});
