import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  assessGoal, inspectDeliverableCoverage, inspectWorklist, pinWorklist, projectProgress,
  scoreDeliverableReviews,
} from '../../skills/research-task-contracts/scripts/check-worklist-results-and-deliverable-coverage.mjs';
import { traceCriterionCoverage } from '../../skills/research-task-contracts/scripts/check-criterion-closure-coverage-trace.mjs';
import { checkIndependentWorkOrderGates } from '../../skills/research-task-contracts/scripts/check-independent-work-order-gates.mjs';
import { checkWorkTypeReadiness } from '../../skills/research-task-contracts/scripts/check-work-type-readiness-evidence.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const statuses = rows => rows.map(({ id, status }) => [id, status]);

const batch = {
  id: 'shelf-outline', ownerId: 'outline-owner', destinationId: 'local-catalog',
  outlineSha256: sha('Outline: inspect shelf totals and catalog notes'),
  fields: [
    { id: 'count', definition: 'Count occupied shelves', tier: 'core', required: true, label: 'Count' },
    { id: 'note', definition: 'Optional catalog note', tier: 'detail', required: false, label: 'Note' },
  ],
  items: [{ id: 'east', tier: 'core' }, { id: 'west', tier: 'full' }],
};
const countZero = { id: 'count', state: 'answered', value: 0 };
const unknownNote = { id: 'note', state: 'unknown', uncertaintyId: 'catalog-page-unreadable' };
const noteIndex = [{ itemId: 'west', fieldId: 'note', uncertaintyId: 'catalog-page-unreadable' }];
const approval = (draft, pins) => ({ ownerId: draft.ownerId, batchSha256: pins.batchSha256, decision: 'approved' });
const localized = draft => ({ ...draft, fields: draft.fields.map(field => ({ ...field, label: field.id === 'count' ? '数量' : '备注' })) });
const revisedFields = draft => draft.fields.map(field => field.id === 'count'
  ? { ...field, definition: 'Count occupied shelves in the marked section' } : field);

test('confirmed worklist pins destination and reviewed semantics, not display labels (S-5c5c05caf1371b17)', () => {
  const pins = pinWorklist(batch);
  const approved = approval(batch, pins);
  const rows = [
    { id: 'east', ...pins, fields: [countZero] },
    { id: 'west', ...pins, fields: [countZero, unknownNote] },
  ];
  assert.deepEqual(pinWorklist(localized(batch)), pins);
  const result = inspectWorklist(localized(batch), approved, rows);
  assert.equal(result.gate, 'approved-recorded');
  assert.equal(result.completeCount, 2);
  assert.deepEqual(statuses(result.rows), [['east', 'complete-record'], ['west', 'complete-record']]);
  assert.deepEqual(result.uncertainty, noteIndex);
  assert.equal(inspectWorklist(batch, approved, [rows[0], { ...rows[1], fields: [countZero] }]).completeCount, 2);
  const wrongTier = inspectWorklist(batch, approved, [{ ...rows[0], fields: [countZero, unknownNote] }, rows[1]]);
  assert.deepEqual(wrongTier.rows[0].unexpectedFieldIds, ['note']);
  assert.equal(wrongTier.rows[0].status, 'incomplete');
  for (const [changed, decision, expectedGate] of [
    [{ ...batch, destinationId: 'local-archive' }, approved, 'stale-review'],
    [{ ...batch, fields: revisedFields(batch) }, approved, 'stale-review'],
    [{ ...batch, items: [{ id: 'east', tier: 'full' }, batch.items[1]] }, approved, 'stale-review'],
    [batch, null, 'awaiting-review'],
    [batch, { ...approved, decision: 'denied' }, 'not-approved'],
  ]) {
    const held = inspectWorklist(changed, decision, rows);
    assert.equal(held.gate, expectedGate);
    assert.equal(held.completeCount, 0);
    assert.deepEqual(statuses(held.rows), [['east', 'blocked'], ['west', 'blocked']]);
    assert.deepEqual(held.uncertainty, []);
  }
});

