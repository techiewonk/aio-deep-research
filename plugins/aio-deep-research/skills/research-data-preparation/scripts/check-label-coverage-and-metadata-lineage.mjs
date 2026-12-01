import { annotationCrosswalk } from './check-projected-overlay-and-data-comparability.mjs';
import { auditSyntheticPyramids } from './check-toy-slide-pyramid-tile-lineage.mjs';
import { checkRegistration, fixturePins } from './check-pinned-vocabulary-candidates.mjs';

// Fixture-local counts only. Recorded labels are inputs, never inferred from the matrix.
export function auditRecordedLabels({ expected, features, matrix, predictions, floor }) {
  const labels = values => Array.isArray(values) && values.length <= 16 &&
    Array.from(values).every(value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/u.test(value)) &&
    new Set(values).size === values.length;
  if (!labels(expected) || !expected.length || !labels(features) || !Number.isFinite(floor) ||
      floor < 0 || floor > 1 || !Array.isArray(matrix) || !matrix.length || matrix.length > 16 ||
      Array.from(matrix).some(row => !Array.isArray(row) || row.length !== features.length ||
        !Array.from(row).every(value => Number.isSafeInteger(value) && value >= 0)) ||
      !Array.isArray(predictions) || predictions.length !== matrix.length ||
      Array.from(predictions).some(label => typeof label !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/u.test(label))) {
    throw new Error('Invalid fictional matrix or recorded labels');
  }
  const supplied = new Set(features);
  const matched = expected.filter(feature => supplied.has(feature));
  const missing = expected.filter(feature => !supplied.has(feature));
  const coverage = matched.length / expected.length;
  const abstain = coverage < floor;
  return { matched, missing, matchedCount: matched.length, expectedCount: expected.length,
    coverage, floor, abstain, recordedPredictions: [...predictions], acceptedPredictions: abstain ? [] : [...predictions] };
}

// Invented garden catalog labels; IDs are local placeholders and carry no sequence data.
const ALIAS_ROWS = [
  { alias: 'silver leaf', catalog: 'paper-fern', id: 'DEMO:PF.2', release: 'fern-r2', start: 1, end: 8 },
  { alias: 'silver leaf', catalog: 'clock-moss', id: 'DEMO:CM.3', release: 'moss-r3', start: 7, end: 13 },
];
const MEMBER_ROWS = [
  { alias: 'DEMO:REF.1', catalog: 'member-red', id: 'DEMO:RED.4', release: 'red-r4', start: 2, end: 12 },
  { alias: 'DEMO:REF.1', catalog: 'member-blue', id: 'DEMO:BLUE.7', release: 'blue-r7', start: 4, end: 13 },
];

export function gardenAlias(catalog) {
  const audit = annotationCrosswalk(ALIAS_ROWS, { alias: 'silver leaf', catalog, length: 12 });
  return { ...audit, selected: audit.candidateState === 'one' ? audit.rows[0].id : null };
}

export function memberIntervals() {
  return annotationCrosswalk(MEMBER_ROWS, { alias: 'DEMO:REF.1', length: 12 });
}

export function evidenceLedger() {
  // Reuse the pinned workshop vocabulary instead of making a source or authorization claim.
  const [, pin] = fixturePins().vocabularies;
  const entries = [
    { termId: 'ITEM:ARC', branch: 'form', evidence: 'DEMO-CURATED' },
    { termId: 'ITEM:ARC', branch: 'form', evidence: 'DEMO-INFERRED' },
    { termId: 'ITEM:OLD', branch: 'form', evidence: 'DEMO-CURATED' },
  ];
  return entries.map((entry, index) => {
    const { disposition, record } = checkRegistration(pin, { rowId: `demo-${index + 1}`,
      termId: entry.termId, originalLabel: entry.termId });
    return { ...entry, release: pin.revision, disposition, registeredId: record?.termId ?? null };
  });
}

export function pyramidFixture() {
  const pyramids = [
    { id: 'amber', subject: 'demo-a', split: 'train', width0: 4, height0: 4, pixelNm0: 250,
      levels: [{ downsample: 1, mask: ['TTTT', 'TTTT', 'TTTT', 'TTTT'] }, { downsample: 2, mask: ['TT', 'TT'] }] },
    { id: 'blue', subject: 'demo-b', split: 'test', width0: 4, height0: 4, pixelNm0: 400,
      levels: [{ downsample: 1, mask: ['TTTT', 'TTTT', 'TTTT', 'TTTT'] }, { downsample: 2, mask: ['TT', 'TT'] }] },
  ];
  // Each record is the sidecar for a mask tile on an invented grid.
  const entries = [
    ['amber-coarse', 'amber', 1, [1, 0, 1, 2], 500, 'train', 2, 'amber'],
    ['amber-base', 'amber', 0, [0, 2, 1, 1], 250, 'train', 6, 'amber'],
    ['blue-coarse', 'blue', 1, [0, 1, 2, 1], 800, 'test', 9, 'blue'],
    ['blue-wrong-slide', 'blue', 1, [0, 0, 1, 1], 800, 'test', 99, 'amber'],
    ['amber-wrong-scale', 'amber', 1, [0, 0, 1, 1], 250, 'train', 99, 'amber'],
  ];
  return { pyramids,
    candidates: entries.map(([id, slide, level, box]) => ({ id, slide, level, box })),
    tiles: entries.map(([id, , level, , pixelNm, split, score, slide]) => ({ id, slide, level, pixelNm, split, score })).reverse() };
}

export { auditSyntheticPyramids };
