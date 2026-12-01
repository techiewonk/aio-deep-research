import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { readNote, refreshNote, renderNote } from '../../skills/research-evidence-extraction/scripts/check-reading-note-and-transcript-attribution.mjs';
import { applyAnnotationSuccessor, checkStudyCoverage, checkTranscription, reconcileReadingExports, refreshBibliography } from '../../skills/research-evidence-extraction/scripts/check-held-annotation-and-extraction-handoffs.mjs';

const first = 'F-36f63a54e1494e6e';
const digest = value => createHash('sha256').update(value).digest('hex');
// Pinned fixture identity; the link is compared as data, not opened or rendered.
const pdfSha256 = digest('fictional atlas snapshot');
const anchor = (physicalPage, printedPage) => ({ physicalPage, printedPage, link: `./pdf/${pdfSha256}.pdf#page=${physicalPage}` });
const atlas = { citationKey: 'Atlas', noteId: 'atlas-note', itemKey: 'ATLAS', pdfSha256 };
const index = { citationKey: 'Index', noteId: 'index-note', itemKey: 'INDEX', pdfSha256 };
const seed = { ...atlas, manual: 'My comparison: see [[index-note]].\r\n\r\nKeep the café example.  \n', annotations: [
  { id: 'a', text: 'The atlas lists a blue tab.', anchor: anchor(2, 'i'), history: [] },
  { id: 'b', text: 'The atlas lists a green tab.', anchor: anchor(5, '4'), history: [] }
] };
const held = renderNote(seed);
const changed = { key: 'a', annotationText: 'The atlas lists a blue tab on the left.', pageIndex: 2, annotationPageLabel: 'ii' };
const importSet = (...annotations) => ({ key: atlas.itemKey, pdfSha256, annotations });
const superseded = { ...anchor(2, 'i'), status: 'superseded' };
const current = (entry, ...backlinks) => ({ ...entry, status: 'current', backlinks });
function assertRefresh(markdown) {
  const result = readNote(markdown);
  assert.equal(result.noteId, seed.noteId);
  assert.deepEqual(Buffer.from(result.manual), Buffer.from(seed.manual));
  assert.deepEqual(result.annotations, [
    { id: 'a', text: changed.annotationText, anchor: anchor(3, 'ii'), history: [superseded] }, seed.annotations[1]
  ]);
}

test(`${first} 698c94cc original: bibliography refresh creates two notes and flags a dangling backlink without editing prose`, () => {
  const generated = refreshBibliography([current(atlas, 'Index'), current(index, 'Lost')]);
  assert.deepEqual(generated.notes.map(({ markdown }) => readNote(markdown).noteId), ['atlas-note', 'index-note']);
  const withManual = renderNote({ ...readNote(generated.notes[0].markdown), manual: seed.manual });
  const replay = refreshBibliography([current(atlas, 'Index'), current(index, 'Lost')], [withManual]);
  assert.equal(replay.notes[0].markdown, withManual);
  assert.deepEqual(replay.backlinks, [
    { from: 'atlas-note', citationKey: 'Index', to: 'index-note', status: 'resolved' },
    { from: 'index-note', citationKey: 'Lost', to: null, status: 'dangling' }
  ]);
});

test(`${first} 698c94cc consolidated: one held annotation moves and its old page becomes superseded`, () => {
  const input = refreshBibliography([current(atlas, 'Index'), current(index)], [held]);
  assertRefresh(refreshNote(input.notes[0].markdown, importSet(changed)).markdown);
});

test(`${first} f845b722 original: local UTF-8 round trip retains two links and separate synthesis`, () => {
  const roundTrip = readNote(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(held)));
  assert.deepEqual(roundTrip.annotations.map(({ anchor }) => anchor), [anchor(2, 'i'), anchor(5, '4')]);
  assert.equal(roundTrip.manual, seed.manual);
  assert.equal(renderNote(roundTrip), held);
});

test(`${first} f845b722 consolidated: refresh after round trip leaves identity, manual text and the other annotation intact`, () => {
  const restored = renderNote(readNote(held));
  assertRefresh(refreshNote(restored, importSet(changed)).markdown);
});

const snapshot = (id, revision, locator, sourceId) => ({ id, revision, rows: [{ rowId: 'r1', noteId: 'tab-note', locator, sourceId }] });
test(`${first} f4e09592 original: worklist carries both source observations without filling a missing ID`, () => {
  const worklist = reconcileReadingExports([snapshot('reader-A', 'v1', 'print i', 'atlas'), snapshot('reader-B', 'v2', 'page 3')]);
  assert.deepEqual(JSON.parse(JSON.stringify(worklist)), [{ noteId: 'tab-note', observations: [
    { exportId: 'reader-A', revision: 'v1', rowId: 'r1', locator: 'print i', sourceId: 'atlas', status: 'source-recorded' },
    { exportId: 'reader-B', revision: 'v2', rowId: 'r1', locator: 'page 3', sourceId: null, status: 'unresolved-source' }
  ] }]);
});

