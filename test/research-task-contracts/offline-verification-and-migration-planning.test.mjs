import assert from 'node:assert/strict';
import test from 'node:test';
import { amend, instantiate } from '../../skills/research-task-contracts/scripts/check-task-intent-and-review-receipts.mjs';
import { portableBrief, verificationMap, compareFixture, resourceBaseline, revisionGatePlan, toolingBrief } from '../../skills/research-task-contracts/scripts/check-planning-review.mjs';
import { changePlan, compatibilityBrief, actionRisk } from '../../skills/research-task-contracts/scripts/check-planning-preflight.mjs';
import { screenImportPreview } from '../../skills/research-task-contracts/scripts/check-screening-import.mjs';

// d657f3f5
test('polish uses metadata only, keeps missing pins and distinguishes execution intent', () => {
  const restricted = { id: 'elm-private', label: 'Sealed Elm Transects', restricted: true };
  const unexpectedAccess = () => assert.fail('unexpected payload access or dispatch');
  Object.defineProperty(restricted, 'payload', { enumerable: true, get: unexpectedAccess });
  const request = { mode: 'polish-only', objective: 'Review transect headers', deliverable: 'A plain-language header check',
    requiredInputs: [restricted, { id: 'header-schema', label: 'Header schema', restricted: false }],
    pins: new Map([['header-schema', 'schema-3']]), timeboxMinutes: 7,
    read: unexpectedAccess, execute: unexpectedAccess, dispatch: unexpectedAccess };
  const plan = portableBrief(request);
  assert.deepEqual(plan.prerequisites, [
    { id: 'elm-private', label: 'Sealed Elm Transects', restricted: true, revision: null },
    { id: 'header-schema', label: 'Header schema', restricted: false, revision: 'schema-3' },
  ]);
  assert.deepEqual(plan.missingPins, ['elm-private']);
  assert.deepEqual(plan.authorizedScope, { editSuppliedRequest: true, readNamedInputs: false, execute: false, contactReceiver: false });
  assert.deepEqual(plan.stop, { afterMinutes: 7, onAccessBoundary: true });
  assert.equal(plan.receiverReadiness, 'not-assessed');
  assert.equal(plan.objective, request.objective);
  assert.equal(plan.deliverable, request.deliverable);
  assert.equal(portableBrief({ mode: 'execute' }).status, 'route-to-scope-review');
});

