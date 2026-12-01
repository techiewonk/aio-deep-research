import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { reconcileTeachingProof } from '../../skills/research-proof-review/scripts/check-teaching-proof-reconciliation.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const approved = ['start', 'tiles', 'sample', 'picture', 'equation'].map(slideId => Object.freeze({
  slideId, uncertainty: slideId === 'sample' ? 'Empty trays only' : null,
  notesRequired: slideId === 'tiles', captionRequired: slideId === 'picture',
}));
Object.freeze(approved);
const clean = approved.map(({ slideId, uncertainty, notesRequired, captionRequired }) => ({
  slideId, uncertainty, notes: notesRequired ? 'present' : 'unchecked',
  caption: captionRequired ? 'present' : 'unchecked', sourceConcern: false, overflow: 'clear',
}));

// Opaque fixture tokens, not actual rendered documents. Rows are stipulated, not observed.
function revision(format, label, rows) {
  const bytes = Buffer.from(`${format}:${label}`);
  return { format, bytes, sha256: sha(bytes), inspection: rows ? 'declared-inspection' : 'not-inspected',
    inspectionSha256: rows ? sha(bytes) : null, rows: rows ?? [] };
}
const change = (rows, slideId, fields) => rows.map(row => row.slideId === slideId ? { ...row, ...fields } : row);
const finding = (rev, position, code, more = {}) => ({
  format: rev.format, sha256: sha(rev.bytes), slideId: rev.rows[position - 1].slideId, position, code, ...more,
});

test('teaching proof: compare pinned records while keeping actual inspections open', () => {
  const before = revision('pdf', 'tray deck v1', clean);
  const after = revision('pdf', 'tray deck v2', change(change(change(clean,
    'sample', { uncertainty: 'All trays' }), 'tiles', { notes: 'missing' }), 'picture', { overflow: 'clipped-text' }));
  const bytesBeforeCheck = Buffer.from(after.bytes);
  const rowsBeforeCheck = structuredClone(after.rows);
  const sameFormat = reconcileTeachingProof(approved, [before, after]);
  assert.equal(sameFormat.basis, 'declared-records-only');
  assert.equal(sameFormat.observationStatus, 'open');
  assert.deepEqual(sameFormat.revisions.map(({ sha256 }) => sha256), [sha(before.bytes), sha(after.bytes)]);
  assert.deepEqual(sameFormat.revisions[0].findings, []);
  assert.deepEqual(sameFormat.revisions[1].findings, [
    finding(after, 2, 'notes-missing'),
    finding(after, 3, 'uncertainty-changed', { expected: 'Empty trays only', declared: 'All trays' }),
    finding(after, 4, 'clipped-text'),
  ]);
  assert.deepEqual(after.bytes, bytesBeforeCheck);
  assert.deepEqual(after.rows, rowsBeforeCheck);

  const pdf = revision('pdf', 'notation proof', change(change(clean,
    'tiles', { sourceConcern: true }), 'equation', { overflow: 'clipped-equation' }));
  const html = revision('html', 'screen proof', change(clean, 'picture', { caption: 'missing' }));
  const parity = reconcileTeachingProof(approved, [pdf, html]);
  assert.deepEqual(parity.revisions, [
    { format: 'pdf', sha256: sha(pdf.bytes), inspection: 'declared-inspection',
      findings: [finding(pdf, 2, 'source-concern-only'), finding(pdf, 5, 'clipped-equation')] },
    { format: 'html', sha256: sha(html.bytes), inspection: 'declared-inspection',
      findings: [finding(html, 4, 'caption-missing')] },
  ]);
  assert.equal(parity.observationStatus, 'open');

  const unseen = revision('html', 'unopened revision');
  assert.deepEqual(reconcileTeachingProof(approved, [pdf, unseen]).revisions[1], {
    format: 'html', sha256: sha(unseen.bytes), inspection: 'not-inspected', findings: [],
  });
  const partial = revision('pdf', 'unchecked equation', change(clean, 'equation', { overflow: 'unchecked' }));
  assert.deepEqual(reconcileTeachingProof(approved, [partial, html]).revisions[0].findings,
    [finding(partial, 5, 'overflow-unchecked')]);
  const reversed = revision('pdf', 'order drift', [clean[1], clean[0], ...clean.slice(2)]);
  assert.deepEqual(reconcileTeachingProof(approved, [before, reversed]).revisions[1].findings, [
    finding(reversed, 1, 'order-mismatch', { expectedSlideId: 'start' }),
    finding(reversed, 2, 'order-mismatch', { expectedSlideId: 'tiles' }),
  ]);

  assert.throws(() => reconcileTeachingProof(approved, [before, { ...after, bytes: before.bytes }]), /stale proof pin/);
  assert.throws(() => reconcileTeachingProof(approved, [before, { ...after, inspectionSha256: before.sha256 }]), /Stale inspection/);
  assert.throws(() => reconcileTeachingProof(approved, [after, { ...unseen, rows: html.rows }]), /coverage/);
  assert.throws(() => reconcileTeachingProof(approved, [pdf, { ...html, rows: html.rows.slice(1) }]), /coverage/);
  assert.throws(() => reconcileTeachingProof(approved, [pdf, { ...html, rows: [clean[1], ...clean.slice(1)] }]), /duplicate/);
  assert.throws(() => reconcileTeachingProof(approved, [pdf, pdf]), /distinct/);
});
