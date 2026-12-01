import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const numeric = value => typeof value === 'number' && Number.isFinite(value);
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// A record-only simulator: rank numbers are array positions, not processes.
export function preflight(run, checkpoint) {
  const { trial, mesh, devices, hostBudget, cpuOffload } = run;
  requireThat(Number.isSafeInteger(devices) && devices > 0 && devices <= 16 && mesh.length > 0 && mesh.length <= 4 &&
    mesh.every(x => Number.isSafeInteger(x) && x > 0) && mesh.reduce((a, b) => a * b, 1) === devices, 'impossible mesh');
  requireThat(numeric(hostBudget) && numeric(cpuOffload) && cpuOffload >= 0 && cpuOffload <= hostBudget, 'offload exceeds host budget');
  requireThat(checkpoint.trial === trial && checkpoint.id === run.parent && digest(checkpoint.mesh) === digest(mesh), 'incompatible parent');
  const shards = new Map(checkpoint.shards.map(shard => [shard.rank, shard]));
  requireThat(checkpoint.shards.length === devices && shards.size === devices &&
    Array.from({ length: devices }, (_, rank) => shards.has(rank)).every(Boolean), 'missing or duplicate shard');
  requireThat([...shards.values()].every(x => numeric(x.weight) && numeric(x.momentum)), 'missing parameter or optimizer state');
  return Array.from({ length: devices }, (_, rank) => shards.get(rank));
}

export function nextUpdate(shards, gradients) {
  requireThat(shards.length === gradients.length && gradients.every(numeric), 'invalid gradients');
  return shards.map(({ rank, weight, momentum }, i) => {
    const next = momentum / 2 + gradients[i];
    return { rank, weight: weight - next / 4, momentum: next };
  });
}

export function recoveryMetrics(run, rows) {
  const steps = new Map();
  for (const { trial, step, values } of rows) {
    requireThat(trial === run.trial && Number.isSafeInteger(step) && step >= 0 && values.length === run.devices &&
      values.every(value => value === null || numeric(value)), 'invalid metric record');
    const merged = steps.get(step) ?? Array(run.devices).fill(null);
    values.forEach((value, rank) => {
      if (value === null) return;
      requireThat(merged[rank] === null || merged[rank] === value, 'conflicting replay');
      merged[rank] = value;
    });
    steps.set(step, merged);
  }
  return [...steps].sort(([a], [b]) => a - b).map(([step, values]) => ({ trial: run.trial, step, values,
    missingRanks: values.flatMap((value, rank) => value === null ? [rank] : []) }));
}

export const throughputCondition = ({ mesh, devices, interconnect }) => digest([mesh, devices, interconnect]);

function disjointGroups(...splits) {
  const groups = new Map(), ids = new Set();
  splits.forEach((rows, index) => rows.forEach(({ id, group }) => {
    requireThat(typeof id === 'string' && id.length > 0 && !ids.has(id), 'invalid or duplicate row ID');
    requireThat(typeof group === 'string' && group.length > 0 && (!groups.has(group) || groups.get(group) === index), 'cross-split group');
    ids.add(id);
    groups.set(group, index);
  }));
}

export function fitTransform(rows, config = { center: true }) {
  const known = rows.flatMap(({ value }) => value === null ? [] : [value]);
  requireThat(known.length > 0 && known.every(numeric), 'no finite fit data');
  const impute = mean(known);
  const scale = Math.sqrt(mean(known.map(x => (x - impute) ** 2))) || 1;
  return { fitIds: rows.map(row => row.id).sort(), impute, offset: config.center ? impute : 0,
    scale, vocabulary: [...new Set(rows.map(row => row.category))].sort() };
}

export function checkFit(fit, training, config) {
  requireThat(digest(fit) === digest(fitTransform(training, config)), 'nonlocal fit lineage');
}

