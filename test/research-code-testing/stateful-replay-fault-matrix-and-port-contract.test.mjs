import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { classifyFault } from '../../skills/research-code-testing/scripts/check-testing-rules-and-execution-receipts.mjs';

// Only the existing first-party checker with a fixed argument is launched.
const weightedChecker = fileURLToPath(new URL(
  '../../skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs', import.meta.url,
));

test('statistical replay: prior state changes the selected sample; equal means do not prove equivalence', (t) => {
  const checked = spawnSync(process.execPath, [weightedChecker, 'consolidated'], {
    encoding: 'utf8', timeout: 10000, maxBuffer: 16384, shell: false,
  });
  assert.ifError(checked.error);
  assert.equal(checked.signal, null);
  assert.equal(checked.status, 1); // Expected non-equivalence, not a process failure.
  assert.equal(checked.stderr, '');
  const { runs, comparison } = JSON.parse(checked.stdout);
  const [old, revised] = runs;
  assert.equal(runs.length, 2);
  assert.ok(runs.every(run => run.status === 'completed'));
  assert.notEqual(old.inputSha256, revised.inputSha256);
  const expected = (a, b) => ({
    merge: { matched: [a, b, 'c', 'd', 'e'], leftOnly: ['f'], rightOnly: ['g'] },
    excluded: { missing: ['c', 'd'], nonpositive: ['e'] },
    sample: [a, b], weightSemantics: 'positive integer frequency weights',
    weightedSum: 32, weightTotal: 4, mean: 8,
  });
  assert.deepEqual(old.result, expected('a', 'b'));
  assert.deepEqual(revised.result, expected('p', 'q'));
  assert.deepEqual(comparison, { sameMean: true, sameSample: false, equivalent: false });

  // Model path selection, not Stata or filesystem behavior. The broken path
  // omits loading its declared batch; the explicit path reloads it each time.
  const batches = new Map([['toy/old', old], ['toy/revised', revised]]);
  function attempt(declaredPath, priorPath, explicitLoad) {
    const loadedPath = explicitLoad ? declaredPath : priorPath;
    const run = batches.get(loadedPath);
    return run ? { loadedPath, sample: run.result.sample, state: 'completed' }
      : { loadedPath: null, sample: null, state: 'not-loaded' };
  }
  const declaredPath = 'toy/revised';
  const stale = attempt(declaredPath, 'toy/old', false);
  const primed = attempt(declaredPath, 'toy/revised', false);
  const clean = attempt(declaredPath, null, false);
  assert.deepEqual(stale, { loadedPath: 'toy/old', sample: ['a', 'b'], state: 'completed' });
  assert.deepEqual(primed, { loadedPath: declaredPath, sample: ['p', 'q'], state: 'completed' });
  assert.deepEqual(clean, { loadedPath: null, sample: null, state: 'not-loaded' });
  const receipt = {
    stateFinding: stale.loadedPath !== declaredPath && stale.state === 'completed' &&
      primed.state === 'completed' && stale.sample.join() !== primed.sample.join()
      ? 'depends-on-preloaded-batch' : 'no-state-contrast',
    checks: { nativeLint: 'not-run', nativeRuntime: 'not-run' },
    runs,
    comparison,
  };
  assert.equal(receipt.stateFinding, 'depends-on-preloaded-batch');
  for (const prior of ['toy/old', 'toy/revised', null]) {
    assert.deepEqual(attempt(declaredPath, prior, true), primed);
  }
  assert.deepEqual(receipt.checks, { nativeLint: 'not-run', nativeRuntime: 'not-run' });
  t.diagnostic(JSON.stringify(receipt));
});

test('one seeded fault matrix shows which fault the stronger estimator suite adds', (t) => {
  const values = Object.freeze([2, 4, 6]);
  const seedIds = ['baseline', 'sign', 'denominator', 'no-op', 'bad-setup'];
  const setupError = new Error('synthetic estimator unavailable');
  function estimate(seed) {
    if (seed === 'bad-setup') throw setupError;
    const sum = values.reduce((a, b) => a + b, 0);
    const numerator = seed === 'sign' ? -sum : seed === 'no-op' ? sum + 0 : sum;
    const denominator = seed === 'denominator' ? values.length - 1 : values.length;
    return numerator / denominator;
  }
  const observed = new Map(seedIds.map(seed => {
    try {
      return [seed, { value: estimate(seed), completed: true }];
    } catch (error) {
      if (error !== setupError) throw error;
      return [seed, { value: null, completed: false, reason: 'setup-error' }];
    }
  }));
  assert.deepEqual([...observed.values()], [
    { value: 4, completed: true }, { value: -4, completed: true }, { value: 6, completed: true },
    { value: 4, completed: true }, { value: null, completed: false, reason: 'setup-error' },
  ]);
  const baseline = observed.get('baseline').value;
  const suites = {
    prior: value => value > 0,
    revised: value => value > 0 && value === 4,
  };
  function replay(assertion) {
    const baselinePass = assertion(baseline);
    assert.equal(baselinePass, true);
    return Object.fromEntries(seedIds.slice(1).map(seed => {
      const { value, completed } = observed.get(seed);
      return [seed, classifyFault({ baselinePass, applicable: true, completed,
        sameBehavior: completed && value === baseline, assertionsPass: completed && assertion(value) })];
    }));
  }
  const prior = replay(suites.prior);
  const revised = replay(suites.revised);
  assert.deepEqual(prior, { sign: 'caught', denominator: 'missed', 'no-op': 'equivalent', 'bad-setup': 'invalid' });
  assert.deepEqual(revised, { sign: 'caught', denominator: 'caught', 'no-op': 'equivalent', 'bad-setup': 'invalid' });
  const counts = rows => Object.fromEntries(['caught', 'missed', 'equivalent', 'invalid']
    .map(status => [status, Object.values(rows).filter(value => value === status).length]));
  assert.deepEqual(counts(prior), { caught: 1, missed: 1, equivalent: 1, invalid: 1 });
  assert.deepEqual(counts(revised), { caught: 2, missed: 0, equivalent: 1, invalid: 1 });
  const additionalCaught = Object.keys(revised).filter(seed => revised[seed] === 'caught' && prior[seed] !== 'caught');
  assert.deepEqual(additionalCaught, ['denominator']);
  t.diagnostic(JSON.stringify({ prior, revised, additionalCaught, counts: { prior: counts(prior), revised: counts(revised) } }));
});

