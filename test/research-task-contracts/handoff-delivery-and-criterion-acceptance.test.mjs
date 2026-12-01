import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  assessEscalation, assessSliceProofs, preflightRunbook, reconcileFixtureReferences,
  reconcileTopicBranches, reviewCloseout, reviewRoster, sampleFinding,
} from '../../skills/research-task-contracts/scripts/check-research-handoff-readiness-returns-and-closeout.mjs';
import { replayBundle } from '../../skills/research-task-contracts/scripts/check-pinned-task-event-lifecycle.mjs';
import {
  planDelegation, reconcileDelegation,
} from '../../skills/research-task-contracts/scripts/check-bounded-research-handoff.mjs';
import { analyzeDeliveryGraph } from '../../skills/research-task-contracts/scripts/delivery-graph-analysis.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => Buffer.from(JSON.stringify(value), 'utf8');

// Original roster/preflight: 7de82ce60a8156dbf4785d4c21c14bc36ad415ceba6a9dfdc91e834082bd599b
// 810d8a23c20121fb3f3fac4e88cdf6d8e390fa85f4ef08c23efc7567c40e35e1
// Consolidated handoff for all four rows: this preflight and the lifecycle replay below.
test('handoff preflight separates readiness, completion and attributed disagreements', () => {
  const lane = { revision: 'r2', laneMapSha256: sha('r2 lanes') };
  const approval = { revision: 'r1', laneMapSha256: sha('r1 lanes'), outcome: 'approved' };
  const preflight = { ...lane, status: 'available' };
  const roster = [{ workerId: 'reader-a', preflight }, { workerId: 'reader-b' }];
  const completed = { ...lane, workerId: 'reader-a', status: 'completed', receiptId: 'receipt-a', position: 'include' };
  const preliminary = { ...lane, workerId: 'reader-b', position: 'exclude' };
  const input = { ...lane, approval, roster, returns: [completed, preliminary] };
  const result = reviewRoster(input);
  assert.deepEqual(result, {
    approval: 'stale', readiness: 'blocked', dispatch: 'not-performed', synthesis: 'incomplete',
    workers: [
      { workerId: 'reader-a', preflight: 'available-in-record', completion: 'recorded', isolation: 'unverified' },
      { workerId: 'reader-b', preflight: 'unavailable', completion: 'unsubstantiated', isolation: 'unverified' },
    ],
    positions: [
      { workerId: 'reader-a', position: 'include', completion: 'recorded' },
      { workerId: 'reader-b', position: 'exclude', completion: 'unsubstantiated' },
    ],
    differentPositions: true,
  });
  const noSecondReturn = reviewRoster({ ...input, returns: [completed] });
  assert.deepEqual(noSecondReturn.positions, [result.positions[0]]);
  assert.equal(noSecondReturn.workers[1].completion, 'missing');
  assert.equal(noSecondReturn.differentPositions, false);
  assert.equal(reviewRoster({ ...input, approval: { ...lane, outcome: 'approved' } }).readiness, 'blocked');
  assert.equal(reviewRoster({ ...input, roster: [roster[0], { ...roster[1], preflight }] }).readiness, 'blocked');
});

