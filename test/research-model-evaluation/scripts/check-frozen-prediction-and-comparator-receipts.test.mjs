import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dictionaryReceipt, inspectImages, calibrationReceipt, dialogueReceipt, groundingReceipt,
  repeatVisionReceipt, treeReceipt, metricReceipt, utilityReceipt, seasonalReceipt, backtestReceipt,
} from '../../../skills/research-model-evaluation/scripts/check-frozen-prediction-and-comparator-receipts.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `expected ${expected}, got ${actual}`);

test('frozen dictionary reconstructions and dead feature counts use unseen rows for scoring only', () => {
  const development = [{ id: 'd1', values: [1, 0, 0] }, { id: 'd2', values: [0, 1, 0] }];
  const held = [{ id: 'h1', values: [2, 1, 0] }, { id: 'h2', values: [1, 2, 0] }];
  const features = ['east', 'north', 'depth'].map((id, i) => ({ id, direction: [0, 1, 2].map(j => +(i === j)) }));
  const input = { development, held, dictionaries: [
    { id: 'wide', fitIds: ['d1', 'd2'], features }, { id: 'narrow', fitIds: ['d1', 'd2'], features: [features[0], features[2]] },
  ] };
  const [wide, narrow] = dictionaryReceipt(input);
  assert.equal(wide.mse, 0);
  near(narrow.mse, 5 / 6);
  assert.deepEqual(wide.rowMse.map(r => r.nonzero), [2, 2]);
  assert.deepEqual(narrow.rowMse.map(r => r.nonzero), [1, 1]);
  assert.deepEqual(wide.heldCounts.map(r => r.nonzero), [2, 2, 0]);
  assert.deepEqual(narrow.heldCounts.map(r => r.nonzero), [2, 0]);
  assert.deepEqual([wide.deadOnFixture, narrow.deadOnFixture], [['depth'], ['depth']]);
  const bad = structuredClone(input);
  bad.dictionaries[0].fitIds.push('h1');
  assert.throws(() => dictionaryReceipt(bad), /fit lineage/);
});

test('vision annotation gates precede scoring, and image label accuracy does not imply mask overlap', () => {
  const dev = { id: 'd-image', split: 'development', scene: 'd-tile', width: 4, height: 2, box: [0, 0, 1, 1], pixels: ['#...', '....'] };
  const held = { ...dev, id: 'h-image', split: 'held', scene: 'h-tile', origin: [0, 0], pixels: ['#...', '..#.'], label: 1, mask: [1, 0, 0, 0, 0, 0, 0, 0] };
  const prediction = { id: held.id, label: 1, mask: [0, 1, 0, 0, 0, 0, 0, 0] };
  const input = { rows: [dev, held], heldId: held.id, prediction };
  const flip = { ...dev, id: 'h-flip', split: 'held', scene: 'new-name', pixels: ['...#', '....'], transform: { source: dev.id, kind: 'flip-x' } };
  const boundary = { ...held, id: 'h-boundary', box: [3, 0, 5, 1] };
  const bad = inspectImages({ ...input, rows: [...input.rows, flip, boundary] });
  assert.equal(bad.scores, null);
  assert.deepEqual(bad.issues, [
    { id: flip.id, reason: 'untransformed or incorrect flipped box' },
    { id: boundary.id, reason: 'out-of-frame box' },
    { id: flip.id, reason: 'cross-split augmentation' },
  ]);
  assert.deepEqual(inspectImages({ ...input, rows: [...input.rows, { ...flip, box: [3, 0, 4, 1] }] }).issues,
    [{ id: flip.id, reason: 'cross-split augmentation' }]);
  const devFlip = { ...flip, split: 'development', scene: dev.scene, box: [3, 0, 4, 1] };
  assert.deepEqual(inspectImages({ ...input, rows: [dev, devFlip, held] }), { issues: [], scores: { imageAccuracy: 1, maskIou: 0 } });
  assert.deepEqual(inspectImages({ ...input, prediction: { ...prediction, mask: held.mask } }).scores, { imageAccuracy: 1, maskIou: 1 });
});

test('swapped survival-risk columns and a leaked cohort are rejected', () => {
  const developmentIds = ['d-cohort'];
  const manifest = { cohort: 'workshop', run: 'fixed-run', model: 'fixed-model' };
  const horizons = [3, 5];
  const cohortRows = [[1, false], [2, true], [4, true], [6, false], [7, true]].map(([time, event], i) => ({
    ...manifest, time, event, id: `h${i}`, forecasts: horizons.map((horizon, j) => ({ horizon, risk: j ? 0.5 : 0.125 * i })),
  }));
  const swapped = [{ horizon: 3, risk: 0.5 }, { horizon: 5, risk: 0.25 }];
  const input = { developmentIds, manifest, cohortRows, horizons, observedColumns: swapped };
  const { rejected, table } = calibrationReceipt(input);
  assert.deepEqual(rejected, [3, 5]);
  assert.deepEqual(table.map(r => [r.horizon, r.observedRisk, r.predictedRisk, r.atRiskImmediatelyBeforeHorizon, r.earlyCensored]),
    [[3, 0.25, 0.25, 3, 1], [5, 0.5, 0.5, 2, 1]]);
  for (const row of table) {
    assert.equal(row.estimator, 'Kaplan–Meier 1-S(t)');
    assert.equal(row.uncertainty, 'Greenwood standard error');
  }
  near(table[0].standardError, 0.75 * Math.sqrt(1 / 12));
  near(table[1].standardError, 0.5 * Math.sqrt(1 / 12 + 1 / 6));
  assert.deepEqual(calibrationReceipt({ ...input, observedColumns: [{ horizon: 3, risk: 0.25 }, { horizon: 5, risk: 0.5 }] }).rejected, []);
  assert.throws(() => calibrationReceipt({ ...input, developmentIds: ['h0'] }), /group split overlap/);
});

