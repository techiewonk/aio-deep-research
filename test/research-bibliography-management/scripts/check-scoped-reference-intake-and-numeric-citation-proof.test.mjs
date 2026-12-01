import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { previewFieldDeltas, previewIntake, verifyFirstUse } from '../../../skills/research-bibliography-management/scripts/check-scoped-reference-intake-and-numeric-citation-proof.mjs';

const pre = { id: 'tile-pre', edition: 'preprint-1', title: 'Tile index', collections: ['reading'] };
const pub = { ...pre, id: 'tile-pub', edition: 'published-1' };
const unseen = { id: 'ruler', edition: 'first', title: 'Ruler index', collections: ['reading'] };
const annotation = { id: 'tile-annotation', kind: 'annotation', edition: pre.edition, collections: ['reading', 'workshop'] };
const note = { id: 'tile-note', kind: 'note', edition: pre.edition, collections: ['reading'] };
const privateNote = { ...note, id: 'personal-note', collections: ['personal'] };
const held = { revision: 10, items: [pre, unseen] };
// Include the out-of-scope note in the ID allowlist to exercise the independent collection gate.
const scope = { collections: ['reading', 'workshop'], noteIds: [annotation.id, note.id, privateNote.id] };
const recorded = {
  previousRevision: 10, throughRevision: 13,
  batches: [
    { revision: 11, items: [{ ...pre, notes: [annotation, note, privateNote] }, pub] },
    { revision: 12, items: [{ ...pre, collections: ['reading', 'workshop'], notes: [annotation] }] },
  ],
};

const expectedAnnotation = { id: 'tile-annotation', kind: 'annotation', itemId: 'tile-pre', edition: 'preprint-1',
  collections: ['reading', 'workshop'] };

function assertPartialLineage(receipt) {
  assert.equal(receipt.status, 'partial');
  assert.deepEqual(receipt.items, [{ ...pre, collections: ['reading', 'workshop'] }, unseen, pub]);
  assert.deepEqual(receipt.notes.filter(row => row.kind === 'annotation'), [expectedAnnotation]);
  assert.equal(receipt.deletionAssessment, 'not-performed');
  assert.ok(receipt.items.some(row => row.id === unseen.id));
}

test('F-1adc original: specified base, retained conflict and version gap', () => {
  const conflicting = { ...pre, title: 'Remote tile title' };
  const input = { ...recorded, batches: [
    { revision: 11, items: [conflicting, pub] },
    { revision: 13, items: [{ ...pub, id: 'not-applied' }] },
  ] };
  const before = structuredClone({ held, input });
  const receipt = previewIntake(held, input, scope);
  assert.deepEqual({ status: receipt.status, previous: receipt.previousRevision, applied: receipt.appliedThrough },
    { status: 'partial', previous: 10, applied: 11 });
  assert.deepEqual(receipt.findings, [
    { code: 'item-conflict', id: 'tile-pre', retained: { edition: 'preprint-1', title: 'Tile index' },
      incoming: { edition: 'preprint-1', title: 'Remote tile title' }, revision: 11 },
    { code: 'revision-gap', expected: 12, observed: 13 },
  ]);
  assert.deepEqual(receipt.items, [pre, unseen, pub]);
  assert.deepEqual({ held, input }, before);
  const wrongBase = previewIntake(held, { ...input, previousRevision: 9 }, scope);
  assert.deepEqual(wrongBase.findings, [{ code: 'base-revision-mismatch', expected: 10, observed: 9 }]);
  assert.equal(wrongBase.status, 'partial');
  assert.deepEqual(wrongBase.items, [pre, unseen]);
});

test('F-1adc original: scoped note and annotation IDs exclude the personal note', () => {
  const receipt = previewIntake(held, recorded, scope);
  assert.deepEqual(receipt.notes, [expectedAnnotation,
    { id: 'tile-note', kind: 'note', itemId: 'tile-pre', edition: 'preprint-1', collections: ['reading'] }]);
  assert.ok(!JSON.stringify(receipt).includes('personal-note'));
});

