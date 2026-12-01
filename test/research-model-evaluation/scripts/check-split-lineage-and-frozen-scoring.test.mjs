import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptation, familySeeds, forecastLoss, graphBatch, historyReceipt, linkTask,
  nodeTask, passageBenchmark, replaySorting, sceneScore, volumeScore, waveformScores,
} from '../../../skills/research-model-evaluation/scripts/check-split-lineage-and-frozen-scoring.mjs';

const batch = {
  graphIds: ['card-a', 'card-a', 'card-b', 'card-b'], edges: [[0, 1], [2, 3]],
  splits: { train: ['card-a'], test: ['card-b'] }, labels: [{ id: 'card-b', value: 1 }],
  predictions: [{ id: 'card-b', value: 1 }],
};
const nodes = {
  count: 3, edges: [[0, 1], [0, 2]], masks: { train: [0, 1], test: [2] },
  labelReads: [{ node: 0, role: 'train' }, { node: 2, role: 'test' }],
  protocol: 'inductive', features: [{ node: 0, neighbors: [1] }],
};

test('graph batches reject crossing adjacency and wrong split IDs; node labels use role masks', () => {
  assert.throws(() => graphBatch({ ...batch, edges: [[1, 2]] }), /cross-graph adjacency/);
  assert.throws(() => graphBatch({ ...batch, edges: [[2, 4]] }), /out-of-range node/);
  assert.throws(() => graphBatch({ ...batch, splits: { train: ['card-a'], test: ['card-a', 'card-b'] } }), /repeated split ID/);
  assert.throws(() => graphBatch({ ...batch, predictions: [{ id: 'card-a', value: 1 }] }), /misaligned held/);
  assert.deepEqual(graphBatch(batch), { policy: 'whole graph IDs', ids: ['card-b'], accuracy: 1 });
  assert.throws(() => nodeTask({ ...nodes, labelReads: [{ node: 2, role: 'train' }] }), /label in wrong mask/);
  assert.deepEqual(nodeTask(nodes), { policy: 'inductive node masks; labels stay in role', heldNodes: [2] });
});

test('held undirected edges cannot reach training adjacency in either orientation', () => {
  const fixture = { count: 3, train: [[0, 1], [1, 0]], held: [[0, 2]] };
  for (const leaked of [[0, 2], [2, 0]]) {
    assert.throws(() => linkTask({ ...fixture, train: [...fixture.train, leaked] }), /held undirected link/);
  }
  assert.deepEqual(linkTask(fixture), { policy: 'hold out undirected edge pairs', trainingAdjacency: [[0, 1], [1, 0]] });
});

test('feature neighborhoods are split-aware only in the inductive arm; labels remain protected in both', () => {
  const fromHeld = { ...nodes, features: [{ node: 0, neighbors: [2] }] };
  assert.throws(() => nodeTask(fromHeld), /held neighbor in inductive/);
  assert.deepEqual(nodeTask({ ...fromHeld, protocol: 'transductive' }), {
    policy: 'transductive node masks; labels stay in role', heldNodes: [2],
  });
  assert.throws(() => nodeTask({ ...fromHeld, protocol: 'transductive', labelReads: [{ node: 2, role: 'train' }] }), /label in wrong mask/);
});

const sortingConfig = { environment: 'tray-v1', policy: 'threshold-v1', center: 2 };
const sortingEpisodes = [
  { seed: 17, budget: 3 }, { seed: 25, budget: 3 }, { seed: 51, budget: 1 },
];
test('frozen sorting policy replays two expected returns and excludes timeout; version or normalization changes invalidate comparison', () => {
  const result = { status: 'toy-replay', episodes: [
    { seed: 17, status: 'complete', return: 3 }, { seed: 25, status: 'complete', return: 2 },
    { seed: 51, status: 'timeout', return: null },
  ] };
  assert.deepEqual(replaySorting(sortingConfig, { ...sortingConfig }, sortingEpisodes), result);
  assert.deepEqual(replaySorting(sortingConfig, sortingConfig, sortingEpisodes), result);
  assert.deepEqual(replaySorting(sortingConfig, { ...sortingConfig, environment: 'tray-v2' }, sortingEpisodes),
    { status: 'noncomparable', changed: ['environment'] });
  assert.deepEqual(replaySorting(sortingConfig, { ...sortingConfig, center: 0 }, sortingEpisodes),
    { status: 'noncomparable', changed: ['center'] });
});

