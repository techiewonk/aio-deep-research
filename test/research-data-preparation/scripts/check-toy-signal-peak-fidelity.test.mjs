import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareMeasurements, linearWcs, rankToyProfiles, toyPeak } from
  '../../../skills/research-data-preparation/scripts/check-toy-measurement-alignment-and-signal-fidelity.mjs';

// One synthetic 2-by-2 FITS primary image, with a deliberately limited card reader.
const linearCards = { SIMPLE: 'T', BITPIX: '8', NAXIS: '2', NAXIS1: '2', NAXIS2: '2',
  CTYPE1: "'LINEAR'", CTYPE2: "'LINEAR'", CRPIX1: '1', CRPIX2: '1', CRVAL1: '10',
  CRVAL2: '20', CDELT1: '0.3', CDELT2: '-0.7' };
function toyFits(cards, samples) {
  const card = (key, value) => `${key.padEnd(8)}= ${value.padStart(20)}`.padEnd(80);
  const header = Object.entries(cards).map(([k, v]) => card(k, v)).join('') + 'END'.padEnd(80);
  const data = Buffer.alloc(2880);
  Buffer.from(samples).copy(data);
  return Buffer.concat([Buffer.from(header.padEnd(2880), 'ascii'), data]);
}
function fixtureHeader(bytes) {
  const entries = [];
  for (let start = 0; start < 2880; start += 80) {
    const card = bytes.toString('ascii', start, start + 80);
    const key = card.slice(0, 8).trim();
    if (key === 'END') return Object.fromEntries(entries);
    assert.equal(card.slice(8, 10), '= ');
    entries.push([key, card.slice(10).trim()]);
  }
  throw new Error('fixture has no END card');
}
function wcs(cards) {
  const numbers = key => [Number(cards[`${key}1`]), Number(cards[`${key}2`])];
  return { CTYPE: [cards.CTYPE1, cards.CTYPE2].map(s => s.slice(1, -1)),
    CRPIX: numbers('CRPIX'), CRVAL: numbers('CRVAL'), CDELT: numbers('CDELT') };
}
const close = (observed, expected, tol) => assert.ok(Math.abs(observed - expected) <= tol,
  `${observed} differs from ${expected} by more than ${tol}`);
const target = { frame: 'toy-A', epoch: 'toy-epoch-1', timeScale: 'UTC', unit: 'toy-angle' };
const image1 = { revision: 'image-1@1', declarations: { ...target },
  axisUnits: ['toy-angle', 'toy-angle'], position: [3, 4] };
const image2 = { revision: 'image-2@1', declarations: { ...target, frame: 'toy-B', epoch: 'toy-epoch-2' },
  axisUnits: ['toy-angle', 'toy-angle'], position: [1, 2] };
function entry(record, offset, { correction, scale = [1, 1] } = {}) {
  const from = correction?.declarations ?? record.declarations;
  return { sourceRevision: record.revision, metadataCorrection: correction,
    calibration: { revision: `${record.revision}/cal-v1`, fromUnit: from.unit, toUnit: target.unit, scale },
    transform: { revision: `${record.revision}/xform-v1`, from, to: target, offset } };
}
const firstEntry = entry(image1, [0, 0]);
const compare = (second, secondEntry, tolerance = 0.125) => compareMeasurements([image1, second], {
  target, tolerance, alignment: [firstEntry, secondEntry],
});

test('known FITS linear-WCS control points round-trip; UTC/TT or an undeclared catalog epoch blocks a join', () => {
  const bytes = toyFits(linearCards, [7, 11, 13, 17]);
  const header = wcs(fixtureHeader(bytes));
  for (const [pixel, world, intensity] of [ [[1, 1], [10, 20], 7], [[2, 1], [10.3, 20], 11],
    [[1, 2], [10, 19.3], 13], [[2, 2], [10.3, 19.3], 17] ]) {
    assert.equal(bytes[2880 + (pixel[1] - 1) * 2 + pixel[0] - 1], intensity);
    const transformed = linearWcs(header, pixel, 'pixel-to-world');
    transformed.forEach((value, i) => close(value, world[i], 1e-10));
    linearWcs(header, transformed, 'world-to-pixel').forEach((value, i) => close(value, pixel[i], 1e-10));
  }
  const tt = { ...image2, declarations: { ...image2.declarations, timeScale: 'TT' } };
  const mismatch = compare(tt, entry(tt, [2, 2]));
  assert.equal(mismatch.reason, 'time-scale-mismatch');
  assert.deepEqual(mismatch.originals.map(r => r.declarations), [image1.declarations, tt.declarations]);
  const catalog = { ...image2, revision: 'catalog-1@1', declarations: { ...image2.declarations, epoch: undefined } };
  assert.equal(compare(catalog, entry(catalog, [2, 2])).reason, 'source-metadata-incomplete-or-inconsistent');
});

