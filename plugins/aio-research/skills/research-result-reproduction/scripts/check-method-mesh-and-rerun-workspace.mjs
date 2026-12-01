const text = value => typeof value === 'string' && value.trim().length > 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const requireRecord = (ok, message) => { if (!ok) throw new TypeError(message); };

export function retentionFlags(records) {
  return records.flatMap(({ id, site, dirty, unmerged }) => {
    if (!id || !site) throw new Error('Expected a located snapshot record');
    const reasons = [...(dirty === true ? ['dirty'] : []), ...(unmerged === true ? ['unmerged'] : [])];
    return reasons.length ? [{ id, site, reasons, disposition: 'retain' }] : [];
  });
}

// Edges, not the enumeration of steps, establish execution order.
function resolveOrder(ids, edges) {
  const pending = new Set(ids);
  const order = [];
  let unique = true;
  while (pending.size) {
    const ready = [...pending].filter(id => !edges.some(e => e.after === id && pending.has(e.before)));
    requireRecord(ready.length > 0, 'cyclic method ordering');
    if (ready.length > 1) unique = false;
    order.push(ready[0]);
    pending.delete(ready[0]);
  }
  return unique ? order : null;
}

export function reconstructMethod({ paperRevision, reportedSteps, ordering, parameters, proposed = [] }) {
  requireRecord(text(paperRevision) && reportedSteps.length > 0, 'expected pinned method and reported steps');
  const ids = new Set(reportedSteps.map(({ id }) => id));
  requireRecord(ids.size === reportedSteps.length && reportedSteps.every(({ id, description, locator }) =>
    text(id) && text(description) && text(locator)), 'expected distinct located steps');
  requireRecord(ordering.every(({ before, after, basis, locator, reason }) => ids.has(before) && ids.has(after)
    && (basis === 'reported' ? text(locator) : basis === 'inferred' && text(reason))), 'invalid method ordering evidence');
  const reportedOrder = ordering.filter(edge => edge.basis === 'reported');
  const inferredOrder = ordering.filter(edge => edge.basis === 'inferred');
  const candidateOrder = resolveOrder(ids, ordering);
  const explicitOrder = resolveOrder(ids, reportedOrder);

  const names = new Set();
  const reportedParameters = [];
  const gaps = [];
  for (const { name, step, checkedAt, reported } of parameters) {
    requireRecord(text(name) && !names.has(name) && ids.has(step) && text(checkedAt), 'invalid parameter requirement');
    names.add(name);
    if (reported === null) gaps.push({ name, step, checkedAt, status: 'missing' });
    else {
      const value = reported?.value;
      requireRecord((text(value) || Number.isFinite(value) || typeof value === 'boolean')
        && text(reported.locator), 'expected located reported scalar parameter or null');
      reportedParameters.push({ name, step, value: reported.value, locator: reported.locator });
    }
  }
  const adapted = new Set();
  const adaptation = proposed.map(({ name, rule, rationale }) => {
    requireRecord(gaps.some(gap => gap.name === name) && !adapted.has(name) && text(rule) && text(rationale),
      'expected one proposal per named missing parameter');
    adapted.add(name);
    return { name, rule, rationale, status: 'proposed-only' };
  });
  const blockers = [
    ...(!explicitOrder ? ['reported-order-incomplete'] : []),
    ...(inferredOrder.length ? ['inferred-order'] : []),
    ...gaps.map(({ name }) => `missing:${name}`),
  ];
  return { paperRevision, reportedSteps, reportedOrder, reportedParameters, inferredOrder, candidateOrder, gaps, adaptation,
    blockers, readiness: blockers.length ? 'not-replication-ready' : 'documentarily-specified', rerun: 'not-performed' };
}

