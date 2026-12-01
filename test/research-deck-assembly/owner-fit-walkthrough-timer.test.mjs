import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  replayStoryboardHandoff,
  reviseTimedStoryboard,
} from '../../skills/research-deck-assembly/scripts/check-held-walkthrough-timelines.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function pin(record) {
  const bytes = Buffer.from(JSON.stringify(record));
  return { bytes, sha256: digest(bytes) };
}

test('a budget-fit revision does not clear a blocked walkthrough handoff', () => {
  const limitation = 'The example covers one fictional display only.';
  const caveatPin = pin({ revision: 'note-v1', limitation });
  const caveatRef = { revision: 'note-v1', locator: '/limitation', sha256: caveatPin.sha256 };
  const setupClip = Buffer.from('setup placeholder');
  const resultClip = Buffer.from('result placeholder');
  const planPin = pin({
    kind: 'synthetic-storyboard', budget: 90,
    requiredCaveat: { sceneId: 'result', ...caveatRef },
    scenes: [
      { id: 'setup', body: 'Introduce the labels.', seconds: 30, clipSha256: digest(setupClip) },
      { id: 'result', body: 'Summarize the example.', seconds: 60, caveat: limitation, clipSha256: digest(resultClip) },
    ],
  });
  // These are pinned declarations, not observations from a timer or child process.
  const baseline = {
    kind: 'synthetic-timing-record', storyboardSha256: planPin.sha256,
    elapsed: 110, timedOut: true, exitStatus: 124,
    scenes: [{ id: 'setup', seconds: 35 }, { id: 'result', seconds: 75 }],
  };
  const baselinePin = pin(baseline);
  const replayPin = pin({
    ...baseline, elapsed: 88, timedOut: false, exitStatus: 1,
    scenes: [{ id: 'setup', seconds: 21 }, { id: 'result', seconds: 67 }],
  });
  const revision = {
    draftSha256: planPin.sha256, timeoutSha256: baselinePin.sha256,
    scenes: [
      { id: 'setup', body: 'Name the example.', seconds: 25 },
      { id: 'result', body: 'State the outcome.', seconds: 65, caveat: limitation },
    ],
  };
  const revisionPin = pin(revision);
  const revise = candidate => reviseTimedStoryboard({ planPin, caveatPin, timeoutPin: baselinePin, revisionPin: candidate });
  const revised = revise(revisionPin);
  assert.deepEqual([revised.budget, revised.declaredElapsed, revised.overrun], [90, 110, 20]);
  assert.equal(revised.evidence, 'synthetic-replay');
  assert.equal(revised.timingKind, 'planned-not-measured');
  assert.equal(revised.revisionSha256, revisionPin.sha256);
  assert.deepEqual(revised.scenes, [
    { id: 'setup', from: 0, to: 25, narration: 'Name the example.' },
    { id: 'result', from: 25, to: 90, narration: `State the outcome. ${limitation}`, caveatRef },
  ]);

  const handoff = replayStoryboardHandoff({
    planPin, baselinePin, replayPin, clipBytes: new Map([['setup', setupClip]]),
  });
  assert.equal(handoff.status, 'blocked');
  assert.equal(handoff.evidence, 'synthetic-replay');
  assert.equal(handoff.playback, 'not-tested');
  assert.deepEqual(handoff.blockers, [
    { code: 'divergent-exit-status', expected: 124, actual: 1, expectedTimedOut: true, actualTimedOut: false },
    { code: 'missing-clip', id: 'result' },
  ]);
  assert.deepEqual([handoff.storyboardSha256, handoff.baselineSha256, handoff.replaySha256],
    [planPin.sha256, baselinePin.sha256, replayPin.sha256]);
  assert.deepEqual([revised.draftSha256, revised.timeoutSha256], [handoff.storyboardSha256, handoff.baselineSha256]);
  assert.deepEqual(handoff.scenes.map(({ id }) => id), ['setup', 'result']);
  assert.deepEqual(handoff.scenes.map(({ baseline: scene }) => scene), revised.declaredScenes);
  assert.deepEqual(handoff.scenes.map(({ replay }) => replay), [
    { id: 'setup', from: 0, to: 21 }, { id: 'result', from: 21, to: 88 },
  ]);
  assert.equal(handoff.scenes[1].clipSha256, digest(resultClip));

  // A repinned revision must still refer to the timeout behind this handoff.
  assert.throws(() => revise(pin({ ...revision, timeoutSha256: handoff.replaySha256 })), /does not bind/);
  // Retaining the caveat somewhere is not enough: it belongs on the result scene.
  assert.throws(() => revise(pin({ ...revision, scenes: [
    { ...revision.scenes[0], caveat: limitation },
    { ...revision.scenes[1], caveat: undefined },
  ] })), /dropped or changed required caveat/);
});
