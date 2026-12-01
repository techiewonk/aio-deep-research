import assert from 'node:assert/strict';
import test from 'node:test';
import {
  digest, shiftReview, batchReceipt, embeddingReceipt, scenarioReview, binaryCurve,
  applicabilityReceipt, familyRegression, segmentationReview, volumeReview, attachmentReview,
} from '../../../skills/research-model-evaluation/scripts/check-denominator-alignment-and-metric-receipts.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

function receipt(t, result) {
  t.diagnostic(JSON.stringify(result));
  t.diagnostic(`output SHA-256: ${digest(result)}`);
}

test('shift: separate frozen-query recall from cohort growth, duplicates, and missing monitoring', t => {
  const queries = [{ id: 'q1', group: 'ordinary', gold: ['a'] }, { id: 'q2', group: 'special', gold: ['a', 'b'] }];
  const docs = { a1: 'a', b1: 'b', c1: 'c' };
  const plan = { schedule: ['before', 'unlogged', 'later'], k: 2, recallFloor: 0.75, queries, windows: [
    { id: 'before', version: 'service-r1', index: 'index-r1', corpus: 'catalog-r1', cost: 10,
      docs, ranks: { q1: ['a1', 'c1'], q2: ['a1', 'b1'] } },
    { id: 'later', version: 'service-r2', index: 'index-r2', corpus: 'catalog-r2', cost: 7,
      docs: { ...docs, a2: 'a' }, ranks: { q1: ['a1', 'c1'], q2: ['a1', 'a2', 'b1'], newQuery: ['b1'] } },
  ] };
  const result = shiftReview(plan);
  assert.equal(result.querySet, digest(queries));
  assert.deepEqual(result.observed.map(w => [w.version, w.index, w.corpus, w.duplicates, w.corpusRecords, w.uniqueCanonical, w.extraQueries]), [
    ['service-r1', 'index-r1', 'catalog-r1', 0, 3, 3, 0], ['service-r2', 'index-r2', 'catalog-r2', 1, 4, 3, 1],
  ]);
  assert.deepEqual(result.observed.map(w => w.subgroup.special), [
    { queries: 1, hits: 2, relevant: 2, recall: 1 }, { queries: 1, hits: 1, relevant: 2, recall: 0.5 },
  ]);
  assert.deepEqual(result.recallDelta, { ordinary: 0, special: -0.5 });
  assert.deepEqual(result.breached, ['special']);
  assert.deepEqual(result.missingWindows, ['unlogged']);
  assert.equal(result.costDelta, -3);
  assert.equal(result.recommendation, 'manual re-evaluation and rollback review');
  assert.equal(result.rollbackCandidate, 'service-r1');
  assert.deepEqual(result.executedActions, []);
  const missingFixed = structuredClone(plan);
  delete missingFixed.windows[1].ranks.q2;
  assert.throws(() => shiftReview(missingFixed), /missing fixed query evidence/);
  receipt(t, result);
});

test('batch: refuse the incompatible pair and preserve ordered rows and truncation', t => {
  const tokenizer = { revision: 'toy-token-r3' };
  const model = { revision: 'toy-model-r5', tokenizerRevision: tokenizer.revision, maxTokens: 3, width: 2 };
  const input = [{ id: 'short', tokenCount: 2 }, { id: 'long', tokenCount: 5 }];
  const output = [{ id: 'short', values: [0, 1] }, { id: 'long', values: [1, 2] }];
  assert.throws(() => batchReceipt({ revision: 'toy-token-r4' }, model, input, output), /incompatible tokenizer\/model/);
  assert.throws(() => batchReceipt(tokenizer, model, input, [...output].reverse()), /row mapping/);
  const result = batchReceipt(tokenizer, model, input, output);
  assert.deepEqual(result, { tokenizerRevision: 'toy-token-r3', modelRevision: 'toy-model-r5', shape: [2, 2], rows: [
    { id: 'short', outputRow: 0, tokenCount: 2, keptTokens: 2, truncatedTokens: 0 },
    { id: 'long', outputRow: 1, tokenCount: 5, keptTokens: 3, truncatedTokens: 2 },
  ] });
  receipt(t, result);
});

