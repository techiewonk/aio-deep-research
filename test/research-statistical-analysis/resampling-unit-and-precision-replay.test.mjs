import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-statistical-analysis/', import.meta.url);
const readAsset = name => readFileSync(new URL(`assets/${name}.md`, skill));
const replay = 'resampling-unit-and-precision-replay';
const designBound = 'design-bound-inference-replay';
const asset = readAsset(replay);
const text = asset.toString('utf8').replaceAll('\r\n', '\n');
const digest = data => createHash('sha256').update(data).digest('hex');

function run(name, input) {
  const script = fileURLToPath(new URL(`scripts/check-${name}.mjs`, skill));
  const child = spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 10_000 });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

function ledger(name, input) {
  const result = run(name, input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejects(name, input, expected) {
  const result = run(name, input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, expected);
}

const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10,
  `${actual} differs from ${expected}`);
const vector = (actual, expected) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((value, i) => near(value, expected[i]));
};

// Masked integer xorshift in Python 3.13, statistics.median, and scipy.stats.binom.cdf
// independently give the fixture observations, rank choices, and coverage pins.
test('skewed independent observations trigger the prespecified median fallback with conservative rank uncertainty', () => {
  const output = ledger(replay, asset);
  assert.equal(output.inputSha256, digest(asset));
  assert.equal(output.fixtureSha256, '2bd0708927b35d1cf10ff2f4c641188cabeb568d6630256f3072c41c4c7f7d65');
  const { skewed } = output;
  assert.equal(skewed.method, 'conservative rank interval for independent medians');
  assert.equal(skewed.estimand, 'median B minus median A');
  assert.equal(skewed.unit, 'points');
  assert.deepEqual(skewed.gate, { minimumSizeForNonFallback: 10, rightToLeftThreshold: 3, sparse: true, rightSkewed: [true, true] });
  const [a, b] = skewed.arms;
  assert.deepEqual([a.n, b.n, a.ranks, b.ranks], [7, 12, [1, 7], [2, 11]]);
  vector(a.observations, [6.489012887735338e-7, 1.5013987799662002e-7, 1.2063502245654962e-5,
    0.7110868728685938, 0.0005894319215841319, 15.807331267646523, 74.54345907828103]);
  vector(b.observations, [2.8405161307157787, 2.2811049785714945, 2.270547600087854, 2.0001018757203664,
    2.014689502640115, 86.24656900338402, 89.43706162274911, 2.0529811045707733, 6.114862152299762,
    11.386626042882954, 12.628822150570523, 25.799275848208477]);
  assert.equal(a.coverage, 0.984375);
  assert.equal(b.coverage, 0.99365234375);
  assert.equal(skewed.coverageLowerBound, 4006 / 4096);
  near(skewed.estimate, 4.477099709586186);
  vector(skewed.interval, [-72.52876957564092, 86.24656885324414]);
});

// Python masked unsigned stream: floor(s / 2**30) selects from the four
// visit-aggregated participant means [1,3,9,15] and [2,-2,0,0]. Sorted means
// at one-based ranks 26 and 2023 supply the nominal Bonferroni endpoints.
test('seeded participant-ID draws retain complete visits and the full nominal interval family', () => {
  const { bootstrap } = ledger(replay, asset);
  assert.deepEqual(bootstrap, {
    method: 'participant percentile bootstrap', unit: 'participant-id', seed: 60629, replicates: 2048,
    participantCount: 4, rowCount: 8,
    firstDraw: ['P3', 'P1', 'P1', 'P1'], firstDrawRows: [['R3', 'R7'], ['R1', 'R5'], ['R1', 'R5'], ['R1', 'R5']],
    drawsSha256: '6b7ff4614d2df13e948b5126c4d3dc34ab12a49cdb4cf743a8b04fe9124f87d2',
    family: { ids: ['latency-change', 'score-change'], nominalLevel: 0.95,
      adjustment: 'Bonferroni nominal percentile levels', perEndpointLevel: 0.975 },
    results: [
      { id: 'latency-change', effectUnit: 'ms', estimate: 7, interval: [1.5, 13.5] },
      { id: 'score-change', effectUnit: 'points', estimate: 0, interval: [-1.5, 1.5] },
    ],
  });
});

