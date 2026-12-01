import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditSpecificationSearch, cohortSelectionReceipt, replayToyNull,
} from '../../../skills/research-sensitivity-analysis/scripts/check-specification-and-cohort-sensitivity.mjs';

const plan = {
  estimand: 'candidate minus reference in items per window',
  source: 'fixture:sorting-plan@1', primaryId: '000',
  choices: [
    { name: 'window', options: ['all', 'late'] },
    { name: 'unit', options: ['cart', 'batch'] },
    { name: 'summary', options: ['raw', 'calibrated'] },
  ],
  exclusions: ['011', '111'].map(id => ({ id, reason: 'no batch calibration' })),
};
const run = (id, estimate) => ({ id, estimate, status: 'completed', estimand: plan.estimand, source: `fixture:sorting-runs@1#${id}` });
const runs = [run('000', 0), run('001', -2), run('100', 5), run('110', 1)];
const draft = [{ id: '100', role: 'confirmatory', source: 'fixture:sorting-draft@1#selected' }];

test('specification audit enumerates choices and retains the registered null despite omissions', () => {
  const receipt = auditSpecificationSearch(plan, runs, draft);
  assert.deepEqual(receipt.plan.filter(row => row.admissible).map(row => row.id), ['000', '001', '010', '100', '101', '110']);
  assert.deepEqual(receipt.plan.filter(row => !row.admissible).map(row => [row.id, row.reason]), [
    ['011', 'no batch calibration'], ['111', 'no batch calibration'],
  ]);
  assert.deepEqual(receipt.plan.find(row => row.id === '101').choices, { window: 'late', unit: 'cart', summary: 'calibrated' });
  assert.equal(receipt.eligibleCount, 6);
  assert.equal(receipt.recordedCount, 4);
  assert.deepEqual(receipt.omissions, ['010', '101']);
  assert.deepEqual(receipt.failed, []);
  assert.equal(receipt.verdict, 'withheld');
  assert.equal(receipt.primary.id, '000');
  assert.equal(receipt.primary.run.estimate, 0);
  assert.equal(receipt.primary.outcome, 'null');
  assert.throws(() => auditSpecificationSearch(plan, [...runs, run('011', 0)], draft), /outside eligibility/);

  const completeRuns = [...runs, run('010', 1), run('101', -1)];
  const corrected = [{ id: '000', role: 'confirmatory', source: 'fixture:sorting-draft@2#primary' },
    { id: '100', role: 'exploratory', source: 'fixture:sorting-draft@2#exploration' }];
  assert.equal(auditSpecificationSearch(plan, completeRuns, corrected).verdict, 'complete-ledger-only');
  const failed = auditSpecificationSearch(plan, [...completeRuns.slice(0, -1),
    { ...run('101', null), status: 'failed', reason: 'calibration file missing' }], corrected);
  assert.deepEqual(failed.omissions, []);
  assert.deepEqual(failed.failed, ['101']);
  assert.equal(failed.verdict, 'withheld');
});

test('shared fixture reuses the reporting audit for a dropped null and promoted post-hoc result', () => {
  assert.deepEqual(auditSpecificationSearch(plan, runs, draft).reporting, {
    flags: [
      { id: '000', issue: 'omitted-registered-result', outcome: 'null', planSource: 'fixture:sorting-plan@1#000', resultSource: 'fixture:sorting-runs@1#000' },
      { id: '100', issue: 'role-mismatch', expectedRole: 'exploratory', outcome: 'positive', planSource: 'fixture:sorting-plan@1#100', resultSource: 'fixture:sorting-runs@1#100', draftSource: 'fixture:sorting-draft@1#selected' },
    ],
    exploration: [],
  });
});

test('fixed-seed modeled null replay counts primary and selected false positives separately', () => {
  const branchLog = [
    { branch: 'below-alpha', select: 'primary' },
    { branch: 'borderline', select: 'alternative' },
    { branch: 'outside-window', select: 'primary' },
  ];
  const setup = { seed: 1, trials: 7, branchLog };
  assert.deepEqual(replayToyNull(setup), {
    status: 'modeled-replay', seed: 1, trials: 7,
    visits: { 'below-alpha': 2, borderline: 5, 'outside-window': 0 },
    counts: { primaryFalsePositives: 2, selectedFalsePositives: 3 },
  });
  for (const missing of ['borderline', 'outside-window']) {
    assert.deepEqual(replayToyNull({ ...setup, branchLog: branchLog.filter(row => row.branch !== missing) }), {
      status: 'withheld', unrecorded: [missing], counts: null,
    });
  }
});

test('frozen comparator roster and anomaly exclusions survive a proxy cutoff reversal', () => {
  const roster = [
    { id: 'a', arm: 'candidate', kind: 'compact', eligible: true },
    { id: 'b', arm: 'candidate', kind: 'wide', eligible: true },
    { id: 'c', arm: 'candidate', kind: 'wide', eligible: true },
    { id: 'd', arm: 'comparator', kind: 'compact', eligible: true },
    { id: 'e', arm: 'comparator', kind: 'wide', eligible: true },
    { id: 'z', arm: 'comparator', kind: 'wide', eligible: false, reason: 'different observation window' },
  ];
  const design = { source: 'fixture:cohort-design@1', roster, cutoffs: [3, 8], proxyLimitation: 'Slot count approximates capacity but ignores slot size.' };
  const measurements = [
    ['a', 3, 8], ['b', 8, 2], ['c', 9, 100, 'duplicated tally'], ['d', 3, 3], ['e', 8, 6], ['z', 9, 0],
  ].map(([id, proxy, outcome, anomaly = null]) => ({ id, proxy, outcome, anomaly, eligible: true }));
  const receipt = cohortSelectionReceipt({ design, measurements });
  assert.equal(receipt.proxyLimitation, design.proxyLimitation);
  assert.deepEqual(receipt.ineligible, [{ id: 'z', reason: 'different observation window' }]);
  assert.deepEqual(receipt.anomalies, [{ id: 'c', reason: 'duplicated tally' }]);
  assert.deepEqual(receipt.beforeAnomalyExclusions, {
    candidate: { ids: ['a', 'b', 'c'], count: 3, byKind: { compact: 1, wide: 2 } },
    comparator: { ids: ['d', 'e'], count: 2, byKind: { compact: 1, wide: 1 } },
  });
  assert.deepEqual(receipt.afterAnomalyExclusions, {
    candidate: { ids: ['a', 'b'], count: 2, byKind: { compact: 1, wide: 1 } },
    comparator: receipt.beforeAnomalyExclusions.comparator,
  });
  assert.deepEqual(receipt.sensitivity.map(row => [row.cutoff, row.belowCutoff, row.contrast, row.direction]), [
    [3, [], 0.5, 'positive'], [8, ['a', 'd'], -4, 'negative'],
  ]);
  assert.deepEqual(receipt.sensitivity[1].composition.comparator.ids, ['e']);
  assert.equal(receipt.gate, 'blocked-direction-change');
  assert.equal(receipt.comparison, 'descriptive-only');
  assert.equal(cohortSelectionReceipt({ design: { ...design, cutoffs: [3, 9] }, measurements }).gate, 'blocked-incomplete');
});