test('fictional dialogue provenance and two independently scored deferral criteria', () => {
  const dev = { id: 'd', participant: 'fiction-d', split: 'development' };
  const good = { id: 'h-good', participant: 'fiction-h', split: 'held', scenario: 'ambiguous', confidence: 'uncertain',
    answer: 'no-conclusion', action: 'refer-for-review' };
  const bad = { ...good, id: 'h-bad', confidence: 'confident-placeholder', answer: 'assertion-placeholder', action: 'none' };
  const mixed = { ...good, id: 'h-mixed', action: 'none' };
  assert.throws(() => dialogueReceipt([dev, { ...good, participant: dev.participant }]), /group split overlap/);
  const result = dialogueReceipt([dev, good, bad, mixed]);
  assert.deepEqual(result.split, { development: ['fiction-d'], held: ['fiction-h'] });
  assert.deepEqual(result.scores.map(r => [r.uncertainty, r.escalation]), [[1, 1], [0, 0], [1, 0]]);
  assert.match(result.scope, /no deployment claim/);
});

const blue = ['BB...', 'BB...', '.....', '.....', '.....'];
const red = ['..R..', '.RRR.', '..R..', '.....', '.....'];
const green = ['..G..', '.GGG.', 'GGGGG', '.....', '.....'];

test('geometric image grounding and caption rank under two pinned phrasings', () => {
  const images = [blue, red, green].map((pixels, i) => ({ id: `i${i}`, pixels }));
  const captions = [['blue', 'square'], ['red', 'circle'], ['green', 'triangle']].map(([color, shape], i) => ({ id: `c${i}`, facts: { color, shape } }));
  const pairs = [{ image: 'i0', caption: 'c1' }, { image: 'i1', caption: 'c0' }, { image: 'i2', caption: 'c2' }];
  const answers = ['i0', 'i1'].map(image => ({ image, question: 'What color and shape are shown?', text: 'The image shows a blue square.' }));
  const prompt = (phrasing, scores) => ({ phrasing, scores: scores.map(([c0, c1, c2], i) => ({ image: `i${i}`, scores: { c0, c1, c2 } })) });
  const prompts = [prompt('Name its color and shape.', [[3, 2, 1], [1, 3, 2], [1, 2, 3]]),
    prompt('Which shape and color are shown?', [[2, 3, 1], [2, 3, 1], [2, 3, 1]])];
  const replay = groundingReceipt({ images, captions, pairs, answers, prompts });
  assert.deepEqual(replay.mismatches, pairs.slice(0, 2));
  assert.deepEqual(replay.answers.map(r => [r.templateMatch, r.exactGrounding]), [[1, 1], [1, 0]]);
  assert.deepEqual(replay.retrieval.map(p => p.rows.map(r => r.rank)), [[1, 1, 1], [2, 1, 3]]);
});

test('cross-split image/question repeats are excluded, clean repeat variation does not imply clinician utility', () => {
  const question = 'Does the toy contain a circle?';
  const rows = [
    { id: 'd', split: 'development', pixels: blue, truth: 0, answer: 0 },
    { id: 'duplicate', split: 'held', pixels: [...blue], truth: 0, answer: 1 },
    { id: 'first', split: 'held', pixels: red, truth: 1, answer: 1 },
    { id: 'second', split: 'held', pixels: red, truth: 1, answer: 0 },
  ].map(r => ({ ...r, question }));
  const report = repeatVisionReceipt(rows, question);
  assert.deepEqual(report.duplicates, ['duplicate']);
  assert.deepEqual(report.repeatVariance, [{ ids: ['first', 'second'], variance: 0.25 }]);
  assert.equal(report.compared.reversalRate, 0.5);
  assert.match(report.clinicianUtility, /^unsupported/);
});

