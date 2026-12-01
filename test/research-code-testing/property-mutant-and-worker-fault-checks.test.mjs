import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createHash } from 'node:crypto';
import { Script, createContext } from 'node:vm';

// Frozen, finite functional examples: no external input, providers or targets.
const seed = 0x41c0ffee;
function samples(make) {
  let state = seed;
  const pick = (n) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  };
  return Array.from({ length: 32 }, (_, i) => make(pick, i));
}

function receipt(cases, eligible, fails) {
  const executed = [], discarded = [], failures = [];
  for (const [id, value] of cases.entries()) {
    if (!eligible(value)) discarded.push(id);
    else {
      executed.push(id);
      if (fails(value)) failures.push(id);
    }
  }
  return { executed, discarded, failures };
}

function requireExecuted({ executed, discarded }) {
  if (!executed.length) throw new Error(`vacuous: executed=0 discarded=${discarded.length}`);
}

function checkVacuity(t, cases, eligible, fails) {
  const run = receipt(cases, eligible, fails);
  requireExecuted(run);
  assert.equal(run.executed.length + run.discarded.length, 32);
  const none = receipt(cases, () => false, () => assert.fail('discarded case executed'));
  assert.throws(() => requireExecuted(none), { message: 'vacuous: executed=0 discarded=32' });
  t.diagnostic(JSON.stringify({ seed, ...run, vacuous: { executed: 0, discarded: none.discarded.length } }));
  return run;
}

// Greedy shrinking, with explicit checks of the final one-step neighborhood.
function minimize(input, neighbors, fails) {
  assert.ok(fails(input));
  for (let i = 0; i < 32; i++) {
    const next = neighbors(input).find(fails);
    if (next === undefined) return input;
    input = next;
  }
  assert.fail('shrink budget exhausted');
}
const deletions = (xs) => xs.map((_, i) => xs.filter((_, j) => i !== j));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
function* permutations(xs) {
  if (!xs.length) yield [];
  else for (const [i, x] of xs.entries()) {
    for (const rest of permutations(xs.filter((_, j) => j !== i))) yield [x, ...rest];
  }
}

test('F1 vectors: permutation invariant sum and minimized first-item mutant', (t) => {
  const cases = samples((pick) => Array.from({ length: pick(6) }, () => pick(7) - 3));
  assert.deepEqual(cases, samples((pick) => Array.from({ length: pick(6) }, () => pick(7) - 3)));
  const eligible = (xs) => xs.length >= 2;
  const first = (xs) => xs[0] ?? 0;
  const fails = (xs) => xs.some((x) => x !== first(xs));
  const run = checkVacuity(t, cases, eligible, fails);
  assert.ok(run.discarded.length > 0);
  for (const id of run.executed) {
    const xs = cases[id];
    for (const permuted of permutations(xs)) assert.equal(sum(permuted), sum(xs));
  }
  const small = minimize(cases[run.failures[0]], deletions, fails);
  assert.equal(small.length, 2);
  assert.notEqual(first(small), first([...small].reverse()));
  assert.ok(deletions(small).every((x) => !fails(x)));
  t.diagnostic(`vector witness ${JSON.stringify(small)}`);
});

// Restricted serialization: one row, one to three cells, no quote in cell data.
// The oracle is the source array length, independent of serialization or splitting.
const csv = (cells) => cells.map((s) => s.includes(',') ? `"${s}"` : s).join(',');
const parseToyRow = (row) => {
  const cells = [''];
  let quoted = false;
  for (const c of row) {
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) cells.push('');
    else cells[cells.length - 1] += c;
  }
  return cells;
};

test('F1 CSV: valid generated rows and minimized wrong import count', (t) => {
  const alphabet = ['', 'a', 'b,c'];
  const cases = samples((pick) => Array.from({ length: 1 + pick(3) }, () => alphabet[pick(alphabet.length)]));
  const eligible = (cells) => cells.length >= 1;
  const fails = (cells) => eligible(cells) && csv(cells).split(',').length !== cells.length;
  const run = checkVacuity(t, cases, eligible, fails);
  assert.equal(run.executed.length, 32);
  assert.ok(cases.some((cells) => cells.includes('') && cells.includes('b,c')));
  for (const id of run.executed) assert.deepEqual(parseToyRow(csv(cases[id])), cases[id]);
  const small = minimize(cases[run.failures[0]], deletions, fails);
  assert.deepEqual(small, ['b,c']);
  assert.equal(csv(small).split(',').length, 2);
  assert.deepEqual(parseToyRow(csv(small)), small);
  assert.ok(deletions(small).every((x) => !fails(x)));
  t.diagnostic(`CSV witness ${JSON.stringify({ row: csv(small), expected: 1, observed: 2 })}`);
});

