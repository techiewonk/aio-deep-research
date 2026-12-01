import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { typedEdgeLedger } from '../../../skills/research-evidence-synthesis/scripts/check-owner-fit-typed-edges.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const release = 'fictional-plant-network-r1';
const curatedSource = sha('Fictional curated sheet, row 1: recorded physical category.\n');
const literatureSource = sha('Fictional mention index, row 1: cooccurrence category only.\n');
const pin = snapshot => {
  snapshot.denominatorSize = snapshot.pairs.length;
  snapshot.snapshotSha256 = sha(JSON.stringify([snapshot.release, snapshot.pairs, snapshot.evidence]));
  return snapshot;
};
function snapshot() {
  return pin({ release, pairs: [
    { id: 'pair-a', from: 'Plant label A', to: 'Plant label B', coverage: 'available', unmappedIds: [], evidenceIds: ['entry-a'] },
    { id: 'pair-b', from: 'Plant label A', to: 'Plant label C', coverage: 'available', unmappedIds: [], evidenceIds: ['entry-b'] },
  ], evidence: [
    { id: 'entry-a', pairId: 'pair-a', type: 'curated-physical', sourceSha256: curatedSource,
      locator: 'curated sheet, row 1', release, stance: 'supports', review: 'corroborated' },
    { id: 'entry-b', pairId: 'pair-b', type: 'literature-cooccurrence', sourceSha256: literatureSource,
      locator: 'mention index, row 1', release, stance: 'supports', review: 'corroborated' },
  ] });
}

test('typed-edge ledger retains distinct anchors and counts only documented physical support', () => {
  const held = snapshot();
  const result = typedEdgeLedger(held);
  assert.equal(result.snapshotSha256, held.snapshotSha256);
  assert.equal(result.denominatorSize, 2);
  assert.deepEqual(result.rows.map(row => [row.id, row.from, row.to, row.status, row.evidence, row.physicalEvidenceIds]), [
    ['pair-a', 'Plant label A', 'Plant label B', 'supported', [{ id: 'entry-a', type: 'curated-physical',
      sourceSha256: curatedSource, locator: 'curated sheet, row 1', release, stance: 'supports',
      review: 'corroborated', currency: 'current' }], ['entry-a']],
    ['pair-b', 'Plant label A', 'Plant label C', 'supported', [{ id: 'entry-b', type: 'literature-cooccurrence',
      sourceSha256: literatureSource, locator: 'mention index, row 1', release, stance: 'supports',
      review: 'corroborated', currency: 'current' }], []],
  ]);
  assert.notEqual(curatedSource, literatureSource);
  assert.deepEqual(result.verifiedPhysicalIds, ['pair-a']);
  assert.equal(result.verifiedPhysicalCount, 1);
  assert.equal(result.biologicalAbsence, 'not-inferred');
});

test('cooccurrence on the same pair stays separate and cannot rescue stale or provisional physical evidence', () => {
  const held = snapshot();
  held.pairs[0].evidenceIds.push('entry-b');
  held.pairs.pop();
  held.evidence[1].pairId = 'pair-a';
  assert.deepEqual(typedEdgeLedger(pin(held)).rows[0].physicalEvidenceIds, ['entry-a']);
  for (const change of [{ release: 'fictional-plant-network-old' }, { review: 'provisional' }]) {
    const variant = structuredClone(held);
    Object.assign(variant.evidence[0], change);
    const result = typedEdgeLedger(pin(variant));
    assert.equal(result.rows[0].status, 'supported');
    assert.deepEqual(result.rows[0].evidence.map(row => row.type), ['curated-physical', 'literature-cooccurrence']);
    assert.deepEqual(result.rows[0].physicalEvidenceIds, []);
    assert.equal(result.verifiedPhysicalCount, 0);
  }
});

test('rejects a changed held revision, missing or conflated anchors, unknown types, and misbound evidence', () => {
  const changed = snapshot();
  changed.evidence[0].sourceSha256 = literatureSource;
  assert.throws(() => typedEdgeLedger(changed), /Held snapshot mismatch/);

  const missing = snapshot();
  delete missing.evidence[0].sourceSha256;
  assert.throws(() => typedEdgeLedger(pin(missing)), /source revision digest/);

  const conflated = snapshot();
  conflated.evidence[1].sourceSha256 = curatedSource;
  conflated.evidence[1].locator = conflated.evidence[0].locator;
  assert.throws(() => typedEdgeLedger(pin(conflated)), /separate source anchors/);

  const unknown = snapshot();
  unknown.evidence[1].type = 'unspecified';
  assert.throws(() => typedEdgeLedger(pin(unknown)), /Unknown edge evidence type/);

  const misbound = snapshot();
  misbound.evidence[0].pairId = 'pair-b';
  assert.throws(() => typedEdgeLedger(pin(misbound)), /misbound evidence record/);
});
