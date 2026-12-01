import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftMinutes, replayExchange, localStatusBrief, followUpAudit } from '../../../skills/research-decision-memory/scripts/check-decision-and-handoff-records.mjs';

const minutesLines = [
  'Opening discussion (not a recorded decision)',
  'Dissent: The sample is too small to compare both methods.',
  'Proposal: Compare folds by completion time.',
  'Decision: Keep the existing fold rubric for the pilot.',
  'Action: Check the baseline inventory.',
  'Action [reader-a|2026-12-02]: Draft a rubric example.',
  'Action [reader-b|]: Label the sample sheets.',
];
const transcript = { source: 'synthetic-pilot-transcript', revision: 'r3', lines: minutesLines };
const minutesItem = ({ source, revision }, line, kind, body, owner = null, due = null) => ({
  locator: { source, revision, line }, kind, text: body, owner, due, approval: null,
});
const minutesCore = input => [
  minutesItem(input, 2, 'dissent', 'The sample is too small to compare both methods.'),
  minutesItem(input, 3, 'proposal', 'Compare folds by completion time.'),
  minutesItem(input, 4, 'confirmed-decision', 'Keep the existing fold rubric for the pilot.'),
  minutesItem(input, 5, 'action', 'Check the baseline inventory.'),
];

test('F-574b5deb minutes separate dissent, proposal, an explicit decision and an unowned action', () => {
  const draft = draftMinutes({ ...transcript, lines: minutesLines.slice(0, 5) });
  assert.deepEqual(draft, { status: 'draft', reviewRequiredBeforeMilestoneUpdate: true, items: minutesCore(transcript) });
});

const exchange = [
  { id: 'n1', kind: 'note', actor: 'reader-a', output: 'rubric', revision: 'r1', text: 'Draft rubric.' },
  { id: 'n2', kind: 'note', actor: 'reader-b', output: 'inventory', revision: 'r1', text: 'Draft inventory.' },
  { id: 'q1', kind: 'reply', actor: 'reader-c', output: 'rubric', revision: 'r1', text: 'Looks good from my perspective.' },
  { id: 'h1', kind: 'offer', actor: 'reader-b', output: 'inventory', revision: 'r1', to: 'reader-a' },
  { id: 'n3', kind: 'note', actor: 'reader-b', output: 'inventory', revision: 'r2', text: 'Corrected inventory.' },
  { id: 'a1', kind: 'ack', actor: 'reader-a', offerId: 'h1' },
];
function checkExchange() {
  const before = replayExchange(exchange.slice(0, 4));
  const after = replayExchange(exchange);
  const reply = { ...exchange[2], parentId: 'n1', approval: null };
  delete reply.kind;
  assert.deepEqual(before.replies, [reply]);
  assert.deepEqual(after.replies, [reply]);
  const next = replayExchange([...exchange, { ...exchange[0], id: 'n4', revision: 'r2', text: 'Updated rubric.' }]);
  assert.equal(next.current[0].revision, 'r2');
  assert.deepEqual(next.replies, [reply]);
  assert.deepEqual(after.current, [
    { output: 'rubric', revision: 'r1', owner: 'reader-a' },
    { output: 'inventory', revision: 'r2', owner: 'reader-b' },
  ]);
  assert.deepEqual(after.acknowledgments, [{ id: 'a1', offerId: 'h1', status: 'stale', owner: 'reader-b' }]);
  return after;
}

test('F-574b5deb independent contributor notes preserve a reviewer reply and reject a stale handoff', () => {
  const after = checkExchange();
  assert.deepEqual(after.notes, [
    { id: 'n1', actor: 'reader-a', output: 'rubric', revision: 'r1', text: 'Draft rubric.' },
    { id: 'n2', actor: 'reader-b', output: 'inventory', revision: 'r1', text: 'Draft inventory.' },
    { id: 'n3', actor: 'reader-b', output: 'inventory', revision: 'r2', text: 'Corrected inventory.' },
  ]);
  const matched = replayExchange([...exchange.slice(0, 4), exchange[5]]);
  assert.deepEqual(matched.acknowledgments, [{ id: 'a1', offerId: 'h1', status: 'recorded-match', owner: 'reader-a' }]);
  assert.equal(matched.current[1].owner, 'reader-a');
  assert.throws(() => replayExchange([...exchange, { ...exchange[5], id: 'a2' }]), /unused exact offer ID/);
  assert.throws(() => replayExchange([...exchange, { ...exchange[2], id: 'q2', revision: 'missing' }]), /exact reply parent/);
});

test('F-574b5deb local status brief names the pending choice and completed backfill alongside revision-bound exchange checks', () => {
  const decision = {
    status: 'pending', method: 'Choose a fold scoring method.', owner: 'reader-b', responseBy: '2026-12-02',
    consequence: 'Keep pilot scoring on hold.', evidence: 'synthetic-methods@r1#L2',
  };
  const backfill = { status: 'complete', summary: 'Ten historical scores restored.', evidence: 'synthetic-inventory@r2#L3' };
  assert.deepEqual(localStatusBrief({ decision, backfill }), { status: 'local-draft', text: [
    'Pending: Choose a fold scoring method.', 'Owner: reader-b', 'Respond by: 2026-12-02',
    'Consequence: Keep pilot scoring on hold.', 'Evidence: synthetic-methods@r1#L2',
    'Completed backfill: Ten historical scores restored. (synthetic-inventory@r2#L3)',
  ].join('\n') });
  assert.throws(() => localStatusBrief({ decision: { ...decision, responseBy: null }, backfill }), /recorded pending method/);
  checkExchange();
});

