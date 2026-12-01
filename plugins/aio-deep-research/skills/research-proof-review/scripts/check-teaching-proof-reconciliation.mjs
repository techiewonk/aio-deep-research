import { createHash } from 'node:crypto';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const shape = (row, ...keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !/[\r\n]/u.test(value);
const has = (value, ...states) => states.includes(value);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

// Reconcile decoded local records, not document formats. All observations are declarations.
export function reconcileTeachingProof(approved, renders) {
  requireThat(Array.isArray(approved) && approved.length >= 1 && approved.length <= 48 &&
    [...approved].every(row => shape(row, 'slideId', 'uncertainty', 'notesRequired', 'captionRequired') &&
      id(row.slideId) && (row.uncertainty === null || text(row.uncertainty)) &&
      typeof row.notesRequired === 'boolean' && typeof row.captionRequired === 'boolean'), 'Invalid approved inventory');
  const approvedById = new Map(approved.map(row => [row.slideId, row]));
  requireThat(approvedById.size === approved.length, 'Duplicate approved slide ID');
  requireThat(Array.isArray(renders) && renders.length === 2, 'Supply exactly two proof revisions');
  const revisions = [...renders].map(render => {
    requireThat(shape(render, 'format', 'bytes', 'sha256', 'inspection', 'inspectionSha256', 'rows') &&
      has(render.format, 'pdf', 'html') && Buffer.isBuffer(render.bytes) &&
      render.bytes.length > 0 && render.bytes.length <= 16 * 1024 * 1024 &&
      render.sha256 === digest(render.bytes), 'Invalid or stale proof pin');
    const { format, sha256, inspection, inspectionSha256, rows } = render;
    requireThat(has(inspection, 'declared-inspection', 'not-inspected') && Array.isArray(rows) &&
      rows.length === (inspection === 'not-inspected' ? 0 : approved.length), 'Invalid inspection coverage');
    requireThat(inspectionSha256 === (inspection === 'not-inspected' ? null : sha256), 'Stale inspection record');
    const findings = [];
    const seen = new Set();
    for (const [index, row] of [...rows].entries()) {
      requireThat(shape(row, 'slideId', 'uncertainty', 'notes', 'caption', 'sourceConcern', 'overflow') &&
        approvedById.has(row.slideId) && !seen.has(row.slideId) &&
        (row.uncertainty === null || text(row.uncertainty)) &&
        has(row.notes, 'present', 'missing', 'unchecked') && has(row.caption, 'present', 'missing', 'unchecked') &&
        typeof row.sourceConcern === 'boolean' && has(row.overflow, 'clear', 'clipped-text', 'clipped-equation', 'unchecked'),
      'Invalid or duplicate slide inspection');
      const { slideId } = row;
      seen.add(slideId);
      const expected = approvedById.get(slideId);
      const add = (code, details = {}) => findings.push({ format, sha256, slideId, position: index + 1, code, ...details });
      if (approved[index].slideId !== slideId) add('order-mismatch', { expectedSlideId: approved[index].slideId });
      if (expected.uncertainty !== null && row.uncertainty !== expected.uncertainty) {
        if (row.uncertainty === null) add('uncertainty-unchecked');
        else add('uncertainty-changed', { expected: expected.uncertainty, declared: row.uncertainty });
      }
      for (const field of ['notes', 'caption']) {
        if (expected[`${field}Required`] && row[field] !== 'present') add(`${field}-${row[field]}`);
      }
      if (has(row.overflow, 'clipped-text', 'clipped-equation')) add(row.overflow);
      if (row.overflow === 'unchecked') add('overflow-unchecked');
      if (row.sourceConcern && has(row.overflow, 'clear', 'unchecked')) add('source-concern-only');
    }
    return { format, sha256, inspection, findings };
  });
  requireThat(revisions[0].sha256 !== revisions[1].sha256, 'Supply distinct proof revisions');
  return { basis: 'declared-records-only', observationStatus: 'open', revisions };
}
