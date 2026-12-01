import assert from 'node:assert/strict';
import test from 'node:test';
import { replayDecisions, replayNeutralSharing, replaySweep } from '../../../skills/research-experiment-execution/scripts/check-bounded-experiment-decision-ledger.mjs';

const baseline = Object.freeze({ id: 'base', evaluator: 'tray-v1', scope: 'paper-trays', value: 12 });
const plan = (cap, ids, overrides = {}) => ({ baseline, cap, metric: { id: 'marks', direction: 'min' },
  ordinaryCost: 2, reviewAt: cap, minComparable: 2, proposals: ids.map(id => ({ id, cost: 1 })), ...overrides });
const observed = (id, value, overrides = {}) => ({ id, value, evaluator: 'tray-v1', scope: 'paper-trays',
  metric: 'marks', state: 'observed', ...overrides });
const pending = (id, state, extra = {}) => ({ id, evaluator: 'tray-v1', scope: 'paper-trays', metric: 'marks', state, ...extra });
const failed = id => pending(id, 'failed', { error: 'The toy tally was not produced.' });
const mismatch = observed('rose', 1, { evaluator: 'tray-v2' });
const pairPlan = plan(2, ['rose', 'slate', 'jade']);
const pair = [mismatch, failed('slate')];
const extra = observed('jade', 0);
const capReplay = () => replayDecisions(pairPlan, pair);
const checkCap = () => {
  const result = capReplay();
  assert.deepEqual(result.decisions.map(({ status, acceptedId }) => [status, acceptedId]), [
    ['noncomparable', 'base'], ['failed', 'base'],
  ]);
  assert.equal(result.decisions[0].reason, 'evaluator-mismatch');
  assert.deepEqual(result.accepted, { id: 'base', value: 12 });
  assert.deepEqual([result.attempts, result.remaining, result.nextAttempt], [2, 0, 'blocked-at-cap']);
  assert.throws(() => replayDecisions(pairPlan, [...pair, extra]), /cap exceeded/);
};

test('F-2b9c checkpoint original: insist on an explicit pivot or conclusion and rationale after two inconclusive trials', () => {
  const held = [observed('rose', 8), failed('slate')];
  const checkpointPlan = { ...pairPlan, cap: 3 };
  const result = replayDecisions(checkpointPlan, held);
  assert.deepEqual(result.review, { status: 'review-required', record: null });
  assert.deepEqual([result.remaining, result.nextAttempt], [1, 'not-authorized-by-replay']);
  assert.throws(() => replayDecisions(checkpointPlan, held, { decision: 'continue', rationale: 'Try again.' }), /insufficient/);
  assert.throws(() => replayDecisions(checkpointPlan, held, { decision: 'pivot', rationale: '' }), /rationale/);
  assert.throws(() => replayDecisions(checkpointPlan, [...held, extra]), /explicit continue/);
  assert.throws(() => replayDecisions(checkpointPlan, [...held, extra], { decision: 'continue', rationale: 'Try again.' }), /insufficient/);
  for (const decision of ['pivot', 'conclude']) {
    const review = { decision, rationale: 'Only one comparable observation at review.' };
    assert.deepEqual(replayDecisions(checkpointPlan, held, review).review, { status: 'recorded', record: review });
  }
});

test('F-2b9c checkpoint consolidated: mismatch plus error spends cap without baseline replacement', checkCap);

const fivePlan = plan(5, ['amber', 'blue', 'cream', 'dusk', 'elm']);
const five = [observed('amber', 0), observed('blue', -1, { scope: 'other-trays' }), failed('cream'),
  observed('dusk', 5), pending('elm', 'absent')];

test('F-2b9c resume summary original: derive last and best from five pinned attempts and count each disposition', () => {
  const result = replayDecisions(fivePlan, five);
  assert.deepEqual(result.metric, { id: 'marks', direction: 'min' });
  assert.deepEqual(result.best, { id: 'amber', value: 0 });
  assert.deepEqual(result.last, { id: 'dusk', value: 5 });
  assert.deepEqual(result.counts, { kept: 1, rejected: 1, failed: 1, noncomparable: 1, absent: 1, unknown: 0 });
  assert.equal(result.attempts, 5);
});

test('F-2b9c resume summary consolidated: declared max direction reverses ranking and unknown differs from absent', () => {
  const result = replayDecisions({ ...fivePlan, metric: { id: 'marks', direction: 'max' } },
    [...five.slice(0, -1), pending('elm', 'unknown')]);
  assert.deepEqual(result.last, { id: 'dusk', value: 5 });
  assert.deepEqual(result.best, { id: 'dusk', value: 5 });
  assert.deepEqual(result.counts, { kept: 0, rejected: 2, failed: 1, noncomparable: 1, absent: 0, unknown: 1 });
  assert.throws(() => replayDecisions(fivePlan, [{ ...pending('amber', 'unknown'), value: 0 }]), /cannot have a value/);
});