// Original replays: a87f73d2e7013354051b4529c7742d68680f26287d7f4d1a846228592ab02e1d
// ceb206d847be6ad5fb3693f47df698a9768614bf4018e85e4dd3dee2bec1851c
test('delivery logs original recipient and relay without treating a late return or ack as acceptance', () => {
  const task = 'sample-handoff';
  const events = [];
  const add = (revision, type, fields = {}) => events.push({ task, revision, type, ...fields }) - 1;
  const replay = () => {
    const bytes = json({ schemaVersion: 1, events });
    return replayBundle(bytes, sha(bytes));
  };
  const owner = 'recorder';
  const decisionOwner = 'editor';
  const v1 = 'first tally';
  const v2 = 'corrected tally';
  const subject1 = sha(v1);
  const subject2 = sha(v2);
  const route1 = { recipient: 'original-requester', relay: 'first-lead' };
  const route2 = { recipient: 'original-requester', relay: 'current-lead' };
  const start = revision => {
    add(revision, 'acknowledge', { owner });
    add(revision, 'start', { observer: 'witness' });
    add(revision, 'complete');
  };
  const close = (revision, content, subject) => {
    add(revision, 'artifact', { content });
    const reviewIndex = add(revision, 'review', { reviewer: 'checker', subject, outcome: 'pass' });
    add(revision, 'disposition', { actor: decisionOwner, subject, reviewIndex });
    add(revision, 'close');
  };
  add(1, 'plan', { decisionOwner, subject: subject1, maxAttempts: 2 });
  add(1, 'claim', { owner });
  start(1);
  add(1, 'continue', { version: 1, ...route1 }); // Keep revision 1's original route pending.
  close(1, v1, subject1);
  add(2, 'reopen', { owner, subject: subject2, reason: 'Tally changed' });
  start(2);
  add(2, 'continue', { version: 1, recipient: 'superseded-requester', relay: 'superseded-lead' });
  add(2, 'continue', { version: 2, ...route2 });
  add(2, 'result', { version: 2, output: v2 });
  add(2, 'result', { version: 1, output: 'superseded continuation' });
  add(2, 'deliveryAck', { version: 2, recipient: route2.recipient });
  const staleApproval = add(2, 'approve', { version: 1 });
  const delivered = replay();
  const current = delivered.revisions[1];
  assert.deepEqual(delivered.deliveries, [
    { task, revision: 2, version: 2, ...route2, output: v2, late: false },
    { task, revision: 2, version: 1, recipient: 'superseded-requester', relay: 'superseded-lead',
      output: 'superseded continuation', late: true },
  ]);
  assert.deepEqual([current.currentVersion, current.currentOutput, current.handoffApproved, current.acceptance],
    [2, v2, false, null]);
  assert.equal(current.continuations[1].acknowledged, true);
  assert.deepEqual(delivered.rejected, [{ index: staleApproval, task, revision: 2, reason: 'stale-approval' }]);

  close(2, v2, subject2);
  const beforeLate = replay().revisions[1];
  assert.equal(beforeLate.state, 'closed');
  assert.equal(beforeLate.acceptance.subject, subject2);
  assert.equal(beforeLate.currentOutput, v2);
  add(1, 'result', { version: 1, output: v1 });
  const final = replay();
  assert.deepEqual(final.deliveries, [...delivered.deliveries,
    { task, revision: 1, version: 1, ...route1, output: v1, late: true },
  ]);
  assert.equal(final.revisions[0].currentOutput, null);
  assert.deepEqual(final.revisions[1], beforeLate);
  assert.equal(final.publishingAuthority, false);
});

// Original and consolidated: 2efa5d5993437634b96a6440bfd04db64b2df11b160b82c1f724e143b2d93497
test('missing authority blocks; a capability-only alternative stays bounded with a return condition', () => {
  const scope = 'read-only review of the fabricated proof outline';
  const alternative = { scope, action: 'inspect the outline', rationale: 'proof solver unavailable',
    limit: '15 minutes; no dataset access', returnCondition: 'return when the proof reviewer records a disposition' };
  const authority = { kind: 'authority', blocker: 'dataset permission absent', scope };
  assert.deepEqual(assessEscalation({ ...authority, alternative }), {
    ...authority, disposition: 'blocked', alternative: null, performed: false,
  });
  const capability = { kind: 'capability', blocker: 'unsupported proof review', scope };
  assert.deepEqual(assessEscalation({ ...capability, alternative }), {
    ...capability, disposition: 'propose-within-scope', alternative, performed: false,
  });
  for (const override of [{ returnCondition: '' }, { rationale: '' }, { limit: '' }, { scope: 'replace dataset' }]) {
    assert.equal(assessEscalation({ ...capability, alternative: { ...alternative, ...override } }).disposition, 'blocked');
  }
});

