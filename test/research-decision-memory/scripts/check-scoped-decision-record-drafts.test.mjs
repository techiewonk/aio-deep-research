import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { draftImprovement, recordConsultation, recordFailedHandoff, recordMeeting } from
  '../../../skills/research-decision-memory/scripts/check-scoped-decision-record-drafts.mjs';

const scope = 'synthetic-project/handoff';
const topic = 'missing-manifest';
const rule = new URL('../../../skills/research-decision-memory/fixtures/r44/prior-decision.json', import.meta.url);
const note = (locator, excerpt, fields = {}) => ({
  locator, excerpt, scope, topic, consented: true, kind: 'support', ...fields,
});
const cite = ({ locator, excerpt, verified, recordedAt }) => ({
  locator, excerpt, verified: verified === true, recordedAt: recordedAt ?? null,
});
function proposal(notes, recommendation) {
  const original = structuredClone(notes);
  const before = readFileSync(rule);
  const draft = draftImprovement({ scope, topic, recommendation, notes });
  assert.deepEqual(readFileSync(rule), before);
  assert.deepEqual(notes, original);
  return draft;
}
function expectDraft(notes, support, dissent, recommendation) {
  assert.deepEqual(proposal(notes, recommendation), {
    scope, topic, recommendation, recurrence: support.map(cite), dissent: dissent.map(cite),
    review: 'pending-human-review', disposition: null, promotion: 'held',
  });
}

test('F-1928a229 c211e821: consented recurrence only, separate contrary evidence, no promotion', () => {
  const a = note('notes@r1:L2', 'The draft handoff arrived without a manifest.');
  const b = note('notes@r1:L7', 'The second draft handoff also lacked a manifest.');
  const unrelated = note('notes@r1:L9', 'The meeting room changed.', { topic: 'room' });
  const contrary = note('notes@r1:L12', 'The third draft handoff included a manifest.', { kind: 'contrary' });
  const unconsented = note('notes@r1:L14', 'The fourth handoff lacked a manifest.', { consented: false });
  const recommendation = 'Review a manifest check for draft handoffs only.';
  expectDraft([a, b, unrelated, unconsented], [a, b], [], recommendation);
  expectDraft([a, b, unrelated, contrary], [a, b], [contrary], recommendation);
  assert.equal(proposal([a, unrelated, unconsented, contrary], recommendation), null);
  assert.equal(proposal([a, a, contrary], recommendation), null);
});

test('F-1928a229 fec37e16: retain a verified contradiction and hold pending disposition', () => {
  const a = note('reports@r2:L3', 'No manifest on draft A.');
  const b = note('reports@r2:L6', 'No manifest on draft B.');
  const contrary = note('checks@r1:L4', 'Verified that draft C did include a manifest.', { kind: 'contrary', verified: true });
  expectDraft([a, contrary, b], [a, b], [contrary], 'Review draft manifest checks; do not assume every draft lacks one.');
});

test('F-1928a229 01ec5281: record exact located dissent, later confirmation and unresolved work', () => {
  const entries = [
    { kind: 'proposal', locator: 'minutes@r3:L2', excerpt: 'Use the short intake form for draft-only handoffs.' },
    { kind: 'dissent', locator: 'minutes@r3:L4', excerpt: 'The short form drops the source revision.' },
    { kind: 'confirmed-decision', locator: 'minutes@r3:L7', excerpt: 'Confirmed: use the short form for drafts, with the source revision retained.' },
    { kind: 'open-question', locator: 'minutes@r3:L8', excerpt: 'How should we handle old drafts?' },
    { kind: 'action', locator: 'minutes@r3:L9', excerpt: 'Check what old drafts contain; no owner or due date set.' },
  ];
  assert.deepEqual(recordMeeting({ authorized: true, entries }), { register: [
    entries[0], entries[1], entries[2], { ...entries[3], status: 'open' }, { ...entries[4], owner: null, due: null },
  ], approval: null });
  assert.equal(recordMeeting({ authorized: false, entries }), null);
});