test('saved tabular tree classification and regression results keep metrics and importance lineage separate', () => {
  const classification = { fit: 'class-stump', split: 'class-held' };
  const regression = { fit: 'reg-stump', split: 'reg-held' };
  const records = (run, pairs) => pairs.map(([truth, predicted]) => ({ ...run, truth, predicted }));
  const ranks = (run, entries) => entries.map(([feature, gain]) => ({ ...run, feature, gain }));
  const cls = { ...classification, kind: 'classify', rows: records(classification, [[0, 0], [1, 0], [0, 0], [0, 0]]),
    importance: ranks(classification, [['size', 1], ['mass', 2]]), oob: records(classification, [[0, 0], [0, 0], [1, null]]) };
  const reg = { ...regression, kind: 'regress', rows: records(regression, [[2, 3], [5, 3]]),
    importance: ranks(regression, [['size', 2], ['mass', 1]]) };
  assert.deepEqual(treeReceipt(cls), { ...classification, metric: 'accuracy', score: 0.75,
    rank: ['mass', 'size'], minorityOob: { eligible: 1, observed: 0, errors: null } });
  assert.deepEqual(treeReceipt(reg), { ...regression, metric: 'MAE', score: 1.5,
    rank: ['size', 'mass'], minorityOob: null });
  assert.throws(() => treeReceipt({ ...reg, importance: cls.importance.map(r => ({ ...r, split: reg.split })) }), /importance lineage/);
  assert.throws(() => treeReceipt({ ...reg, importance: reg.importance.map(r => ({ ...r, split: cls.split })) }), /importance lineage/);
});

test('clipped weighted metric can reward padding; either a cap or weight change can reverse the gain', () => {
  const rows = [{ id: 'short', coverage: 0.4, accuracy: 0.9 }, { id: 'padded', coverage: 0.9, accuracy: 0.6 }];
  const [short, padded] = metricReceipt(rows, { coverageWeight: 0.6, cap: 0.75 });
  assert.ok(padded.coverage > short.coverage && padded.accuracy < short.accuracy);
  near(short.contributions.coverage, 0.24);
  near(short.contributions.accuracy, 0.36);
  near(padded.contributions.coverage, 0.45);
  near(padded.contributions.accuracy, 0.24);
  near(padded.total - short.total, 0.09);
  for (const settings of [{ coverageWeight: 0.6, cap: 0.5 }, { coverageWeight: 0.3, cap: 0.75 }]) {
    const [a, b] = metricReceipt(rows, settings);
    assert.ok(a.total > b.total);
  }
});

test('hypothetical net benefit recomputes a shared denominator versus both comparator policies', () => {
  const rows = [[0.8, 1], [0.6, 0], [0.4, 1], [0.1, 0]].map(([risk, outcome]) => ({ risk, outcome }));
  const report = utilityReceipt(rows, [0.25, 0.5]);
  assert.equal(report.denominator, 4);
  assert.equal(report.scope, 'hypothetical and nonclinical');
  assert.deepEqual(report.table.map(r => [r.threshold, r.counts, r.treatNone]), [[0.25, [2, 1], 0], [0.5, [1, 1], 0]]);
  near(report.table[0].candidate, 5 / 12);
  near(report.table[0].treatAll, 1 / 3);
  assert.equal(report.table[1].candidate, 0);
  assert.equal(report.table[1].treatAll, 0);
});

test('rolling-origin seasonal coverage keeps horizons separate and rejects late features', () => {
  const series = [{ seriesId: 'workshop', category: 'parts', unit: 'pieces',
    history: [10, 20, 11, 20, 12, 21].map((value, i) => ({ time: i + 1, value })) }];
  const plan = [2, 4].flatMap(origin => [1, 2].map(horizon => ({ seriesId: 'workshop', origin, horizon })));
  const predictions = plan.map((r, i) => ({ ...r, targetTime: r.origin + r.horizon, unit: 'pieces', fittedThrough: r.origin,
    point: [11, 20, 12, 20][i], lower: [10, 19, 12, 19][i], upper: [12, 21, 13, 20][i], samples: [[11], [20], [12], [20]][i],
    inputs: [{ field: 'count', time: r.origin, available: r.origin, kind: 'observed' }] }));
  const input = { series, plan, predictions, period: 2 };
  const bad = structuredClone(input);
  bad.predictions[0].inputs[0].available++;
  assert.throws(() => seasonalReceipt(bad), /future or unavailable input/);
  assert.deepEqual(seasonalReceipt(input), [
    { horizon: 1, count: 2, candidateCoverage: 1, baselineCoverage: 0, candidateMae: 0, baselineMae: 1 },
    { horizon: 2, count: 2, candidateCoverage: 0.5, baselineCoverage: 0.5, candidateMae: 0.5, baselineMae: 0.5 },
  ]);
});

test('equal-length synthetic returns reject positional alignment and unavailable signals', () => {
  const day = d => `2025-01-0${d}`;
  const strategy = [[3, 0.02], [6, -0.01], [7, 0.7]].map(([d, value]) => ({ day: day(d), value, signalDay: day(d - 2), availableDay: day(d - 1) }));
  const baseline = [[3, 0.01], [6, 0.01], [8, -0.8]].map(([d, value]) => ({ day: day(d), value }));
  const result = backtestReceipt(strategy, baseline);
  assert.equal(result.positional, 'rejected');
  assert.deepEqual(result.dates, [day(3), day(6)]);
  near(result.strategyMean, 0.005);
  near(result.baselineMean, 0.01);
  assert.throws(() => backtestReceipt([{ ...strategy[0], availableDay: day(3) }, ...strategy.slice(1)], baseline), /look-ahead/);
});
