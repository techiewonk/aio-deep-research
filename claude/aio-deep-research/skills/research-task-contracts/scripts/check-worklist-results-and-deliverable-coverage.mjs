import { createHash } from 'node:crypto';

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value) && !/\s/u.test(value);
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/u.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && !!value.trim();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = record => hash(JSON.stringify(record));
const scalar = value => typeof value === 'boolean' || Number.isFinite(value) || text(value);
const order = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function requireThat(condition, reason) {
  if (!condition) throw new TypeError(reason);
}

function index(rows, validate, label) {
  requireThat(Array.isArray(rows) && rows.length <= 64, `Invalid ${label} list`);
  const byId = new Map();
  for (const row of rows) {
    requireThat(row && id(row.id) && !byId.has(row.id) && validate(row), `Invalid or duplicate ${label} row`);
    byId.set(row.id, row);
  }
  return byId;
}

function batchContract(batch) {
  requireThat(id(batch.id) && id(batch.ownerId) && id(batch.destinationId) && digest(batch.outlineSha256), 'Invalid batch identity');
  const fields = [...index(batch.fields, row => text(row.definition) &&
    ['core', 'detail'].includes(row.tier) && typeof row.required === 'boolean', 'field').values()].sort(order);
  const items = [...index(batch.items, row => ['core', 'full'].includes(row.tier), 'item').values()].sort(order);
  requireThat(fields.some(field => field.tier === 'core' && field.required) && items.length, 'Empty batch contract');
  const schemaSha256 = pin(fields.map(({ id, definition, tier, required }) => [id, definition, tier, required]));
  const batchSha256 = pin([batch.id, batch.ownerId, batch.destinationId, batch.outlineSha256,
    schemaSha256, items.map(({ id, tier }) => [id, tier])]);
  return { fields, items, schemaSha256, batchSha256 };
}

export function pinWorklist(batch) {
  const { schemaSha256, batchSha256 } = batchContract(batch);
  return { schemaSha256, batchSha256 };
}

export function inspectWorklist(batch, approval, resultRows) {
  const { fields, items, batchSha256, schemaSha256 } = batchContract(batch);
  const gate = !approval ? 'awaiting-review'
    : approval.ownerId !== batch.ownerId || approval.batchSha256 !== batchSha256 ? 'stale-review'
    : approval.decision === 'approved' ? 'approved-recorded' : 'not-approved';
  const results = index(resultRows, row => digest(row.batchSha256) && digest(row.schemaSha256), 'result');
  requireThat([...results.keys()].every(key => items.some(item => item.id === key)), 'Unknown result item ID');
  const uncertainty = [];
  const rows = items.map(item => {
    const result = results.get(item.id);
    if (gate !== 'approved-recorded') return { id: item.id, status: 'blocked' };
    if (!result) return { id: item.id, status: 'pending' };
    if (result.batchSha256 !== batchSha256 || result.schemaSha256 !== schemaSha256) return { id: item.id, status: 'stale' };
    const applicable = fields.filter(field => item.tier === 'full' || field.tier === 'core');
    const values = index(result.fields, () => true, 'answer');
    const unexpectedFieldIds = [...values.keys()].filter(key => !applicable.some(field => field.id === key));
    const missingFieldIds = [], invalidFieldIds = [];
    for (const field of applicable) {
      const answer = values.get(field.id);
      if (!answer) {
        if (field.required) missingFieldIds.push(field.id);
      } else if (answer.state === 'unknown' && id(answer.uncertaintyId) && !Object.hasOwn(answer, 'value')) {
        uncertainty.push({ itemId: item.id, fieldId: field.id, uncertaintyId: answer.uncertaintyId });
      } else if (answer.state !== 'answered' || !scalar(answer.value) || Object.hasOwn(answer, 'uncertaintyId')) {
        invalidFieldIds.push(field.id);
      }
    }
    const status = missingFieldIds.length || invalidFieldIds.length || unexpectedFieldIds.length ? 'incomplete' : 'complete-record';
    return { id: item.id, status, missingFieldIds, invalidFieldIds, unexpectedFieldIds };
  });
  return { gate, batchSha256, schemaSha256, rows, uncertainty,
    completeCount: rows.filter(row => row.status === 'complete-record').length };
}

