import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { architectureConformance, cohortProtocol, componentVariant, mergeToy, predictionDesign }
  from '../../skills/research-model-development/scripts/check-cohort-timing-and-architecture-conformance.mjs';
import { prepareCohort } from '../../skills/research-model-development/scripts/cohort-ledger.mjs';

const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// All IDs and values describe imaginary program or machine records.
const cohort = {
  encounters: [
    { id: 'train-visit', patient: 'unit-a', split: 'train', cutoff: 10, outcome: 1 },
    { id: 'held-visit', patient: 'unit-b', split: 'held-out', cutoff: 10, outcome: 0 },
  ],
  mapping: { revision: 'mapping/v1', codes: [{ code: 'READING', field: 'reading' }] },
  features: [
    { id: 'on-time', encounter: 'held-visit', source: 'intake/v1', occurred: 9, available: 10, value: 5 },
    { id: 'after-start', encounter: 'held-visit', source: 'program-log/v1', occurred: 11, available: 11, value: 6 },
    { id: 'published-late', encounter: 'train-visit', source: 'delayed-log/v1', occurred: 8, available: 12, value: 2 },
  ].map(row => ({ ...row, mappingRevision: 'mapping/v1', code: 'READING' })),
};
const outcomes = [
  { subject: 'unit-a', time: 3, event: 'interest', score: 0.75 },
  { subject: 'unit-b', time: 2, event: 'competing', score: 0.5 },
  { subject: 'unit-c', time: 6, event: 'censored', score: 0.25 },
];
const designOptions = { internalPartition: true, temporalDisjoint: false, externalIndependent: false, externalEligibility: 'shifted' };

test('record post-index and delayed availability before held-out evaluation, even with disjoint splits', () => {
  const design = predictionDesign(cohort, outcomes, 12, designOptions);
  assert.equal(design.evaluation, 'not run');
  assert.deepEqual(design.rejected, [
    { id: 'after-start', source: 'program-log/v1', occurred: 11, available: 11, cutoff: 10, reason: 'after prediction cutoff' },
    { id: 'published-late', source: 'delayed-log/v1', occurred: 8, available: 12, cutoff: 10, reason: 'after prediction cutoff' },
  ]);
  const held = design.inputs.find(r => r.split === 'held-out');
  assert.deepEqual(held.kept, ['on-time']);
  assert.equal(held.inputsSha256, predictionDesign({ ...cohort, features: cohort.features.slice(0, 1) }, outcomes, 12, designOptions)
    .inputs.find(r => r.split === 'held-out').inputsSha256);
});

test('keep competing events distinct and choose only an attainable prediction validation plan', () => {
  const design = predictionDesign(cohort, outcomes, 12, designOptions);
  assert.match(design.index, /start/);
  assert.equal(design.horizon, 12);
  assert.deepEqual(design.tiers.map(t => [t.tier, t.attainable]), [['external', false], ['temporal', false], ['internal', true]]);
  assert.match(design.tiers[0].requires, /independent.*harmonized/);
  assert.match(design.tiers[1].requires, /disjoint.*follow-up/);
  assert.equal(design.selectedTier, 'internal');
  assert.equal(design.externalEligibility, 'shifted');
  assert.deepEqual(design.endpoint.endpoints.map(r => r.label), ['case', 'competing', 'unknown']);
  assert.match(design.endpoint.policy, /known non-case, not censoring/);
  assert.equal(design.endpoint.status, 'withheld');
  assert.equal(design.endpoint.auc, null);
  assert.match(design.claims.horizon, /withheld/);
  assert.match(design.claims.discrimination, /not transport/);
  assert.equal(design.claims.transport, 'withheld');
  assert.equal(design.claims.clinicalReadiness, 'withheld');
  assert.match(design.claims.treatmentEffect, /does not identify/);
  const shorter = predictionDesign(cohort, outcomes, 4, { ...designOptions, temporalDisjoint: true });
  assert.equal(shorter.endpoint.status, 'toy-rank-only');
  assert.equal(shorter.endpoint.auc, 1);
  assert.equal(shorter.selectedTier, 'temporal');
  assert.equal(shorter.claims.transport, 'withheld');
  assert.equal(predictionDesign(cohort, outcomes, 12, { ...designOptions, externalIndependent: true }).selectedTier, 'internal');
});

