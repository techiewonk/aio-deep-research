import { createHash } from 'node:crypto';
import { baselineReceipt, checkReuse, compareFormatting, nextUpdate } from './check-model-training-lineage-and-holdout.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const need = (ok, message) => { if (!ok) throw new Error(message); };
const same = (a, b) => digest(a) === digest(b);
const finite = Number.isFinite;
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

// A pinned plan is separate from a receipt; even a newly generated receipt cannot change its split.
export function replayBaseline(plan, training, evaluation, config, previous) {
  need(plan.splitSha256 === digest([training, evaluation]), 'wrong pinned split');
  need(same(plan.config, config), 'wrong pinned configuration');
  if (previous) checkReuse(previous, training, evaluation, config);
  const receipt = baselineReceipt(training, evaluation, config);
  if (previous) need(same(previous, receipt), 'model or evaluation receipt mismatch');
  return receipt;
}
export const pinBaseline = (training, evaluation, config) => ({ splitSha256: digest([training, evaluation]), config: structuredClone(config) });

export function compareAdapter(plan, base, full, adapter) {
  need(base.tensors.length && base.tensors.every(t => t.trainable === false && finite(t.value)), 'trainable or invalid base tensor');
  need(base.revision === plan.baseRevision && adapter.reloadRevision === base.revision, 'wrong base revision');
  need(Number.isSafeInteger(plan.budget) && plan.budget > 0 && [full, adapter].every(r => r.budget === plan.budget), 'unequal input budget');
  const baseSha256 = digest(base);
  for (const [kind, run] of [['full', full], ['adapter', adapter]]) {
    need(run.task === plan.task && run.split === plan.split && run.parent === baseSha256 && run.weights.length === base.tensors.length &&
      run.weights.every(finite) && run.checkpoint === digest([kind, run.parent, run.task, run.split, run.budget, run.weights]), 'unmatched task, split or checkpoint lineage');
  }
  const slots = new Set(plan.adapterSlots);
  need(slots.size > 0 && slots.size === plan.adapterSlots.length && [...slots].every(i => Number.isInteger(i) && i >= 0 && i < base.tensors.length) &&
    adapter.weights.every((delta, i) => slots.has(i) || delta === 0), 'invalid adapter slots');
  const adapterWeights = adapter.weights.map((delta, i) => delta + base.tensors[i].value);
  const reloaded = JSON.parse(adapter.serialized);
  need(reloaded.checkpoint === adapter.checkpoint && reloaded.base === baseSha256 && same(reloaded.deltas, adapter.weights), 'adapter reload mismatch');
  const score = (weights, { index }) => weights[index];
  const metrics = weights => {
    const predictions = plan.prompts.map(p => score(weights, p));
    const accuracy = family => {
      const rows = plan.prompts.flatMap((p, i) => p.family === family ? [Number(predictions[i] === p.expected)] : []);
      need(rows.length > 0, 'missing prompt family');
      return mean(rows);
    };
    return { predictions, quality: accuracy('task'), retention: accuracy('retention') };
  };
  const after = reloaded.deltas.map((delta, i) => delta + base.tensors[i].value);
  need(same(plan.prompts.map(p => score(after, p)), plan.prompts.map(p => score(adapterWeights, p))), 'fixed prompt output mismatch');
  // Compute is toy scalar updates, not timing; each budgeted example updates every trainable slot here.
  return { full: { ...metrics(full.weights), compute: full.budget * full.weights.length },
    adapter: { ...metrics(after), compute: adapter.budget * slots.size },
    checkpoints: [full.checkpoint, adapter.checkpoint], baseSha256 };
}

