import { reviewFlow } from './check-capacity-estimates-and-cutoff-flow.mjs';
import { replayMeeting } from './check-meeting-portfolio-and-submission-replay.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const requireRecord = (condition, message) => { if (!condition) throw new Error(message); };
const dayMs = 86_400_000;
function day(value) {
  const ms = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  requireRecord(Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value, 'Expected a valid UTC date');
  return ms / dayMs;
}
function byId(rows, label) {
  const map = new Map();
  for (const row of rows) {
    requireRecord(text(row?.id) && !map.has(row.id), `Missing or duplicate ${label} ID`);
    map.set(row.id, row);
  }
  return map;
}
function datedAttempts(attempts, cutoff) {
  let prior = -Infinity;
  return attempts.filter(attempt => {
    const date = day(attempt.date);
    requireRecord(date >= prior, 'List attempts chronologically');
    prior = date;
    if (date > cutoff) return false;
    requireRecord(text(attempt.evidence) && ['pass', 'fail'].includes(attempt.outcome), 'Attempt needs outcome and evidence');
    return true;
  });
}

export function planMethodsReadiness({ asOf, paper, topic, dependentModule, retrieval, review, transfer, attempts = [], recheck }) {
  const cutoff = day(asOf);
  requireRecord([paper?.id, paper?.evidence, topic, dependentModule, retrieval?.task,
    review?.mistakenInference, review?.evidence, transfer?.condition].every(text), 'Incomplete methods record');
  const retrievalDay = day(retrieval.date), reviewDay = day(review.date), transferDay = day(transfer.date);
  requireRecord(retrievalDay <= reviewDay && reviewDay < transferDay, 'Schedule transfer after review');
  const seenPapers = new Set([paper.id]), seenExercises = new Set();
  let recall = null, latestTransfer = null;
  for (const attempt of datedAttempts(attempts, cutoff)) {
    if (attempt.kind === 'recall') {
      if (attempt.paperId === paper.id && day(attempt.date) >= retrievalDay) recall = attempt;
      continue;
    }
    requireRecord(attempt.kind === 'transfer' && [attempt.paperId, attempt.exerciseId, attempt.topic, attempt.condition].every(text), 'Invalid transfer attempt');
    const fresh = !seenPapers.has(attempt.paperId) && !seenExercises.has(attempt.exerciseId);
    seenPapers.add(attempt.paperId);
    seenExercises.add(attempt.exerciseId);
    if (fresh && attempt.topic === topic && attempt.condition === transfer.condition && day(attempt.date) >= transferDay) {
      latestTransfer = attempt;
    }
  }
  const passed = latestTransfer?.outcome === 'pass' && latestTransfer.verified === true;
  let recheckProposal = null;
  if (!passed && cutoff >= transferDay) {
    requireRecord(day(recheck?.date) > cutoff && text(recheck?.paperId) && text(recheck?.exerciseId) &&
      !seenPapers.has(recheck.paperId) && !seenExercises.has(recheck.exerciseId), 'Propose a future recheck with an unused paper and exercise');
    recheckProposal = { date: recheck.date, paperId: recheck.paperId, exerciseId: recheck.exerciseId,
      topic, condition: transfer.condition, status: 'proposed', triggeredBy: latestTransfer?.evidence ?? review.evidence };
  }
  return { asOf, module: { id: dependentModule, state: passed ? 'ready' : 'blocked' },
    retrieval: { ...retrieval, paperId: paper.id, evidence: paper.evidence, attempt: recall },
    misconception: { ...review, paperId: paper.id },
    transfer: { ...transfer, topic, requiresFreshPaperAndExercise: true, attempt: latestTransfer, state: passed ? 'verified-pass' : 'pending' },
    recheckProposal };
}