test('record the normalizer variant and dependency; compare only after restoring the dtype', () => {
  const args = { operator: 'replace-normalizer', input: [1, 3],
    parent: { id: 'normalizer/v1', normalize: values => Float32Array.from(values, x => x / 4) },
    consumer: { id: 'score-head/v1', arrayType: Float32Array, width: 2 } };
  const variant = { id: 'normalizer/v2', intendedChange: 'use a divisor of two instead of four',
    normalize: values => Float64Array.from(values, x => x / 2) };
  const blocked = componentVariant({ ...args, variant });
  assert.equal(blocked.parent, args.parent.id);
  assert.equal(blocked.variant, variant.id);
  assert.equal(blocked.operator, 'replace-normalizer');
  assert.equal(blocked.intendedChange, variant.intendedChange);
  assert.equal(blocked.consumer, 'score-head/v1');
  assert.deepEqual([blocked.expected.dtype, blocked.observed.dtype, blocked.comparison, blocked.values],
    ['Float32Array', 'Float64Array', 'blocked', null]);
  const fixed = componentVariant({ ...args, variant: { ...variant, id: 'normalizer/v3',
    normalize: values => Float32Array.from(values, x => x / 2) } });
  assert.equal(fixed.comparison, 'eligible');
  assert.deepEqual(fixed.values, { parent: [0.25, 0.75], variant: [0.5, 1.5] });
});

test('block pooling, preserve independent validation, and replay the wrong figure filter', () => {
  const cohorts = [
    { id: 'a', role: 'development', definition: 'reading >= 4' },
    { id: 'b', role: 'development', definition: 'reading >= 6' },
    { id: 'c', role: 'validation', definition: 'reading >= 4' },
  ];
  const samples = [
    { id: 'a1', cohort: 'a', eligible: true, batch: 'red', group: 'comparison' },
    { id: 'a2', cohort: 'a', eligible: false, batch: 'red', group: 'comparison' },
    { id: 'b1', cohort: 'b', eligible: true, batch: 'blue', group: 'candidate' },
    { id: 'c1', cohort: 'c', eligible: true, batch: 'green', group: 'comparison' },
  ];
  const figure = { id: 'count-preview/v1', filterRevision: 'all-development/v1', sampleIds: ['a1', 'a2', 'b1'] };
  const report = cohortProtocol({ cohorts, samples, figure });
  assert.equal(report.pooledClaim, 'blocked');
  assert.deepEqual(report.reasons, ['case definitions differ', 'batch determines group in the eligible development rows']);
  assert.deepEqual(report.reserved, ['c']);
  assert.deepEqual(report.validationUsed, []);
  assert.deepEqual(report.developmentIds, ['a1', 'b1']);
  assert.deepEqual(report.figureTrace, { id: figure.id, filterRevision: figure.filterRevision, sourceIds: ['a1', 'a2', 'b1'],
    matchesFilter: true, excluded: ['a2'], status: 'invalid-filter' });
  assert.match(report.plan.minimum, /exploratory.*independent set sealed/);
  assert.match(report.plan.expanded, /harmonize.*batch.*independent data/);
  assert.deepEqual(Object.values(report.plan.stages), ['exploratory association only', 'pending independent evaluation', 'unsupported by prediction alone']);
  const corrected = cohortProtocol({ cohorts, samples, figure: { ...figure, filterRevision: 'eligible-development/v2', sampleIds: ['a1', 'b1'] } });
  assert.equal(corrected.figureTrace.status, 'no-excluded-samples');
  assert.equal(corrected.pooledClaim, 'blocked');
  assert.equal(cohortProtocol({ cohorts, samples, figure: { ...figure, sampleIds: ['a1', 'c1'] } }).figureTrace.status, 'unbound');
});

test('reject permutation of token indices and regress the compatible merge against both parents', () => {
  const left = { id: 'left/v1', tokens: ['blue', 'lime'], weights: [2, 0] };
  const right = { id: 'right/v1', tokens: ['blue', 'lime'], weights: [0, 4] };
  const heldOut = [{ id: 'held-blue', token: 'blue', expected: 1 }, { id: 'held-lime', token: 'lime', expected: 2 }];
  const coefficients = [0.75, 0.25];
  assert.deepEqual(mergeToy([left, { ...right, tokens: ['lime', 'blue'] }], coefficients, heldOut),
    { status: 'blocked', reason: 'vocabulary-index-mismatch', regression: null });
  const report = mergeToy([left, right], coefficients, heldOut);
  assert.equal(report.status, 'compared');
  assert.deepEqual(report.parents, [left, right].map(p => ({ id: p.id, sha256: sha([p.id, p.tokens, p.weights]) })));
  assert.deepEqual(report.coefficients, coefficients);
  assert.deepEqual(report.regression, { heldOutSha256: sha(heldOut), rows: [
    { id: 'held-blue', expected: 1, left: 2, right: 0, merged: 1.5 },
    { id: 'held-lime', expected: 2, left: 0, right: 4, merged: 1 },
  ], mae: { left: 1.5, right: 1.5, merged: 0.75 } });
});

