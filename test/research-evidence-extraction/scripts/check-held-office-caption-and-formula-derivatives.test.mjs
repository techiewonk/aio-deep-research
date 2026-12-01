import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as replay from '../../../skills/research-evidence-extraction/scripts/check-held-office-caption-and-formula-derivatives.mjs';

const f1 = 'F-8456a36623277293';
const f2 = 'F-d7b52194e426b5ae';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function held(id, text, revision = 'r1') {
  const bytes = Buffer.from(text, 'utf8');
  return { id, revision, bytes, sha256: sha(bytes) };
}
function identity({ id, revision, sha256 }) { return { id, revision, sha256 }; }
const heading = 'section:2.1/heading';
const table = 'section:2.1/table:1';
const a = `${table}/row:1/cell:1`;
const b = `${table}/row:2/cell:1`;
const c = `${table}/row:2/cell:2`;
const scan = { kind: 'scan-no-text', source: held('scan', 'Opaque fictional scan capture; no text layer declared.') };
function document(kind, source, locators, rows, unverifiedOrders) {
  const payload = { sourceSha256: source.sha256, rows: rows.map(([locator, value]) => ({ locator, value })) };
  return { kind, source, expected: locators.map(locator => ({ locator })), unverifiedOrders,
    derivative: held(`${source.id}-normalized`, JSON.stringify(payload), 'r2') };
}
const office = document('office', held('notes', 'Fictional Office inventory specimen v1.'), [heading, a, b, c, 'footnote:1'],
  [[heading, '2.1 Paper kites'], [a, 'Type'], [b, 'Diamond']], [table]);
const sheet = document('spreadsheet', held('counts', 'Fictional workbook inventory specimen v1.'), ['sheet:Counts!A1'],
  [['sheet:Counts!A1', 'Kites']]);
const batch = () => replay.documentReceipts([office, sheet, scan]);
const at = (code, locator) => ({ code, locator });
const officeConsolidated = () => {
  const [word, workbook, pdf] = batch();
  assert.deepEqual(word.retained.map(row => row.locator), [heading, a, b]);
  assert.deepEqual(workbook.retained, [{ locator: 'sheet:Counts!A1', value: 'Kites' }]);
  assert.ok(word.issues.some(x => x.code === 'dropped-cell' && x.locator === c));
  assert.equal(word.retained.some(x => x.locator === c), false);
  assert.deepEqual([pdf.state, pdf.derivative, pdf.retained], ['unavailable', null, []]);
};

test(`${f1} 2cd9da original: identities, locators, unavailable scan`, () => {
  const [word, , pdf] = batch();
  assert.deepEqual(word.source, identity(office.source));
  assert.deepEqual(word.derivative, identity(office.derivative));
  assert.notEqual(word.source.sha256, word.derivative.sha256);
  assert.deepEqual(word.retained.slice(0, 2), [{ locator: heading, value: '2.1 Paper kites' }, { locator: a, value: 'Type' }]);
  assert.deepEqual(pdf, { kind: scan.kind, source: identity(scan.source), state: 'unavailable', derivative: null,
    retained: [], issues: [{ code: 'no-reviewed-ocr' }] });
  assert.throws(() => replay.documentReceipts([{ ...scan, derivative: office.derivative }]), /separate OCR workflow/);
});
test(`${f1} 2cd9da consolidated`, officeConsolidated);

test(`${f1} 51db22 original: numbered heading, coordinates and omitted cell`, () => {
  const [word] = batch();
  assert.deepEqual(word.retained, [{ locator: heading, value: '2.1 Paper kites' }, { locator: a, value: 'Type' },
    { locator: b, value: 'Diamond' }]);
  assert.deepEqual(word.issues.filter(x => x.code === 'dropped-cell'), [at('dropped-cell', c)]);
});
test(`${f1} 51db22 consolidated`, officeConsolidated);

test(`${f1} a1884b original: two rows, footnote loss and unverified order`, () => {
  const [word] = batch();
  assert.deepEqual([word.source, word.derivative], [identity(office.source), identity(office.derivative)]);
  assert.ok(word.retained.some(x => x.locator === a));
  assert.ok(word.retained.some(x => x.locator === b));
  assert.ok(!word.retained.some(x => x.locator === 'footnote:1'));
  assert.deepEqual(word.issues.filter(x => ['omitted-footnote', 'cell-order-unverified'].includes(x.code)),
    [at('omitted-footnote', 'footnote:1'), at('cell-order-unverified', table)]);
});
test(`${f1} a1884b consolidated`, officeConsolidated);

test(`${f1} d40b87 original: one current receipt per input with distinct failure states`, () => {
  const receipts = batch();
  assert.deepEqual(receipts.map(x => x.source.id), ['notes', 'counts', 'scan']);
  assert.deepEqual(receipts.map(x => x.state), ['partial', 'locators-matched', 'unavailable']);
  assert.ok(receipts[0].issues.some(x => x.code === 'table-shape-mismatch' && x.locator === table));
  assert.throws(() => replay.documentReceipts([office, office]), /multiple current receipts/);
});
test(`${f1} d40b87 consolidated`, officeConsolidated);