const sourceBytes = '{"revision":"toy-source-r1","input":"positional-array","operation":"count-non-null","output":"number","cases":[{"id":"partial","values":[4,null,0]},{"id":"empty","values":[]}]}';
const expectedBytes = '[{"id":"partial","count":2},{"id":"empty","count":0}]';
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');

test('port receipt binds a local source contract and expected outputs without claiming interface parity', (t) => {
  const pins = { source: sha(sourceBytes), expected: sha(expectedBytes) };
  assert.deepEqual(pins, {
    source: '62afeafe56c5b0d678e50f9f70cb0b93d094781f79b952e0f8235bd202f1a85c',
    expected: '334bed3ea7f4a7bf09a0497bbbf091f53ab30a0d5534ccbcc8150f303eab4159',
  });
  const source = JSON.parse(sourceBytes);
  assert.equal(source.revision, 'toy-source-r1');
  assert.equal(source.operation, 'count-non-null');
  function port(input) {
    if (Array.isArray(input) || !Array.isArray(input?.values)) throw new TypeError('expected named array field');
    return { count: input.values.reduce((n, value) => n + (value === null ? 0 : 1), 0) };
  }
  const outputs = source.cases.map(({ id, values }) => ({ id, ...port({ values }) }));
  assert.deepEqual(outputs, JSON.parse(expectedBytes));
  assert.throws(() => port(source.cases[0].values), { name: 'TypeError', message: 'expected named array field' });
  const candidateInterface = { input: 'object.values', output: 'object.count' };
  const deviations = ['input', 'output'].filter(key => source[key] !== candidateInterface[key]);
  const receipt = { revision: source.revision, pins, outputs, candidateInterface, deviations,
    fullParity: deviations.length ? 'withheld' : 'not-assessed' };
  assert.deepEqual(receipt.deviations, ['input', 'output']);
  assert.equal(receipt.fullParity, 'withheld');
  t.diagnostic(JSON.stringify(receipt));
});

// This builds only the fixture component. The in-memory cache deliberately
// lacks a filter key; the integration is absent rather than mocked as green.
function buildToyFilter(rows) {
  if (!rows.length || rows.some(({ filter, value }) => !filter || !Number.isFinite(value))) {
    throw new TypeError('invalid component records');
  }
  let cached;
  return { build: 'passed', select(filter) {
    cached ??= rows.filter(row => row.filter === filter).reduce((sum, row) => sum + row.value, 0);
    return { selectedFilter: filter, displayedTotal: cached };
  } };
}

test('filter task fails in both warm orders despite a passing component build; integration untested', (t) => {
  const rows = [{ filter: 'one', value: 2 }, { filter: 'two', value: 7 }, { filter: 'one', value: 3 }];
  const expected = { one: 5, two: 7 };
  assert.throws(() => buildToyFilter([{ filter: '', value: 0 }]), /invalid component records/);
  for (const order of [['one', 'two'], ['two', 'one']]) {
    const app = buildToyFilter(rows);
    const observations = order.map(filter => {
      const output = app.select(filter);
      assert.equal(output.selectedFilter, filter);
      return { ...output, expected: expected[filter],
        status: output.displayedTotal === expected[filter] ? 'passed' : 'failed' };
    });
    assert.deepEqual(observations, [
      { selectedFilter: order[0], displayedTotal: expected[order[0]], expected: expected[order[0]], status: 'passed' },
      { selectedFilter: order[1], displayedTotal: expected[order[0]], expected: expected[order[1]], status: 'failed' },
    ]);
    assert.equal(buildToyFilter(rows).select(order[1]).displayedTotal, expected[order[1]]);
    const receipt = { build: app.build, observations, integration: 'untested' };
    assert.equal(receipt.build, 'passed');
    assert.equal(receipt.integration, 'untested');
    t.diagnostic(JSON.stringify({ order, ...receipt }));
  }
});
