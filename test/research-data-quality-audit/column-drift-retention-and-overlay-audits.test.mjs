import assert from 'node:assert/strict';
import test from 'node:test';
import { auditChannels } from '../../skills/research-data-quality-audit/scripts/check-denominator-and-schema-audits.mjs';
import { auditColumn, compareLayer, rankAccount, retentionMatrix, measureBands, auditControlPoint } from '../../skills/research-data-quality-audit/scripts/check-column-layer-retention-and-grid-controls.mjs';

test('519758b2: pin reference and retest only the repaired finding to closure', () => {
  const policy = { reference: { release: 'classroom-profile-v1', mean: 5 }, allowed: ['lecture', 'lab'], threshold: 2 };
  const before = [{ category: 'typo', quantity: 8 }, { category: 'lecture', quantity: 12 }];
  const after = [{ ...before[0], category: 'lab' }, before[1]];
  assert.deepEqual(auditColumn(policy, before, after), {
    referenceRelease: 'classroom-profile-v1', threshold: 2, initialGap: 5, retestGap: 5,
    findings: { domain: 'closed', drift: 'open' },
  });
  assert.deepEqual(auditColumn(policy, before, []).findings, { domain: 'retest-indeterminate', drift: 'retest-indeterminate' });
  assert.equal(auditColumn(policy, before, [{ category: 'lab', quantity: 7 }]).findings.drift, 'closed');
});

test('2f0bb028: occupied cells on exercise sheets survive JSON round trip; swapped labels do not', () => {
  const expected = { sampleIds: ['sheet-1', 'sheet-2'], featureIds: ['top', 'bottom'], layers: { occupied: [[3, 2], [7, 4]] } };
  const readBack = () => JSON.parse(JSON.stringify(expected));
  assert.deepEqual(compareLayer(expected, readBack()), { status: 'matched' });
  assert.deepEqual(compareLayer(expected, { ...readBack(), sampleIds: ['sheet-2', 'sheet-1'] }), { status: 'failed', reason: 'sampleIds' });
  assert.deepEqual(compareLayer(expected, { ...readBack(), featureIds: ['bottom', 'top'] }), { status: 'failed', reason: 'featureIds' });
  assert.deepEqual(compareLayer(expected, { ...readBack(), layers: { occupied: [[3, 2], [7]] } }), { status: 'failed', reason: 'layer-values', layer: 'occupied' });
});

const schoolChannels = () => [
  { id: 'memo', viewDefinition: 'opened-v1', followUpDaysKey: '14d', mature: true,
    view: { eligible: 9, observed: 7 }, completion: { eligible: 5, observed: 3 }, retention: { eligible: 2, observed: 1 } },
  { id: 'notice', viewDefinition: 'delivered-v2', followUpDaysKey: '14d', mature: false,
    view: { eligible: 8, observed: 6 }, completion: { eligible: 4, observed: 1 }, retention: { eligible: 1, observed: 0 } },
];

test('42a06fda and 43baffbb: preserve stage-specific denominators and leave immature retention unclassified', () => {
  const report = auditChannels(schoolChannels());
  assert.equal(report.pooledLift, 'blocked');
  assert.deepEqual(report.channels.map(({ stages }) => [stages.view.eligible, stages.completion.eligible, stages.retention.eligible]), [[9, 5, 2], [8, 4, 1]]);
  assert.deepEqual(report.channels.map(({ stages }) => [stages.retention.status, stages.retention.rate]), [['verified', 0.5], ['immature', null]]);
});

test('42a06fda: keep within-account locators and suppress zero-median lift', () => {
  assert.deepEqual(rankAccount([{ locator: 'memo#1', views: 2 }, { locator: 'memo#2', views: 4 }, { locator: 'memo#3', views: 6 }]), {
    status: 'ranked', ranks: [{ rank: 1, locator: 'memo#3', lift: 1.5 }, { rank: 2, locator: 'memo#2', lift: 1 }, { rank: 3, locator: 'memo#1', lift: 0.5 }],
  });
  assert.deepEqual(rankAccount([{ locator: 'notice#1', views: 0 }, { locator: 'notice#2', views: 0 }, { locator: 'notice#3', views: 5 }]), { status: 'zero-median', ranks: [] });
});

test('43baffbb: classify only fully observed, due enrollees at the frozen horizon', () => {
  const policy = { definitionVersion: 'classroom-return-v1', asOfDay: 20, horizonDays: 14 };
  const cohorts = [
    { id: 'early', enrollees: [{ enrolledDay: 1, observedThroughDay: 18, retainedAtHorizon: true },
      { enrolledDay: 6, observedThroughDay: 20, retainedAtHorizon: false },
      { enrolledDay: 2, observedThroughDay: 15, retainedAtHorizon: false },
      { enrolledDay: 1, observedThroughDay: 18, retainedAtHorizon: null }] },
    { id: 'late', enrollees: [{ enrolledDay: 10, observedThroughDay: 20, retainedAtHorizon: false }] },
  ];
  assert.deepEqual(retentionMatrix(cohorts, policy), [
    { id: 'early', ...policy, enrolled: 4, eligible: 2, retained: 1, nonretained: 1, unclassified: 2, rate: 0.5 },
    { id: 'late', ...policy, enrolled: 1, eligible: 0, retained: 0, nonretained: 0, unclassified: 1, rate: null },
  ]);
});

test('708ac5af: a blot-like pixel pattern quantifies only usable regions', () => {
  const bitmap = [[12, 12, 2, 22, 22, 2, 255, 200], [2, 2, 2, 2, 2, 2, 2, 2]];
  const regions = [0, 3, 6].map(x => ({ x, y: 0, width: 2, height: 1 }));
  const bg = { x: 0, y: 1, width: 8, height: 1 };
  const report = measureBands(bitmap, regions, bg, 255);
  assert.deepEqual(report, regions.map((roi, i) => ({ roi, background: bg, ceiling: 255, status: i < 2 ? 'usable' : 'saturated', correctedMean: [10, 20, null][i] })));
  assert.equal(report[1].correctedMean / report[0].correctedMean, 2);
});

test('28eee031: block direct overlay and verify one declared nearest-neighbor sample', () => {
  const source = { crs: 'classroom-grid-A', origin: [10, 20], resolution: [2, 2], values: [[9, 12], [17, 21]] };
  const target = { crs: 'classroom-grid-B', origin: [0, 0], resolution: [1, 1], values: [[0, 0], [0, 0]] };
  const recipe = { from: target.crs, to: source.crs, scale: [2, 2], offset: [10, 20], method: 'nearest', selectionReason: 'Preserve discrete classroom tile readings' };
  assert.deepEqual(auditControlPoint(source, target, [1, 0], null), { directOverlay: 'blocked', status: 'no-valid-recipe' });
  assert.deepEqual(auditControlPoint(source, target, [1, 0], recipe), { directOverlay: 'blocked', status: 'sampled', recipe,
    targetWorld: [1.5, 0.5], sourceWorld: [13, 21], sourceIndex: [1, 0], value: 12 });
  assert.equal(auditControlPoint(source, target, [1, 0], { ...recipe, from: source.crs }).status, 'no-valid-recipe');
});
