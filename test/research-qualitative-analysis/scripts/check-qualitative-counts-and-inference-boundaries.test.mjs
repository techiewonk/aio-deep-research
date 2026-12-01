import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  adoptionLedger, feedbackFollowup, frictionReceipt, interpretiveReview, letterAudit, opportunityCheck,
  themeMatrix, transcriptReview,
} from '../../../skills/research-qualitative-analysis/scripts/check-qualitative-counts-and-inference-boundaries.mjs';

const asset = new URL('../../../skills/research-qualitative-analysis/assets/qualitative-counts-and-inference-boundaries.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').matchAll(/^```qualitative-boundaries-v1\r?\n([\s\S]*?)^```$/gm)];
assert.equal(blocks.length, 1);
const data = JSON.parse(blocks[0][1]);

test('theme matrix counts eligible participants, preserves ancestry and separates contrary evidence from inference', () => {
  const result = themeMatrix(data);
  assert.equal(data.participants.length, 5);
  assert.equal(data.excerpts[0].text, data.excerpts[3].text);
  assert.deepEqual(result.segments.map(row => [row.segment, row.eligible]), [['north', 2], ['south', 1]]);
  assert.deepEqual(result.segments.map(row => row.themes[0]), [
    { theme: 'find-room', support: 2, contrary: 0, contraryExcerpts: [], confidence: 'corroborated-in-segment' },
    { theme: 'find-room', support: 0, contrary: 1, contraryExcerpts: ['e6'], confidence: 'no-support' },
  ]);
  assert.deepEqual(result.ancestry.slice(0, 5).map(({ id, participant, cluster, theme }) => [id, participant, cluster, theme]), [
    ['e1', 'p1', 'locations', 'find-room'], ['e2', 'p1', 'locations', 'find-room'],
    ['e3', 'p1', 'locations', 'find-room'], ['e4', 'p1', 'locations', 'find-room'], ['e5', 'p2', 'locations', 'find-room'],
  ]);
  assert.deepEqual(result.groupThemes, ['find-room']);
  assert.deepEqual(result.singleSignals, ['entry-noise']);
  assert.deepEqual(result.inferredNeeds, [{ theme: 'find-room', hypothesis: 'A printed map might help.', basis: ['e1', 'e5'] }]);
  assert.deepEqual(result.followUp, [{ segment: 'south', action: 'seek another eligible interview', status: 'proposed' }]);
  assert.deepEqual(result.coding, { unit: 'e2', ratings: [['coder-a', 'locations'], ['coder-b', 'signage']],
    disagreement: true, adjudication: null });
  assert.equal(result.ancestry.find(row => row.id === 'e2').resolvedTheme, null);
});

test('partial timing and speaker attribution withhold shares; proposal resolves only to the pinned topic boundary', () => {
  const result = transcriptReview(data.transcript);
  assert.deepEqual(result, { coverage: { total: 4, timed: 3, named: 3, joint: 3 }, overlaps: [['t1', 't2']], shares: null,
    proposedItems: [{ revision: 'meeting/1', topic: 'signage', turns: ['t3', 't4'], reason: 'distinct work topic', authority: 'unconfirmed' }] });
  assert.deepEqual(transcriptReview({ ...data.transcript, revision: 'meeting/stale' }).proposedItems, []);
  const moves = structuredClone(data.transcript);
  moves.proposal = { revision: 'meeting/1', from: 't2', to: 't2', topic: 'supplies' };
  assert.deepEqual(transcriptReview(moves).proposedItems, []);
  moves.turns[1].start = 4;
  assert.deepEqual(transcriptReview(moves).overlaps, []);
  assert.equal(transcriptReview(moves).shares, null);
  Object.assign(moves.turns[2], { speaker: 'b', end: 8 });
  assert.deepEqual(transcriptReview(moves).shares, { a: 6 / 9, b: 3 / 9 });
});

