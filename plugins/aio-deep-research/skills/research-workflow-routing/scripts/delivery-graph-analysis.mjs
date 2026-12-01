export const maxAnalysisTasks = 128;
const maxDurationMinutes = 1_000_000;
const maxWritePaths = 16;
const maxConflictDetails = 128;

function isWritePath(value) {
  return typeof value === 'string' && value.length <= 240 && value.split('/').every(part =>
    part && !part.endsWith('.') && !/[^A-Za-z0-9._-]/.test(part));
}

export function validatePlanningFields({ id, durationMinutes, writePaths }) {
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > maxDurationMinutes) {
    throw new Error(`Expected an integer durationMinutes from 1 to ${maxDurationMinutes} for ${id}.`);
  }
  if (!Array.isArray(writePaths) || writePaths.length > maxWritePaths || !writePaths.every(isWritePath) ||
      new Set(writePaths.map(path => path.toLowerCase())).size !== writePaths.length) {
    throw new Error(`Expected at most ${maxWritePaths} distinct repository-relative writePaths for ${id}.`);
  }
}

function betterPath(candidate, current) {
  if (!current) return true;
  if (candidate.estimatedMinutes !== current.estimatedMinutes) {
    return candidate.estimatedMinutes > current.estimatedMinutes;
  }
  const a = candidate.taskIds;
  const b = current.taskIds;
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    if (a[index] !== b[index]) return a[index] < b[index];
  }
  return a.length < b.length;
}

function firstOverlap(left, right) {
  for (const a of left) for (const b of right) {
    if (a.key === b.key || a.key.startsWith(`${b.key}/`) || b.key.startsWith(`${a.key}/`)) {
      return [a.path, b.path];
    }
  }
  return null;
}

export function analyzeDeliveryGraph(tasks, order, report) {
  if (report.unknownPrerequisites.length || report.cycleBlockedTaskIds.length) {
    return { ...report, criticalPath: null, writeConflictCount: null, writeConflicts: null, suggestedWaves: null };
  }

  let criticalPath = null;
  const paths = new Map();
  const ancestors = new Map();
  const depths = new Map();
  for (const id of order) {
    const { durationMinutes, prerequisites } = tasks.get(id);
    let preceding = null;
    let depth = 0;
    const inherited = new Set();
    for (const prerequisite of prerequisites) {
      const path = paths.get(prerequisite);
      if (betterPath(path, preceding)) preceding = path;
      depth = Math.max(depth, depths.get(prerequisite) + 1);
      inherited.add(prerequisite);
      for (const ancestor of ancestors.get(prerequisite)) inherited.add(ancestor);
    }
    const best = {
      taskIds: [...(preceding?.taskIds ?? []), id],
      estimatedMinutes: (preceding?.estimatedMinutes ?? 0) + durationMinutes,
    };
    paths.set(id, best);
    depths.set(id, depth);
    ancestors.set(id, inherited);
    if (betterPath(best, criticalPath)) criticalPath = best;
  }

  const ids = [...tasks.keys()].sort();
  const claims = new Map(ids.map(id => [id, [...tasks.get(id).writePaths].sort().map(path => ({
    path, key: path.toLowerCase(),
  }))]));
  const writeConflicts = [];
  let writeConflictCount = 0;
  for (const [index, left] of ids.entries()) {
    for (let j = index + 1; j < ids.length; j++) {
      const right = ids[j];
      // Transitive order prevents concurrency even without a direct dependency.
      if (ancestors.get(left).has(right) || ancestors.get(right).has(left)) continue;
      const overlap = firstOverlap(claims.get(left), claims.get(right));
      if (!overlap) continue;
      writeConflictCount++;
      if (writeConflicts.length < maxConflictDetails) {
        writeConflicts.push({ taskIds: [left, right], writePaths: overlap });
      }
    }
  }

  const blocked = report.status === 'blocked' || writeConflictCount > 0;
  const waves = [];
  if (!blocked) {
    for (const id of ids) (waves[depths.get(id)] ??= []).push(id);
  }
  return {
    ...report,
    status: blocked ? 'blocked' : 'analysis-suggested',
    suggestedOrder: blocked ? null : waves.flat(),
    criticalPath,
    writeConflictCount,
    writeConflicts,
    suggestedWaves: blocked ? null : waves,
  };
}