test('restart separates old-schema, incomplete, pending and complete rows after a localized field change (S-b9bde32a4ffbf7aa)', () => {
  const previous = localized({ ...batch, items: [
    ...batch.items, { id: 'north', tier: 'core' }, { id: 'south', tier: 'core' },
  ] });
  const current = { ...previous, fields: revisedFields(previous) };
  const oldPins = pinWorklist(previous);
  const currentPins = pinWorklist(current);
  assert.notEqual(currentPins.schemaSha256, oldPins.schemaSha256);
  const rows = [
    { id: 'east', ...oldPins, fields: [countZero] },
    { id: 'north', ...currentPins, fields: [] },
    { id: 'west', ...currentPins, fields: [countZero, unknownNote] },
  ];
  const approved = approval(current, currentPins);
  const result = inspectWorklist(current, approved, rows);
  assert.deepEqual(statuses(result.rows), [
    ['east', 'stale'], ['north', 'incomplete'], ['south', 'pending'], ['west', 'complete-record'],
  ]);
  assert.deepEqual(result.rows.find(row => row.id === 'north').missingFieldIds, ['count']);
  assert.deepEqual(result.uncertainty, noteIndex);
  assert.equal(result.completeCount, 1);
  assert.equal(inspectWorklist(current, null, rows).completeCount, 0);
});

test('a work order with passing checks still requires the chosen design revision approval (partial S-64a9797a547125cd)', () => {
  // The gate consumes pins, not the design decision record or its rejected alternative.
  const picked = sha('Return count as number; missing as null');
  const rejected = sha('Return count as text; missing as empty string');
  const check = { checkId: 'measure-output', toolId: 'fixture-checker', revisionSha256: sha('check r1'), evidenceSha256: sha('output observation') };
  const order = { orderId: 'measure', revisionSha256: picked, actionSha256: sha('handoff to local implementer'), checkIds: [check.checkId] };
  const plan = {
    schemaVersion: 1, workflowSha256: sha('workflow r1'), workOrders: [order],
    checks: [{ ...check, scope: 'work-order' }], receipts: [{ ...check, status: 'pass' }], releaseDecisions: [],
  };
  const decision = { orderId: order.orderId, decisionId: 'design-signoff', outcome: 'approved',
    workflowSha256: plan.workflowSha256, orderRevisionSha256: picked, actionSha256: order.actionSha256, checks: [check] };
  for (const [releaseDecisions, decisionState, boundDecisionId] of [
    [[], 'awaiting-decision', null],
    [[{ ...decision, orderRevisionSha256: rejected }], 'stale-decision', null],
    [[decision], 'approval-bound', decision.decisionId],
  ]) {
    assert.deepEqual(checkIndependentWorkOrderGates({ ...plan, releaseDecisions }, [check.toolId]).workOrders, [
      { orderId: order.orderId, decisionState, boundDecisionId, checkStates: [{ checkId: check.checkId, status: 'pass' }] },
    ]);
  }
});

test('extraction coverage is due before terminal synthesis, and absent optional notes do not fail (S-7149f9c9d225532d)', () => {
  const contract = {
    pipelineSha256: sha('locked pipeline'),
    units: [{ id: 'extract', phaseId: 'extraction', required: true }, { id: 'synthesize', phaseId: 'synthesis', required: true }],
    deliverables: [
      { id: 'table', due: 'unit-complete', unitId: 'extract', required: true },
      { id: 'note', due: 'unit-complete', unitId: 'extract', required: false },
      { id: 'summary', due: 'terminal', required: true },
    ],
  };
  const snapshot = { pipelineSha256: contract.pipelineSha256, receipts: [],
    units: [{ id: 'extract', status: 'complete' }, { id: 'synthesize', status: 'pending' }] };
  const extraction = inspectDeliverableCoverage(contract, snapshot);
  assert.equal(extraction.terminal, false);
  assert.deepEqual(statuses(extraction.rows), [['table', 'missing-required'], ['note', 'optional-absent'], ['summary', 'not-due']]);
  assert.deepEqual(extraction.missingRequiredIds, ['table']);
  const finished = inspectDeliverableCoverage(contract, { ...snapshot,
    units: [...snapshot.units.slice(0, 1), { id: 'synthesize', status: 'complete' }] });
  assert.equal(finished.terminal, true);
  assert.deepEqual(finished.missingRequiredIds, ['table', 'summary']);
});

