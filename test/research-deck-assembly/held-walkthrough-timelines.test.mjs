import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { reviseTimedStoryboard, replayStoryboardHandoff } from '../../skills/research-deck-assembly/scripts/check-held-walkthrough-timelines.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function pin(value) {
  const bytes = Buffer.from(JSON.stringify(value));
  return { bytes, sha256: sha(bytes) };
}

const limitation = 'Only one fictional batch was inspected.';
const caveatPin = pin({ revision: 'note-v1', limitation });
// Insert clips in the opposite order to the storyboard: only storyboard order counts.
const clipBytes = new Map([
  ['result', Buffer.from('inert result placeholder')], ['setup', Buffer.from('inert setup placeholder')],
]);
const planPin = pin({ kind: 'synthetic-storyboard', budget: 90, requiredCaveat: {
  sceneId: 'result', revision: 'note-v1', locator: '/limitation', sha256: caveatPin.sha256,
}, scenes: [
  { id: 'setup', body: 'Introduce the toy fixture and its labels.', seconds: 30, clipSha256: sha(clipBytes.get('setup')) },
  { id: 'result', body: 'Describe the toy outcome and repeat the setup.', caveat: limitation,
    seconds: 60, clipSha256: sha(clipBytes.get('result')) },
] });
const baseline = { kind: 'synthetic-timing-record', storyboardSha256: planPin.sha256, elapsed: 110,
  timedOut: true, exitStatus: 124, scenes: [{ id: 'setup', seconds: 35 }, { id: 'result', seconds: 75 }] };
const baselinePin = pin(baseline);
const revision = { draftSha256: planPin.sha256, timeoutSha256: baselinePin.sha256, scenes: [
  { id: 'setup', body: 'Introduce the fixture.', seconds: 25 },
  { id: 'result', body: 'State the outcome.', seconds: 65, caveat: limitation },
] };
const revisionPin = pin(revision);
const original = changes => reviseTimedStoryboard({ planPin, caveatPin, timeoutPin: baselinePin, revisionPin, ...changes });
const replay = { ...baseline, elapsed: 105, scenes: [{ id: 'setup', seconds: 40 }, { id: 'result', seconds: 65 }] };
const replayPin = pin(replay);
const consolidated = changes => replayStoryboardHandoff({ planPin, baselinePin, replayPin, clipBytes, ...changes });
const declaredScenes = [{ id: 'setup', from: 0, to: 35 }, { id: 'result', from: 35, to: 110 }];

test('original: identify a 20-second overrun and retain the source-linked caveat in the 90-second revision', () => {
  const proof = original();
  assert.deepEqual([proof.budget, proof.declaredElapsed, proof.overrun], [90, 110, 20]);
  assert.deepEqual([proof.draftSha256, proof.timeoutSha256, proof.revisionSha256],
    [planPin.sha256, baselinePin.sha256, revisionPin.sha256]);
  assert.equal(proof.evidence, 'synthetic-replay');
  assert.equal(proof.timingKind, 'planned-not-measured');
  assert.deepEqual(proof.declaredScenes, declaredScenes);
  assert.deepEqual(proof.scenes, [
    { id: 'setup', from: 0, to: 25, narration: 'Introduce the fixture.' },
    { id: 'result', from: 25, to: 90, narration: `State the outcome. ${limitation}`,
      caveatRef: { revision: 'note-v1', locator: '/limitation', sha256: caveatPin.sha256 } },
  ]);
});

test('original: reject missing or changed caveat, stale source, over-budget revision and non-timeout', () => {
  const reviseResult = changes => pin({ ...revision, scenes: [revision.scenes[0], { ...revision.scenes[1], ...changes }] });
  for (const caveat of [undefined, 'All batches were inspected.']) {
    assert.throws(() => original({ revisionPin: reviseResult({ caveat }) }), /dropped or changed/);
  }
  assert.throws(() => original({ revisionPin: reviseResult({ seconds: 66 }) }), /over budget/);
  assert.throws(() => original({ caveatPin: pin({ revision: 'note-v2', limitation }) }), /source mismatch/);
  assert.throws(() => original({ timeoutPin: pin({ ...baseline, timedOut: false, exitStatus: 0 }) }), /expected a recorded timeout/i);
});