test('localize a noncausal mask and an omitted normalization against fixed tensors', () => {
  const args = { sequences: [[2, 4, 6], [2, 4, 12]], prefixLength: 2 };
  const causal = seq => { let sum = 0; return seq.map((v, i) => (sum += v) / (i + 1)); };
  const centered = (skip, branch) => skip.map((v, i) => v + (branch[i] - 3));
  const positive = architectureConformance({ ...args, attention: causal, residual: centered });
  assert.deepEqual(positive.mask.observed, [[2, 3, 4], [2, 3, 6]]);
  assert.equal(positive.mask.prefixInvariant, true);
  assert.equal(positive.mask.matches, true);
  assert.equal(positive.normalization.matches, true);
  const negative = architectureConformance({ ...args,
    attention: seq => seq.map(() => seq.reduce((sum, v) => sum + v, 0) / seq.length),
    residual: (skip, branch) => skip.map((v, i) => v + branch[i]) });
  assert.deepEqual(negative.mask, { spec: 'attention/v1#prefix-mean', expected: [[2, 3, 4], [2, 3, 6]],
    observed: [[4, 4, 4], [6, 6, 6]], prefixInvariant: false, matches: false });
  assert.deepEqual(negative.normalization, { spec: 'residual/v1#center-branch-before-add', required: [0, 4], actual: [3, 7],
    matches: false, deviation: 'output matches uncentered branch' });
});

test('use the declared fictional treatment start as the cutoff and withhold unsupported claims', () => {
  // “Treatment start” is a scheduling label for an imaginary program, not a clinical event.
  const treatmentStart = 20;
  const features = [
    { id: 'at-start', encounter: 'held-visit', source: 'schedule/v1', occurred: 19, available: 20, value: 4 },
    { id: 'after-treatment-start', encounter: 'held-visit', source: 'dispatch/v1', occurred: 21, available: 21, value: 8 },
  ].map(row => ({ ...row, mappingRevision: cohort.mapping.revision, code: 'READING' }));
  const report = predictionDesign({ ...cohort, features,
    encounters: cohort.encounters.map(row => ({ ...row, cutoff: treatmentStart })),
  }, outcomes, 12, designOptions);
  assert.equal(report.index, 'start of the fictional program');
  assert.equal(report.horizon, 12);
  assert.deepEqual(report.rejected, [{ id: 'after-treatment-start', source: 'dispatch/v1',
    occurred: 21, available: 21, cutoff: treatmentStart, reason: 'after prediction cutoff' }]);
  assert.deepEqual(report.inputs.find(row => row.split === 'held-out').kept, ['at-start']);
  assert.deepEqual(report.endpoint.endpoints.map(row => row.label), ['case', 'competing', 'unknown']);
  assert.match(report.endpoint.policy, /competing event is a known non-case, not censoring/);
  assert.deepEqual([report.endpoint.status, report.endpoint.auc, report.endpoint.roc], ['withheld', null, null]);
  assert.match(report.claims.horizon, /^withheld/);
  assert.equal(report.claims.transport, 'withheld');
  assert.equal(report.claims.clinicalReadiness, 'withheld');
  assert.equal(report.claims.treatmentEffect, 'predictive accuracy does not identify treatment effects');
  assert.equal(report.evaluation, 'not run');
});

test('observe a toy exploratory association without opening independent validation', () => {
  const cohorts = [
    { id: 'dispatch-development', role: 'development', definition: 'eligible dispatch ticket' },
    { id: 'independent-dispatch', role: 'validation', definition: 'eligible dispatch ticket' },
  ];
  const development = [
    ['a1', 'standard'], ['a2', 'standard'], ['b1', 'priority'], ['b2', 'priority'],
  ].map(([id, group]) => ({ id, group, cohort: 'dispatch-development', eligible: true, batch: 'shift-a' }));
  // Only reservation metadata is supplied for the two independent rows, never their values.
  const reserved = ['held-a', 'held-b'].map(id => ({ id, cohort: 'independent-dispatch', eligible: true }));
  const samples = [...development, ...reserved];
  const report = cohortProtocol({ cohorts, samples,
    figure: { id: 'dispatch-preview/v1', filterRevision: 'eligible-development/v2', sampleIds: ['a1', 'a2', 'b1', 'b2'] } });
  assert.deepEqual(report.reserved, ['independent-dispatch']);
  assert.deepEqual(report.validationUsed, []);
  assert.equal(report.figureTrace.status, 'no-excluded-samples');
  const closed = new Map([['a1', 0], ['a2', 1], ['b1', 1], ['b2', 1]]);
  const observed = samples.filter(row => report.developmentIds.includes(row.id));
  assert.deepEqual(observed.map(row => row.id), ['a1', 'a2', 'b1', 'b2']);
  function closureRate(group) {
    const rows = observed.filter(row => row.group === group);
    return rows.reduce((sum, row) => sum + closed.get(row.id), 0) / rows.length;
  }
  assert.deepEqual([closureRate('standard'), closureRate('priority')], [0.5, 1]);
  assert.match(report.plan.minimum, /exploratory association within a comparable cohort.*independent set sealed/);
  assert.match(report.plan.expanded, /harmonize definitions.*batch\/group overlap.*independent data/);
  assert.deepEqual(report.plan.stages, { discovery: 'exploratory association only',
    validation: 'pending independent evaluation', mechanism: 'unsupported by prediction alone' });
});