test('source-deficient review is routed independently of an acceptable idea memo (S-7149f9c9d225532d)', () => {
  const drafts = [
    { id: 'shelf-review', kind: 'review', text: 'Main claim depends on Card C, absent from the source list. Scope: only the west shelf.' },
    { id: 'sign-idea', kind: 'idea-memo', text: 'Can a label reduce lookup time? Existing lists lack signs; compare two mock shelves.' },
  ];
  const candidates = drafts.map(({ id, kind, text }) => ({ id, kind, candidateSha256: sha(text) }));
  const check = (id, evidenceId, outcome = 'pass') => ({ id, evidenceId, outcome });
  const assessments = [
    { id: candidates[0].id, candidateSha256: candidates[0].candidateSha256, rubricId: 'review-v1', checks: [
      check('critical-source', 'card-c-absent-in-source-list', 'fail'),
      check('claim-trace', 'main-claim-citation-marker'), check('limits', 'west-shelf-scope'),
    ] },
    { id: candidates[1].id, candidateSha256: candidates[1].candidateSha256, rubricId: 'idea-memo-v1', checks: [
      check('research-question', 'lookup-time-question'), check('distinct-contribution', 'sign-comparison'), check('next-check', 'two-mock-shelves'),
    ] },
  ];
  const before = structuredClone({ drafts, candidates, assessments });
  const scorecards = scoreDeliverableReviews(candidates, assessments);
  assert.deepEqual(scorecards.map(({ id, rubricId, hardCheckId, passCount, disposition, route }) =>
    [id, rubricId, hardCheckId, passCount, disposition, route]), [
    ['shelf-review', 'review-v1', 'critical-source', 2, 'fail', 'review-evidence-owner'],
    ['sign-idea', 'idea-memo-v1', 'research-question', 3, 'pass', null],
  ]);
  assert.equal(scorecards[0].checks[0].evidenceId, 'card-c-absent-in-source-list');
  const newer = [{ ...candidates[0], candidateSha256: sha('revised draft') }, candidates[1]];
  const replay = scoreDeliverableReviews(newer, assessments);
  assert.equal(replay[0].assessment, 'stale');
  assert.equal(replay[0].disposition, 'awaiting-assessment');
  assert.equal(replay[1].disposition, 'pass');
  assert.deepEqual({ drafts, candidates, assessments }, before);
});

test('recorded zero evidence goes stale on a same-ID definition edit; an unobserved case stays unrun (S-46686bddf68a327f)', () => {
  const zero = 'Preserve zero with tolerance 0.10.';
  const plan = { schemaVersion: 1, criteria: [{ id: 'zero', definition: zero }, { id: 'missing', definition: 'Preserve missing as null.' }],
    cases: [{ id: 'check-zero', criterionId: 'zero' }, { id: 'check-missing', criterionId: 'missing' }] };
  const candidateBytes = Buffer.from('{"count":0,"empty":null}\n');
  const candidateSha256 = sha(candidateBytes);
  const receiptBytes = json({ schemaVersion: 1, receipts: [{ caseId: 'check-zero', criterionId: 'zero',
    criterionSha256: sha(zero), candidateSha256, outcome: 'pass' }] });
  const trace = (declaration, bytes = candidateBytes) => {
    const planBytes = json(declaration);
    return traceCriterionCoverage({ planBytes, planSha256: sha(planBytes), candidateBytes: bytes, candidateSha256: sha(bytes),
      receiptBytes, receiptSha256: sha(receiptBytes) });
  };
  const initial = trace(plan);
  assert.deepEqual(statuses(initial.cases), [['check-zero', 'evidenced'], ['check-missing', 'unrun']]);
  assert.deepEqual(initial.criteria.map(({ id, caseIds }) => [id, caseIds]), [['zero', ['check-zero']], ['missing', ['check-missing']]]);
  const revised = trace({ ...plan, criteria: [{ id: 'zero', definition: 'Preserve zero with tolerance 0.05.' }, plan.criteria[1]] });
  assert.deepEqual(revised.cases.map(({ id, status, mismatches }) => [id, status, mismatches]), [
    ['check-zero', 'stale', ['criterion-definition']], ['check-missing', 'unrun', []],
  ]);
  assert.deepEqual(revised.refreshCaseIds, ['check-zero']);
  assert.deepEqual(revised.openCriterionIds, ['zero', 'missing']);
  assert.deepEqual(trace(plan, Buffer.from('{"count":0,"empty":null}')).cases[0].mismatches, ['candidate-bytes']);
});