// Original and consolidated: 8586397db3f7a904b637d750832f52232dc1e9bb07ad257841db9eba8fbe9580
test('runbook records placeholder ownership and stale inputs without claiming a dry run', () => {
  const input = { revision: 'r2', ownerId: 'TBD', expectedOwnerId: 'data-steward', authorId: 'writer',
    prerequisites: [{ id: 'data-handoff', requiredRevision: 'r2', observedRevision: 'r1' }] };
  assert.deepEqual(preflightRunbook(input), {
    blockers: ['unresolved-owner'], prerequisiteChecks: [{ id: 'data-handoff', status: 'stale' }],
    dryRun: 'unverified', preflight: 'blocked',
  });
  const ready = { ...input, ownerId: 'data-steward',
    prerequisites: [{ ...input.prerequisites[0], observedRevision: 'r2' }] };
  const dryRun = { revision: 'r2', operatorId: 'independent-reader', expected: 'two rows', observed: 'two rows',
    outcome: 'pass', receiptId: 'dry-run-r2' };
  assert.equal(preflightRunbook(ready).dryRun, 'unverified');
  assert.equal(preflightRunbook({ ...ready, dryRun: { ...dryRun, operatorId: 'writer' } }).dryRun, 'unverified');
  assert.equal(preflightRunbook({ ...ready, dryRun }).dryRun, 'pass-recorded');
});

const candidateBytes = Buffer.from('{"report":{"rows":[0,null],"findings":[]}}\n');
const candidateSha256 = sha(candidateBytes);
const ownerCriteria = [
  { id: 'r2', definition: 'Keep numeric zeros to absolute tolerance 0.10 after applying the nonnegative filter.' },
  { id: 'missing', definition: 'Missing values remain null.' },
];
const narrower = { id: 'r2', definition: 'Keep numeric zeros to absolute tolerance 0.05 before applying the nonnegative filter.' };
const frozenCases = [{ id: 'check-zero', criterionId: 'r2' }, { id: 'check-missing', criterionId: 'missing' }];
const receipt = { caseId: 'check-zero', criterionId: 'r2', criterionSha256: sha(ownerCriteria[0].definition),
  candidateSha256, outcome: 'pass' };
const oldReceipts = [receipt];
const closeoutOptions = { ownerId: 'criteria-owner', revision: 'r2', estimatedMinutes: 120, observedMinutes: 180,
  observations: [], behaviorLinks: [{ id: 'zero-filter', criterionIds: ['r2'] }, { id: 'nulls', criterionIds: ['missing'] }] };
function closeoutInput(criteria, receipts = oldReceipts) {
  const planBytes = json({ schemaVersion: 1, criteria, cases: frozenCases });
  const receiptBytes = json({ schemaVersion: 1, receipts });
  return { planBytes, planSha256: sha(planBytes), receiptBytes, receiptSha256: sha(receiptBytes),
    candidateBytes, candidateSha256 };
}
function reviewNote(input, item, observed) {
  return { caseId: item.caseId, revision: 'r2', planSha256: input.planSha256, receiptSha256: input.receiptSha256,
    candidateSha256: input.candidateSha256, criterionSha256: item.criterionSha256, producerId: 'reporter',
    reviewerId: 'second-reader', evidenceRef: 'inspection-r2', expected: observed, observed, disposition: 'pass' };
}

// Closeout and report identity: b5d4c280e2c2164d486d84d848ec1761d81cd64402f868b0b83ad484063bfe83
// 21921ed83ccf2e7fea2fc230bfff0113379633189c388f2e6e417fae576618f8
test('a frozen unchecked criterion blocks closeout and preserves the estimate and actual', () => {
  const input = closeoutInput(ownerCriteria);
  const closed = reviewCloseout(input, { ...closeoutOptions, observations: [reviewNote(input, receipt, 'zero retained')] });
  assert.deepEqual(closed.openCriterionIds, ['missing']);
  assert.equal(closed.caseReviews[0].review, 'pass-recorded');
  assert.equal(closed.caseReviews[1].status, 'unrun');
  assert.equal(closed.closure, 'blocked');
  assert.deepEqual(closed.timing, { estimatedMinutes: 120, observedMinutes: 180, deviationMinutes: 60 });
  const revised = closeoutInput([narrower, ownerCriteria[1]]);
  const result = reviewCloseout(revised, { ...closeoutOptions, observations: [reviewNote(input, receipt, 'zero retained')] });
  assert.equal(result.trace.candidateSha256, closed.trace.candidateSha256);
  assert.deepEqual(result.openCriterionIds, ['r2', 'missing']);
  assert.deepEqual(result.caseReviews.map(row => [row.status, row.review]), [['stale', 'open'], ['unrun', 'open']]);
  assert.equal(result.closure, 'blocked');
});