// 352a9e32, 63c4e897, b1a30283
test('required research goals map to the smallest offline evidence checks, not dashboards or modernization', () => {
  const totals = { header: ['plot', 'count'], rows: [['ash', 2], ['elm', 4]], total: 6 };
  const expected = [['ash', 2], ['elm', 4]];
  const before = [...expected].reverse();
  const preserve = { counts: { ash: 2, elm: 4 }, rows: 2 };
  const request = {
    goals: [{ id: 'G-reconcile', need: 'A reviewer reconciles data and totals without a service.' },
      { id: 'G-replay', need: 'Two runs with the same records are comparable.' }],
    requirements: [
      { id: 'R-export', goalId: 'G-reconcile', outcome: 'See fields and totals in local evidence', priority: 'required' },
      { id: 'R-theme', goalId: 'G-reconcile', outcome: 'Change screen colors', priority: 'optional' },
      { id: 'R-repeat', goalId: 'G-replay', outcome: 'Stable record order across runs', priority: 'required' },
      { id: 'R-runtime', goalId: 'G-replay', outcome: 'Replace the runtime', priority: 'non-goal' },
    ],
    candidates: [
      { id: 'dashboard', requirementId: 'R-export', kind: 'proposed-solution', access: 'offline', size: 1, change: 'Dashboard as criterion' },
      { id: 'remote', requirementId: 'R-export', kind: 'increment', access: 'network', size: 1,
        change: 'Send totals to a service', criterionId: 'C-remote', testId: 'T-remote', fixture: { revision: 'counts-3', expected: totals } },
      { id: 'table-plus-summary', requirementId: 'R-export', kind: 'increment', access: 'offline', size: 5,
        change: 'Add a table and summary page', criterionId: 'C-table', testId: 'T-table', fixture: { revision: 'counts-3', expected: totals } },
      { id: 'export', requirementId: 'R-export', kind: 'increment', access: 'offline', size: 2,
        change: 'Export the local totals', criterionId: 'C-export', testId: 'T-reconcile', fixture: { revision: 'counts-3', expected: totals } },
      { id: 'theme', requirementId: 'R-theme', kind: 'increment', access: 'offline', size: 1,
        change: 'Add contrast styling', criterionId: 'C-theme', testId: 'T-theme', fixture: { revision: 'counts-3', expected: 'dark' } },
      { id: 'stable-sort', requirementId: 'R-repeat', kind: 'increment', access: 'offline', size: 1,
        change: 'Sort by plot key in the exporter only', criterionId: 'C-repeat', testId: 'T-order',
        fixture: { revision: 'plots-1', before, expected, preserve } },
    ],
  };
  const plan = verificationMap(request);
  assert.equal(plan.scope, 'offline-only');
  assert.deepEqual(plan.assumptions, [{ id: 'dashboard', change: 'Dashboard as criterion' }]);
  assert.deepEqual(plan.missingRequirements, []);
  assert.deepEqual(plan.excluded.map(row => row.id), ['R-theme', 'R-runtime']);
  assert.deepEqual(plan.trace.map(({ goalId, requirementId, criterionId, testId }) => [goalId, requirementId, criterionId, testId]), [
    ['G-reconcile', 'R-export', 'C-export', 'T-reconcile'], ['G-replay', 'R-repeat', 'C-repeat', 'T-order'],
  ]);
  assert.equal(plan.trace[1].change, 'Sort by plot key in the exporter only');
  assert.equal(compareFixture(plan.trace[0].fixture, { revision: 'counts-3', after: totals }).status, 'matches');
  assert.equal(compareFixture(plan.trace[0].fixture, { revision: 'counts-3', after: { ...totals, total: 7 } }).status, 'mismatch');
  const observed = { revision: 'plots-1', before, after: expected, beforeInvariant: preserve, afterInvariant: preserve };
  assert.deepEqual(compareFixture(plan.trace[1].fixture, observed), { status: 'matches', baseline: true, target: true, preserved: true });
  assert.equal(compareFixture(plan.trace[1].fixture, { ...observed, afterInvariant: { ...preserve, rows: 3 } }).status, 'mismatch');
  assert.deepEqual(verificationMap({ ...request, candidates: request.candidates.filter(row => !['export', 'table-plus-summary'].includes(row.id)) })
    .missingRequirements, ['R-export']);
});

const repository = { revision: 'toy-elm-7', files: [
  { id: 'old-receipt', path: 'fixtures/receipt-r1.json', symbol: 'sample' },
  { id: 'check', path: 'test/old-receipt.test.mjs', symbol: 'oldCount' },
  { id: 'schema', path: 'schema/receipt-v2.json', symbol: 'properties' },
  { id: 'loader', path: 'src/load.mjs', symbol: 'readReceipt' },
  { id: 'endpoint', path: 'src/api.mjs', symbol: 'getReceipt' },
  { id: 'report', path: 'src/report.mjs', symbol: 'renderCount' },
  { id: 'alias', path: 'src/legacy.mjs', symbol: 'legacyReceipt' },
  { id: 'parser-fixture', path: 'fixtures/plots.tsv', symbol: 'elm-row' },
] };

