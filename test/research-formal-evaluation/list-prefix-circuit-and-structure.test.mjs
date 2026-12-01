import assert from 'node:assert/strict';
import test from 'node:test';
import { listLengthReceipt, structuralReceipt } from '../../skills/research-formal-evaluation/scripts/check-list-prefix-and-structure.mjs';
import { cancelAdjacentCX, halfProbabilities } from '../../skills/research-formal-evaluation/scripts/check-bounded-formal-evaluation.mjs';

test('list aggregation: prefix lengths and shortest reachable mutant witness', () => {
  const { alphabet, maxLength, rows, witness } = listLengthReceipt();
  assert.deepEqual(alphabet, ['worksheet', 'quiz']);
  assert.equal(maxLength, 3);
  assert.equal(rows.length, 15);
  assert.equal(new Set(rows.map(row => JSON.stringify(row.input))).size, 15);
  for (const { input, expected, baseline } of rows) {
    assert.ok(input.length <= maxLength && input.every(label => alphabet.includes(label)));
    assert.deepEqual(expected, Array.from({ length: input.length + 1 }, (_, i) => i));
    assert.deepEqual(baseline, expected);
  }
  assert.deepEqual(witness, { input: ['worksheet', 'worksheet'], expected: [0, 1, 2],
    baseline: [0, 1, 2], mutant: [0, 1, 1] });
  assert.ok(rows.includes(witness));
  assert.equal(rows.filter(row => row.input.length < witness.input.length).length, 3);
  for (const row of rows.filter(row => row.input.length < witness.input.length)) {
    assert.deepEqual(row.mutant, row.expected);
  }
});

test('two-qubit teaching fixture: exact support under a rewrite and rejection of a swapped readout', () => {
  const original = ['X1', 'H0', 'CX01', 'CX01'];
  const rewritten = cancelAdjacentCX(original);
  assert.deepEqual(rewritten, ['X1', 'H0']);
  const expected = [0, 1, 0, 1]; // numerators over 2 in q0q1 order (00, 01, 10, 11)
  assert.deepEqual(halfProbabilities(original), expected);
  const after = halfProbabilities(rewritten);
  assert.deepEqual(after, expected);
  const tolerance = 1e-12;
  const compare = (halves, order) => order === 'q0q1' &&
    expected.every((n, i) => Math.abs((halves[i] - n) / 2) <= tolerance);
  assert.equal(compare(halfProbabilities(original), 'q0q1'), true);
  assert.equal(compare(after, 'q0q1'), true);
  const swapped = [0, 2, 1, 3].map(i => after[i]);
  assert.deepEqual(swapped, [0, 0, 1, 1]);
  assert.equal(compare(after, 'q1q0'), false);
  assert.equal(compare(swapped, 'q1q0'), false);
  assert.equal(compare(swapped, 'q0q1'), false);
});

test('three-element mapping: retain verified properties, one-input operation witness and unknowns', () => {
  const receipt = structuralReceipt();
  assert.equal(receipt.pairsChecked, 9);
  assert.equal(receipt.order, 'preserved');
  assert.equal(receipt.maxToNaturalJoin, 'preserved');
  assert.deepEqual(receipt.equality, { status: 'not-reflected', witness: [0, 1], images: [0, 0] });
  assert.equal(receipt.reversalStatus, 'not-preserved');
  assert.deepEqual(receipt.reversal, [
    { input: 0, mappedSourceResult: 1, targetResult: 1 },
    { input: 1, mappedSourceResult: 0, targetResult: 1 },
    { input: 2, mappedSourceResult: 0, targetResult: 0 },
  ]);
  assert.deepEqual(receipt.reversalWitness, receipt.reversal[1]);
  assert.equal(receipt.cyclicSuccessor, 'unknown');
  assert.equal(receipt.equivalence, 'rejected');
  assert.deepEqual(receipt.retained, ['order-preserving', 'max-preserving for natural join']);
});
