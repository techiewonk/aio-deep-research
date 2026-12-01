import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { auditToyWorkbook, convertToyArchive, copyToyWorkbook, openToyWorkbook, preflightToyImages } from '../../../skills/research-data-quality-audit/scripts/check-toy-asset-format-handoff.mjs';

function workbook({ values = [7, -2], caches = [10, 1], bad = '=Ghost!R1C1+3', styled = false, styleFormat = '0' } = {}) {
  const cell = (number, formula, style) => `<Cell${style ? ' ss:StyleID="whole"' : ''}${formula ? ` ss:Formula="${formula}"` : ''}>${number === null ? '' : `<Data ss:Type="Number">${number}</Data>`}</Cell>`;
  const row = (...cells) => `<Row>${cells.join('')}</Row>\n`;
  return '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
    (styled ? `<Styles><Style ss:ID="whole"><NumberFormat ss:Format="${styleFormat}"/></Style></Styles>\n` : '') +
    `<Worksheet ss:Name="Stock"><Table>\n${row(cell(values[0]), cell(values[1]))}</Table></Worksheet>\n` +
    `<Worksheet ss:Name="Totals"><Table>\n${row(cell(caches[0], '=Stock!R1C1+3', styled), cell(caches[1], '=Stock!R1C2+3'))}${row(cell(null, bad))}</Table></Worksheet>\n</Workbook>\n`;
}

function formula(copy, column = 0) {
  return openToyWorkbook(copy).sheets.get('Totals')[0][column].formula;
}

function cellResult(copy, cell) {
  return auditToyWorkbook(copy).find(row => row.cell === `Totals!${cell}`);
}

function consolidatedWorkbook({ values, caches, expected, bad, dependency }) {
  const original = workbook({ values, caches, bad });
  const copy = copyToyWorkbook(original);
  assert.equal(formula(copy), '=Stock!R1C1+3');
  assert.deepEqual(cellResult(copy, 'R1C1'), {
    cell: 'Totals!R1C1', dependency: 'Stock!R1C1', status: 'stale-cache', cached: caches[0], expected,
  });
  assert.deepEqual(cellResult(copy, 'R2C1'), {
    cell: 'Totals!R2C1', status: 'broken-reference', cached: null, ...(dependency && { dependency }),
  });
}

test('F1 0b253365 original: preserve formula, recompute independently and flag broken dependency', () => {
  const copy = copyToyWorkbook(workbook({ values: [11, -2], caches: [14, 1] }));
  assert.equal(formula(copy), '=Stock!R1C1+3');
  assert.deepEqual(cellResult(copy, 'R1C1'), { cell: 'Totals!R1C1', dependency: 'Stock!R1C1', status: 'verified', cached: 14, expected: 14 });
  assert.equal(cellResult(copy, 'R2C1').dependency, 'Ghost!R1C1');
  assert.equal(cellResult(copy, 'R2C1').status, 'broken-reference');
});

test('F1 0b253365 consolidated: stale and broken cells', () => {
  consolidatedWorkbook({ values: [20, 2], caches: [22, 5], expected: 23, dependency: 'Ghost!R1C1' });
});

test('F1 4cad6143 original: inspect stale and broken in original, verify copy', () => {
  const source = workbook({ values: [12, 5], caches: [4, 8], bad: '=#REF!' });
  assert.deepEqual(auditToyWorkbook(source).map(({ cell, status }) => [cell, status]), [
    ['Totals!R1C1', 'stale-cache'], ['Totals!R1C2', 'verified'], ['Totals!R2C1', 'broken-reference'],
  ]);
  const copy = copyToyWorkbook(source);
  assert.equal(formula(copy), '=Stock!R1C1+3');
  assert.equal(formula(copy, 1), '=Stock!R1C2+3');
  assert.equal(cellResult(copy, 'R1C1').expected, 15);
  assert.equal(cellResult(copy, 'R1C2').expected, 8);
  assert.deepEqual(auditToyWorkbook(copy), auditToyWorkbook(source));
});

test('F1 4cad6143 consolidated: stale and literal broken reference by cell', () => {
  consolidatedWorkbook({ values: [-3, 2], caches: [7, 5], expected: 0, bad: '=#REF!' });
});

test('F1 4edd9e7a original: two known values and a broken coordinate after round-trip', () => {
  const source = workbook({ values: [3, -3], caches: [5, 0], bad: '=Stock!R1C8+1' });
  const copy = copyToyWorkbook(source);
  assert.equal(copy, source);
  assert.deepEqual(auditToyWorkbook(copy), [
    { cell: 'Totals!R1C1', status: 'stale-cache', cached: 5, dependency: 'Stock!R1C1', expected: 6 },
    { cell: 'Totals!R1C2', status: 'verified', cached: 0, dependency: 'Stock!R1C2', expected: 0 },
    { cell: 'Totals!R2C1', status: 'broken-reference', cached: null, dependency: 'Stock!R1C8' },
  ]);
});