test('waveform groups do not leak and independently scored group results feed the macro average', () => {
  const wave = (group, label, samples) => ({ group, label, wave: samples });
  const train = ['toy-a', 'toy-b'].flatMap(group => [wave(group, 0, [1, -1]), wave(group, 1, [1, -4])]);
  const held = [wave('toy-c', 0, [0, 1]), wave('toy-c', 1, [1, -3]),
    wave('toy-d', 0, [0, 1]), wave('toy-d', 0, [-2, -6]), wave('toy-d', 1, [2, 3])];
  assert.throws(() => waveformScores(train, [...held, train[0]], 3), /leaked machine ID/);
  const good = (1 / 1 + 1 / 1) / 2;
  const mixed = (1 / 2 + 1 / 1) / 2;
  assert.deepEqual(waveformScores(train, held, 3), {
    scores: [{ group: 'toy-c', balancedAccuracy: good }, { group: 'toy-d', balancedAccuracy: mixed }],
    macro: (good + mixed) / 2,
  });
});

test('adaptation preserves source-only performance and withholds the contaminated arm', () => {
  const fixture = {
    source: { x: [0, 2, 4, 6], labels: [0, 0, 1, 1] },
    unlabeledTarget: [10, 12, 14, 16], held: { x: [11, 15], labels: [0, 1] },
    tuningReads: ['source.x', 'source.labels', 'target.unlabeled'],
  };
  assert.deepEqual(adaptation(fixture), { sourceOnly: 0.5, adapted: 1, status: 'toy-evaluation' });
  assert.deepEqual(adaptation({ ...fixture, tuningReads: [...fixture.tuningReads, 'target.held.labels'] }),
    { sourceOnly: 0.5, adapted: null, status: 'invalid tuning provenance' });
});

test('near-duplicate text families stay together; pinned split and seed IDs, seed spread and subgroup floor are retained', () => {
  const held = ['card-c', 'card-d', 'card-e', 'card-f'];
  const fixture = {
    partitions: { train: ['card-a', 'card-b'], test: held },
    pinned: { train: ['card-a', 'card-b'], test: [...held] },
    families: [
      { id: 'card-a', family: 'square', text: 'Put the square card in the tray.' },
      { id: 'card-b', family: 'square', text: 'Put a square card in the tray.' },
      ...held.map((id, i) => ({ id, family: `held-${i}` })),
    ],
    truth: { 'card-c': 1, 'card-d': 0, 'card-e': 1, 'card-f': 0 },
    seeds: [11, 22, 33], outcomes: [
      { seed: 11, predicted: { 'card-c': 1, 'card-d': 0, 'card-e': 0, 'card-f': 1 } },
      { seed: 22, predicted: { 'card-d': 0, 'card-c': 1, 'card-f': 0, 'card-e': 1 } },
      { seed: 33, predicted: { 'card-c': 1, 'card-d': 0, 'card-e': 0, 'card-f': 0 } },
    ], subgroupRows: [['A', 1, 1], ['A', 1, 0], ['A', 0, 1], ['B', 1, 1], ['B', 0, 0]],
  };
  assert.throws(() => familySeeds({ ...fixture, partitions: { train: ['card-a'], test: ['card-b', ...held] } }), /near-duplicate family/);
  assert.throws(() => familySeeds({ ...fixture, partitions: { train: held, test: ['card-a', 'card-b'] } }), /changed pinned split/);
  assert.throws(() => familySeeds({ ...fixture, outcomes: [...fixture.outcomes].reverse() }), /changed pinned seed/);
  const report = familySeeds(fixture);
  assert.deepEqual(report.splits, fixture.pinned);
  assert.deepEqual(report.scores, [{ seed: 11, score: 0.5 }, { seed: 22, score: 1 }, { seed: 33, score: 0.75 }]);
  assert.equal(report.mean, 0.75);
  assert.equal(report.spread, 0.5);
  assert.equal(report.subgroup.strata[1].status, 'unevaluable');
  assert.equal(report.subgroup.strata[1].tpr, null);
});

test('both recorded rankers miss the same exception; a retrieved citation does not support the answer', () => {
  const fixture = {
    corpus: { rule: 'return weekdays', caveat: 'no returns on closure days', place: 'return at the desk', noise: 'tray is blue' },
    judgments: { rule: 1, caveat: 1, place: 1, noise: 0 }, k: 2, caveat: 'caveat',
    rankings: { lexical: ['rule', 'place', 'caveat', 'noise'], 'recorded-embedding': ['noise', 'rule', 'place', 'caveat'] },
    answer: { cite: 'rule', proposition: 'return every day' },
  };
  assert.deepEqual(passageBenchmark(fixture), { k: 2, missedByBoth: true, rows: [
    { ranker: 'lexical', recall: 2 / 3, precision: 1, missedCaveat: true, citedRetrieved: true, supported: false },
    { ranker: 'recorded-embedding', recall: 1 / 3, precision: 0.5, missedCaveat: true, citedRetrieved: true, supported: false },
  ] });
  assert.ok(passageBenchmark({ ...fixture, answer: { cite: 'rule', proposition: 'return weekdays' } }).rows.every(row => row.supported));
});