test('image and survey comparison holds incomplete metadata and missing lineage, then checks a near-threshold match', () => {
  const sourceHeader = fixtureHeader(toyFits({ ...linearCards, CUNIT1: "'toy-angle'", CUNIT2: "'toy-other'" }, [2, 3, 5, 7]));
  const missingFrame = { ...image2, declarations: { ...image2.declarations, frame: sourceHeader.RADESYS },
    axisUnits: [sourceHeader.CUNIT1, sourceHeader.CUNIT2].map(s => s.slice(1, -1)) };
  const firstHeader = fixtureHeader(toyFits({ ...linearCards, RADESYS: "'toy-A'", CUNIT1: "'toy-angle'",
    CUNIT2: "'toy-angle'" }, [7, 11, 13, 17]));
  const secondHeader = fixtureHeader(toyFits({ ...linearCards, RADESYS: "'toy-B'", CUNIT1: "'toy-angle'" }, [2, 3, 5, 7]));
  assert.notEqual(firstHeader.RADESYS, secondHeader.RADESYS);
  assert.equal(firstHeader.RADESYS.slice(1, -1), image1.declarations.frame);
  const missingUnit = { ...image2, declarations: { ...image2.declarations, frame: secondHeader.RADESYS.slice(1, -1),
    unit: secondHeader.CUNIT2 }, axisUnits: [secondHeader.CUNIT1.slice(1, -1), secondHeader.CUNIT2] };
  const completeCorrection = { revision: 'fixture-metadata-correction@1', declarations: image2.declarations,
    axisUnits: image2.axisUnits };
  for (const incomplete of [missingFrame, missingUnit]) {
    const blocked = compare(incomplete, entry(incomplete, [1.125, 2]));
    assert.equal(blocked.state, 'held');
    assert.equal(blocked.reason, 'source-metadata-incomplete-or-inconsistent');
    const fixed = compare(incomplete, entry(incomplete, [1.125, 2], { correction: completeCorrection, scale: [2, 1] }));
    assert.equal(fixed.state, 'fixture-match');
    assert.deepEqual(fixed.originals[1], incomplete);
    assert.deepEqual(fixed.prepared[1], { sourceRevision: 'image-2@1', correctionRevision: completeCorrection.revision,
      calibrationRevision: 'image-2@1/cal-v1', transformRevision: 'image-2@1/xform-v1', position: [3.125, 4] });
  }
  const secondEntry = entry(image2, [2.125, 2]);
  for (const required of ['calibration', 'transform']) {
    assert.equal(compare(image2, { ...secondEntry, [required]: undefined }).reason, 'alignment-lineage-incomplete');
  }
  assert.equal(compare(image2, { ...secondEntry, transform: { ...secondEntry.transform, from: target } }).reason,
    'alignment-lineage-incomplete');
  assert.equal(compareMeasurements([image1, image2], { target, alignment: [firstEntry, secondEntry] }).reason,
    'tolerance-undeclared');
  for (const required of ['frame', 'epoch', 'timeScale']) {
    assert.equal(compareMeasurements([image1, image2], { target: { ...target, [required]: undefined }, tolerance: 0.125,
      alignment: [firstEntry, secondEntry] }).reason, 'comparison-basis-incomplete');
  }
  const catalog = { ...image2, revision: 'catalog-2@1' };
  const catalogEntry = entry(catalog, [2.125, 2]);
  const boundary = compare(catalog, catalogEntry);
  assert.equal(boundary.state, 'fixture-match');
  assert.equal(boundary.distance, 0.125);
  assert.equal(compare(catalog, catalogEntry, 0.124).state, 'outside-tolerance');
});