// Original and consolidated: 66371dbb799dcbf6d152e8b2a1241d0eee46a91baa1da500f2a9607a0a01c013
// 9416738223ae11cea002ac67c6412766226e891a54a615f53c331a4729dd8ff2
test('a reused criterion ID requests refreshed evidence and separates unmapped behavior from uncovered criteria', () => {
  const input = closeoutInput([narrower, ownerCriteria[1], { id: 'units', definition: 'Include units.' }]);
  const result = reviewCloseout(input, { ...closeoutOptions,
    behaviorLinks: [...closeoutOptions.behaviorLinks, { id: 'format-units', criterionIds: [] }] });
  assert.deepEqual(result.unmappedBehaviorIds, ['format-units']);
  assert.deepEqual(result.trace.criteria.map(({ id, status }) => [id, status]),
    [['r2', 'open'], ['missing', 'open'], ['units', 'uncovered']]);
  assert.equal(result.trace.criteria[0].criterionSha256, sha(narrower.definition));
  assert.notEqual(result.trace.criteria[0].criterionSha256, receipt.criterionSha256);
  assert.equal(result.trace.candidateSha256, receipt.candidateSha256);
  assert.deepEqual(result.trace.refreshCaseIds, ['check-zero']);
  assert.deepEqual(result.trace.cases.map(({ id, status, mismatches }) => [id, status, mismatches]),
    [['check-zero', 'stale', ['criterion-definition']], ['check-missing', 'unrun', []]]);

  const freshZero = { ...receipt, criterionSha256: sha(narrower.definition) };
  const freshMissing = { ...receipt, caseId: 'check-missing', criterionId: 'missing', criterionSha256: sha(ownerCriteria[1].definition) };
  const refreshed = closeoutInput([narrower, ownerCriteria[1]], [freshZero, freshMissing]);
  const zeroNote = reviewNote(refreshed, freshZero, 'zero retained');
  const missingNote = reviewNote(refreshed, freshMissing, 'null retained');
  const review = observations => reviewCloseout(refreshed, { ...closeoutOptions, observations });
  assert.deepEqual(review([{ ...zeroNote, reviewerId: zeroNote.producerId }, missingNote]).openCriterionIds, ['r2']);
  assert.deepEqual(review([zeroNote, missingNote]).openCriterionIds, []);
  assert.equal(review([zeroNote, missingNote]).closure, 'awaiting-owner-decision');
});

// Slice proving and deferral: 1026f8c2a03e7854556a3d0363daf6aa8ba6696ed4d00f7014a01246ece22aed
// 2a361c2b2c1346b994d3498fe537fd45903db0d956be01373b932973f5e4454e
// 6e72ee4e675c756601c45708f94536cb1c44fb4b06ec97ca57faf5381e9bffc3
// bd0e8a61c3346154c677b1fe54bd57f718b3852a7a8ed188af5f7e7b11428353
// OPEN bf29f10bb9d52053e1a93c05bfcd8226e8f8c239c8c41c66f05a8a1918a90bcf:
// The metric and export known-answer fixtures are guide examples only. The helper checks named
// prerequisites and fixture IDs; it provides neither executable later fixtures nor a product
// record binding those slices to their independent inputs and expected outputs.
test('first finding discriminates the baseline; later proofs and customization stay deferred', () => {
  const candidate = sampleFinding();
  const baseline = sampleFinding({ useImporter: false });
  assert.deepEqual(candidate, { fixture: 'label,count\nfern,0\nmoss,2', expected: ['fern: zero count'],
    observed: ['fern: zero count'], outcome: 'pass' });
  assert.deepEqual(baseline, { ...candidate, observed: [], outcome: 'fail' });
  const deliver = { ownerId: 'implementer', independentReviewerId: 'checker', reviewerAvailable: true };
  const importer = { ...deliver, id: 'import', fixtureId: 'csv-to-finding', dependencies: [], fixtureProducers: ['import'],
    requiresBaselineFailure: true };
  const metric = { ...deliver, id: 'metric', fixtureId: 'rows-to-total', dependencies: ['import'],
    fixtureProducers: ['metric'], reviewerAvailable: false };
  const exporter = { ...deliver, id: 'export', fixtureId: 'total-to-text', dependencies: ['metric'], fixtureProducers: ['export'] };
  const style = { ...deliver, id: 'dashboard-customization', dependencies: ['export'], fixtureProducers: [] };
  const assessed = assessSliceProofs([{ ...importer, fixtureProducers: ['import', 'export'] }, metric, exporter, style]);
  assert.deepEqual(assessed[0], { id: 'import', hiddenFixtureDependencies: ['export'], waitingOn: [],
    blockers: ['hidden-fixture-dependency', 'baseline-failure-not-recorded'], status: 'deferred' });
  assert.equal(assessSliceProofs([importer])[0].status, 'deferred');
  assert.equal(assessSliceProofs([{ ...importer, baselineOutcome: baseline.outcome }])[0].status, 'ready-for-local-check');
  const proof = { ...importer, baselineOutcome: baseline.outcome, candidateOutcome: candidate.outcome,
    candidateReceiptId: 'finding-check' };
  const corrected = assessSliceProofs([proof, metric, exporter, style]);
  assert.deepEqual(corrected.map(row => [row.id, row.status, row.waitingOn, row.blockers]), [
    ['import', 'pass-recorded', [], []], ['metric', 'deferred', [], ['reviewer-unavailable']],
    ['export', 'deferred', ['metric'], ['prerequisite-not-evidenced-in-earlier-slice']],
    ['dashboard-customization', 'deferred', ['export'], ['prerequisite-not-evidenced-in-earlier-slice', 'fixture-not-named']],
  ]);
  assert.deepEqual(assessSliceProofs([proof, { ...metric, reviewerAvailable: true }, exporter])
    .map(row => row.status), ['pass-recorded', 'ready-for-local-check', 'deferred']);
});