test('embedding: reject swapped IDs, mismatched lineage, duplicates, and incorrect shape', t => {
  const matrix = [{ id: 'row-a', features: [1, 3] }, { id: 'row-b', features: [2, 0] }];
  const expected = { ids: matrix.map(row => row.id), width: 2, vocabularyDigest: digest(['color', 'size']),
    checkpointDigest: digest('fixed dummy checkpoint') };
  const output = { ids: [...expected.ids], vectors: [[0, 1], [1, 0]], vocabularyDigest: expected.vocabularyDigest,
    checkpointDigest: expected.checkpointDigest, labels: { 'row-b': 'class-a or class-b' } };
  assert.throws(() => embeddingReceipt(expected, { ...output, ids: ['row-b', 'row-a'] }), /row order/);
  assert.throws(() => embeddingReceipt(expected, { ...output, ids: ['row-a', 'row-a'] }), /duplicate output row/);
  assert.throws(() => embeddingReceipt(expected, { ...output, vocabularyDigest: digest(['size', 'color']) }), /vocabularyDigest/);
  assert.throws(() => embeddingReceipt(expected, { ...output, checkpointDigest: digest('other') }), /checkpointDigest/);
  assert.throws(() => embeddingReceipt(expected, { ...output, vectors: [[0], [1, 0]] }), /dimension/);
  const result = embeddingReceipt(expected, output);
  assert.deepEqual(result, { ids: ['row-a', 'row-b'], shape: [2, 2], vocabularyDigest: expected.vocabularyDigest,
    checkpointDigest: expected.checkpointDigest, scope: 'dimensions and provenance only',
    labels: [{ id: 'row-b', label: 'class-a or class-b', status: 'unverified' }] });
  receipt(t, result);
});

test('scenario: aggregate improves while one member breaches its frozen floor', t => {
  const plan = [{ id: 'a', floor: 0.5 }, { id: 'b', floor: 0.55 }, { id: 'c', floor: 0.75 }];
  const result = scenarioReview(plan, [
    { id: 'a', before: 0.6, after: 0.9 }, { id: 'b', before: 0.6, after: 0.9 }, { id: 'c', before: 0.9, after: 0.6 },
  ]);
  near(result.before, 0.7);
  near(result.after, 0.8);
  assert.deepEqual(result.rows.filter(row => row.breached).map(({ id, floor }) => [id, floor]), [['c', 0.75]]);
  receipt(t, result);
});

test('binary curve: reject duplicate IDs and agree with pairwise AUC for ties', t => {
  const rows = [
    { id: 'a', label: 1, score: 0.8 }, { id: 'b', label: 1, score: 0.5 },
    { id: 'c', label: 0, score: 0.5 }, { id: 'd', label: 0, score: 0.2 },
  ];
  assert.throws(() => binaryCurve([...rows, { ...rows[0], score: 0.4 }]), /duplicate score row/);
  assert.throws(() => binaryCurve(rows.slice(0, 2)), /both label classes/);
  const result = binaryCurve(rows);
  assert.deepEqual(result.points.map(({ fpr, tpr }) => [fpr, tpr]), [[0, 0], [0, 0.5], [0.5, 1], [1, 1]]);
  assert.equal(result.auc, 0.875);
  assert.equal(result.pairAuc, result.auc);
  assert.match(result.tiePolicy, /half credit/);
  assert.deepEqual(binaryCurve([...rows].reverse()), result);
  receipt(t, result);
});

test('applicability: pin descriptor revision and distinguish range from provenance', t => {
  const result = applicabilityReceipt({ descriptorRevision: 'widget-width-r2', range: [1, 4] }, [
    { id: 'outside', value: 5, modelRevision: 'toy-r3' }, { id: 'inside-boundary', value: 4 },
  ]);
  assert.deepEqual(result, { descriptorRevision: 'widget-width-r2', range: [1, 4], rows: [
    { id: 'outside', value: 5, modelRevision: 'toy-r3', applicability: 'extrapolative', provenance: 'recorded', validated: false },
    { id: 'inside-boundary', value: 4, modelRevision: null, applicability: 'in-range', provenance: 'unverified', validated: false },
  ] });
  receipt(t, result);
});

test('regression: reject two shared families, pin corrected splits and training-only mean', t => {
  const training = [
    { id: 'a1', family: 'a', outcome: 2 }, { id: 'a2', family: 'a', outcome: 2 },
    { id: 'b1', family: 'b', outcome: 6 }, { id: 'b2', family: 'b', outcome: 6 },
  ];
  const heldOut = [{ id: 'c1', family: 'c', outcome: 12, prediction: 11 }, { id: 'd1', family: 'd', outcome: 16, prediction: 13 }];
  assert.throws(() => familyRegression(training, heldOut.map((row, i) => ({ ...row, family: ['a', 'b'][i] }))), /family overlap: a, b/);
  const result = familyRegression(training, heldOut);
  assert.deepEqual(result.membership, {
    train: [{ id: 'a1', family: 'a' }, { id: 'a2', family: 'a' }, { id: 'b1', family: 'b' }, { id: 'b2', family: 'b' }],
    heldOut: [{ id: 'c1', family: 'c' }, { id: 'd1', family: 'd' }],
  });
  assert.equal(result.splitDigest, digest(result.membership));
  assert.equal(result.baseline, 4);
  assert.equal(result.baselineMae, 10);
  assert.equal(result.predictionMae, 2);
  receipt(t, result);
});

