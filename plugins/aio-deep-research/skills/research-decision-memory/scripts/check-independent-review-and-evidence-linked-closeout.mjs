// Pure projections of supplied local records. No verification or authority is created here.
export function reviewPacket({ comparisonOpenedAt, reviews, amendments, dissent }) {
  const frozenReviews = reviews.map(review => ({
    ...structuredClone(review),
    label: review.sawOtherReview === false && Number.isFinite(review.submittedAt) &&
      Number.isFinite(comparisonOpenedAt) && review.submittedAt < comparisonOpenedAt
      ? 'independent' : 'non-independent',
  }));
  return {
    frozenReviews,
    amendments: amendments.map(amendment => ({ ...structuredClone(amendment), label: 'post-discussion' })),
    dissent: structuredClone(dissent),
    disposition: 'pending-authority',
  };
}

function passingCheck(check, criterion) {
  return Boolean(criterion && check?.criterion === criterion && check.verified === true &&
    check.passed === true && check.evidence);
}

export function closeout({ actions, dissent }) {
  const closed = [];
  const carryForward = [];
  for (const action of actions) {
    const { check, criterion } = action;
    if (passingCheck(check, criterion)) {
      closed.push({ id: action.id, criterion, evidence: check.evidence });
    } else {
      carryForward.push({ id: action.id, owner: action.owner, dueDate: action.dueDate });
    }
  }
  return { closed, carryForward, dissent: structuredClone(dissent) };
}

// The recorded result is compared with the frozen minimum, not a replacement threshold.
export function revisitMinimum({ decision, asOf, observed, evidence, owner, recommendation }) {
  if (asOf < decision.revisitDate || !Number.isFinite(decision.minimum) ||
      !Number.isFinite(observed) || observed >= decision.minimum || !evidence || !owner ||
      !['retain', 'revise', 'reverse'].includes(recommendation)) return null;
  return {
    decisionId: decision.id, revisitDate: decision.revisitDate, minimum: decision.minimum,
    observed, dissent: structuredClone(decision.dissent), owner, evidence,
    recommendation, status: 'pending-authority',
  };
}

export function taskReflections(completedTasks, taskType) {
  return completedTasks.filter(task => task.status === 'completed' && task.type === taskType)
    .map(task => ({
      taskId: task.id, type: task.type,
      lessons: task.lessons.map(lesson => ({ ...structuredClone(lesson), status: 'provisional' })),
      ...closeout(task),
    }));
}

export function reviewControl({ finding, prespecifiedControl, correctiveAction }) {
  const missed = prespecifiedControl.performed === false;
  return structuredClone({
    finding,
    protocol: { control: prespecifiedControl.id, evidence: prespecifiedControl.evidence,
      status: missed ? 'missed' : prespecifiedControl.performed === true ? 'performed' : 'unknown' },
    correctiveActions: missed ? [{ ...correctiveAction, evidence: prespecifiedControl.evidence }] : [],
  });
}

export function traceDeviation({ originalPlan, amendment, artifact, check, branches }) {
  // A human decision is recorded evidence, not an effect of projecting a tool suggestion.
  const recordedAmendment = amendment?.actor?.kind === 'human' && amendment.actor.id &&
    amendment.disposition === 'approved' && amendment.revision && amendment.evidence &&
    originalPlan.revision && amendment.supersedes === originalPlan.revision;
  const artifactImplementsAmendment = recordedAmendment && artifact.status === 'completed' &&
    artifact.revision && artifact.amendmentRevision === amendment.revision;
  const obsolete = recordedAmendment && check?.criterion === originalPlan.criterion &&
    check.criterion !== amendment.criterion;
  const closes = artifactImplementsAmendment && check?.artifactRevision === artifact.revision &&
    check?.amendmentRevision === amendment.revision && passingCheck(check, amendment.criterion);
  return structuredClone({
    branches, originalPlan, amendment, artifact, check,
    closure: closes ? 'closed-in-record' : 'open',
    checkStatus: obsolete ? 'obsolete-invariant' : closes ? 'current-passing' : 'unmatched-or-unverified',
  });
}