test('F-1adc original: review tag addition and block attachment-link deletion', () => {
  const before = { tags: ['indexed'], attachmentLinks: ['tile-pre-pdf'] };
  const proposal = { tags: ['indexed', 'checked'], attachmentLinks: [] };
  assert.deepEqual(previewFieldDeltas(before, proposal), {
    deltas: [
      { field: 'tags', before: ['indexed'], proposed: ['indexed', 'checked'], decision: 'permitted' },
      { field: 'attachmentLinks', before: ['tile-pre-pdf'], proposed: [], decision: 'blocked' },
    ], batchAcceptance: 'blocked',
  });
  assert.deepEqual(before, { tags: ['indexed'], attachmentLinks: ['tile-pre-pdf'] });
  assert.equal(previewFieldDeltas(before, { ...proposal, attachmentLinks: before.attachmentLinks }).batchAcceptance, 'preview-only');
});

test('F-1adc original: exported preprint belongs to two folders and the published edition gets no annotation', () => {
  const complete = { ...recorded, throughRevision: 12 };
  const receipt = previewIntake(held, complete, scope);
  assert.equal(receipt.status, 'captured-window');
  assert.deepEqual(receipt.items.find(row => row.id === pre.id).collections, ['reading', 'workshop']);
  assert.deepEqual(receipt.notes.filter(row => row.kind === 'annotation'), [expectedAnnotation]);
  assert.ok(!receipt.notes.some(row => row.itemId === pub.id || row.edition === pub.edition));
});

test('F-1adc consolidated: partial replay preserves repeated memberships, exact edition and unseen held item', () => {
  const receipt = previewIntake(held, recorded, scope);
  assert.deepEqual(receipt.findings, [{ code: 'missing-batch', expected: 13 }]);
  assert.equal(receipt.appliedThrough, 12);
  assertPartialLineage(receipt);
});

const pin = { attachmentId: 'tile-pdf', sha256: createHash('sha256').update('fictional tile PDF marker').digest('hex'), locator: 'p. 3' };
const attachment = { id: pin.attachmentId, itemId: pre.id, edition: pre.edition, sha256: pin.sha256 };
// Same attachment label and digest on the wrong edition must not resolve the annotation.
const otherEdition = { ...attachment, itemId: pub.id, edition: pub.edition };
const pinned = { ...recorded, batches: recorded.batches.map(batch => ({ ...batch, items: batch.items.map(item =>
  item.id !== pre.id ? item : { ...item, notes: item.notes.map(row => row.id === annotation.id ? { ...row, pin } : row) }) })) };
const pinnedFinding = (code, noteId = annotation.id) => ({ code, noteId, itemId: pre.id, edition: pre.edition, attachmentId: pin.attachmentId });

test('F-38e4 original: the pinned annotation stays unresolved with only the other edition held', () => {
  const receipt = previewIntake({ ...held, attachments: [otherEdition] }, pinned, scope);
  assert.deepEqual(receipt.notes.find(row => row.id === annotation.id), { ...expectedAnnotation, pin, attachmentStatus: 'unresolved' });
  assert.deepEqual(receipt.findings.filter(row => row.noteId), [pinnedFinding('exact-attachment-not-held')]);
  const exact = previewIntake({ ...held, attachments: [otherEdition, attachment] }, pinned, scope);
  assert.deepEqual(exact.notes.find(row => row.id === annotation.id), { ...expectedAnnotation, pin, attachmentStatus: 'matched-held-digest' });
});

test('F-38e4 original: catalog ID, personal folder and highlight survive a missing digest', () => {
  const highlight = { ...annotation, id: 'tile-highlight', kind: 'highlight', collections: ['personal'],
    pin: { attachmentId: pin.attachmentId, locator: 'p. 3' } };
  const input = { ...recorded, throughRevision: 11, batches: [{ revision: 11, items: [
    { ...pre, catalogId: 'catalog-tile', collections: ['personal'], notes: [highlight] },
  ] }] };
  const receipt = previewIntake(held, input, { collections: ['personal'], noteIds: [highlight.id] });
  assert.deepEqual(receipt.items, [{ ...pre, catalogId: 'catalog-tile', collections: ['personal'] }]);
  assert.deepEqual(receipt.notes, [{ id: 'tile-highlight', kind: 'highlight', itemId: 'tile-pre', edition: 'preprint-1',
    collections: ['personal'], pin: { attachmentId: 'tile-pdf', sha256: null, locator: 'p. 3' }, attachmentStatus: 'unresolved' }]);
  assert.deepEqual(receipt.findings, [pinnedFinding('missing-attachment-digest', 'tile-highlight')]);
});

