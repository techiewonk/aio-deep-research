import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewTopicFeasibility } from '../../../skills/research-topic-feasibility/scripts/check-option-reversal-and-fallback-review.mjs';

const review = input => reviewTopicFeasibility({ revision: 'syn-paper-moon-v2', ...input });
const threshold = (measure, protocol, threshold) => ({ measure, protocol, threshold, operator: '>=' });
const byId = rows => Object.fromEntries(rows.map(row => [row.id, row]));

test('option brief links support and a falsifiable reversal, compares alternatives and excludes unlinked methods', () => {
  const premises = [
    { id: 'syn-box-limit', kind: 'constraint', status: 'verified', source: 'syn-drawer-rule', statement: 'Only one drawer is available.' },
    { id: 'syn-fold-saves-space', kind: 'premise', status: 'untested', source: 'syn-design-note', statement: 'Folded cards will fit in the drawer.' },
  ];
  const makeOption = (id, viability, objective, rationale, keys, weakest, cutoff) => ({
    id, viability, objective, rationale, premises: keys, weakestPremise: weakest,
    reversalCheck: { ...threshold('share that do not fit', `Try ten mock cards for ${id} in the drawer.`, cutoff), premise: weakest },
  });
  const options = [
    makeOption('syn-fold', 'viable', 'Keep sixty cards in one drawer.', 'Less space if the fold works.', premises.map(row => row.id), premises[1].id, 0.2),
    makeOption('syn-flat', 'rejected', 'Keep sixty cards flat.', 'The second drawer it requires is unavailable.', [premises[0].id], premises[0].id, 0.1),
  ];
  const methods = [{ id: 'syn-fold-trial', option: 'syn-fold' }, { id: 'syn-flat-trial', option: 'syn-flat' }, { id: 'syn-loose-method', option: null }];
  const input = { premises, options, methods, preferred: 'syn-fold' };
  const receipt = review({ optionReview: input });
  assert.equal(receipt.revision, 'syn-paper-moon-v2');
  assert.equal(receipt.schema, 'topic-feasibility-review/v1');
  assert.equal(receipt.authority, 'planning-only');
  const { entries, allocation, recommendation, rejectedAlternatives } = receipt.optionReview;
  assert.deepEqual(entries[0].support, premises);
  assert.equal(entries[0].objective, options[0].objective);
  assert.equal(entries[0].weakestPremise, premises[1].id);
  assert.deepEqual(recommendation, { option: 'syn-fold', status: 'conditional', reversalCheck: {
    ...options[0].reversalCheck, status: 'not-run', onThreshold: 'reconsider-recommendation',
  } });
  assert.deepEqual(rejectedAlternatives, [{ id: 'syn-flat', objective: options[1].objective, rationale: options[1].rationale }]);
  assert.deepEqual(allocation, [
    { method: 'syn-fold-trial', option: 'syn-fold', status: 'conditional-only' },
    { method: 'syn-flat-trial', option: 'syn-flat', status: 'unallocated-rejected' },
    { method: 'syn-loose-method', option: null, status: 'unallocated-orphan' },
  ]);
  const both = review({ optionReview: { ...input, options: [options[0], { ...options[1], viability: 'viable' }] } }).optionReview;
  assert.deepEqual(both.entries.map(row => [row.objective, row.weakestPremise, row.reversalCheck.premise, row.status]), [
    [options[0].objective, premises[1].id, premises[1].id, 'conditional'],
    [options[1].objective, premises[0].id, premises[0].id, 'eligible-for-review'],
  ]);
  assert.throws(() => review({ optionReview: { ...input, preferred: 'syn-flat' } }), /preferred viable option/);
});

const concept = {
  coherent: true, differentiation: 'differentiated', closestWork: 'syn-moon-catalog', distinctionEvidence: 'syn-format-comparison',
  access: 'granted', resourceFit: 'fits', scope: 'full', pilot: { check: 'syn-catalog-check', couldChangeIf: 'syn-coverage-found' },
};
const item = (id, overrides = {}, additions = {}) => ({ id, concept: { ...concept, ...overrides }, fields: [], ...additions });
const field = (id, availability, necessary = true) => ({ id, availability, necessary, evidence: 'syn-field-ledger' });

