import assert from 'node:assert/strict';
import test from 'node:test';
import { trackReferenceSha256 } from '../../skills/research-data-quality-audit/scripts/check-grid-unit-and-coverage.mjs';
import { auditOffsetSummaries, auditStudyLabels, auditMatrixLabels, auditVersionedScores }
  from '../../skills/research-data-quality-audit/scripts/check-declared-metadata-replay-adapters.mjs';

const fixture = (value) => {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(fixture);
    Object.freeze(value);
  }
  return value;
};

function offsetCard(objectId, binWidth, values) {
  const reference = { axisId: 'paper-axis', binWidth, binCount: values.length };
  return fixture({ reference, counts: { objectId, referenceSha256: trackReferenceSha256(reference), values },
    denominator: { objectId: 'paper-total', value: 4 } });
}

test('S-83f554976a282ff1 original: paper garden summaries report incomparable rows and an uncovered offset', () => {
  const receipt = auditOffsetSummaries(offsetCard('paper-fern', 2, [2, null, 0, 1]), offsetCard('paper-moss', 4, [1, 2]));
  assert.deepEqual(receipt.summaries.map(summary => summary.rows.map(row => row.comparable)),
    [[false, false, false, false], [false, false]]);
  assert.deepEqual(receipt.uncoveredRegions, [{ objectId: 'paper-fern', locator: 'paper-axis:[2,4)' }]);
  assert.deepEqual(receipt.summaries[0].rows.slice(1, 3), [
    { locator: 'paper-axis:[2,4)', fraction: null, coverage: 'absent', comparable: false },
    { locator: 'paper-axis:[4,6)', fraction: 0, coverage: 'observed', comparable: false },
  ]);
});

test('S-83f554976a282ff1 consolidated: isolate bin size and distinguish an absent bin from numeric zero', () => {
  const left = offsetCard('card-a', 5, [0, null]);
  const mixed = auditOffsetSummaries(left, offsetCard('card-b', 10, [0, 2]));
  assert.deepEqual(mixed.issues, ['incompatible-bin-size']);
  assert.equal(mixed.compatibleGrid, false);
  const aligned = auditOffsetSummaries(left, offsetCard('card-b', 5, [0, 2]));
  assert.equal(aligned.compatibleGrid, true);
  assert.deepEqual(aligned.summaries[0].rows, [
    { locator: 'paper-axis:[0,5)', fraction: 0, coverage: 'observed', comparable: true },
    { locator: 'paper-axis:[5,10)', fraction: null, coverage: 'absent', comparable: false },
  ]);
  assert.deepEqual(aligned.summaries[1].rows.map(row => row.comparable), [true, false]);
});

function study() {
  const plan = { build: 'frame-a', interval: 'offsets-v1', definition: 'card-width', scope: 'set-paper',
    expectedBatches: ['batch-a', 'batch-b'], families: new Map([['family-a', ['width']]]) };
  const manifests = [
    { batch: 'batch-a', sampleIds: ['item-01'], build: plan.build, interval: plan.interval },
    { batch: 'batch-b', sampleIds: ['item-02'], build: plan.build, interval: plan.interval },
  ];
  const row = { build: plan.build, interval: plan.interval, definition: plan.definition, scope: plan.scope,
    family: 'family-a', endpoint: 'width', units: 'marks', alias: 'side', status: 'reported', value: 2 };
  const rows = [{ ...row, id: 'report-a', batch: 'batch-a' }, { ...row, id: 'report-b', batch: 'batch-b' }];
  const aliases = new Map([['side', ['left-side']], ['edge', ['left-side', 'right-side']]]);
  return { plan, manifests, rows, aliases };
}

test('S-7623526da140f915 original 137ae9cd: retain distinct declared definitions and scopes; block unverified alignment', () => {
  const { plan, manifests, rows, aliases } = study();
  const control = auditStudyLabels(plan, manifests, rows, aliases);
  assert.equal(control.pooling, 'not-performed');
  const receipt = auditStudyLabels(plan, manifests, [rows[0], { ...rows[1], definition: 'card-height', scope: 'set-board' }], aliases);
  assert.deepEqual(receipt.results.map(({ definition, scope, eligible, issues }) => [definition, scope, eligible, issues]), [
    ['card-width', 'set-paper', true, []],
    ['card-height', 'set-board', false, ['unverified-alignment']],
  ]);
  assert.equal(receipt.pooling, 'blocked');
  assert.equal(receipt.pooledEffect, null);
});

test('S-7623526da140f915 original 265ddf88: reject ambiguous result alias and incompatible reference; preserve units', () => {
  const { plan, manifests, rows, aliases } = study();
  const receipt = auditStudyLabels(plan, [manifests[0], { ...manifests[1], build: 'frame-b' }], [
    { ...rows[0], alias: 'edge' }, { ...rows[1], build: 'frame-b', units: 'ticks' },
  ], aliases);
  assert.deepEqual(receipt.results.map(({ eligible, resolvedLabel, units, issues }) => [eligible, resolvedLabel, units, issues]), [
    [false, null, 'marks', ['ambiguous-alias']],
    [false, 'left-side', 'ticks', ['incompatible-build']],
  ]);
});

