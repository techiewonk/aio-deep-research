import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { comparePredictionOptions, reviewReadiness, reviewSpecification } from '../../skills/research-task-contracts/scripts/check-planning-review.mjs';
import { classifyPlanningAction, preflightOwnership } from '../../skills/research-task-contracts/scripts/check-planning-preflight.mjs';
import { reviewSliceParity, stageScreeningImport } from '../../skills/research-task-contracts/scripts/check-screening-import.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const pin = (kind, value) => {
  const bytes = Buffer.isBuffer(value) ? value : json(value);
  return { [`${kind}Bytes`]: bytes, [`${kind}Sha256`]: sha(bytes) };
};

const ledger = [{ id: 'moss', score: 2, decision: 'include' }, { id: 'fern', score: 1, decision: 'pending' }];

test('readiness traces an early analysis, retention conflict and missing quality oracle to their sources', () => {
  const source = (id, authority, line) => ({ id, revision: 'rev-a', locator: `${id}:${line}`, authority });
  const schema = source('column-register', 'schema steward', 4);
  const lab = source('lab-protocol', 'lab owner', 8);
  const archive = source('archive-policy', 'records officer', 3);
  const quality = source('quality-brief', 'requester', 2);
  const expectedHeader = ['sample', 'reading'];
  const schemaBytes = json({ header: expectedHeader });
  const rules = [{ id: 'lab-rule', days: 21, source: lab }, { id: 'archive-rule', days: 90, source: archive }];
  const observation = { sourceId: schema.id, revision: schema.revision, bytes: schemaBytes, inputHeader: expectedHeader };
  const analysis = { id: 'early-analysis', owner: 'analysis-owner', kind: 'schema', contract: { source: schema, expectedHeader }, observation };
  const retention = { id: 'retention-step', owner: 'records-owner', kind: 'retention', contract: { rules } };
  const accuracy = { id: 'quality-step', owner: 'review-owner', kind: 'quality', contract: { source: quality, risk: 'high', statement: 'Make the tally good.' } };
  assert.deepEqual(reviewReadiness([analysis, retention, accuracy]), [
    { id: 'early-analysis', status: 'blocked', blockers: [{ code: 'schema-unpinned',
      condition: { check: 'match-schema-source-revision-and-sha256', expectedSha256: null }, sources: [schema], owner: 'analysis-owner' }] },
    { id: 'retention-step', status: 'blocked', blockers: [{ code: 'retention-conflict',
      condition: { check: 'reconcile-retention-days-across-authorities', rules }, sources: [lab, archive], owner: 'records-owner' }] },
    { id: 'quality-step', status: 'blocked', blockers: [{ code: 'missing-quality-oracle',
      condition: { check: 'define-metric-and-finite-minimum', risk: 'high' }, sources: [quality], owner: 'review-owner' }] },
  ]);
  const pinned = { ...analysis, contract: { ...analysis.contract, sha256: sha(schemaBytes) } };
  assert.equal(reviewReadiness([{ ...pinned, observation: { ...observation, revision: 'rev-old' } }])[0].blockers[0].code, 'schema-unpinned');
  assert.equal(reviewReadiness([{ ...pinned, observation: { ...observation, inputHeader: ['reading', 'sample'] } }])[0].blockers[0].code, 'schema-header-mismatch');
  const settled = { ...retention, contract: { rules: rules.map(row => ({ ...row, days: 90 })) } };
  assert.deepEqual(reviewReadiness([pinned, settled, accuracy]).map(row => row.status), ['checks-match', 'checks-match', 'blocked']);
  const oracle = { metric: 'correct-count', minimum: 2 };
  const measurable = { ...accuracy, contract: { ...accuracy.contract, oracle }, observation: { metric: oracle.metric, value: 2 } };
  assert.equal(reviewReadiness([measurable])[0].status, 'checks-match');
});

