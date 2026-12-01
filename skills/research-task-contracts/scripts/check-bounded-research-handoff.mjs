import { createHash } from 'node:crypto';

const stated = value => typeof value === 'string' && value.trim().length > 0;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// This bundle checks bounded local paperwork. It never runs a declared task.
export function planDelegation(tasks, { combinedReviewId } = {}) {
  const selected = [];
  const excluded = [];
  for (const task of tasks) {
    if (task.context === 'fresh' && !task.critical && !(task.role === 'verifier' &&
      task.prerequisites.length === 0 && task.writePaths.length === 0 && stated(task.reason))) {
      excluded.push({ id: task.id, reason: 'Fresh context needs a specific independent read-only verification reason.' });
    } else {
      selected.push({ ...task, owner: task.critical ? 'lead' : task.owner, context: task.critical ? 'inline' : task.context });
    }
  }
  const bytes = JSON.stringify({ schemaVersion: 2,
    requirements: selected.map(task => ({ id: task.id, mandatory: true })),
    tasks: selected.map(task => ({ id: task.id, prerequisites: task.prerequisites,
      durationMinutes: task.durationMinutes, writePaths: task.writePaths,
      acceptance: [{ requirementId: task.id, observation: task.evidence, expected: 'Current observed return' }] })),
  });
  return { bytes, selected, excluded, combinedReviewId };
}

export function reconcileDelegation(plan, report, revision, returns) {
  const sameGraph = report?.schemaVersion === 2 && report.inputSha256 === sha(plan.bytes);
  const waves = sameGraph && report.status === 'analysis-suggested' && report.writeConflictCount === 0
    ? report.suggestedWaves : null;
  const coverage = plan.selected.map(task => {
    const candidates = returns.filter(row => row.taskId === task.id);
    const row = candidates[0];
    const received = candidates.length === 1 && stated(revision) && row.revision === revision &&
      row.owner === task.owner && row.evidence === task.evidence && stated(row.observation) &&
      (!task.reviewCombined || row.verdict === 'accepted');
    return { taskId: task.id, evidence: task.evidence, state: received ? 'received' : 'unresolved' };
  });
  const writers = plan.selected.filter(task => task.writePaths.length > 0);
  const reviews = plan.selected.filter(task => task.reviewCombined);
  const reviewIndependent = (plan.combinedReviewId === undefined || reviews.some(task => task.id === plan.combinedReviewId)) &&
    reviews.every(task => task.writePaths.length === 0 && writers.every(writer =>
      writer.owner !== task.owner && task.prerequisites.includes(writer.id)));
  return { waves, conflicts: sameGraph ? report.writeConflicts : null, coverage,
    synthesis: waves && reviewIndependent && coverage.length && coverage.every(row => row.state === 'received')
      ? 'ready-for-local-review' : 'incomplete', dispatch: 'not-performed' };
}

// This single exact predicate is deliberately not a general policy engine.
export function missingRequiredEvidence({ required, observed }) {
  return required.filter(id => !observed.includes(id));
}

export function assessControl(record) {
  if (record.kind !== 'exact-missing-evidence') return { route: 'manual-review', nomination: null };
  const { fixtureId, failing, passing } = record;
  const first = missingRequiredEvidence(failing);
  const second = missingRequiredEvidence(failing);
  if (stated(fixtureId) && first.length && first.join('\0') === second.join('\0') &&
      missingRequiredEvidence(passing).length === 0) {
    return { route: 'nominate-gate', nomination: { fixtureId, check: 'missingRequiredEvidence', missing: first } };
  }
  return { route: 'manual-review', nomination: null };
}

export function assessHumanHandoff({ owner, preview, latest, confirmation, expected, after, fallback }) {
  const fresh = stated(latest?.readId) && stated(latest.state) &&
    preview?.readId === latest.readId && preview.state === latest.state;
  const confirmed = fresh && stated(owner) && confirmation?.by === owner && confirmation.readId === latest.readId;
  const verified = confirmed && stated(expected) && after?.observed === true &&
    stated(after.observationId) && after.observationId !== latest.readId &&
    after.fromReadId === latest.readId && after.state === expected;
  const nextRequired = [...(!fresh ? ['reread-and-rebuild-preview'] : []),
    ...(!confirmed ? ['fresh-human-confirmation'] : []), ...(!verified ? ['observe-postcondition'] : [])];
  return { status: verified ? 'verified-in-record' : 'paused', preview: fresh ? 'current' : 'stale',
    expected, nextRequired, fallback, action: 'not-performed' };
}
