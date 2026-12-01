import assert from 'node:assert/strict';
import test from 'node:test';
import {
  exposureReceipt, subjectMaskReceipt, spatialHandoff, stagedValidation, tabularDiagnostics, moderationReceipt,
} from '../../../skills/research-model-evaluation/scripts/check-benchmark-exposure-and-staged-validation-receipts.mjs';

test('benchmark accuracy is recomputed by review outcome, not lexical similarity alone', () => {
  const checked = ['training', 'public-release'];
  const corpus = [
    { id: 't1', channel: 'training', text: 'count blue classroom tokens' },
    { id: 'r1', channel: 'public-release', text: 'sort library cards alphabetically' },
    { id: 'r2', channel: 'public-release', text: 'count paper clips now' },
  ];
  const benchmark = [
    { id: 'a', text: 'Count blue classroom tokens', checked, truth: 1, predicted: 1 },
    { id: 'b', text: 'sort library cards numerically', checked, truth: 1, predicted: 1 },
    { id: 'c', text: 'count paper clips yesterday', checked, truth: 1, predicted: 0 },
    { id: 'd', text: 'list room seats', checked: ['training'], truth: 1, predicted: 0 },
    { id: 'e', text: 'list room desks', checked, truth: 0, predicted: 0 },
    { id: 'f', text: 'count blue classroom buttons', checked, truth: 1, predicted: 0 },
  ];
  const reviews = [
    { itemId: 'a', sourceId: 't1', decision: 'confirmed', reason: 'same toy exercise' },
    { itemId: 'b', sourceId: 'r1', decision: 'confirmed', reason: 'toy revision retains the answer key' },
    { itemId: 'c', sourceId: 'r2', decision: 'rejected', reason: 'different tally day and reference result' },
  ];
  const { candidates, classified, groups } = exposureReceipt({ benchmark, corpus, reviews });
  assert.deepEqual(candidates.map(r => [r.itemId, r.sourceId, r.channel, r.match, r.similarity, r.decision, r.reason]), [
    ['a', 't1', 'training', 'exact', 1, 'confirmed', reviews[0].reason],
    ['b', 'r1', 'public-release', 'near', 0.6, 'confirmed', reviews[1].reason],
    ['c', 'r2', 'public-release', 'near', 0.6, 'rejected', reviews[2].reason],
    ['f', 't1', 'training', 'near', 0.6, 'pending', null],
  ]);
  assert.deepEqual(classified.map(r => [r.id, r.exposure]), [
    ['a', 'exposed'], ['b', 'exposed'], ['c', 'clean'], ['d', 'unknown'], ['e', 'clean'], ['f', 'unknown'],
  ]);
  assert.deepEqual(groups, { exposed: { count: 2, correct: 2, accuracy: 1 },
    clean: { count: 2, correct: 1, accuracy: 0.5 }, unknown: { count: 2, correct: 0, accuracy: 0 } });
  assert.throws(() => exposureReceipt({ benchmark, corpus, reviews: [...reviews, reviews[0]] }), /review ledger/);
});

