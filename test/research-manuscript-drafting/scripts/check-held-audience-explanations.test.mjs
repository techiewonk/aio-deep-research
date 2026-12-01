import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { explainMethods } from '../../../skills/research-manuscript-drafting/scripts/check-held-audience-explanations.mjs';

const held = Object.freeze({
  revision: 'toy-card-methods:r1',
  locator: 'Methods §1, paragraph 1',
  passage: 'The procedure sorts cards into groups and counts the cards in each group. It does not predict future counts.',
});
const pin = '808fb2ecd474d22503351eb5a1783bc4b096a21e6f544809101f0cfb6f0a796f';
const input = { held, pin, audiences: ['novice', 'specialist'] };
const prediction = 'It is like a crystal ball that tells you how many cards will arrive tomorrow.';
const tally = 'It is like tallying the contents of each sorted pile.';
const propose = (audience, text) => ({ audience, text });
const rePin = ({ revision, locator, passage }) => createHash('sha256').update(JSON.stringify([revision, locator, passage]), 'utf8').digest('hex');

 test('original: produces distinct explanations with methods locators and flags an overstatement', () => {
  const { explanations, findings } = explainMethods({ ...input, analogies: [propose('novice', prediction)] });
  assert.deepEqual(explanations.map(e => [e.audience, e.copy]), [
    ['novice', 'Put the cards into groups, then count how many are in each group. This does not tell you how many there will be next time. [toy-card-methods:r1, Methods §1, paragraph 1]'],
    ['specialist', 'The procedure sorts cards and reports observed counts by group; it does not estimate future counts. [toy-card-methods:r1, Methods §1, paragraph 1]'],
  ]);
  assert.deepEqual(findings, [{
    ...propose('novice', prediction), code: 'unsupported-analogy',
    reason: 'Only the exact tally analogy is supported by this fixture; the method describes observed counts, not future counts.',
  }]);
});

test('original rejection cases: stale source fields and incomplete audience coverage', () => {
  const tiles = { ...held, passage: held.passage.replaceAll('cards', 'tiles') };
  for (const changed of [tiles, { ...held, locator: 'Methods §2' }, { ...held, revision: 'toy-card-methods:r2' }]) {
    assert.throws(() => explainMethods({ ...input, held: changed }), /stale methods pin/);
  }
  for (const audiences of [['novice'], ['novice', ,], ['novice', 'novice'], ['novice', 'editor']]) {
    assert.throws(() => explainMethods({ ...input, audiences }), /novice and specialist/);
  }
  assert.ok(explainMethods({ ...input, held: tiles, pin: rePin(tiles) }).explanations.every(e => e.copy.includes('tiles')));
});

test('consolidated: cites the same source in both explanations and flags the analogy for each affected audience', () => {
  const { explanations, findings } = explainMethods({
    ...input,
    analogies: [propose('novice', prediction), propose('specialist', prediction), propose('novice', tally)],
  });
  const source = { revision: held.revision, locator: held.locator, sha256: pin };
  assert.deepEqual(explanations.map(e => e.source), [source, source]);
  assert.ok(explanations.every(e => e.copy.endsWith(`[${held.revision}, ${held.locator}]`) && !e.copy.includes(prediction)));
  assert.deepEqual(findings.map(({ audience, text, code }) => [audience, text, code]), [
    ['novice', prediction, 'unsupported-analogy'], ['specialist', prediction, 'unsupported-analogy'],
  ]);
  assert.ok(explanations[0].copy.includes(tally));
  assert.ok(!explanations[1].copy.includes(tally));
});

test('consolidated rejection cases: an unsupported rider, an unknown passage, and malformed proposals', () => {
  const rider = `${tally} ${prediction}`;
  const { explanations, findings } = explainMethods({ ...input, analogies: [propose('novice', rider)] });
  assert.ok(explanations.every(e => !e.copy.includes(tally) && !e.copy.includes(prediction)));
  assert.deepEqual(findings.map(({ audience, text, code }) => [audience, text, code]), [['novice', rider, 'unsupported-analogy']]);
  for (const passage of [held.passage.replace(' It does not predict future counts.', ''), `${held.passage}\n`]) {
    const unknown = { ...held, passage };
    assert.throws(() => explainMethods({ ...input, held: unknown, pin: rePin(unknown) }), /Unsupported toy methods passage/);
  }
  for (const analogies of [[propose('editor', tally)], [propose('novice', '')], [null], Array(9).fill(propose('novice', tally))]) {
    assert.throws(() => explainMethods({ ...input, analogies }), /Invalid toy analogy proposals/);
  }
});