// 022213d0, 39ac7afe, c34b59e9
test('pins the compatibility tradeoff and checks semantics before a dependency-ordered migration handoff', () => {
  const assertion = { kind: 'old-input-value', fixture: 'old-receipt', revision: 'receipt-1', expected: 6 };
  const request = { repository, requirementId: 'R-receipt', owner: 'methods', migration: {
    kept: 'Keep old count readable for one release', deferred: 'Remove old name',
    reason: 'Archived transects still use count', oldFixture: 'old-receipt', fixtureRevision: 'receipt-1', expectedOldValue: 6,
  }, steps: [
    { id: 'report', role: 'report', file: 'report', action: 'Keep the count on both formats', after: [] },
    { id: 'endpoint', role: 'interface', file: 'endpoint', action: 'Expose the new label and keep the alias', after: [] },
    { id: 'load', role: 'loader', file: 'loader', action: 'Read both field names', after: [] },
    { id: 'migrate', role: 'migration', file: 'schema', action: 'Declare schema v2', after: [] },
    { id: 'compat', role: 'compatibility-check', file: 'check', action: 'Pin old input behavior', after: [], assertion },
  ] };
  const plan = changePlan(request);
  assert.equal(plan.handoff, 'awaiting-scoped-review');
  assert.deepEqual(plan.decision, { kept: request.migration.kept, deferred: request.migration.deferred,
    reason: request.migration.reason, oldFixture: { revision: repository.revision, path: 'fixtures/receipt-r1.json', symbol: 'sample' },
    fixtureRevision: 'receipt-1' });
  assert.deepEqual(plan.ordered.map(({ id, path, symbol, after }) => [id, path, symbol, after]), [
    ['compat', 'test/old-receipt.test.mjs', 'oldCount', []], ['migrate', 'schema/receipt-v2.json', 'properties', ['compat']],
    ['load', 'src/load.mjs', 'readReceipt', ['migrate']], ['endpoint', 'src/api.mjs', 'getReceipt', ['load']],
    ['report', 'src/report.mjs', 'renderCount', ['endpoint']],
  ]);
  assert(plan.ordered.every(row => row.requirementId === 'R-receipt' && row.revision === repository.revision));
  const scopeReceipt = { revision: plan.revision, owner: 'methods', scope: plan.scope, decision: 'approved' };
  const reviewed = changePlan({ ...request, scopeReceipt });
  assert.equal(reviewed.handoff, 'review-only');
  assert.equal(reviewed.executionAuthority, false);
  for (const wrong of [{ ...assertion, kind: 'shape' }, { ...assertion, expected: 99 }]) {
    const missing = changePlan({ ...request, scopeReceipt, steps: request.steps.map(row => row.id === 'compat'
      ? { ...row, assertion: wrong } : row) });
    assert.deepEqual(missing.gaps, ['missing-old-input-value-assertion']);
    assert.equal(missing.handoff, 'withheld');
  }
  assert.equal(changePlan({ ...request, scopeReceipt, repository: { ...repository, revision: 'toy-elm-8' } }).handoff,
    'awaiting-scoped-review');
});

// 927e8f1d
test('parser queue links a pinned failing observation and expected post-edit value to the loader edit', () => {
  const fixture = { revision: 'parser-1', before: { error: 'one column' }, expected: { plot: 'elm', count: 4 },
    preserve: { plot: 'ash', count: 2 } };
  const plan = changePlan({ repository, requirementId: 'R-parser', owner: 'methods',
    steps: [{ id: 'parse', role: 'loader', file: 'loader', action: 'Split legacy rows on a tab when no comma is present', after: [] }],
    parserRegression: { file: 'parser-fixture', fixture } });
  assert.deepEqual(plan.regression, { ...fixture, requirementId: 'R-parser', editStepId: 'parse', status: 'planned-not-run',
    fixtureFile: { revision: 'toy-elm-7', path: 'fixtures/plots.tsv', symbol: 'elm-row' } });
  assert.equal(plan.ordered[0].action, 'Split legacy rows on a tab when no comma is present');
  const observation = { revision: 'parser-1', before: fixture.before, after: fixture.expected,
    beforeInvariant: fixture.preserve, afterInvariant: fixture.preserve };
  assert.equal(compareFixture(plan.regression, observation).status, 'matches');
  assert.equal(compareFixture(plan.regression, { ...observation, revision: 'parser-2' }).status, 'unbound');
  assert.equal(compareFixture(plan.regression, { ...observation, before: fixture.expected }).status, 'mismatch');
});

