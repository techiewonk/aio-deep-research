import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  scoreImageCohort, refineRule, freezeBank, scoreBank, comparePair, maskFromPrompts, checkMask,
  adjudicateToyRatings, attributionReceipt, annotateCitation, annotateClause, exactAnnotationScore,
  clusterReceipt, auditMetric, interventionReceipt, batchHandoff, compositionReceipt,
} from '../../skills/research-model-evaluation/scripts/check-frozen-reference-and-handoff-evidence.mjs';
import * as ruleBank from '../../skills/research-model-evaluation/scripts/frozen-rule-bank.mjs';
import * as activationControls from '../../skills/research-model-evaluation/scripts/activation-intervention-controls.mjs';

test('legacy and canonical method exports are identical', () => {
  assert.strictEqual(refineRule, ruleBank.refineRule);
  assert.strictEqual(freezeBank, ruleBank.freezeBank);
  assert.strictEqual(scoreBank, ruleBank.scoreBank);
  assert.strictEqual(interventionReceipt, activationControls.interventionReceipt);
});

const clone = structuredClone;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

test('20d36999: gate a new-domain image cohort before scoring pinned held-out pixels', () => {
  const geometry = { frame: 'grid-A', size: [2, 2], affine: [[1, 0, 0], [0, 2, 0], [0, 0, 1]] };
  const rows = [
    { id: 'train', patient: 'p1', split: 'dev', domain: 'old', geometry, truth: [0, 0, 1, 1], prediction: [1, 1, 0, 0] },
    { id: 'probe', patient: 'p2', split: 'held-out', domain: 'new', geometry, truth: [0, 1, 1, 0], prediction: [0, 1, 0, 0] },
  ];
  const probe = patch => [rows[0], { ...rows[1], ...patch }];
  assert.throws(() => scoreImageCohort(probe({ geometry: { ...geometry, affine: [[-1, 0, 1], [0, 2, 0], [0, 0, 1]] } }), geometry), /geometry mismatch/);
  assert.throws(() => scoreImageCohort(probe({ patient: 'p1' }), geometry), /cross-split patient/);
  assert.throws(() => scoreImageCohort(rows, geometry, { refit: true }), /not authorized/);
  assert.deepEqual(scoreImageCohort(rows, geometry), { metric: 'pixel accuracy', ids: ['probe'], correct: 3, denominator: 4, score: 0.75 });
});

test('0a6d5bfc 3b738f6a 5594c52a 93dd959a: refine on development, retain duplicate paths, freeze and recompute', () => {
  const { refineRule, freezeBank, scoreBank } = ruleBank;
  const dev = [{ id: 'd1', split: 'dev', x: 3, label: 1 }];
  const held = [[1, 0], [3, 1], [5, 1]].map(([x, label]) => ({ id: `h${x}`, split: 'held-out', x, label }));
  const base = { id: 'rule-a', min: 4, evidence: ['toy:catalog#1'], lineage: [] };
  const old = freezeBank('v1', [base], held);
  const cache = scoreBank(old);
  assert.equal(cache.rules[0].accuracy, 2 / 3);
  const revised = refineRule(base, 3, dev, 'toy:dev#d1');
  const duplicate = { id: 'rule-b', min: 3, evidence: ['toy:index#2'], lineage: [{ from: 'seed' }] };
  const rival = { id: 'rule-c', min: 5, evidence: ['toy:index#3'], lineage: [] };
  assert.throws(() => refineRule(revised, 2, held, 'toy:held#h1'), /development only/);
  assert.throws(() => freezeBank('v2', [revised, { ...rival, id: revised.id }], held), /duplicate candidate ID/);
  const frozen = freezeBank('v2', [revised, duplicate, rival], held);
  const expectedBank = { revision: 'v2', rules: [
    { id: 'rule-a', min: 3, paths: [
      { candidateId: 'rule-a', evidence: ['toy:catalog#1', 'toy:dev#d1'], lineage: [{ from: 4, developmentIds: ['d1'] }] },
      { candidateId: 'rule-b', evidence: ['toy:index#2'], lineage: [{ from: 'seed' }] },
    ] },
    { id: 'rule-c', min: 5, paths: [{ candidateId: 'rule-c', evidence: ['toy:index#3'], lineage: [] }] },
  ] };
  assert.equal(frozen.bankDigest, sha(expectedBank));
  const changedBank = clone(frozen);
  changedBank.bank.rules[0].min++;
  assert.throws(() => scoreBank(changedBank), /frozen inputs changed/);
  assert.deepEqual(scoreBank(frozen, { bankDigest: frozen.bankDigest, splitDigest: frozen.splitDigest, rules: [] }),
    scoreBank(frozen));
  assert.equal(frozen.bankDigest, sha(frozen.bank));
  assert.equal(frozen.splitDigest, sha(held));
  assert.equal(frozen.splitDigest, old.splitDigest);
  assert.notEqual(frozen.bankDigest, old.bankDigest);
  duplicate.evidence.push('not frozen');
  assert.throws(() => scoreBank(frozen, cache), /stale score cache/);
  assert.throws(() => scoreBank(freezeBank('v2', [revised, rival], held.slice(1)), scoreBank(freezeBank('v2', [revised, rival], held))), /stale score cache/);
  const tampered = clone(frozen);
  tampered.split[0].label = 1;
  assert.throws(() => scoreBank(tampered), /frozen inputs changed/);
  const { rules } = scoreBank(frozen);
  assert.deepEqual(rules.map(r => [r.id, r.predictions.map(p => p.id), r.predictions.map(p => p.predicted), r.accuracy]), [
    ['rule-a', ['h1', 'h3', 'h5'], [0, 1, 1], 1], ['rule-c', ['h1', 'h3', 'h5'], [0, 0, 1], 2 / 3],
  ]);
  assert.deepEqual(rules[0].paths, [
    { candidateId: 'rule-a', evidence: ['toy:catalog#1', 'toy:dev#d1'], lineage: [{ from: 4, developmentIds: ['d1'] }] },
    { candidateId: 'rule-b', evidence: ['toy:index#2'], lineage: [{ from: 'seed' }] },
  ]);
});

