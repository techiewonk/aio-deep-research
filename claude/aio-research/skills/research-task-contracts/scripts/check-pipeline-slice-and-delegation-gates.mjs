import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { analyzeDeliveryGraph, validatePlanningFields } from './delivery-graph-analysis.mjs';
import { planDelegation, reconcileDelegation } from './check-bounded-research-handoff.mjs';
import { assessSliceProofs, sampleFinding } from './check-research-handoff-readiness-returns-and-closeout.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/u.test(value);
const stated = value => typeof value === 'string' && value.length <= 512 && Boolean(value.trim());
function requireRecord(ok) {
  if (!ok) throw new TypeError('Invalid planning follow-up record');
}
function index(rows, key) {
  requireRecord(Array.isArray(rows) && rows.length <= 32);
  const found = new Map();
  for (const row of rows) {
    requireRecord(row && id(row[key]) && !found.has(row[key]));
    found.set(row[key], row);
  }
  return found;
}

// Each fixture starts at the slice's input boundary, not at its predecessor's output.
function pipelineFixture(sliceId) {
  switch (sliceId) {
    case 'import-finding': {
      const { fixture, expected } = sampleFinding({ useImporter: false });
      return { input: fixture, expected };
    }
    case 'metric-total': return { input: [{ label: 'dew', count: 0 }, { label: 'mist', count: 7 },
      { label: 'rain', count: 4 }], expected: 11 };
    case 'plain-export': return { input: 13, expected: 'total=13\n' };
    default: throw new TypeError('Unknown pipeline slice');
  }
}
function fixtureContract(sliceId) {
  const fixture = { schemaVersion: 1, id: `${sliceId}-known-answer`, ...pipelineFixture(sliceId) };
  return { fixture, fixtureSha256: hash(JSON.stringify(fixture)) };
}
export function checkPipelineFixture(sliceId) {
  const { fixture, fixtureSha256 } = fixtureContract(sliceId);
  const observed = sliceId === 'import-finding' ? sampleFinding().observed
    : sliceId === 'metric-total' ? fixture.input.reduce((sum, row) => sum + row.count, 0)
      : `total=${fixture.input}\n`;
  return { fixture, fixtureSha256, observed, outcome: isDeepStrictEqual(fixture.expected, observed) ? 'pass' : 'fail' };
}

export function planPipelineDelivery({ revision, ownerId, reviewers, reviews = [] }) {
  requireRecord(id(revision) && id(ownerId));
  const definitions = [['import-finding', []], ['metric-total', ['import-finding']], ['plain-export', ['metric-total']]];
  const known = new Set(definitions.map(([sliceId]) => sliceId));
  const slots = index(reviewers, 'sliceId');
  const receipts = index(reviews, 'sliceId');
  requireRecord([...slots.keys(), ...receipts.keys()].every(sliceId => known.has(sliceId)));
  requireRecord([...slots.values()].every(slot => id(slot.reviewerId) && typeof slot.available === 'boolean'));
  const slices = definitions.map(([sliceId, dependencies]) => {
    const { fixture, fixtureSha256 } = fixtureContract(sliceId);
    const slot = slots.get(sliceId);
    const review = receipts.get(sliceId);
    const current = review?.revision === revision && review.fixtureSha256 === fixtureSha256 &&
      review.reviewerId === slot?.reviewerId && id(review.receiptId) && review.outcome === 'pass' &&
      isDeepStrictEqual(review.observed, fixture.expected);
    return { id: sliceId, dependencies, ownerId, fixture, fixtureSha256, fixtureId: fixture.id,
      fixtureProducers: [sliceId], independentReviewerId: slot?.reviewerId ?? null,
      reviewerAvailable: slot?.available === true, candidateOutcome: current ? 'pass' : undefined,
      candidateReceiptId: current ? review.receiptId : undefined };
  });
  const assessed = assessSliceProofs(slices);
  return { revision, milestones: slices.map((slice, i) => {
    const { id: sliceId, dependencies, fixture, fixtureSha256 } = slice;
    const { status, waitingOn, blockers } = assessed[i];
    return { id: sliceId, dependencies, fixture, fixtureSha256, status, waitingOn, blockers,
      reviewReceiptId: status === 'pass-recorded' ? slice.candidateReceiptId : null };
  }), deferredOptions: [{ id: 'dashboard-styling', reason: 'Cosmetic; not needed for the plain export',
    reconsiderAfter: 'plain-export' }] };
}

