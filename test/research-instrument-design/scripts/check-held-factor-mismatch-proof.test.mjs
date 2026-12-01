import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  checkHeldFactorMismatch, fixtureRecords, fixtureStructuralGate,
} from '../../../skills/research-instrument-design/scripts/check-held-factor-mismatch-proof.mjs';

const receipt = checkHeldFactorMismatch();
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
const pins = {
  reference: '375bc474e93be3887720724dd1a181b1771203fca28ac1231439e7f73dbde593',
  held: '13a72a0acf074d35fb962e1add6d4749efb4d08b3d4adddad6304fc06a65d869',
};

test('fixture v1: separate bounded splits and exact raw record pins', () => {
  const fixture = fixtureRecords();
  assert.equal(receipt.fixtureVersion, 1);
  assert.deepEqual(Object.keys(fixture), Object.keys(pins));
  const ids = new Set();
  for (const [split, rows] of Object.entries(fixture)) {
    assert.equal(rows.length, 32);
    assert.equal(receipt[split].records, 32);
    assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'), pins[split]);
    assert.equal(receipt[split].rawSha256, pins[split]);
    for (const [i, { id, raw }] of rows.entries()) {
      assert.equal(id, `${split}-${i}`);
      assert.ok(!ids.has(id));
      ids.add(id);
      assert.equal(raw.length, 8);
      assert.ok(raw.every(value => Number.isInteger(value) && value >= 1 && value <= 7));
    }
  }
});

test('original: reverse-keyed two-factor record reports held-out mismatch and withholds score comparisons', () => {
  for (const [split, rows] of Object.entries(fixtureRecords())) {
    assert.deepEqual(receipt[split].reversal, rows.map(({ id, raw }) => ({ id, raw: raw[1], keyed: 8 - raw[1] })));
    assert.deepEqual(receipt[split].reversal.slice(0, 2), [
      { id: `${split}-0`, raw: 1, keyed: 7 }, { id: `${split}-1`, raw: 7, keyed: 1 },
    ]);
  }
  assert.equal(receipt.reference.plannedStructure.passes, true);
  assert.equal(receipt.held.plannedStructure.passes, false);
  const failures = receipt.held.plannedStructure.itemChecks.filter(check => !check.passes);
  assert.deepEqual(failures.map(check => check.item), ['B4']);
  closeTo(failures[0].ownMean, 0.40);
  closeTo(failures[0].otherMean, 0.80);
  closeTo(failures[0].gap, -0.40);
  assert.equal(receipt.held.reliability.high, true);
  assert.deepEqual(receipt.singleTotalInterpretation, { permitted: false, reasons: [
    'held-out-planned-structure-mismatch', 'held-out-single-factor-mismatch',
  ] });
  assert.deepEqual(receipt.retainedComparisons, []);
});

test('consolidated: despite high alpha after reversal, prespecified held-out failures block a single total', () => {
  assert.deepEqual(receipt.rules, { alphaFloor: 0.85, loadingGapFloor: 0.20, tetradTolerance: 0.10 });
  closeTo(receipt.reference.reliability.cronbachAlpha, 0.9142857142857143);
  closeTo(receipt.held.reliability.cronbachAlpha, 0.9187675070028011);
  assert.equal(receipt.held.reliability.high, true);
  assert.equal(receipt.held.reversal[0].keyed, 7);
  assert.equal(receipt.held.reversal[1].keyed, 1);
  closeTo(receipt.held.singleFactor.tetrad, 0.48);
  assert.equal(receipt.held.singleFactor.passes, false);
  assert.equal(receipt.singleTotalInterpretation.permitted, false);
});

test('each held-out structural failure independently blocks, regardless of alpha', () => {
  for (const [planned, single, reasons] of [
    [true, true, []],
    [false, true, ['held-out-planned-structure-mismatch']],
    [true, false, ['held-out-single-factor-mismatch']],
    [false, false, ['held-out-planned-structure-mismatch', 'held-out-single-factor-mismatch']],
  ]) {
    for (const high of [true, false]) {
      assert.deepEqual(fixtureStructuralGate({
        plannedStructure: { passes: planned }, singleFactor: { passes: single }, reliability: { high },
      }), { permitted: reasons.length === 0, reasons });
    }
  }
  assert.equal(fixtureStructuralGate({}).permitted, false);
});
