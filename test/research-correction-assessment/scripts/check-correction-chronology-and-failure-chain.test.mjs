import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessFailureChain, correctionTimeline,
} from '../../../skills/research-correction-assessment/scripts/check-correction-chronology-and-failure-chain.mjs';

const event = (id, day, kind, locator, fields = {}) => ({
  id, at: `2030-01-0${day}T12:00:00.000Z`, kind, locator, ...fields,
});
const closed = event('close', 1, 'ticket-closed', 'ticket-log#close');
const unavailable = event('missing', 2, 'supplement-unavailable', 'supplement-register#day-2');

test('administrative closure precedes a missing replacement and leaves resolution pending', () => {
  const input = [unavailable, closed];
  assert.deepEqual(correctionTimeline(input), {
    chronology: [closed, unavailable], administrativeStatus: 'closed',
    scientificResolution: 'pending', evidenceMode: 'supplied-records-only',
  });
  assert.deepEqual(input, [unavailable, closed]);

  const revision = 'a'.repeat(64);
  const available = event('found', 3, 'supplement-available', 'supplement-register#day-3', { revision });
  const check = event('check', 4, 'independent-verification', 'check-log#day-4', { revision, passed: true });
  assert.equal(correctionTimeline([...input, available]).scientificResolution, 'pending');
  assert.equal(correctionTimeline([...input, available, { ...check, revision: 'b'.repeat(64) }]).scientificResolution, 'pending');
  assert.equal(correctionTimeline([...input, available, { ...check, at: available.at }]).scientificResolution, 'pending');
  assert.equal(correctionTimeline([...input, available, check]).scientificResolution, 'verification-recorded');
  assert.equal(correctionTimeline([...input, available, check, { ...unavailable, id: 'ambiguous', at: available.at }]).scientificResolution, 'pending');
});

const incident = {
  nodes: [
    { id: 'dropped-input', type: 'cause' },
    { id: 'incomplete-batch', type: 'failure-mode' },
    { id: 'published-total', type: 'result' },
    { id: 'later-summary', type: 'downstream-effect' },
  ],
  causeId: 'dropped-input', resultId: 'published-total',
};
const observed = [
  { id: 'e1', from: 'dropped-input', to: 'incomplete-batch', support: 'observed', locator: 'import-log#row-3' },
  { id: 'e2', from: 'incomplete-batch', to: 'published-total', support: 'observed', locator: 'comparison#row-7' },
];
const downstream = { id: 'e3', from: 'published-total', to: 'later-summary', support: 'unsupported' };

test('dropped-input chain distinguishes located observations from unsupported effects', () => {
  const result = assessFailureChain({ ...incident, edges: [...observed, downstream] });
  assert.deepEqual(result, {
    cycle: false,
    evidence: observed.map(({ id, from, to, locator }) => ({ id, from, to, locator })),
    unsupportedRootEdges: [], unsupportedDownstreamEffects: ['later-summary'],
    rootCause: 'supported-by-supplied-evidence', evidenceMode: 'supplied-records-only',
  });

  const loop = { id: 'back', from: 'published-total', to: 'incomplete-batch', support: 'hypothetical' };
  const cyclic = assessFailureChain({ ...incident, edges: [...observed, downstream, loop] });
  assert.equal(cyclic.cycle, true);
  assert.equal(cyclic.rootCause, 'pending');

  for (const edge of [{ ...observed[1], support: 'hypothetical' }, { ...observed[1], locator: '' }]) {
    const unsupported = assessFailureChain({ ...incident, edges: [observed[0], edge, downstream] });
    assert.equal(unsupported.cycle, false);
    assert.deepEqual(unsupported.unsupportedRootEdges, ['e2']);
    assert.deepEqual(unsupported.evidence, []);
    assert.equal(unsupported.rootCause, 'pending');
  }
});
