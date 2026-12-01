import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayCampaign, reviewAttempts } from '../../../skills/research-experiment-execution/scripts/check-campaign-and-attempt-retrospective.mjs';
import * as legacy from '../../../skills/research-experiment-execution/scripts/check-campaign-and-attempt-retrospective.mjs';

const asset = new URL('../../../skills/research-experiment-execution/assets/campaign-replay-and-attempt-retrospective.md', import.meta.url);
const source = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
const blocks = [...source.matchAll(/^```json (campaign|retrospective)\n([\s\S]*?)\n```$/gm)];
assert.deepEqual(blocks.map(block => block[1]), ['campaign', 'retrospective']);
const [{ plan, first, resume }, { receipts, cause, prevention }] = blocks.map(block => JSON.parse(block[2]));
const held = () => JSON.parse(JSON.stringify(replayCampaign(plan, first).checkpoint));
const atCap = () => replayCampaign(plan, resume, held());
const review = () => reviewAttempts(receipts, cause, prevention);
const chronology = ['hold-01', 'hold-02', 'hold-03'];

test('historical import exposes the same replay functions', () => {
  assert.deepEqual({ ...legacy }, { replayCampaign, reviewAttempts });
});

test('campaign original: a persisted resume keeps dispositions and the original budget', () => {
  const initial = replayCampaign(plan, first);
  assert.deepEqual([initial.attempts, initial.remaining, initial.cap], [1, 3, 4]);
  const partial = replayCampaign(plan, resume.slice(0, 2), held());
  assert.deepEqual([partial.attempts, partial.remaining, partial.cap, partial.status], [2, 2, 4, 'under-cap']);
  assert.deepEqual(partial.decisions, [
    { id: 'pruned', status: 'pruned', reason: 'Redundant pilot at this chunk size.' },
    { id: 'sort-a', status: 'completed', comparable: true },
    { id: 'infeasible', status: 'infeasible', reason: 'Chunk size must be positive.' },
    { id: 'duplicate', status: 'duplicate', duplicateOf: 'sort-a' },
    { id: 'failed', status: 'failed', reason: 'Input fixture was absent at launch.' },
  ]);
});

test('campaign original: the highest planned candidate keeps its prune reason but no observed rank', () => {
  const result = atCap();
  assert.equal(result.plannedRanking[0], 'pruned');
  assert.deepEqual(result.decisions.find(row => row.id === 'pruned'), {
    id: 'pruned', status: 'pruned', reason: 'Redundant pilot at this chunk size.',
  });
  assert.ok(!result.observedRanking.includes('pruned'));
  assert.deepEqual(result.observedRanking, ['sort-b', 'sort-a']);
});

test('campaign consolidated: at cap keep excluded candidates but rank only comparable completions', () => {
  const result = atCap();
  assert.deepEqual([result.cap, result.attempts, result.remaining, result.status], [4, 4, 0, 'cap-reached']);
  assert.deepEqual(result.decisions.map(row => [row.id, row.status]), [
    ['pruned', 'pruned'], ['sort-a', 'completed'], ['infeasible', 'infeasible'], ['duplicate', 'duplicate'],
    ['failed', 'failed'], ['noncomparable', 'completed'], ['sort-b', 'completed'],
  ]);
  assert.equal(result.decisions.find(row => row.id === 'noncomparable').comparable, false);
  assert.deepEqual(result.observedRanking, ['sort-b', 'sort-a']);
});

test('campaign guards refuse a higher cap, changed comparison, false deduplication and an extra launch record', () => {
  assert.throws(() => replayCampaign({ ...plan, cap: 5 }, resume, held()), /original frozen plan/);
  assert.throws(() => replayCampaign({ ...plan, comparison: 'toy-list-v2' }, resume, held()), /original frozen plan/);
  assert.throws(() => replayCampaign(plan, [{ ...resume[0], duplicateOf: 'infeasible' }], held()), /first disposition/);
  assert.throws(() => replayCampaign(plan, [{ id: 'extra', status: 'failed', reason: 'Synthetic record' }], atCap().checkpoint), /cap exceeded/);
  assert.deepEqual(atCap(), replayCampaign(plan, [...first, ...resume]));
});

test('retrospective original: reorder timestamped receipts and carry each affected claim to the handoff', () => {
  assert.deepEqual(receipts.map(row => row.id), ['hold-03', 'hold-01', 'hold-02']);
  const result = review();
  assert.deepEqual(result.timeline.map(({ receiptId, at, claims }) => [receiptId, at, claims]), [
    ['hold-01', '2025-01-01T09:00:00.000Z', ['throughput', 'repeatability']],
    ['hold-02', '2025-01-01T09:10:00.000Z', ['throughput']],
    ['hold-03', '2025-01-01T09:20:00.000Z', ['repeatability']],
  ]);
  assert.equal(result.prevention.status, 'open-pending-independent-retest');
});

test('retrospective original: one effective safeguard does not verify the cause or close prevention', () => {
  const result = review();
  assert.deepEqual(result.timeline.map(row => row.receiptId), chronology);
  assert.deepEqual(result.cause, { hypothesis: cause.hypothesis, status: 'unverified' });
  assert.deepEqual(result.effectiveSafeguards, [{ receiptId: 'hold-02', id: 'ranking-filter', observed: 'excluded' }]);
  assert.deepEqual(result.prevention, { ...prevention, status: 'open-pending-independent-retest' });
});

test('retrospective consolidated: ordered receipt links credit a replayed safeguard while retest is pending', () => {
  const result = review();
  const safeguard = result.effectiveSafeguards[0];
  assert.equal(result.effectiveSafeguards.length, 1);
  assert.deepEqual(result.timeline.map(row => [row.receiptId, row.claims]), [
    ['hold-01', ['throughput', 'repeatability']], ['hold-02', ['throughput']], ['hold-03', ['repeatability']],
  ]);
  const replay = atCap();
  const failed = replay.decisions.find(row => row.status === 'failed');
  assert.equal(safeguard.observed, replay.observedRanking.includes(failed.id) ? 'included' : 'excluded');
  assert.equal(safeguard.receiptId, 'hold-02');
  assert.equal(result.prevention.status, 'open-pending-independent-retest');
});

test('retrospective guards do not credit a mismatched safeguard or accept an ambiguous receipt ID', () => {
  const changed = structuredClone(receipts);
  changed[2].safeguard.observed = 'included';
  assert.deepEqual(reviewAttempts(changed, cause, prevention).effectiveSafeguards, []);
  changed[2].id = changed[0].id;
  assert.throws(() => reviewAttempts(changed, cause, prevention), /invalid held receipt/i);
});
