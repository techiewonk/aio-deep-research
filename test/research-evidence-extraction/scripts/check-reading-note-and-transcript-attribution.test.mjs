import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { attributeTranscript, buildNoteIndex, readNote, refreshNote, renderNote } from '../../../skills/research-evidence-extraction/scripts/check-reading-note-and-transcript-attribution.mjs';

const doi = { kind: 'doi', value: '10.0000/Fictional.Shelf' };
const repository = { kind: 'repository', value: 'FictionalShelf:R1' };
const papers = [{ id: 'shelf', verifiedAliases: [doi, repository] }];
const finding = (id, text, options = {}) => ({ id, text, reference: doi, tags: ['shelf'], population: 'morning', ...options });
const near = 'Blue labels were visible.';
const first = finding('n1', 'Blue labels were legible.');
const copy = finding('n2', first.text, { reference: repository });
const distinct = finding('n3', near);
const past = finding('old', first.text, { supersededBy: 'n1' });
const elsewhere = finding('evening', 'Amber labels were legible.', { population: 'evening' });
const noteRows = rows => rows.map(({ id, duplicateOf }) => [id, duplicateOf]);

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
// Inert six-page PDF with an ASCII cross-reference table. No renderer or files needed.
const pageCount = 6;
const pages = Array.from({ length: pageCount }, (_, i) => `${i + 3} 0 R`);
const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.join(' ')}] /Count ${pageCount} >>`,
  ...pages.map(() => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> >>')];
let pdf = '%PDF-1.4\n';
const offsets = objects.map((body, i) => {
  const offset = pdf.length;
  pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  return offset;
});
const xref = pdf.length;
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
  offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') +
  `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
const heldPdf = Buffer.from(pdf, 'ascii');
const pdfSha256 = digest(heldPdf);
const link = physicalPage => `./pdf/${pdfSha256}.pdf#page=${physicalPage}`;
const anchor = (physicalPage, printedPage) => ({ physicalPage, printedPage, link: link(physicalPage) });
const manual = 'My takeaway: labels need more contrast.\r\n\r\nKeep the café example.  \n';
const base = { noteId: 'shelf-note', citationKey: 'FictionalShelf', itemKey: 'ITEM1', pdfSha256, manual,
  annotations: [
    { id: 'A1', text: 'First shelf.', anchor: anchor(3, 'i'), history: [] },
    { id: 'A2', text: 'Second shelf.', anchor: anchor(6, '2'), history: [] },
  ] };
const held = renderNote(base);
const corrected = { key: 'A1', annotationText: 'First shelf, left side.', pageIndex: 3, annotationPageLabel: 'ii' };
const item = (...annotations) => ({ key: 'ITEM1', pdfSha256, annotations });
const correction = item(corrected);
const missingA2 = { key: 'A2', annotationText: 'Second shelf, no locator.', pageIndex: null, annotationPageLabel: null };
const superseded = { ...anchor(3, 'i'), status: 'superseded' };
function assertConsolidatedAnnotation(input = correction) {
  const note = readNote(refreshNote(held, input).markdown);
  assert.equal(note.noteId, 'shelf-note');
  assert.equal(note.manual, manual);
  assert.deepEqual(note.annotations, [
    { id: 'A1', text: 'First shelf, left side.', anchor: anchor(4, 'ii'), history: [superseded] },
    base.annotations[1],
  ]);
}
const turns = [
  { id: 't1', time: '00:00:03.120', speaker: 'Speaker A', text: 'Recap: the log lists three shelves.' },
  { id: 't2', time: '00:00:09.004', speaker: 'Speaker B', text: 'All shelves were repainted.' },
];
const evidence = [{ id: 'log', sha256: digest('fictional shelf log'), locator: 'entry 2' }];
const selections = [
  { turnId: 't1', quote: 'the log lists three shelves.', evidenceId: 'log' },
  { turnId: 't2', quote: 'All shelves were repainted.' },
];

