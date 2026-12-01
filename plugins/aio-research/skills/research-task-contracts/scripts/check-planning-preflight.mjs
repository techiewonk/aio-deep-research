// Check planning readiness and action scope without granting execution authority.
import { isDeepStrictEqual as equal } from 'node:util';
import { sha256 } from './check-task-intent-and-review-receipts.mjs';
import { analyzeDeliveryGraph, validatePlanningFields } from './delivery-graph-analysis.mjs';
import { parsePinnedRecord, reconcileSliceEvidence } from './check-revision-bound-slice-evidence.mjs';

const id = x => typeof x === 'string' && /^[a-zA-Z0-9][\w.-]{0,79}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const path = x => typeof x === 'string' && x.split('/').every(part => id(part) || /^\.[\w-]+$/.test(part));
const copy = x => structuredClone(x);
function check(ok, message) { if (!ok) throw new TypeError(message); }
function index(rows, valid) {
  check(Array.isArray(rows), 'Expected a row list');
  const byId = new Map();
  for (const row of rows) {
    check(row && id(row.id) && !byId.has(row.id) && valid(row), 'Invalid or duplicate row');
    byId.set(row.id, row);
  }
  return byId;
}
const boundedId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/u.test(value) && !/\s/u.test(value);
function need(condition, message) { if (!condition) throw new TypeError(message); }
function boundedIndex(rows, valid) {
  need(Array.isArray(rows) && rows.length <= 32, 'Expected at most 32 rows.');
  const byId = new Map();
  for (const row of rows) {
    need(boundedId(row?.id) && !byId.has(row.id) && valid(row), 'Invalid or duplicate row.');
    byId.set(row.id, row);
  }
  return byId;
}

function inventory(record) {
  check(id(record.revision), 'Inventory revision required');
  return index(record.files, row => path(row.path) && text(row.symbol));
}
const pin = (record, files, fileId) => {
  check(files.has(fileId), 'Uncited file');
  const { path, symbol } = files.get(fileId);
  return { revision: record.revision, path, symbol };
};
const ranks = ['compatibility-check', 'migration', 'loader', 'interface', 'report'];

export function changePlan({ repository, requirementId, owner, steps, migration, parserRegression, scopeReceipt }) {
  const files = inventory(repository);
  check(id(requirementId) && id(owner), 'Missing requirement ID or review owner');
  check(migration || parserRegression, 'Expected migration or parser regression');
  const byId = index(steps, row => ranks.includes(row.role) && files.has(row.file) && text(row.action) &&
    Array.isArray(row.after) && row.after.every(id));
  const gaps = [], ordered = [];
  const byRole = new Map();
  const prerequisites = new Map();
  for (const row of byId.values()) {
    check(!byRole.has(row.role) && row.after.every(ref => byId.has(ref)), 'Duplicate seam or unknown prerequisite');
    byRole.set(row.role, row);
    prerequisites.set(row.id, new Set(row.after));
  }
  let decision = null;
  if (migration) {
    check(text(migration.kept) && text(migration.deferred) && text(migration.reason) && id(migration.fixtureRevision) &&
      files.has(migration.oldFixture) && Object.hasOwn(migration, 'expectedOldValue'), 'Incomplete migration decision');
    decision = { kept: migration.kept, deferred: migration.deferred, reason: migration.reason,
      oldFixture: pin(repository, files, migration.oldFixture), fixtureRevision: migration.fixtureRevision };
    for (const role of ranks) if (!byRole.has(role)) gaps.push(`missing-${role}`);
    const assertion = byRole.get('compatibility-check')?.assertion;
    if (assertion?.kind !== 'old-input-value' || assertion.fixture !== migration.oldFixture ||
        assertion.revision !== migration.fixtureRevision || !Object.hasOwn(assertion, 'expected') ||
        !equal(assertion.expected, migration.expectedOldValue)) gaps.push('missing-old-input-value-assertion');
    // Keep the behavioral guard before edits, then follow the data path.
    const chain = ranks.map(role => byRole.get(role)).filter(Boolean);
    for (let n = 1; n < chain.length; n++) prerequisites.get(chain[n].id).add(chain[n - 1].id);
  }
  let regression = null;
  if (parserRegression) {
    const { file, fixture } = parserRegression;
    check(byRole.has('loader') && id(fixture?.revision) && Object.hasOwn(fixture, 'before') &&
      Object.hasOwn(fixture, 'expected') && Object.hasOwn(fixture, 'preserve') && !equal(fixture.before, fixture.expected),
    'Parser regression needs a failing baseline, target, invariant and loader edit');
    const { revision, before, expected, preserve } = copy(fixture);
    regression = { requirementId, revision, before, expected, preserve, fixtureFile: pin(repository, files, file),
      editStepId: byRole.get('loader').id, status: 'planned-not-run' };
  }
  const emitted = new Set();
  while (emitted.size < byId.size) {
    const next = [...byId.values()].find(row => !emitted.has(row.id) &&
      [...prerequisites.get(row.id)].every(ref => emitted.has(ref)));
    check(next, 'Cyclic plan');
    emitted.add(next.id);
    const { id, role, file, action, assertion } = next;
    ordered.push({ id, role, requirementId, ...pin(repository, files, file), action,
      after: [...prerequisites.get(id)], ...(assertion === undefined ? {} : { assertion: copy(assertion) }) });
  }
  const revision = sha256(JSON.stringify([repository.revision, requirementId, owner, decision, ordered, regression, gaps]));
  const scope = 'local-change-plan-handoff';
  const scoped = scopeReceipt?.owner === owner && scopeReceipt.revision === revision &&
    scopeReceipt.scope === scope && scopeReceipt.decision === 'approved';
  return { requirementId, owner, revision, scope, decision, ordered, regression, gaps,
    handoff: gaps.length ? 'withheld' : scoped ? 'review-only' : 'awaiting-scoped-review', executionAuthority: false };
}