test('a pinned import-to-finding spike exposes dropped ties and the dependent waits for its reviewer', () => {
  const spike = { id: 'plant-tally', revision: 'rev-spike', rows: [
    { id: 'alder', score: 9 }, { id: 'birch', score: 9 }, { id: 'cedar', score: 4 },
  ], expectedFindingIds: ['alder', 'birch'] };
  const f = pin('fixture', spike);
  const dependent = { id: 'publish-local-note', reviewer: 'review-owner', available: false };
  const input = { ...f, productionFindingIds: ['alder'], owner: 'slice-owner', dependent };
  assert.deepEqual(reviewSliceParity(input), {
    fixture: { id: 'plant-tally', revision: 'rev-spike', sha256: f.fixtureSha256 }, fixtureResult: ['alder', 'birch'], observed: ['alder'],
    parity: 'blocked', pickup: { owner: 'slice-owner', action: 'restore exact top-score tie set and rerun pinned fixture', missing: ['birch'] },
    dependent: { id: dependent.id, reviewer: dependent.reviewer, status: 'deferred', holds: ['parity-blocked', 'reviewer-unavailable'] },
  });
  const fixed = { ...input, productionFindingIds: ['birch', 'alder'] };
  assert.equal(reviewSliceParity(fixed).parity, 'matches');
  assert.deepEqual(reviewSliceParity(fixed).dependent.holds, ['reviewer-unavailable']);
  assert.equal(reviewSliceParity({ ...fixed, dependent: { ...dependent, available: true } }).dependent.status, 'checks-match');
  const changed = { ...spike, expectedFindingIds: ['alder'] };
  assert.throws(() => reviewSliceParity({ ...input, fixtureBytes: json(changed) }), /pin mismatch/);
  assert.throws(() => reviewSliceParity({ ...input, ...pin('fixture', changed) }), /oracle disagrees/);
});

test('spec joins conflicts to stable non-goals and tests the offline need without making the dashboard a criterion', () => {
  const criteria = [
    { id: 'ac-refresh', definition: 'Refresh counts for the reader.' },
    { id: 'ac-status', definition: 'Show one pending record.' },
  ];
  const cases = [{ id: 'refresh', criterionId: 'ac-refresh' }, { id: 'pending', criterionId: 'ac-status' }];
  const candidate = pin('candidate', Buffer.from('local counts: 1 pending, 1 included'));
  const receipt = (criterion, check) => ({ caseId: check.id, criterionId: criterion.id,
    criterionSha256: sha(Buffer.from(criterion.definition)), candidateSha256: candidate.candidateSha256, outcome: 'pass' });
  const traceInput = { ...pin('plan', { schemaVersion: 1, criteria, cases }), ...candidate,
    ...pin('receipt', { schemaVersion: 1, receipts: [receipt(criteria[0], cases[0])] }) };
  const input = { traceInput, effects: [{ id: 'ac-refresh', effects: ['network'] }, { id: 'ac-status', effects: [] }],
    nonGoals: [{ id: 'ng-offline', prohibits: 'network' }], request: { id: 'rq-dashboard', feature: 'dashboard',
      need: 'inspect-screening-counts', ...pin('ledger', ledger), expectedCounts: { pending: 1, include: 1, exclude: 0 } } };
  const report = reviewSpecification(input);
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.conflicts, [{ criterionId: 'ac-refresh', nonGoalId: 'ng-offline', effect: 'network' }]);
  assert.deepEqual(report.unverifiedCriterionIds, ['ac-status']);
  assert.deepEqual(report.increment, { requestId: 'rq-dashboard', need: 'inspect-screening-counts', deliverable: 'local-count-summary',
    effects: [], preservesNonGoalIds: ['ng-offline'], status: 'matches-fixture', observed: { pending: 1, include: 1, exclude: 0 },
    ledgerSha256: input.request.ledgerSha256 });
  const resolved = { ...input, effects: criteria.map(({ id }) => ({ id, effects: [] })),
    traceInput: { ...traceInput, ...pin('receipt', { schemaVersion: 1, receipts: criteria.map((criterion, i) => receipt(criterion, cases[i])) }) } };
  assert.equal(reviewSpecification(resolved).status, 'checks-match');
  assert.throws(() => reviewSpecification({ ...resolved, request: { ...input.request, id: 'ac-refresh' } }), /must not be a criterion/);
  const wrongCounts = reviewSpecification({ ...resolved, request: { ...input.request, expectedCounts: { pending: 0, include: 2, exclude: 0 } } });
  assert.equal(wrongCounts.status, 'blocked');
  assert.equal(wrongCounts.increment.status, 'unverified');
});