test('F-90f5c4a51471d999 1b96c704 original: tag and verified identity distinguish exact and near notes', () => {
  const index = buildNoteIndex(papers, [first, copy, distinct]);
  const tagged = index.lookup({ tag: 'shelf', reference: { kind: 'doi', value: 'https://doi.org/10.0000/FICTIONAL.SHELF' } });
  assert.deepEqual(noteRows(tagged), [['n1', null], ['n2', 'n1'], ['n3', null]]);
  assert.equal(tagged[2].text, near);
  assert.deepEqual(index.lookup({ tag: 'missing', reference: doi }), []);
  assert.deepEqual(index.lookup({ reference: { ...repository, value: 'unverified' } }), []);
  assert.throws(() => buildNoteIndex([...papers, { id: 'rival', verifiedAliases: [repository] }], []), /ambiguous/);
});

test('F-90f5c4a51471d999 1b96c704 consolidated: both aliases give the same current, annotated results', () => {
  const index = buildNoteIndex(papers, [past, first, copy, distinct]);
  for (const reference of [doi, repository]) {
    assert.deepEqual(noteRows(index.lookup({ reference })), [['n1', null], ['n2', 'n1'], ['n3', null]]);
  }
  assert.equal(index.history()[0].supersededBy, 'n1');
});

test('F-90f5c4a51471d999 423e28d9 original: topic plus population hides superseded and other-population findings', () => {
  const index = buildNoteIndex(papers, [past, first, elsewhere]);
  assert.deepEqual(index.lookup({ tag: 'shelf', population: 'morning' }).map(row => row.id), ['n1']);
  assert.deepEqual(index.lookup({ tag: 'shelf', population: 'evening' }).map(row => row.id), ['evening']);
  assert.deepEqual(index.lookup({ tag: 'other', population: 'morning' }), []);
  assert.deepEqual(index.history().map(row => [row.id, row.supersededBy ?? null]), [['old', 'n1'], ['n1', null], ['evening', null]]);
});

test('F-90f5c4a51471d999 423e28d9 consolidated: current morning matches through DOI and repository', () => {
  const index = buildNoteIndex(papers, [past, first, elsewhere, copy, distinct]);
  const expected = [['n1', null], ['n2', 'n1'], ['n3', null]];
  assert.deepEqual(noteRows(index.lookup({ tag: 'shelf', population: 'morning', reference: doi })), expected);
  assert.deepEqual(noteRows(index.lookup({ tag: 'shelf', population: 'morning', reference: repository })), expected);
});

test('F-90f5c4a51471d999 04d840a6 original: exact speaker and time with explicit held evidence versus speech', () => {
  assert.deepEqual(attributeTranscript(turns, selections, evidence), [
    { turnId: 't1', claim: 'the log lists three shelves.', offset: 7, time: '00:00:03.120', speaker: 'Speaker A', status: 'evidence-linked', evidence: evidence[0] },
    { turnId: 't2', claim: 'All shelves were repainted.', offset: 0, time: '00:00:09.004', speaker: 'Speaker B', status: 'unverified', evidence: null },
  ]);
});

test('F-90f5c4a51471d999 04d840a6 consolidated: both extracted claims retain attribution and unsupported is unverified', () => {
  const rows = attributeTranscript(turns, selections, evidence);
  assert.deepEqual(rows.map(({ time, speaker, status }) => [time, speaker, status]),
    [['00:00:03.120', 'Speaker A', 'evidence-linked'], ['00:00:09.004', 'Speaker B', 'unverified']]);
  assert.throws(() => attributeTranscript(turns, [{ ...selections[0], quote: 'four shelves' }], evidence), /exact turn span/);
  assert.throws(() => attributeTranscript(turns, [{ ...selections[1], evidenceId: 'absent' }], evidence), /must resolve/);
});

test('F-90f5c4a51471d999 289216f6 original: amended annotation, retained edits and missing locator diagnostic', () => {
  const result = refreshNote(held, item(corrected, missingA2));
  const note = readNote(result.markdown);
  assert.equal(note.manual, manual);
  assert.equal(note.annotations[0].text, 'First shelf, left side.');
  assert.equal(note.annotations[0].anchor.link, link(4));
  assert.deepEqual(result.missing, [{ id: 'A2', status: 'missing-page-anchor' }]);
});

