import assert from 'node:assert/strict';
import test from 'node:test';
import { ordination, verifyPoints } from '../../../skills/research-statistical-analysis/scripts/check-ordination-and-design-based-estimate-replays.mjs';

// Fictional counts for two plant species, with two visits to each plot.
const samples = ['meadow', 'bank', 'ridge'].flatMap(block => ['A', 'B'].map(group => ({
  id: `${block}-${group}`, block, group,
})));
let seed = 7;
const counts = samples.map(({ id }) => {
  seed = (5 * seed + 1) % 16;
  const first = seed % 9;
  return { id, counts: [first, 8 - first] };
});
const metadata = [3, 0, 5, 2, 1, 4].map(index => samples[index]);

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
}

test('seeded plant-community distance and point IDs survive repeated-plot alignment', () => {
  const result = ordination(counts, metadata, 'within-pair');
  const ids = samples.map(({ id }) => id);
  assert.deepEqual(result.ids, ids);
  assert.deepEqual(result.points.map(({ axis1, ...lineage }) => lineage), samples.map(sample => ({
    ...sample, sourceId: sample.id,
  })));
  // Meadow A is [4, 4]; ridge A is [0, 8]: the proportions differ by 1/2 in each category.
  near(result.distances[0][4], Math.SQRT2 / 2);
  assert.throws(() => ordination(counts, [{ ...metadata[0], id: 'unmatched-visit' }, ...metadata.slice(1)], 'within-pair'),
    /Unmatched or duplicate sample ID/);
  assert.throws(() => ordination(counts, metadata, 'unrestricted'), /Unrestricted permutation blocked/);
});

test('repeated-plot community JSON preserves method definitions and descriptive ordination', () => {
  const json = JSON.stringify(ordination(counts, metadata, 'within-pair'));
  const result = JSON.parse(json);
  assert.deepEqual(result.metrics, {
    diversity: 'Shannon entropy, natural log, from within-snapshot proportions',
    distance: 'Euclidean on two relative frequencies',
    ordination: 'exact centered distance embedding, positive axis toward category one',
  });
  assert.equal(result.permutation, 'within-pair candidate only; exchangeability not established; not run');
  assert.doesNotMatch(json, /\b(?:caus\w*|significant\w*|p[- ]?value|proves?)\b/i);
  assert.deepEqual(result.ids, samples.map(({ id }) => id));
  assert.deepEqual(result.points.map(({ id, sourceId }) => [id, sourceId]), result.ids.map(id => [id, id]));
  near(result.distances[0][4], Math.SQRT2 / 2);
  assert.equal(result.distances.length, result.ids.length);
  for (const [i, row] of result.distances.entries()) {
    assert.equal(row.length, result.ids.length);
    for (const [j, distance] of row.entries()) {
      near(Math.abs(result.points[i].axis1 - result.points[j].axis1), distance);
    }
  }
  assert.throws(() => ordination(counts, metadata, 'unrestricted'), /Unrestricted permutation blocked/);
});

test('shuffled plant metadata preserves Shannon and coincident points cannot trade labels', () => {
  const result = ordination(counts, metadata, 'within-pair');
  assert.deepEqual(result.diversity.map(({ id }) => id), samples.map(({ id }) => id));
  near(result.diversity[0].shannon, Math.log(2));
  near(result.diversity[4].shannon, 0);
  // Bank A and ridge B have identical counts [1, 7], but distinct sample IDs and plots.
  assert.equal(result.distances[2][5], 0);
  assert.equal(result.points[2].axis1, result.points[5].axis1);
  verifyPoints(result, [...result.points].reverse());
  const mislabeled = [...result.points];
  mislabeled[2] = { ...result.points[2], id: result.points[5].id };
  mislabeled[5] = { ...result.points[5], id: result.points[2].id };
  assert.throws(() => verifyPoints(result, mislabeled), /Mislabeled or changed ordination point/);
});
