import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditSolverMapping, checkTrace, renderTrace, runSolver, solverImplementation, traceSort, traceTraversal,
} from '../../../skills/research-algorithm-implementation/scripts/check-bounded-algorithm-derivation-and-replay.mjs';

test('map the seeded solver and report a cycling counterexample as nonconverged', () => {
  assert.deepEqual(auditSolverMapping(), [
    { step: 1, symbol: 'initialize', mapped: true },
    { step: 2, symbol: 'iterate', mapped: true },
    { step: 3, symbol: 'classify', mapped: true },
  ]);
  assert.deepEqual(runSolver(), { status: 'converged', updates: 3, error: 0.125, states: [1, 0.5, 0.25, 0.125] });
  assert.deepEqual(runSolver({ multiplier: -1, budget: 4 }), {
    status: 'nonconverged', updates: 4, error: 1, states: [1, -1, 1, -1, 1],
  });
});

test('report the unimplemented third step and check the worked contraction cost', () => {
  const { initialize, iterate } = solverImplementation;
  assert.deepEqual(auditSolverMapping({ initialize, iterate }).filter(row => !row.mapped), [
    { step: 3, symbol: 'classify', mapped: false },
  ]);
  const seed = 4;
  const tolerance = 0.25;
  // With |a| = 1/2, |x_k| = 4 / 2**k. The first k with error <= 1/4 is 4.
  const requiredUpdates = Math.ceil(Math.log2(Math.abs(seed) / tolerance));
  assert.equal(requiredUpdates, 4);
  for (const multiplier of [0.5, -0.5]) {
    const settings = { seed, multiplier, tolerance };
    const short = runSolver({ ...settings, budget: requiredUpdates - 1 });
    assert.equal(short.status, 'nonconverged');
    assert.equal(short.updates, 3);
    assert.equal(short.error, 0.5);
    const exact = runSolver({ ...settings, budget: requiredUpdates });
    assert.equal(exact.status, 'converged');
    assert.equal(exact.updates, 4);
    assert.equal(exact.error, 0.25);
    assert.deepEqual(exact.states.map(Math.abs), [4, 2, 1, 0.5, 0.25]);
  }
});

test('render each ordered adjacent swap and reject a dropped transition with the same final', () => {
  const held = {
    kind: 'sort', transitions: [
      { step: 0, swap: null, values: [3, 2, 1] },
      { step: 1, swap: [0, 1], values: [2, 3, 1] },
      { step: 2, swap: [1, 2], values: [2, 1, 3] },
      { step: 3, swap: [0, 1], values: [1, 2, 3] },
    ], final: [1, 2, 3],
  };
  const actual = traceSort([3, 2, 1]);
  assert.deepEqual(checkTrace(held, actual), { ok: true });
  assert.equal(renderTrace(actual), [
    '0: start | values=[3,2,1]',
    '1: swap 0,1 | values=[2,3,1]',
    '2: swap 1,2 | values=[2,1,3]',
    '3: swap 0,1 | values=[1,2,3]',
  ].join('\n'));
  const dropped = { ...actual, transitions: actual.transitions.slice(0, -1) };
  assert.deepEqual(dropped.final, held.final);
  assert.deepEqual(checkTrace(held, dropped), { ok: false, reason: 'missing-transition', step: 3 });
});

const heldTraversal = {
  kind: 'traversal', transitions: [
    { step: 0, expanded: null, frontier: ['A'], visited: [] },
    { step: 1, expanded: 'A', frontier: ['B', 'C'], visited: ['A'] },
    { step: 2, expanded: 'B', frontier: ['C', 'D'], visited: ['A', 'B'] },
    { step: 3, expanded: 'C', frontier: ['D'], visited: ['A', 'B', 'C'] },
    { step: 4, expanded: 'D', frontier: [], visited: ['A', 'B', 'C', 'D'] },
  ], final: ['A', 'B', 'C', 'D'],
};
const graph = { A: ['C', 'B'], B: ['D'], C: ['D'], D: [] };

test('replay FIFO traversal with label-ordered tie breaks; reject reordered or missing transitions', () => {
  const actual = traceTraversal(graph);
  assert.deepEqual(checkTrace(heldTraversal, actual), { ok: true });
  assert.equal(renderTrace(actual), [
    '0: start | frontier=[A] | visited=[]',
    '1: expand A | frontier=[B,C] | visited=[A]',
    '2: expand B | frontier=[C,D] | visited=[A,B]',
    '3: expand C | frontier=[D] | visited=[A,B,C]',
    '4: expand D | frontier=[] | visited=[A,B,C,D]',
  ].join('\n'));
  const [initial, first, second, third, last] = actual.transitions;
  const reordered = { ...actual, transitions: [initial, second, first, third, last] };
  const omitted = { ...actual, transitions: [initial, first, third, last] };
  assert.deepEqual(reordered.final, heldTraversal.final);
  assert.deepEqual(omitted.final, heldTraversal.final);
  assert.deepEqual(checkTrace(heldTraversal, reordered), {
    ok: false, reason: 'transition-mismatch', step: 1, expected: heldTraversal.transitions[1], actual: second,
  });
  assert.deepEqual(checkTrace(heldTraversal, omitted), {
    ok: false, reason: 'transition-mismatch', step: 2, expected: heldTraversal.transitions[2], actual: third,
  });
});

test('pinpoint the first corrupted frontier without relying on final output', () => {
  const actual = traceTraversal(graph);
  const changed = { ...actual.transitions[2], frontier: ['D', 'C'] };
  const corrupt = { ...actual, transitions: actual.transitions.map((row, step) => step === 2 ? changed : row) };
  assert.deepEqual(corrupt.final, heldTraversal.final);
  const replay = checkTrace(heldTraversal, corrupt);
  assert.deepEqual(replay, {
    ok: false, reason: 'transition-mismatch', step: 2, expected: heldTraversal.transitions[2], actual: changed,
  });
  assert.deepEqual(replay.expected.frontier, ['C', 'D']);
  assert.deepEqual(replay.actual.frontier, ['D', 'C']);
});