test('F1 paired lists: truncation mutant hides mismatch; vacuity is rejected', (t) => {
  const cases = samples((pick) => Array.from({ length: 2 }, () => Array.from({ length: pick(5) }, () => pick(7) - 3)));
  const eligible = ([a, b]) => a.length + b.length > 0;
  const strictCount = (a, b) => a.length === b.length ? a.length : null;
  const truncatingCount = (a, b) => Math.min(a.length, b.length);
  const fails = ([a, b]) => strictCount(a, b) !== truncatingCount(a, b);
  const run = checkVacuity(t, cases, eligible, fails);
  assert.ok(run.executed.some((id) => !fails(cases[id])));
  const neighbors = ([a, b]) => [...deletions(a).map((x) => [x, b]), ...deletions(b).map((y) => [a, y])];
  const small = minimize(cases[run.failures[0]], neighbors, fails);
  assert.equal(small.flat().length, 1);
  assert.equal(strictCount(...small), null);
  assert.equal(truncatingCount(...small), 0);
  assert.ok(neighbors(small).every((x) => !fails(x)));
  t.diagnostic(`pair witness ${JSON.stringify(small)}`);
});

function replayQueue(retryCap, pollCap) {
  if (!Number.isInteger(pollCap) || pollCap < 1 || pollCap > 8) throw new Error('missing or invalid poll cap');
  const source = ['a', 'b', 'c'];
  let retries = 0;
  const output = [], completed = [0], attempts = [];
  const result = (status) => ({ status, output, completed, attempts, concurrency: 'inapplicable: serial fixture' });
  while (output.length < source.length && attempts.length < pollCap) {
    const job = source[output.length];
    const transient = job === 'b' && retries === 0;
    attempts.push([job, transient ? 'transient' : 'ok']);
    if (!transient) output.push(job);
    completed.push(output.length);
    if (transient && retries++ >= retryCap) return result('retry-cap');
  }
  return result(output.length === source.length ? 'completed' : 'poll-cap');
}

test('F1 queue: transient retry, monotonic completions and distinct caps', (t) => {
  const success = replayQueue(1, 4);
  assert.deepEqual(success, {
    status: 'completed', output: ['a', 'b', 'c'], completed: [0, 1, 1, 2, 3],
    attempts: [['a', 'ok'], ['b', 'transient'], ['b', 'ok'], ['c', 'ok']], concurrency: 'inapplicable: serial fixture',
  });
  const retryCap = replayQueue(0, 4);
  assert.equal(retryCap.status, 'retry-cap');
  assert.deepEqual(retryCap.output, ['a']);
  const pollCap = replayQueue(1, 2);
  assert.equal(pollCap.status, 'poll-cap');
  assert.deepEqual(pollCap.output, ['a']);
  for (const { completed } of [success, retryCap, pollCap]) {
    assert.ok(completed.every((n, i) => i === 0 || n === completed[i - 1] || n === completed[i - 1] + 1));
  }
  assert.throws(() => replayQueue(1), { message: 'missing or invalid poll cap' });
  t.diagnostic(JSON.stringify({ success, retryCap, pollCap, missingPollCap: 'rejected' }));
});

test('F2 serial batch worker: missing documented poll cap is a separate rule finding', (t) => {
  const worker = { mode: 'serial', retryCap: 1 };
  assert.throws(() => replayQueue(worker.retryCap, worker.pollCap), { message: 'missing or invalid poll cap' });
  const run = replayQueue(worker.retryCap, 4); // Supply a cap to the replay, not to the worker record.
  assert.equal(run.status, 'completed');
  assert.deepEqual(run.completed, [0, 1, 1, 2, 3]);
  assert.equal(run.attempts.length, 4);
  assert.equal(run.concurrency, 'inapplicable: serial fixture');
  t.diagnostic(JSON.stringify({ documentedPollCap: 'missing', boundedReplayAttempts: run.attempts.length, concurrency: run.concurrency }));
});

function reconcile(rows, expected) {
  for (const [partition, value] of expected) {
    assert.deepEqual(rows.filter((row) => row[0] === partition), [[partition, value]], `partition ${partition}`);
  }
  assert.equal(rows.length, expected.size);
}