export function retrievalAudit(training, plan, heldOut) {
  const key = ({ query, doc }) => JSON.stringify([query, doc]);
  need(plan.task === 'query-document' && plan.objective === 'positive-over-hard-negative', 'wrong retrieval objective');
  const known = new Set(plan.positives.map(key));
  for (const pair of training) {
    need(pair.origin && ['positive', 'hard-negative'].includes(pair.label), 'missing negative provenance');
    need(known.has(key(pair)) === (pair.label === 'positive'), 'label contradicts known positives');
    need(!plan.candidates.some(row => row.query === pair.query), 'training query in holdout');
  }
  need(same(heldOut, plan.candidates), 'candidate set changed');
  const positives = new Map(training.filter(row => row.label === 'positive').map(row => [row.query, row]));
  const update = new Map();
  for (const row of training.filter(row => row.label === 'hard-negative')) {
    const pos = positives.get(row.query);
    need(pos && pos.term === row.term, 'missing matched positive');
    for (const [docTerm, delta] of [[pos.docTerm, 1], [row.docTerm, -1]]) {
      const feature = JSON.stringify([row.term, docTerm]);
      update.set(feature, (update.get(feature) ?? 0) + delta);
    }
  }
  const rank = (rows, score) => rows.map(({ id, term }) => [id, score(term)]).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0)).map(([id]) => id);
  return heldOut.map(({ query, term, candidates }) => ({ query, candidateSha256: digest(candidates),
    lexical: rank(candidates, word => Number(word === term)),
    learned: rank(candidates, word => update.get(JSON.stringify([term, word])) ?? 0) }));
}

export function rolloutAudit(plan, runs) {
  need(Number.isSafeInteger(plan.update) && Number.isSafeInteger(plan.maxLag) && plan.maxLag >= 0 &&
    finite(plan.diversityFloor) && plan.diversityFloor >= 0 && plan.diversityFloor <= 1, 'invalid rollout plan');
  const records = runs.map(run => {
    const issues = [];
    if (run.variant === 'PPO' && !run.valueModel) issues.push('missing value-model lineage');
    if (run.variant === 'GRPO' && !run.grouping) issues.push('missing grouping lineage');
    if (!['PPO', 'GRPO'].includes(run.variant)) issues.push('unknown variant');
    if (!run.rewardRevision) issues.push('missing reward lineage');
    const retained = [], excluded = [];
    for (const row of run.rows) {
      const lag = plan.update - row.policy;
      const reason = !Number.isSafeInteger(row.policy) || !row.generator || !row.rewardRevision || row.rewardRevision !== run.rewardRevision ||
        !finite(row.reward) || typeof row.output !== 'string' || !['before', 'after'].includes(row.window) ? 'invalid rollout lineage or observation' :
        lag < 0 || lag > plan.maxLag ? 'outside policy lag' : null;
      if (reason) excluded.push({ ...row, reason });
      else retained.push({ ...row });
    }
    const summarize = window => {
      const rows = retained.filter(row => row.window === window);
      return rows.length ? { count: rows.length, reward: mean(rows.map(r => r.reward)), diversity: new Set(rows.map(r => r.output)).size / rows.length } : null;
    };
    const before = summarize('before'), after = summarize('after');
    const flag = before && after && after.reward > before.reward && after.diversity < before.diversity && after.diversity < plan.diversityFloor;
    return { variant: run.variant, issues, retained, excluded, before, after, diversityWarning: Boolean(flag) };
  });
  // Return individual records only; no pooled statistic or improvement decision.
  return records;
}

export function auditPreference(pairs, expected, baseline, candidate, frozen) {
  const dispositions = pairs.map(({ id, first, second, votes }) => ({ id,
    disposition: first === second || votes[0] === votes[1] ? 'hold-tie' : votes[0] > votes[1] ? 'prefer-first' : 'prefer-second' }));
  return { dispositions, ...compareFormatting(expected, baseline, candidate, frozen) };
}

export function stateCheckpoint(condition, state) {
  const payload = JSON.stringify({ condition, state });
  return { payload, sha256: digest(payload) };
}

export function restoreState(checkpoint, condition, expectedSha256) {
  need(checkpoint.sha256 === expectedSha256 && digest(checkpoint.payload) === expectedSha256, 'wrong checkpoint lineage');
  const saved = JSON.parse(checkpoint.payload);
  need(same(saved.condition, condition), 'changed continuation condition');
  const { weight, optimizer, schedule, grad, parent } = saved.state;
  need(finite(weight) && optimizer && finite(optimizer.momentum), 'missing optimizer state');
  need(schedule && Number.isSafeInteger(schedule.step) && schedule.step >= 0 &&
    (schedule.step === 0 ? schedule.lr === null : schedule.lr === learningRate(schedule.step)) &&
    typeof parent === 'string' && parent.length > 0, 'missing or inconsistent scheduler or parent state');
  need(grad === 0, 'stale gradient');
  return saved.state;
}