test('F-38e4 original: public metadata and authorized annotation only, with explicit text block', () => {
  const { notes, ...item } = pinned.batches[0].items[0];
  const restricted = { ...attachment, access: 'restricted', text: 'fictional restricted text' };
  const input = { ...recorded, throughRevision: 11, batches: [{ revision: 11, items: [
    { ...item, attachments: [restricted], notes: [notes[0], { ...notes[0], id: 'not-authorized' }] },
  ] }] };
  const receipt = previewIntake({ ...held, attachments: [attachment] }, input, scope);
  assert.deepEqual(receipt.items, [pre, unseen]);
  assert.deepEqual(receipt.notes, [{ ...expectedAnnotation, collections: ['reading'], pin, attachmentStatus: 'matched-held-digest' }]);
  assert.deepEqual(receipt.findings, [{ code: 'blocked-text-transfer', itemId: pre.id, edition: pre.edition, attachmentId: attachment.id }]);
  assert.doesNotMatch(JSON.stringify(receipt), /fictional restricted text|not-authorized/);
});

test('F-38e4 consolidated intake: partial pinned export keeps both memberships, preprint and unseen item', () => {
  const receipt = previewIntake({ ...held, attachments: [otherEdition] }, pinned, scope);
  assert.deepEqual(receipt.findings, [{ code: 'missing-batch', expected: 13 }, pinnedFinding('exact-attachment-not-held')]);
  assert.deepEqual(receipt.notes.find(row => row.id === annotation.id)?.pin, pin);
  assertPartialLineage({ ...receipt, notes: receipt.notes.map(({ pin, attachmentStatus, ...lineage }) => lineage) });
});

const style = 'vancouver-first-use@1';
const tile = { id: 'tile-paragraph', citations: [{ key: 'tile', number: 1 }] };
const ruler = { id: 'ruler-paragraph', citations: [{ key: 'ruler', number: 2 }] };
const numberFinding = (paragraphId, key, observed, expected) =>
  ({ code: 'stale-first-use-number', paragraphId, index: 0, key, observed, expected });
const checkNumbering = (paragraphs, referenceKeys) => verifyFirstUse({ style, paragraphs, referenceKeys });
const withNumber = (paragraph, number) => ({ ...paragraph, citations: [{ ...paragraph.citations[0], number }] });

test('F-38e4 original numeric: wrong first use, stale reordered numbers and missing reference', () => {
  assert.deepEqual(checkNumbering([tile, ruler], ['tile', 'ruler']), { style, findings: [] });
  assert.deepEqual(checkNumbering([withNumber(tile, 3), ruler], ['tile', 'ruler']).findings,
    [numberFinding(tile.id, 'tile', 3, 1)]);
  assert.deepEqual(checkNumbering([ruler, tile], ['tile']).findings, [
    { code: 'missing-reference', key: 'ruler' }, numberFinding(ruler.id, 'ruler', 2, 1), numberFinding(tile.id, 'tile', 1, 2),
  ]);
});

test('F-38e4 consolidated numeric: pinned rule flags stale numbering and missing reference after reordering', () => {
  const reordered = [ruler, tile];
  assert.throws(() => verifyFirstUse({ style: 'vancouver-first-use@2', paragraphs: reordered, referenceKeys: ['tile'] }), /style pin/);
  assert.deepEqual(checkNumbering(reordered, ['tile']), { style, findings: [
    { code: 'missing-reference', key: 'ruler' }, numberFinding(ruler.id, 'ruler', 2, 1), numberFinding(tile.id, 'tile', 1, 2),
  ] });
  assert.deepEqual(checkNumbering([withNumber(ruler, 1), withNumber(tile, 2)], ['ruler', 'tile']), { style, findings: [] });
});
