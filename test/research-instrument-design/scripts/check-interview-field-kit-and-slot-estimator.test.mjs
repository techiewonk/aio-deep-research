import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { estimateSlots, reviewCoding, reviewGroup, reviewInterview, reviewSwitch } from '../../../skills/research-instrument-design/scripts/check-interview-field-kit-and-slot-estimator.mjs';

const asset = readFileSync(new URL('../../../skills/research-instrument-design/assets/interview-field-kit-and-slot-estimator.md', import.meta.url), 'utf8');
const fixture = () => JSON.parse(asset.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);

// Shared consolidated observation replayed for each interview criterion.
function consolidated() {
  assert.match(asset, /Do not ask “How much did you like the new card tray\?” Replace it with “Think of your most recent inventory-card handoff in the last seven days\. What happened from start to finish\?”/);
  const input = fixture();
  const reviewed = reviewInterview(input);
  assert.equal(reviewed.observations[0].locator, 'notes@1/P1#1');
  assert.deepEqual(reviewed.interpretations.map(row => row.kind), ['commitment', 'speculation']);
  const notesOnly = reviewInterview({ ...input, notes: [
    ...input.notes,
    { ...input.notes[0], medium: 'recording', locator: 'refused#1', text: 'refused-content' },
    { ...input.notes[0], locator: '' },
  ] });
  assert.deepEqual(notesOnly.observations, reviewed.observations);
  assert.deepEqual(notesOnly.open.map(row => row.reason), ['medium not permitted', 'missing locator']);
  assert.doesNotMatch(JSON.stringify(notesOnly), /refused/);
  delete input.participants[0].notes;
  const withheld = reviewInterview(input);
  assert.deepEqual(withheld.observations.map(row => row.participant), ['P2']);
  assert.equal(withheld.followUp, null);
  return reviewed;
}

test('F1 recruitment, dissent and scoped next test', () => {
  const output = consolidated();
  assert.deepEqual(output.recruited, [{ id: 'P1', notes: true, recording: false }, { id: 'P2', notes: true, recording: false }]);
  assert.deepEqual(output.excluded, ['P3']);
  assert.equal(output.observations.find(row => row.stance === 'dissent').locator, 'notes@1/P2#1');
  assert.deepEqual(output.followUp, {
    question: 'In a tabletop replay, does a separate tray help distinguish mixed queues compared with a single pile?',
    scope: 'mixed queues; single-queue comparison retained', evidence: ['notes@1/P1#1', 'notes@1/P2#1'], status: 'proposed',
  });
  const input = fixture();
  input.notes.push({ ...input.notes[0], participant: 'P3', locator: 'notes@1/P3#1' });
  input.nextTest.evidence.push('notes@1/P3#1');
  assert.equal(reviewInterview(input).followUp, null);
});

test('F1 timed guide and explicit notes-only route', () => {
  consolidated();
  assert.deepEqual([...asset.matchAll(/^\| (\d+)–(\d+) \|/gm)].map(m => m.slice(1).map(Number)),
    [[0, 3], [3, 6], [6, 15], [15, 22], [22, 25]]);
  assert.match(asset, /Ask separately about recording and written notes/);
  assert.match(asset, /Do not activate recording on a notes-only route/);
});

test('F1 recent incident remains locatable with recording declined', () => {
  const output = consolidated();
  assert.equal(output.recruited[0].recording, false);
  assert.deepEqual(output.observations.map(({ medium, locator }) => [medium, locator]),
    [['note', 'notes@1/P1#1'], ['note', 'notes@1/P2#1']]);
});

test('F1 estimator normalizes units and rejects negative lengths without scoring', () => {
  const [metres, centimetres, negative] = fixture().lengths.map(({ value, unit }) => estimateSlots(value, unit));
  assert.deepEqual(metres, { status: 'estimate', metres: 2.75, slots: 11, assumptions: '25 cm equal-width slots; gaps and tolerances ignored' });
  assert.deepEqual(centimetres, metres);
  assert.deepEqual(negative, { status: 'not applicable', reason: 'length cannot be negative' });
  assert.equal(estimateSlots(1000, 'cm').slots, 40);
  assert.equal(estimateSlots(1001, 'cm').status, 'not applicable');
  assert.equal(estimateSlots(1, 'in').status, 'not applicable');
});

