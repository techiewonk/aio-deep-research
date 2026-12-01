import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkComputeCostCrossoverFixture as check } from '../../../skills/research-software-selection/scripts/check-compute-cost-crossover-fixture.mjs';

const asset = new URL('../../../skills/research-software-selection/assets/compute-cost-crossover-fixture.md', import.meta.url);
const pinned = [
  'f7a254f511ca653ccb5e3c130de861d4a68635f73b372e76f65d23f01c87728d',
  'bcb2a32450ecdf5fb9b8279749f37bf92b18427ae1b01b8f35f8d2ac02b9d54b',
];

function records() {
  const source = readFileSync(asset, 'utf8');
  const rows = [...source.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```\r?$/gm)].map(([, row]) => row);
  assert.equal(rows.length, pinned.length);
  assert.ok(rows.every(row => Buffer.byteLength(row, 'utf8') <= 1024));
  assert.deepEqual(rows.map(row => createHash('sha256').update(row, 'utf8').digest('hex')), pinned);
  return rows.map(row => JSON.parse(row));
}

test('original acceptance: monthly costs reverse at two workloads and a below-floor option is excluded', () => {
  const [priced] = records();
  const result = check(priced);
  assert.equal(result.qualityFloorPct, 95);
  assert.equal(result.breakEvenJobsPerMonth, 1000);
  assert.deepEqual(result.pricing, priced.pricing);
  assert.deepEqual(result.workloads.map(row => [row.jobsPerMonth, row.modeledUsdCentsPerMonth, row.rawCheapest]), [
    [500, { local: 13000, hosted: 8000 }, 'hosted'],
    [2000, { local: 16000, hosted: 26000 }, 'local'],
  ]);
  assert.deepEqual(result.workloads.map(row => row.qualityGate), [
    { local: 'pass', hosted: 'pass' }, { local: 'veto', hosted: 'pass' },
  ]);
  assert.notEqual(result.workloads[1].cheapestAmongQualityPasses, 'local');
});

test('consolidated acceptance: only the above-floor or at-floor options can win despite the raw cost reversal', () => {
  const [priced] = records();
  const { workloads: [low, high] } = check(priced);
  assert.equal(low.rawCheapest, 'hosted');
  assert.equal(low.qualityGate.local, 'pass');
  assert.equal(low.cheapestAmongQualityPasses, 'hosted');
  assert.equal(high.rawCheapest, 'local');
  assert.deepEqual(high.accuracyPct, { local: 94, hosted: 95 });
  assert.equal(high.qualityGate[high.rawCheapest], 'veto');
  assert.equal(high.qualityGate.hosted, 'pass');
  assert.equal(high.cheapestAmongQualityPasses, 'hosted');
});

test('unknown fixed charge withholds the raw comparison and tie point without erasing quality evidence', () => {
  const [, unpriced] = records();
  const result = check(unpriced);
  assert.equal(result.pricing.local.fixedUsdCentsPerMonth, null);
  assert.equal(result.breakEvenJobsPerMonth, null);
  assert.deepEqual(result.workloads.map(row => [row.modeledUsdCentsPerMonth, row.rawCheapest, row.cheapestAmongQualityPasses]), [
    [{ local: null, hosted: 8000 }, null, null],
    [{ local: null, hosted: 26000 }, null, 'hosted'],
  ]);
  assert.deepEqual(result.workloads.map(row => row.qualityGate), [
    { local: 'pass', hosted: 'pass' }, { local: 'veto', hosted: 'pass' },
  ]);
});

test('unknown rate is distinct from a free rate; unknown accuracy cannot qualify', () => {
  const [priced] = records();
  priced.pricing.hosted.variableUsdCentsPerJob = null;
  priced.workloads[1].accuracyPct.hosted = null;
  const { workloads: [low, high] } = check(priced);
  assert.equal(low.modeledUsdCentsPerMonth.hosted, null);
  assert.equal(low.cheapestAmongQualityPasses, null);
  assert.equal(high.qualityGate.hosted, 'unknown');
  assert.equal(high.cheapestAmongQualityPasses, null);

  priced.pricing.hosted.variableUsdCentsPerJob = 0;
  const [freeVariableLow] = check(priced).workloads;
  assert.equal(freeVariableLow.modeledUsdCentsPerMonth.hosted, 2000);
  assert.equal(freeVariableLow.cheapestAmongQualityPasses, 'hosted');
});

test('rejects mismatched units, unbounded inputs and per-workload floor overrides', () => {
  for (const mutate of [
    record => { record.pricing.local = { fixedUsdCentsPerMonth: 12000, variableUsdPerJob: 2 }; },
    record => { record.workloads[1].jobsPerMonth = 1_000_001; },
    record => { record.workloads[1].jobsPerMonth = 500; },
    record => { record.workloads[1].qualityFloorPct = 94; },
    record => { record.workloads[0].accuracyPct.local = 0.95; },
  ]) {
    const [priced] = records();
    mutate(priced);
    assert.throws(() => check(priced), TypeError);
  }
});
