// In-memory replay of the bounded synthetic records. No I/O or approval interface.
function shift(date, days) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function replayMeeting({ previous, current }) {
  const carry = previous.confirmed ? previous.actions.filter(action => action.state === 'open') : [];
  const followUps = current.actions.filter(action => action.state === 'open');
  const flags = [...carry, ...followUps].flatMap(({ id, location, owner, due }) => [
    ...(!owner ? [{ id, location, missing: 'owner' }] : []),
    ...(!due ? [{ id, location, missing: 'due date' }] : []),
  ]);
  const { qualityCheck, decisionSought, access } = current;
  const minutes = current.confirmed ? 'confirmed' : 'provisional';
  return {
    snapshots: [previous.id, current.id],
    brief: {
      audience: 'private',
      digest: [qualityCheck],
      priorDecision: previous.confirmed ? previous.decision : null,
      decisionSought: { ...decisionSought, state: 'pending' },
      assignedFollowUp: followUps.filter(action => action.owner && action.due),
    },
    carry,
    followUps,
    flags,
    agenda: [
      ...carry.map(({ id, location }) => ({ kind: 'carry-over', action: id, evidence: location })),
      { kind: 'oversight', ...access, approval: 'pending' },
    ],
    access: 'provisional',
    minutes,
    feedback: current.feedback.map(issue => ({ ...issue, recordStatus: minutes })),
    impacts: carry.filter(action => action.due && action.due < current.date && action.dependent)
      .map(({ id, dependent }) => ({ milestone: dependent, state: 'at-risk', blockedBy: id })),
  };
}

export function replayPortfolio({ weekOf, capacity, projects, reallocation }) {
  const load = reviewer => projects.filter(p => p.review.reviewer === reviewer)
    .reduce((total, p) => total + p.review.hours, 0);
  const conflicts = Object.entries(capacity).filter(([reviewer, hours]) => load(reviewer) > hours)
    .map(([reviewer, hours]) => ({
      weekOf, reviewer, capacity: hours, booked: load(reviewer),
      dependencies: projects.filter(p => p.review.reviewer === reviewer).map(p => p.review.id),
    }));
  return {
    conflicts,
    studies: projects.map(({ id, review, dissemination, closure, replication }) => {
      const retired = closure.decision && closure.evidence && closure.acceptedResult &&
        closure.closureChecklistComplete && replication?.state !== 'unresolved';
      const moved = conflicts.some(conflict => conflict.dependencies.includes(review.id)) &&
        reallocation?.decision && reallocation.review === review.id && reallocation.to !== review.reviewer &&
        load(reallocation.to) + review.hours <= capacity[reallocation.to];
      // Retain the prior milestone and review dependency even after reallocation.
      const revisions = [dissemination];
      if (moved && dissemination.dependsOn === review.id) {
        revisions.push({ ...dissemination, revision: dissemination.revision + 1,
          supersedes: dissemination.revision, date: shift(dissemination.date, reallocation.delayDays),
          decision: reallocation.decision });
      }
      return {
        id,
        status: retired ? 'retired' : 'active',
        closure: retired ? { decision: closure.decision, evidence: closure.evidence } : null,
        nextMilestone: retired ? null : replication ?? null,
        review: moved ? { ...review, reviewer: reallocation.to, previousReviewer: review.reviewer,
          decision: reallocation.decision } : review,
        dissemination: revisions,
      };
    }),
  };
}

export function replaySubmission({ date, milestones }) {
  // This fixture is a two-milestone chain in dependency order.
  const [draft, review] = milestones;
  if (milestones.length !== 2 || draft.dependsOn !== null || review.dependsOn !== draft.id) {
    throw new Error('Expected two ordered milestones in a finish-to-start chain');
  }
  const reviewStart = shift(date, -review.days);
  const draftStart = shift(reviewStart, -draft.days);
  const requiredFinish = [reviewStart, date];
  const blocks = milestones.flatMap((m, i) => {
    if (i !== 0 && !m.mandatory) return [];
    if (m.state === 'complete' && m.evidence && m.finished && m.finished <= requiredFinish[i]) return [];
    const finish = m.finished ?? m.forecastFinish ?? null;
    return [{ id: m.id, reason: finish && finish > requiredFinish[i] ? 'slipped' : 'missing timely completion evidence',
      requiredFinish: requiredFinish[i], finish }];
  });
  return {
    date,
    milestones: milestones.map((m, i) => ({ ...m, latestStart: [draftStart, reviewStart][i],
      requiredFinish: requiredFinish[i] })),
    blocks,
    status: blocks.length ? 'blocked' : 'ready-for-review',
  };
}
