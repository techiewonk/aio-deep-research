import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { readHeldEnrichmentFixture, reportPathwayEvidence } from
  '../../../skills/research-statistical-analysis/scripts/check-owner-fit-held-enrichment.mjs';

const digest = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const fixture = readHeldEnrichmentFixture();

function assertReconciled(counts) {
  assert.equal(counts.submittedEntries, counts.uniqueSubmitted + counts.duplicateEntries);
  assert.equal(counts.uniqueSubmitted, counts.mapped + counts.unmapped);
  assert.equal(counts.mapped, counts.eligibleMapped + counts.mappedOutsideBackground);
}

test('frozen pathway report reconciles two unmapped IDs and separates raw and adjusted evidence', () => {
  const report = reportPathwayEvidence(fixture);
  assert.equal(report.status, 'computed');
  assert.deepEqual(report.counts, {
    submittedEntries: 8, duplicateEntries: 0, uniqueSubmitted: 8, mapped: 6, unmapped: 2,
    mappedOutsideBackground: 0, eligibleMapped: 6, eligibleCanonicalIds: 6,
  });
  assertReconciled(report.counts);
  assert.deepEqual(report.unmappedIds, ['label-x', 'label-y']);
  assert.equal(report.eligibleBackgroundSize, 12);
  assert.deepEqual(report.method, {
    raw: 'hypergeometric-upper-tail', adjustment: 'Holm', minimumCoverage: 0.75,
  });
  const revisions = {
    list: 'plant-list-r1', mapping: 'plant-map-r1', library: 'plant-pathways-r1', background: 'plant-background-r1',
  };
  assert.deepEqual(report.lineage, Object.fromEntries(Object.entries(revisions).map(([key, revision]) =>
    [key, { revision, sha256: digest(fixture[key]) }])));
  assert.deepEqual(report.plannedPathways, ['pathway-one', 'pathway-two', 'pathway-three']);
  assert.deepEqual(report.table, [
    { pathway: 'pathway-one', eligiblePathwaySize: 6, overlapCount: 6,
      rawTail: [1, 924], rawP: 1 / 924, adjustedP: 3 * (1 / 924) },
    { pathway: 'pathway-two', eligiblePathwaySize: 1, overlapCount: 1,
      rawTail: [462, 924], rawP: 0.5, adjustedP: 1 },
    { pathway: 'pathway-three', eligiblePathwaySize: 1, overlapCount: 0,
      rawTail: [924, 924], rawP: 1, adjustedP: 1 },
  ]);
});

test('a changed background with the same revision label is not the frozen run', () => {
  const frozen = reportPathwayEvidence(fixture);
  const background = { ...fixture.background, ids: fixture.background.ids.filter(id => id !== 'plant-l') };
  const changed = reportPathwayEvidence({ ...fixture, background });
  assert.equal(changed.status, 'computed');
  assert.deepEqual(changed.counts, frozen.counts);
  assert.equal(changed.eligibleBackgroundSize, 11);
  assert.deepEqual(changed.lineage.background, { revision: frozen.lineage.background.revision, sha256: digest(background) });
  assert.notEqual(changed.lineage.background.sha256, frozen.lineage.background.sha256);
  assert.notEqual(changed.familySha256, frozen.familySha256);
  assert.deepEqual(changed.table[0].rawTail, [1, 462]);
  assert.equal(changed.table[0].adjustedP, 3 * (1 / 462));
});

test('counts still reconcile under failed coverage without publishing pathway p-values', () => {
  const report = reportPathwayEvidence({ ...fixture,
    list: { revision: 'plant-list-r2', ids: [...fixture.list.ids, 'label-a', 'label-alias', 'label-outside'] },
    mapping: { revision: 'plant-map-r2', aliases: { ...fixture.mapping.aliases,
      'label-alias': 'plant-a', 'label-outside': 'plant-outside' } },
  });
  assert.equal(report.status, 'failed-coverage');
  assert.deepEqual(report.counts, {
    submittedEntries: 11, duplicateEntries: 1, uniqueSubmitted: 10, mapped: 8, unmapped: 2,
    mappedOutsideBackground: 1, eligibleMapped: 7, eligibleCanonicalIds: 6,
  });
  assertReconciled(report.counts);
  assert.deepEqual(report.unmappedIds, ['label-x', 'label-y']);
  assert.deepEqual(report.plannedPathways, ['pathway-one', 'pathway-two', 'pathway-three']);
  assert.deepEqual(report.table, []);
});