test('24aa52b6: distinguish rewording, negation and side without judging clinical correctness', () => {
  const reports = ['Visible on the left is the marker.', 'The left marker is not visible.', 'The right marker is visible.', 'No comment.']
    .map(text => comparePair('The left marker is visible.', text));
  assert.deepEqual(reports.map(r => [r.status, r.changes]), [
    ['paraphrase', []], ['inconsistent', ['visible']], ['inconsistent', ['side']], ['unresolved', []],
  ]);
  assert.ok(reports.every(r => r.limitation === 'Semantic agreement does not establish clinical correctness.' && !Object.hasOwn(r, 'clinicalVerdict')));
});

test('e45176ac: box and point generate source-grid toy mask; independent golden mask catches offset', () => {
  const source = { size: [4, 2], frame: 'top-left/xy', pixels: [0, 1, 1, 0, 1, 0, 0, 0] };
  const reference = { size: [4, 2], frame: 'top-left/xy', bits: [0, 1, 1, 0, 0, 0, 0, 0] };
  const mask = maskFromPrompts(source, { box: [1, 0, 2, 1], point: [1, 0] });
  assert.deepEqual(JSON.parse(JSON.stringify(mask)), reference);
  assert.deepEqual(checkMask(source, mask, reference), { intersection: 2, union: 2, iou: 1, status: 'exact' });
  assert.deepEqual(checkMask(source, { ...mask, bits: [0, 0, 1, 1, 0, 0, 0, 0] }, reference),
    { intersection: 1, union: 3, iou: 1 / 3, status: 'mismatch' });
  assert.throws(() => checkMask(source, { ...mask, size: [2, 4] }, reference), /frame or size/);
  assert.throws(() => checkMask(source, { ...mask, frame: 'other' }, reference), /frame or size/);
  assert.throws(() => maskFromPrompts(source, { box: [1, 0, 2, 1], point: [0, 1] }), /invalid shape prompt/);
});

test('1e9eec7e: synthetic adjudication projection only; no human rating observations', () => {
  const tasks = Array.from({ length: 12 }, (_, i) => ({ id: `T${String(i + 1).padStart(2, '0')}`, arm: i % 2 ? 'private-A' : 'private-B',
    ratings: { J1: { accuracy: 1, clarity: 1 }, J2: { accuracy: 1, clarity: i < 9 ? 0 : 1 } } }));
  const receipt = adjudicateToyRatings(tasks, ['J1', 'J2'], 0.75);
  assert.deepEqual(receipt, [
    { dimension: 'accuracy', agreement: 1, adjudication: null },
    { dimension: 'clarity', agreement: 0.25, adjudication: { judgeIds: ['J1', 'J2'], disagree: tasks.slice(0, 9).map(({ id }) => ({ taskId: id, ratings: [1, 0] })) } },
  ]);
  assert.ok(!JSON.stringify(receipt).includes('private-'));
});