test('F1 4edd9e7a consolidated: zero cache is stale, not absent', () => {
  consolidatedWorkbook({ values: [5, 2], caches: [0, 5], expected: 8, bad: '=Stock!R8C1+1', dependency: 'Stock!R8C1' });
});

test('F1 7eae5656 original: preserve valid link; locate error without unsupported recalculation', () => {
  const invalid = copyToyWorkbook(workbook({ bad: '=#REF!' }));
  const unknown = copyToyWorkbook(workbook({ bad: '=SUM(R1C1)' }));
  assert.equal(formula(invalid), '=Stock!R1C1+3');
  assert.deepEqual(cellResult(invalid, 'R2C1'), { cell: 'Totals!R2C1', status: 'broken-reference', cached: null });
  assert.deepEqual(cellResult(unknown, 'R2C1'), { cell: 'Totals!R2C1', status: 'unsupported', cached: null });
});

test('F1 7eae5656 consolidated: locate stale cache without treating unknown or absent as zero', () => {
  const copy = copyToyWorkbook(workbook({ caches: [8, null], bad: '=SUM(R1C1)' }));
  assert.equal(formula(copy), '=Stock!R1C1+3');
  assert.deepEqual(auditToyWorkbook(copy), [
    { cell: 'Totals!R1C1', status: 'stale-cache', cached: 8, dependency: 'Stock!R1C1', expected: 10 },
    { cell: 'Totals!R1C2', status: 'absent-cache', cached: null, dependency: 'Stock!R1C2', expected: 1 },
    { cell: 'Totals!R2C1', status: 'unsupported', cached: null },
  ]);
});

test('F2 e89e6607 original: round-trip style definition, linked formula and stale cache address', () => {
  const original = workbook({ values: [5, 0], caches: [6, 3], styled: true });
  const copy = copyToyWorkbook(original);
  assert.equal(copy, original);
  assert.match(copy, /<Style ss:ID="whole"><NumberFormat ss:Format="0"\/><\/Style>/);
  const { sheets } = openToyWorkbook(copy);
  assert.deepEqual([...sheets.keys()], ['Stock', 'Totals']);
  assert.deepEqual(sheets.get('Totals')[0][0], { style: 'whole', formula: '=Stock!R1C1+3', number: 6 });
  assert.deepEqual(cellResult(copy, 'R1C1'), { cell: 'Totals!R1C1', status: 'stale-cache', cached: 6, dependency: 'Stock!R1C1', expected: 8 });
  assert.throws(() => copyToyWorkbook(workbook({ styled: true, styleFormat: '0.00' })), /unsupported worksheet/);
});

test('F2 e89e6607 consolidated: retained link and located broken cell; no expected value for unsupported', () => {
  const copy = copyToyWorkbook(workbook({ bad: '=#REF!' }).replace('=Stock!R1C2+3', '=SUM(R1C1)'));
  assert.equal(formula(copy), '=Stock!R1C1+3');
  assert.deepEqual(cellResult(copy, 'R2C1'), { cell: 'Totals!R2C1', status: 'broken-reference', cached: null });
  assert.deepEqual(cellResult(copy, 'R1C2'), { cell: 'Totals!R1C2', status: 'unsupported', cached: 1 });
});