test('F2 simulated parallel writer: crash after commit before acknowledgement', (t) => {
  const [[x, y, z]] = samples((pick) => [1 + pick(9), 1 + pick(9), 1 + pick(9)]);
  const jobs = new Map([['a', [x, 1]], ['b', [y, 3]], ['c', [z, 5]]]);
  const expected = new Map([['a', 6], ['b', 7], ['c', 8]]);
  const output = new Map(), acks = new Set(), trace = [], raw = [];
  const live = new Set(['w0', 'w1']);
  const run = (worker, partition, crash = false) => {
    assert.ok(live.has(worker));
    assert.ok(jobs.has(partition) && !acks.has(partition));
    const value = sum(jobs.get(partition));
    raw.push([partition, value]);
    if (!output.has(partition)) output.set(partition, value);
    trace.push([worker, partition, crash ? 'committed-then-stopped' : 'acknowledged']);
    if (crash) live.delete(worker);
    else acks.add(partition);
  };
  // Interleaved logical workers; the killed worker is only simulated.
  run('w0', 'a', true);
  assert.ok(output.has('a') && !acks.has('a'));
  assert.throws(() => run('w0', 'c'), assert.AssertionError);
  run('w1', 'b');
  run('w1', 'a'); // The only retry; redelivery selects the unacknowledged partition.
  run('w1', 'c');
  assert.deepEqual([...acks].sort(), [...expected.keys()]);
  assert.deepEqual(trace.filter(([, partition]) => partition === 'a'), [
    ['w0', 'a', 'committed-then-stopped'], ['w1', 'a', 'acknowledged'],
  ]);
  reconcile([...output], expected);
  assert.throws(() => reconcile(raw, expected), { message: /^partition a/ });
  assert.throws(() => reconcile([...output].filter(([id]) => id !== 'b'), expected), { message: /^partition b/ });
  t.diagnostic(JSON.stringify({ seed, trace, rows: [...output] }));
});

const suite = '[[9,10],[6,10],[8,10]]';
const suiteDigest = 'f7503ff8827dad7bd4e1dc80502cf332c2e56775727d564a3f68469c3a2630de';
function classifySuite(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== suiteDigest) throw new Error('suite digest mismatch');
  return JSON.parse(bytes).map(([n, d]) => {
    const score = 5 * n - 4 * d;
    return score > 0 ? 'accepted' : score < 0 ? 'rejected' : 'ambiguous';
  });
}

test('F2 pinned numerical conformance: byte change rejected and tie reported', (t) => {
  const bytes = Buffer.from(suite, 'utf8');
  const statuses = classifySuite(bytes);
  assert.deepEqual(statuses, ['accepted', 'rejected', 'ambiguous']);
  const changed = Buffer.from(`${suite}\n`, 'utf8');
  assert.deepEqual(JSON.parse(changed), JSON.parse(bytes));
  assert.throws(() => classifySuite(changed), { message: 'suite digest mismatch' });
  assert.throws(() => classifySuite(Buffer.from(suite.replace('9', '7'))), { message: 'suite digest mismatch' });
  t.diagnostic(JSON.stringify({ suiteDigest, statuses, changedBytes: 'rejected' }));
});

// Script grammar rejects a static provider import before evaluation. The VM and
// traps are only fixture instrumentation for hand-authored source, not a sandbox.
function runFixtureCore(source, input) {
  const deny = (name) => () => { throw new Error(`unexpected ${name} access`); };
  const globals = {
    input: Object.freeze([...input]),
    filesystem: Object.freeze({ read: deny('filesystem') }),
    network: Object.freeze({ fetch: deny('network') }),
  };
  const context = createContext(globals, { codeGeneration: { strings: false, wasm: false } });
  return new Script(source).runInContext(context, { timeout: 100 });
}

test('F2 pure core: local adapter substitution and blocked I/O paths', (t) => {
  const frozen = '[0,-1,-2]'; // First three pick(11)-5 draws for the frozen seed.
  const [generated] = samples((pick) => Array.from({ length: 3 }, () => pick(11) - 5));
  assert.equal(JSON.stringify(generated), frozen);
  const adapterA = () => JSON.parse(frozen);
  const adapterB = () => [...new Map([[0, 0], [1, -1], [2, -2]]).values()];
  assert.deepEqual(adapterA(), adapterB());
  const source = 'input.reduce((total, item) => total + item * item, 0)';
  const outputs = [adapterA, adapterB].map((load) => runFixtureCore(source, load()));
  assert.deepEqual(outputs, [5, 5]);
  assert.throws(() => runFixtureCore('filesystem.read()', adapterA()), { message: 'unexpected filesystem access' });
  assert.throws(() => runFixtureCore('network.fetch()', adapterA()), { message: 'unexpected network access' });
  assert.throws(() => runFixtureCore('import fixture from "fixture-provider"; 14', adapterA()), SyntaxError);
  t.diagnostic(JSON.stringify({ seed, outputs, filesystem: 'blocked', network: 'blocked', directProviderImport: 'rejected before evaluation' }));
});
