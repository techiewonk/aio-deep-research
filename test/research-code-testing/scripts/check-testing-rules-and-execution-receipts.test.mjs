import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  classifyFault, inspectRuleFixture, regressionReceipt, resolveToyConfig, toyJobs,
} from '../../../skills/research-code-testing/scripts/check-testing-rules-and-execution-receipts.mjs';

const inspect = (id, language, lines) => inspectRuleFixture({ id, language, source: lines.join('\n') });
const outcome = (rows) => rows.map(({ line, status, rule }) => [line, status, rule]);

test('rule fixtures: only the emitted table missing its unit is a finding', () => {
  assert.deepEqual(outcome(inspect('tables', 'javascript', [
    'emitTable({value: 8});',
    'formatTable({value: 8});',
    'emitTable({value: 8, unit: "s"});',
    'emitTable(candidate);',
  ])), [
    [1, 'finding', 'table-unit-v1'], [2, 'out-of-scope', 'non-output-helper'],
    [3, 'clear', 'table-unit-v1'], [4, 'unchecked', 'unsupported-syntax'],
  ]);
});

test('rule fixtures: RNG parity across two declared grammars, independent of fixture label', () => {
  const js = ['sample();', 'sample(0);', 'sample(seedFromConfig);'];
  const py = ['sample()', 'sample(seed=0)', 'sample(seed=seed_from_config)'];
  const expected = [
    [1, 'finding', 'rng-fixed-seed-v1'], [2, 'clear', 'rng-fixed-seed-v1'], [3, 'unchecked', 'unsupported-syntax'],
  ];
  assert.deepEqual(outcome(inspect('toy/source.js', 'javascript', js)), expected);
  const renamed = inspect('archive/relabelled.txt', 'javascript', js);
  assert.equal(renamed[0].fixture, 'archive/relabelled.txt');
  assert.deepEqual(outcome(renamed), expected);
  assert.deepEqual(outcome(inspect('toy/source.py', 'python', py)), expected);
  assert.deepEqual(outcome(inspect('toy/source.rb', 'ruby', ['sample()'])), [[1, 'unchecked', 'unsupported-language']]);
});

test('rule fixtures: worksheet conversion, incompatible dimensions, unequal scales and unchecked syntax', () => {
  const rows = inspect('worksheet', 'worksheet', [
    'convert(36 km/h -> m/s)', '2 m/s + 3 s', 'average(2 m/s, 3 m/s)', '',
    '2 s + 500 ms', 'convert(500 ms -> s) + 2 s', 'convert(1 s -> m/s)', 'convert(500 ms -> s) + 2 ms',
  ]);
  assert.deepEqual(outcome(rows), [
    [1, 'clear', 'unit-mixing-v1'], [2, 'finding', 'unit-mixing-v1'], [3, 'unchecked', 'unsupported-formula'],
    [5, 'finding', 'unit-mixing-v1'], [6, 'clear', 'unit-mixing-v1'], [7, 'finding', 'unit-mixing-v1'],
    [8, 'finding', 'unit-mixing-v1'],
  ]);
  assert.deepEqual(rows.filter(({ status }) => status === 'clear').map(({ result }) => result), [
    { value: 10, unit: 'm/s' }, { value: 2.5, unit: 's' },
  ]);
  assert.ok(rows.filter(({ status }) => status !== 'clear').every((row) => !Object.hasOwn(row, 'result')));
});