// d2d84d7a, cdb238d6, 74132d96
test('risk, baseline and alias checks distinguish records from authority and observed compatibility', () => {
  const preview = { kind: 'local-preview', inScope: true, preservesOriginal: true, recovery: 'discard-preview',
    impactKnown: true, approval: { matching: true } };
  assert.deepEqual([preview, { ...preview, kind: 'source-overwrite', preservesOriginal: false, recovery: 'none' },
    { ...preview, kind: 'public-submission' }, { ...preview, inScope: false }].map(actionRisk), [
    { disposition: 'preview-eligible', executionAuthority: false },
    { disposition: 'escalate-destructive-action', executionAuthority: false },
    { disposition: 'hold-external-submission', executionAuthority: false },
    { disposition: 'hold-for-scope-or-risk-review', executionAuthority: false },
  ]);
  const observed = { inputRevision: 'elm-1', runnerRevision: 'runner-1', configRevision: 'config-3', method: 'toy RSS', peakMiB: 39 };
  const limits = { capMiB: 48, targetP95Ms: 180 };
  assert.equal(resourceBaseline({ observed, limits, current: observed }).reviewRequired, false);
  assert.deepEqual(resourceBaseline({ observed, limits, current: { ...observed, inputRevision: 'elm-2' } }), {
    observed, hardLimit: { capMiB: 48 }, target: { p95Ms: 180 }, measurement: 'stale', changed: ['inputRevision'], reviewRequired: true,
  });
  const rename = { repository, schema: 'schema', outward: { field: 'plotCount', file: 'endpoint' },
    retained: { field: 'count', mapsTo: 'plotCount', file: 'alias', expected: 6 } };
  const brief = compatibilityBrief(rename);
  assert.equal(brief.status, 'review-only');
  assert.deepEqual([brief.schema.path, brief.proposed.path, brief.current.path], ['schema/receipt-v2.json', 'src/api.mjs', 'src/legacy.mjs']);
  assert.equal(brief.current.userBehavior, 'Existing readers use count.');
  assert.equal(brief.proposed.userBehavior, 'New readers use plotCount.');
  assert.equal(brief.retainedAlias.expected, 6);
  for (const retained of [null, { ...rename.retained, mapsTo: 'otherCount' }]) {
    assert.equal(compatibilityBrief({ ...rename, retained }).status, 'blocked');
  }
});

// 2506a304, 5631fcc1
test('ordered reviews and exact feedback block the next piece despite byte-valid artifacts', () => {
  const units = instantiate({ id: 'elm', units: [
    { key: 'protocol', owner: 'methods', scope: 'elm protocol', acceptance: 'Confirm labels', artifact: 'two labels' },
    { key: 'inventory', owner: 'records', scope: 'elm inventory', acceptance: 'Confirm files', artifact: 'one file' },
  ] });
  const [protocol] = units;
  const ownerReceipts = new Map(units.map(({ id, owner, revision, artifactSha256 }) =>
    [id, { owner, revision, artifactSha256, decision: 'approved' }]));
  const observations = rows => new Map(rows.map(row => [row.id, Buffer.from(row.artifact)]));
  const piece = { id: 'piece-1', unitId: protocol.id, specReviewer: 'spec', qualityReviewer: 'quality',
    feedback: { questionId: 'check-labels', question: 'Keep both plot labels?', responder: 'methods' } };
  const context = { units, ownerReceipts, observedBytes: observations(units), pieces: [piece] };
  const spec = { pieceId: piece.id, revision: protocol.revision, stage: 'spec', reviewer: 'spec', order: 1, outcome: 'passed' };
  const quality = { ...spec, stage: 'quality', reviewer: 'quality', order: 2, outcome: 'pending' };
  const pending = revisionGatePlan({ ...context, dispositions: [spec, quality], replies: [] });
  assert.deepEqual(pending.reviews[0].review.map(stage => stage.state), ['passed', 'pending']);
  assert.equal(pending.nextBatch, 'blocked');
  const changedUnits = amend(units, { key: 'protocol', scope: protocol.scope, artifact: 'three labels' });
  const changed = revisionGatePlan({ ...context, units: changedUnits, observedBytes: observations(changedUnits), dispositions: [spec, quality], replies: [] });
  assert.equal(changed.gates[0].byteMatch, true);
  assert.equal(changed.gates[0].state, 'owner-review-required');
  assert.deepEqual(changed.gates[1], pending.gates[1]);
  assert.deepEqual(changed.reviews[0].review.map(({ superseded }) => superseded[0].outcome), ['passed', 'pending']);
  assert.equal(changed.nextBatch, 'blocked');
  const reply = { ...piece.feedback, pieceId: piece.id, revision: protocol.revision, replyId: 'r-1',
    answer: 'Yes, retain both plots.', outcome: 'satisfactory' };
  const passed = { ...quality, outcome: 'passed' };
  for (const replies of [[], [{ ...reply, pieceId: 'other-piece' }], [{ ...reply, question: 'Change labels?' }],
    [{ ...reply, revision: 'other-revision' }], [{ ...reply, responder: 'records' }],
    [{ ...reply, answer: 'Received.', outcome: 'acknowledged' }]]) {
    const waiting = revisionGatePlan({ ...context, dispositions: [spec, passed], replies });
    assert.equal(waiting.reviews[0].feedback, 'awaiting-exact-reply');
    assert.equal(waiting.gates[0].byteMatch, true);
    assert.equal(waiting.nextBatch, 'blocked');
  }
  const early = revisionGatePlan({ ...context, dispositions: [spec, { ...passed, order: 0 }], replies: [reply] });
  assert.equal(early.reviews[0].review[1].state, 'held-for-spec');
  assert.equal(early.nextBatch, 'blocked');
  const recorded = revisionGatePlan({ ...context, dispositions: [spec, passed], replies: [reply] });
  assert.equal(recorded.nextBatch, 'review-only');
  assert.equal(recorded.releaseAuthority, false);
});

