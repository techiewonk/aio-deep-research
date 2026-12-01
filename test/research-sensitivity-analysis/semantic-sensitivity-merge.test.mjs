import assert from 'node:assert/strict';
import test from 'node:test';
import * as canonical from '../../skills/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.mjs';
import * as bundle from '../../skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs';

test('flip-boundary checks are exported once and shared by the frozen-grid bundle', () => {
  assert.deepEqual(Object.keys(canonical), ['bracketFlip', 'finiteFlip', 'reportFlipBoundary']);
  assert.deepEqual(Object.keys(bundle), [
    'bracketFlip', 'compareProxies', 'compareReceipts', 'falsificationWorklist', 'finiteFlip',
    'freezeGrid', 'placeboInTime', 'replayPairedNull', 'replayRubric', 'scoreReplayAnswer',
  ]);
  assert.equal(bundle.finiteFlip, canonical.finiteFlip);
  assert.equal(bundle.bracketFlip, canonical.bracketFlip);
});