test('one shortlist distinguishes duplication, missing fields and internal-only prediction from external design eligibility', () => {
  const development = { id: 'syn-sandbox-clinic', availability: 'confirmed', independence: 'development', evidence: 'syn-fictional-cohort-index' };
  const prediction = item('syn-wait-prediction', {}, {
    fields: [field('syn-visit-duration', 'unavailable'), field('syn-wall-color', 'unavailable', false)],
    prediction: { development: development.id, cohorts: [development] },
  });
  const rows = byId(review({ shortlist: [
    item('syn-covered', { differentiation: 'duplicate', distinctionEvidence: null }),
    item('syn-field-blocked', {}, { fields: [field('syn-half-hour-marker', 'unavailable')] }),
    prediction,
  ] }).shortlist);
  assert.equal(rows['syn-covered'].disposition, 'stop');
  assert.equal(rows['syn-covered'].closestWork, concept.closestWork);
  assert.deepEqual(rows['syn-covered'].blockers, ['prior-coverage']);
  assert.equal(rows['syn-field-blocked'].disposition, 'hold');
  assert.deepEqual(rows['syn-field-blocked'].blockers, ['necessary-field-unavailable:syn-half-hour-marker']);
  assert.deepEqual(rows['syn-field-blocked'].missingFields, [{ id: 'syn-half-hour-marker', availability: 'unavailable', evidence: 'syn-field-ledger' }]);
  assert.deepEqual(rows[prediction.id].validation, { development: development.id, externalCandidates: [], eligibleExternalCohorts: [],
    design: 'internal-only', externalClaims: 'blocked-not-observed', missingData: ['independent-external-cohort', 'syn-visit-duration'] });
  const external = { ...development, id: 'syn-second-sandbox', independence: 'confirmed' };
  const withExternal = independence => review({ shortlist: [{ ...prediction, fields: [], prediction: {
    ...prediction.prediction, cohorts: [development, { ...external, independence }],
  } }] }).shortlist[0].validation;
  assert.equal(withExternal('overlap').design, 'internal-only');
  assert.deepEqual(withExternal('confirmed').eligibleExternalCohorts, [external.id]);
  assert.equal(withExternal('confirmed').externalClaims, 'blocked-not-observed');
});

test('variant gates hold for missing proof, core-function failure or missing recruitment even when a metric improves', () => {
  const prerequisite = { id: 'syn-print-queue', evidence: 'syn-queue-note', status: 'verified' };
  const task = threshold('cards sorted per minute gained', 'Compare the same mock deck with the baseline in matched trials.', 3);
  const benefit = { baseline: concept.closestWork, task, result: { delta: 4, evidence: 'syn-mock-speed-log' } };
  const core = { id: 'syn-label-retention', minimum: 98, observed: 99, evidence: 'syn-mock-count' };
  const recruitment = { status: 'authorized', evidence: 'syn-invite-rule', route: 'Mock club notice', measure: 'accepted invitations', target: 8 };
  const complete = { prerequisite, benefit, coreFunctions: [core], recruitment };
  const [duplicate, inaccessible, narrower, unproven, tradeoff] = review({ shortlist: [
    item('syn-duplicate', { differentiation: 'duplicate', distinctionEvidence: null }),
    item('syn-inaccessible', { access: 'denied' }),
    item('syn-narrower', { scope: 'narrower' }, { change: complete }),
    item('syn-new-fold', {}, { change: { ...complete, prerequisite: { ...prerequisite, status: 'unverified' }, benefit: { ...benefit, result: null } } }),
    item('syn-fast-stacker', {}, { change: { ...complete, coreFunctions: [{ ...core, observed: 93 }], recruitment: null } }),
  ] }).shortlist;
  assert.deepEqual([duplicate, inaccessible, narrower].map(row => row.disposition), ['stop', 'hold', 'narrow']);
  assert.equal(unproven.disposition, 'hold');
  assert.deepEqual(unproven.blockers, ['prerequisite-unverified', 'benefit-proof-required']);
  assert.deepEqual(unproven.proof, { ...task, baseline: concept.closestWork, status: 'required-not-run', result: null,
    passWhen: { operator: '>=', threshold: 3 }, failWhen: { operator: '<', threshold: 3 } });
  assert.equal(tradeoff.proof.status, 'declared-pass');
  assert.equal(tradeoff.disposition, 'hold');
  assert.deepEqual(tradeoff.blockers, ['core-function-below-minimum:syn-label-retention', 'no-authorized-recruitment-route']);
  const run = change => review({ shortlist: [item('syn-perturbation', {}, { change })] }).shortlist[0];
  assert.deepEqual(run({ ...complete, recruitment: null }).blockers, ['no-authorized-recruitment-route']);
  assert.deepEqual(run({ ...complete, coreFunctions: [{ ...core, observed: 93 }] }).blockers, ['core-function-below-minimum:syn-label-retention']);
  assert.deepEqual(run({ ...complete, benefit: { ...benefit, result: { ...benefit.result, delta: 2 } } }).blockers, ['benefit-below-target']);
  assert.equal(run(complete).disposition, 'review');
});

