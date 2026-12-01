import { createHash } from 'node:crypto';

// Replay inert fixture records only. No execution, playback, or export approval.
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const validDigest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const positiveSeconds = value => Number.isSafeInteger(value) && value > 0 && value <= 3600;
const text = value => typeof value === 'string' && value.trim().length > 0;
const need = (ok, message) => { if (!ok) throw new Error(message); };

// Deliberately accepts only the compact JSON.stringify representation, rejecting duplicate keys and ambiguous numbers.
export function parsePinnedRecord(bytes, expectedSha256) {
  need(Buffer.isBuffer(bytes) && bytes.length <= 16 * 1024, 'Expected at most 16 KiB of bytes.');
  need(validDigest(expectedSha256) && digest(bytes) === expectedSha256, 'Record pin mismatch.');
  let value;
  try {
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    value = JSON.parse(source);
    need(JSON.stringify(value) === source, 'Expected compact JSON without duplicate keys.');
  } catch {
    throw new Error('Expected compact UTF-8 JSON without duplicate keys.');
  }
  return value;
}

const read = ({ bytes, sha256 }) => parsePinnedRecord(bytes, sha256);

function timecode(scenes) {
  let at = 0;
  return scenes.map(({ id, seconds }) => {
    need(positiveSeconds(seconds), 'Invalid scene duration.');
    const from = at;
    at += seconds;
    return { id, from, to: at };
  });
}

function sameOrder(scenes, plan) {
  return Array.isArray(scenes) && scenes.length === plan.scenes.length &&
    scenes.every((row, i) => row?.id === plan.scenes[i].id);
}

function readPlan(pin) {
  const plan = read(pin);
  need(plan?.kind === 'synthetic-storyboard' && positiveSeconds(plan.budget) &&
    Array.isArray(plan.scenes) && plan.scenes.length >= 1 && plan.scenes.length <= 16, 'Invalid storyboard.');
  const ids = new Set();
  for (const scene of plan.scenes) {
    need(scene && typeof scene.id === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(scene.id) &&
      !ids.has(scene.id) && text(scene.body) && validDigest(scene.clipSha256), 'Invalid storyboard scene.');
    ids.add(scene.id);
  }
  const ref = plan.requiredCaveat;
  need(ids.has(ref?.sceneId) && ref.locator === '/limitation' && text(ref.revision) && validDigest(ref.sha256),
    'Invalid caveat reference.');
  need(timecode(plan.scenes).at(-1).to === plan.budget, 'Draft timecodes do not match budget.');
  return plan;
}

function readRun(pin, planSha256, plan) {
  const run = read(pin);
  need(run?.kind === 'synthetic-timing-record' && run.storyboardSha256 === planSha256, 'Run does not bind to storyboard.');
  need(Number.isInteger(run.exitStatus) && run.exitStatus >= 0 && run.exitStatus <= 255 &&
    typeof run.timedOut === 'boolean', 'Invalid run status.');
  need(sameOrder(run.scenes, plan), 'Run scene order mismatch.');
  const scenes = timecode(run.scenes);
  need(positiveSeconds(run.elapsed) && scenes.at(-1).to === run.elapsed, 'Run timecodes do not match elapsed time.');
  return { ...run, scenes };
}

export function reviseTimedStoryboard({ planPin, caveatPin, timeoutPin, revisionPin }) {
  const plan = readPlan(planPin);
  const run = readRun(timeoutPin, planPin.sha256, plan);
  need(run.timedOut && run.elapsed > plan.budget, 'Expected a recorded timeout over budget.');
  const source = read(caveatPin);
  const ref = plan.requiredCaveat;
  need(caveatPin.sha256 === ref.sha256 && source?.revision === ref.revision && text(source.limitation), 'Caveat source mismatch.');
  const caveatIndex = plan.scenes.findIndex(({ id }) => id === ref.sceneId);
  need(plan.scenes[caveatIndex].caveat === source.limitation, 'Draft lacks required caveat.');

  const revision = read(revisionPin);
  need(revision?.draftSha256 === planPin.sha256 && revision.timeoutSha256 === timeoutPin.sha256,
    'Revision does not bind to draft and timeout.');
  need(sameOrder(revision.scenes, plan) && revision.scenes.every(row => text(row.body)), 'Invalid revision scenes or scene order.');
  need(revision.scenes[caveatIndex].caveat === source.limitation, 'Revision dropped or changed required caveat.');
  const timing = timecode(revision.scenes);
  need(timing.at(-1).to <= plan.budget, 'Revised plan remains over budget.');
  return {
    evidence: 'synthetic-replay', draftSha256: planPin.sha256, timeoutSha256: timeoutPin.sha256,
    revisionSha256: revisionPin.sha256, budget: plan.budget, declaredElapsed: run.elapsed,
    overrun: run.elapsed - plan.budget, timingKind: 'planned-not-measured', declaredScenes: run.scenes,
    scenes: timing.map((row, i) => {
      const narration = revision.scenes[i].body;
      if (i !== caveatIndex) return { ...row, narration };
      const { revision: sourceRevision, locator, sha256 } = ref;
      return { ...row, narration: `${narration} ${source.limitation}`, caveatRef: { revision: sourceRevision, locator, sha256 } };
    }),
  };
}

export function replayStoryboardHandoff({ planPin, baselinePin, replayPin, clipBytes }) {
  const plan = readPlan(planPin);
  const baseline = readRun(baselinePin, planPin.sha256, plan);
  const replay = readRun(replayPin, planPin.sha256, plan);
  need(clipBytes instanceof Map && clipBytes.size <= plan.scenes.length, 'Expected a bounded map of clip fixture bytes.');
  const ids = new Set(plan.scenes.map(({ id }) => id));
  for (const id of clipBytes.keys()) need(ids.has(id), 'Unknown clip fixture scene.');
  const blockers = [];
  if (baseline.exitStatus !== replay.exitStatus || baseline.timedOut !== replay.timedOut) {
    blockers.push({ code: 'divergent-exit-status', expected: baseline.exitStatus, actual: replay.exitStatus,
      expectedTimedOut: baseline.timedOut, actualTimedOut: replay.timedOut });
  }
  const scenes = plan.scenes.map((row, i) => {
    if (!clipBytes.has(row.id)) blockers.push({ code: 'missing-clip', id: row.id });
    else {
      const bytes = clipBytes.get(row.id);
      if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > 16 * 1024 || digest(bytes) !== row.clipSha256) {
        blockers.push({ code: 'clip-pin-mismatch', id: row.id });
      }
    }
    return { id: row.id, clipSha256: row.clipSha256, baseline: baseline.scenes[i], replay: replay.scenes[i] };
  });
  return { status: blockers.length ? 'blocked' : 'fixture-checks-clear', blockers, scenes,
    storyboardSha256: planPin.sha256, baselineSha256: baselinePin.sha256, replaySha256: replayPin.sha256,
    evidence: 'synthetic-replay', playback: 'not-tested' };
}