const training = [{ observed: 1, available: 1 }, { observed: 2, available: 3 }];
const future = [{ observed: 4, available: 4 }];
test('fictional historical receipts reject future observations and do not score described-only runs', () => {
  const fixture = { training, cutoff: 3, kind: 'toy-predictions', expected: [1, 0], predicted: [1, 1] };
  assert.throws(() => historyReceipt({ ...fixture, training: [...training, ...future] }), /future training/);
  assert.throws(() => historyReceipt({ ...fixture, training: [{ observed: 1, available: 4 }] }), /future training/);
  assert.deepEqual(historyReceipt(fixture), { status: 'recomputed from toy predictions', score: 0.5 });
  assert.deepEqual(historyReceipt({ ...fixture, kind: 'description' }), { status: 'unperformed', score: null });
});

test('a square two-latitude grid does not hide transposed axes, and only the temporally valid grid is scored', () => {
  const grid = { axes: ['latitude', 'longitude'], lat: [0, 60], lon: [5, 15], time: 5, units: 'toy-unit' };
  const forecast = { ...grid, values: [[1, 3], [2, 0]] };
  const fixture = { training, cutoff: 3, heldTime: 5, forecast, truth: { ...grid, values: [[0, 0], [0, 0]] }, weights: [1, 3] };
  assert.throws(() => forecastLoss({ ...fixture, forecast: { ...forecast, axes: ['longitude', 'latitude'], values: [[1, 2], [3, 0]] } }), /misaligned grid/);
  assert.throws(() => forecastLoss({ ...fixture, training: future }), /future training/);
  assert.equal(forecastLoss(fixture), (1 + 9 + 3 * 4) / 8);
});

test('toy scene mask alignment and whole-scene split precede overlap computation', () => {
  const image = { id: 'frame-a', scene: 'room-b', origin: [0, 0], width: 2, height: 2 };
  const mask = { image: 'frame-a', origin: [0, 0], width: 2, height: 2, values: [1, 1, 0, 0] };
  const fixture = { trainScenes: ['room-a'], heldScenes: ['room-b'], image, mask, predicted: [1, 0, 1, 0] };
  assert.throws(() => sceneScore({ ...fixture, mask: { ...mask, origin: [1, 0] } }), /misplaced mask/);
  assert.throws(() => sceneScore({ ...fixture, trainScenes: ['room-b'] }), /duplicate scene/);
  assert.equal(sceneScore(fixture), 1 / 3);
});

test('invented volume alignment, patient grouping and no refitting are checked before frozen scoring', () => {
  const affine = [1, 0, 0, 0, 1, 0];
  const image = { id: 'tile-a', patient: 'record-b', domain: 'toy-range-A', shape: [2, 2], affine, values: [0, 8, 9, 0] };
  const label = { image: 'tile-a', shape: [2, 2], affine, values: [0, 1, 0, 0] };
  const use = { mode: 'frozen', version: 'norm-v1' };
  const fixture = { trainPatients: ['record-a'], heldPatients: ['record-b'], image, label, use,
    normalizer: { range: [0, 10], version: 'norm-v1', fitPatients: ['record-a'], domain: 'toy-range-A' } };
  assert.throws(() => volumeScore({ ...fixture, label: { ...label, affine: [-1, 0, 0, 0, 1, 0] } }), /geometry or label mismatch/);
  assert.throws(() => volumeScore({ ...fixture, label: { ...label, image: 'tile-b' } }), /geometry or label mismatch/);
  assert.throws(() => volumeScore({ ...fixture, trainPatients: ['record-b'] }), /patient crosses splits/);
  const shifted = { ...fixture, image: { ...image, domain: 'toy-range-B', values: [1, 4, 11, 3] } };
  assert.throws(() => volumeScore(shifted), /outside frozen normalization domain/);
  assert.throws(() => volumeScore({ ...shifted, use: { ...use, mode: 'refit' } }), /refit.*not allowed/);
  assert.equal(volumeScore(fixture), 0.5);
});
