import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as legacy from '../../../skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs';
import * as canonical from '../../../skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs';

const { replayFirst, replaySecond } = canonical;

test('published module keeps exactly the original replay exports', () => {
  assert.deepEqual(Object.keys(legacy), ['replayFirst', 'replaySecond']);
  assert.deepEqual(legacy, canonical);
});

const scriptNames = ['check-predictive-sampling-and-regression-gates.mjs', 'check-predictive-sampling-and-regression-gates.mjs'];
function invoke(name, args) {
  const path = fileURLToPath(new URL(`../../../skills/research-statistical-analysis/scripts/${name}`, import.meta.url));
  const { error, status, signal, stdout, stderr } = spawnSync(process.execPath, [path, ...args], { encoding: 'utf8' });
  assert.equal(error, undefined);
  assert.equal(signal, null);
  return { status, stdout, stderr };
}

for (const args of [[], ['--draws']]) {
  test(`both entry points emit the same exact replay ${args.length ? 'with draws' : 'without draws'}`, () => {
    const expected = JSON.stringify(replaySecond(), (key, value) => !args.length && key === 'chains' ? undefined : value, 2);
    for (const script of scriptNames) {
      assert.deepEqual(invoke(script, args), { status: 0, stdout: `${expected}\n`, stderr: '' });
    }
  });
}

test('both entry points reject unrecognized and repeated flags with their own usage', () => {
  for (const script of scriptNames) {
    for (const args of [['--unknown'], ['--draws', '--draws'], ['--draws', '--unknown']]) {
      assert.deepEqual(invoke(script, args), { status: 1, stdout: '', stderr: `Usage: node ${script} [--draws]\n` });
    }
  }
});

const first = replayFirst();
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const close = (a, b, tolerance) => assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);

function consolidated(result = first) {
  const { dualFailure: fit, dualFailureComparison } = result;
  assert.equal(fit.priorCheck.status, 'fail');
  assert.equal(fit.priorCheck.inBounds, 0);
  assert.equal(fit.priorCheck.total, 2048);
  assert.equal(fit.sampling.status, 'fail');
  assert.ok(fit.sampling.splitRhat > 1.05);
  assert.ok(fit.sampling.minChainEss < 100);
  assert.deepEqual(fit.blockers, ['implausible-prior-predictive', 'poor-mixing']);
  assert.equal(fit.posterior, null);
  assert.deepEqual(fit.comparison, { priorSensitivity: 'blocked', modelRanking: 'blocked' });
  assert.equal(dualFailureComparison.status, 'blocked');
  assert.equal(dualFailureComparison.meanShift, null);
}

test('F-42 original 2a6b: hierarchical contrast and honest divergence boundary', () => {
  const { school, schoolGood, schoolSlow } = first;
  assert.equal(school.rows.length, 48);
  assert.equal(new Set(school.rows.map(row => row.unit)).size, 12);
  assert.equal(school.planted, 2);
  close(school.contrastVariance, 5 / 12, 1e-12);
  assert.equal(schoolGood.priorCheck.status, 'pass');
  assert.ok(schoolGood.posterior.interval95[0] > 0);
  assert.equal(schoolSlow.posterior, null);
  assert.equal(schoolSlow.sampling.status, 'fail');
  assert.deepEqual(schoolSlow.sampling.divergences, { status: 'not-applicable-to-gaussian-ar-kernel', count: null });
});
test('F-42 original 45f1: prior and mixing evidence with eligible comparisons only', () => {
  const { good, slow, healthyComparison, withheldComparison, mismatch } = first;
  assert.equal(good.priorCheck.status, 'pass');
  assert.equal(slow.priorCheck.status, 'pass');
  assert.ok(good.sampling.minChainEss >= 100 && slow.sampling.minChainEss < 100);
  assert.ok(good.sampling.splitRhat <= 1.05 && slow.sampling.splitRhat > 1.05);
  assert.deepEqual(healthyComparison.fitIds, [good.fitId, first.alternative.fitId]);
  assert.equal(healthyComparison.status, 'eligible');
  assert.equal(withheldComparison.status, 'blocked');
  assert.deepEqual(withheldComparison.blockedFitIds, [slow.fitId]);
  assert.equal(withheldComparison.meanShift, null);
  assert.equal(mismatch.reason, 'data-or-estimand-mismatch');
});
test('F-42 original 49d0: actual fitted draws with replay provenance and independent eligibility', () => {
  const { good, slow, simple } = first;
  const { version, runtime, seed, fitId, inputSha256, priorId, prior, rho, drawsPerChain, replicates, chains } = good;
  assert.equal(inputSha256, hash(simple.rows));
  assert.match(version, /@1$/);
  assert.equal(runtime.node, process.versions.node);
  assert.deepEqual(chains.map(chain => chain.length), [512, 512, 512, 512]);
  assert.equal(good.drawSha256, hash({ version, runtime, seed, fitId, inputSha256, priorId, prior, rho, drawsPerChain, replicates, chains }));
  close(good.posterior.mean, simple.observed * 6.25 / (6.25 + 1 / 6), 0.05);
  assert.equal(good.priorCheck.status, 'pass');
  assert.equal(good.posteriorCheck.status, 'pass');
  assert.deepEqual(good.comparison, { priorSensitivity: 'eligible', modelRanking: 'not-evaluated' });
  assert.ok(slow.chains[1][0] > simple.observed && slow.chains[0][0] < simple.observed);
  assert.ok(slow.sampling.splitRhat > 1.05);
  assert.equal(slow.posteriorCheck.status, 'diagnostic-only');
});
test('F-42 original 763b: both failures survive in one seeded simple-model fit', () => {
  const { dualFailure, simple } = first;
  assert.equal(dualFailure.inputSha256, simple.sha256);
  assert.deepEqual(dualFailure.blockers, ['implausible-prior-predictive', 'poor-mixing']);
  assert.equal(dualFailure.posterior, null);
});
test('F-42 consolidated: failed prior predictive and mixing block release and ranking', () => consolidated());

