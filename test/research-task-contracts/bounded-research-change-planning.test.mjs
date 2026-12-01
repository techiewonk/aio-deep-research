import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  checkOutlineResults, checkOutputMap, deriveExerciseSupplement,
} from '../../skills/research-task-contracts/scripts/check-bounded-research-change-planning.mjs';
import {
  amend, instantiate, reviewGates,
} from '../../skills/research-task-contracts/scripts/check-task-intent-and-review-receipts.mjs';

// Open criteria (keyed by unique criteriaSha256 prefix; the workflow carries exact text):
// d657f3f5: No executable polish-only brief or evidence of no input access/dispatch and unassessed readiness.
// 352a9e32: Coverage links cases to criteria, not the reconciliation goal or exclusion of optional UI from mandatory evidence.
// 63c4e897: No behavior extracting a solution-neutral need and selecting an independently testable offline increment.
// b1a30283: No behavior deriving the minimal exporter change, retained non-goal and before/after invariants.
// 022213d0: No inventory-to-plan handoff binding the endpoint, migration and compatibility order to cited files.
// 39ac7afe: No reconciled compatibility decision trail tied to ordered assertions and edits.
// 927e8f1d: No parser handoff tying a pinned failing fixture to a specific edit and predicted regression observations.
// c34b59e9: No inventory-to-blueprint trace of one requirement across seams or semantic detection of missing old-path behavior.
// d2d84d7a: No action risk classifier distinguishing reversible previews, destructive overwrites and public submissions.
// cdb238d6: No resource baseline checker retaining peak, cap and target while invalidating the measurement on input change.
// 74132d96: No compatibility brief checker requiring both user paths and rejecting an omitted alias mapping.
// 2506a304: Generic gates do not enforce ordered spec/quality reviews or record and supersede pending quality for the same piece.
// 5631fcc1: Generic gates do not bind feedback to the question, expected responder and exact current piece.
// 760bb619: No design brief checker combining option trade-offs, importer invariants and a scoped selected-revision sign-off hold.

// S-b9bde32a4ffbf7aa: 00b14f37, 3d761063
test('outline ledger isolates held results and uses English controlled values independently of display locale', () => {
  const record = {
    displayLocale: 'fr',
    items: [
      { id: 'current', question: 'Do the toy counts reconcile?', batchId: 'reviewed' },
      { id: 'legacy', question: 'Does the header match?', batchId: 'reviewed' },
      { id: 'incomplete', question: 'Are the keys unique?', batchId: 'reviewed' },
      { id: 'unreviewed', question: 'Does the order match?', batchId: 'waiting' },
    ],
    batches: [
      { id: 'reviewed', revision: 'r2', review: { revision: 'r2', outcome: 'approved' } },
      { id: 'waiting', revision: 'r2', review: null },
    ],
    results: [],
  };
  const current = {
    itemId: 'current', batchRevision: 'r2', schemaVersion: 2,
    language: 'en', outcome: 'supported', uncertainty: 'low', evidenceRef: 'toy-observation',
  };
  const incomplete = { ...current, itemId: 'incomplete' };
  delete incomplete.evidenceRef;
  record.results = [current, { ...current, itemId: 'legacy', schemaVersion: 1 },
    incomplete, { ...current, itemId: 'unreviewed' }];
  const actual = checkOutlineResults(record);
  assert.equal(actual.resultLanguage, 'en');
  assert.equal(actual.completeCount, 1);
  assert.deepEqual(actual.rows, [
    { itemId: 'current', batchId: 'reviewed', status: 'complete-by-record', reasons: [] },
    { itemId: 'legacy', batchId: 'reviewed', status: 'held', reasons: ['wrong-result-schema'] },
    { itemId: 'incomplete', batchId: 'reviewed', status: 'held', reasons: ['result-field-set', 'invalid-evidence-ref'] },
    { itemId: 'unreviewed', batchId: 'waiting', status: 'held', reasons: ['no-current-batch-approval'] },
  ]);
  const threeQuestions = checkOutlineResults({ ...record,
    items: record.items.filter(({ id }) => id !== 'legacy'),
    results: record.results.filter(({ itemId }) => itemId !== 'legacy'),
  });
  assert.equal(threeQuestions.completeCount, 1);
  assert.deepEqual(threeQuestions.rows, [actual.rows[0], ...actual.rows.slice(2)]);
  for (const translated of [{ ...current, outcome: 'étayé' }, { ...current, language: 'fr' }]) {
    const rejected = checkOutlineResults({ ...record, results: [translated, ...record.results.slice(1)] });
    assert.equal(rejected.completeCount, 0);
    assert.deepEqual(rejected.rows[0], { itemId: 'current', batchId: 'reviewed', status: 'held',
      reasons: ['invalid-english-result-values'] });
    assert.deepEqual(rejected.rows.slice(1), actual.rows.slice(1));
  }
});