test('F-1928a229 02b7cd77: contradictory reply and missing critical collaborator stay visible', () => {
  const reply = { locator: 'replies@r1:L4', excerpt: 'I oppose the shorter form because it removes revision detail.', contradicts: true };
  const reviewer = { role: 'reproducibility reviewer', incentive: 'retain revision detail', decisionCritical: true, reply };
  const coordinator = { role: 'draft coordinator', incentive: 'reduce intake time', decisionCritical: true };
  assert.deepEqual(recordConsultation([reviewer, coordinator]), {
    collaborators: [reviewer, { ...coordinator, reply: null }],
    missingCritical: ['draft coordinator'], contradictions: ['reproducibility reviewer'],
    status: 'incomplete', consent: null, authority: null,
  });
});

test('F-3e2fff78 c0a82ac2 original: preserve the failed handoff timeline and assign a dated verification', () => {
  const timeline = [
    { at: '2030-04-09T09:02:00Z', locator: 'handoff@r4:L2', excerpt: 'Draft package handed off.' },
    { at: '2030-04-09T09:08:00Z', locator: 'handoff@r4:L6', excerpt: 'Reader reported the manifest missing.' },
    { at: '2030-04-09T09:15:00Z', locator: 'handoff@r4:L9', excerpt: 'Handoff accepted only after manifest was resent.' },
  ];
  const hypothesis = 'The intake template omitted the manifest field.';
  const verification = { id: 'check-template', criterion: 'template-check@r2', owner: 'synthetic coordinator',
    dueDate: '2030-04-12', description: 'Compare the recorded template revision with the field list.' };
  const observations = [timeline[2], timeline[0], timeline[1]];
  assert.deepEqual(recordFailedHandoff({ observations, hypothesis, verification }), {
    timeline, cause: null, hypothesis: { text: hypothesis, status: 'unverified' },
    verification: { ...verification, status: 'open' },
  });
  assert.deepEqual(observations.map(row => row.locator), ['handoff@r4:L9', 'handoff@r4:L2', 'handoff@r4:L6']);
  assert.equal(recordFailedHandoff({ observations, hypothesis, verification: { ...verification, dueDate: null } }), null);
});

test('F-3e2fff78 8cb14404: three traceable items, only the confirmed owner, no filing', () => {
  const entries = [
    { kind: 'action', locator: 'minutes@r5:L3', excerpt: 'Synthetic reader confirms they will check the packet.', confirmedOwner: 'synthetic reader' },
    { kind: 'action', locator: 'minutes@r5:L7', excerpt: 'Someone should compare the manifests.' },
    { kind: 'tentative-file-request', locator: 'minutes@r5:L8', excerpt: 'Maybe file a request about the template.' },
  ];
  const before = readFileSync(rule);
  assert.deepEqual(recordMeeting({ authorized: true, entries }), {
    register: [
      { kind: entries[0].kind, locator: entries[0].locator, excerpt: entries[0].excerpt, owner: 'synthetic reader', due: null },
      { ...entries[1], owner: null, due: null },
      { ...entries[2], owner: null, due: null, status: 'not-filed' },
    ], approval: null,
  });
  assert.deepEqual(readFileSync(rule), before);
});

test('F-3e2fff78 1b47a440: newer verified correction remains linked without deleting notes or promoting', () => {
  const a = note('project@r1:L2', 'The first draft lacked a manifest.', { recordedAt: '2030-04-01T09:00:00Z' });
  const b = note('project@r1:L6', 'The second packet had no manifest in its draft folder.', { recordedAt: '2030-04-02T09:00:00Z' });
  const correction = note('project@r2:L4', 'The manifest for the second draft was verified in its cover packet.', {
    kind: 'contrary', verified: true, recordedAt: '2030-04-03T09:00:00Z',
  });
  expectDraft([a, b, correction], [a, b], [correction], 'Consolidate the observations as a draft-packet manifest-location check.');
});

test('F-3e2fff78 7dff0c82: convergent verified evidence plus a negative case is a draft only', () => {
  const a = note('verification@r3:L2', 'Verified that draft A lacked a manifest.', { verified: true });
  const b = note('verification@r3:L4', 'Verified that draft B lacked a manifest.', { verified: true });
  const contrary = note('verification@r3:L9', 'Draft C included a manifest.', { kind: 'contrary' });
  const otherScope = note('verification@r3:L10', 'Production packet lacked a manifest.', { scope: 'synthetic-project/production' });
  expectDraft([a, b, contrary, otherScope], [a, b], [contrary], 'Consider a manifest check for draft handoffs only.');
});