const campaign = plan(2, [], { proposals: [
  { id: 'copy', cost: 1, nearDuplicate: 'base' },
  { id: 'costly', cost: 3, costRationale: 'A wide tray is needed for the held example.' },
  { id: 'small', cost: 1 },
] });

test('F-2b9c admissions original: record cost and unsupported duplication, stop after a costly failure and a result', () => {
  const held = [failed('costly'), observed('small', 4)];
  const result = replayDecisions(campaign, held);
  assert.deepEqual(result.admissions, [
    { id: 'copy', cost: 1, admitted: false, reason: 'unsupported-near-duplicate' },
    { id: 'costly', cost: 3, admitted: true, reason: 'A wide tray is needed for the held example.' },
    { id: 'small', cost: 1, admitted: true, reason: 'within-ordinary-cost' },
  ]);
  assert.deepEqual([result.remaining, result.counts.failed, result.nextAttempt], [0, 1, 'blocked-at-cap']);
  assert.throws(() => replayDecisions(campaign, [...held, observed('copy', 1)]), /cap exceeded/);
  assert.deepEqual(result.exploratory, ['small']);
  assert.deepEqual(result.novelty, { status: 'not-assessed', verifiedClaims: [] });
});

test('F-2b9c admissions consolidated: nonadmission is not an attempted failure; no novelty follows from a toy result', () => {
  assert.throws(() => replayDecisions(campaign, [observed('copy', 0)]), /unadmitted/);
  const result = replayDecisions(campaign, [observed('costly', 0), failed('small')]);
  assert.equal(result.admissions[0].reason, 'unsupported-near-duplicate');
  assert.deepEqual([result.attempts, result.counts.failed, result.exploratory], [2, 1, ['costly']]);
  assert.equal(result.novelty.status, 'not-assessed');
  assert.deepEqual(result.novelty.verifiedClaims, []);
});

const sharing = Object.freeze({ seed: 1, participants: Object.freeze(['oak', 'ash', 'elm']), rounds: 120 });
const neutral = Object.freeze({ shares: Object.freeze([1 / 3, 1 / 3, 1 / 3]), maxDistance: 0.08 });

test('F-2b9c sharing original: reproduce a fixed-seed trace and conserve and distribute the shared pool', () => {
  const first = replayNeutralSharing(sharing, neutral);
  assert.deepEqual(first.trace.slice(0, 2), [
    { round: 1, order: ['ash', 'elm', 'oak'], recipient: 'ash' },
    { round: 2, order: ['oak', 'elm', 'ash'], recipient: 'oak' },
  ]);
  assert.deepEqual(first.trace, replayNeutralSharing(sharing, neutral).trace);
  assert.notDeepEqual(first.trace, replayNeutralSharing({ ...sharing, seed: 2 }, neutral).trace);
  for (const row of first.trace) {
    assert.deepEqual([...row.order].sort(), [...sharing.participants].sort());
    assert.equal(row.recipient, row.order[0]);
  }
  assert.equal(first.counts.reduce((sum, n) => sum + n), 120);
  assert.equal(first.withinReference, true);
});

test('F-2b9c sharing consolidated: independently aggregate the trace and compare to a frozen neutral reference', () => {
  const result = replayNeutralSharing(sharing, neutral);
  assert.deepEqual(result.trace, replayNeutralSharing(sharing, neutral).trace);
  const counts = sharing.participants.map(id => result.trace.filter(r => r.recipient === id).length);
  assert.deepEqual(result.counts, counts);
  assert.deepEqual(result.shares, counts.map(n => n / sharing.rounds));
  const expectedDistance = result.shares.reduce((sum, share) => sum + Math.abs(share - 1 / 3), 0) / 2;
  assert.equal(result.distance, expectedDistance);
  assert.ok(result.distance <= neutral.maxDistance && result.withinReference);
  assert.equal(replayNeutralSharing(sharing, { ...neutral, shares: [1, 0, 0] }).withinReference, false);
});

test('F-58ac evaluator original: a numerically better unapproved revision cannot replace the baseline', () => {
  assert.ok(mismatch.value < baseline.value);
  const result = replayDecisions(pairPlan, [mismatch]);
  assert.deepEqual(result.decisions, [{ id: 'rose', status: 'noncomparable', reason: 'evaluator-mismatch', acceptedId: 'base' }]);
  assert.deepEqual(result.accepted, { id: 'base', value: 12 });
  assert.deepEqual([result.last, result.best], [null, null]);
  assert.equal(replayDecisions(pairPlan, [{ ...mismatch, evaluator: baseline.evaluator }]).accepted.id, 'rose');
});

test('F-58ac evaluator consolidated: count mismatched and failed attempts without admitting a third', checkCap);

const sweep = Object.freeze({ seed: 1, arms: Object.freeze(['amber', 'blue', 'cream', 'dusk', 'elm']),
  cap: 4, maxCost: 6, direction: 'max' });