test('acbee09d: compute reference sensitivity for two toy feature weights and flag causal wording', () => {
  const backgrounds = [{ id: 'B1', reference: [0, 0] }, { id: 'B2', reference: [2, 1] }];
  const receipt = attributionReceipt([3, 4], [2, -1], backgrounds, 'Feature one caused the difference.');
  assert.deepEqual(receipt.values, [{ ...backgrounds[0], contributions: [6, -4] }, { ...backgrounds[1], contributions: [2, -3] }]);
  assert.deepEqual(receipt.secondMinusFirst, [-4, 1]);
  assert.equal(receipt.flaggedCausalWording, true);
  assert.equal(attributionReceipt([3, 4], [2, -1], backgrounds, 'Contributions differ by reference.').flaggedCausalWording, false);
});

test('265a02d5: grade exact fictional citation spans, linked IDs and excerpt-only clause absence', () => {
  const cases = [{ id: 'amber-1', jurisdiction: 'Amberland', citation: '7 SYN 2' }, { id: 'opal-2', jurisdiction: 'Opalshire', citation: '7 SYN 2' }];
  const mentions = [{ text: 'Amberland: 7 SYN 2.', jurisdiction: 'Amberland' }, { text: 'Opalshire says 7 SYN 2.', jurisdiction: 'Opalshire' }, { text: 'See 7 SYN 2.' }];
  const actual = [...mentions.map(m => annotateCitation(cases, { ...m, citation: '7 SYN 2' })),
    annotateClause('Notice: deliver by hand.', 'renewal', 'Renewal:')];
  const gold = [{ span: [11, 18], caseId: 'amber-1', status: 'resolved' }, { span: [15, 22], caseId: 'opal-2', status: 'resolved' },
    { span: [4, 11], caseId: null, status: 'unresolved' }, { type: 'renewal', scope: 'excerpt', status: 'not present in excerpt', span: null }];
  assert.equal(exactAnnotationScore(actual, gold), 1);
  const changed = clone(actual);
  changed[0].span[0]++;
  changed[1].caseId = 'amber-1';
  changed[3].status = 'retrieval miss';
  assert.equal(exactAnnotationScore(changed, gold), 0.25);
});

test('32931237: rerun declared anchor resamples; stability, matrix and plot use the same sample IDs', () => {
  const samples = [['A', 0], ['B', 1], ['U', 5], ['C', 9], ['D', 10]].map(([id, x]) => ({ id, x }));
  const runs = [{ left: ['A'], right: ['C'] }, { left: ['B'], right: ['D'] }];
  const order = ['C', 'U', 'A', 'D', 'B'];
  const receipt = clusterReceipt(samples, runs, order);
  assert.deepEqual(clusterReceipt([...samples].reverse(), runs, order), receipt);
  assert.deepEqual(receipt.assignments, [[1, 1, 0, 1, 0], [1, 0, 0, 1, 0]]);
  assert.deepEqual(receipt.scores, order.map(id => ({ id, stability: id === 'U' ? 0.5 : 1 })));
  assert.deepEqual(receipt.matrix[1], [0.5, 1, 0.5, 0.5, 0.5]);
  assert.deepEqual(receipt.plot.split('\n'), ['  C U A D B', 'C # ~ . # .', 'U ~ # ~ ~ ~', 'A . ~ # . #', 'D # ~ . # .', 'B . ~ # . #']);
  assert.throws(() => clusterReceipt(samples, runs, ['C', 'U', 'A', 'D', 'D']), /axis mismatch/);
});

test('cf34a56a: both metrics reproduce, but the prediction-derived reference and denominator block one claim', () => {
  const predictions = [{ id: 'a', value: 1 }, { id: 'b', value: 0 }, { id: 'c', value: 1 }];
  const common = { metricId: 'accuracy', predictions, eligibleIds: ['a', 'b', 'c'] };
  const a = { ...common, claimId: 'claim-control', reference: { id: 'answer-key', parents: ['toy-independent-key'],
    rows: [{ id: 'a', value: 1 }, { id: 'b', value: 0 }, { id: 'c', value: 0 }] } };
  const b = { ...common, claimId: 'claim-selected', reference: { id: 'selected-from-predictions', parents: ['predictions'], rows: predictions.filter(row => row.id === 'a') } };
  const [control, bad] = [a, b].map(input => {
    const receipt = auditMetric(input);
    assert.deepEqual(auditMetric(clone(input)), receipt);
    return receipt;
  });
  assert.deepEqual([control.score, control.denominator, control.findings], [2 / 3, 3, []]);
  assert.deepEqual([bad.metricId, bad.claimId, bad.referenceId, bad.score, bad.ids, bad.expectedIds, bad.findings],
    ['accuracy', 'claim-selected', 'selected-from-predictions', 1, ['a'], ['a', 'b', 'c'], ['reference depends on predictions', 'eligible denominator mismatch']]);
});

