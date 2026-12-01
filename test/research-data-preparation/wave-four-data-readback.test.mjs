import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { featureExport } from '../../skills/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.mjs';
import { traceReceipt, waveformWindows } from '../../skills/research-data-preparation/scripts/check-frozen-data-lineage.mjs';

test('shifted waveform reports affected windows before alignment is corrected', () => {
  const receipt = waveformWindows({
    revision: 'signal@3', rateHz: 8, expectedRateHz: 8, expectedTrigger: 2, trigger: 3,
    samples: [2, 4, null, 8, null, 12, 14, 16], artifacts: [4, 5],
    windows: [
      { id: 'early', start: 0, end: 2 },
      { id: 'mid', start: 2, end: 5 },
      { id: 'overlap', start: 4, end: 6 },
      { id: 'late', start: 6, end: 8 },
    ],
  });
  assert.deepEqual(receipt, {
    revision: 'signal@3', rateHz: 8, expectedRateHz: 8, trigger: 3, expectedTrigger: 2,
    errorSamples: 1, errorSecondsOnDeclaredGrid: 0.125, blockers: ['event-offset'],
    missingCoverage: { missing: 2, total: 8 },
    ledger: [
      { index: 2, reasons: ['missing'] },
      { index: 4, reasons: ['missing', 'artifact'] },
      { index: 5, reasons: ['artifact'] },
    ],
    coverage: [
      { id: 'early', start: 0, end: 2, maskedIndices: [] },
      { id: 'mid', start: 2, end: 5, maskedIndices: [2, 4] },
      { id: 'overlap', start: 4, end: 6, maskedIndices: [4, 5] },
      { id: 'late', start: 6, end: 8, maskedIndices: [] },
    ],
    features: [],
  });
});

test('two sampled traces preserve exact catalog links and gate transforms by response revision', () => {
  const catalog = [
    { eventId: 'event-b', locator: 'toy:catalog@5#B' },
    { eventId: 'event-a', locator: 'toy:catalog@5#A' },
  ];
  const traceA = { eventId: 'event-a', locator: 'toy:wave@7#X', responseRevision: 'response@2', gain: 2, samples: [3, 7, 2] };
  const traceB = { eventId: 'event-b', locator: 'toy:wave@7#Y', gain: 3, samples: [5, 2, 8] };
  const linkB = { eventId: 'event-b', eventLocator: 'toy:catalog@5#B', waveformLocator: 'toy:wave@7#Y' };
  assert.deepEqual(traceReceipt(catalog, [traceA, traceB]), [
    { eventId: 'event-a', eventLocator: 'toy:catalog@5#A', waveformLocator: 'toy:wave@7#X',
      responseRevision: 'response@2', status: 'retained', history: [{ operation: 'scale', gain: 2 },
        { operation: 'subtract-first-scaled-sample', value: 6 }], samples: [0, 8, -2] },
    { ...linkB, responseRevision: null, status: 'quarantined', reason: 'missing-response-revision', history: [] },
  ]);
  const [, released] = traceReceipt(catalog, [traceA, { ...traceB, responseRevision: 'response@3' }]);
  assert.deepEqual(released, { ...linkB, responseRevision: 'response@3', status: 'retained',
    history: [{ operation: 'scale', gain: 3 }, { operation: 'subtract-first-scaled-sample', value: 15 }],
    samples: [0, -9, 9] });
});

test('timed feature export withholds ambiguous IDs and preserves normalized values and confidence', () => {
  assert.deepEqual(featureExport('collision'), {
    collisions: ['source-1.json', 'source-2.json'], mismatches: ['source-2.json'], serialized: null,
  });
  const { serialized, collisions, mismatches } = featureExport('valid');
  assert.deepEqual({ collisions, mismatches }, { collisions: [], mismatches: [] });
  const sources = [
    { source: 'source-1.json', sample: 'sample-1', id: 'f1', retention: 2, retentionUnit: 'min', massAxis: 10, confidence: 'unreviewed' },
    { source: 'source-2.json', sample: 'sample-2', id: 'f2', retention: 45, retentionUnit: 's', massAxis: 11, confidence: 'tentative' },
  ];
  assert.deepEqual(JSON.parse(serialized), sources.map((source, index) => ({
    ...source, massAxisUnit: 'toy mass-axis unit', retentionSeconds: [120, 45][index], normalizedRetentionUnit: 's',
    sourceDigest: createHash('sha256').update(JSON.stringify(source)).digest('hex'),
  })));
});
