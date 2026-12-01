import assert from 'node:assert/strict';
import test from 'node:test';
import {
  surveyHandoff, scoringHandoff, verifySampleTable, materialize, checkMaterializations, observedPeak,
  rankToyReferences, featureExport,
} from '../../../skills/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.mjs';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test('longitudinal crosswalk retains design and typed missingness, and blocks unsafe joins or comparisons', () => {
  const result = surveyHandoff();
  const [a, b] = result.estimates;
  assert.deepEqual(result.crosswalk.map(row => [row.field, row.match, row.provenance]), [
    ['bus_now', 'exact', 'A@2040/codebook#bus_now'], ['bus_typical', 'exact', 'B@2041/codebook#bus_typical'],
  ]);
  assert.deepEqual(a.design, { weight: 'w1', strata: 'zone', cluster: 'school' });
  assert.deepEqual(b.design, { weight: 'weightB', strata: 'region', cluster: 'campus' });
  assert.deepEqual(result.estimates.map(row => [row.presented, row.n, row.weightedN, row.weightedYes]), [[3, 2, 3, 2], [4, 2, 4, 1]]);
  close(a.estimate, 2 / 3);
  close(b.estimate, 1 / 4);
  assert.deepEqual([a.records[2], ...b.records.slice(2)].map(r => [r.raw, r.missing, r.value]), [
    [-9, 'refusal', null], [-9, 'inapplicable', null], [-8, 'refusal', null],
  ]);
  assert.equal(result.reason, 'different-collection-years');
  assert.throws(() => surveyHandoff({ duplicate: true }), /duplicate respondent-wave key/);
  for (const [item, match] of [['duration', 'approximate'], ['clubs', 'unavailable']]) {
    const blocked = surveyHandoff({ item });
    assert.deepEqual(blocked.crosswalk.map(row => row.match), ['exact', match]);
    assert.ok(blocked.crosswalk.every(row => row.provenance));
    assert.equal(blocked.reason, 'non-equivalent-item');
    assert.equal(blocked.compared, false);
    assert.deepEqual(blocked.estimates, []);
  }
  const stale = surveyHandoff({ staleVintage: true });
  assert.deepEqual(stale.crosswalk.map(row => row.vintage), [2040, 2040]);
  assert.equal(stale.reason, 'vintage-mismatch');
  assert.equal(stale.compared, false);
  assert.deepEqual(stale.estimates, []);
});

