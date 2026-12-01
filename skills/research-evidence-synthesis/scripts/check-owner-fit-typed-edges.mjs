import { interactionEvidence } from './check-theme-worksheet-and-interaction-snapshot.mjs';

const curated = 'curated-physical';
const cooccurrence = 'literature-cooccurrence';

// Replay reviewed metadata from a held snapshot; do not infer a type from a source or a score.
export function typedEdgeLedger(snapshot) {
  const replay = interactionEvidence(snapshot);
  const sourceById = new Map();
  const typeByAnchor = new Map();
  for (const { id, type, sourceSha256, locator } of snapshot.evidence) {
    if (type !== curated && type !== cooccurrence) throw new Error('Unknown edge evidence type');
    if (typeof sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sourceSha256)) {
      throw new Error('Missing or invalid source revision digest');
    }
    const anchor = JSON.stringify([sourceSha256, locator]);
    if (typeByAnchor.has(anchor) && typeByAnchor.get(anchor) !== type) {
      throw new Error('Different evidence types require separate source anchors');
    }
    typeByAnchor.set(anchor, type);
    sourceById.set(id, sourceSha256);
  }

  const rows = replay.rows.map(row => {
    const evidence = row.evidence.map(item => ({ ...item, sourceSha256: sourceById.get(item.id) }));
    const physicalEvidenceIds = row.status === 'supported' ? evidence.filter(item =>
      item.type === curated && item.currency === 'current' && item.stance === 'supports' &&
      item.review === 'corroborated').map(item => item.id) : [];
    return { ...row, evidence, physicalEvidenceIds };
  });
  const verifiedPhysicalIds = rows.filter(row => row.physicalEvidenceIds.length > 0).map(row => row.id);
  return { snapshotSha256: replay.snapshotSha256, release: replay.release, denominatorSize: replay.denominatorSize,
    rows, verifiedPhysicalIds, verifiedPhysicalCount: verifiedPhysicalIds.length, biologicalAbsence: replay.biologicalAbsence };
}
