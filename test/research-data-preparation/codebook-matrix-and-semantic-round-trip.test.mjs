import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { sampleMatrixReceipt } from '../../skills/research-data-preparation/scripts/check-workbook-join-climate-and-csv-lock.mjs';
import { asOfProfile, codebook, compareObserved, nestedMatrix, normalizeMatrix, peakReceipt,
  reassembleGrid, reopenSemantic, semanticExport, traceMeasurement,
} from '../../skills/research-data-preparation/scripts/check-codebook-matrix-and-semantic-round-trip.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));

test('codebook exports reconcile fields, unknown codes, filters and both joins to frozen output bytes', () => {
  const input = {
    observations: [
      { observation: 'a', station: 'hall', minutes: 4, code: 1, eligible: true },
      { observation: 'b', station: 'yard', minutes: null, code: 97, eligible: true },
      { observation: 'c', station: 'shed', minutes: 9, code: null, eligible: true },
      { observation: 'd', station: 'hall', minutes: 8, code: 1, eligible: false },
    ],
    rooms: [{ station: 'hall', zone: 'red' }, { station: 'yard', zone: 'green' }, { station: 'attic', zone: 'blue' }],
    factorsCsv: 'zone,label\nred,3\nblue,2\n', descriptions: { 1: 'guided' },
  };
  const frozenOutput = '[{"id":"a","minutes":4,"code":1,"factor":3,"adjusted":12},{"id":"b","minutes":null,"code":97,"factor":null,"adjusted":null},{"id":"c","minutes":9,"code":null,"factor":null,"adjusted":null}]';
  const { json, jsonl, output, receipt } = codebook(input);
  const exported = JSON.parse(json);
  assert.equal(output, frozenOutput);
  assert.deepEqual(exported.receipt, receipt);
  assert.deepEqual(exported.fields, jsonl.trimEnd().split('\n').map(line => JSON.parse(line)));
  assert.deepEqual(exported.fields.map(({ id, missing }) => [id, missing]),
    [['toy-lesson:id', 0], ['toy-lesson:minutes', 1], ['toy-lesson:code', 1], ['toy-lesson:factor', 2], ['toy-lesson:adjusted', 2]]);
  for (const { fieldSha256, ...entry } of exported.fields) {
    assert.equal(fieldSha256, digest(entry));
    assert.equal(entry.outputSha256, sha(frozenOutput));
  }
  assert.equal(receipt.outputSha256, sha(frozenOutput));
  assert.deepEqual(receipt.sources, { observations: digest(input.observations), rooms: digest(input.rooms),
    factors: sha(input.factorsCsv), descriptions: digest(input.descriptions) });
  const [, , code, factor, adjusted] = exported.fields;
  assert.deepEqual(code.unresolved, [97]);
  assert.deepEqual(code.descriptions, { 1: 'guided' });
  assert.equal(adjusted.expression, 'minutes * factor; null if either operand is null');
  assert.deepEqual(adjusted.locators, ['observations#/minutes', 'field:factor']);
  assert.deepEqual(factor.locators, ['observations#/station', 'rooms#/station', 'rooms#/zone', 'factors#/zone', 'factors#/label']);
  assert.deepEqual(receipt.filters, [{ field: 'eligible', inputRows: 4, outputRows: 3, excluded: [{ id: 'd', reason: 'not-eligible' }] }]);
  assert.deepEqual(receipt.joins.map(({ worklist, matchedLeft, unmatchedLeft, unmatchedRight, matchRate }) =>
    [worklist.leftRows, worklist.rightRows, worklist.outputRows, matchedLeft, unmatchedLeft, unmatchedRight, matchRate]),
  [[3, 3, 3, 2, 1, 1, 2 / 3], [3, 2, 3, 1, 2, 1, 1 / 3]]);
  assert.equal(receipt.joins[0].worklist.outputSha256, receipt.joins[1].worklist.leftSha256);
  assert.equal(receipt.joinedExportSha256, sha('observation,station,zone,label\na,hall,red,3\nb,yard,green,\nc,shed,,\n'));
  assert.throws(() => codebook({ ...input, rooms: [...input.rooms, input.rooms[0]] }), /many-to-one/);
});

