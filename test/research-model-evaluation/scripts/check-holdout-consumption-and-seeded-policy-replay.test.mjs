import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditHoldout, checkCoding, checkRevisions, compareToyGrid, evaluateEpisodes,
} from '../../../skills/research-model-evaluation/scripts/check-holdout-consumption-and-seeded-policy-replay.mjs';

test('holdout history retains both attempts and cannot launder reuse through a new split ID', () => {
  const events = [
    { kind: 'attempt', variant: 'initial', split: 'H1' },
    { kind: 'consult', split: 'H1' },
    { kind: 'attempt', variant: 'retuned', split: 'alias', retuned: true },
  ];
  const splits = { H1: ['tile-a', 'tile-b'], alias: ['tile-b', 'tile-c'], H2: ['tile-d'] };
  assert.deepEqual(auditHoldout(events, splits), {
    attempts: [
      { variant: 'initial', split: 'H1', role: 'candidate', confirmatory: 'review required' },
      { variant: 'retuned', split: 'alias', role: 'exploratory', confirmatory: 'fresh split required' },
    ], consultations: ['H1'],
  });
  assert.deepEqual(auditHoldout([...events, {
    kind: 'attempt', variant: 'retuned-2', split: 'H2', retuned: true,
  }], splits).attempts[2], {
    variant: 'retuned-2', split: 'H2', role: 'candidate', confirmatory: 'fresh split; review required',
  });
  assert.throws(() => auditHoldout([...events, events[0]], splits), /duplicate attempt/);
});

test('fictional paired records expose a rare-code miss and an order-sensitive prediction', () => {
  const labels = ['plain', 'striped'];
  const ids = Array.from({ length: 20 }, (_, i) => `tile-${i}`);
  const reference = new Map(ids.map((id, i) => [id, i === 19 ? 'striped' : 'plain']));
  const original = new Map(ids.map(id => [id, 'plain']));
  const reordered = new Map([...original].reverse());
  reordered.set('tile-19', 'striped');
  const input = { labels, reference, original, reordered, minimumRecall: 0.8 };
  const result = checkCoding(input);
  assert.equal(result.accuracy, 0.95);
  assert.deepEqual(result.perLabel[1], { label: 'striped', support: 1, predicted: 0, correct: 0, recall: 0, precision: null });
  assert.deepEqual(result.unstableIds, ['tile-19']);
  assert.deepEqual(result.blockers, ['recall:striped', 'order-sensitive predictions']);
  assert.equal(result.releaseAllowed, false);
  assert.equal(checkCoding({ ...input, original: reference }).releaseAllowed, true);
  assert.throws(() => checkCoding({ ...input, reordered: new Map([['tile-19', 'plain']]) }), /incomplete pairs/);
});

test('principle-linked response, critique and revision traces leave a reversed-pair conflict unresolved', () => {
  const pin = { version: 'toy-v1', ids: ['P-label', 'P-count'] };
  const rows = [
    { response: 'Put it there.', critique: 'Name the container.', revision: 'Put it in the tray.', version: pin.version, principle: 'P-label' },
    { response: 'Use some tiles.', critique: 'State the count.', revision: 'Use two tiles.', version: pin.version, principle: 'P-count' },
  ];
  const [left, right] = rows.map(row => row.revision);
  const preferences = [{ left, right, winner: left }, { left: right, right: left, winner: right }];
  assert.deepEqual(checkRevisions(pin, rows, preferences), { version: pin.version, traces: rows,
    inconsistentPairs: [[left, right]], adjudication: 'unresolved; human review required' });
  assert.deepEqual(checkRevisions(pin, rows, preferences.slice(0, 1)).inconsistentPairs, []);
  assert.throws(() => checkRevisions({ ...pin, version: 'toy-v2' }, rows, preferences), /untraceable revision/);
});

function vectorToy() {
  const seeds = [17, 29];
  const plan = [];
  const endings = new Map();
  const batches = [[], [], []];
  for (const seed of seeds) {
    const event = (slot, episode = 0) => ({ seed, slot, episode });
    const reset = (slot, episode = 0) => ({ ...event(slot, episode), kind: 'reset', resetState: `tile-${seed}-${slot}-${episode}` });
    const step = (slot, rewards, outcome, episode = 0) => ({ ...event(slot, episode), kind: 'step', rewards,
      outcome, terminated: outcome === 'success' || outcome === 'failure', truncated: outcome === 'time-limit' });
    for (const [slot, episode, steps, outcome] of [
      [0, 0, 1, 'success'], [0, 1, 1, 'success'], [1, 0, 2, 'time-limit'], [2, 0, 2, 'failure'],
      [3, 0, 1, 'failure'], [3, 1, 0],
    ]) {
      const { kind, ...entry } = reset(slot, episode);
      plan.push(entry);
      if (steps) endings.set(JSON.stringify([seed, slot, episode]), { step: steps, outcome });
    }
    batches[0].push(reset(0), reset(1), reset(2), reset(3));
    batches[1].push(step(0, [seed, 1], 'success'), reset(0, 1), step(1, [1, 2]), step(2, [0, 3]));
    batches[2].push(step(0, [2, 5], 'success', 1), step(1, [3, 4], 'time-limit'), step(2, [-1, 2], 'failure'),
      step(3, [0, 0], 'failure'));
  }
  return { options: { plan, endings, budget: 7, agents: 2, checkpointTag: 'toy-v1',
    checkpoints: { 'toy-v1': { normalization: 'identity-v1' } }, normalization: 'identity-v1', trainingSeeds: [3] }, batches };
}