// S-e50c5b188cc736f9: 538f1cd5; not an ordered-review or feedback check.
test('batch gate requires current owner review independently of matching artifact bytes', () => {
  const units = instantiate({ id: 'toy-batch', units: [
    { key: 'protocol', owner: 'methods-owner', scope: 'toy protocol', acceptance: 'Count labels', artifact: 'two labels' },
    { key: 'inventory', owner: 'inventory-owner', scope: 'toy inventory', acceptance: 'Count files', artifact: 'one file' },
  ] });
  const [protocol, inventory] = units;
  const approve = ({ owner, revision, artifactSha256 }) => ({ owner, revision, artifactSha256, decision: 'approved' });
  const observations = rows => new Map(rows.map(({ id, artifact }) => [id, Buffer.from(artifact)]));
  const decisions = new Map([[inventory.id, approve(inventory)]]);
  const missing = reviewGates(units, decisions, observations(units));
  assert.equal(missing.nextBatch, 'blocked');
  assert.equal(missing.releaseAuthority, false);
  assert.deepEqual(missing.gates.map(({ byteMatch, receiptState, state }) => [byteMatch, receiptState, state]), [
    [true, 'missing', 'owner-review-required'], [true, 'current', 'current'],
  ]);

  decisions.set(protocol.id, approve(protocol));
  const reviewed = reviewGates(units, decisions, observations(units));
  assert.equal(reviewed.nextBatch, 'review-only');
  assert.equal(reviewed.releaseAuthority, false);
  assert.equal(reviewed.gates[0].state, 'current');

  const revision = amend(units, { key: 'protocol', scope: 'toy protocol', artifact: 'three labels' });
  const changed = reviewGates(revision, decisions, observations(revision));
  assert.equal(changed.nextBatch, 'blocked');
  assert.equal(changed.releaseAuthority, false);
  assert.equal(changed.gates[0].byteMatch, true);
  assert.equal(changed.gates[0].receiptState, 'stale');
  assert.equal(changed.gates[0].state, 'owner-review-required');
  assert.deepEqual(changed.gates[1], reviewed.gates[1]);
});

// S-95056f5e3fb45820: 1d72c49d, 3feb0604
test('output map separates document roles and link omissions from revision impact', () => {
  const inventory = {
    hubId: 'index',
    nodes: [
      { id: 'index', role: 'index' }, { id: 'methods', role: 'methods' },
      { id: 'report-a', role: 'report' }, { id: 'report-b', role: 'report' },
      { id: 'report-c', role: 'report' },
    ],
    references: [
      { from: 'index', to: 'report-a' }, { from: 'index', to: 'report-b' },
      { from: 'report-a', to: 'methods' }, { from: 'report-b', to: 'methods' },
      { from: 'report-a', to: 'index' }, { from: 'report-b', to: 'index' }, { from: 'methods', to: 'index' },
    ],
    consumptions: [], revisions: {},
  };
  const navigation = checkOutputMap(inventory);
  assert.deepEqual(navigation.nodes, inventory.nodes);
  assert.deepEqual(navigation.orphanIds, ['report-c']);
  assert.deepEqual(navigation.missingHubLinks, [
    { from: 'index', to: 'methods' }, { from: 'index', to: 'report-c' },
  ]);
  assert.deepEqual(navigation.missingBacklinks, [{ from: 'report-c', to: 'index' }]);

  const synthesis = {
    hubId: 'synthesis',
    nodes: [{ id: 'synthesis', role: 'hub' }, { id: 'brief-a', role: 'brief' }, { id: 'brief-b', role: 'brief' }],
    references: [{ from: 'synthesis', to: 'brief-a' }, { from: 'brief-a', to: 'synthesis' },
      { from: 'brief-b', to: 'brief-a' }],
    consumptions: [{ consumer: 'brief-a', input: 'toy-source', atRevision: 'r1' }],
    revisions: { 'toy-source': 'r1' },
  };
  assert.deepEqual(checkOutputMap(synthesis).reopenedIds, []);
  const replay = checkOutputMap({ ...synthesis, revisions: { 'toy-source': 'r2' } });
  assert.deepEqual(replay.missingBacklinks, [{ from: 'brief-b', to: 'synthesis' }]);
  assert.deepEqual(replay.orphanIds, ['brief-b']);
  assert.deepEqual(replay.invalidatedInputs, [{ consumer: 'brief-a', input: 'toy-source', reason: 'changed-revision' }]);
  assert.deepEqual(replay.reopenedIds, ['brief-a']);
});

// S-a637389089e7b6da: 086fdf8f
test('exercise supplement fills a gap from a declared source without replacing content or mutating input bytes', () => {
  const plan = { schemaVersion: 1, modules: [
    { id: 'keys', sourceRefs: ['toy-keys'], exercise: '  Keep one row per key.\nPreserve whitespace.\n' },
    { id: 'totals', sourceRefs: ['toy-counts'], exercise: null },
  ] };
  const input = Buffer.from(JSON.stringify(plan));
  const saved = Buffer.from(input);
  // Synthetic source toy-counts is a table with rows of 2 and 3 and a total of 5.
  const exercise = { sourceRef: 'toy-counts', prompt: 'Add the two row counts 2 and 3.',
    expected: '5', verification: 'Compare with the total row of toy-counts.' };
  const proposal = { moduleId: 'totals', ...exercise };
  const derived = deriveExerciseSupplement(input, [proposal]);
  assert.deepEqual(derived.addedModuleIds, ['totals']);
  assert.equal(derived.inputSha256, createHash('sha256').update(saved).digest('hex'));
  assert.deepEqual(JSON.parse(derived.derivedBytes.toString('utf8')), { ...plan,
    modules: [plan.modules[0], { ...plan.modules[1], exercise }],
  });
  assert.throws(() => deriveExerciseSupplement(input, [{ ...proposal, sourceRef: 'toy-keys' }]), TypeError);
  assert.throws(() => deriveExerciseSupplement(input, [{ ...proposal, moduleId: 'keys', sourceRef: 'toy-keys' }]), TypeError);
  assert.deepEqual(input, saved);
});