test('paired prediction options report both trade-offs and effects, and no option is proposed without matching independent evidence', () => {
  const holdout = pin('holdout', { preparedBy: 'label-owner', cases: [
    { id: 'pot-a', expected: true }, { id: 'pot-b', expected: false }, { id: 'pot-c', expected: true },
  ] });
  const predictions = values => values.map((predicted, i) => ({ id: `pot-${'abc'[i]}`, predicted }));
  const plan = { author: 'option-owner', prediction: 'Will the pot need watering by noon?', minimumCorrect: 2,
    holdoutSha256: holdout.holdoutSha256, options: [
      { id: 'fixed-rule', kind: 'baseline', tradeoff: 'Inspectable rule; misses one dry pot.', impactedResults: ['watering-list'], predictions: predictions([true, false, false]) },
      { id: 'richer-rule', kind: 'complex', tradeoff: 'Fits the held pots; needs another measurement.', impactedResults: ['watering-list', 'measurement-log'], predictions: predictions([true, false, true]) },
    ] };
  const input = { ...holdout, ...pin('comparison', plan) };
  const observation = { reviewer: 'check-owner', comparisonSha256: input.comparisonSha256, holdoutSha256: input.holdoutSha256,
    scores: [{ id: 'fixed-rule', correct: 2, mismatches: ['pot-c'] }, { id: 'richer-rule', correct: 3, mismatches: [] }] };
  const comparison = comparePredictionOptions(input);
  assert.equal(comparison.proposedOptionId, null);
  assert.deepEqual(comparison.results.map(({ id, tradeoff, impactedResults, correct, mismatches }) => ({ id, tradeoff, impactedResults, correct, mismatches })), [
    { id: 'fixed-rule', tradeoff: 'Inspectable rule; misses one dry pot.', impactedResults: ['watering-list'], correct: 2, mismatches: ['pot-c'] },
    { id: 'richer-rule', tradeoff: 'Fits the held pots; needs another measurement.', impactedResults: ['watering-list', 'measurement-log'], correct: 3, mismatches: [] },
  ]);
  for (const invalid of [{ ...observation, reviewer: plan.author }, { ...observation, reviewer: 'label-owner' },
    { ...observation, scores: [] }, { ...observation, comparisonSha256: sha(Buffer.from('older comparison')) }]) {
    assert.equal(comparePredictionOptions({ ...input, ...pin('verification', invalid) }).proposedOptionId, null);
  }
  const verified = comparePredictionOptions({ ...input, ...pin('verification', observation) });
  assert.equal(verified.verification, 'matching-independent-fixture-record');
  assert.equal(verified.proposedOptionId, 'fixed-rule');
});

test('screening brief enforces measurable dedupe, no exclusion, atomic malformed handling and exact sign-off scope', () => {
  const input = { ...pin('ledger', ledger), ...pin('import', [{ id: 'moss', score: 9 }, { id: 'clover', score: 3 }, { id: 'clover', score: 7 }]),
    scope: { id: 'screening-import', owner: 'ledger-owner', revision: 'rev-a' } };
  const staged = stageScreeningImport(input);
  assert.deepEqual(staged.brief, { goal: { id: 'deduplicate-records', measure: 'one-row-per-id' }, nonGoal: { id: 'automated-exclusion', allowed: false } });
  assert.equal(staged.duplicates, 2);
  assert.equal(staged.added, 1);
  assert.deepEqual(staged.candidateBytes, json([...ledger, { id: 'clover', score: 3, decision: 'pending' }]));
  assert.deepEqual(staged.signoffRequired, { ...input.scope, decision: 'approve-screening-import', ledgerSha256: input.ledgerSha256,
    importSha256: input.importSha256, candidateSha256: sha(staged.candidateBytes) });
  assert.equal(staged.scopeMatch, false);
  const wrongScope = { ...staged.signoffRequired, revision: 'rev-old' };
  assert.equal(stageScreeningImport({ ...input, signoff: wrongScope }).scopeMatch, false);
  const exact = stageScreeningImport({ ...input, signoff: staged.signoffRequired });
  assert.equal(exact.scopeMatch, true);
  assert.equal(exact.status, 'held-for-scoped-owner-signoff');
  const malformed = [{ id: 'hazel', score: 5 }, { id: 'ivy', score: 0, decision: 'exclude' }];
  const rejected = stageScreeningImport({ ...input, ...pin('import', malformed), signoff: staged.signoffRequired });
  assert.equal(rejected.status, 'invalid-import');
  assert.equal(rejected.scopeMatch, false);
  assert.deepEqual(rejected.candidateBytes, json(ledger));
  assert.deepEqual(input.ledgerBytes, json(ledger));
  assert.notStrictEqual(rejected.candidateBytes, input.ledgerBytes);
});