const features = (rows, fit) => rows.map(({ id, value, category }) => ({ id,
  value: ((value ?? fit.impute) - fit.offset) / fit.scale, category: fit.vocabulary.indexOf(category) }));
const score = (rows, predictions) => mean(rows.map((row, index) => Number(row.label === predictions[index].label)));
const predict = (rows, threshold) => rows.map(({ id, value }) => ({ id, label: Number(value >= threshold) }));

export function tuneFolds(development, folds, thresholds) {
  requireThat(folds.length > 1 && thresholds.length > 0 && thresholds.every(numeric), 'invalid tuning plan');
  const devIds = new Map(development.map(row => [row.id, digest(row)]));
  requireThat(devIds.size === development.length, 'duplicate development ID');
  const validated = new Set();
  const audited = folds.map(({ training, validation, fit = fitTransform(training) }) => {
    disjointGroups(training, validation);
    const rows = [...training, ...validation];
    requireThat(validation.length > 0 && new Set(rows.map(row => row.id)).size === devIds.size &&
      rows.length === devIds.size && rows.every(row => devIds.get(row.id) === digest(row)), 'fold outside development split');
    for (const row of validation) {
      requireThat(!validated.has(row.id), 'repeated validation row');
      validated.add(row.id);
    }
    checkFit(fit, training);
    return { fit, validation, transformed: features(validation, fit) };
  });
  requireThat(validated.size === devIds.size, 'incomplete validation coverage');
  const trials = thresholds.map(threshold => ({ threshold, score: mean(audited.map(({ validation, transformed }) =>
    score(validation, predict(transformed, threshold)))) }));
  return { folds: audited.map(({ fit }) => fit), trials, selected: trials.reduce((a, b) => a.score >= b.score ? a : b).threshold };
}

export function baselineReceipt(training, holdout, plan) {
  disjointGroups(training, holdout);
  const fit = fitTransform(training, plan.config);
  const transformed = { training: features(training, fit), holdout: features(holdout, fit) };
  const rule = { kind: 'fictional numeric threshold', threshold: plan.threshold };
  const predictions = predict(transformed.holdout, rule.threshold);
  const majority = mean(training.map(row => row.label)) > 0.5 ? 1 : 0;
  return { status: 'fixture-complete', inputSha256: digest([training, holdout]), planSha256: digest(plan),
    featureSha256: digest([fit, transformed]), ruleSha256: digest(rule), predictionSha256: digest(predictions), predictions,
    finalHoldout: { evaluations: 1, score: score(holdout, predictions), fallbackScore: score(holdout, predictions.map(() => ({ label: majority }))) } };
}

export function checkReuse(previous, training, holdout, plan) {
  requireThat(previous.planSha256 === digest(plan) && previous.inputSha256 === digest([training, holdout]), 'stale receipt');
}

export function assignmentStability(first, second) {
  requireThat(first.length === second.length && first.length > 1, 'incompatible assignments');
  let equal = 0, total = 0;
  first.forEach((label, i) => {
    for (let j = 0; j < i; j++) {
      total++;
      equal += Number((first[j] === label) === (second[j] === second[i]));
    }
  });
  return equal / total;
}

// Serialize an invented score table, not a trained checkpoint or external model.
export function saveTable({ training, holdout, vocabulary, mask, table }) {
  const trainKeys = new Set(training.map(sequence => digest(sequence)));
  requireThat(!holdout.some(sequence => trainKeys.has(digest(sequence))), 'held-out sequence overlap');
  requireThat(new Set(vocabulary).size === vocabulary.length && vocabulary.length > 1 &&
    [...training, ...holdout].every(sequence => sequence.every(token => vocabulary.includes(token))) &&
    ['last', 'first'].includes(mask) && table.length === vocabulary.length &&
    table.every(row => row.length === vocabulary.length && row.every(numeric)), 'invalid symbolic table');
  return JSON.stringify({ splitSha256: digest([training, holdout]), vocabulary, mask, table });
}

