import { token, tick, index } from './strict-clock-export-fixture-guards.mjs';

export function auditImageMetadata({ space, preprocessingRevision, maxReferenceLagDays }, scans) {
  if (!token(space) || !token(preprocessingRevision) || !tick(maxReferenceLagDays)) {
    throw new TypeError('Invalid imaging audit contract');
  }
  const indexed = index(scans, 256);
  const subjects = new Map();
  for (const { id, subject, split, acquisitionDay, referenceDay } of indexed.values()) {
    if (!token(subject) || !['train', 'validation', 'test'].includes(split) || !tick(acquisitionDay) ||
        (referenceDay != null && !tick(referenceDay))) throw new TypeError('Invalid scan metadata');
    if (!subjects.has(subject)) subjects.set(subject, { scans: [], splits: new Set() });
    subjects.get(subject).scans.push(id);
    subjects.get(subject).splits.add(split);
  }
  const issues = [];
  for (const [subject, group] of subjects) {
    if (group.splits.size > 1) issues.push({ subject, scans: group.scans, field: 'subject', reason: 'split-overlap' });
  }
  const provenanceGaps = [];
  for (const row of indexed.values()) {
    const { id, acquisitionDay, referenceDay } = row;
    for (const [field, expected, mismatch] of [['space', space, 'incompatible-space'],
      ['preprocessingRevision', preprocessingRevision, 'revision-mismatch']]) {
      if (!token(row[field])) provenanceGaps.push({ id, field, reason: row[field] == null ? 'missing' : 'invalid' });
      else if (row[field] !== expected) provenanceGaps.push({ id, field, reason: mismatch, expected, observed: row[field] });
    }
    const lagDays = referenceDay == null ? null : referenceDay - acquisitionDay;
    const reason = lagDays === null ? 'missing' : lagDays < 0 ? 'before-origin' : lagDays > maxReferenceLagDays ? 'late-reference' : null;
    if (reason) issues.push({ id, field: 'referenceDay', reason, lagDays });
  }
  return { splitUnit: 'subject', timeOrigin: 'acquisitionDay', provenanceGaps, issues,
    comparisonAllowed: provenanceGaps.length === 0, validationAllowed: provenanceGaps.length === 0 && issues.length === 0 };
}