test('as-of profile uses reported date, currency-specific side totals and explicit source gaps', () => {
  const base = { source: 'East', event: '2041-02-01', reported: '2041-02-02', currency: 'EUR', side: 'in' };
  const input = [
    { ...base, id: 'a', minor: 750 }, { ...base, id: 'b', side: 'out', minor: 125 },
    { ...base, id: 'c', currency: 'USD', minor: 400, reported: '2041-02-10' },
    { ...base, id: 'd', source: 'West', reported: '2041-02-11', minor: 900 },
  ];
  const profile = asOfProfile(input, '2041-02-10', ['East', 'West', 'North']);
  assert.deepEqual(profile.dispositions.filter(row => row.included).map(row => row.id), ['a', 'b', 'c']);
  assert.deepEqual(profile.dispositions.at(-1), { id: 'd', included: false, reason: 'reported-after-cutoff' });
  assert.deepEqual(profile.coverage, { expected: ['East', 'West', 'North'], observed: ['East'], missing: ['West', 'North'] });
  assert.deepEqual(profile.totals, [
    { source: 'East', currency: 'EUR', in: 750, out: 125, net: 625 },
    { source: 'East', currency: 'USD', in: 400, out: 0, net: 400 },
  ]);
});

test('matrix summaries follow the explicitly declared axis and keep undefined output null', () => {
  const matrix = [[0, 0], [3, 0], [6, 0]];
  const row = normalizeMatrix(matrix, 'row');
  assert.equal(row.axis, 'row');
  assert.deepEqual(row.values, [[null, null], [1, 0], [1, 0]]);
  assert.deepEqual(row.results[0], { raw: { count: 2, sum: 0, min: 0, max: 0 }, normalized: [null, null],
    normalizedSummary: { count: 0, sum: null, min: null, max: null }, reason: 'zero-row-sum' });
  const column = normalizeMatrix(matrix, 'column');
  assert.equal(column.axis, 'column');
  assert.equal(column.rawSha256, digest(matrix));
  assert.deepEqual(column.values, [[0, null], [0.5, null], [1, null]]);
  assert.deepEqual(column.results[0].raw, { count: 3, sum: 9, min: 0, max: 6 });
  assert.deepEqual(column.results[0].normalizedSummary, { count: 3, sum: 1.5, min: 0, max: 1 });
  assert.equal(column.results[1].reason, 'constant-column');
  assert.throws(() => normalizeMatrix(matrix), /axis/);
});

test('educational matrix preserves nested row and feature lineage and rejects false independence', () => {
  const src = {
    rows: [{ id: 'a', group: 'class1', values: [3, 1, 20] }, { id: 'b', group: 'class1', values: [1, 3, 30] },
      { id: 'c', group: 'class2', values: [4, 0, 20] }, { id: 'd', group: 'class2', values: [1, 2, 40] }],
    fields: ['reading', 'sorting', 'draft'], excludedRows: ['b'], excludedFields: ['draft'],
    annotations: { A: ['reading-heavy'], B: ['mixed', 'sorting-heavy'] },
  };
  const links = [['a', 'class1'], ['b', 'class1'], ['c', 'class2'], ['d', 'class2']];
  const frozenRaw = structuredClone({ rows: src.rows, fields: src.fields });
  const receipt = nestedMatrix(src, links, 'group');
  assert.deepEqual(receipt.raw, frozenRaw);
  assert.deepEqual({ rows: src.rows, fields: src.fields }, frozenRaw);
  assert.equal(receipt.rawSha256, digest(frozenRaw));
  assert.deepEqual(receipt.rowDispositions.map(({ id, kept }) => [id, kept]), [['a', true], ['b', false], ['c', true], ['d', true]]);
  assert.deepEqual(receipt.fieldDispositions.map(({ id, kept }) => [id, kept]), [['reading', true], ['sorting', true], ['draft', false]]);
  assert.deepEqual(receipt.axes, { rows: ['a', 'c', 'd'], fields: ['reading', 'sorting'] });
  assert.deepEqual(receipt.normalized, [[0.75, 0.25], [1, 0], [1 / 3, 2 / 3]]);
  assert.deepEqual(receipt.memberships.map(item => [item.id, item.cluster]), [['a', 'A'], ['c', 'A'], ['d', 'B']]);
  assert.deepEqual(receipt.memberships.at(-1), { id: 'd', cluster: 'B', candidates: ['mixed', 'sorting-heavy'], label: null, status: 'tentative' });
  assert.deepEqual(receipt.denominator, { unit: 'group', n: 2 });
  const permuted = src.rows.map((entry, i) => ({ ...entry, group: src.rows[(i + 2) % 4].group }));
  assert.throws(() => nestedMatrix({ ...src, rows: permuted }, links, 'group'), /group assignment/);
  assert.throws(() => nestedMatrix(src, links, 'row'), /Group-level/);
});