export function inspectDeliverableCoverage(contract, snapshot) {
  requireThat(digest(contract.pipelineSha256) && snapshot.pipelineSha256 === contract.pipelineSha256, 'Pipeline revision mismatch');
  const units = index(contract.units, row => id(row.phaseId) && typeof row.required === 'boolean', 'unit');
  requireThat([...units.values()].some(unit => unit.required), 'No terminal prerequisites');
  const specs = index(contract.deliverables, row => typeof row.required === 'boolean' &&
    (row.due === 'terminal' ? row.unitId === undefined : row.due === 'unit-complete' && units.has(row.unitId)), 'deliverable');
  const states = index(snapshot.units, row => units.has(row.id) && ['complete', 'pending', 'blocked'].includes(row.status), 'unit status');
  const receipts = index(snapshot.receipts, row => specs.has(row.id) && digest(row.artifactSha256), 'deliverable receipt');
  const terminal = [...units.values()].filter(unit => unit.required).every(unit => states.get(unit.id)?.status === 'complete');
  const rows = [...specs.values()].map(spec => {
    const due = spec.due === 'terminal' ? terminal : states.get(spec.unitId)?.status === 'complete';
    const status = !due ? 'not-due' : receipts.has(spec.id) ? 'receipt-recorded' : spec.required ? 'missing-required' : 'optional-absent';
    return { id: spec.id, unitId: spec.unitId ?? null, phaseId: units.get(spec.unitId)?.phaseId ?? null, status };
  });
  return { terminal, rows, missingRequiredIds: rows.filter(row => row.status === 'missing-required').map(row => row.id) };
}

const rubrics = new Map([
  ['review', { id: 'review-v1', checks: ['critical-source', 'claim-trace', 'limits'], hard: 'critical-source', route: 'review-evidence-owner' }],
  ['idea-memo', { id: 'idea-memo-v1', checks: ['research-question', 'distinct-contribution', 'next-check'], hard: 'research-question', route: 'idea-memo-owner' }],
]);

export function scoreDeliverableReviews(deliverables, assessments) {
  const candidates = index(deliverables, row => rubrics.has(row.kind) && digest(row.candidateSha256), 'candidate');
  const reviews = index(assessments, row => candidates.has(row.id) && digest(row.candidateSha256) && id(row.rubricId), 'assessment');
  return [...candidates.values()].map(candidate => {
    const rubric = rubrics.get(candidate.kind);
    const review = reviews.get(candidate.id);
    const current = review?.candidateSha256 === candidate.candidateSha256 && review.rubricId === rubric.id;
    const evidence = current ? index(review.checks, row => rubric.checks.includes(row.id) &&
      ['pass', 'fail', 'unassessed'].includes(row.outcome) && (row.outcome === 'unassessed' || id(row.evidenceId)), 'rubric check') : new Map();
    const checks = rubric.checks.map(checkId => {
      const check = evidence.get(checkId);
      const outcome = check?.outcome ?? 'unassessed';
      return { id: checkId, outcome, evidenceId: outcome === 'unassessed' ? null : check.evidenceId };
    });
    const passCount = checks.filter(check => check.outcome === 'pass').length;
    const hardOutcome = evidence.get(rubric.hard)?.outcome;
    const disposition = hardOutcome === 'fail' ? 'fail'
      : checks.some(check => check.outcome === 'unassessed') ? 'awaiting-assessment' : passCount >= 2 ? 'pass' : 'fail';
    return { id: candidate.id, candidateSha256: candidate.candidateSha256, rubricId: rubric.id,
      assessment: current ? 'current' : review ? 'stale' : 'missing', checks, passCount, threshold: 2,
      hardCheckId: rubric.hard, disposition, route: disposition === 'pass' ? null : rubric.route };
  });
}

