import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { replayAdjustmentAndOverlap } from '../../../skills/research-study-design/scripts/check-adjustment-and-overlap-replay.mjs';

const fixture = readFileSync(new URL('../../../skills/research-study-design/assets/adjustment-and-overlap-replay.md', import.meta.url));
const noOverlapObserved = {
  control: { n: 0, meanMinutes: null },
  treated: { n: 2, meanMinutes: 8 },
};
const colliderError = /Reject R: conditioning on the collider opens A -> R <- Y/;

// Both source cases have the same original acceptance, and the same consolidated acceptance.
test('original acceptance: adjust for the confounder, not the collider; exact matching cannot recover missing support', () => {
  const result = replayAdjustmentAndOverlap(fixture, ['C']);
  assert.equal(result.estimand, 'E[Y(1) - Y(0) | G = g]');
  assert.deepEqual(result.adjustmentWithinDesk, ['C']);
  assert.equal(result.adjustmentReason, 'C blocks A <- C -> Y within G.');
  assert.deepEqual(result.colliders, ['R']);
  assert.throws(() => replayAdjustmentAndOverlap(fixture, ['C', 'R']), colliderError);
  assert.throws(() => replayAdjustmentAndOverlap(fixture, []), /adjust for C to block A <- C -> Y/);

  const [supported, unsupported] = result.desks;
  assert.deepEqual(supported.cells, [
    { C: 0, nControl: 2, nTreated: 1, pairs: [['r01', 'r03']] },
    { C: 1, nControl: 1, nTreated: 2, pairs: [['r04', 'r05']] },
  ]);
  assert.deepEqual(supported.meanWorkload, {
    before: { control: 1 / 3, treated: 2 / 3 },
    after: { control: 0.5, treated: 0.5 },
  });
  assert.equal(supported.matchedContrastMinutes, 2);
  assert.deepEqual(unsupported.cells, [
    { C: 0, nControl: 0, nTreated: 1, pairs: [] },
    { C: 1, nControl: 0, nTreated: 1, pairs: [] },
  ]);
  assert.equal(unsupported.status, 'unidentified-no-overlap');
  assert.equal(unsupported.matchedContrastMinutes, null);
  assert.deepEqual(unsupported.observed, noOverlapObserved);
});

test('consolidated acceptance: graph-justified subgroup estimand, rejected collider, and descriptive-only no-overlap handoff', () => {
  const result = replayAdjustmentAndOverlap(fixture);
  assert.equal(result.revision, 'express-timetable-r1');
  assert.equal(result.estimand, 'E[Y(1) - Y(0) | G = g]');
  assert.deepEqual(result.adjustmentWithinDesk, ['C']);
  assert.equal(result.adjustmentReason, 'C blocks A <- C -> Y within G.');
  assert.throws(() => replayAdjustmentAndOverlap(fixture, ['R']), colliderError);
  const [supported, unsupported] = result.desks;
  assert.equal(supported.G, 0);
  assert.equal(supported.status, 'contrast-under-toy-assumptions');
  assert.deepEqual(supported.observed, {
    control: { n: 3, meanMinutes: 16 / 3 },
    treated: { n: 3, meanMinutes: 26 / 3 },
  });
  assert.equal(unsupported.G, 1);
  assert.deepEqual(unsupported.observed, noOverlapObserved);
  assert.equal(unsupported.status, 'unidentified-no-overlap');
  assert.equal(unsupported.matchedContrastMinutes, null);
  assert.equal(result.overall, 'unidentified-no-overlap');
});

test('synthetic record pin rejects changes to observations and graph edges', () => {
  assert.equal(replayAdjustmentAndOverlap(fixture).recordSha256, 'd9d30bb4dc8bca4a9d1b6d3f871e3c4c11785e294be2e87b97efbf6504e9a777');
  const markdown = fixture.toString('utf8');
  for (const changed of [
    markdown.replace('["r08",1,1,1,10,1]', '["r08",1,1,0,10,1]'),
    markdown.replace('["Y","R"]', '["R","Y"]'),
  ]) {
    assert.notEqual(changed, markdown);
    assert.throws(() => replayAdjustmentAndOverlap(Buffer.from(changed)), /Replay record digest mismatch/);
  }
  const crlf = Buffer.from(markdown.replace(/\r?\n/g, '\r\n'));
  assert.deepEqual(replayAdjustmentAndOverlap(crlf), replayAdjustmentAndOverlap(fixture));
});

test('replay fails closed on an oversized fixture or duplicate block', () => {
  assert.throws(() => replayAdjustmentAndOverlap(Buffer.alloc(16 * 1024 + 1)), /Replay exceeds 16 KiB/);
  assert.throws(() => replayAdjustmentAndOverlap(Buffer.concat([fixture, fixture])), /Expected exactly one replay block/);
});