export function loadTable(bytes, vocabulary, split) {
  const checkpoint = JSON.parse(bytes);
  requireThat(digest(checkpoint.vocabulary) === digest(vocabulary), 'tokenizer mismatch');
  requireThat(checkpoint.splitSha256 === digest(split), 'split mismatch');
  return checkpoint;
}

export function promptScores({ vocabulary, mask, table }, prompt) {
  requireThat(prompt.length > 0 && prompt.every(token => vocabulary.includes(token)), 'unknown prompt token');
  return table[vocabulary.indexOf(mask === 'last' ? prompt.at(-1) : prompt[0])];
}

export function compareScores(first, second, tolerance) {
  return numeric(tolerance) && tolerance >= 0 && first.length > 0 && first.length === second.length &&
    first.every((x, i) => numeric(x) && numeric(second[i]) && Math.abs(x - second[i]) <= tolerance);
}

export function sampleToken(checkpoint, prompt, seed) {
  requireThat(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'invalid seed');
  const scores = promptScores(checkpoint, prompt);
  const weights = scores.map(value => Math.exp(value - Math.max(...scores)));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let draw = ((Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32 * total;
  for (let i = 0; i < weights.length; i++) {
    draw -= weights[i];
    if (draw < 0) return checkpoint.vocabulary[i];
  }
  return checkpoint.vocabulary.at(-1);
}

export function preference(train, holdout, frozen, baseline, candidate) {
  disjointGroups(train, holdout);
  requireThat([...train, ...holdout].every(({ chosen, rejected }) =>
    typeof chosen === 'string' && typeof rejected === 'string' && chosen.trim() && rejected.trim() && chosen.trim() !== rejected.trim()), 'identical or empty responses');
  const split = digest([train, holdout]);
  requireThat(split === frozen.splitSha256 && baseline.id === frozen.baseline &&
    digest(baseline.scores) === frozen.baselineScoresSha256, 'changed split or baseline');
  requireThat([baseline, candidate].every(run => run.parent === frozen.parent && run.splitSha256 === split), 'stale checkpoint or split');
  const scorePairs = scores => {
    requireThat(holdout.length > 0 && scores.length === holdout.length && scores.every(({ id, chosen, rejected }, i) =>
      id === holdout[i].id && numeric(chosen) && numeric(rejected)), 'invalid pair scores');
    return mean(scores.map(({ chosen, rejected }) => Number(chosen > rejected)));
  };
  const batch = ({ perRank, accumulation, ranks }) => {
    requireThat([perRank, accumulation, ranks].every(n => Number.isSafeInteger(n) && n > 0) &&
      Number.isSafeInteger(perRank * accumulation * ranks), 'invalid effective batch');
    return perRank * accumulation * ranks;
  };
  const effectiveBatch = [batch(baseline), batch(candidate)];
  const objectiveChanged = baseline.objective !== candidate.objective;
  return { baseline: scorePairs(baseline.scores), candidate: scorePairs(candidate.scores), effectiveBatch, objectiveChanged,
    confounded: objectiveChanged && effectiveBatch[0] !== effectiveBatch[1] };
}

export function compareFormatting(expected, baseline, candidate, frozen) {
  const issues = [];
  if (candidate.parent !== frozen.parent) issues.push('wrong parent');
  if (candidate.rolloutPolicy !== frozen.policy) issues.push('wrong rollout policy');
  if (!numeric(candidate.loss)) issues.push('nonfinite loss');
  const throughput = candidate.throughput; // supplied fixture observation, never a correctness signal
  if (issues.length) return { issues, throughput, improved: false };
  const metrics = answer => ({ reward: (answer.match(/#/g) ?? []).length, correct: answer.replaceAll('#', '').trim() === expected });
  const before = metrics(baseline.answer), after = metrics(candidate.answer);
  return { issues, throughput, before, after, improved: after.correct && !before.correct };
}