const register = {
  constraints: [
    { id: 'syn-consent', kind: 'requirement', status: 'verified', source: 'syn-mock-use-sheet', statement: 'First wave is for counts only.',
      scope: ['syn-followup'], removal: { mode: 'approval-only', dependency: 'syn-review-board', nextReview: '2030-05-19' } },
    { id: 'syn-tool', kind: 'preference', status: 'verified', source: 'syn-team-note', statement: 'Prefer the tally worksheet.', scope: ['syn-count'] },
    { id: 'syn-limit', kind: 'limit', status: 'unverified', source: 'syn-capacity-note', statement: 'The drawer scanner may time out at 500 rows.', scope: ['syn-lab-arm'] },
  ],
  resources: [
    { id: 'syn-public-counts', availability: 'confirmed', evidence: 'syn-public-inventory', authorizedUses: ['syn-describe'] },
    { id: 'syn-second-wave', availability: 'pending', evidence: 'syn-wave-inventory', authorizedUses: [] },
    { id: 'syn-lab', availability: 'pending', evidence: 'syn-lab-note', authorizedUses: [] },
    { id: 'syn-scanner', availability: 'unavailable', evidence: 'syn-equipment-note', authorizedUses: [] },
  ],
  branches: [
    { id: 'syn-count', use: 'syn-describe', resources: ['syn-public-counts'], design: 'Summarize the first wave only.', claim: 'Counts in the first wave.' },
    { id: 'syn-followup', use: 'syn-link-waves', resources: ['syn-public-counts', 'syn-second-wave'], design: 'Compare repeat visits over two waves.', claim: 'Change across waves.' },
    { id: 'syn-lab-arm', use: 'syn-calibrate', resources: ['syn-lab'], design: 'Calibrate in the mock lab.', claim: 'Calibration accuracy.' },
    { id: 'syn-scan-arm', use: 'syn-scan', resources: ['syn-scanner'], design: 'Scan the model cards.', claim: 'Scanning throughput.' },
  ],
  relaxations: [{ rule: 'syn-consent', branch: 'syn-followup' }],
  fallback: { from: 'syn-followup', to: 'syn-count', question: 'How many entries occur in the first wave?', reviewer: 'syn-reviewer' },
  importFailure: { resource: 'syn-restricted-import', permissionEvidence: 'syn-approval-not-on-file', expected: 'json-list', reported: 'json-record' },
};

test('constraint register preserves approval dependencies, applies scoped resource gates and packages a fallback without approval', () => {
  const out = review({ register }).register;
  assert.deepEqual(out.constraints.map(({ id, classification, source, scope }) => [id, classification, source, scope]), [
    ['syn-consent', 'binding', 'syn-mock-use-sheet', ['syn-followup']], ['syn-tool', 'preference', 'syn-team-note', ['syn-count']],
    ['syn-limit', 'assumption', 'syn-capacity-note', ['syn-lab-arm']],
  ]);
  const branches = byId(out.branches);
  const followup = branches['syn-followup'];
  assert.deepEqual(followup.binding[0].removal, { mode: 'approval-only', dependency: 'syn-review-board', nextReview: '2030-05-19', status: 'not-cleared' });
  assert.deepEqual(followup.blockers, [
    { resource: 'syn-public-counts', reason: 'use-not-authorized', evidence: 'syn-public-inventory' },
    { resource: 'syn-second-wave', reason: 'pending', evidence: 'syn-wave-inventory' },
  ]);
  assert.deepEqual(out.relaxations, [{ rule: 'syn-consent', branch: 'syn-followup', status: 'rejected' }]);
  assert.deepEqual(out.resources, register.resources);
  assert.deepEqual(out.branches.map(({ id, status }) => [id, status]), [
    ['syn-count', 'eligible-for-review'], ['syn-followup', 'held'], ['syn-lab-arm', 'deferred'], ['syn-scan-arm', 'dropped'],
  ]);
  assert.deepEqual(out.reduction, { ...register.fallback, kind: 'scoped-change', design: register.branches[0].design,
    claimCeiling: register.branches[0].claim, signOff: 'pending-not-approval' });
  const withoutRestriction = { ...register, constraints: register.constraints.slice(1), relaxations: [] };
  assert.equal(byId(review({ register: withoutRestriction }).register.branches)['syn-followup'].status, 'held');
  const unscoped = { ...register, fallback: { ...register.fallback, to: 'syn-followup' } };
  assert.throws(() => review({ register: unscoped }), /fallback scope/);
});

test('restricted import remains blocked when a probe on safe fictional data reproduces or rules out the format mismatch', () => {
  const diagnosis = reported => review({ register: { ...register, importFailure: { ...register.importFailure, reported } } }).register.diagnosis;
  const mismatch = diagnosis('json-record');
  assert.deepEqual(mismatch, { resource: 'syn-restricted-import', importStatus: 'blocked-no-permission', explanations: [
    { cause: 'missing-permission', status: 'declared-blocker', evidence: 'syn-approval-not-on-file' },
    { cause: 'format-mismatch', status: 'hypothesis-not-checked-on-import', expected: 'json-list', reported: 'json-record' },
  ], probe: { scope: 'fixed-synthetic-only', result: 'mismatch-reproduced' } });
  const matching = diagnosis('json-list');
  assert.equal(matching.probe.result, 'matches-expected');
  assert.equal(matching.importStatus, 'blocked-no-permission');
  assert.equal(diagnosis('unknown').probe.result, 'not-run-no-format');
});
