import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMetaLedger, captionMismatches, captionRecord, metaExports, verifyMetaExports }
  from '../../../skills/research-statistical-analysis/scripts/check-study-effect-ledger-and-meta-analysis-exports.mjs';

const contract = Object.freeze({ baseline: 'plain-tray', outcome: 'sorting-rate', measure: 'rate-ratio' });
const studies = Object.freeze([
  ['tray-a', -.125, .125, 'reverse', 'log-ratio'],
  ['tray-b', -.25, .25, 'reverse', 'log-ratio'],
  ['tray-c', .375, .5, 'forward', 'log-ratio'],
  ['tray-d', 1.5, .25, 'forward', 'log-ratio'],
  ['unknown-scale', 4, .125, 'forward', null],
  ['zero-se', 1, 0, 'forward', 'log-ratio'],
].map(([id, effect, se, direction, scale]) => Object.freeze({
  ...contract, id, effect, se, direction, scale, independence: 'declared-independent',
})));

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test('one study-level ledger reconciles pooled, forest, Baujat, radial and caption records', () => {
  const ledger = buildMetaLedger(studies, contract);
  const exported = metaExports(ledger);
  assert.match(ledger.poolSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(buildMetaLedger(studies, contract), ledger);
  assert.deepEqual(ledger.included.map(({ id, theta, weight }) => [id, theta, weight]), [
    ['tray-a', .125, 64], ['tray-b', .25, 16], ['tray-c', .375, 4], ['tray-d', 1.5, 16],
  ]);
  assert.deepEqual(ledger.included.slice(0, 2).map(row => row.originals), [
    { effect: -.125, direction: 'reverse' }, { effect: -.25, direction: 'reverse' },
  ]);
  for (const [row, lowLog, highLog] of [[ledger.included[0], -.12, .37], [ledger.included[1], -.24, .74]]) {
    near(row.estimate, Math.exp(row.theta));
    near(row.low, Math.exp(lowLog));
    near(row.high, Math.exp(highLog));
  }
  assert.deepEqual(ledger.excluded, [
    { id: 'unknown-scale', reason: 'unresolved-or-incompatible-scale', scale: null, effect: 4, se: .125 },
    { id: 'zero-se', reason: 'invalid-standard-error', scale: 'log-ratio', effect: 1, se: 0 },
  ]);
  assert.equal(ledger.smallStudyBias.status, 'not-performed');
  assert.ok(ledger.smallStudyBias.reason);

  // Hand reference: W = 100, weighted sum = 37.5, Q = 4 + .25 + 0 + 20.25.
  const pooled = ledger.pooled;
  assert.equal(pooled.totalWeight, 100);
  near(pooled.theta, 3 / 8);
  near(pooled.estimate, Math.exp(.375));
  near(pooled.se, .1);
  near(pooled.low, Math.exp(.179));
  near(pooled.high, Math.exp(.571));
  near(pooled.q, 24.5);
  assert.equal(pooled.df, 3);
  near(pooled.iSquared, 43 / 49);

  const caption = captionRecord(ledger);
  assert.deepEqual(captionMismatches(ledger, caption), []);
  const [study] = ledger.included;
  assert.deepEqual(captionMismatches(ledger, { ...caption, low: study.low, high: study.high }), ['low', 'high']);
  assert.deepEqual(captionMismatches(ledger, { ...caption, q: 0 }), ['q']);

  verifyMetaExports(ledger, exported);
  assert.deepEqual(exported.excluded, ledger.excluded);
  assert.deepEqual(exported.forest.rows.map(row => row.id), ['study-tray-a', 'study-tray-b', 'study-tray-c', 'study-tray-d', 'pooled']);
  for (const [i, row] of ledger.included.entries()) {
    const forest = exported.forest.rows[i];
    assert.deepEqual([forest.estimate, forest.low, forest.high], [row.estimate, row.low, row.high]);
  }
  const diamondData = exported.forest.rows.at(-1);
  assert.deepEqual([diamondData.estimate, diamondData.low, diamondData.high], [pooled.estimate, pooled.low, pooled.high]);
  const changedForest = structuredClone(exported);
  changedForest.forest.plot.rows[0].x1 += 1;
  assert.throws(() => verifyMetaExports(ledger, changedForest), /Forest label, order, or interval mismatch/);

  const point = exported.baujat.find(row => row.id === 'tray-d');
  const numeric = ledger.contributions.find(row => row.id === point.id);
  assert.deepEqual([point.x, point.y], [numeric.qContribution, numeric.influence]);
  near(point.x, 20.25);
  near(numeric.omittedTheta, 9 / 56);
  near(point.y, 27 / 7);
  assert.ok(exported.baujat.filter(row => row.id !== point.id).every(row => row.x < point.x));
  const changedBaujat = structuredClone(exported);
  changedBaujat.baujat.at(-1).id = 'tray-c';
  assert.throws(() => verifyMetaExports(ledger, changedBaujat), /baujat coordinates/);

  assert.deepEqual(exported.radial, [
    { id: 'tray-a', x: 8, y: 1 }, { id: 'tray-b', x: 4, y: 1 },
    { id: 'tray-c', x: 2, y: .75 }, { id: 'tray-d', x: 4, y: 6 },
  ]);
  const changedRadial = structuredClone(exported);
  changedRadial.radial.push({ id: 'zero-se', x: Infinity, y: Infinity });
  assert.throws(() => verifyMetaExports(ledger, changedRadial), /radial coordinates/);

  const newer = buildMetaLedger(studies.map(row => row.id === 'tray-d' ? { ...row, effect: 1.25 } : row), contract);
  assert.notEqual(newer.poolSha256, ledger.poolSha256);
  assert.throws(() => verifyMetaExports(newer, exported), /Wrong pool revision/);
  assert.throws(() => buildMetaLedger([...studies, studies[0]], contract), /duplicate study ID/);
});

test('three radial studies reconcile with fixed-effect forest data and exclude a zero-SE study', () => {
  const rows = [
    ['radial-a', .5, .25], ['radial-b', -.5, .5], ['radial-c', 1, 1], ['radial-zero', 2, 0],
  ].map(([id, effect, se]) => ({ ...contract, id, effect, se, direction: 'forward', scale: 'log-ratio',
    independence: 'declared-independent' }));
  const ledger = buildMetaLedger(rows, contract);
  const exported = metaExports(ledger);
  assert.deepEqual(ledger.included.map(({ id, theta, se, weight }) => [id, theta, se, weight]), [
    ['radial-a', .5, .25, 16], ['radial-b', -.5, .5, 4], ['radial-c', 1, 1, 1],
  ]);
  assert.deepEqual(exported.radial, [
    { id: 'radial-a', x: 4, y: 2 }, { id: 'radial-b', x: 2, y: -1 }, { id: 'radial-c', x: 1, y: 1 },
  ]);
  const excluded = [{ id: 'radial-zero', reason: 'invalid-standard-error', scale: 'log-ratio', effect: 2, se: 0 }];
  assert.deepEqual(ledger.excluded, excluded);
  assert.deepEqual(exported.excluded, excluded);

  // Weights 16, 4, 1 give weighted sum 7; Q contributions are 4/9, 25/9, 4/9.
  const pooled = ledger.pooled;
  const theta = 1 / 3;
  const se = 1 / Math.sqrt(21);
  assert.equal(pooled.totalWeight, 21);
  assert.equal(pooled.df, 2);
  near(pooled.theta, theta);
  near(pooled.se, se);
  near(pooled.q, 11 / 3);
  near(pooled.iSquared, 5 / 11);
  assert.deepEqual(exported.forest.rows.map(({ id, label, kind }) => [id, label, kind]), [
    ['study-radial-a', 'radial-a', 'study'], ['study-radial-b', 'radial-b', 'study'],
    ['study-radial-c', 'radial-c', 'study'], ['pooled', 'Overall', 'pooled'],
  ]);
  const reference = [[.5, .25], [-.5, .5], [1, 1], [theta, se]];
  for (const [i, forest] of exported.forest.rows.entries()) {
    const [logEffect, error] = reference[i];
    near(forest.theta, logEffect);
    near(forest.variance, error ** 2);
    near(forest.estimate, Math.exp(logEffect));
    near(forest.low, Math.exp(logEffect - 1.96 * error));
    near(forest.high, Math.exp(logEffect + 1.96 * error));
  }
  assert.deepEqual([pooled.estimate, pooled.low, pooled.high],
    [exported.forest.rows[3].estimate, exported.forest.rows[3].low, exported.forest.rows[3].high]);
  verifyMetaExports(ledger, exported);
});