test('checkpoint cancellation: partial work is private and replacement links to the exact checkpoint', () => {
  const jobs = toyJobs();
  const old = jobs.start('toy-a');
  assert.throws(() => old.complete(), /Incomplete task/);
  old.step();
  assert.equal(old.read().result, null);
  const checkpoint = old.cancel();
  assert.deepEqual(old.read(), { id: 'toy-a', state: 'canceled', result: null, resumedFrom: null });
  assert.equal(checkpoint.next, 1);
  assert.equal(checkpoint.subtotal, 2);
  assert.throws(() => old.complete(), /not running/);
  assert.throws(() => old.step(), /not running/);
  assert.throws(() => jobs.resume('toy-a', checkpoint), /new task ID/);
  assert.throws(() => jobs.resume('toy-b', { ...checkpoint, subtotal: 99 }), /Checkpoint mismatch/);
  assert.throws(() => jobs.resume('toy-b', { ...checkpoint, link: '0'.repeat(64) }), /Checkpoint mismatch/);
  const replacement = jobs.resume('toy-b', checkpoint);
  const resumedFrom = { taskId: 'toy-a', link: checkpoint.link };
  assert.deepEqual(replacement.read(), { id: 'toy-b', state: 'running', result: null, resumedFrom });
  assert.throws(() => replacement.complete(), /Incomplete task/);
  replacement.step();
  replacement.complete();
  assert.deepEqual(replacement.read(), { id: 'toy-b', state: 'completed', result: 5, resumedFrom });
  assert.equal(old.read().result, null);
});

