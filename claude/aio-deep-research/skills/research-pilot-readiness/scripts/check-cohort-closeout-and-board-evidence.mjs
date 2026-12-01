// Local receipt helpers for fictional administrative records. They perform no actions.
const isId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function cohortCloseout({ revision, cohort, thresholds, feedback, noticeOwner }) {
  requireThat(isId(revision) && isId(noticeOwner) && Array.isArray(cohort) && cohort.length > 0 &&
    Array.isArray(feedback) && count(thresholds?.minRetained) && count(thresholds?.maxLosses) &&
    count(thresholds?.maxBlockers) && Object.keys(thresholds?.minRoles ?? {}).length > 0,
  'Expected a revision, cohort, thresholds, feedback, and proposed notice owner.');
  const ids = new Set();
  const retainedRoles = new Map();
  const losses = [];
  for (const { id, role, outcome, locator } of cohort) {
    requireThat(isId(id) && !ids.has(id) && isId(role) && isId(locator) && ['retained', 'lost'].includes(outcome),
      'Invalid or duplicate cohort row.');
    ids.add(id);
    if (outcome === 'lost') losses.push({ id, role, locator });
    else retainedRoles.set(role, (retainedRoles.get(role) ?? 0) + 1);
  }
  const reports = new Set();
  const issues = new Map();
  for (const { id, issue, recordedOn, severity, state } of feedback) {
    requireThat(isId(id) && !reports.has(id) && isId(issue) && date(recordedOn) &&
      ['blocker', 'other'].includes(severity) && ['open', 'resolved'].includes(state), 'Invalid or duplicate feedback report.');
    reports.add(id);
    const entry = issues.get(issue) ?? { issue, severity, state, reports: [] };
    requireThat(entry.severity === severity && entry.state === state, 'Conflicting triage for one issue.');
    entry.reports.push({ id, recordedOn });
    issues.set(issue, entry);
  }
  const blockers = [...issues.values()].filter(row => row.severity === 'blocker' && row.state === 'open');
  const gate = (id, actual, bound, limit, evidence) => ({ id, actual, bound, limit,
    pass: bound === 'minimum' ? actual >= limit : actual <= limit, evidence });
  const retained = ids.size - losses.length;
  const gates = [
    gate('retention', retained, 'minimum', thresholds.minRetained, cohort.map(row => row.locator)),
    gate('attrition', losses.length, 'maximum', thresholds.maxLosses, losses.map(row => row.locator)),
    ...Object.entries(thresholds.minRoles).map(([role, min]) => {
      requireThat(isId(role) && count(min), 'Invalid role threshold.');
      return gate(`role:${role}`, retainedRoles.get(role) ?? 0, 'minimum', min,
        cohort.filter(row => row.role === role).map(row => row.locator));
    }),
    gate('open-blockers', blockers.length, 'maximum', thresholds.maxBlockers, blockers.map(row => row.issue)),
  ];
  const failedGates = gates.filter(row => !row.pass).map(row => row.id);
  return { revision, recruited: ids.size, retained, losses, issues: [...issues.values()], gates, failedGates,
    recommendation: failedGates.length ? 'extend' : 'review-only',
    graduation: { status: 'pending-scoped-human-approval', revision },
    notice: { owner: noticeOwner, status: 'pending-scoped-human-approval', revision, sent: false } };
}

export function boardIssueReceipt({ revision, issue, layout, proposedMeasurement }) {
  requireThat(isId(revision) && isId(issue?.id) && isId(issue?.locationId) && isId(layout?.id) &&
    issue.locationId === layout.id && issue.revision === revision && layout.revision === revision &&
    proposedMeasurement?.issueId === issue.id && proposedMeasurement?.revision === revision &&
    isId(proposedMeasurement.id) && proposedMeasurement.corroboration === null,
  'Expected a pinned synthetic issue, its location, and an uncorroborated proposal.');
  return { revision, issueId: issue.id, locationId: layout.id,
    measurement: { id: proposedMeasurement.id, status: 'untested' }, compliance: 'not-assessed' };
}
