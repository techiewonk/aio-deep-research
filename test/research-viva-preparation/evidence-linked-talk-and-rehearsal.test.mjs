import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkScript, reviewDeck, recordRehearsal } from '../../skills/research-viva-preparation/scripts/check-evidence-linked-talk-and-rehearsal.mjs';

const ref = (id, locator, revision = 'R2') => ({ id, revision, locator });
const sha = value => createHash('sha256').update(value).digest('hex');
const draftBefore = value => JSON.stringify(value);
const audience = 'mock archive visitors';
const interval = '−9 to +11 seconds';
const caveat = 'Limited to one shelf.';
const ledger = [
  ['opening-a', 'What happened with the new label?'],
  ['opening-b', 'Did the labels save time? The toy run did not establish that.'],
  ['closing', 'The toy estimate leaves the direction uncertain.'],
].map(([id, introduction]) => ({ ...ref(id, 'Toy register / result 1'), audience, measured: true, interval, caveat,
  line: `${introduction} The estimated difference was one second (${interval}). ${caveat}` }));
ledger.push({ ...ref('unmeasured', 'Toy register / not collected'), audience, measured: false,
  interval, caveat, line: `Visitor satisfaction improved (${interval}). ${caveat}` });
const script = (limitSeconds, beats) => checkScript({ ledger, audience, limitSeconds, wordsPerMinute: 120, safeArea: 18, beats });
const beat = (source, seconds, screen = 'Toy archive') => ({ source, voice: source.line, seconds, screen });

const source = Array.from({ length: 6 }, (_, index) => ({ ...ref(`S0${index + 1}`, `Toy manuscript / lines ${index + 1}`),
  section: index === 5 ? 'appendix' : 'main', budgetSeconds: 120 }));
source[2].figureId = 'effect';
source[4].figureId = 'scope';
const expectedFigures = [ref('effect', 'Toy paper p. 2 / Fig. 1'), ref('scope', 'Toy paper p. 3 / Fig. 2')];
const exported = source.map(row => ({ ...row, notes: { ...row, seconds: 120 } }));
exported[2].figure = { ...expectedFigures[0], revision: 'R1' };
exported[3].notes.revision = 'R1';
exported[4].figure = { ...expectedFigures[1], locator: 'Toy paper p. 2 / Fig. 2' };
exported[5].notes.seconds = 240;
[exported[0], exported[1]] = [exported[1], exported[0]];
const pdfSha256 = sha('fictional export identifier, not PDF bytes');
const deck = { source, exported, expectedFigures, budgetSeconds: 600, pdfSha256,
  render: { pdfSha256, findings: [{ id: 'S03', code: 'caption-clipped' }] } };