test('original: reject a revision tied to another run or with scenes reordered', () => {
  assert.throws(() => original({ timeoutPin: replayPin }), /does not bind/);
  assert.throws(() => original({ revisionPin: pin({ ...revision, scenes: [...revision.scenes].reverse() }) }), /scene order/);
});

test('consolidated: independently block a different exit status and a missing clip while retaining ordered run times and pins', () => {
  const clear = consolidated();
  assert.equal(clear.status, 'fixture-checks-clear');
  assert.deepEqual(clear.blockers, []);
  assert.equal(clear.playback, 'not-tested');
  const missing = consolidated({ clipBytes: new Map([['setup', clipBytes.get('setup')]]) });
  const divergentPin = pin({ ...replay, exitStatus: 1 });
  const divergent = consolidated({ replayPin: divergentPin });
  assert.deepEqual(missing.blockers, [{ code: 'missing-clip', id: 'result' }]);
  assert.deepEqual(divergent.blockers, [{ code: 'divergent-exit-status', expected: 124, actual: 1,
    expectedTimedOut: true, actualTimedOut: true }]);
  for (const [out, replayRecord] of [[missing, replayPin], [divergent, divergentPin]]) {
    assert.equal(out.status, 'blocked');
    assert.equal(out.playback, 'not-tested');
    assert.equal(out.evidence, 'synthetic-replay');
    assert.deepEqual([out.storyboardSha256, out.baselineSha256, out.replaySha256],
      [planPin.sha256, baselinePin.sha256, replayRecord.sha256]);
    assert.deepEqual(out.scenes, [
      { id: 'setup', clipSha256: sha(clipBytes.get('setup')), baseline: declaredScenes[0], replay: { id: 'setup', from: 0, to: 40 } },
      { id: 'result', clipSha256: sha(clipBytes.get('result')), baseline: declaredScenes[1], replay: { id: 'result', from: 40, to: 105 } },
    ]);
  }
});

test('consolidated: reject tampered, stale, reordered or arithmetically inconsistent run evidence', () => {
  assert.throws(() => consolidated({ replayPin: { ...replayPin, bytes: Buffer.from('{}') } }), /pin mismatch/i);
  assert.throws(() => consolidated({ replayPin: pin({ ...replay, storyboardSha256: '0'.repeat(64) }) }), /does not bind/);
  assert.throws(() => consolidated({ replayPin: pin({ ...replay, scenes: [...replay.scenes].reverse() }) }), /scene order/);
  assert.throws(() => consolidated({ replayPin: pin({ ...replay, elapsed: 106 }) }), /do not match elapsed time/);
});

test('consolidated: bound clip bytes and keep simultaneous blockers', () => {
  const wrong = new Map(clipBytes).set('result', clipBytes.get('setup'));
  assert.deepEqual(consolidated({ clipBytes: wrong }).blockers, [{ code: 'clip-pin-mismatch', id: 'result' }]);
  const oversized = new Map([['setup', Buffer.alloc(16 * 1024 + 1)]]);
  const proof = consolidated({ clipBytes: oversized, replayPin: pin({ ...replay, timedOut: false }) });
  assert.equal(proof.status, 'blocked');
  assert.deepEqual(proof.blockers, [
    { code: 'divergent-exit-status', expected: 124, actual: 124, expectedTimedOut: true, actualTimedOut: false },
    { code: 'clip-pin-mismatch', id: 'setup' }, { code: 'missing-clip', id: 'result' },
  ]);
  assert.throws(() => consolidated({ clipBytes: new Map([['unplanned', clipBytes.get('setup')]]) }), /unknown clip fixture scene/i);
});