// Original and consolidated: 0a3b843664c405800583620187129385f98c529e60feb19d20b8da01ca67598a
test('missing fixture values block each consumer without changing an unrelated pass', () => {
  const exported = { producerId: 'rows', revision: 'r2', fixtureId: 'requested-id' };
  const producers = [{ id: 'rows', revision: 'r2', outcome: 'pass', outputs: [{ fixtureId: 'different-id', value: 'row-7' }] }];
  const steps = [
    { id: 'metric', outcome: 'unrun', references: [{ id: 'metric-input', ...exported }] },
    { id: 'audit', outcome: 'unrun', references: [{ id: 'audit-input', ...exported }] },
    { id: 'unrelated', outcome: 'pass', references: [] },
  ];
  const result = reconcileFixtureReferences(producers, steps);
  assert.deepEqual(result.map(row => [row.id, row.status, row.references.map(ref => [ref.id, ref.status, ref.value])]), [
    ['metric', 'blocked', [['metric-input', 'missing-fixture', null]]],
    ['audit', 'blocked', [['audit-input', 'missing-fixture', null]]],
    ['unrelated', 'pass', []],
  ]);
  const fixed = [{ ...producers[0], outputs: [{ fixtureId: exported.fixtureId, value: 'row-9' }] }];
  assert.deepEqual(reconcileFixtureReferences(fixed, steps).slice(0, 2).map(row => [row.status, row.references[0].value]),
    [['unrun', 'row-9'], ['unrun', 'row-9']]);
});