test('F-574b5deb dated and undated owned actions retain exact locators and need review before ledger updates', () => {
  const draft = draftMinutes(transcript);
  assert.deepEqual(draft.items, [
    ...minutesCore(transcript),
    minutesItem(transcript, 6, 'action', 'Draft a rubric example.', 'reader-a', '2026-12-02'),
    minutesItem(transcript, 7, 'action', 'Label the sample sheets.', 'reader-b'),
  ]);
  assert.equal(draft.status, 'draft');
  assert.equal(draft.reviewRequiredBeforeMilestoneUpdate, true);
  assert.throws(() => draftMinutes({ ...transcript, lines: ['Action [reader-a|2026-02-30]: Draft.'] }), /Invalid stated action date/);
});

test('F-7f1986cb marked notes keep an open question distinct from a proposed or confirmed decision', () => {
  const notes = {
    source: 'synthetic-authorized-notes', revision: 'r1',
    lines: [...minutesLines.slice(0, 5), 'Question: Is the booklet rubric in scope?'],
  };
  assert.deepEqual(draftMinutes(notes), {
    status: 'draft', reviewRequiredBeforeMilestoneUpdate: true,
    items: [...minutesCore(notes), minutesItem(notes, 6, 'open-question', 'Is the booklet rubric in scope?')],
  });
});

const scope = 'synthetic-fold-pilot';
const asOf = '2026-12-02';
const decision = (id, choice, expiresOn = null) => ({ scope, id, revision: 'r1', subject: 'scoring-rubric', choice, status: 'approved', expiresOn });
const current = [decision('d1', 'time'), decision('d2', 'shape', asOf)];
const expectedConflict = [{ subject: 'scoring-rubric', candidates: [{ id: 'd1', revision: 'r1' }, { id: 'd2', revision: 'r1' }], preferred: null }];
const blocked = 'blocked-pending-recorded-human-disposition';
const restrictedAction = {
  scope, id: 'private-action-id', locator: 'private-filing@r7#L4', visibility: 'restricted',
  text: 'Private pilot schedule.', status: 'open', due: '2026-12-01',
};

test('F-7f1986cb an expired decision and contradictory current ones are retained and blocked pending recorded disposition', () => {
  const expired = decision('old', 'accuracy', '2026-12-01');
  const result = followUpAudit({ scope, asOf, decisions: [expired, ...current], actions: [] });
  assert.deepEqual(result.localReview.retainedDecisions, [expired, ...current].map(({ id, revision, subject, choice, expiresOn }, i) => ({
    id, revision, subject, choice, expiresOn, reviewState: i === 0 ? 'expired' : 'current',
  })));
  assert.deepEqual(result.localReview.conflicts, expectedConflict);
  assert.equal(result.localReview.reuse, blocked);
  assert.equal(result.localReview.disposition, null);
  assert.deepEqual(result.exportIndex, { conflictCount: 1, expiredCount: 1, overdueCount: 0, reuse: blocked });
  assert.equal(followUpAudit({ scope, asOf, decisions: [expired], actions: [] }).localReview.reuse, blocked);
});

test('F-7f1986cb conflicting approvals and lateness stay findings, not priority or authorization from action shape', () => {
  const result = followUpAudit({ scope, asOf, decisions: current, actions: [
    { ...restrictedAction, schemaValid: true, authorization: 'claimed' },
    { ...restrictedAction, id: 'due-today', due: asOf },
    { ...restrictedAction, id: 'undated', due: null },
    { ...restrictedAction, id: 'closed', status: 'complete' },
  ] });
  assert.deepEqual(result.localReview.conflicts, expectedConflict);
  assert.deepEqual(result.localReview.overdue, [{ id: restrictedAction.id, locator: restrictedAction.locator, due: restrictedAction.due, visibility: 'restricted' }]);
  assert.equal(result.localReview.authorization, null);
  assert.deepEqual(result.exportIndex, { conflictCount: 1, expiredCount: 0, overdueCount: 1, reuse: blocked });
  assert.ok(!JSON.stringify(result.exportIndex).includes(restrictedAction.text));
});

test('F-7f1986cb restricted locator and text stay out of the conflict and overdue export index', () => {
  const result = followUpAudit({ scope, asOf, decisions: [...current, { ...decision('other', 'accuracy'), scope: 'synthetic-other' }], actions: [restrictedAction] });
  assert.deepEqual(result.localReview.conflicts, expectedConflict);
  assert.equal(result.localReview.overdue[0].locator, restrictedAction.locator);
  assert.deepEqual(result.exportIndex, { conflictCount: 1, expiredCount: 0, overdueCount: 1, reuse: blocked });
  const serialized = JSON.stringify(result.exportIndex);
  for (const restricted of [restrictedAction.text, restrictedAction.locator, restrictedAction.id, restrictedAction.due]) {
    assert.ok(!serialized.includes(restricted));
  }
  assert.equal(followUpAudit({ scope, asOf, decisions: [current[0], { ...current[1], status: 'proposed' }], actions: [] }).localReview.reuse, 'not-evaluated');
});