test('generic trace measurement binds a numeric result to a calibration and a processing window', () => {
  const input = { id: 'a', values: [100, 2, 6, 8, 99], calibration: { gain: 2, zero: 3, unit: 'toy-unit' } };
  assert.deepEqual(traceMeasurement(input, { start: 1, stop: 4 }), { id: 'a', rawSha256: digest(input.values),
    status: 'measured-in-fixture', parameters: { start: 1, stop: 4, operation: 'max', gain: 2, zero: 3, unit: 'toy-unit' }, value: 10 });
  const missing = { id: 'b', values: [0, 1, 2, 3] };
  assert.deepEqual(traceMeasurement(missing, { start: 1, stop: 4 }), { id: 'b', rawSha256: digest(missing.values),
    status: 'uncheckable', reason: 'missing-calibration', value: null });
});

test('generated sequences retain raw and corrected values and avoid assigning a tied band', () => {
  const baseline = [10, 12, 14, 16, 18, 20, 22];
  for (const [raw, corrected] of [
    [[11, 18, 16, 16, 22, 21, 26], [1, 6, 2, 0, 4, 1, 4]],
    [[12, 19, 15, 17, 23, 22, 27], [2, 7, 1, 1, 5, 2, 5]],
  ]) {
    const receipt = peakReceipt(raw, baseline, 1, 0, [[0, 4], [4, 7]]);
    assert.deepEqual(receipt.raw, raw);
    assert.deepEqual(receipt.corrected, corrected);
    assert.equal(receipt.withinTolerance, true);
    assert.deepEqual(receipt.bands.map(band => [band.maxima, band.assigned]), [[[1], 1], [[4, 6], null]]);
    assert.equal(peakReceipt(raw, baseline, 2, 0, [[0, 4], [4, 7]]).withinTolerance, false);
  }
});

test('same-shaped grid errors are rejected against the tile plan and independent mask', () => {
  const meta = { scale: 2, channels: ['mask', 'index'] };
  const plan = { ...meta, shape: [2, 4], selection: [
    { id: 'left', row: 0, column: 0, shape: [2, 2] }, { id: 'right', row: 0, column: 2, shape: [2, 2] },
  ] };
  const tiles = [
    { ...meta, id: 'left', row: 0, column: 0, axis: 'row-column', values: [[[0, 10], [1, 11]], [[0, 14], [1, 15]]] },
    { ...meta, id: 'right', row: 0, column: 2, axis: 'row-column', values: [[[0, 12], [0, 13]], [[1, 16], [0, 17]]] },
  ];
  const expected = [[[0, 10], [1, 11], [0, 12], [0, 13]], [[0, 14], [1, 15], [1, 16], [0, 17]]];
  assert.deepEqual(reassembleGrid([...tiles].reverse(), plan, expected), { grid: expected, planSha256: digest(plan), gridSha256: digest(expected) });
  const right = tiles[1];
  for (const change of [{ row: 2, column: 0 }, { axis: 'column-row' }, { channels: ['index', 'mask'] }, { column: 1 }, { scale: 4 }]) {
    assert.throws(() => reassembleGrid([tiles[0], { ...right, ...change }], plan, expected), /coordinate, axis, channel or scale/);
  }
  const transposed = right.values[0].map((_, c) => right.values.map(row => row[c]));
  assert.throws(() => reassembleGrid([tiles[0], { ...right, values: transposed }], plan, expected), /differ from reference/);
});

test('existing sample-to-matrix checker flags a study revision and orphan without a provider', () => {
  const study = { id: 'classroom', revision: 'r2' };
  const platforms = [{ platform: 'counter', release: 'v1' }];
  const binding = { platform: 'counter', release: 'v1' };
  const samples = [{ ...binding, sample: 'a', study: 'classroom', studyRevision: 'r2' },
    { ...binding, sample: 'b', study: 'classroom', studyRevision: 'r1' }];
  const matrix = ['a', 'b', 'c'].map(sample => ({ ...binding, sample }));
  const receipt = sampleMatrixReceipt({ study, platforms, samples, matrix });
  assert.deepEqual(receipt.counts, { matrix: 3, samples: 2, linked: 1, flaggedRows: 2, missingRows: 0 });
  assert.deepEqual(receipt.linked, [{ ...binding, sample: 'a', index: 0 }]);
  assert.deepEqual(receipt.issues, [{ kind: 'study-revision-mismatch', sample: 'b', expected: 'r2', actual: 'r1' },
    { kind: 'orphan-matrix-row', sample: 'c', index: 2 }]);
});