const learningRate = step => 1 / 2 ** (step + 1);

export function trainStep(condition, state, gradient) {
  need(state.grad === 0, 'stale gradient');
  need(finite(gradient), 'nonfinite update');
  need(Number.isSafeInteger(condition.accumulation) && condition.accumulation > 0 && condition.accumulation <= 16, 'invalid accumulation');
  const step = state.schedule.step + 1;
  const lr = learningRate(step);
  const parent = stateCheckpoint(condition, state).sha256;
  // Reuse the toy momentum kernel. Scale its weight delta by this step's learning rate.
  const [{ weight, momentum }] = nextUpdate([{ rank: 0, weight: 0, momentum: state.optimizer.momentum }], [gradient / condition.accumulation]);
  const next = state.weight + weight * (4 * lr);
  need(finite(next) && finite(momentum), 'nonfinite update');
  return { weight: next, optimizer: { momentum }, schedule: { step, lr }, grad: 0, parent };
}

// A mode-sensitive toy unit, not a native framework or device run.
export function validateState(condition, state, observation) {
  const prediction = state.weight * (observation.mode === 'eval' ? 1 : 0);
  need(observation.mode === 'eval', 'train-mode validation');
  need(observation.device === condition.device, 'inconsistent device metadata');
  return prediction;
}

export function chooseCheckpoint(condition, epochs, validation) {
  need(validation.split === 'validation' && finite(validation.target) && epochs.length, 'checkpoint selection requires validation split');
  const scored = epochs.map(state => ({ checkpoint: stateCheckpoint(condition, state),
    error: Math.abs(validateState(condition, state, validation) - validation.target) }));
  return scored.reduce((best, row) => row.error < best.error ? row : best);
}

export function trainingDiagnostic(trace) {
  if (trace.features.some(x => !finite(x))) return { route: 'input-validation' };
  if (trace.updates.some(x => !finite(x))) return { route: 'nonfinite-update' };
  if (!same(trace.lr, trace.expectedLr)) return { route: 'learning-rate-mismatch', observed: trace.lr };
  const training = trace.training, heldOut = trace.heldOut;
  if (training.at(-1) < training[0] && heldOut.at(-1) > heldOut[0]) {
    return { route: 'regularization-comparison', tuneOn: trace.validationSplit, keepFrozen: trace.testSplit };
  }
  if (trace.completed && heldOut.length > 1 && heldOut.every(x => x === heldOut[0])) return { route: 'completed-flat', heldOut };
  return { route: 'inspect-trace' };
}

export function expertAccounting(assignments, experts, capacity, maxDropRate) {
  need(assignments.length > 0 && new Set(experts).size === experts.length && Number.isSafeInteger(capacity) && capacity > 0 &&
    finite(maxDropRate) && maxDropRate >= 0 && maxDropRate <= 1, 'invalid routing plan');
  const offered = assignments.length;
  need(assignments.every(id => experts.includes(id)), 'unknown expert');
  const loads = experts.map(id => {
    const arrivals = assignments.filter(x => x === id).length;
    return { id, offered: arrivals, processed: Math.min(arrivals, capacity) };
  });
  const processed = loads.reduce((n, x) => n + x.processed, 0);
  const dropped = offered - processed;
  return { loads, offered, processed, dropped, dropRate: dropped / offered, exceeded: dropped / offered > maxDropRate };
}

export function compareTransfer(plan, withTeacher, control) {
  need(typeof plan.teacherRevision === 'string' && plan.teacherRevision.length && withTeacher.teacherRevision === plan.teacherRevision &&
    withTeacher.targetsSha256 === plan.targetsSha256 && typeof plan.targetsSha256 === 'string', 'unpinned teacher or targets');
  need(control.teacherRevision === null && control.targetsSha256 === null, 'control is not student-only');
  const measure = arm => {
    need(same(arm.conditions, plan.conditions), 'unmatched student controls');
    need(arm.predictions.length === plan.expected.length && arm.predictions.length && finite(arm.inferenceOps) && arm.inferenceOps > 0,
      'invalid student observations');
    return { quality: mean(arm.predictions.map((p, i) => Number(p === plan.expected[i]))), inferenceOps: arm.inferenceOps };
  };
  return { transfer: measure(withTeacher), control: measure(control) };
}