test('row resampling and row-ID substitution stop without publishing intervals', () => {
  rejects(replay, text.replace('"unit":"participant-id"', '"unit":"row-id"'), /unit must be participant-id/);
  rejects(replay, text.replace('"firstDraw":["P3","P1"', '"firstDraw":["R3","P1"'), /only participant IDs/);
  rejects(replay, text.replace('["R7","P3",19,20]', '["R7","P4",19,20]'), /Frozen synthetic declaration differs/);
});

// Independent SciPy 1.15.3 references: beta.ppf for sparse interval endpoints
// at fixed prospective counts, norm.ppf for the continuous planning critical.
test('planned precision narrows in both designs but uses distinct inputs, methods and units', () => {
  const { planning: { sparse, continuous } } = ledger(replay, asset);
  assert.deepEqual([sparse.method, sparse.unit, sparse.rates, sparse.targetHalfWidth],
    ['conservative risk-difference interval at anticipated counts', 'percentage points', [[0, 1], [1, 9]], 45]);
  assert.deepEqual([continuous.method, continuous.unit, continuous.sigmas, continuous.targetHalfWidth],
    ['known-SD normal half-width', 'points', [4, 8], 2.5]);
  assert.deepEqual(sparse.scenarios.map(x => [x.sizes, x.counts, x.meetsTarget]),
    [[[8, 9], [0, 1], false], [[16, 18], [0, 2], true]]);
  vector(sparse.scenarios[0].interval, [-42.03558500083159, 52.988171261661854]);
  vector(sparse.scenarios[1].interval, [-23.006661168045838, 38.088037174420855]);
  vector(sparse.scenarios.map(x => x.halfWidth), [47.51187813124672, 30.547349171233346]);
  assert.deepEqual(continuous.scenarios.map(x => [x.sizes, x.meetsTarget]), [[[30, 40], false], [[60, 80], true]]);
  vector(continuous.scenarios.map(x => x.halfWidth), [2.862710629947451, 2.0242420990106558]);
});

// Same exact bundled inputs and P04 -> P09 negative as the design-bound replay.
// Independent observed references: scipy.stats.fisher_exact, beta / binomtest
// arm intervals, ttest_ind(equal_var=False), and t.ppf at the Welch df.
test('reuse the observed sparse and continuous routes and the exact independent/paired mismatch control', () => {
  const observed = readAsset(designBound);
  const { fixtureSha256, sparse, independent, paired } = ledger(designBound, observed);
  assert.equal(fixtureSha256, 'e1a73cfa03a1874b4a98b5fd4a315f3f56ec64ee3b91c352613195a78228e32d');
  assert.deepEqual([sparse.method, independent.method, paired.method], ['fisher-exact', 'welch-t', 'paired-t']);
  assert.deepEqual([sparse.nA, sparse.nB, sparse.xA, sparse.xB, sparse.unit], [8, 9, 0, 3, 'percentage points']);
  near(sparse.effect, 100 / 3);
  near(sparse.pValue, 140 / 680);
  vector(sparse.interval, [-36.38830363072028, 73.89492752502661]);
  assert.deepEqual([independent.nA, independent.nB, independent.unit], [30, 40, 'points']);
  near(independent.effect, 4.533333333333333);
  vector(independent.interval, [2.264852460139757, 6.80181420652691]);
  assert.equal(paired.nPairs, 8);
  assert.deepEqual(paired.differences, [-1, 0, 1, 2, 2, 3, 3, 6]);
  const broken = observed.toString('utf8').replace('P04:27', 'P09:27');
  assert.notEqual(broken, observed.toString('utf8'));
  rejects(designBound, broken, /Pairing roster mismatch; paired result blocked/);
});

test('the new ledger rejects noncanonical, unfrozen and oversized inputs', () => {
  rejects(replay, text.replace('"seed":60629', '"seed":1,"seed":60629'), /canonical JSON/);
  rejects(replay, text.replace('"seed":60629', '"seed":60630'), /Frozen synthetic declaration differs/);
  rejects(replay, `${text}\n\x60\x60\x60json\n{}\n\x60\x60\x60\n`, /one canonical single-line JSON/);
  rejects(replay, Buffer.concat([asset, Buffer.from([0xff])]), /UTF-8/);
  rejects(replay, Buffer.alloc(8193, 'x'), /exceeds 8 KiB/);
});
