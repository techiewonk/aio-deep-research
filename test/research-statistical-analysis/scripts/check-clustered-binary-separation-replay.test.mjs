import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { replayClusteredBinarySeparation } from '../../../skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs';

const skill = '../../../skills/research-statistical-analysis/';
const asset = readFileSync(new URL(`${skill}assets/clustered-binary-separation-replay.md`, import.meta.url));
const checker = fileURLToPath(new URL(`${skill}scripts/check-clustered-binary-separation-replay.mjs`, import.meta.url));
const result = replayClusteredBinarySeparation(asset);

test('bounded binomial fits record tray clustering, diagnose separation and withhold the coefficient', () => {
  assert.equal(result.fixtureSha256, 'bbc9c6446c7526bf9cad0984378d69ab20f2087f182e01e6e08bcbc0a8486626');
  assert.equal(result.seed, 29);
  assert.deepEqual(result.tileFits.map(fit => fit.fitId), ['tile-all', 'tile-trim-a', 'tile-trim-b']);
  assert.deepEqual(result.tileFits.map(fit => fit.excludedRowIds), [[], ['t02'], ['t03']]);
  for (const [i, fit] of result.tileFits.entries()) {
    const n = i === 0 ? 12 : 11;
    assert.equal(fit.eligibleRowIds.length, n);
    assert.equal(fit.family, 'binomial');
    assert.equal(fit.link, 'logit');
    assert.equal(fit.formula, 'passed ~ 1 + pattern');
    assert.deepEqual(fit.cluster, { column: 'tray', plannedCovariance: 'one-way-cluster-robust', count: 4,
      sizes: { 'tray-1': i === 0 ? 3 : 2, 'tray-2': 3, 'tray-3': 3, 'tray-4': 3 }, covarianceComputed: false });
    assert.equal(fit.status, 'no-finite-mle');
    assert.equal(fit.separation, 'complete');
    assert.deepEqual(fit.cells, [[n - 4, 0], [0, 4]]);
    assert.equal(fit.coefficient, null);
    assert.equal(fit.standardError, null);
    assert.deepEqual(fit.dispersion, { status: 'not-evaluated-on-failed-fit' });
    assert.deepEqual(fit.ray.scales, [0, 1, 2, 4]);
    assert.equal(fit.ray.negativeLogLikelihood.length, 4);
    for (const [j, value] of fit.ray.negativeLogLikelihood.entries()) {
      assert.ok(value > 0 && (j === 0 || value < fit.ray.negativeLogLikelihood[j - 1]));
      assert.ok(Math.abs(value - n * Math.log(1 + Math.exp(-fit.ray.scales[j]))) < 1e-12);
    }
  }
});

test('exact grouped control flags dispersion on a finite, nonseparated fit', () => {
  assert.deepEqual(result.control, {
    fitId: 'tray-control', family: 'binomial', link: 'logit', formula: 'successes / trials ~ 1 (grouped counts)',
    eligibleRowIds: ['bin-1', 'bin-2', 'bin-3', 'bin-4'], status: 'finite-mle',
    separation: 'absent-in-intercept-only-control', fittedProbability: { numerator: 1, denominator: 2 },
    dispersion: { status: 'excess-variation', pearson: 20, residualDf: 3, ratio: { numerator: 20, denominator: 3 } },
  });
});

test('direct comparison blocks unequal eligible IDs, even when retained counts match', () => {
  assert.deepEqual(result.comparisons, [
    { fitIds: ['tile-all', 'tile-trim-a'], rowCounts: [12, 11], leftOnly: ['t02'], rightOnly: [],
      status: 'blocked', reason: 'unequal-eligible-rows' },
    { fitIds: ['tile-trim-a', 'tile-trim-b'], rowCounts: [11, 11], leftOnly: ['t03'], rightOnly: ['t02'],
      status: 'blocked', reason: 'unequal-eligible-rows' },
  ]);
});

test('exact-byte gate rejects changed outcomes, cluster declarations, and equivalent numeric spelling', () => {
  const source = asset.toString('utf8');
  for (const [from, to] of [
    ['row|t01|tray-1|1|1', 'row|t01|tray-1|1|0'],
    ['cluster|tray|one-way-cluster-robust', 'cluster|tile|one-way-cluster-robust'],
    ['bin|bin-2|2|8', 'bin|bin-2|02|8'],
  ]) {
    const changed = source.replace(from, to);
    assert.notEqual(changed, source);
    assert.throws(() => replayClusteredBinarySeparation(Buffer.from(changed)), /fixture byte digest mismatch/i);
  }
});

test('bundled checker command emits the same replay receipt', () => {
  const stdout = execFileSync(process.execPath, [checker], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(stdout), result);
});