export function reassignStudySession({ asOf, assessmentDate, sessions, weakDesign }) {
  const cutoff = day(asOf), assessment = day(assessmentDate);
  byId(sessions, 'session');
  const remaining = sessions.filter(session => day(session.date) > cutoff && day(session.date) < assessment && session.state === 'planned');
  requireRecord(remaining.length > 0 && [weakDesign?.topic, weakDesign?.evidence, weakDesign?.checkTask].every(text) &&
    weakDesign.outcome === 'below-target' && day(weakDesign.date) <= cutoff, 'Need remaining study time and dated weak-design evidence');
  const replacement = remaining.filter(session => session.flexible === true && session.topic !== weakDesign.topic)
    .sort((a, b) => day(a.date) - day(b.date))[0];
  requireRecord(replacement && day(weakDesign.checkDate) >= day(replacement.date) && day(weakDesign.checkDate) < assessment,
    'Need a flexible session and a follow-up check before assessment');
  const change = { session: replacement.id, from: replacement.topic, to: weakDesign.topic, recordedOn: asOf,
    evidence: weakDesign.evidence, evidenceDate: weakDesign.date,
    nextCheck: { date: weakDesign.checkDate, task: weakDesign.checkTask, status: 'proposed' } };
  return { assessmentDate, remainingCount: remaining.length, change,
    sessions: sessions.map(session => session.id === replacement.id ? { ...session, topic: change.to } : { ...session }) };
}

export function reopenCorrectedReviews({ reviews, correction }) {
  byId(reviews, 'review');
  day(correction.date);
  requireRecord([correction.source, correction.revision, correction.locator, correction.evidence].every(text), 'Correction must identify invalidated evidence');
  return reviews.map(review => {
    day(review.scheduledDate);
    if (!review.dependencies.some(dep => dep.source === correction.source && dep.revision === correction.revision &&
      dep.locator === correction.locator)) return { ...review };
    return { ...review, state: 'reopened', queue: 'out-of-cycle', trigger: { ...correction } };
  });
}

export function reviewPortfolioProgress({ previous, current, asOf, histories }) {
  const start = day(previous.asOf), currentDay = day(current.asOf), cutoff = day(asOf);
  requireRecord(start < currentDay && currentDay <= cutoff && [previous.id, current.id].every(text) &&
    previous.id !== current.id, 'Expected two ordered snapshots at or before the cutoff');
  const readResults = snapshot => [...byId(snapshot.results, 'result').values()].filter(result => {
    requireRecord(day(result.date) <= day(snapshot.asOf), 'Result is outside its snapshot');
    if (result.verified !== true) return false;
    requireRecord(text(result.evidence), 'Verified result needs evidence');
    return true;
  });
  const priorResults = new Map(readResults(previous).map(result => [result.id, result.evidence]));
  const newResults = readResults(current).filter(result => day(result.date) > start && priorResults.get(result.id) !== result.evidence);
  const from = new Date((start + 1) * dayMs).toISOString().slice(0, 10);
  const flow = reviewFlow({ from, asOf, histories });
  const active = new Set(flow.current.map(row => row.id));
  const decisions = [...byId(current.decisions, 'decision').values()].filter(decision => {
    if (decision.state !== 'pending') return false;
    requireRecord([decision.owner, decision.question, decision.evidence].every(text) && day(decision.date) <= currentDay,
      'Pending decision needs an owner, date, question and evidence');
    return decision.task == null || active.has(decision.task);
  });
  return { snapshots: [previous.id, current.id], newResults, decisions, ...flow };
}

