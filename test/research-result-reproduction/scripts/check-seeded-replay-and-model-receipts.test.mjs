import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareModelReceipts, regressionFixture, repeatToy, replayToy } from '../../../skills/research-result-reproduction/scripts/check-seeded-replay-and-model-receipts.mjs';

const pinned = { split: 0, initializer: 17, sampler: 29 };

test('F1 original: zero is a pinned split seed and each stream affects exact replay', () => {
  const exact = replayToy(pinned, pinned);
  assert.equal(exact.status, 'exact-local-toy');
  assert.deepEqual(exact.reference.seeds, pinned);
  assert.equal(exact.reference.outputSha256, exact.rerun.outputSha256);
  for (const source of Object.keys(pinned)) {
    const changed = replayToy(pinned, { ...pinned, [source]: pinned[source] + 1 });
    assert.equal(changed.status, 'different');
    assert.notEqual(changed.rerun.outputSha256, exact.rerun.outputSha256);
    const { [source]: missing, ...otherSeeds } = pinned;
    assert.equal(replayToy(pinned, otherSeeds).reason, `Unpinned ${source} seed`);
  }
});

test('F1 consolidated: missing sampler blocks exact replay; five pinned repeats give a separate interval', () => {
  const blocked = replayToy(pinned, { split: 0, initializer: 17 });
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.reason, 'Unpinned sampler seed');
  assert.equal(Object.hasOwn(blocked, 'rerun'), false);
  const schedule = [pinned, { split: 412675, initializer: 61487, sampler: 711561 },
    { split: 67, initializer: 98135, sampler: 671 }, { split: 82947, initializer: 613, sampler: 7 },
    { split: 84169, initializer: 977434, sampler: 6149 }];
  const repeated = repeatToy(schedule);
  assert.equal(repeated.kind, 'nominal-student-t-interval');
  assert.equal(repeated.degreesOfFreedom, 4);
  assert.deepEqual(repeated.runs.map(run => run.seeds), schedule);
  assert.deepEqual(repeatToy(schedule), repeated);
  const values = repeated.runs.map(run => run.estimate);
  const mean = values.reduce((a, b) => a + b) / 5;
  const pairSquares = values.flatMap((x, i) => values.slice(i + 1).map(y => (x - y) ** 2));
  const se = Math.sqrt(pairSquares.reduce((a, b) => a + b) / 100);
  assert.equal(repeated.mean, mean);
  assert.ok(Math.abs(repeated.interval[0] - (mean - 2.7764451052 * se)) < 1e-11);
  assert.ok(Math.abs(repeated.interval[1] - (mean + 2.7764451052 * se)) < 1e-11);
  assert.equal(Object.hasOwn(repeated, 'status'), false);
  assert.throws(() => repeatToy(schedule.slice(1)), /five pinned/);
  assert.throws(() => repeatToy(Array(5).fill(pinned)), /distinct seed tuples/);
});

test('F1 original: supplied model revision substitution is classified on identical digests without provider input', () => {
  const reference = { inputSha256: 'a'.repeat(64), promptSha256: 'b'.repeat(64), modelRevision: 'fictional-r1' };
  const rerun = { ...reference, modelRevision: 'fictional-r2', usage: 0 };
  assert.deepEqual(compareModelReceipts(reference, rerun), {
    status: 'model-substitution', referenceModelRevision: 'fictional-r1', rerunModelRevision: 'fictional-r2',
    referenceUsage: 'unknown', rerunUsage: 0, exactReproductionVerified: false,
  });
  assert.equal(compareModelReceipts(reference, { ...rerun, promptSha256: 'c'.repeat(64) }).status, 'request-differs');
});

test('F1 consolidated: missing, null and measured zero usage stay distinguishable from a revision match', () => {
  const request = { inputSha256: 'c'.repeat(64), promptSha256: 'd'.repeat(64), modelRevision: 'fictional-r3', usage: 0 };
  const next = { ...request, modelRevision: 'fictional-r4', usage: null };
  const receipt = compareModelReceipts(request, next);
  assert.equal(receipt.status, 'model-substitution');
  assert.equal(receipt.referenceUsage, 0);
  assert.equal(receipt.rerunUsage, 'unknown');
  assert.equal(compareModelReceipts(request, request).exactReproductionVerified, false);
  assert.throws(() => compareModelReceipts(request, { ...next, usage: '0' }), /token count/);
});

test.skip('F1 0379f0f0: native stale-state notebook, clean parameter contract and regenerated export not run');
test.skip('F1 2a388694: native R restoration and stale-table regeneration not run');
test.skip('F2 4fa18dcb: native R changed undeclared input rebuild and locked-report outcomes not run');
test.skip('F2 a8db6c36: native out-of-order notebook and clean ordered export not run');
test.skip('F2 b33099bd: native pinned Python hidden seed and cached plot rerun not run');

test('F2 original: OLS slope and interval match the analytic fixture; exact alias fails without estimates', () => {
  const { successful, failed } = JSON.parse(regressionFixture().ledger);
  assert.equal(successful.status, 'fit-ok');
  assert.equal(successful.slope, 2);
  assert.equal(successful.level, 0.95);
  assert.equal(successful.degreesOfFreedom, 3);
  // By construction the residuals are orthogonal to 1 and x, SSE=4, and Sxx=10.
  const margin = 3.18244630528 * Math.sqrt(4 / 30);
  assert.ok(Math.abs(successful.interval[0] - (2 - margin)) < 1e-11);
  assert.ok(Math.abs(successful.interval[1] - (2 + margin)) < 1e-11);
  assert.deepEqual(failed, { status: 'fit-failed', reason: 'duplicate-predictor-column',
    predictors: ['x', 'x-copy'], sampleIds: ['toy-1', 'toy-2', 'toy-3', 'toy-4', 'toy-5'] });
});

test('F2 consolidated: sample IDs, slope and interval round-trip from ledger, CSV and rendered text plot', () => {
  const artifacts = regressionFixture();
  const { successful, failed } = JSON.parse(artifacts.ledger);
  const [header, csvRow, trailing] = artifacts.table.split('\n');
  assert.equal(header, 'sample_ids,slope,ci_lower,ci_upper');
  assert.equal(trailing, '');
  const [csvIds, ...csvNumbers] = csvRow.split(',');
  const [title, marks, axis, ...annotations] = artifacts.plot.split('\n');
  assert.match(title, /95% OLS/);
  const plot = Object.fromEntries(annotations.map(entry => entry.split('=')));
  assert.deepEqual(csvIds.split('|'), successful.sampleIds);
  assert.deepEqual(plot.sample_ids.split('|'), successful.sampleIds);
  assert.deepEqual(failed.sampleIds, successful.sampleIds);
  assert.equal(failed.status, 'fit-failed');
  assert.deepEqual(csvNumbers.map(Number), [successful.slope, ...successful.interval]);
  assert.deepEqual([plot.slope, plot.ci_lower, plot.ci_upper].map(Number), csvNumbers.map(Number));
  assert.equal(axis[20], '2');
  assert.equal(marks.indexOf('*'), 20);
  assert.equal(marks.indexOf('|'), 8);
  assert.equal(marks.lastIndexOf('|'), 32);
  assert.deepEqual(regressionFixture(), artifacts);
});