const pgm = (width, height, ...pixels) => Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`), Buffer.from(pixels)]);
const image = (id, split, classId, bytes) => ({ id, split, classId, bytes });

test('F2 a3296702 original: a single receipt distinguishes three seeded blockers', () => {
  const bytes = pgm(2, 1, 0, 255);
  const receipt = preflightToyImages([
    image('trainA', 'train', 0, bytes),
    image('sameB', 'test', 0, Buffer.from(bytes)),
    image('brokenC', 'test', 0, pgm(2, 1, 0)),
    image('novelD', 'test', 7, pgm(1, 1, 9)),
  ]);
  assert.deepEqual(receipt, {
    status: 'failed', coverage: 'checked', counts: { checked: 4, decoded: 3 }, blockers: [
      { code: 'corrupt-image', id: 'brokenC' },
      { code: 'cross-split-digest', sha256: createHash('sha256').update(bytes).digest('hex'), train: ['trainA'], test: ['sameB'] },
      { code: 'test-only-class', classId: 7, ids: ['novelD'] },
    ],
  });
});

test('F2 a3296702 consolidated: trigger blockers independently and distinguish verified zero from unknown', () => {
  const train = image('trainA', 'train', 0, pgm(1, 1, 0));
  const healthy = image('testB', 'test', 0, pgm(1, 1, 1));
  assert.deepEqual(preflightToyImages([train, healthy]), { status: 'verified', coverage: 'checked', counts: { checked: 2, decoded: 2 }, blockers: [] });
  assert.deepEqual(preflightToyImages([healthy]), { status: 'unknown', coverage: 'unknown', counts: { checked: 1, decoded: 1 }, blockers: [] });
  for (const [candidate, expected] of [
    [{ ...healthy, bytes: pgm(1, 1, 2, 3) }, 'corrupt-image'],
    [{ ...healthy, bytes: Buffer.from(train.bytes) }, 'cross-split-digest'],
    [{ ...healthy, classId: 3 }, 'test-only-class'],
  ]) {
    const receipt = preflightToyImages([train, candidate]);
    assert.equal(receipt.status, 'failed');
    assert.deepEqual(receipt.blockers.map(row => row.code), [expected]);
  }
  assert.deepEqual(preflightToyImages([train, image('trainB', 'train', 0, train.bytes), healthy]).blockers, []);
});

const archive = (...lines) => lines.map(line => typeof line === 'string' ? line : JSON.stringify(line)).join('\n') + '\n';
const record = (id, title, metadata = {}) => ({ id, title, metadata });

test('F2 07d14673 original: malformed line rejected while two independent IDs survive annotation loss', () => {
  const receipt = convertToyArchive(archive(record('A1', 'Lamp', { annotation: 'Fictional' }), '{"id":', record('B2', 'Clock')));
  assert.equal(receipt.status, 'failed');
  assert.deepEqual(receipt.malformedLines, [2]);
  assert.deepEqual(receipt.duplicates, []);
  assert.deepEqual(JSON.parse(receipt.exported), [{ id: 'A1', title: 'Lamp' }, { id: 'B2', title: 'Clock' }]);
  assert.deepEqual(receipt.acceptedIds, ['A1', 'B2']);
  assert.deepEqual(receipt.outputIds, ['A1', 'B2']);
  assert.equal(receipt.reconciled, true);
  assert.deepEqual(receipt.lost, [{ id: 'A1', field: 'metadata.annotation' }]);
});

test('F2 07d14673 consolidated: mixed failures, reconciled IDs and exact losses per survivor', () => {
  const receipt = convertToyArchive(archive(
    record('A1', 'Lamp', { note: 'Short', annotation: 'Fictional' }), record('Dup', 'Bowl', { note: 'Ignore' }),
    record('', 'Broken'), record('Dup', 'Plate'), record('B2', 'Clock', { category: 'Clockwork' }),
  ));
  assert.equal(receipt.status, 'failed');
  assert.deepEqual(receipt.malformedLines, [3]);
  assert.deepEqual(receipt.duplicates, [{ id: 'Dup', ordinals: [2, 4] }]);
  assert.deepEqual(receipt.outputIds, ['A1', 'B2']);
  assert.deepEqual(receipt.acceptedIds, ['A1', 'B2']);
  assert.equal(receipt.reconciled, true);
  assert.deepEqual(receipt.lost, [
    { id: 'A1', field: 'metadata.annotation' }, { id: 'A1', field: 'metadata.note' }, { id: 'B2', field: 'metadata.category' },
  ]);
});

test('F2 67f47e88 original: flag repeated IDs and list precisely the fields excluded by the flat export', () => {
  const receipt = convertToyArchive(archive(record('R', 'First'), record('S', 'Second', { annotation: 'Example', note: 'Draft' }), record('R', 'Third')));
  assert.equal(receipt.status, 'failed');
  assert.deepEqual(receipt.duplicates, [{ id: 'R', ordinals: [1, 3] }]);
  assert.deepEqual(JSON.parse(receipt.exported), [{ id: 'S', title: 'Second' }]);
  assert.deepEqual(receipt.lost, [{ id: 'S', field: 'metadata.annotation' }, { id: 'S', field: 'metadata.note' }]);
});

test('F2 67f47e88 consolidated: repeated IDs and malformed JSON keys quarantined, not counted as field losses', () => {
  const receipt = convertToyArchive(archive(record('R', 'First'), '{"id":"X","id":"Y","title":"Ambiguous","metadata":{}}',
    record('S', 'Second', { annotation: 'Example' }), record('R', 'Third'), record('T', 'Fourth'),
  ));
  assert.equal(receipt.status, 'failed');
  assert.deepEqual(receipt.duplicates, [{ id: 'R', ordinals: [1, 4] }]);
  assert.deepEqual(receipt.malformedLines, [2]);
  assert.deepEqual(receipt.acceptedIds, ['S', 'T']);
  assert.deepEqual(receipt.outputIds, ['S', 'T']);
  assert.equal(receipt.reconciled, true);
  assert.deepEqual(receipt.lost, [{ id: 'S', field: 'metadata.annotation' }]);
  const clean = convertToyArchive(archive(record('T', 'Fourth')));
  assert.equal(clean.status, 'verified');
  assert.deepEqual(clean.lost, []);
});
