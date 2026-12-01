import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvalSubject } from '../../skills/research-reviewer-response/scripts/check-revision-intake-and-venue-packet.mjs';
import { checkVenueResponse, commitmentSubject } from '../../skills/research-reviewer-response/scripts/check-two-round-venue-response.mjs';

const prior = 'Fictional pegboard game\nLabel: sqare.\n';
const candidate = 'Fictional pegboard game\nLabel: square.\n';
const edit = { id: 'e1', locator: 2, before: 'Label: sqare.', after: 'Label: square.' };
const promise = { id: 'p1', issueId: 'r1', editId: 'e1' };
const commitment = { kind: 'commitment', text: 'We will use the corrected label.', commitmentId: promise.id, evidenceIds: ['a1'] };
const anchor = { id: 'a1', issueId: 'r1', sentence: commitment.text, locator: 'Fictional candidate, line 2' };
const reply = text => ({ kind: 'reply', text });
const short = [
  { id: 'r1', sentences: [commitment] },
  { id: 'r2', sentences: [reply('The layout remains disputed.')] },
  { id: 'r3', sentences: [reply('No comparison is available.')] },
  { id: 'r4', sentences: [reply('Thanks for the example.')] },
];
const previous = [
  { id: 'r1', state: 'revised', note: 'Label spelling fixed.' },
  { id: 'r2', state: 'disputed', note: 'Layout switch requested.' },
  { id: 'r3', state: 'open', note: 'Comparison not available.' },
  { id: 'r4', state: 'noted', note: 'Example acknowledged.' },
];
const current = previous.map(row => row.id === 'r2' ? { ...row, note: 'Layout request reiterated without agreement.' } : row);
const fixture = {
  comments: ['Correct the label.', 'Switch the layout.', 'Compare two empty boards.', 'Consider the example.']
    .map((request, i) => ({ id: `r${i + 1}`, request })),
  author: short.map(row => row.id === 'r1' ? { ...row, sentences: [...row.sentences, {
    kind: 'claim', text: 'Line two records the new label.', evidenceIds: ['a2'],
  }] } : row),
  short, prior, candidate, previous, current, venue: { unit: 'words', cap: 22 },
  responseEdits: [edit],
  promises: [{ ...promise, approval: {
    decision: 'approved', subject: approvalSubject(prior, { ...edit, id: 'r1' }),
    sentenceSubject: commitmentSubject(prior, edit, promise, commitment.text),
  } }],
  evidence: [anchor, { ...anchor, id: 'a2', sentence: 'Line two records the new label.' }],
};

test('venue-capped four-issue packet gates commitments and emits only the changed, still-disputed issue in round two', () => {
  const ok = checkVenueResponse(fixture);
  assert.deepEqual(ok.issues, []);
  assert.equal(ok.accepted, true);
  assert.equal(ok.shortCount, 22);
  assert.equal(ok.pasteDraft, 'r1 We will use the corrected label.\nr2 The layout remains disputed.\nr3 No comparison is available.\nr4 Thanks for the example.');
  assert.equal(ok.authorDraft, 'r1 We will use the corrected label. Line two records the new label.\nr2 The layout remains disputed.\nr3 No comparison is available.\nr4 Thanks for the example.');
  assert.equal(ok.followUpDraft, 'r2 | disputed | Layout request reiterated without agreement.');
  assert.deepEqual(ok.ledger, current);
  assert.deepEqual(ok.disputed, ['r2']);

  const over = checkVenueResponse({ ...fixture, short: [...short.slice(0, 3), {
    id: 'r4', sentences: [...short[3].sentences, reply('Noted.')],
  }] });
  assert.equal(over.shortCount, 23);
  assert.deepEqual(over.issues, ['short:over-limit']);
  assert.equal(over.accepted, false);
  assert.equal(over.pasteDraft, null);

  const experiment = { ...commitment, text: 'We will run a pegboard experiment.', evidenceIds: [] };
  const changedShort = [{ id: 'r1', sentences: [experiment] }, ...short.slice(1)];
  const pending = checkVenueResponse({ ...fixture, short: changedShort,
    promises: [{ ...promise, approval: { decision: 'pending' } }],
  });
  assert.equal(pending.accepted, false);
  assert.equal(pending.pasteDraft, null);
  assert.deepEqual(pending.issues, [
    'sentence:unapproved-commitment:author:r1:1', 'sentence:evidence:short:r1:1',
    'sentence:unapproved-commitment:short:r1:1', 'promise:unapproved:p1',
  ]);

  // A declaration for the new wording cannot reuse the approval for the old sentence.
  experiment.evidenceIds = ['a3'];
  const reused = checkVenueResponse({ ...fixture, short: changedShort,
    evidence: [...fixture.evidence, { ...anchor, id: 'a3', sentence: experiment.text }],
  });
  assert.deepEqual(reused.issues, ['sentence:unapproved-commitment:short:r1:1']);
  assert.equal(reused.followUpDraft, null);
  assert.deepEqual(checkVenueResponse({ ...fixture, evidence: [{ ...anchor, issueId: 'r2' }, fixture.evidence[1]] }).issues,
    ['sentence:evidence:author:r1:1', 'sentence:evidence:short:r1:1']);

  const unchanged = checkVenueResponse({ ...fixture, current: previous });
  assert.equal(unchanged.followUpDraft, '');
  assert.deepEqual(unchanged.disputed, ['r2']);
  assert.throws(() => checkVenueResponse({ ...fixture, current: current.filter(row => row.id !== 'r2') }), /retain the same issue IDs/);
  const overDelta = checkVenueResponse({ ...fixture,
    current: current.map(row => row.id === 'r2' ? { ...row, note: 'Still '.repeat(20) + 'disputed.' } : row),
  });
  assert.deepEqual(overDelta.issues, ['follow-up:over-limit']);
  assert.equal(overDelta.followUpDraft, null);
});