export function actionRisk({ kind, inScope, preservesOriginal, recovery, impactKnown }) {
  let disposition;
  if (kind === 'public-submission') disposition = 'hold-external-submission';
  else if (kind === 'source-overwrite') disposition = 'escalate-destructive-action';
  else if (kind === 'local-preview' && inScope === true && preservesOriginal === true &&
    recovery === 'discard-preview' && impactKnown === true) disposition = 'preview-eligible';
  else disposition = 'hold-for-scope-or-risk-review';
  return { disposition, executionAuthority: false };
}

export function compatibilityBrief({ repository, schema, outward, retained }) {
  const files = inventory(repository);
  check(id(outward?.field) && files.has(schema) && files.has(outward.file), 'Missing schema or proposed user path');
  const alias = id(retained?.field) && retained.field !== outward.field && retained.mapsTo === outward.field &&
    files.has(retained.file) && Object.hasOwn(retained, 'expected');
  return { status: alias ? 'review-only' : 'blocked', schema: pin(repository, files, schema),
    proposed: { userBehavior: `New readers use ${outward.field}.`, ...pin(repository, files, outward.file) },
    current: alias ? { userBehavior: `Existing readers use ${retained.field}.`,
      ...pin(repository, files, retained.file) } : null,
    retainedAlias: alias ? { behavior: `${retained.field} remains readable and returns the same value as ${outward.field}.`,
      field: retained.field, mapsTo: retained.mapsTo, expected: copy(retained.expected) } : null,
    gaps: alias ? [] : ['missing-retained-alias-mapping'] };
}