test('ownership checks normalized claims, current predecessor failures, stale receipts and cycles together', () => {
  const units = [
    { id: 'prepare', durationMinutes: 1, writePaths: ['toy/Counts.txt'], prerequisites: [] },
    { id: 'annotate', durationMinutes: 1, writePaths: ['toy/counts.txt'], prerequisites: [] },
    { id: 'summarize', durationMinutes: 1, writePaths: ['toy/summary.txt'], prerequisites: ['prepare'] },
  ];
  const binding = { revision: 'rev-a', subjectSha256: sha(Buffer.from('toy counts')), check: 'check-counts' };
  const plan = pin('plan', { schemaVersion: 1, requirements: [], slices: units.map(({ id }) => ({ id, owner: 'unit-owner', ...binding })) });
  const withReceipts = receipts => ({ ...plan, ...pin('receipt', { schemaVersion: 1, receipts }) });
  const collision = preflightOwnership({ units, ...withReceipts([]) });
  assert.equal(collision.status, 'blocked');
  assert.deepEqual(collision.parallelEligibleIds, []);
  assert.deepEqual(collision.writeConflicts, [{ taskIds: ['annotate', 'prepare'], writePaths: ['toy/counts.txt', 'toy/Counts.txt'] }]);
  const disjoint = [units[0], { ...units[1], writePaths: ['toy/note.txt'] }, units[2]];
  const failure = { id: 'counts-check', slice: 'prepare', ...binding, outcome: 'fail' };
  const failed = preflightOwnership({ units: disjoint, ...withReceipts([failure]) });
  assert.deepEqual(failed.writeConflicts, []);
  assert.deepEqual(failed.parallelEligibleIds, ['annotate']);
  assert.deepEqual(failed.blockedUnits, [{ unitId: 'summarize', blockers: [
    { unitId: 'prepare', reason: 'current-predecessor-failed', receiptId: 'counts-check' },
  ] }]);
  const stale = preflightOwnership({ units: disjoint, ...withReceipts([{ ...failure, revision: 'rev-old', outcome: 'pass' }]) });
  assert.equal(stale.blockedUnits[0].blockers[0].reason, 'current-predecessor-unverified');
  const passed = preflightOwnership({ units: disjoint, ...withReceipts([{ ...failure, outcome: 'pass' }]) });
  assert.deepEqual(passed.parallelEligibleIds, ['annotate', 'summarize']);
  const cycle = [{ ...disjoint[0], prerequisites: ['summarize'] }, ...disjoint.slice(1)];
  const rejected = preflightOwnership({ units: cycle, ...withReceipts([]) });
  assert.equal(rejected.status, 'blocked');
  assert.deepEqual(rejected.cycleBlockedTaskIds, ['prepare', 'summarize']);
  assert.deepEqual(rejected.parallelEligibleIds, []);
});

test('risk policy distinguishes local, canonical, restricted and public actions without conferring authority', () => {
  const actions = [
    ['local-draft', 'preview-only', 'inspect-reversible-diff', 'no-write'],
    ['scratch-transform', 'fixture-check-only', 'deterministic-fixture-check', 'isolated'],
    ['shared-canonical-change', 'independent-review-required', 'independent-review', 'serialized'],
    ['irreplaceable-overwrite', 'ask-before-overwrite', 'confirm-irreplaceable-target', 'serialized'],
    ['restricted-export', 'block-restricted-export', 'verify-export-scope-and-authority', 'no-write'],
    ['public-submit', 'block-external-submission', 'verify-public-destination-and-authority', 'no-write'],
  ];
  for (const [kind, disposition, verification, writePolicy] of actions) {
    const preview = kind === 'local-draft' ? { from: 'draft-a', to: 'draft-b' } : null;
    const scope = { id: 'edit-tally', revision: 'rev-a', target: 'toy-ledger', kind, ...(preview ?? {}) };
    const action = { ...scope, intent: preview ? 'ambiguous' : 'clear' };
    assert.equal(classifyPlanningAction(action).recordMatches, false);
    assert.equal(classifyPlanningAction(action, { ...scope, target: 'other-ledger' }).recordMatches, false);
    assert.deepEqual(classifyPlanningAction(action, scope), { kind, disposition, verification, writePolicy, preview,
      requiredScope: scope, recordMatches: true, authorization: 'not-established', executionAllowed: false });
  }
});