const amber = { id: 'amber', score: 4, cost: 2 };
const cream = { id: 'cream', score: 99, cost: 7 };
const dusk = { id: 'dusk', score: 9, cost: 6 };
const elm = { id: 'elm', score: 3, cost: 4 };
const sweepRows = [amber, cream, dusk, elm];
const resumePoint = () => JSON.parse(JSON.stringify(replaySweep(sweep, [amber, cream]).checkpoint));
const ids = rows => rows.map(p => p.id);

test('F-58ac resume original: replay trial three, reject a repeated arm and recompute the feasible frontier', () => {
  const prefix = replaySweep(sweep, [amber, cream]);
  assert.deepEqual(prefix.next, { trial: 3, arm: 'dusk' });
  assert.deepEqual(ids(prefix.frontier), ['amber']);
  const held = resumePoint();
  assert.match(held.planSha256, /^[a-f0-9]{64}$/);
  assert.throws(() => replaySweep(sweep, [amber], held), /fresh arm/);
  assert.throws(() => replaySweep({ ...sweep, maxCost: 7 }, [dusk], held), /original sweep plan/);
  const partial = replaySweep(sweep, [dusk], held);
  assert.deepEqual(partial.points[1], { ...cream, feasible: false });
  assert.deepEqual(ids(partial.frontier), ['amber', 'dusk']);
  assert.deepEqual([partial.remaining, partial.next], [1, { trial: 4, arm: 'elm' }]);
  assert.deepEqual(held.observations, [amber, cream]);
});

test('F-58ac resume consolidated: resume at trial three and preserve infeasibility and the best at exhaustion', () => {
  const done = replaySweep(sweep, [dusk, elm], resumePoint());
  assert.deepEqual(done, replaySweep(sweep, sweepRows));
  assert.deepEqual(ids(done.points), ['amber', 'cream', 'dusk', 'elm']);
  assert.equal(new Set(ids(done.points)).size, 4);
  assert.deepEqual(done.points.filter(p => !p.feasible), [{ ...cream, feasible: false }]);
  assert.deepEqual([done.best, done.remaining, done.next, done.stopReason], [
    { ...dusk, feasible: true }, 0, null, 'budget-exhausted',
  ]);
});

test('F-58ac sweep original: exhaust four of five seeded arms, retain one infeasible point, pick the best observed feasible', () => {
  assert.deepEqual(replaySweep(sweep, []).next, { trial: 1, arm: 'amber' });
  const done = replaySweep(sweep, sweepRows);
  assert.deepEqual(done.points.map(p => [p.id, p.feasible]), [
    ['amber', true], ['cream', false], ['dusk', true], ['elm', true],
  ]);
  assert.deepEqual(ids(done.frontier), ['amber', 'dusk']);
  assert.deepEqual(done.best, { ...dusk, feasible: true });
  assert.equal(done.stopReason, 'budget-exhausted');
  assert.throws(() => replaySweep(sweep, [{ id: 'blue', score: 9, cost: 5 }], done.checkpoint), /cap exceeded/);
});

test('F-58ac sweep consolidated: evaluate trial three and exhaust trial four in separate resumptions', () => {
  const start = replaySweep(sweep, [amber, cream]);
  assert.deepEqual(start.next, { trial: 3, arm: 'dusk' });
  const third = replaySweep(sweep, [dusk], start.checkpoint);
  const done = replaySweep(sweep, [elm], third.checkpoint);
  assert.deepEqual(ids(done.points), ['amber', 'cream', 'dusk', 'elm']);
  assert.deepEqual(done.points.filter(p => !p.feasible), [{ ...cream, feasible: false }]);
  assert.deepEqual(done.best, { ...dusk, feasible: true });
  assert.deepEqual([done.remaining, done.next, done.stopReason], [0, null, 'budget-exhausted']);
});

test('F-58ac improvement original: keep a strictly better in-scope value, reject worse, and retain a separate failure', () => {
  const fixed = plan(3, ['rose', 'slate', 'jade', 'amber']);
  const held = [observed('rose', 0), observed('slate', 2), failed('jade')];
  const result = replayDecisions(fixed, held);
  assert.deepEqual(result.decisions.map(row => [row.id, row.status, row.acceptedId]), [
    ['rose', 'kept', 'rose'], ['slate', 'rejected', 'rose'], ['jade', 'failed', 'rose'],
  ]);
  assert.equal(result.decisions[2].reason, 'The toy tally was not produced.');
  assert.deepEqual([result.accepted, result.attempts, result.remaining, result.nextAttempt], [
    { id: 'rose', value: 0 }, 3, 0, 'blocked-at-cap',
  ]);
  assert.throws(() => replayDecisions(fixed, [...held, observed('amber', -1)]), /cap exceeded/);
});

test('F-58ac improvement consolidated: noncomparable improvement and an error still exhaust the budget', checkCap);