test('dated semantic round trip keeps two missing tags, a label and the declared weight kind', () => {
  const schema = { dateOrigin: '2040-01-01', weightType: 'sampling', missing: { '.a': 'not submitted', '.b': 'not asked' },
    categories: { 7: 'library' } };
  const rows = [
    { id: 'a', date: '2039-12-31', value: '.a', category: 7, weight: 1.5 },
    { id: 'b', date: '2040-01-03', value: '.b', category: 7, weight: 2 },
    { id: 'c', date: '2040-02-29', value: 0, category: 7, weight: 2 },
    { id: 'd', date: '2040-02-30', value: 1, category: 7, weight: 2 },
  ];
  const bytes = semanticExport(rows, schema, 'sampling');
  assert.deepEqual(JSON.parse(bytes).accepted.map(row => row.dateOffset), [-1, 2, 59]);
  assert.deepEqual(reopenSemantic(bytes), { schema, rows: rows.slice(0, 3), rejected: [{ id: 'd', reason: 'invalid-date', raw: '2040-02-30' }] });
  assert.throws(() => compareObserved('.a', '.b', schema), /observed numbers/);
  assert.equal(compareObserved(0, 2, schema), -2);
  assert.throws(() => semanticExport(rows, schema, 'frequency'), /Weight type/);
});

test('legacy exports are the exact canonical bindings', async () => {
  const scripts = new URL('../../skills/research-data-preparation/scripts/', import.meta.url);
  const legacy = await import(new URL('check-codebook-matrix-and-semantic-round-trip.mjs', scripts));
  const owners = [
    ['check-keyed-codebook-export.mjs', ["codebook"]],
    ['check-as-of-source-coverage.mjs', ["asOfProfile"]],
    ['check-nested-matrix-axis-lineage.mjs', ["normalizeMatrix", "nestedMatrix"]],
    ['check-calibrated-signal-receipts.mjs', ["traceMeasurement", "peakReceipt"]],
    ['check-toy-slide-pyramid-tile-lineage.mjs', ["reassembleGrid"]],
    ['check-semantic-table-round-trip.mjs', ["compareObserved", "semanticExport", "reopenSemantic"]],
  ];
  assert.deepEqual(Object.keys(legacy), owners.flatMap(([, names]) => names).sort());
  for (const [file, names] of owners) {
    const canonical = await import(new URL(file, scripts));
    const expectedNames = file === 'check-toy-slide-pyramid-tile-lineage.mjs' ? [...names, 'auditSyntheticPyramids'] : [...names];
    assert.deepEqual(Object.keys(canonical), expectedNames.sort());
    for (const key of names) assert.equal(legacy[key], canonical[key]);
  }
  const { auditSyntheticPyramids } = await import(new URL('check-toy-slide-pyramid-tile-lineage.mjs', scripts));
  const reader = await import(new URL('check-label-coverage-and-metadata-lineage.mjs', scripts));
  assert.equal(reader.auditSyntheticPyramids, auditSyntheticPyramids);
});

test('pyramid audit still pins exact UTF-8 bytes and rejects an oversize snapshot before decoding', async () => {
  const { auditSyntheticPyramids } = await import('../../skills/research-data-preparation/scripts/check-toy-slide-pyramid-tile-lineage.mjs');
  const bytes = JSON.stringify({ pyramids: [], candidates: [], tiles: [], note: 'é'.repeat(32768) });
  assert.ok(bytes.length < 65536 && Buffer.byteLength(bytes, 'utf8') > 65536);
  assert.throws(() => auditSyntheticPyramids(bytes), { message: 'Invalid synthetic snapshot size' });
  const small = ' { "pyramids": [], "candidates": [], "tiles": [], "note": "é" }\n';
  assert.equal(auditSyntheticPyramids(small).snapshotSha256, sha(small));
});

test('filing cutoff and semantic rows retain their distinct invalid-date handling', () => {
  const invalid = '2040-02-30';
  assert.throws(() => asOfProfile([], invalid, []), { message: 'Invalid calendar date' });
  const schema = { dateOrigin: '2040-02-29', weightType: 'frequency', categories: {}, missing: {} };
  const rows = [{ id: 'invalid', date: invalid }];
  assert.deepEqual(reopenSemantic(semanticExport(rows, schema, 'frequency')), {
    schema, rows: [], rejected: [{ id: 'invalid', reason: 'invalid-date', raw: invalid }],
  });
  assert.throws(() => semanticExport([], { ...schema, dateOrigin: invalid }, 'frequency'), { message: 'Invalid calendar date' });
});