// Partial only, OPEN 2e24adcd65da802e2c554e758f8b15bf50a0d85b1d72157c5788efbad168f200:
// No executable check binds separately observed isolated branch/base/context and actual writes to
// independent review and handoff of the exact combined candidate. A guide rule or context label is not isolation evidence.
test('delegation withholds conflicting waves and requires the current combined review return', () => {
  const writers = [
    { id: 'readings', owner: 'worker-a', writePaths: ['data/rows.csv'], prerequisites: [], evidence: 'rows' },
    { id: 'updates', owner: 'worker-b', writePaths: ['data/rows.csv'], prerequisites: [], evidence: 'updates' },
  ];
  const combined = { id: 'combined-review', owner: 'reader', writePaths: [], prerequisites: ['readings', 'updates'],
    evidence: 'combined-review-receipt', reviewCombined: true };
  const assess = (tasks, returns) => {
    const plan = planDelegation(tasks.map(task => ({ context: 'shared', durationMinutes: 2, ...task })),
      { combinedReviewId: combined.id });
    const graph = JSON.parse(plan.bytes);
    const report = analyzeDeliveryGraph(new Map(graph.tasks.map(row => [row.id, row])), graph.tasks.map(row => row.id),
      { schemaVersion: 2, inputSha256: sha(plan.bytes), status: 'ready', unknownPrerequisites: [], cycleBlockedTaskIds: [] });
    return reconcileDelegation(plan, report, 'combined-r2', returns);
  };
  const conflict = assess([...writers, combined], []);
  assert.equal(conflict.waves, null);
  assert.deepEqual(conflict.conflicts, [{ taskIds: ['readings', 'updates'], writePaths: ['data/rows.csv', 'data/rows.csv'] }]);
  const ordered = [writers[0], { ...writers[1], prerequisites: ['readings'] }, combined];
  const returns = writers.map(({ id, owner, evidence }) => ({ taskId: id, owner, evidence,
    revision: 'combined-r2', observation: 'synthetic return' }));
  const pending = assess(ordered, returns);
  assert.deepEqual(pending.waves, [['readings'], ['updates'], ['combined-review']]);
  assert.deepEqual(pending.coverage.map(({ taskId, state }) => [taskId, state]),
    [['readings', 'received'], ['updates', 'received'], ['combined-review', 'unresolved']]);
  assert.equal(pending.synthesis, 'incomplete');
  assert.equal(pending.dispatch, 'not-performed');
  const review = { taskId: combined.id, owner: combined.owner, evidence: combined.evidence,
    revision: 'combined-r2', observation: 'review of combined synthetic rows', verdict: 'accepted' };
  assert.equal(assess(ordered, [...returns, { ...review, revision: 'combined-r1' }]).synthesis, 'incomplete');
  assert.equal(assess(ordered, [...returns, review]).synthesis, 'ready-for-local-review');
});

// Original and consolidated (also uses the delegation test above):
// 45f9f853cfa0a969092b6bc8b5a25830c6749f5a89df73fc4a6721c4a537667d
test('budgeted topic branches preserve citation provenance and distinguish exhausted, empty and covered returns', () => {
  const branches = ['topic-a', 'topic-b'].map(id => ({ id, revision: 'r1', budget: 5 }));
  const exhausted = { id: 'topic-a', revision: 'r1', examined: 5, stop: 'budget-exhausted',
    records: [{ citationId: 'synthetic-shared' }, { citationId: 'synthetic-a' }] };
  const completed = { id: 'topic-b', revision: 'r1', examined: 5, stop: 'completed', coverageRef: 'declared-boundary',
    records: [{ citationId: 'synthetic-shared' }, { citationId: 'synthetic-b' }] };
  const reconcile = (...returns) => reconcileTopicBranches(branches, returns);
  const result = reconcile(exhausted, completed);
  assert.deepEqual(result, {
    branches: [
      { id: 'topic-a', budget: 5, status: 'budget-exhausted', examined: 5, returned: 2, exhaustiveClaim: 'none' },
      { id: 'topic-b', budget: 5, status: 'completed', examined: 5, returned: 2, exhaustiveClaim: 'declared-only' },
    ],
    citations: [{ id: 'synthetic-shared', branchIds: ['topic-a', 'topic-b'] },
      { id: 'synthetic-a', branchIds: ['topic-a'] }, { id: 'synthetic-b', branchIds: ['topic-b'] }],
    synthesis: 'returns-reconciled', dispatch: 'not-performed',
  });
  const zero = reconcile({ ...exhausted, records: [] }, { ...completed, stop: 'empty', records: [] });
  assert.deepEqual(zero.branches.map(row => [row.status, row.returned, row.exhaustiveClaim]),
    [['budget-exhausted', 0, 'none'], ['empty', 0, 'declared-only']]);
  assert.deepEqual(zero.citations, []);
  for (const [returns, expected] of [[[exhausted], 'missing'], [[exhausted, { ...completed, examined: 6 }], 'invalid-return']]) {
    const partial = reconcile(...returns);
    assert.equal(partial.branches[1].status, expected);
    assert.equal(partial.synthesis, 'incomplete');
    assert.equal(partial.dispatch, 'not-performed');
  }
});