test('instrument-bound sample table rejects stale instrument, input or denominator', () => {
  const { instrumentDigest, inputDigest, sampleTable, reliability, reversed, excluded } = scoringHandoff();
  assert.match(instrumentDigest, /^[a-f0-9]{64}$/);
  assert.match(inputDigest, /^[a-f0-9]{64}$/);
  assert.notEqual(inputDigest, instrumentDigest);
  assert.deepEqual(reversed[0], ['p1', 5, 1]);
  assert.deepEqual(excluded, [{ id: 'p8', reason: 'too-few-answered' }, { id: 'p7', reason: 'fixture quality flag' }]);
  assert.deepEqual([sampleTable.presented, sampleTable.scored, sampleTable.excluded, sampleTable.reliabilityN], [8, 6, 2, 6]);
  assert.deepEqual(reliability.ids, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
  close(sampleTable.scoreSum, 55 / 3);
  close(reliability.cronbachAlpha, -3);
  for (const record of [reliability, sampleTable]) {
    assert.equal(record.instrumentDigest, instrumentDigest);
    assert.equal(record.inputDigest, inputDigest);
  }
  verifySampleTable(JSON.parse(JSON.stringify(sampleTable)), sampleTable);
  assert.throws(() => verifySampleTable({ ...sampleTable, instrumentDigest: '0'.repeat(64) }, sampleTable), /instrumentDigest/);
  assert.throws(() => verifySampleTable({ ...sampleTable, inputDigest: '1'.repeat(64) }, sampleTable), /inputDigest/);
  assert.throws(() => verifySampleTable({ ...sampleTable, scored: 7 }, sampleTable), /scored/);
});

test('materialized rows and denominators agree under 1, 2 and 3 partitions; output and peak are independent', () => {
  const serial = materialize();
  assert.deepEqual(serial.output.kept.map(({ index, derived }) => [index, derived]), [
    [0, 2], [1, 4], [2, null], [4, 5], [6, 3], [7, null], [8, 4], [9, 5], [10, 6],
  ]);
  assert.deepEqual(serial.output.groups, [
    { key: 'a', rows: 4, valid: 3, sum: 11, mean: 11 / 3 },
    { key: 'b', rows: 2, valid: 1, sum: 3, mean: 3 },
    { key: null, rows: 1, valid: 1, sum: 4, mean: 4 },
    { key: '', rows: 1, valid: 1, sum: 5, mean: 5 },
    { key: 'unknown', rows: 1, valid: 1, sum: 6, mean: 6 },
  ]);
  assert.deepEqual(serial.output.kept.slice(-3).map(({ key, label }) => [key, label]), [[null, null], ['', 'blank-tag'], ['unknown', null]]);
  assert.deepEqual(serial.output.unmatched, ['unknown']);
  const capKiB = 1; // Deliberate negative control, not a useful operating limit.
  for (const partitions of [2, 3]) {
    const candidate = materialize({ partitions });
    assert.equal(candidate.mode.partitions, partitions);
    assert.equal(candidate.mode.runtime, process.versions.node);
    assert.equal(candidate.mode.ruleRevision, 'administrative-totals@1');
    assert.deepEqual(candidate.output, serial.output);
    checkMaterializations(serial, candidate);
    const peak = observedPeak(capKiB);
    assert.equal(peak.scope, 'test-process-lifetime');
    assert.ok(peak.peakKiB > peak.capKiB);
    assert.equal(peak.overCap, true);
  }
  const broken = materialize({ partitions: 3, faultyMerge: true });
  assert.deepEqual(broken.output.kept, serial.output.kept);
  assert.deepEqual(broken.output.groups[0], { key: 'a', rows: 4, valid: 2, sum: 11, mean: 11 / 2 });
  assert.throws(() => checkMaterializations(serial, broken), /group denominator mismatch/);
});

test('near-tied numeric references keep accessions and evidence tags without an assignment', () => {
  const result = rankToyReferences();
  assert.deepEqual(result.ranked.map(({ accession, revision, evidence }) => [accession, revision, evidence]), [
    ['pattern-01', '2', 'observed'], ['pattern-02', '4', 'predicted'],
  ]);
  assert.equal(result.preprocessing, 'fixed-bin-sum-normalization@1');
  assert.equal(result.scoring, '1-total-variation@1');
  close(result.ranked[0].score, 0.99);
  close(result.ranked[1].score, 1 - (0.3 - 28 / 99));
  assert.ok(result.margin > 0 && result.margin <= result.ambiguityMargin);
  assert.equal(result.assignment, null);
});

test('feature export withholds duplicate and swapped labels, and preserves allowed provenance', () => {
  assert.deepEqual(featureExport('collision'), {
    collisions: ['source-1.json', 'source-2.json'], mismatches: ['source-2.json'], serialized: null,
  });
  assert.deepEqual(featureExport('swap'), {
    collisions: [], mismatches: ['source-1.json', 'source-2.json'], serialized: null,
  });
  const { serialized, collisions, mismatches } = featureExport();
  assert.deepEqual([collisions, mismatches], [[], []]);
  const features = JSON.parse(serialized);
  assert.deepEqual(features.map(row => [row.source, row.sample, row.id, row.massAxis, row.massAxisUnit,
    row.retention, row.retentionUnit, row.retentionSeconds, row.normalizedRetentionUnit, row.confidence]), [
    ['source-1.json', 'sample-1', 'f1', 10, 'toy mass-axis unit', 2, 'min', 120, 's', 'unreviewed'],
    ['source-2.json', 'sample-2', 'f2', 11, 'toy mass-axis unit', 45, 's', 45, 's', 'tentative'],
  ]);
  assert.ok(features.every(row => /^[a-f0-9]{64}$/.test(row.sourceDigest)));
  assert.notEqual(features[0].sourceDigest, features[1].sourceDigest);
});
