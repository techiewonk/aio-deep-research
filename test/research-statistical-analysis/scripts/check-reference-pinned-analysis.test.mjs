import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { auditEnrichment, auditMeasurement, readAnalysisTailFixture } from
  '../../../skills/research-statistical-analysis/scripts/check-reference-pinned-analysis.mjs';

const fixture = readAnalysisTailFixture();
const digest = record => createHash('sha256').update(JSON.stringify(record), 'utf8').digest('hex');
const approximately = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
const inputFor = (library, background = library) => ({ list: fixture.list, mapping: fixture.mapping,
  library: fixture.libraries[library], background: fixture.backgrounds[background] });
const measurementInput = { measurement: fixture.measurement, factor: fixture.factor,
  target: fixture.target, interval: fixture.interval };

function checkProvenance(lineage, inputs, expectedRevisions) {
  assert.deepEqual(Object.keys(lineage), Object.keys(expectedRevisions));
  for (const [key, revision] of Object.entries(expectedRevisions)) {
    assert.deepEqual(lineage[key], { revision, sha256: digest(inputs[key]) });
  }
}

test('two frozen ontology families retain separate universes, adjusted results, and mapping provenance', () => {
  const canopyInput = inputFor('canopy');
  const tileInput = inputFor('tile');
  const canopy = auditEnrichment(canopyInput);
  const tile = auditEnrichment(tileInput);
  for (const row of [canopy, tile]) {
    assert.equal(row.status, 'computed');
    assert.deepEqual(row.coverage, { eligible: 4, submitted: 5, fraction: 0.8, minimum: 0.75 });
    assert.deepEqual(row.duplicates, ['sprig-a']);
    assert.deepEqual(row.unmapped, ['sprig-x']);
    assert.deepEqual(row.outsideBackground, []);
    assert.deepEqual(row.aliasesCollapsed, [{ inputId: 'sprig-alias', canonicalId: 'a' }]);
    assert.deepEqual(row.canonicalIds, ['a', 'b', 'c']);
    assert.deepEqual(row.eligible, [
      { inputId: 'sprig-a', canonicalId: 'a' }, { inputId: 'sprig-b', canonicalId: 'b' },
      { inputId: 'sprig-c', canonicalId: 'c' }, { inputId: 'sprig-alias', canonicalId: 'a' },
    ]);
    assert.deepEqual(row.plannedTerms, row.results.map(result => result.term));
    assert.equal(row.method.adjustment, 'Holm');
  }
  checkProvenance(canopy.lineage, canopyInput, { list: 'plant-list-r1', mapping: 'sprig-map-r1',
    library: 'canopy-r1', background: 'canopy-background-r1' });
  checkProvenance(tile.lineage, tileInput, { list: 'plant-list-r1', mapping: 'sprig-map-r1',
    library: 'tile-r1', background: 'tile-background-r1' });
  assert.notEqual(canopy.lineage.library.sha256, tile.lineage.library.sha256);
  assert.notEqual(canopy.lineage.library.sha256, canopy.lineage.background.sha256);
  assert.notEqual(canopy.familySha256, tile.familySha256);
  assert.equal(canopy.eligibleUniverseSize, 8);
  assert.equal(tile.eligibleUniverseSize, 6);
  assert.deepEqual(canopy.results.map(row => row.rawTail), [[1, 56], [46, 56], [56, 56]]);
  assert.deepEqual(tile.results.map(row => row.rawTail), [[4, 20], [20, 20], [20, 20]]);
  approximately(canopy.results[0].rawP, 1 / 56);
  approximately(tile.results[0].rawP, 1 / 5);
  approximately(canopy.results[0].adjustedP, 3 / 56);
  approximately(tile.results[0].adjustedP, 3 / 5);
  assert.deepEqual(canopy.results.slice(1).map(row => row.adjustedP), [1, 1]);
  assert.deepEqual(tile.results.slice(1).map(row => row.adjustedP), [1, 1]);
});