test('S-7623526da140f915 consolidated (both units): exclude mixed builds, flag reused items and missing batches, retain result declarations', () => {
  const { plan, manifests, rows, aliases } = study();
  plan.expectedBatches.push('batch-c');
  manifests[1] = { ...manifests[1], sampleIds: ['item-01'], build: 'frame-b' };
  rows[1] = { ...rows[1], build: 'frame-b', units: 'steps', status: 'suppressed', value: null };
  const receipt = auditStudyLabels(plan, manifests, rows, aliases);
  assert.deepEqual(receipt.repeatedSamples, ['item-01']);
  assert.deepEqual(receipt.missingBatches, ['batch-c']);
  assert.deepEqual(receipt.incompatibleBatches, [
    { batch: 'batch-b', build: 'frame-b', interval: 'offsets-v1', issues: ['incompatible-build'] },
  ]);
  assert.deepEqual(receipt.results.map(({ eligible, units, family, status, value, issues }) =>
    [eligible, units, family, status, value, issues]), [
    [true, 'marks', 'family-a', 'reported', 2, []],
    [false, 'steps', 'family-a', 'suppressed', null, ['incompatible-build', 'not-reported']],
  ]);
  assert.equal(receipt.pooling, 'blocked');
});

function toyMatrix() {
  return {
    layerKind: 'counts', columns: ['left', 'right'], referenceColumns: ['left', 'right'], referenceCategories: ['dot', 'ring'],
    query: [{ category: 'dot', values: [1, 2] }, { category: 'ring', values: [5, 6] }],
    observations: [
      { group: 'set-one', batch: 'batch-a', label: 'dot', split: 'train', before: 1, after: 3 },
      { group: 'set-two', batch: 'batch-b', label: 'ring', split: 'holdout', before: 5, after: 3 },
    ],
  };
}

test('S-3be0b3b83bc90ac1 original: frozen toy matrix rejects mislabeled layer and confounded loss of separation is not correction', () => {
  const snapshot = toyMatrix();
  snapshot.layerKind = 'display-marks';
  const frozen = fixture(snapshot);
  const before = structuredClone(frozen);
  const receipt = auditMatrixLabels(frozen);
  assert.deepEqual(frozen, before);
  assert.equal(receipt.mapping, 'blocked');
  assert.deepEqual(receipt.mappingIssues, ['not-a-counts-layer']);
  assert.equal(receipt.confounded, true);
  assert.deepEqual(receipt.separation, { before: 4, after: 0, status: 'weaker' });
  assert.equal(receipt.batchCorrection, 'not-established');
  assert.equal(receipt.correctionEvidence, 'lost-class-separation-is-not-proof');
});

test('S-3be0b3b83bc90ac1 consolidated: frozen layers, axes and category checks plus a group leak', () => {
  const good = toyMatrix();
  assert.equal(auditMatrixLabels(fixture(good)).mapping, 'input-checks-passed');
  const bad = toyMatrix();
  bad.query[0] = { category: 'square', values: [1.5, 2] };
  bad.columns.reverse();
  bad.observations[1].group = 'set-one';
  const frozen = fixture(bad);
  const before = structuredClone(frozen);
  const receipt = auditMatrixLabels(frozen);
  assert.deepEqual(frozen, before);
  assert.equal(receipt.mapping, 'blocked');
  assert.deepEqual(receipt.mappingIssues, ['not-a-counts-layer', 'feature-order-or-set-mismatch', 'unseen-category']);
  assert.deepEqual(receipt.unseenCategories, ['square']);
  assert.deepEqual(receipt.reusedGroups, ['set-one']);
  assert.equal(receipt.separation.status, 'weaker');
  assert.equal(receipt.batchCorrection, 'not-established');
  assert.equal(receipt.correctionEvidence, 'lost-class-separation-is-not-proof');
});

const score = (extra = {}) => ({ namespace: 'paper-catalog', id: 'FICTION-001.1', release: 'edition-a',
  scoreBasis: 'marks-per-card', score: 0, ...extra });

test('S-313bd38d6d0c9ef1 original: declare score basis and reject duplicate key or mixed release independently', () => {
  const two = score({ id: 'FICTION-002.1', score: 2 });
  const clean = auditVersionedScores([score(), two]);
  assert.deepEqual(clean.scoreBases, ['marks-per-card']);
  assert.equal(clean.pooling, 'aligned');
  const duplicate = auditVersionedScores([score(), score({ score: 8 }), two]);
  assert.equal(duplicate.pooling, 'blocked');
  assert.deepEqual(duplicate.records[0],
    { namespace: 'paper-catalog', id: 'FICTION-001.1', status: 'duplicate', score: null, occurrences: 2 });
  const mixed = auditVersionedScores([score(), { ...two, release: 'edition-b' }]);
  assert.deepEqual(mixed.releases, ['edition-a', 'edition-b']);
  assert.deepEqual(mixed.scoreBases, ['marks-per-card']);
  assert.equal(mixed.pooling, 'blocked');
});

test('S-313bd38d6d0c9ef1 consolidated: namespaces, duplicates, mixed versions and missingness are independent', () => {
  const other = score({ namespace: 'board-catalog', score: null });
  const baseline = [score(), other];
  const receipt = auditVersionedScores(baseline);
  assert.deepEqual(receipt.records.map(({ namespace, id, status, score }) => [namespace, id, status, score]), [
    ['paper-catalog', 'FICTION-001.1', 'verified', 0], ['board-catalog', 'FICTION-001.1', 'unscored', null],
  ]);
  assert.equal(receipt.pooling, 'unknown');
  const duplicate = auditVersionedScores([...baseline, { ...other, score: 4 }]);
  assert.deepEqual(duplicate.records.map(({ status, occurrences }) => [status, occurrences]), [['verified', 1], ['duplicate', 2]]);
  assert.equal(duplicate.pooling, 'blocked');
  for (const change of [{ release: 'edition-b' }, { scoreBasis: 'marks-per-set' }]) {
    const mixed = auditVersionedScores([score(), { ...other, score: 4, ...change }]);
    assert.deepEqual(mixed.records.map(({ status }) => status), ['verified', 'verified']);
    assert.equal(mixed.definitions, 'blocked');
    assert.equal(mixed.pooling, 'blocked');
  }
});