test(`${first} f4e09592 consolidated: reversing held exports preserves distinct locators and the unresolved row`, () => {
  const [note] = reconcileReadingExports([snapshot('B', 'r1', 'page 3', null), snapshot('A', 'r1', 'page 2', 'atlas')]);
  assert.deepEqual(note.observations.map(({ locator, status }) => [locator, status]),
    [['page 3', 'unresolved-source'], ['page 2', 'source-recorded']]);
  assert.throws(() => reconcileReadingExports([snapshot('A', 'r1', 'page 2'), snapshot('A', 'r2', 'page 3')]), /duplicate export/);
});

// The invented page has one authored line and one opaque bar with no hidden text.
// Keep the reference separate from the deliberately erroneous transcription fixture.
const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><text x="8" y="20">Blue tabs align</text><rect x="8" y="36" width="116" height="16"/></svg>');
const imageSha256 = digest(image);
const expected = { imageSha256, lines: [{ id: 'masked', text: null }, { id: 'first', text: 'Blue tabs align' }] };
const proposal = { imageSha256, lines: [
  { id: 'first', box: [8, 6, 116, 18], text: 'Blue tags align' }, { id: 'masked', box: [8, 36, 116, 16], text: null }
] };
test(`${first} 91c52238 original: report a correction, bounded locations, and one word error over three scored words`, () => {
  const result = checkTranscription(image, proposal, expected);
  assert.deepEqual(result.correctionLog, [{ locator: { imageSha256, lineId: 'first', box: [8, 6, 116, 18] },
    before: 'Blue tags align', after: 'Blue tabs align', wordErrors: 1 }]);
  assert.deepEqual(result.lines[1], { locator: { imageSha256, lineId: 'masked', box: [8, 36, 116, 16] }, text: null, status: 'unreadable' });
  assert.deepEqual([result.wordErrors, result.referenceWords, result.wordErrorRate, result.unreadableLines], [1, 3, 1 / 3, 1]);
});

test(`${first} 91c52238 consolidated: an unreadable region cannot be guessed or scored as correct`, () => {
  const unreadable = { imageSha256, lines: [proposal.lines[1]] };
  const absent = { imageSha256, lines: [expected.lines[0]] };
  assert.deepEqual(checkTranscription(image, unreadable, absent), {
    lines: [{ locator: { imageSha256, lineId: 'masked', box: [8, 36, 116, 16] }, text: null, status: 'unreadable' }],
    correctionLog: [], unreadableLines: 1, referenceWords: 0, wordErrors: 0, wordErrorRate: null
  });
  const result = checkTranscription(image, proposal, expected);
  assert.equal(result.correctionLog[0].after, 'Blue tabs align');
  assert.equal(result.wordErrorRate, 1 / 3);
  assert.throws(() => checkTranscription(image, { ...unreadable, lines: [{ ...unreadable.lines[0], text: 'guess' }] }, absent), /must not contain a guess/);
  assert.throws(() => checkTranscription(Buffer.concat([image, Buffer.from(' ')]), proposal, expected), /image digest mismatch/);
});

const second = 'F-e5d75686a6dabd3f';
const reports = [
  { reportId: 'atlas-full', decision: 'include', studyId: 'tabs' },
  { reportId: 'atlas-brief', decision: 'include', studyId: 'tabs' },
  { reportId: 'review-index', decision: 'exclude', studyId: 'index' },
  { reportId: 'style-note', decision: 'include', studyId: 'labels' }
];
test(`${second} c7374949 original: one absent study blocks coverage for both normalized export shapes`, () => {
  const json = JSON.parse('[{"studyId":"tabs","field":"blue"}]');
  const tsv = 'studyId\tfield\ntabs\tblue';
  const [header, row] = tsv.split('\n').map(line => line.split('\t'));
  const table = [Object.fromEntries(header.map((key, i) => [key, row[i]]))];
  for (const rows of [json, table]) assert.deepEqual(checkStudyCoverage(reports, rows), {
    expected: ['tabs', 'labels'], missing: ['labels'], unexpected: [], duplicates: [], coverage: 'blocked'
  });
});

