import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { poolDigest } from '../../skills/research-topic-exploration/scripts/check-frozen-ideation-pool-and-dissent.mjs';
import { checkSelectedPilotDirectionTrace } from '../../skills/research-topic-exploration/scripts/check-selected-pilot-direction-trace.mjs';

const assets = new URL('../../skills/research-topic-exploration/assets/', import.meta.url);
function fixture(name) {
  const md = readFileSync(new URL(`${name}.md`, assets), 'utf8');
  return JSON.parse(md.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
}
const pool = () => fixture('frozen-ideation-pool-and-dissent');
const choice = () => fixture('selected-pilot-direction-trace');
const options = ['ink', 'returns', 'turn-shape', 'mono-spacing', 'after-error', 'grouping', 'ocean-lettering', 'extra-glances', 'felt-echo'];

const declaredChoice = {
  kind: 'toy-pilot-choice',
  replaySha256: '5e9b36f2b5d22475e314c2ac6dfa6695c0285056e88c69a4862d888c066619fe',
  optionId: 'returns',
  optionSha256: 'f4e8e0d83e7484d6e1551330a6702dcab6adbbdf1a3a63f27ba5655c6fb61c7c',
  reason: 'Keep total task time and add clue returns as a separate endpoint.',
};

test('original: register all three lenses before rating, then trace the separate choice to an exact survivor', () => {
  const draft = pool();
  const declaration = choice();
  assert.deepEqual(declaration, declaredChoice);
  const { history, review, selection, replaySha256 } = checkSelectedPilotDirectionTrace(draft, declaration);
  assert.equal(replaySha256, declaredChoice.replaySha256);
  assert.deepEqual(history, draft);
  assert.deepEqual(review.frozen, { index: 15, sha256: '3ced3abc011652fb1c5d6c37dc54ff52c3311251c3bd7ee07947b7d8bb02dc59' });
  assert.deepEqual(history.events.map(row => row.kind), [
    ...Array(6).fill('seed'), ...Array(9).fill('option'), 'freeze', ...Array(9).fill('assess'), 'veto', 'dissent', 'hold',
  ]);
  assert.deepEqual(history.events.slice(6, 9).map(row => [row.id, row.category, row.lineage.inputs]), [
    ['ink', 'intervention', ['color-first', 'color-second', 'color-third']],
    ['returns', 'measurement', ['color-second', 'lookup-trace']],
    ['turn-shape', 'transfer', ['color-third', 'route-shape']],
  ]);
  assert.deepEqual(selection.declaration, declaredChoice);
  assert.deepEqual(selection.variant, history.events[7]);
  assert.equal(selection.variant.id, 'returns');
  assert.equal(poolDigest(selection.variant), declaredChoice.optionSha256);
  assert.deepEqual(selection.variant.observable, {
    measure: 'Number of returns after first reading',
    comparison: 'Blue versus black ink with total task time recorded separately',
    prediction: 'Fewer returns with blue ink even when total task time is unchanged',
  });
  assert.equal(review.assessments.find(row => row.option === selection.variant.id).outcome, 'eligible');
  assert.equal(review.vetoes.some(row => row.option === selection.variant.id), false);
  assert.equal(selection.state, 'selected-in-toy-record-only');
});

test('consolidated: preserve the full pool and separate exclusions, resolve both selected inputs, and retain dissent', () => {
  const { history, review, selection, authorization, pilot } = checkSelectedPilotDirectionTrace(pool(), choice());
  assert.deepEqual(review.options.map(row => row.id), options);
  assert.deepEqual(review.options.slice(0, 3).map(row => [row.id, row.lineage.move, row.mechanism]), [
    ['ink', 'baseline', ['add-blue-ink', 'visual-salience']],
    ['returns', 'recombine', ['count-revisits', 'lookup-burden']],
    ['turn-shape', 'recombine', ['mark-clue-with-turn-shape', 'route-guidance']],
  ]);
  assert.deepEqual(review.assessments.map(row => row.option), options);
  assert.deepEqual(review.assessments.slice(0, 3).map(row => row.outcome), ['eligible', 'eligible', 'eligible']);
  assert.deepEqual(review.duplicates, { 'ocean-lettering': 'ink', 'extra-glances': 'returns' });
  assert.deepEqual(review.assessments.filter(row => row.outcome !== 'eligible').map(row => [row.option, row.outcome, row.reason]), [
    ['ocean-lettering', 'duplicate', 'Same blue ink and salience pathway as ink.'],
    ['extra-glances', 'duplicate', 'Same revisit count and lookup pathway as returns.'],
    ['felt-echo', 'untestable', 'No observable that could distinguish the proposed echo.'],
  ]);
  assert.deepEqual(review.options.find(row => row.id === 'extra-glances').mechanism, selection.variant.mechanism);
  assert.equal(review.options.find(row => row.id === 'felt-echo').observable, null);
  assert.deepEqual(selection.inputs, [
    { kind: 'seed', actor: 'beck', id: 'color-second', idea: 'Use blue lettering for clues.', field: 'print-layout' },
    { kind: 'seed', actor: 'alex', id: 'lookup-trace', idea: 'Count returns to a clue to separate noticing from using it.', field: 'process-measurement' },
  ]);
  assert.deepEqual(review.vetoes, [history.events.find(row => row.kind === 'veto')]);
  assert.deepEqual(review.dissent, [{ kind: 'dissent', actor: 'ellis', option: 'returns',
    reason: 'Returns might reflect confusion as well as difficulty finding the clue.', state: 'unresolved' }]);
  assert.equal(review.held.state, 'held-not-authorized');
  assert.equal(review.novelty, 'not-evaluated');
  assert.equal(review.pilot, 'not-scheduled');
  assert.equal(authorization, 'none');
  assert.equal(pilot, 'not-scheduled');
});

test('a hold is not a selection and the explicit choice cannot claim authorization', () => {
  const draft = pool();
  for (const invalid of [undefined, draft.events.at(-1), { ...choice(), authorized: true }]) {
    assert.throws(() => checkSelectedPilotDirectionTrace(draft, invalid), /separate, bounded toy pilot choice/);
  }
  assert.throws(() => checkSelectedPilotDirectionTrace(draft, { ...choice(), replaySha256: '0'.repeat(64) }), /exact pinned replay/);
  assert.throws(() => checkSelectedPilotDirectionTrace(draft, { ...choice(), optionId: 'turn-shape' }), /exact frozen variant/);
});

test('duplicate, untestable, vetoed, and outside-pool choices cannot be substituted', () => {
  const draft = pool();
  for (const optionId of ['ocean-lettering', 'extra-glances', 'felt-echo', 'mono-spacing', 'not-registered']) {
    const variant = draft.events.find(row => row.kind === 'option' && row.id === optionId);
    const declaration = { ...choice(), optionId, optionSha256: variant ? poolDigest(variant) : '0'.repeat(64) };
    assert.throws(() => checkSelectedPilotDirectionTrace(draft, declaration), /eligible, non-vetoed variant/);
  }
});

test('recomputed hashes cannot replace the pinned history, and rating cannot precede registration', () => {
  const withoutDissent = pool();
  withoutDissent.events = withoutDissent.events.filter(row => row.kind !== 'dissent');
  assert.throws(() => checkSelectedPilotDirectionTrace(withoutDissent, { ...choice(), replaySha256: poolDigest(withoutDissent) }),
    /Pool history does not match/);

  const changedVariant = pool();
  changedVariant.events[7].observable.measure = 'Total number of glances';
  changedVariant.events[15].sha256 = poolDigest(changedVariant.events.slice(0, 15));
  assert.throws(() => checkSelectedPilotDirectionTrace(changedVariant, { ...choice(), replaySha256: poolDigest(changedVariant),
    optionSha256: poolDigest(changedVariant.events[7]) }), /Pool history does not match/);

  const earlyRating = pool();
  earlyRating.events.splice(8, 0, ...earlyRating.events.splice(16, 1));
  assert.throws(() => checkSelectedPilotDirectionTrace(earlyRating, choice()), /Review must follow the pool freeze/);
});