test('grouped viva packet: held deck records, bounded sourced scripts, and exact rehearsal retest', () => {
  const frozenDeck = draftBefore(deck);
  const receipt = reviewDeck(deck);
  assert.equal(receipt.status, 'held');
  assert.equal(receipt.mainSeconds, 600);
  assert.deepEqual(receipt.findings, [
    { code: 'declared-slide-order-mismatch' },
    { id: 'S03', code: 'figure-revision-or-locator-mismatch' },
    { id: 'S04', code: 'stale-notes' },
    { id: 'S05', code: 'figure-revision-or-locator-mismatch' },
    { id: 'S03', code: 'reported-caption-clipped' },
    { code: 'independent-render-review-required' },
  ]);
  const otherRender = reviewDeck({ ...deck, render: { ...deck.render, pdfSha256: sha('other mock export') } });
  assert.ok(!otherRender.findings.some(row => row.code.startsWith('reported-')));
  assert.ok(otherRender.findings.some(row => row.code === 'independent-render-review-required'));
  assert.equal(draftBefore(deck), frozenDeck);

  for (const opening of ledger.slice(0, 2)) {
    const draft = script(45, [beat(opening, 24), beat(ledger[2], 21, 'What remains')]);
    assert.equal(draft.status, 'declared-script-reconciled');
    assert.equal(draft.elapsed, 45);
    assert.deepEqual(draft.voice.map(row => [row.start, row.end]), [[0, 24], [24, 45]]);
    assert.deepEqual(draft.screen.map(row => row.text), ['Toy archive', 'What remains']);
    assert.deepEqual(draft.voice.map(row => row.source[0]), [opening.id, 'closing']);
    assert.ok(draft.voice.every(row => row.text.includes(interval) && row.text.includes(caveat)));
  }
  const over = script(45, [beat(ledger[0], 30, 'A mock title beyond the declared character budget'), beat(ledger[2], 28)]);
  assert.equal(over.status, 'hold');
  assert.deepEqual(over.findings, [{ beat: 0, code: 'declared-title-budget-exceeded' },
    { code: 'time-budget-exceeded', actualSeconds: 58, limitSeconds: 45 }]);
  assert.deepEqual(over.voice[0].source, ['opening-a', 'R2', 'Toy register / result 1']);
  assert.equal(over.voice[0].caveat, caveat);
  for (const limit of [30, 60, 180]) {
    // Longer slots add qualified beats; the short slot retains just the result and caveat.
    const outline = limit === 30 ? [beat(ledger[2], 30)] : limit === 60 ?
      [beat(ledger[0], 30), beat(ledger[2], 30)] : [beat(ledger[0], 60), beat(ledger[1], 60), beat(ledger[2], 60)];
    const pitch = script(limit, outline);
    assert.equal(pitch.elapsed, limit);
    assert.equal(pitch.status, 'declared-script-reconciled');
    assert.ok(pitch.voice.every(line => line.caveat === caveat && line.text.includes(interval)));
    assert.equal(script(limit, [...outline, beat(ledger[3], 15)]).voice.length, outline.length);
  }
  const unsupported = script(45, [beat(ledger[3], 20), { ...beat(ledger[0], 25), voice: 'The new labels definitely save time.' }]);
  assert.equal(unsupported.status, 'hold');
  assert.deepEqual(unsupported.voice, []);
  assert.deepEqual(unsupported.findings, [0, 1].map(i => ({ beat: i, code: 'spoken-claim-not-in-current-ledger' })));
  assert.deepEqual(script(45, [{ ...beat(ledger[0], 45), source: { ...ledger[0], revision: 'R1' } }]).voice, []);
  assert.deepEqual(script(45, [beat(ledger[0], 1)]).findings, [{ beat: 0, code: 'estimated-voice-overrun' }]);

  const session = { opening: { passage: ref('opening', 'cue 1'), observedSeconds: 183, limitSeconds: 180, observationRef: 'Toy timer / lap 1' },
    answers: [
      { passage: ref('A1', 'line 3'), quote: 'The direction is uncertain.', observedSeconds: 19, observationRef: 'Toy timer / lap 2',
        finding: 'no-issue-recorded', feedback: 'Keeps the caveat.' },
      { passage: ref('A2', 'line 7'), quote: 'This saves time on every shelf.', observedSeconds: 22, observationRef: 'Toy timer / lap 3',
        finding: 'overclaim', feedback: 'One shelf only; the interval spans zero.' },
    ], inferredInterests: ['An examiner might ask about generalization.'] };
  const rehearsal = recordRehearsal(session);
  assert.deepEqual(rehearsal.opening, { passage: ['opening', 'R2', 'cue 1'], observedSeconds: 183, limitSeconds: 180,
    observationRef: 'Toy timer / lap 1', overBudget: true });
  assert.deepEqual(rehearsal.log.map(row => row.observedSeconds), [19, 22]);
  assert.deepEqual(rehearsal.retest, [{ passage: ['A2', 'R2', 'line 7'], quote: 'This saves time on every shelf.',
    feedback: 'One shelf only; the interval spans zero.', status: 'pending' }]);
  assert.deepEqual(rehearsal.interests, [{ prompt: session.inferredInterests[0], status: 'speculative' }]);
  assert.throws(() => recordRehearsal({ ...session, opening: { ...session.opening, observationRef: '' } }), TypeError);
});