// Three predeclared resolutions, one comparable scalar observable and one normalized quality score.
export function meshReceipt(plan, observations) {
  const { levels, solverSha256, metric, absoluteTolerance, minQuality } = plan;
  requireRecord(levels.length === 3 && levels.every(({ resolution, meshSha256 }, i) =>
    Number.isSafeInteger(resolution) && resolution > (i ? levels[i - 1].resolution : 0) && digest(meshSha256))
    && new Set(levels.map(({ meshSha256 }) => meshSha256)).size === levels.length
    && digest(solverSha256) && text(metric?.id) && text(metric.unit)
    && Number.isFinite(absoluteTolerance) && absoluteTolerance >= 0
    && Number.isFinite(minQuality) && minQuality >= 0 && minQuality <= 1, 'invalid pinned mesh comparison plan');
  const issues = [];
  if (observations.some(row => !levels.some(level => level.resolution === row.resolution))) issues.push('unexpected-resolution');
  const runs = levels.map(({ resolution, meshSha256 }) => {
    const matches = observations.filter(row => row.resolution === resolution);
    const row = matches.length === 1 ? matches[0] : null;
    const binding = row?.meshSha256 === meshSha256 && row.solverSha256 === solverSha256
      && row.metric?.id === metric.id && row.metric.unit === metric.unit;
    const value = Number.isFinite(row?.value) ? row.value : null;
    const quality = Number.isFinite(row?.quality) && row.quality >= 0 && row.quality <= 1 ? row.quality : null;
    if (!binding) issues.push(`unbound-run:${resolution}`);
    if (value === null) issues.push(`invalid-value:${resolution}`);
    const qualityFlag = quality === null ? 'unknown' : quality < minQuality ? 'unacceptable' : 'acceptable';
    if (qualityFlag !== 'acceptable') issues.push(`mesh-quality-${qualityFlag}:${resolution}`);
    return { resolution, expectedMeshSha256: meshSha256, observedMeshSha256: row?.meshSha256 ?? null,
      expectedSolverSha256: solverSha256, observedSolverSha256: row?.solverSha256 ?? null, binding, value, quality, qualityFlag };
  });
  const deltas = runs.slice(1).map((right, i) => {
    const left = runs[i];
    const comparable = left.binding && right.binding && left.value !== null && right.value !== null;
    const delta = comparable ? Math.abs(right.value - left.value) : null;
    return { from: left.resolution, to: right.resolution, delta: Number.isFinite(delta) ? delta : null };
  });
  const convergence = deltas.some(({ delta }) => delta !== null && delta > absoluteTolerance) ? 'nonconverged'
    : deltas.some(({ delta }) => delta === null) ? 'not-assessed' : 'within-fixture-tolerance';
  if (convergence !== 'within-fixture-tolerance') issues.push(convergence);
  return { metric, absoluteTolerance, minQuality, runs, deltas, convergence, issues,
    decision: issues.length ? 'not-verified' : 'within-declared-bounds', verification: 'not-established' };
}

// All destinations are virtual file paths in the same modeled output namespace.
function outputKey(path) {
  if (!text(path) || /^[\\/]/.test(path)) return null;
  const parts = path.split(/[\\/]+/).filter(part => part && part !== '.');
  return parts.length && parts.every(part => /^[a-z0-9_.-]+$/i.test(part) && !part.endsWith('.'))
    ? parts.join('/').toLowerCase() : null;
}

export function rerunWorkspaceReceipt(reruns, workspaces) {
  const workspaceById = new Map(workspaces.map(row => [row.id, row]));
  requireRecord(workspaceById.size === workspaces.length && workspaces.every(({ id, site }) => text(id) && text(site)),
    'expected distinct located workspace records');
  requireRecord(new Set(reruns.map(row => row.id)).size === reruns.length && reruns.every(row => text(row.id)),
    'expected distinct rerun IDs');
  const retention = new Map(retentionFlags(workspaces).map(row => [row.id, row]));
  const planned = reruns.map(({ id, workspace, output }) => ({ id, workspace, output, key: outputKey(output) }));
  const runs = planned.map(({ id, workspace, output, key }) => {
    const conflicts = planned.filter(other => other.id !== id && (other.workspace === workspace
      || (key !== null && other.key !== null && (other.key === key
        || other.key.startsWith(`${key}/`) || key.startsWith(`${other.key}/`))))).map(other => other.id);
    const issues = [...(!workspaceById.has(workspace) ? ['workspace-unbound'] : []),
      ...(key === null ? ['output-unresolved'] : []), ...(conflicts.length ? ['resource-collision'] : [])];
    return { id, workspace, output, normalizedOutput: key, conflicts, issues,
      concurrency: issues.length ? 'blocked' : 'no-declared-conflict' };
  });
  const teardown = workspaces.map(({ id, site, dirty, unmerged, recoveryPointer }) => {
    const reasons = [...(retention.get(id)?.reasons ?? [])];
    if (typeof dirty !== 'boolean' || typeof unmerged !== 'boolean') reasons.push('workspace-state-unknown');
    const recovery = text(recoveryPointer) ? recoveryPointer : null;
    if (reasons.length && recovery === null) reasons.push('recovery-pointer-missing');
    return { id, site, reasons, recoveryPointer: recovery, decision: reasons.length ? 'blocked-retain' : 'no-retention-flag' };
  });
  return { runs, teardown, execution: 'not-performed', filesystemChanges: 'not-performed' };
}