test('segmentation: reject subject overlap and invalid masks, then score scoped panoptic matching', t => {
  const grid = { shape: [2, 2], origin: [0, 0] };
  const labelMap = { revision: 'shapes-r1', labels: [{ id: 'board', parent: null }, { id: 'tile', parent: 'board' },
    { id: 'pin', parent: 'board' }, { id: 'blank', parent: null }] };
  const plan = { grid, labelMap };
  const train = [{ id: 'train', subject: 'group-a' }];
  const heldOut = [{ id: 'test', subject: 'group-b' }];
  const reference = { ...grid, masks: { board: [1, 1, 1, 0], tile: [1, 1, 1, 0], pin: [1, 1, 0, 0], blank: [0, 0, 0, 0] } };
  const prediction = { ...grid, masks: { ...reference.masks, tile: [1, 1, 0, 0], pin: [1, 0, 0, 0] } };
  assert.throws(() => segmentationReview(plan, train, [{ id: 'test', subject: 'group-a' }], reference, prediction), /subject overlap/);
  assert.throws(() => segmentationReview(plan, train, heldOut, reference, { ...prediction, shape: [1, 4] }), /geometry/);
  assert.throws(() => segmentationReview(plan, train, heldOut, reference,
    { ...prediction, masks: { ...prediction.masks, tile: [1, 1, 0, 1] } }), /child outside parent/);
  const result = segmentationReview(plan, train, heldOut, reference, prediction);
  assert.equal(result.labelMapRevision, 'shapes-r1');
  assert.equal(result.labelMapDigest, digest(labelMap));
  assert.deepEqual(result.rows.map(row => [row.id, row.iou, row.matched, row.score]), [
    ['board', 1, true, 1], ['tile', 2 / 3, true, 2 / 3], ['pin', 0.5, false, 0], ['blank', null, false, null],
  ]);
  near(result.score, 5 / 9);
  receipt(t, result);
});

test('volumes: reject subject leakage and shifted labels; separate scores and fail explanation sanity', t => {
  const grid = { shape: [2, 2, 2], origin: [0, 0, 0] };
  const train = [{ id: 'scan-1', subject: 'group-a' }];
  const heldOut = [{ id: 'scan-2', subject: 'group-b' }, { id: 'scan-3', subject: 'group-c' }];
  const reference = { ...grid, mask: [1, 1, 1, 0, 0, 0, 0, 0] };
  const prediction = { ...grid, mask: [1, 1, 0, 0, 0, 0, 0, 0] };
  const plan = { grid, train, heldOut, reference, prediction,
    scores: [{ id: 'scan-2', label: 1, score: 0.1 }, { id: 'scan-3', label: 0, score: 0.09 }],
    explanation: [0, 1], randomized: [0, 1] };
  assert.throws(() => volumeReview({ ...plan, heldOut: [{ id: 'scan-2', subject: 'group-a' }, heldOut[1]] }), /subject overlap/);
  assert.throws(() => volumeReview({ ...plan, reference: { ...reference, origin: [0, 0, 1] } }), /mask geometry/);
  const result = volumeReview(plan);
  assert.deepEqual(result.grid, grid);
  assert.equal(result.dice, 0.8);
  assert.equal(result.discriminationAuc, 1);
  near(result.calibrationBrier, 0.40905);
  const { upperExclusive, count, meanProbability, observedRate } = result.lowProbabilityBin;
  assert.deepEqual([upperExclusive, count, observedRate], [0.25, 2, 0.5]);
  near(meanProbability, 0.095);
  assert.equal(result.explanationSanity, 'failed-unchanged');
  assert.equal(result.independentValidation, 'unavailable');
  receipt(t, result);
});

test('attachments: reject a cycle and pin the punctuation policy before scoring labels', t => {
  const tokens = [{ id: 't1' }, { id: 't2' }, { id: 'punctuation', punctuation: true }];
  const gold = [{ id: 't1', head: 't2', label: 'tag' }, { id: 't2', head: 'root', label: 'main' },
    { id: 'punctuation', head: 't2', label: 'punct' }];
  assert.throws(() => attachmentReview(tokens, gold, [gold[0], { ...gold[1], head: 't1' }, gold[2]]), /cycle/);
  const result = attachmentReview(tokens, gold, [{ ...gold[0], label: 'wrong' }, gold[1], { ...gold[2], head: 't1' }]);
  assert.deepEqual(result, { policy: 'validate all nodes; exclude flagged punctuation from scoring',
    total: 2, unlabeled: 2, labeled: 1, uas: 1, las: 0.5 });
  receipt(t, result);
});
