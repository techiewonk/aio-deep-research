import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkedDerivation, firstOrderRecord, proofContinuation, toyReceiptTriage,
} from '../../../skills/research-formal-evaluation/scripts/check-proof-continuation-and-receipt-triage.mjs';

test('F-3af19ca6da0f55ca 56177aaeeac5f598a: retain abandoned work and checked lemma; hand off locally', () => {
  const record = proofContinuation();
  assert.deepEqual(record.domain, [-2, -1, 0, 1, 2]);
  assert.deepEqual(record.attempts.map(attempt => [attempt.id, attempt.disposition, attempt.entries.map(({ id }) => id)]), [
    ['attempt-1', 'abandoned', ['old-guard', 'old-bound']], ['attempt-2', 'resumed', ['square', 'note']],
  ]);
  assert.deepEqual(record.checks.square, { status: 'checked-on-D', rows: record.domain.map(x => [x, true]) });
  assert.equal(record.audit[0].status, 'checked-on-D');
  assert.deepEqual(record.handoff, {
    open: ['repair-guard', 'repair-bound'], smallest: 'repair-guard',
    next: 'On paper, find and justify a replacement for the sign premise; then revisit the adjusted bound.', externalActions: [],
  });
});

test('F-3af19ca6da0f55ca bfe1c16d6364dd00: preserve attempts and reject both inadmissible premises', () => {
  const before = proofContinuation();
  const snapshot = structuredClone(before.attempts);
  assert.throws(() => before.attempts[0].entries.push({}), TypeError);
  assert.throws(() => { before.attempts[1].entries[1].state = 'checked-on-D'; }, TypeError);
  assert.deepEqual(proofContinuation().attempts, snapshot);
  assert.deepEqual(before.checks['old-guard'], { status: 'superseded', failures: [-2, -1] });
  assert.deepEqual(before.checks.note, { status: 'unaudited' });
  assert.deepEqual(before.audit.slice(1).map(({ id, status, candidates, unmet, usable }) => ({ id, status, candidates, unmet, usable })), [
    { id: 'repair-guard', status: 'open', candidates: ['old-guard'], unmet: [], usable: [] },
    { id: 'repair-bound', status: 'open', candidates: ['note'], unmet: ['repair-guard'], usable: [] },
  ]);
  assert.equal(before.handoff.smallest, 'repair-guard');
});

function assertGradient(record) {
  assert.deepEqual(record.conflicts, ['w']);
  assert.equal(record.stableDefinitions.w, 'parameter');
  assert.equal(record.stableDefinitions.r, 'residual xw − y');
  assert.deepEqual(record.gradientChecks.map(({ seeded }) => seeded), [2, -18, -4]);
  assert.deepEqual(record.gradientChecks.map(({ corrected }) => corrected), [-2, 18, 4]);
  for (const check of record.gradientChecks) {
    assert.ok(Math.abs(check.corrected - check.finiteDifference) < record.tolerance);
    assert.equal(check.correctedMatches, true);
    assert.equal(check.seededMatches, false);
  }
  assert.equal(record.evidence, 'numerical consistency check, not proof');
}

test('F-3af19ca6da0f55ca 374c36ee81dd4775: flag missing time via units, check zero acceleration and gradient', () => {
  const { motion, leastSquares } = checkedDerivation();
  assert.ok(motion.steps.some(step => step.includes('v(t) − v0 = at')));
  assert.deepEqual(motion.discarded, { sum: 'v0 + a', termDimension: [1, -2], compatible: false });
  assert.deepEqual(motion.corrected, { sum: 'v0 + at', termDimension: [1, -1], compatible: true });
  assert.deepEqual(motion.zeroAcceleration, {
    limit: 'lim(a → 0) v(t) = v0 for fixed finite t',
    justification: 'The only a-dependent term, at, tends to zero.',
    expected: 'v0', v0: 3, t: 4, observed: 3,
  });
  assertGradient(leastSquares);
});

test('F-3af19ca6da0f55ca 4572c86ca921a0bd: identify symbol collision and gradient sign error', () => {
  assertGradient(checkedDerivation().leastSquares);
});

test('F-a12f42e26b03221b d0d1e1e322580893: retain exact quantity and validate the first-order range; check gradient', () => {
  const record = firstOrderRecord();
  assert.equal(record.quantity, 'Q(ε) = (1 + ε)²');
  assert.deepEqual(record.steps.map(({ status, range }) => [status, range]), [
    ['exact', 'all real ε'], ['conditional', '|ε| ≤ 1/10'],
    ['approximate', '|ε| ≤ 1/10'], ['interpretive', '|ε| ≤ 1/10'],
  ]);
  assert.match(record.steps[3].relation, /leading change.*not the exact change/);
  assert.equal(record.denominator, 10_000);
  assert.equal(record.bound, 100);
  assert.deepEqual(record.samples.map(({ k, error, inRange, withinBound }) => [k, error, inRange, withinBound]), [
    [-11, 121, false, false], [-10, 100, true, true], [-5, 25, true, true], [0, 0, true, true],
    [5, 25, true, true], [10, 100, true, true], [11, 121, false, false],
  ]);
  assertGradient(checkedDerivation().leastSquares);
});

const receipt = id => toyReceiptTriage().find(row => row.id === id);

test('F-a12f42e26b03221b 3c6486d19a8cc98d: toy gate separates clean, weaker, admitted and timed-out records', () => {
  const rows = toyReceiptTriage();
  assert.deepEqual(rows.map(({ id, assessment }) => [id, assessment]), [
    ['clean', 'checked-in-local-model'], ['weakened', 'statement-mismatch'], ['transitive', 'prohibited-placeholder'],
    ['timeout', 'unresolved-timeout'], ['placeholder', 'prohibited-placeholder'], ['wrong-arithmetic', 'invalid-local-proof'],
  ]);
  assert.ok(rows.every(({ formalReceipt }) => formalReceipt === null));
  const weakened = receipt('weakened');
  assert.deepEqual(weakened.exported, weakened.intended.and[0]);
  assert.equal(weakened.proofChecks, true);
  assert.equal(weakened.statementMatches, false);
  const timeout = receipt('timeout');
  assert.equal(timeout.statementMatches, null);
  assert.equal(timeout.toyInventory, null);
});

test('F-a12f42e26b03221b 6fb2ec1afb986eebe: toy inventory follows two helper edges despite declared success', () => {
  const clean = receipt('clean');
  assert.deepEqual(clean.exported, { and: [{ eq: [[2, 3], [5]] }, { eq: [[1, 2], [3]] }] });
  assert.deepEqual(clean.toyInventory, []);
  const admitted = receipt('transitive');
  assert.equal(admitted.outcome, 'synthetic-success');
  assert.deepEqual(admitted.exported, clean.exported);
  assert.deepEqual(admitted.placeholderPaths, [['helper', 'inner']]);
  assert.deepEqual(admitted.toyInventory, ['toy.admitted']);
  assert.equal(admitted.proofChecks, false);
  assert.equal(admitted.formalReceipt, null);
});

test('F-a12f42e26b03221b 7ce075c3517ef2fb5: toy proof checks the intended statement and rejects a placeholder', () => {
  const clean = receipt('clean');
  const placeholder = receipt('placeholder');
  assert.equal(clean.statementMatches, true);
  assert.equal(clean.proofChecks, true);
  assert.deepEqual(placeholder.exported, clean.exported);
  assert.equal(placeholder.statementMatches, true);
  assert.equal(placeholder.proofChecks, false);
  assert.deepEqual(placeholder.placeholderPaths, [[]]);
  assert.equal(receipt('wrong-arithmetic').proofChecks, false);
});