test('a same-revision background change starts a new family; failed coverage emits no adjusted or raw values', () => {
  const base = auditEnrichment(inputFor('canopy'));
  const changedInputs = inputFor('canopy', 'changed');
  const changed = auditEnrichment(changedInputs);
  assert.equal(base.lineage.background.revision, changed.lineage.background.revision);
  assert.deepEqual(base.lineage.library, changed.lineage.library);
  assert.equal(changed.lineage.background.sha256, digest(changedInputs.background));
  assert.notEqual(base.lineage.background.sha256, changed.lineage.background.sha256);
  assert.notEqual(base.familySha256, changed.familySha256);
  assert.equal(changed.eligibleUniverseSize, 7);
  assert.equal(changed.results.find(row => row.term === 'edge').eligibleTermSize, 2);
  assert.deepEqual(changed.results[0].rawTail, [1, 35]);
  approximately(changed.results[0].adjustedP, 3 / 35);
  assert.deepEqual(base, auditEnrichment(inputFor('canopy')));
  const failed = auditEnrichment(inputFor('canopy', 'failed'));
  assert.equal(failed.status, 'failed-coverage');
  assert.deepEqual(failed.coverage, { eligible: 2, submitted: 5, fraction: 0.4, minimum: 0.75 });
  assert.deepEqual(failed.outsideBackground, [
    { inputId: 'sprig-b', canonicalId: 'b' }, { inputId: 'sprig-c', canonicalId: 'c' },
  ]);
  assert.deepEqual(failed.unmapped, ['sprig-x']);
  assert.deepEqual(failed.plannedTerms, ['crown', 'stem', 'edge']);
  assert.deepEqual(failed.results, []);
  assert.deepEqual(failed.lineage.mapping, base.lineage.mapping);
});

test('Holm keeps tied and zero-overlap terms in the locked family', () => {
  const input = inputFor('canopy');
  const library = { ...input.library, terms: { crown: ['a', 'b', 'c'], twin: ['a', 'b', 'c'], lone: ['a'], edge: ['f'] } };
  const result = auditEnrichment({ ...input, library });
  assert.notEqual(result.familySha256, auditEnrichment(input).familySha256);
  assert.deepEqual(result.results.map(row => row.term), ['crown', 'twin', 'lone', 'edge']);
  [4 / 56, 4 / 56, 3 / 4, 1].forEach((value, i) => approximately(result.results[i].adjustedP, value));
});

test('conversion pins each revision and propagates the declared covariance and coverage', () => {
  const result = auditMeasurement(measurementInput);
  checkProvenance(result.lineage, measurementInput,
    { measurement: 'paired-readings-r3', factor: 'mica-scale-r2', interval: 'mica-reference-r4' });
  assert.equal(result.value, 8);
  assert.equal(result.unit, 'scale-B');
  assert.equal(result.dimension, 'toy-intensity');
  assert.equal(result.basis, 'per-token');
  assert.deepEqual(result.referenceRange, [0, 20]);
  assert.equal(result.covariance, 0.06);
  approximately(result.variance, 0.52);
  approximately(result.standardUncertainty, Math.sqrt(0.52));
  approximately(result.expandedUncertainty, 2 * Math.sqrt(0.52));
  assert.deepEqual(result.coverage, { convention: 'expanded uncertainty (not a confidence interval)', factor: 2 });
  const zeroCovariance = auditMeasurement({ ...measurementInput, measurement: { ...fixture.measurement, covariance: 0 } });
  approximately(zeroCovariance.variance, 1);
});

test('conversion refuses a borrowed factor, wrong units or dimensions, and invalid interval and covariance records', () => {
  const reject = (field, changes, reason) => assert.throws(() => auditMeasurement({ ...measurementInput,
    [field]: { ...measurementInput[field], ...changes },
  }), reason);
  reject('factor', { analyte: 'fictional-quartz' }, /factor analyte mismatch/i);
  reject('factor', { sourceUnit: 'scale-C' }, /factor unit mismatch/i);
  reject('target', { dimension: 'toy-length' }, /incompatible dimensions/i);
  reject('interval', { basis: 'pooled' }, /reference interval basis mismatch/i);
  reject('interval', { unit: 'scale-A' }, /reference interval basis mismatch/i);
  reject('measurement', { covariance: 0.13 }, /outside the feasible range/i);
  reject('factor', { revision: '' }, /missing measurement lineage/i);
});