test('encoded counts preserve exact spans, and the inclusive tie is sensitive to an uncertain reading', () => {
  const result = letterAudit(data.letters);
  assert.equal(result.revision, 'letters/1');
  assert.deepEqual(result.spans.map(({ letter, start, end, text, uncertain }) => [letter, start, end, text, uncertain]), [
    ['l1', 0, 4, 'Fern', false], ['l1', 9, 13, 'fern', false], ['l2', 0, 4, 'Reed', false], ['l2', 12, 16, 'reed', true],
  ]);
  assert.deepEqual(result.inclusive, { fern: 2, reed: 2 });
  assert.deepEqual(result.certainOnly, { fern: 2, reed: 1 });
  assert.equal(result.persists, false);
  const tampered = structuredClone(data.letters);
  tampered.mentions[3].start--;
  assert.throws(() => letterAudit(tampered), /unique exact source span/);
});

test('friction output is aggregate-only and an eligible absence is not missing opportunity', () => {
  assert.deepEqual(frictionReceipt(data.interactions), { code: 'repeated-folder-request', count: 2, eligible: 5 });
  assert.deepEqual(frictionReceipt([...data.interactions, data.interactions[0],
    { id: 'excluded', eligible: false, events: ['folder-request', 'folder-request'] }]),
  { code: 'repeated-folder-request', count: 2, eligible: 5 });
  assert.deepEqual(opportunityCheck(data.opportunities), { negatives: ['o1'], noOpportunity: ['o2'] });
});

test('qualitative review withholds unresolved claims and maps reflexive change without an agreement gate', () => {
  const result = interpretiveReview(data.interpretation, data.excerpts);
  assert.deepEqual(result, { claims: [
    { id: 'c1', status: 'traceable-for-scoped-review' }, { id: 'c2', status: 'withheld-unresolved-memo-link' },
    { id: 'c3', status: 'withheld-unresolved-memo-link' },
  ], transferability: 'no evidence beyond sampled setting', split: {
    prior: 'memo/1', next: 'memo/2', old: 'navigation', new: ['room-discovery', 'door-marking'], contrary: 'e6',
    affectedClaims: ['c1'], affectedRelationships: ['r1'],
  } });
  assert.equal(interpretiveReview(data.interpretation, data.excerpts.filter(row => row.id !== 'e6')).split, null);
  assert.equal(interpretiveReview({ ...data.interpretation, memos: data.interpretation.memos.slice(1) }, data.excerpts).split, null);
});

test('same job does not collapse switching triggers or turn a hypothetical request into an adoption criterion', () => {
  const { incidents, requests, modeledSwitches, adoptionCriterion } = adoptionLedger(data.episodes);
  assert.deepEqual(incidents.map(({ id, job, trigger, alternative }) => [id, job, trigger, alternative]), [
    ['a1', 'reopen a catalog', 'export could not be reproduced', 'dated paper snapshot'],
    ['a2', 'reopen a catalog', 'second copy required duplicate entry', 'shared index cards'],
  ]);
  assert.deepEqual(requests.map(row => [row.id, row.willingness]), [['a3', 'hypothetical']]);
  assert.deepEqual(modeledSwitches, ['a1']);
  assert.equal(adoptionCriterion, null);
});

test('feedback separates routes and compares denominators without promoting a counterfactual to observed follow-up', () => {
  const result = feedbackFollowup(data.feedback);
  assert.deepEqual(result.routes, ['scope-review', 'product-triage']);
  assert.deepEqual(result.cause, { hypothesis: 'missing setup label', established: false });
  assert.equal(result.status, 'pending-comparable-followup');
  assert.deepEqual(result.counterfactual, { before: data.feedback.baseline, after: data.feedback.counterfactual,
    branch: 'reopen-triage', observed: false });
  assert.deepEqual([result.counterfactual.before.eligible, result.counterfactual.after.eligible], [8, 10]);
  const incomparable = { ...data.feedback.counterfactual, basis: 'retry attempts' };
  const rejected = feedbackFollowup({ ...data.feedback, observedFollowup: incomparable, counterfactual: incomparable });
  assert.equal(rejected.status, 'pending-comparable-followup');
  assert.equal(rejected.counterfactual, null);
});