test('AND/OR goals share one leaf receipt and identify malformed graph nodes without changing input (S-d4a7f7c833766264)', () => {
  const candidateSha256 = sha('header/count/units fixture');
  const leaf = (id, measure, expected) => ({ id, kind: 'leaf', requirementId: `req-${id}`, measure, operator: 'equals', expected, candidateSha256 });
  const valid = {
    rootId: 'root', requirements: ['req-a', 'req-b', 'req-c', 'req-d'], receipts: [],
    nodes: [
      { id: 'root', kind: 'all', children: ['a', 'either'] },
      { id: 'either', kind: 'any', children: ['count-route', 'range-route'] },
      { id: 'count-route', kind: 'all', children: ['b', 'd'] },
      { id: 'range-route', kind: 'all', children: ['c', 'd'] },
      leaf('a', 'header present', true), leaf('b', 'count', 0), leaf('c', 'range valid', true), leaf('d', 'units text', 'shelves'),
    ],
  };
  const initial = assessGoal(valid);
  const observation = (id, value) => ({ id, value, candidateSha256, leafSha256: initial.leaves.find(row => row.id === id).leafSha256 });
  const receipts = [observation('a', true), observation('b', 0), observation('d', 'shelves')];
  const supported = assessGoal({ ...valid, receipts });
  assert.equal(supported.status, 'supported-by-records');
  assert.deepEqual(statuses(supported.leaves), [['a', 'pass-recorded'], ['b', 'pass-recorded'], ['d', 'pass-recorded'], ['c', 'unrun']]);
  assert.equal(assessGoal({ ...valid, receipts: receipts.slice(0, 1) }).status, 'not-supported');
  assert.equal(assessGoal({ ...valid, receipts: receipts.slice(0, 2) }).status, 'not-supported');
  const malformed = {
    rootId: 'root', requirements: ['req-vague', 'req-orphan'], receipts: [], nodes: [
      { id: 'root', kind: 'all', children: ['path', 'vague'] },
      { id: 'path', kind: 'all', children: ['root'] },
      { id: 'vague', kind: 'leaf', requirementId: 'req-vague', measure: 'good enough', candidateSha256 },
      leaf('orphan', 'row count', 0),
    ],
  };
  const before = structuredClone(malformed);
  assert.deepEqual(assessGoal(malformed), { status: 'invalid-graph', leaves: [], findings: [
    { id: 'path', childId: 'root', issue: 'cycle' },
    { id: 'vague', issue: 'unmeasurable-leaf' },
    { id: 'orphan', issue: 'unreachable-node' },
    { id: 'req-orphan', issue: 'orphan-requirement' },
  ] });
  assert.deepEqual(malformed, before);
});

test('readiness blockers and remedies differ for defects, investigations and initiatives (S-db656bf501891822)', () => {
  const defect = { type: 'defect', observed: 'Second entry disappears', expected: 'Both entries appear', fixCheck: 'Count preview entries' };
  const investigation = { type: 'investigation', question: 'Which ordering is easier to scan?' };
  const initiative = { type: 'initiative', slices: [] };
  assert.deepEqual([defect, investigation, initiative].map(checkWorkTypeReadiness), [
    { status: 'blocked', blockers: ['missing-failing-baseline-or-reproduction-limit'] },
    { status: 'blocked', blockers: ['missing-or-invalid-timebox', 'missing-decision-artifact'] },
    { status: 'blocked', blockers: ['missing-bounded-decomposition'] },
  ]);
  assert.deepEqual(checkWorkTypeReadiness({ ...investigation, decisionArtifact: 'comparison note' }).blockers, ['missing-or-invalid-timebox']);
  for (const ready of [
    { ...defect, reproductionLimit: 'Baseline snapshot unavailable in fixture' },
    { ...defect, baseline: { revision: 'r1', artifact: 'preview-check', outcome: 'fail' } },
    { ...investigation, timeboxMinutes: 15, decisionArtifact: 'comparison note' },
  ]) assert.deepEqual(checkWorkTypeReadiness(ready), { status: 'declared-evidence-present', blockers: [] });
});

test('public progress resolves only an allowed in-memory artifact without disclosing withheld paths (S-dc89443280786880)', () => {
  const units = [
    { id: 'extract', status: 'complete', artifactKey: 'local-table', path: 'draft/table.csv' },
    { id: 'synthesize', status: 'blocked', artifactKey: 'withheld-note', path: 'draft/withheld.txt', reason: 'private detail' },
  ];
  const bytes = Buffer.from('shelf,count\nwest,0\n');
  const allowlist = new Map([['local-table', { publicId: 'shelves', bytes }]]);
  assert.deepEqual(projectProgress(units, allowlist), [
    { id: 'extract', status: 'complete', artifact: { status: 'available', id: 'shelves', sha256: sha(bytes) } },
    { id: 'synthesize', status: 'blocked', artifact: { status: 'unavailable' } },
  ]);
});