const second = replaySecond();
test('F-fce original 7c6e: compare two plausible priors, not a poorly mixing chain', () => {
  const { good, alternative, slow, healthyComparison, withheldComparison } = second;
  for (const fit of [good, alternative]) {
    assert.equal(fit.priorCheck.status, 'pass');
    assert.equal(fit.posteriorCheck.status, 'pass');
    assert.equal(fit.inputSha256, good.inputSha256);
    assert.equal(fit.estimand, good.estimand);
  }
  assert.notDeepEqual(good.prior, alternative.prior);
  assert.equal(healthyComparison.status, 'eligible');
  close(healthyComparison.meanShift, alternative.posterior.mean - good.posterior.mean, 1e-12);
  assert.equal(withheldComparison.status, 'blocked');
  assert.deepEqual(withheldComparison.blockedFitIds, [slow.fitId]);
  assert.equal(withheldComparison.meanShift, null);
});
test('F-fce original ed8c: same model, contrasting prior checks and no nonconverged summary', () => {
  const { good, implausible, dualFailure, implausibleComparison } = second;
  assert.equal(implausible.inputSha256, good.inputSha256);
  assert.equal(implausible.estimand, good.estimand);
  assert.equal(good.priorCheck.status, 'pass');
  assert.equal(implausible.priorCheck.status, 'fail');
  assert.ok(implausible.priorCheck.interval95[0] > 6);
  assert.equal(implausible.sampling.status, 'pass');
  assert.equal(implausible.posterior, null);
  assert.equal(implausibleComparison.status, 'blocked');
  assert.equal(dualFailure.priorId, implausible.priorId);
  assert.equal(dualFailure.sampling.status, 'fail');
  assert.equal(dualFailure.posteriorCheck.status, 'diagnostic-only');
  assert.equal(dualFailure.posterior, null);
});
test('F-fce original ee8d: in-sample predictive failure preserves prior rationale and earlier result', () => {
  const { good, misfit, revisionHistory, predictiveFailureComparison } = second;
  assert.equal(misfit.inputSha256, good.inputSha256);
  assert.equal(misfit.estimand, good.estimand);
  assert.deepEqual(revisionHistory, [good.fitId, misfit.fitId]);
  assert.equal(misfit.previousDrawSha256, good.drawSha256);
  assert.equal(misfit.previousFitId, good.fitId);
  assert.deepEqual(good.posterior, first.good.posterior);
  assert.notEqual(misfit.prior.rationale, good.prior.rationale);
  assert.ok(misfit.prior.rationale && good.prior.rationale);
  assert.equal(misfit.priorCheck.status, 'pass');
  assert.equal(misfit.sampling.status, 'pass');
  assert.equal(misfit.posteriorCheck.status, 'fail');
  assert.ok(misfit.posteriorCheck.observed > misfit.posteriorCheck.interval95[1]);
  assert.deepEqual(misfit.blockers, ['posterior-predictive-misfit']);
  assert.equal(misfit.posterior, null);
  assert.equal(predictiveFailureComparison.status, 'blocked');
});
test('F-fce consolidated Bayesian: both blockers retained and comparison withheld', () => consolidated(second));
test('F-fce original 107d: same OLS slope, distinct uncertainty, descriptive confound adjustment', () => {
  const result = second.groupedOls;
  assert.equal(result.rows.length, 64);
  assert.equal(result.clusters, 16);
  assert.equal(result.inputSha256, hash(result.rows));
  assert.equal(new Set(result.eligibleRowIds).size, 64);
  assert.equal(result.iid.fitId, result.cluster.fitId);
  assert.equal(result.iid.slope, 2.25);
  assert.equal(result.cluster.slope, result.iid.slope);
  close(result.iid.standardError, Math.sqrt(600 / (62 * 128)), 1e-12);
  close(result.cluster.standardError, 0.375 * Math.sqrt(16 / 15 * 63 / 62), 1e-12);
  assert.ok(result.cluster.standardError > result.iid.standardError);
  assert.deepEqual(result.adjustment, { fitId: `${result.dataId}/adjust-z`, covariate: 'z', slope: 2 });
  assert.equal(result.interpretation, 'descriptive-only');
  assert.equal(result.identification, 'not-justified-by-fit-or-covariance');
});
