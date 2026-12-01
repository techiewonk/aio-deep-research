import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAssumptionCounterexampleTrace } from '../../../skills/research-formal-evaluation/scripts/check-assumption-counterexample-trace.mjs';

const trace = checkAssumptionCounterexampleTrace();

test('pinned domain yields the same admitted counterexample at premise, intermediate and final', () => {
  assert.deepEqual(trace.fixture, {
    id: 'doubling-bound/v1', domain: [-2, -1, 0, 1, 2], assumedInputs: [0, 1, 2],
  });
  assert.deepEqual(trace.rows, [
    { x: -2, A: false, I: false, F: false, U: true },
    { x: -1, A: false, I: false, F: true, U: true },
    { x: 0, A: true, I: true, F: true, U: true },
    { x: 1, A: true, I: true, F: true, U: true },
    { x: 2, A: true, I: true, F: true, U: true },
  ]);
  assert.deepEqual(trace.witness, { x: -2, A: false, I: false, F: false, U: true });
  assert.deepEqual(trace.premise, {
    id: 'A', claim: 'Every input in D is nonnegative.', before: 'assumed', after: 'failed', failures: [-2, -1],
  });
});

test('failed premise reopens the intermediate and final with their distinct evidence needs', () => {
  assert.deepEqual(trace.claims.map(({ id, dependsOn, before, after }) => ({
    id, dependsOn, before, status: after.status, reopenedBy: after.reopenedBy,
    failures: after.failures, evidenceNeeded: after.evidenceNeeded,
  })), [
    {
      id: 'I', dependsOn: ['A'],
      before: { claim: '2x >= x for every x in D.', status: 'provisional', confidence: 'Only assumed inputs checked.' },
      status: 'reopened', reopenedBy: ['A'], failures: [-2, -1],
      evidenceNeeded: ['Verify the nonnegative-input guarantee or derive a replacement bound over every admitted input.'],
    },
    {
      id: 'F', dependsOn: ['I'],
      before: { claim: '2x + 1 >= x for every x in D.', status: 'provisional', confidence: 'Only assumed inputs checked.' },
      status: 'reopened', reopenedBy: ['I'], failures: [-2],
      evidenceNeeded: ['Verify the revised intermediate bound covers every admitted input and recheck the final inequality, including negative inputs.'],
    },
  ]);
});

test('qualifications retain the premise guard and record reasons tied to the intermediate and final', () => {
  assert.deepEqual(trace.claims.map(({ after }) => after.qualified), [
    {
      claim: 'For x in D with x >= 0, 2x >= x.', inputs: [0, 1, 2], status: 'checked-on-guarded-inputs',
      confidence: '2x - x = x, which is nonnegative under A; an admitted x = -2 invalidates the unguarded step.',
    },
    {
      claim: 'For x in D with x >= 0, 2x + 1 >= x.', inputs: [0, 1, 2], status: 'checked-on-guarded-inputs',
      confidence: 'Adding 1 to the guarded lower bound preserves it; at x = -2 the offset is too small to restore the unguarded bound.',
    },
  ]);
});

test('independent branch has identical claim, status, confidence and evidence needs before and after', () => {
  assert.deepEqual(trace.unrelated.before, {
    id: 'U', dependsOn: [], claim: 'x^2 >= 0 for every x in D.', status: 'supported',
    confidence: 'A square is nonnegative without the sign premise.', evidenceNeeded: [],
  });
  assert.deepEqual(trace.unrelated.after, trace.unrelated.before);
});