test('vector and serial replays agree across an in-flight snapshot; a cross-slot reset is rejected', () => {
  const { options, batches } = vectorToy();
  const stream = batches.flat();
  const serial = options.plan.filter(row => row.episode === 0).map(({ seed, slot }) =>
    stream.filter(row => row.seed === seed && row.slot === slot));
  const vector = evaluateEpisodes(options, batches);
  assert.equal(vector.comparable, true);
  assert.deepEqual(evaluateEpisodes(options, serial), vector);
  assert.deepEqual(evaluateEpisodes(options, batches, 1), vector);
  assert.deepEqual(evaluateEpisodes(options, serial, 2), vector);
  assert.deepEqual(vector.transitions, { 17: 7, 29: 7 });
  assert.deepEqual(vector.perSeed, [{ seed: 17, joint: 39 }, { seed: 29, joint: 51 }]);
  assert.deepEqual(vector.episodes.slice(0, 6).map(({ slot, episode, status, returns, joint }) =>
    [slot, episode, status, returns, joint]), [
    [0, 0, 'success', [17, 1], 18], [0, 1, 'success', [2, 5], 7], [1, 0, 'time-limit', [4, 6], 10],
    [2, 0, 'failure', [-1, 5], 4], [3, 0, 'failure', [0, 0], 0], [3, 1, 'never-started', null, null],
  ]);
  assert.deepEqual(vector.successRate, { successes: 4, denominator: 10,
    definition: 'started episodes (including timeouts and unfinished)', rate: 0.4 });
  const leak = stream.map(row => row.seed === 17 && row.kind === 'reset' && row.episode === 1
    ? { ...row, resetState: 'tile-17-1-0' } : row);
  assert.throws(() => evaluateEpisodes(options, [leak]), /wrong slot/);
  const conflated = stream.map(row => row.truncated ? { ...row, terminated: true, truncated: false } : row);
  assert.throws(() => evaluateEpisodes(options, [conflated]), /episode oracle/);
  const unseeded = stream.map(row => row.kind === 'reset' ? { ...row, seed: undefined } : row);
  assert.throws(() => evaluateEpisodes(options, [unseeded]), /unseeded reset/);
});

test('seed overlap and normalization mismatch block the comparison; unknown checkpoint stays unresolved', () => {
  const { options, batches } = vectorToy();
  const bad = evaluateEpisodes({ ...options, trainingSeeds: [17], normalization: 'other-v2' }, batches);
  assert.deepEqual(bad.blockers, ['normalization mismatch', 'training/evaluation seed overlap']);
  assert.equal(bad.comparable, false);
  const corrected = evaluateEpisodes(options, batches);
  assert.deepEqual(corrected.perSeed, bad.perSeed);
  assert.equal(corrected.comparable, true);
  const unknown = evaluateEpisodes({ ...options, checkpointTag: 'unknown' }, batches);
  assert.deepEqual(unknown.blockers, ['checkpoint unresolved']);
  assert.equal(unknown.comparable, false);
  assert.deepEqual(evaluateEpisodes({ ...options, budget: 5 }, batches).blockers, ['transition budget mismatch']);
});

test('three toy policy arms retain five paired held-out returns at equal budgets and flag a flat trace', () => {
  const pairs = Array.from({ length: 5 }, (_, i) => ({ train: 12 + i, eval: 503 + i }));
  const config = { pairs, budget: 32 };
  const scored = compareToyGrid(config);
  assert.deepEqual(scored.map(({ eval: seed }) => seed), [503, 504, 505, 506, 507]);
  for (const { arms } of scored) {
    assert.deepEqual(arms.map(row => row.arm), ['random', 'value', 'policy-gradient']);
    assert.deepEqual(arms.map(row => row.trainTransitions), [32, 32, 32]);
    assert.deepEqual(arms.map(row => row.evalTransitions), [32, 32, 32]);
    assert.ok(arms[0].return > 0 && arms[0].return < 32);
    assert.equal(arms[1].return, 32);
    assert.equal(arms[2].diagnostic, 'parameter updates observed');
  }
  for (const { arms } of compareToyGrid({ ...config, rewardRight: 0 })) {
    assert.deepEqual(arms.map(row => row.return), [0, 0, 0]);
    assert.deepEqual(arms.map(row => row.evalTransitions), [32, 32, 32]);
    assert.deepEqual(arms.slice(1).map(row => row.diagnostic), Array(2).fill('no-learning: no parameter updates'));
  }
  assert.throws(() => compareToyGrid({ ...config, pairs: [{ train: 12, eval: 12 }] }), /invalid toy comparison/);
});