test(`${second} c7374949 consolidated: report multiplicity and excluded IDs cannot fill the missing study`, () => {
  const onlyTabs = [{ studyId: 'tabs' }];
  assert.deepEqual(checkStudyCoverage(reports, [...onlyTabs, ...onlyTabs, { studyId: 'index' }]), {
    expected: ['tabs', 'labels'], missing: ['labels'], unexpected: ['index'], duplicates: ['tabs'], coverage: 'blocked'
  });
  assert.deepEqual(checkStudyCoverage(reports, [...onlyTabs, { studyId: 'labels' }]), {
    expected: ['tabs', 'labels'], missing: [], unexpected: [], duplicates: [], coverage: 'ids-matched'
  });
});

const oldIndex = renderNote({ ...index, manual: 'This work remains in the reading history.\n', annotations: [] });
const archivedIndex = { ...index, status: 'superseded', backlinks: [] };
test(`${second} 37c973f3 original: bibliography flags a superseded destination and retains the live backlink`, () => {
  const before = refreshBibliography([current(atlas, 'Index'), current(index, 'Atlas')], [held, oldIndex]);
  assert.deepEqual(before.backlinks.map(row => row.status), ['resolved', 'resolved']);
  const after = refreshBibliography([current(atlas, 'Index'), { ...archivedIndex, backlinks: ['Atlas'] }], [held, oldIndex]);
  assert.deepEqual(after.notes, [
    { noteId: atlas.noteId, status: 'current', markdown: held },
    { noteId: index.noteId, status: 'superseded', markdown: oldIndex }
  ]);
  assert.deepEqual(after.backlinks, [{ ...before.backlinks[0], status: 'superseded-destination' }, before.backlinks[1]]);
});

test(`${second} 37c973f3 consolidated: annotation refresh leaves the bibliography archive and manual prose intact`, () => {
  const updated = refreshNote(held, importSet(changed)).markdown;
  const handoff = refreshBibliography([current(atlas, 'Index'), archivedIndex], [updated, oldIndex]);
  assertRefresh(handoff.notes[0].markdown);
  assert.equal(handoff.notes[1].markdown, oldIndex);
  assert.equal(handoff.backlinks[0].status, 'superseded-destination');
});

const versioned = renderNote({ ...seed, annotations: [
  { ...seed.annotations[0], revision: 'r1', tags: ['initial'], priorRevisions: [] }, seed.annotations[1]
] });
const successor = { itemKey: atlas.itemKey, pdfSha256, annotation: changed, revision: 'r2', previousRevision: 'r1', tags: ['left', 'blue'] };
test(`${second} 4b9dae55 original: successor updates text and tags and retains the exact prior revision pointer`, () => {
  const result = readNote(applyAnnotationSuccessor(versioned, successor));
  assert.equal(result.manual, seed.manual);
  assert.deepEqual(result.annotations[0], { id: 'a', text: changed.annotationText, anchor: anchor(3, 'ii'), history: [superseded],
    revision: 'r2', tags: ['left', 'blue'], priorRevisions: ['r1'] });
  assert.throws(() => applyAnnotationSuccessor(versioned, { ...successor, previousRevision: 'stale' }), /current held annotation revision/);
});

test(`${second} 4b9dae55 consolidated: successor changes only the selected annotation and supersedes its old page`, () => {
  const result = readNote(applyAnnotationSuccessor(versioned, successor));
  assert.equal(result.noteId, seed.noteId);
  assert.deepEqual(Buffer.from(result.manual), Buffer.from(seed.manual));
  assert.deepEqual(result.annotations[1], seed.annotations[1]);
  assert.deepEqual(result.annotations[0].history, [superseded]);
});

const toImport = row => ({ key: row.id, annotationText: row.text, pageIndex: row.anchor.physicalPage - 1, annotationPageLabel: row.anchor.printedPage });
test(`${second} 67f9a5d9 original: repeat the entire held import twice before revising one annotation`, () => {
  const initial = importSet(...seed.annotations.map(toImport));
  const once = refreshNote(held, initial).markdown;
  const twice = refreshNote(once, initial).markdown;
  assert.equal(once, held);
  assert.equal(twice, once);
  const revised = readNote(refreshNote(twice, importSet(changed, toImport(seed.annotations[1]))).markdown);
  assert.equal(revised.manual, seed.manual);
  assert.deepEqual(revised.annotations.map(row => row.id), ['a', 'b']);
  assert.equal(revised.annotations[0].text, changed.annotationText);
  assert.deepEqual(revised.annotations[0].anchor, anchor(3, 'ii'));
  assert.deepEqual(revised.annotations[1], seed.annotations[1]);
});

test(`${second} 67f9a5d9 consolidated: replay of a targeted correction does not duplicate the superseded anchor`, () => {
  const updated = refreshNote(held, importSet(changed)).markdown;
  const replay = refreshNote(updated, importSet(changed)).markdown;
  assert.equal(replay, updated);
  assertRefresh(replay);
});