export function reviewWeeklyCommitments({ commitments, weeks }) {
  const ids = byId(commitments, 'commitment');
  const recurrence = new Map();
  let lastWeek = -Infinity;
  const coverage = weeks.map(({ week, checkpoints }) => {
    const at = day(week);
    requireRecord(at >= lastWeek + 7, 'List non-overlapping weeks chronologically');
    lastWeek = at;
    const entries = byId(checkpoints ?? [], 'checkpoint commitment');
    for (const id of entries.keys()) requireRecord(ids.has(id), 'Checkpoint has no matching commitment');
    return { week, coverage: checkpoints == null ? 'unknown' :
      entries.size === ids.size && [...entries.values()].every(row => row.readable === true) ? 'recorded' : 'partial',
    commitments: commitments.map(({ id }) => {
      const row = entries.get(id);
      if (!row) return { id, state: 'pending', reason: 'missing' };
      requireRecord(text(row.evidence), 'Checkpoint needs a locator');
      if (row.readable !== true) return { id, state: 'pending', reason: 'unreadable', evidence: row.evidence };
      requireRecord(['open', 'done', 'blocked'].includes(row.state), 'Invalid checkpoint state');
      if (row.state === 'blocked') {
        requireRecord(text(row.blocker), 'Blocked checkpoint needs a blocker ID');
        if (!recurrence.has(row.blocker)) recurrence.set(row.blocker, new Map());
        const dates = recurrence.get(row.blocker);
        if (!dates.has(week)) dates.set(week, []);
        dates.get(week).push({ id, evidence: row.evidence });
      }
      return { ...row };
    }) };
  });
  return { weeks: coverage, repeatedBlockers: [...recurrence].filter(([, dates]) => dates.size > 1)
    .map(([blocker, dates]) => ({ blocker, observations: [...dates].map(([week, checkpoints]) => ({ week, checkpoints })) })) };
}

export function reviewIndependence({ asOf, task, attempts, retestDate }) {
  const cutoff = day(asOf);
  requireRecord([task?.id, task?.criterion].every(text), 'Need an exact replay task and pass criterion');
  let guided = null, unaided = null;
  for (const attempt of datedAttempts(attempts, cutoff)) {
    if (attempt.taskId !== task.id || attempt.criterion !== task.criterion) continue;
    requireRecord(Number.isSafeInteger(attempt.prompts) && attempt.prompts >= 0, 'Invalid prompt count');
    if (attempt.prompts === 0) unaided = attempt;
    else guided = attempt;
  }
  const independent = unaided?.outcome === 'pass' && unaided.verified === true;
  if (!independent) requireRecord(day(retestDate) > cutoff, 'Propose a future unaided retest');
  return { mode: independent ? 'independent' : 'guided', guided, unaided, retest: independent ? null : {
    date: retestDate, taskId: task.id, criterion: task.criterion, prompts: 0, requiredOutcome: 'pass',
    requiresVerification: true, status: 'proposed', triggeredBy: unaided?.evidence ?? guided?.evidence ?? null,
  } };
}

export function reviewMeetingFollowThrough({ previous, current }) {
  requireRecord(day(previous.date) < day(current.date) && [previous.id, current.id].every(text) && previous.id !== current.id,
    'Expected two ordered meeting snapshots');
  const priorActions = byId(previous.actions, 'prior action');
  byId(current.actions, 'current action');
  const isClosed = action => current.confirmed === true && action.state === 'closed' && text(action.completionEvidence);
  const closed = new Set(current.actions.filter(isClosed).map(action => action.id));
  const currentActions = current.actions.flatMap(action => {
    if (closed.has(action.id)) return [];
    if (previous.confirmed === true && priorActions.has(action.id)) return []; // Discussion does not replace the carried record.
    return [{ ...action, state: 'open' }];
  });
  const meeting = replayMeeting({ previous: { ...previous, confirmed: previous.confirmed === true,
    actions: previous.actions.filter(action => !closed.has(action.id)) }, current: {
    ...current, confirmed: current.confirmed === true, actions: currentActions,
  } });
  const before = previous.reviewAgreement ?? null, after = current.reviewAgreement ?? null;
  const agreementChange = after && (!before || before.terms !== after.terms) ? {
    previous: before, proposed: after, recordedOn: current.date,
    state: meeting.minutes === 'confirmed' ? 'confirmed' : 'provisional',
  } : null;
  for (const agreement of [before, after]) if (agreement) {
    requireRecord([agreement.terms, agreement.evidence].every(text), 'Review agreement needs terms and evidence');
  }
  const effectiveAgreement = meeting.minutes === 'confirmed' && after ? after : previous.confirmed === true ? before : null;
  return { ...meeting, agreementChange, effectiveAgreement };
}
