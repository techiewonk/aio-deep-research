// Offline checks for fictional records and a bounded one-step teaching grid.

function draws(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function compareToyGrid({ pairs, budget, rewardRight = 1 }) {
  const train = new Set(pairs.map(pair => pair.train));
  const evaluation = new Set(pairs.map(pair => pair.eval));
  if (!pairs.length || train.size !== pairs.length || evaluation.size !== pairs.length ||
      [...train, ...evaluation].some(seed => !Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) ||
      [...evaluation].some(seed => train.has(seed)) || !Number.isInteger(budget) || budget < 1 || budget > 1000 ||
      ![0, 1].includes(rewardRight)) throw new Error('invalid toy comparison');
  // Three cells in a row; start in the middle and move once to either endpoint.
  const reward = action => action === 1 ? rewardRight : 0;
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  return pairs.map(pair => {
    const arms = ['random', 'value', 'policy-gradient'].map(arm => {
      const draw = draws(pair.train);
      const values = [0, 0];
      let logit = 0;
      let updated = false;
      for (let i = 0; i < budget; i++) {
        const u = draw();
        const p = sigmoid(logit);
        const action = Number(arm === 'value' && u >= 0.25 ? values[1] > values[0] : u <
          (arm === 'policy-gradient' ? p : 0.5));
        const result = reward(action);
        if (arm === 'value') {
          const delta = (result - values[action]) / 2;
          values[action] += delta;
          updated ||= delta !== 0;
        } else if (arm === 'policy-gradient') {
          const delta = result * (action - p) / 2;
          logit += delta;
          updated ||= delta !== 0;
        }
      }
      const evalDraw = draws(pair.eval);
      let total = 0;
      for (let i = 0; i < budget; i++) {
        const u = evalDraw();
        const action = Number(arm === 'value' && values[0] !== values[1] ? values[1] > values[0] :
          u < (arm === 'policy-gradient' ? sigmoid(logit) : 0.5));
        total += reward(action);
      }
      return { arm, trainTransitions: budget, evalTransitions: budget, return: total,
        diagnostic: arm === 'random' ? 'baseline' : updated ? 'parameter updates observed' : 'no-learning: no parameter updates' };
    });
    return { ...pair, arms };
  });
}

export function auditHoldout(events, splits) {
  const attempted = new Set();
  const consultedItems = new Set();
  const consultations = [];
  const attempts = [];
  for (const { kind, variant, split, retuned = false } of events) {
    const items = Object.hasOwn(splits, split) && splits[split];
    if (!Array.isArray(items) || !items.length || new Set(items).size !== items.length) {
      throw new Error('missing or invalid split membership');
    }
    if (kind === 'consult') {
      consultations.push(split);
      for (const item of items) consultedItems.add(item);
    } else if (kind === 'attempt') {
      if (!variant || attempted.has(variant)) throw new Error('missing or duplicate attempt ID');
      attempted.add(variant);
      const overlap = items.some(item => consultedItems.has(item));
      attempts.push({ variant, split, role: overlap ? 'exploratory' : 'candidate',
        confirmatory: overlap ? 'fresh split required' : retuned ? 'fresh split; review required' : 'review required' });
    } else throw new Error('unknown holdout event');
  }
  return { attempts, consultations };
}

export function checkCoding({ labels, reference, original, reordered, minimumRecall }) {
  const vocabulary = new Set(labels);
  if (!labels.length || vocabulary.size !== labels.length || !reference.size ||
      !(minimumRecall > 0 && minimumRecall <= 1)) throw new Error('invalid coding gate');
  for (const output of [reference, original, reordered]) {
    if (output.size !== reference.size || [...reference.keys()].some(id => !vocabulary.has(output.get(id)))) {
      throw new Error('incomplete pairs or invalid label');
    }
  }
  const unstableIds = [];
  const perLabel = labels.map(label => ({ label, support: 0, predicted: 0, correct: 0 }));
  const counts = new Map(perLabel.map(row => [row.label, row]));
  let correct = 0;
  for (const [id, expected] of reference) {
    const actual = original.get(id);
    counts.get(expected).support++;
    counts.get(actual).predicted++;
    if (actual === expected) {
      counts.get(expected).correct++;
      correct++;
    }
    if (actual !== reordered.get(id)) unstableIds.push(id);
  }
  for (const row of perLabel) {
    row.recall = row.support ? row.correct / row.support : null;
    row.precision = row.predicted ? row.correct / row.predicted : null;
  }
  const blockers = perLabel.filter(row => row.recall === null || row.recall < minimumRecall)
    .map(row => `recall:${row.label}`);
  if (unstableIds.length) blockers.push('order-sensitive predictions');
  return { accuracy: correct / reference.size, perLabel, unstableIds, blockers, releaseAllowed: !blockers.length };
}

export function checkRevisions(pin, rows, preferences) {
  if (!pin.version || !pin.ids.length || new Set(pin.ids).size !== pin.ids.length) {
    throw new Error('invalid principle set');
  }
  const revisions = new Set();
  for (const row of rows) {
    if (!row.response || !row.critique || !row.revision || revisions.has(row.revision) ||
        row.version !== pin.version || !pin.ids.includes(row.principle)) throw new Error('untraceable revision');
    revisions.add(row.revision);
  }
  if (!preferences.length) throw new Error('missing preferences');
  const winners = new Map();
  const inconsistentPairs = new Set();
  for (const { left, right, winner } of preferences) {
    if (left === right || !revisions.has(left) || !revisions.has(right) || ![left, right].includes(winner)) {
      throw new Error('invalid preference');
    }
    const key = JSON.stringify([left, right].sort());
    if (winners.has(key) && winners.get(key) !== winner) inconsistentPairs.add(key);
    winners.set(key, winner);
  }
  return { version: pin.version, traces: rows, inconsistentPairs: [...inconsistentPairs].map(key => JSON.parse(key)),
    adjudication: inconsistentPairs.size ? 'unresolved; human review required' : 'no inconsistency recorded' };
}

export function evaluateEpisodes({ plan, endings, budget, agents, checkpointTag, checkpoints,
  normalization, trainingSeeds }, batches, snapshotAt = null) {
  // Budget is per seed. Reset records are not transitions. Expected endings are independently pinned.
  const planned = new Map(plan.map(row => [JSON.stringify([row.seed, row.slot, row.episode]), row]));
  if (!plan.length || planned.size !== plan.length || !Number.isSafeInteger(agents) || agents < 1 ||
      !Number.isSafeInteger(budget) || budget < 1 || !plan.every(({ seed, resetState }) =>
        Number.isSafeInteger(seed) && typeof resetState === 'string' && resetState.length)) {
    throw new Error('invalid episode plan');
  }
  const seeds = [...new Set(plan.map(row => row.seed))];
  const blockers = [];
  const checkpoint = Object.hasOwn(checkpoints, checkpointTag) ? checkpoints[checkpointTag] : null;
  if (!checkpoint) blockers.push('checkpoint unresolved');
  else if (normalization !== checkpoint.normalization) blockers.push('normalization mismatch');
  if (seeds.some(seed => trainingSeeds.includes(seed))) blockers.push('training/evaluation seed overlap');
  let state = { episodes: Object.fromEntries([...planned.keys()].map(key => [key, {
    status: 'never-started', returns: Array(agents).fill(0), steps: 0,
  }])), active: {}, transitions: Object.fromEntries(seeds.map(seed => [seed, 0])) };
  for (const [i, batch] of batches.entries()) {
    for (const { seed, slot, episode, kind, resetState, rewards, terminated, truncated, outcome } of batch) {
      const key = JSON.stringify([seed, slot, episode]);
      const lane = JSON.stringify([seed, slot]);
      const expected = planned.get(key);
      if (!expected) throw new Error('unplanned episode or unseeded reset');
      const current = state.episodes[key];
      if (kind === 'reset') {
        if (state.active[lane] || current.status !== 'never-started' || resetState !== expected.resetState ||
            rewards !== undefined || terminated !== undefined || truncated !== undefined || outcome !== undefined) {
          throw new Error('bad reset or state assigned to wrong slot');
        }
        state.active[lane] = key;
        current.status = 'running';
        continue;
      }
      if (kind !== 'step' || state.active[lane] !== key || !Array.isArray(rewards) || rewards.length !== agents ||
          !rewards.every(Number.isFinite)) throw new Error('bad episode transition');
      const ending = endings.get(key);
      const expectedOutcome = ending?.step === current.steps + 1 ? ending.outcome : undefined;
      if (outcome !== expectedOutcome || terminated !== (outcome === 'success' || outcome === 'failure') ||
          truncated !== (outcome === 'time-limit')) throw new Error('ending does not match episode oracle');
      current.steps++;
      state.transitions[seed]++;
      rewards.forEach((value, agent) => { current.returns[agent] += value; });
      if (outcome) {
        current.status = outcome;
        delete state.active[lane];
      }
    }
    if (i === snapshotAt) state = JSON.parse(JSON.stringify(state));
  }
  if (seeds.some(seed => state.transitions[seed] !== budget)) blockers.push('transition budget mismatch');
  const episodes = [...planned].map(([key, row]) => {
    const { status, steps, returns } = state.episodes[key];
    return { ...row, status, steps, returns: steps ? returns : null,
      joint: steps ? returns.reduce((sum, value) => sum + value, 0) : null };
  });
  const started = episodes.filter(row => row.status !== 'never-started').length;
  const successes = episodes.filter(row => row.status === 'success').length;
  return { episodes, transitions: state.transitions, perSeed: seeds.map(seed => ({ seed,
    joint: episodes.filter(row => row.seed === seed).reduce((sum, row) => sum + (row.joint ?? 0), 0),
  })), successRate: { successes, denominator: started, definition: 'started episodes (including timeouts and unfinished)',
    rate: started ? successes / started : null }, blockers, comparable: !blockers.length };
}