test('pinned profile scores reproduce an independent matrix without promoting a match to an identity', () => {
  const profile = (id, kind, bins) => ({ id, revision: `${id}@1`, kind, bins });
  const query = profile('q', 'observed', [90, 10, 0]);
  const refs = [profile('r-b', 'predicted', [8, 2, 0]), profile('r-a', 'observed', [9, 1, 0]),
    profile('bad', 'observed', [0, 0, 0])];
  const result = rankToyProfiles(query, refs);
  assert.deepEqual(rankToyProfiles(query, refs), result);
  assert.deepEqual(result.settings, { revision: 'bins-l1-v1', axisUnit: 'toy-bin', preprocessing: 'sum-normalize',
    metric: 'one-minus-half-L1', ambiguityMargin: 0.15, bins: 3 });
  assert.deepEqual(result.matrixIds, ['q', 'r-b', 'r-a']);
  assert.deepEqual(result.matrix.map(row => row.map(x => Math.round(x * 100))),
    [[100, 90, 100], [90, 100, 90], [100, 90, 100]]);
  assert.deepEqual(result.ranked.map(({ id, revision, kind }) => [id, revision, kind]),
    [['r-a', 'r-a@1', 'observed'], ['r-b', 'r-b@1', 'predicted']]);
  assert.deepEqual(result.excluded, [{ id: 'bad', revision: 'bad@1', kind: 'observed', reason: 'unusable-bins' }]);
  assert.equal(result.nearTie, true);
  assert.equal(result.assignment, 'unresolved');
});

test('seeded peak is recovered only outside the uninterpretable saturated interval', () => {
  const points = [2, 7, 99, 99, 4].map((value, x) => ({ x, value, saturated: x === 2 || x === 3 }));
  const result = toyPeak(points);
  assert.deepEqual(result.settings, { revision: 'peak-v1', axisUnit: 'toy-bin', baseline: 2 });
  close(result.peak.x, 1, 0.1);
  assert.equal(result.peak.corrected, 5);
  assert.deepEqual(result.excluded, [2, 3].map(x => ({ x, reason: 'saturated-uninterpretable' })));
  assert.equal(toyPeak(points.map(p => ({ ...p, saturated: true }))).peak, null);
});

test('legacy exports are the exact canonical bindings', async () => {
  const scripts = new URL('../../../skills/research-data-preparation/scripts/', import.meta.url);
  const legacy = await import(new URL('check-toy-measurement-alignment-and-signal-fidelity.mjs', scripts));
  const owners = [
    ['check-calibrated-coordinate-alignment.mjs', ["linearWcs", "compareMeasurements"]],
    ['check-toy-profile-scoring.mjs', ["SCORE_SETTINGS", "rankToyProfiles"]],
    ['check-toy-signal-peak-fidelity.mjs', ["PEAK_SETTINGS", "toyPeak"]],
  ];
  assert.deepEqual(Object.keys(legacy), owners.flatMap(([, names]) => names).sort());
  for (const [file, names] of owners) {
    const canonical = await import(new URL(file, scripts));
    assert.deepEqual(Object.keys(canonical), [...names].sort());
    for (const key of names) assert.equal(legacy[key], canonical[key]);
  }
  const { SCORE_SETTINGS, rankToyProfiles } = await import(new URL('check-toy-profile-scoring.mjs', scripts));
  const { PEAK_SETTINGS, toyPeak } = await import(new URL('check-toy-signal-peak-fidelity.mjs', scripts));
  assert.equal(Object.isFrozen(SCORE_SETTINGS), true);
  assert.equal(Object.isFrozen(PEAK_SETTINGS), true);
  assert.equal(rankToyProfiles({ id: 'q', revision: 'r1', kind: 'observed', bins: [1, 0, 0] }, []).settings, SCORE_SETTINGS);
  assert.equal(toyPeak([{ x: 0, value: 2, saturated: false }]).settings, PEAK_SETTINGS);
});