export function preflightOwnership({ units, planBytes, planSha256, receiptBytes, receiptSha256 }) {
  const evidence = reconcileSliceEvidence(planBytes, planSha256, receiptBytes, receiptSha256);
  const plan = parsePinnedRecord(planBytes, planSha256);
  const receipts = parsePinnedRecord(receiptBytes, receiptSha256).receipts;
  const tasks = boundedIndex(units, row => Array.isArray(row.prerequisites) && row.prerequisites.every(boundedId) &&
    new Set(row.prerequisites).size === row.prerequisites.length);
  need(tasks.size === plan.slices.length && plan.slices.every(slice => tasks.has(slice.id)), 'Graph and pinned evidence plan must name the same units.');
  for (const task of tasks.values()) validatePlanningFields(task);
  const remaining = new Set(tasks.keys());
  const order = [];
  const unknownPrerequisites = units.flatMap(task => task.prerequisites.filter(key => !tasks.has(key))
    .map(prerequisiteId => ({ taskId: task.id, prerequisiteId })));
  for (let changed = true; changed;) {
    changed = false;
    for (const key of remaining) {
      if (tasks.get(key).prerequisites.every(dep => !remaining.has(dep))) {
        remaining.delete(key);
        order.push(key);
        changed = true;
      }
    }
  }
  const cycleBlockedTaskIds = [...remaining];
  if (unknownPrerequisites.length || cycleBlockedTaskIds.length) {
    return { status: 'blocked', unknownPrerequisites, cycleBlockedTaskIds, parallelEligibleIds: [] };
  }
  const rejected = new Set([...evidence.staleReceiptIds, ...evidence.mismatchedReceiptIds]);
  const failed = new Map(receipts.filter(row => row.outcome === 'fail' && !rejected.has(row.id)).map(row => [row.slice, row.id]));
  const passed = new Set(evidence.currentPassingSliceIds);
  const blockedUnits = [];
  const ready = new Map();
  const cleared = new Set();
  for (const key of order) {
    const task = tasks.get(key);
    const blockers = task.prerequisites.filter(dep => !cleared.has(dep)).map(unitId => ({ unitId,
      reason: failed.has(unitId) ? 'current-predecessor-failed' : passed.has(unitId) ? 'predecessor-chain-blocked'
        : 'current-predecessor-unverified', receiptId: failed.get(unitId) ?? null }));
    if (blockers.length) blockedUnits.push({ unitId: key, blockers });
    else if (passed.has(key)) cleared.add(key);
    else if (!failed.has(key)) ready.set(key, { ...task, prerequisites: [] });
  }
  const { writeConflicts, writeConflictCount } = analyzeDeliveryGraph(ready, [...ready.keys()], {
    status: 'order-suggested', unknownPrerequisites, cycleBlockedTaskIds,
  });
  return { status: writeConflictCount ? 'blocked' : 'preflight-only', writeConflicts, writeConflictCount, blockedUnits,
    currentFailures: [...failed].map(([unitId, receiptId]) => ({ unitId, receiptId })),
    parallelEligibleIds: writeConflictCount ? [] : [...ready.keys()].sort() };
}

const actionPolicy = new Map([
  ['local-draft', ['preview-only', 'inspect-reversible-diff', 'no-write']],
  ['scratch-transform', ['fixture-check-only', 'deterministic-fixture-check', 'isolated']],
  ['shared-canonical-change', ['independent-review-required', 'independent-review', 'serialized']],
  ['irreplaceable-overwrite', ['ask-before-overwrite', 'confirm-irreplaceable-target', 'serialized']],
  ['restricted-export', ['block-restricted-export', 'verify-export-scope-and-authority', 'no-write']],
  ['public-submit', ['block-external-submission', 'verify-public-destination-and-authority', 'no-write']],
]);

export function classifyPlanningAction(action, matchingRecord = null) {
  need(boundedId(action?.id) && boundedId(action.revision) && boundedId(action.target) && actionPolicy.has(action.kind), 'Invalid action scope.');
  const { id: actionId, revision, target, kind } = action;
  const [disposition, verification, writePolicy] = actionPolicy.get(kind);
  let preview = null;
  if (kind === 'local-draft') {
    need(boundedId(action.from) && boundedId(action.to) && action.from !== action.to, 'Expected distinct local preview names.');
    preview = { from: action.from, to: action.to };
  }
  const requiredScope = { id: actionId, revision, target, kind, ...(preview ?? {}) };
  return { kind, disposition, verification, writePolicy, preview, requiredScope,
    recordMatches: equal(matchingRecord, requiredScope), authorization: 'not-established', executionAllowed: false };
}