test('toy exhibit-volume masks preserve hierarchy, geometry, and a subject-macro Dice denominator', () => {
  const grid = { shape: [2, 3, 1], origin: [0, 0, 0] };
  const empty = [0, 0, 0, 0, 0, 0];
  const leaf = [1, 0, 0, 0, 0, 0];
  const volume = (area, marker = empty) => ({ ...grid, masks: { area, marker } });
  const panel = {
    grid, labelMap: { revision: 'v1', labels: [{ id: 'area', parent: null }, { id: 'marker', parent: 'area' }] },
    train: [{ id: 'dev', subject: 'exhibit-dev' }], cases: [
      { id: 'held-a', subject: 'exhibit-a', reference: volume([1, 1, 1, 0, 0, 0], leaf),
        prediction: volume([1, 1, 0, 1, 0, 0], leaf) },
      { id: 'held-b', subject: 'exhibit-b', reference: volume(leaf), prediction: volume(empty) },
      { id: 'held-c', subject: 'exhibit-c', reference: volume(empty), prediction: volume(empty) },
    ],
  };
  const report = subjectMaskReceipt(panel);
  assert.equal(report.policy, 'omit jointly empty masks; one-sided empty scores zero; macro mean of nonempty classes then scored subjects');
  assert.deepEqual(report.subjects.map(r => r.classes.map(c => c.dice)), [[2 / 3, 1], [0, null], [null, null]]);
  assert.ok(Math.abs(report.subjects[0].dice - 5 / 6) < 1e-12);
  assert.ok(Math.abs(report.dice - 5 / 12) < 1e-12);
  assert.deepEqual(report.subjects.map(r => r.matching.score), [0.5, 0, null]);
  assert.equal(report.subjects[0].matching.policy, 'one instance per class; IoU > 0.5; omit jointly empty classes; equal class weights');
  const change = edit => { const copy = structuredClone(panel); edit(copy); return copy; };
  assert.throws(() => subjectMaskReceipt(change(p => { p.cases[0].prediction.shape = [3, 2, 1]; })), /geometry/);
  assert.throws(() => subjectMaskReceipt(change(p => { p.cases[0].prediction.masks.unknown = leaf; })), /class ID/);
  assert.throws(() => subjectMaskReceipt(change(p => { p.cases[0].prediction.masks.area[0] = 7; })), /binary mask/);
  assert.throws(() => subjectMaskReceipt(change(p => { p.cases[0].prediction.masks.marker = [0, 0, 0, 0, 0, 1]; })), /outside parent/);
  assert.throws(() => subjectMaskReceipt(change(p => { p.train[0].subject = 'exhibit-b'; })), /subject overlap/);
});

test('slide-region counts retain the source distinction even with a false measured label', () => {
  const model = { revision: 'counter-v2', licenseRevision: 'toy-terms-v1' };
  const regions = [{ id: 'north', xy: [3, 7] }, { id: 'south', xy: [11, 5] }];
  const rows = [
    { id: 'p1', region: 'north', origin: 'model', label: 'predicted', value: 10 },
    { id: 'p2', region: 'south', origin: 'model', label: 'measured', value: 12 },
    { id: 'm1', region: 'north', origin: 'independent-count', label: 'measured', value: 11 },
  ];
  const report = spatialHandoff({ model, regions, rows });
  assert.deepEqual(report.model, model);
  assert.deepEqual(report.records.map(r => [r.id, r.xy, r.evidenceType, r.provenance, r.issue]), [
    ['p1', [3, 7], 'predicted', model, null],
    ['p2', [11, 5], 'predicted', model, 'label disagrees with origin'],
    ['m1', [3, 7], 'measured', null, null],
  ]);
  assert.equal(report.records[1].declaredLabel, 'measured');
});

test('independent ranking is recorded separately from unavailable external probability calibration', () => {
  const development = ['room-a', 'room-b'];
  const discrimination = { ids: ['room-c', 'room-d'], auc: 0.75 };
  const report = stagedValidation({ development, discrimination });
  assert.deepEqual(report.stages.map(r => [r.stage, r.status]), [['internal-development', 'recorded'],
    ['independent-discrimination', 'recorded'], ['external-calibration', 'missing'], ['validated-use', 'withheld']]);
  assert.equal(report.stages[1].auc, 0.75);
  assert.match(report.stages[2].next, /separate target-cohort ledger/);
  assert.equal(report.validatedUse, false);
  const leaked = stagedValidation({ development, discrimination: { ...discrimination, ids: ['room-a'] } });
  assert.equal(leaked.stages[1].auc, null);
  assert.equal(leaked.stages[1].status, 'overlap');
});