test('export entrypoint: success, diagnostic failure and injected interruption preserve separate channels', () => {
  const script = fileURLToPath(new URL('../../../skills/research-code-testing/scripts/check-testing-rules-and-execution-receipts.mjs', import.meta.url));
  const cwd = mkdtempSync(join(tmpdir(), 'toy-research-export-'));
  const run = (mode) => {
    const result = spawnSync(process.execPath, [script, mode], { cwd, encoding: 'utf8', timeout: 5000, maxBuffer: 16384 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return result;
  };
  try {
    const success = run('complete');
    assert.equal(success.status, 0);
    assert.equal(success.stderr, '');
    assert.deepEqual(JSON.parse(success.stdout), { rows: [{ id: 'a', count: 2 }, { id: 'b', count: 3 }] });
    assert.deepEqual(readdirSync(cwd), []);

    const failure = run('invalid');
    assert.equal(failure.status, 2);
    assert.equal(failure.stdout, '');
    assert.deepEqual(JSON.parse(failure.stderr), { error: 'invalid-mode', recovery: 'none' });
    assert.deepEqual(readdirSync(cwd), []);

    const interrupted = run('interrupt');
    const partialArtifact = 'toy-export.partial.ndjson';
    assert.equal(interrupted.status, 3);
    assert.equal(interrupted.stdout, '');
    assert.deepEqual(JSON.parse(interrupted.stderr), { error: 'interrupted', recovery: 'quarantine', partialArtifact });
    assert.deepEqual(readdirSync(cwd), [partialArtifact]);
    assert.equal(readFileSync(join(cwd, partialArtifact), 'utf8'), '{"id":"a","count":2}\n');
    const retry = run('complete');
    assert.equal(retry.status, 4);
    assert.equal(retry.stdout, '');
    assert.deepEqual(JSON.parse(retry.stderr), { error: 'staging-error', recovery: 'inspect-staging', partialArtifact });
    assert.equal(readFileSync(join(cwd, partialArtifact), 'utf8'), '{"id":"a","count":2}\n');
    // A recovery operator must first quarantine/remove the partial, not read it as a result.
    rmSync(join(cwd, partialArtifact));
    assert.equal(run('complete').status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('fault receipt: caught, missed (denominator and constant count), equivalent, invalid and inapplicable', () => {
  const fixture = [2, 4, 6];
  const baseline = (xs) => ({ count: xs.length, mean: xs.reduce((a, b) => a + b, 0) / xs.length });
  const weakAssertion = (row) => row.mean > 0 && row.count > 0;
  const observed = baseline(fixture);
  assert.deepEqual(observed, { count: 3, mean: 4 });
  const variants = [
    ['sign', true, (row) => ({ ...row, mean: -row.mean })],
    ['denominator', true, (row) => ({ ...row, mean: 12 / 2 })],
    ['constant-count', true, (row) => ({ ...row, count: 1 })],
    ['equivalent', true, (row) => ({ ...row })],
    ['setup-failed', true, () => { throw new RangeError('fixture rejected'); }],
    ['empty-input-branch', fixture.length === 0, () => assert.fail('unreachable variant executed')],
  ];
  const receipt = Object.fromEntries(variants.map(([id, applicable, mutate]) => {
    let changed;
    if (applicable) {
      try { changed = mutate(observed); } catch (error) {
        assert.equal(id, 'setup-failed');
        assert.ok(error instanceof RangeError);
        assert.equal(error.message, 'fixture rejected');
      }
    }
    const status = classifyFault({
      baselinePass: weakAssertion(observed), applicable, completed: changed !== undefined,
      sameBehavior: changed?.mean === observed.mean && changed?.count === observed.count,
      assertionsPass: changed !== undefined && weakAssertion(changed),
    });
    return [id, status];
  }));
  assert.deepEqual(receipt, {
    sign: 'caught', denominator: 'missed', 'constant-count': 'missed', equivalent: 'equivalent',
    'setup-failed': 'invalid', 'empty-input-branch': 'inapplicable',
  });
  assert.equal(classifyFault({ baselinePass: false, applicable: true, completed: true, assertionsPass: false }), 'invalid');
});

test('intermittent receipt: retain prior, ordered fail/retry pass and isolated pass; no timing claim', () => {
  const replay = (revision, mode, fixture) => {
    let extra = 0;
    return fixture.flatMap((action) => {
      if (action === 'prime') {
        extra = revision === 'current' ? 4 : 1;
        return [];
      }
      const ticks = 3 + extra; // Deterministic model counter, not observed elapsed time.
      extra = 0;
      return [{ revision, mode, fixture, action, ticks, jitterBudget: 1, status: ticks > 4 ? 'fail' : 'pass' }];
    });
  };
  const ordered = ['prime', 'target', 'target-retry'];
  const isolated = ['target'];
  const result = regressionReceipt(replay('prior', 'ordered', ordered), [
    ...replay('current', 'ordered', ordered), ...replay('current', 'isolated', isolated),
  ]);
  assert.deepEqual(result.prior.map(({ status, ticks }) => [status, ticks]), [['pass', 4], ['pass', 3]]);
  assert.deepEqual(result.attempts.map(({ mode, action, status, ticks, fixture, jitterBudget }) =>
    [mode, action, status, ticks, fixture, jitterBudget]), [
    ['ordered', 'target', 'fail', 7, ordered, 1], ['ordered', 'target-retry', 'pass', 3, ordered, 1],
    ['isolated', 'target', 'pass', 3, isolated, 1],
  ]);
  assert.equal(result.verdict, 'unstable');
  assert.equal(result.orderContrast, true);
  assert.equal(result.attribution, 'unconfirmed');
});

test('configuration receipt: precedence by presence; undeclared ambient input is flagged and never used', () => {
  const base = { cli: { label: '' }, file: { label: 'file-toy' }, environment: { TOY_LABEL: 'env-toy' }, ambient: { TOY_LABEL: 'leak-toy' } };
  assert.deepEqual(resolveToyConfig(base), { effective: { value: '', layer: 'cli' }, ambientOverrides: ['TOY_LABEL'] });
  assert.deepEqual(resolveToyConfig({ ...base, cli: {} }), {
    effective: { value: 'file-toy', layer: 'file' }, ambientOverrides: ['TOY_LABEL'],
  });
  assert.deepEqual(resolveToyConfig({ ...base, cli: {}, file: {} }), {
    effective: { value: 'env-toy', layer: 'environment' }, ambientOverrides: ['TOY_LABEL'],
  });
  assert.deepEqual(resolveToyConfig({ ...base, cli: {}, file: {}, environment: {} }), {
    effective: null, ambientOverrides: ['TOY_LABEL'],
  });
  assert.deepEqual(resolveToyConfig({ ...base, ambient: { TOY_LABEL: 'env-toy' } }).ambientOverrides, []);
});