// 760bb619
test('selected annotation design holds for scoped sign-off, malformed import preserves the ledger', () => {
  const request = { designId: 'elm-screen', owner: 'curator', selectedId: 'local', selectionReason: 'Avoid sharing unpublished titles.',
    options: [{ id: 'shared', privacy: 'Titles leave the local review', reproducibility: 'One frozen version for all collaborators' },
      { id: 'local', privacy: 'Titles stay local', reproducibility: 'Each reviewer must supply the same revision pin' }] };
  const proposed = toolingBrief(request);
  assert.equal(proposed.selected.id, 'local');
  assert.deepEqual(proposed.rejected, [request.options[0]]);
  assert.deepEqual(proposed.requirements, { goal: 'deduplicate-by-stable-id', nonGoal: 'automated-exclusion', malformedInput: 'ledger-unchanged' });
  assert.equal(proposed.planning, 'stop-before-implementation-planning');
  const signoff = { designId: request.designId, owner: request.owner, revision: proposed.revision, scope: proposed.scope, decision: 'approved' };
  assert.equal(toolingBrief({ ...request, signoff: { ...signoff, scope: 'general' } }).planning, 'stop-before-implementation-planning');
  assert.equal(toolingBrief({ ...request, signoff, selectedId: 'shared' }).planning, 'stop-before-implementation-planning');
  assert.equal(toolingBrief({ ...request, signoff }).planning, 'eligible-for-review-by-record');
  assert.equal(toolingBrief({ ...request, signoff }).executionAuthority, false);
  const ledger = [{ id: 'elm-1', label: 'First Elm Note', decision: 'needs-review' }];
  const before = JSON.stringify(ledger);
  const valid = { id: 'elm-2', label: 'Second Elm Note', decision: 'exclude' };
  const failure = screenImportPreview(ledger, [valid, { id: 'elm-3' }]);
  assert.equal(failure.status, 'malformed');
  assert.equal(JSON.stringify(failure.ledger), before);
  const preview = screenImportPreview(ledger, [valid, { ...valid, label: 'Duplicate' }, { ...ledger[0], label: 'Different title' }]);
  assert.deepEqual(preview.ledger, [ledger[0], { id: 'elm-2', label: 'Second Elm Note' }]);
  assert.equal(JSON.stringify(ledger), before);
});
