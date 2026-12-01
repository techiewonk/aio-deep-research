import { nextUpdate, preflight } from './check-model-training-lineage-and-holdout.mjs';

const examplesPerEpoch = 4;
const draw = state => (Math.imul(state, 1664525) + 1013904223) >>> 0;
const uint32 = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
const present = s => typeof s === 'string' && s.trim().length > 0;
const options = ['seed', 'workers', 'accumulation', 'trainerMode'];

function validRun(run) {
  return present(run.trial) && present(run.parent) && uint32(run.seed) && [1, 2].includes(run.workers) &&
    [1, 2, 4].includes(run.accumulation) && ['automatic', 'manual'].includes(run.trainerMode);
}

export function initialState(run) {
  if (!validRun(run)) throw new Error('invalid toy training conditions');
  return { epoch: 0, updates: 0, rng: run.seed, shards: [{ rank: 0, weight: 0, momentum: 0 }] };
}

// One scalar predictor, four seeded targets per epoch. A batch gradient is the
// mean of its example gradients at the same pre-update weight.
export function trainEpoch(run, state) {
  if (!validRun(run) || ![0, 1].includes(state.epoch)) throw new Error('outside two-epoch toy run');
  let { rng, updates, shards } = state;
  let sum = 0;
  for (let i = 1; i <= examplesPerEpoch; i++) {
    rng = draw(rng);
    const target = 1 + (rng >>> 30);
    sum += shards[0].weight - target;
    if (i % run.accumulation === 0) {
      shards = nextUpdate(shards, [sum / run.accumulation]);
      updates++;
      sum = 0;
    }
  }
  return { epoch: state.epoch + 1, updates, rng, shards };
}

export function verifyContinuation(run, checkpoint) {
  const refused = (issues, changes = []) => ({ exact: false, issues, changes, comparison: null });
  if (!validRun(run)) return refused(['invalid toy training conditions']);
  const changes = options.filter(key => checkpoint.conditions?.[key] !== run[key])
    .map(key => ({ field: key, saved: checkpoint.conditions?.[key] ?? null, requested: run[key] }));
  const issues = changes.length ? ['changed training conditions'] : [];
  let shards;
  try {
    shards = preflight({ ...run, devices: 1, mesh: [1], cpuOffload: 0, hostBudget: 0 }, checkpoint);
  } catch (error) {
    issues.push(error.message);
  }
  const { seed, accumulation } = checkpoint.conditions ?? {};
  let expectedRng = seed;
  for (let i = 0; i < examplesPerEpoch && uint32(expectedRng); i++) expectedRng = draw(expectedRng);
  if (checkpoint.epoch !== 1 || ![1, 2, 4].includes(accumulation) || checkpoint.updates !== examplesPerEpoch / accumulation ||
      !uint32(seed) || checkpoint.rng !== expectedRng) {
    issues.push('invalid epoch, update counter or RNG state');
  }
  if (issues.length) return refused(issues, changes);

  const uninterrupted = trainEpoch(run, trainEpoch(run, initialState(run)));
  const resumed = trainEpoch(run, { ...checkpoint, shards });
  const exact = ['epoch', 'updates', 'rng'].every(key => uninterrupted[key] === resumed[key]) &&
    ['weight', 'momentum'].every(key => uninterrupted.shards[0][key] === resumed.shards[0][key]);
  return { exact, issues: exact ? [] : ['diverged from uninterrupted reference'], changes, comparison: { uninterrupted, resumed } };
}

// Evaluate claims in a supplied record. No launcher, scheduler, clock, or I/O.
export function classifyReceipt({ intent, observedMode, status, expectedParent, checkpoint }) {
  const modes = ['dry-run', 'start', 'resume'];
  const mode = modes.includes(intent) ? intent : 'invalid';
  const issues = [];
  if (mode === 'invalid' || mode !== observedMode) issues.push('invalid or mismatched mode');
  if (status !== 'complete') issues.push(status === 'timeout' ? 'timeout' : 'not complete');
  if (mode === 'resume') {
    if (checkpoint?.confirmed !== true) issues.push('unconfirmed checkpoint');
    if (!present(expectedParent?.id) || !present(expectedParent?.revision) ||
        checkpoint?.id !== expectedParent.id || checkpoint?.revision !== expectedParent.revision) {
      issues.push('checkpoint parent mismatch');
    }
  }
  return { mode, observedMode, status, usableOutput: issues.length === 0 && mode !== 'dry-run', issues };
}