test('tree receipts pin held-out metrics, plotted rank data, and class-specific OOB denominators', () => {
  const cls = { fit: 'ticket-class', split: 'held-a', kind: 'classify' };
  const reg = { fit: 'ticket-reg', split: 'held-b', kind: 'regress' };
  const lineage = ({ fit, split }) => ({ fit, split });
  const features = [
    { pages: 1, sheets: 2, noise: 7 }, { pages: 2, sheets: 4, noise: 1 },
    { pages: 3, sheets: 6, noise: 1 }, { pages: 4, sheets: 8, noise: 7 },
  ];
  const cases = (meta, truth, predict) => features.map((row, i) => ({ ...lineage(meta), truth: truth[i], predicted: predict(row) }));
  const gains = (meta, rows) => rows.map(([feature, gain]) => ({ ...lineage(meta), feature, gain }));
  // Fit leaf values at a predeclared stump split on separate fictional development tickets.
  const development = [{ pages: 1, sheets: 2 }, { pages: 4, sheets: 8 }];
  const fitStump = (feature, threshold, values) => {
    const branch = row => Number(row[feature] > threshold);
    const average = labels => labels.reduce((sum, x) => sum + x, 0) / labels.length;
    const leaves = [0, 1].map(side => average(values.filter((_, i) => branch(development[i]) === side)));
    const gain = values.reduce((sum, y, i) => sum + (y - average(values)) ** 2 -
      (y - leaves[branch(development[i])]) ** 2, 0);
    return { predict: row => leaves[branch(row)], gain };
  };
  const classStump = fitStump('pages', 2, [0, 1]);
  const regStump = fitStump('sheets', 4, [0, 4]);
  const classInput = { ...cls, rows: cases(cls, [0, 0, 0, 1], classStump.predict),
    importance: gains(cls, [['noise', 0], ['pages', classStump.gain], ['sheets', 0]]) };
  const regInput = { ...reg, rows: cases(reg, [1, 0, 2, 4], regStump.predict),
    importance: gains(reg, [['noise', 0], ['sheets', regStump.gain], ['pages', 0]]) };
  const plotRanks = names => names.map((feature, i) => ({ feature, rank: i + 1 }));
  const classPlot = plotRanks(['pages', 'noise', 'sheets']);
  const regPlot = plotRanks(['sheets', 'noise', 'pages']);
  const oob = (trees, decisions) => ({ trees, rows: decisions.map((predicted, i) =>
    ({ ...lineage(cls), id: `dev-${i}`, truth: +(i === 3), predicted })) });
  const classifier = tabularDiagnostics(classInput, classPlot, [oob(1, [0, null, 1, null]), oob(3, [0, 0, 1, 1])]);
  const regressor = tabularDiagnostics(regInput, regPlot);
  assert.deepEqual([classifier.metric, classifier.score, regressor.metric, regressor.score], ['accuracy', 0.75, 'MAE', 0.75]);
  assert.deepEqual(classifier.rank, classPlot.map(r => r.feature));
  assert.deepEqual(regressor.rank, regPlot.map(r => r.feature));
  assert.equal(classifier.importanceType, 'gain');
  assert.match(classifier.interpretation, /Not causal/);
  assert.deepEqual(classifier.oob, [
    { trees: 1, groups: [
      { group: 'minority', eligible: 1, observed: 0, errors: null, rate: null },
      { group: 'majority', eligible: 3, observed: 2, errors: 1, rate: 0.5 },
    ] },
    { trees: 3, groups: [
      { group: 'minority', eligible: 1, observed: 1, errors: 0, rate: 0 },
      { group: 'majority', eligible: 3, observed: 3, errors: 1, rate: 1 / 3 },
    ] },
  ]);
  assert.throws(() => tabularDiagnostics({ ...regInput, importance: classInput.importance.map(r => ({ ...r, split: reg.split })) }, regPlot), /importance lineage/);
  assert.throws(() => tabularDiagnostics(classInput, regPlot), /plotted rank mismatch/);
});

test('redacted prompt and output screens are evaluated independently', () => {
  const report = moderationReceipt([
    { id: 'redacted-1', prompt: { policyLabel: 'prompt-review', screenLabel: 'prompt-review' },
      output: { policyLabel: 'clear', screenLabel: null } },
    { id: 'redacted-2', prompt: { policyLabel: 'clear', screenLabel: 'clear' },
      output: { policyLabel: 'output-review', screenLabel: 'clear' } },
  ]);
  assert.deepEqual([report.prompt.observed, report.prompt.eligible, report.prompt.accuracy], [2, 2, 1]);
  assert.deepEqual([report.output.observed, report.output.eligible, report.output.accuracy], [1, 2, 0]);
  assert.deepEqual(report.output.records[0], { id: 'redacted-1', policyLabel: 'clear', screenLabel: null, disposition: 'unavailable' });
  assert.equal(report.prompt.records[0].disposition, 'prompt-review');
});
