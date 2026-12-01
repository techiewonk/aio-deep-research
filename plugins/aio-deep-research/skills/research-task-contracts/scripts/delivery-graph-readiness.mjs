// Classify declarations only. No prerequisite completion or permission is inferred.
export function diagnoseDeliveryReadiness(tasks, dependents, report) {
  const cycleBlocked = new Set(report.cycleBlockedTaskIds);
  const unknownPrerequisites = new Map();
  const unknownRequirements = new Map();
  for (const { taskId, prerequisiteId } of report.unknownPrerequisites) {
    if (!unknownPrerequisites.has(taskId)) unknownPrerequisites.set(taskId, []);
    unknownPrerequisites.get(taskId).push(prerequisiteId);
  }
  for (const { taskId, requirementId } of report.unknownRequirements) {
    if (!unknownRequirements.has(taskId)) unknownRequirements.set(taskId, new Set());
    unknownRequirements.get(taskId).add(requirementId);
  }

  const reasonsByTask = new Map();
  const blocked = new Set();
  for (const [taskId, task] of tasks) {
    const reasons = [];
    if (cycleBlocked.has(taskId)) reasons.push({ code: 'cycle-or-downstream' });
    if (unknownPrerequisites.has(taskId)) {
      reasons.push({ code: 'unknown-prerequisite', taskIds: unknownPrerequisites.get(taskId) });
    }
    if (!task.acceptance.length) reasons.push({ code: 'missing-requirement-mapping' });
    if (unknownRequirements.has(taskId)) {
      reasons.push({ code: 'unknown-requirement-mapping', requirementIds: [...unknownRequirements.get(taskId)] });
    }
    reasonsByTask.set(taskId, reasons);
    if (reasons.length) blocked.add(taskId);
  }
  // Propagate local blockers once over the known outgoing edges, including on cyclic graphs.
  for (const id of blocked) for (const next of dependents.get(id)) blocked.add(next);

  const taskChecks = [...tasks].map(([taskId, task]) => {
    const reasons = reasonsByTask.get(taskId);
    const blockedPrerequisites = task.prerequisites.filter(id => blocked.has(id));
    if (blockedPrerequisites.length) reasons.push({ code: 'blocked-prerequisites', taskIds: blockedPrerequisites });
    if (reasons.length) return { taskId, status: 'blocked-by-declaration', reasons };
    if (task.prerequisites.length) {
      return { taskId, status: 'waiting-on-prerequisites', reasons: [
        { code: 'declared-prerequisites', taskIds: task.prerequisites },
      ] };
    }
    return { taskId, status: 'independently-startable-by-declaration', reasons: [] };
  });
  return {
    kind: 'read-only-diagnostic',
    scope: 'Prerequisites and requirement links only; not evidence of completed checks, ownership clearance, or authorization to start work.',
    unmappedMandatoryRequirementIds: report.missingCoverage,
    taskChecks,
  };
}