test('F2 two technical objectives and two synthetic coding sheets distinguish reports from guesses', () => {
  const report = consolidated();
  const { objectives, codingPilot } = fixture();
  assert.deepEqual(objectives.map(({ id, case: example, contrary, limits }) => [id, example, contrary, limits]), [
    ['routing', 'At your last handoff, how did you tell which queue a card belonged to?',
      'Can you recall a handoff where that cue did not help? What did you do?', "Which cues did you see yourself, and what couldn't you tell?"],
    ['reconciliation', 'At your last count check, what did you compare?',
      'Tell me about a check where the counts did not match. What happened?', 'Which count can you verify from that check, and what remains uncertain?'],
  ]);
  const [r1, r2] = codingPilot.excerpts;
  assert.ok(report.observations.some(row => row.locator === r1.locator));
  assert.ok(report.interpretations.some(row => row.locator === r2.locator && row.kind === 'speculation'));
  const { status, rows } = reviewCoding(codingPilot);
  assert.equal(status, 'synthetic agreement');
  assert.deepEqual(rows.map(row => [row.id, row.labels, row.outcome]), [
    ['R1', ['reported knowledge', 'reported knowledge'], 'reported knowledge'],
    ['R2', ['speculation', 'speculation'], 'speculation'],
    ['C1', ['reported knowledge', 'reported knowledge'], 'reported knowledge'],
    ['C2', ['speculation', 'speculation'], 'speculation'],
  ]);
  codingPilot.sheets[1].labels.R2 = 'reported knowledge';
  delete codingPilot.sheets[1].labels.C1;
  assert.deepEqual(reviewCoding(codingPilot).rows.filter(row => row.outcome === 'open').map(row => row.id), ['R2', 'C1']);
  assert.equal(reviewCoding(codingPilot).status, 'open');
});

test('F2 recent workaround is episode evidence; a future commitment is not', () => {
  const { observations, interpretations } = consolidated();
  const [workaround] = observations;
  assert.deepEqual([workaround.trigger, workaround.action, workaround.locator], [
    "The card pile mixed two queues at Monday's handoff.", "Moved this delivery's cards into a separate tray.", 'notes@1/P1#1',
  ]);
  const commitment = interpretations.find(row => row.kind === 'commitment');
  assert.equal(commitment.text, 'Said they would use the tray next week.');
  const input = fixture();
  input.nextTest.evidence = [commitment.locator];
  assert.equal(reviewInterview(input).followUp, null);
  delete input.notes[0].trigger;
  assert.deepEqual(reviewInterview(input).open, [{ participant: 'P1', reason: 'missing trigger or action' }]);
});

test('F2 group transcript preserves an inaudible gap, original wording and feedback disposition', () => {
  consolidated();
  const { group } = fixture();
  const gap = { id: '00:05', text: '[inaudible]', gap: true };
  group.segments[1].text = 'invented words must not leak';
  const result = reviewGroup(group);
  assert.equal(result.status, 'open');
  assert.deepEqual(result.original, [{ id: '00:01', speaker: 'G1', text: 'The cards arrived on Friday.' }, gap]);
  assert.deepEqual(result.working, [{ id: '00:01', speaker: 'G1', text: 'The cards arrived on Thursday.' }, gap]);
  assert.deepEqual(result.decisions, [{ segment: '00:01', participant: 'G1', replacement: 'The cards arrived on Thursday.',
    outcome: 'used', reason: 'Speaker corrected the day in the validation readback.' }]);
  group.feedback[0].decision = 'do not use';
  group.feedback[0].reason = 'Retain the correction separately pending confirmation.';
  const unused = reviewGroup(group);
  assert.deepEqual(unused.working, unused.original);
  assert.equal(unused.decisions[0].outcome, 'not used');
  group.feedback[0].segment = gap.id;
  assert.equal(reviewGroup(group).decisions[0].outcome, 'open');
  group.members[1].recording = false;
  assert.deepEqual(reviewGroup(group), { status: 'open', reason: 'group recording permission missing', original: [], working: [], decisions: [] });
});

test('F2 switch chronology is separate from push, pull and competing hypotheses', () => {
  const interview = consolidated();
  const { switchReview } = fixture();
  const timeline = [...switchReview.timeline];
  switchReview.timeline.reverse();
  switchReview.timeline.push({ order: 3, event: 'Unverified later step.', locator: 'missing' });
  const result = reviewSwitch(switchReview, interview);
  assert.deepEqual(result.reportedSequence, timeline);
  assert.deepEqual(result.openTimeline, [{ order: 3, reason: 'incomplete or unsupported chronology' }]);
  assert.deepEqual(result.hypotheses.map(({ role, status }) => [role, status]),
    [['push', 'unverified'], ['pull', 'unverified'], ['competing', 'unverified']]);
  assert.deepEqual(result.prioritized, switchReview.questions.slice(0, 2));
  assert.deepEqual(result.held.map(row => row.question), switchReview.questions.slice(2).map(row => row.question));
  assert.deepEqual(reviewSwitch(switchReview, { observations: [] }).prioritized, []);
});