test(`${f2} fcde50 original: exact source binding and lost merge structure`, () => {
  const merge = `${table}/row:1/merge:1-2`;
  const range = 'sheet:Counts!A1:B1';
  const mergedWord = document('office', held(office.source.id, 'Fictional Office specimen with a merged cell.', 'r2'),
    [a, merge], [[a, 'Type']]);
  const mergedSheet = document('spreadsheet', held(sheet.source.id, 'Fictional workbook specimen with a merged range.', 'r2'),
    ['sheet:Counts!A1', range], [['sheet:Counts!A1', 'Kites']]);
  const receipts = replay.documentReceipts([mergedWord, mergedSheet]);
  assert.deepEqual(receipts.map(x => [x.source, x.derivative, x.state, x.issues]), [
    [identity(mergedWord.source), identity(mergedWord.derivative), 'partial', [at('lost-cell-structure', merge)]],
    [identity(mergedSheet.source), identity(mergedSheet.derivative), 'partial', [at('lost-cell-structure', range)]],
  ]);
  assert.throws(() => replay.documentReceipts([{ ...mergedWord, source: office.source }]), /derivative source digest mismatch/);
  assert.throws(() => replay.documentReceipts([{ ...mergedSheet,
    derivative: { ...mergedSheet.derivative, bytes: Buffer.from('changed') } }]), /artifact digest mismatch/);
});
test(`${f2} fcde50 consolidated`, officeConsolidated);

const caption = held('kite-log.vtt', `WEBVTT
Language: en-GB

00:00:01.000 --> 00:00:04.000
<v Kit>Paper kite</v>

00:00:03.500 --> 00:00:05.000
<v Ash>Blue tail</v>

00:00:05.000 --> 00:00:06.000
Wind rises
`);
const overlap = { earlierCue: 1, laterCue: 2, startMs: 3500, endMs: 4000 };
test(`${f2} ff2af5 original: supplied captions normalized and missing input unavailable`, () => {
  assert.deepEqual(replay.normalizeCaptions(caption), { state: 'overlap-flagged', source: identity(caption), language: 'en-GB',
    cues: [
      { cue: 1, startMs: 1000, endMs: 4000, speaker: 'Kit', text: 'Paper kite' },
      { cue: 2, startMs: 3500, endMs: 5000, speaker: 'Ash', text: 'Blue tail' },
      { cue: 3, startMs: 5000, endMs: 6000, speaker: null, text: 'Wind rises' },
    ], overlaps: [overlap] });
  assert.deepEqual(replay.normalizeCaptions(null), { state: 'unavailable', source: null, language: null, cues: [], overlaps: [] });
});
test(`${f2} ff2af5 consolidated: preserve only supplied metadata and flag the real overlap`, () => {
  const normalized = replay.normalizeCaptions(caption);
  assert.equal(normalized.language, 'en-GB');
  assert.deepEqual(normalized.cues.map(cue => cue.speaker), ['Kit', 'Ash', null]);
  assert.deepEqual(normalized.overlaps, [overlap]);
  assert.equal(replay.normalizeCaptions(null).state, 'unavailable');
});

// First-party image and independent fixture annotations. The third row simulates blur, not a scan/OCR run.
const image = held('kite-formulas.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90">
<defs><filter id="blur"><feGaussianBlur stdDeviation="3"/></filter></defs>
<text x="4" y="19">x₂ − 1</text><text x="4" y="49">y + 2</text>
<text x="4" y="79" filter="url(#blur)">z³</text></svg>`, 'r4');
const regions = [
  { id: 'loss', box: [0, 0, 120, 30], reference: 'x₂ − 1' },
  { id: 'clear', box: [0, 30, 120, 30], reference: 'y + 2' },
  { id: 'blur', box: [0, 60, 120, 30], uncertainty: 'ambiguous-superscript' },
];
function proposal(lossText = 'x 1') {
  const texts = [lossText, 'y + 2', 'z²'];
  return held('kite-transcription', JSON.stringify({ sourceSha256: image.sha256,
    regions: Object.fromEntries(regions.map(({ id, box }, index) => [id, { box, text: texts[index] }])) }), 'r7');
}
function formulaConsolidated() {
  const [loss, clear, blur] = replay.compareFormulaRegions(image, proposal(), regions);
  assert.deepEqual(loss.issues, ['missing-minus-sign', 'missing-subscript']);
  assert.deepEqual([clear.state, clear.text, clear.issues], ['matches-supplied-reference', 'y + 2', []]);
  assert.deepEqual([blur.state, blur.text, blur.issues], ['pending-review', null, ['ambiguous-superscript']]);
}
test(`${f2} 4d5309 original: distinguish each glyph loss and pin the region and revision`, () => {
  for (const [text, issues] of [['x₂ 1', ['missing-minus-sign']], ['x − 1', ['missing-subscript']],
    ['x 1', ['missing-minus-sign', 'missing-subscript']]]) {
    const candidate = proposal(text);
    const [loss] = replay.compareFormulaRegions(image, candidate, regions);
    assert.deepEqual(loss, { region: { sourceId: image.id, sourceRevision: 'r4', sourceSha256: image.sha256,
      id: 'loss', box: [0, 0, 120, 30] }, transcription: identity(candidate), state: 'pending-review', issues, text: null });
  }
});
test(`${f2} 4d5309 consolidated`, formulaConsolidated);
test(`${f2} 56eb19 original: pin the ambiguous region and withhold resolution`, () => {
  const candidate = proposal();
  const [, , blur] = replay.compareFormulaRegions(image, candidate, regions);
  assert.deepEqual(blur, { region: { sourceId: image.id, sourceRevision: 'r4', sourceSha256: image.sha256,
    id: 'blur', box: [0, 60, 120, 30] }, transcription: identity(candidate), state: 'pending-review',
    issues: ['ambiguous-superscript'], text: null });
  assert.throws(() => replay.compareFormulaRegions(image, candidate, [...regions.slice(0, 2),
    { ...regions[2], box: [1, 60, 120, 30] }]), /relocated proposal region/);
  assert.throws(() => replay.compareFormulaRegions(held(image.id, 'Different picture', 'r5'), candidate, regions), /source binding/);
});
test(`${f2} 56eb19 consolidated`, formulaConsolidated);