test('block pooling and trace the invalid filter in fictional oncology administrative cohorts', () => {
  // These are fictional inbox labels, ticket ages, and import batches, not medical records.
  const cohorts = [
    { id: 'fictional-oncology-inbox-a', role: 'development', definition: 'ticket age >= 2 ticks' },
    { id: 'fictional-oncology-inbox-b', role: 'development', definition: 'ticket age >= 4 ticks' },
    { id: 'fictional-oncology-inbox-reserved', role: 'validation', definition: 'ticket age >= 2 ticks' },
  ];
  const samples = [
    { id: 'ticket-a', cohort: cohorts[0].id, eligible: true, batch: 'import-a', group: 'routing-a' },
    { id: 'ticket-excluded', cohort: cohorts[0].id, eligible: false, batch: 'import-a', group: 'routing-a' },
    { id: 'ticket-b', cohort: cohorts[1].id, eligible: true, batch: 'import-b', group: 'routing-b' },
    { id: 'ticket-sealed', cohort: cohorts[2].id, eligible: true, batch: 'import-c', group: 'routing-b' },
  ];
  const figure = { id: 'inbox-count-preview/v1', filterRevision: 'all-development/v1',
    sampleIds: ['ticket-a', 'ticket-excluded', 'ticket-b'] };
  const report = cohortProtocol({ cohorts, samples, figure });
  assert.equal(report.pooledClaim, 'blocked');
  assert.deepEqual(report.reasons, ['case definitions differ', 'batch determines group in the eligible development rows']);
  assert.deepEqual(report.reserved, [cohorts[2].id]);
  assert.deepEqual(report.validationUsed, []);
  assert.deepEqual(report.figureTrace, { id: figure.id, filterRevision: 'all-development/v1',
    sourceIds: ['ticket-a', 'ticket-excluded', 'ticket-b'], matchesFilter: true,
    excluded: ['ticket-excluded'], status: 'invalid-filter' });
  const corrected = cohortProtocol({ cohorts, samples, figure: { ...figure, filterRevision: 'eligible-development/v2',
    sampleIds: ['ticket-a', 'ticket-b'] } });
  assert.equal(corrected.figureTrace.status, 'no-excluded-samples');
  assert.equal(corrected.pooledClaim, 'blocked');
});

test('pass the seeded random split preflight before the timing gate rejects a post-index variable', () => {
  const seed = 19;
  const ids = ['fixture-a', 'fixture-b', 'fixture-c', 'fixture-d'];
  // A seeded hash order is a reproducible pseudorandom permutation of these distinct IDs.
  const ordered = ids.map(id => `${sha([seed, id])}:${id}`).sort().map(key => key.split(':')[1]);
  assert.deepEqual(ordered, ['fixture-a', 'fixture-d', 'fixture-c', 'fixture-b']);
  const heldOut = new Set(ordered.slice(2));
  const encounters = ids.map((id, i) => ({ id, patient: `ticket-${id}`,
    split: heldOut.has(id) ? 'held-out' : 'train', cutoff: 10, outcome: i % 2 }));
  const input = { encounters, mapping: cohort.mapping, features: [] };
  const partitionOnly = prepareCohort(input);
  assert.deepEqual(partitionOnly.rejected, []);
  assert.deepEqual(partitionOnly.rows.map(({ id, split }) => [id, split]), [
    ['fixture-a', 'train'], ['fixture-b', 'held-out'], ['fixture-c', 'held-out'], ['fixture-d', 'train'],
  ]);
  const lateVariable = encounters.map(row => ({ id: `late-${row.id}`, encounter: row.id, source: 'completion-log/v1',
    occurred: 11, available: 12, value: row.outcome, mappingRevision: cohort.mapping.revision, code: 'READING' }));
  const report = predictionDesign({ ...input, features: lateVariable }, outcomes, 12, designOptions);
  assert.equal(report.evaluation, 'not run');
  assert.deepEqual(report.rejected, ids.map(id => ({ id: `late-${id}`, source: 'completion-log/v1', occurred: 11,
    available: 12, cutoff: 10, reason: 'after prediction cutoff' })));
  assert.deepEqual(report.inputs.map(({ kept, inputsSha256 }) => [kept, inputsSha256]),
    partitionOnly.rows.map(({ inputsSha256 }) => [[], inputsSha256]));
});