test('F-90f5c4a51471d999 289216f6 consolidated: only A1 refreshed and old anchor superseded', () => {
  assertConsolidatedAnnotation(item(corrected, missingA2));
});

test('F-ab78596bbbadc56b 6dd869cb original: only the generated span changes for the same PDF pin', () => {
  const split = value => {
    const match = /^(.*?\n```json\n)(.*?)(\n```\n\n[\s\S]*)$/.exec(value);
    assert.ok(match);
    return match.slice(1);
  };
  const result = refreshNote(held, correction);
  const [initialHeader, initialSpan, initialTail] = split(held);
  const [newHeader, newSpan, newTail] = split(result.markdown);
  assert.equal(newHeader, initialHeader);
  assert.equal(newTail, initialTail);
  assert.notEqual(newSpan, initialSpan);
  assert.equal(readNote(result.markdown).annotations[0].anchor.link, link(4));
  assert.throws(() => refreshNote(held, { ...correction, pdfSha256: digest('other PDF') }), /matching held item and PDF pin/);
});

test('F-ab78596bbbadc56b 6dd869cb consolidated: one corrected annotation and old anchor history', () => {
  assertConsolidatedAnnotation();
});

test('F-ab78596bbbadc56b 7f0ff454 original: round trip preserves both anchors and both page labels', () => {
  const exported = renderNote(base);
  const restored = readNote(Buffer.from(exported, 'utf8').toString('utf8'));
  assert.equal(renderNote(restored), exported);
  assert.equal(restored.citationKey, 'FictionalShelf');
  assert.equal(restored.manual, manual);
  assert.deepEqual(restored.annotations.map(row => [row.id, row.anchor.physicalPage, row.anchor.printedPage, row.anchor.link]),
    [['A1', 3, 'i', link(3)], ['A2', 6, '2', link(6)]]);
});

test('F-ab78596bbbadc56b 7f0ff454 consolidated: round-tripped note refreshes only A1', () => {
  assertConsolidatedAnnotation(item(corrected, missingA2));
});

test('F-ab78596bbbadc56b 815f8886 original: repeated export keeps stable keys and one superseded anchor', () => {
  const once = refreshNote(held, correction).markdown;
  const twice = refreshNote(once, correction).markdown;
  assert.equal(twice, once);
  const note = readNote(twice);
  assert.equal(note.noteId, base.noteId);
  assert.equal(note.citationKey, base.citationKey);
  assert.equal(twice.split('<!-- held-reading-note/v1 ').length, 2);
  assert.deepEqual(note.annotations.map(row => row.id), ['A1', 'A2']);
  assert.deepEqual(note.annotations[0].history, [superseded]);
});

test('F-ab78596bbbadc56b 815f8886 consolidated: correction preserves other annotation and manual text', () => {
  assertConsolidatedAnnotation();
});

test('F-ab78596bbbadc56b ba3cca53 original: link names real fixture PDF bytes and the manual UTF-8 suffix survives replay', () => {
  const once = refreshNote(held, correction).markdown;
  const twice = refreshNote(once, correction).markdown;
  const manualBytes = Buffer.from(manual, 'utf8');
  for (const markdown of [held, once, twice]) {
    assert.deepEqual(Buffer.from(markdown, 'utf8').subarray(-manualBytes.length), manualBytes);
    const { anchor } = readNote(markdown).annotations[0];
    const [, sha, page] = /^\.\/pdf\/([a-f0-9]{64})\.pdf#page=(\d+)$/.exec(anchor.link);
    assert.equal(sha, digest(heldPdf));
    assert.ok(Number(page) >= 1 && Number(page) <= pageCount);
    assert.equal(Number(page), markdown === held ? 3 : 4);
  }
});

test('F-ab78596bbbadc56b ba3cca53 consolidated: pinned correction supersedes the old page without changing the note ID', () => {
  assertConsolidatedAnnotation();
});