function delegationReport(plan) {
  const { tasks } = JSON.parse(plan.bytes);
  const byId = new Map(tasks.map(task => [task.id, task]));
  const unknownPrerequisites = tasks.flatMap(task => task.prerequisites.filter(dep => !byId.has(dep))
    .map(dep => ({ taskId: task.id, prerequisiteId: dep })));
  const order = [];
  const ordered = new Set();
  for (;;) {
    const ready = tasks.filter(task => !ordered.has(task.id) && task.prerequisites.every(dep => ordered.has(dep)));
    if (!ready.length) break;
    for (const task of ready) { order.push(task.id); ordered.add(task.id); }
  }
  const cycleBlockedTaskIds = unknownPrerequisites.length ? [] : tasks.filter(task => !ordered.has(task.id)).map(task => task.id);
  return analyzeDeliveryGraph(byId, order, { schemaVersion: 2, inputSha256: hash(plan.bytes),
    status: 'ready', unknownPrerequisites, cycleBlockedTaskIds });
}

// Replay only declared, synthetic observations. A matching record is never native isolation evidence.
export function assessDelegationHandoff({ revision, writers, reviewer, candidateBytes = null, returns = [], branchObservations = [] }) {
  requireRecord(id(revision) && (candidateBytes === null || (Buffer.isBuffer(candidateBytes) &&
    candidateBytes.length > 0 && candidateBytes.length <= 16 * 1024)) &&
    id(reviewer?.id) && id(reviewer.owner) && id(reviewer.evidence));
  const byWriter = index(writers, 'id');
  requireRecord(byWriter.size >= 2 && !byWriter.has(reviewer.id));
  const branches = new Set();
  for (const writer of writers) {
    validatePlanningFields(writer);
    requireRecord(id(writer.owner) && id(writer.branchId) && !branches.has(writer.branchId) &&
      pin(writer.baseSha256) && id(writer.evidence) && writer.writePaths.length > 0 &&
      Array.from(writer.writePaths).every(path => typeof path === 'string') &&
      Array.isArray(writer.prerequisites) && writer.prerequisites.length <= 32 &&
      Array.from(writer.prerequisites).every(id) && new Set(writer.prerequisites).size === writer.prerequisites.length);
    branches.add(writer.branchId);
  }
  const received = index(returns, 'taskId');
  const observed = index(branchObservations, 'taskId');
  requireRecord([...received.keys()].every(key => byWriter.has(key) || reviewer.id === key) &&
    [...observed.keys()].every(key => byWriter.has(key)));
  const candidateSha256 = candidateBytes === null ? null : hash(candidateBytes);
  const reviewTask = { id: reviewer.id, owner: reviewer.owner, evidence: reviewer.evidence,
    context: 'inline', prerequisites: [...byWriter.keys()], writePaths: [], durationMinutes: 1, reviewCombined: true };
  const plan = planDelegation([...writers.map(({ id, owner, evidence, writePaths, durationMinutes, prerequisites }) =>
    ({ id, owner, evidence, writePaths, durationMinutes, prerequisites, context: 'shared' })), reviewTask],
  { combinedReviewId: reviewer.id });
  const report = delegationReport(plan);
  const rec = reconcileDelegation(plan, report, revision, returns);
  const writerOwners = new Set(writers.map(writer => writer.owner));
  const currentReturns = new Set(rec.coverage.filter(row => row.state === 'received').map(row => row.taskId));
  const branchChecks = writers.map(writer => {
    const row = observed.get(writer.id);
    const returned = received.get(writer.id);
    const scoped = Array.isArray(row?.changedPaths) && row.changedPaths.length > 0 &&
      row.changedPaths.length <= writer.writePaths.length && new Set(row.changedPaths).size === row.changedPaths.length &&
      Array.from(row.changedPaths).every(path => writer.writePaths.includes(path));
    const matches = scoped && currentReturns.has(writer.id) && row.revision === revision && row.branchId === writer.branchId &&
      row.baseSha256 === writer.baseSha256 && pin(row.outputSha256) && row.outputSha256 === returned?.outputSha256 &&
      id(row.receiptId) && id(row.observerId) && !writerOwners.has(row.observerId) && stated(row.observation);
    return { taskId: writer.id, status: !row ? 'missing' : matches ? 'matches-record' : 'mismatch',
      outputSha256: matches ? row.outputSha256 : null };
  });
  const reviewReturn = received.get(reviewer.id);
  const currentInputs = branchChecks.map(({ taskId, outputSha256 }) => ({ taskId, outputSha256 }));
  const reviewCurrent = candidateSha256 !== null && !writerOwners.has(reviewer.owner) &&
    reviewReturn?.candidateSha256 === candidateSha256 && currentReturns.has(reviewer.id) &&
    currentInputs.every(row => row.outputSha256 !== null) && isDeepStrictEqual(reviewReturn.inputs, currentInputs);
  const ready = rec.synthesis === 'ready-for-local-review' && reviewCurrent;
  return { ...rec, candidateSha256, branchChecks, review: reviewCurrent ? 'matches-record' : 'unresolved',
    unknownPrerequisites: report.unknownPrerequisites, cycleBlockedTaskIds: report.cycleBlockedTaskIds,
    synthesis: ready ? 'ready-for-local-review' : 'incomplete', isolation: 'unverified',
    handoff: ready ? 'awaiting-native-verification' : 'blocked' };
}