export function assessGoal({ rootId, requirements, nodes, receipts }) {
  requireThat(Array.isArray(requirements) && requirements.length > 0 && requirements.length <= 64 &&
    [...requirements].every(id) && new Set(requirements).size === requirements.length, 'Invalid requirements');
  const graph = index(nodes, row => ['leaf', 'all', 'any'].includes(row.kind) &&
    (row.kind === 'leaf' || (Array.isArray(row.children) && row.children.length > 0 &&
      row.children.length <= 64 && [...row.children].every(id) && new Set(row.children).size === row.children.length)), 'node');
  requireThat(graph.has(rootId), 'Missing root');
  const observed = index(receipts, row => graph.get(row.id)?.kind === 'leaf' && digest(row.leafSha256) &&
    digest(row.candidateSha256) && scalar(row.value), 'goal receipt');
  const findings = [], reachable = new Set(), visited = new Set(), active = new Set();
  const covered = new Set();
  function visit(key, fromRoot) {
    if (active.has(key)) return;
    if (visited.has(key)) return;
    const node = graph.get(key);
    active.add(key);
    if (fromRoot) reachable.add(key);
    if (node.kind === 'leaf') {
      if (requirements.includes(node.requirementId)) {
        if (fromRoot) covered.add(node.requirementId);
      } else findings.push({ id: key, issue: 'unknown-requirement' });
      if (!text(node.measure) || !digest(node.candidateSha256) || !scalar(node.expected) || node.operator !== 'equals') {
        findings.push({ id: key, issue: 'unmeasurable-leaf' });
      }
    } else {
      for (const child of node.children) {
        if (!graph.has(child)) findings.push({ id: key, childId: child, issue: 'unknown-child' });
        else if (active.has(child)) findings.push({ id: key, childId: child, issue: 'cycle' });
        else visit(child, fromRoot);
      }
    }
    active.delete(key);
    visited.add(key);
  }
  visit(rootId, true);
  for (const key of graph.keys()) {
    if (!reachable.has(key)) findings.push({ id: key, issue: 'unreachable-node' });
    visit(key, false);
  }
  for (const key of requirements) if (!covered.has(key)) findings.push({ id: key, issue: 'orphan-requirement' });
  if (findings.length) return { status: 'invalid-graph', findings, leaves: [] };

  const decisions = new Map(), leaves = [];
  function evaluate(key) {
    if (decisions.has(key)) return decisions.get(key);
    const node = graph.get(key);
    let met;
    if (node.kind === 'leaf') {
      const leafSha256 = pin([key, node.requirementId, node.measure, node.operator, node.expected, node.candidateSha256]);
      const receipt = observed.get(key);
      const status = !receipt ? 'unrun'
        : receipt.leafSha256 !== leafSha256 || receipt.candidateSha256 !== node.candidateSha256 ? 'stale'
        : receipt.value === node.expected ? 'pass-recorded' : 'fail-recorded';
      leaves.push({ id: key, leafSha256, status });
      met = status === 'pass-recorded';
    } else {
      const childResults = node.children.map(evaluate);
      met = node.kind === 'all' ? childResults.every(Boolean) : childResults.some(Boolean);
    }
    decisions.set(key, met);
    return met;
  }
  return { status: evaluate(rootId) ? 'supported-by-records' : 'not-supported', findings, leaves };
}

export function projectProgress(units, allowedArtifacts) {
  requireThat(allowedArtifacts instanceof Map && allowedArtifacts.size <= 64, 'Invalid artifact allowlist');
  return [...index(units, row => ['complete', 'blocked'].includes(row.status), 'public unit').values()].map(unit => {
    const allowed = text(unit.artifactKey) ? allowedArtifacts.get(unit.artifactKey) : undefined;
    const available = id(allowed?.publicId) && Buffer.isBuffer(allowed.bytes) && allowed.bytes.length <= 65536;
    return { id: unit.id, status: unit.status, artifact: available
      ? { status: 'available', id: allowed.publicId, sha256: hash(allowed.bytes) } : { status: 'unavailable' } };
  });
}