test('1cdc0bc4: no-op applies same patch path and scores are tied to the exact layer and site', () => {
  const { interventionReceipt } = activationControls;
  assert.throws(() => interventionReceipt([2, 3], [Infinity, 1]), /no-op changed corrupted score/);
  const report = interventionReceipt([2, 3], [0, 1]);
  assert.deepEqual([report.cleanScore, report.corruptedScore], [7, 1]);
  assert.ok(Math.abs(report.noOp - report.corruptedScore) <= report.tolerance);
  assert.deepEqual(report.sites, [
    { layer: 'encode', site: 0, restored: 9, deltaFromCorrupted: 8 },
    { layer: 'read', site: 1, restored: -1, deltaFromCorrupted: -2 },
  ]);
  assert.match(report.interpretation, /no causal claim beyond this intervention/);
});

test('178ad058 adbe30fe: exact raw/corrected round-trip by ID, held-out labels separately from contrasts', () => {
  const bundle = { featureIds: ['f0', 'f1'], raw: [
    { id: 'dev', batch: 'B1', values: [10, 6], label: 'K', group: 'A' },
    { id: 'one', batch: 'B2', values: [3, 4], label: 'K', group: 'A' },
    { id: 'two', batch: 'B2', values: [1, 7], label: 'L', group: 'B' },
    { id: 'three', batch: 'B2', values: [2, 7], label: null, group: 'B' },
  ], corrected: [
    { id: 'dev', values: [2, 6], transfer: 'K', group: 'A' },
    { id: 'one', values: [1, 2], transfer: 'K', group: 'A' },
    { id: 'two', values: [0, 1], transfer: 'K', group: 'A' },
    { id: 'three', values: [2, 0], transfer: 'L', group: 'B' },
  ] };
  const reloaded = JSON.parse(JSON.stringify(bundle));
  reloaded.corrected.reverse();
  const result = batchHandoff(bundle, reloaded, 'B2');
  assert.deepEqual(result, { heldOut: 'B2', ids: ['one', 'two', 'three'], featureIds: ['f0', 'f1'],
    layers: { rawDigest: sha(bundle.raw), correctedDigest: sha(bundle.corrected) }, labelError: { denominator: 2, rate: 0.5 },
    groupPreservation: 2 / 3, uncertain: [{ id: 'three', transfer: 'L', status: 'unverified' }],
    exploratory: { status: 'descriptive only', featureId: 'f0', comparison: 'B minus A', meanDifference: 1.5 } });
  assert.throws(() => batchHandoff(bundle, { ...reloaded, featureIds: ['f1', 'f0'] }, 'B2'), /axis mismatch/);
  const changed = clone(reloaded);
  changed.raw[1].values[1]++;
  assert.throws(() => batchHandoff(bundle, changed, 'B2'), /layer mismatch: raw/);
  changed.raw[1].values[1]--;
  changed.corrected.pop();
  assert.throws(() => batchHandoff(bundle, changed, 'B2'), /layer mismatch: corrected/);
});

test('7b98bae9: canonicalize mineral parts, reject wrong unit, separate shifted errors', () => {
  const build = (id, family, parts, target, prediction, unit = 'toy-u') => ({ id, family, parts, target, prediction, unit });
  const result = compositionReceipt([
    build('q1', 'quartz-like', [['Si', 1], ['O', 2]], 3, 2),
    build('q2', 'quartz-like', [['O', 2], ['Si', 1]], 4, 5),
    build('calc', 'calcite-like', [['Ca', 1], ['C', 1], ['O', 3]], 7, 3),
    build('wrong', 'calcite-like', [['O', 3], ['Ca', 1], ['C', 1]], 80, 1, 'other-u'),
  ], { unit: 'toy-u', heldOutFamily: 'calcite-like' });
  assert.deepEqual(result.rejected, [{ id: 'wrong', reason: 'target unit mismatch' }]);
  assert.deepEqual(result.strata, { inDistribution: { values: [
    { id: 'q1', composition: 'O:2|Si:1', absoluteError: 1 }, { id: 'q2', composition: 'O:2|Si:1', absoluteError: 1 },
  ], mae: 1 }, shifted: { values: [{ id: 'calc', composition: 'C:1|Ca:1|O:3', absoluteError: 4 }], mae: 4 } });
});
