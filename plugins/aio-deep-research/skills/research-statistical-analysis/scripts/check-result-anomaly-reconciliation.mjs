const main = { revision: 'tasks-r4', population: 'all eligible', unit: 'seconds', estimate: 2, interval: [1, 3], n: 200 };
const stratum = { revision: 'tasks-r4', population: 'compact display', unit: 'seconds', estimate: -3, interval: [-7, 1], n: 76 };
const roster = { revision: 'roster-r4', population: 'compact display', n: 80 };
const beforeSensor = { revision: 'length-r1', item: 'block-01', quantity: 'length', unit: 'mm', value: 120 };
const afterSensor = { revision: 'length-r2', item: 'block-01', quantity: 'length', unit: 'cm', value: 12 };

export function anomalyReceipt(crosswalk = null) {
  const matches = crosswalk?.from === beforeSensor.revision && crosswalk.to === afterSensor.revision &&
    crosswalk.item === beforeSensor.item && crosswalk.quantity === beforeSensor.quantity &&
    crosswalk.fromUnit === beforeSensor.unit && crosswalk.toUnit === afterSensor.unit && crosswalk.divisor === 10 &&
    crosswalk.reference === 'length-data-dictionary-r2' && beforeSensor.value === crosswalk.divisor * afterSensor.value;
  return [
    { id: 'sign-reversal', expected: 'positive as in main output', main: structuredClone(main), observed: structuredClone(stratum),
      state: 'open', explanations: ['sampling fluctuation', 'subgroup effect modification', 'subgroup coding error'],
      nextCheck: 'Rebuild compact membership from the frozen roster, align the contrast, then estimate the planned interaction with uncertainty.' },
    { id: 'count-mismatch', expected: { ...roster }, observed: { revision: stratum.revision, n: stratum.n }, delta: stratum.n - roster.n,
      state: 'open', explanations: ['outcome-specific exclusion', 'join dropped roster rows'],
      nextCheck: 'Anti-join stable IDs against roster-r4 and classify the four absent rows using the exclusion ledger.' },
    { id: 'unit-revision', expected: { ...beforeSensor }, observed: { ...afterSensor }, state: matches ? 'reconciled' : 'open',
      canonicalUnit: 'mm', canonicalPair: matches ? [beforeSensor.value, crosswalk.divisor * afterSensor.value] : null,
      reference: matches ? crosswalk.reference : null, nextCheck: matches ? null : 'Verify the same item and quantity against the versioned unit dictionary.' },
    { id: 'residual', expected: { revision: 'expectation-r1', unit: 'mm', value: 0, tolerance: [-2, 2] },
      observed: { revision: 'length-r2', item: 'block-02', unit: 'mm', residual: 9 },
      state: 'open', explanations: ['offset drift', 'misindexed reference block'],
      nextCheck: 'Match block-02 to its reference ID and compare same-unit readings against the calibration reference.' },
  ];
}

export function reconciledAnomalies() {
  return anomalyReceipt({ from: 'length-r1', to: 'length-r2', item: 'block-01', quantity: 'length',
    fromUnit: 'mm', toUnit: 'cm', divisor: 10, reference: 'length-data-dictionary-r2' });
}
