import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkCostCappedPilotChoice as check } from '../../../skills/research-study-design/scripts/check-cost-capped-pilot-choice.mjs';

const asset = readFileSync(new URL('../../../skills/research-study-design/assets/cost-capped-pilot-choice.md', import.meta.url));
const assetPin = '2432b57e05501ce0ef5b38e68c8d18e86269434d59de5e8f2dd6c4d6dbe3a72b';
const variant = (from, to) => {
  const text = asset.toString('utf8');
  assert.equal(text.split(from).length, 2);
  return Buffer.from(text.replace(from, to));
};
const changeAttempts = () => variant('"attemptsPerDesk": 2', '"attemptsPerDesk": null');
const uncappedAttemptsPin = 'ff25d15dbc86a9d7fc57794c63d6b16ec46b37d80c930526ff9f1272085c3571';
const run = ledger => {
  const result = check(asset, assetPin, ledger);
  assert.equal(result.runAuthorized, false);
  assert.equal(result.sha256, assetPin);
  return result;
};
const iterate = [['c1', true, false], ['c2', true, true], ['r1', true, true], ['r2', true, true]];

test('original: binds both synthetic alternatives to independent desks and maximum exposure, attempt and spend', () => {
  const result = run();
  assert.deepEqual(result.comparisons, [
    { id: 'repeat-two', independentDesks: { control: 1, reminder: 1 },
      worstCase: { attempts: 8, exposures: 8, credits: 8 }, reasons: ['insufficient-independent-desks'] },
    { id: 'four-desks', independentDesks: { control: 2, reminder: 2 },
      worstCase: { attempts: 8, exposures: 4, credits: 16 }, reasons: [] },
  ]);
  assert.equal(result.selected, 'four-desks');
  assert.equal(result.checkpoint, null);
  const atCap = iterate.flatMap(row => [[row[0], false, null], row]);
  assert.deepEqual(run(atCap).checkpoint, {
    decision: 'iterate-on-paper', difference: 1, used: { attempts: 8, exposures: 4, credits: 16 },
  });
  const noCap = check(changeAttempts(), uncappedAttemptsPin, iterate);
  assert.equal(noCap.selected, null);
  assert.deepEqual(noCap.comparisons[1].reasons, ['uncapped']);
  assert.equal(noCap.checkpoint.decision, 'stop-no-eligible-plan');
  assert.equal(noCap.runAuthorized, false);
});

test('consolidated: rejects inadequate and overrun designs rather than falling back to the cheaper plan', () => {
  const original = run();
  assert.equal(original.selected, 'four-desks');
  assert.ok(original.comparisons[0].worstCase.credits < original.comparisons[1].worstCase.credits);
  assert.deepEqual(original.comparisons[0].reasons, ['insufficient-independent-desks']);
  const missingExposureLimit = variant('"exposuresPerDesk": 1', '"exposuresPerDesk": null');
  const uncapped = check(missingExposureLimit, 'a0ab7f02deafb646975bebc2e9d5b2bc3399c60ad982cd1028b8b266ba05a53a');
  assert.equal(uncapped.selected, null);
  assert.deepEqual(uncapped.comparisons[1].reasons, ['uncapped']);
  const reducedCeilings = variant('"attempts": 8, "exposures": 8, "credits": 16', '"attempts": 7, "exposures": 3, "credits": 15');
  const overrun = check(reducedCeilings, 'ca02e09041b91ed110c1a49ffb9f74a6c028b4a3a135359129801f8aa2f6c055');
  assert.equal(overrun.selected, null);
  assert.deepEqual(overrun.comparisons[1].reasons, ['attempts-overrun', 'exposures-overrun', 'credits-overrun']);
  assert.equal(overrun.runAuthorized, false);
});

test('consolidated: the selected option has explicit iterate and stop decisions', () => {
  for (const [ledger, decision, difference] of [
    [iterate, 'iterate-on-paper', 1],
    [[iterate[0], ['c2', true, false], ...iterate.slice(2)], 'stop-signal-review', 2],
    [[...iterate.slice(0, 3), ['r2', true, false]], 'stop-no-signal', 0],
    [[...iterate.slice(0, 3), ['r2', true, null]], 'stop-inconclusive', undefined],
  ]) {
    const result = run(ledger);
    assert.equal(result.selected, 'four-desks');
    assert.equal(result.checkpoint.decision, decision);
    assert.equal(result.checkpoint.difference, difference);
  }
  const afterCap = [...iterate.flatMap(row => [[row[0], false, null], row]), ['r1', true, true]];
  assert.deepEqual(run(afterCap).checkpoint, {
    decision: 'stop-deviation', firstViolationAtAttempt: 9,
    usedThroughViolation: { attempts: 9, exposures: 5, credits: 18 },
  });
  assert.equal(run([['r1', true, null], ['r1', true, true]]).checkpoint.decision, 'stop-deviation');
  assert.equal(run(Array.from({ length: 3 }, () => ['r1', false, null])).checkpoint.decision, 'stop-deviation');
});

test('proof fails closed on stale bytes, oversized inputs and a desk assigned to both arms', () => {
  assert.throws(() => check(changeAttempts(), assetPin), /SHA-256 mismatch/);
  assert.throws(() => check(Buffer.alloc(8193), assetPin), /8 KiB/);
  assert.throws(() => run(new Array(65)), /oversized/);
  const duplicate = variant('["r1", "r2"]', '["r1", "c1"]');
  assert.throws(() => check(duplicate, '7805c5b73977ed1ff0d8e3c9ce296da4d3a9822117b5df0e90d2c6f9a3db8904'), /only once/);
});
