// Pure, fixture-scoped comparisons. Nothing is approved, dispatched, or written.
export function reopenForAccess({ prior, current, milestones }) {
  const supersedes = current.supersedes === prior.id && current.availableOn > prior.availableOn;
  return {
    supersededAssumption: supersedes ? { ...prior } : null,
    current: { ...current },
    milestones: milestones.map(milestone => {
      const affected = supersedes && milestone.assumption === prior.id;
      if (affected && milestone.state === 'committed' && prior.availableOn <= milestone.due && current.availableOn > milestone.due) {
        return { ...milestone, state: 'reopened', previousState: milestone.state, revisedAssumption: current.id };
      }
      return { ...milestone };
    }),
  };
}

export function planWindow(window, { unavailable, previous = [] } = {}) {
  const capacity = Object.entries(window.reviewers)
    .filter(([id]) => !(unavailable?.window === window.id && unavailable.reviewer === id))
    .reduce((sum, [, hours]) => sum + hours, 0);
  let remaining = capacity;
  const checks = window.checks.map(check => {
    if (check.blockedBy) return { ...check, state: 'blocked' };
    if (check.hours <= remaining) {
      remaining -= check.hours;
      return { ...check, state: 'committed' };
    }
    return {
      ...check,
      state: previous.includes(check.id) || window.overflow === 'deferred' ? 'deferred' : 'stretch',
      replanTrigger: { event: 'review window confirms free hours', minimumFreeHours: check.hours },
    };
  });
  return { id: window.id, capacity, used: capacity - remaining, remaining, checks };
}

export function reviewCycle({ reviewOn, windows, unavailable, retro }) {
  const baseline = windows.map(window => planWindow(window));
  const revised = windows.map((window, index) => planWindow(window, {
    unavailable,
    previous: baseline[index].checks.filter(check => check.state === 'committed').map(check => check.id),
  }));
  return { reviewOn, baseline, revised, carryForward: { ...retro } };
}

export function planToDeadline({ date, capacity, tasks }) {
  let available = capacity;
  const complete = new Set();
  const allocations = tasks.map(({ id, hours, after }) => {
    const spent = after && !complete.has(after) ? 0 : Math.min(available, hours);
    available -= spent;
    if (spent === hours) complete.add(id);
    return { id, spent, unfinished: hours - spent };
  });
  return { deadline: date, allocations, unfinished: allocations.filter(task => task.unfinished > 0) };
}

function inspectSchedule(studies, windows) {
  const reviewerLoads = windows.map(({ date, capacity }) => {
    const demand = studies.filter(study => study.date === date).reduce((sum, study) => sum + study.reviewHours, 0);
    return { date, capacity, demand, conflictHours: Math.max(demand - capacity, 0) };
  });
  const overlaps = [];
  for (const [index, a] of studies.entries()) {
    for (const b of studies.slice(index + 1)) {
      const start = Math.max(a.start, b.start), end = Math.min(a.end, b.end);
      if (a.date === b.date && a.instrument === b.instrument && start < end) {
        overlaps.push({ studies: [a.id, b.id], date: a.date, instrument: a.instrument, start, end });
      }
    }
  }
  return { reviewerLoads, overlaps };
}

export function comparePortfolio({ studies, windows, asOf, proposal }) {
  const study = studies.find(study => study.id === proposal.study);
  const proposed = studies.map(row => row === study ? { ...row, date: proposal.to } : row);
  const overdue = studies.flatMap(({ id, mitigation }) =>
    mitigation?.status === 'open' && mitigation.due < asOf ? [{ study: id, ...mitigation }] : []);
  return {
    baseline: inspectSchedule(studies, windows),
    proposed: inspectSchedule(proposed, windows),
    overdue,
    deferral: { study: study.id, from: study.date, to: proposal.to, decisionOwner: proposal.decisionOwner, state: 'proposed' },
  };
}
