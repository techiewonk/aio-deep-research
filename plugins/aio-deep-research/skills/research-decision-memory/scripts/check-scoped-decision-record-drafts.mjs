// Pure projections over explicitly selected, pre-annotated local evidence.
const text = value => typeof value === 'string' && value.trim().length > 0;

export function draftImprovement({ scope, topic, recommendation, notes }) {
  if (![scope, topic, recommendation].every(text)) return null;
  const selected = notes.filter(note => note.consented === true && note.scope === scope &&
    note.topic === topic && text(note.locator) && text(note.excerpt));
  const support = selected.filter(note => note.kind === 'support');
  const dissent = selected.filter(note => note.kind === 'contrary');
  const evidence = [...support, ...dissent];
  // Repeated references to one record do not establish recurrence.
  if (support.length < 2 || new Set(evidence.map(note => note.locator)).size !== evidence.length) return null;
  const cite = ({ locator, excerpt, verified, recordedAt }) => ({
    locator, excerpt, verified: verified === true, recordedAt: recordedAt ?? null,
  });
  return {
    scope, topic, recommendation, recurrence: support.map(cite), dissent: dissent.map(cite),
    review: 'pending-human-review', disposition: null, promotion: 'held',
  };
}

export function recordMeeting({ authorized, entries }) {
  if (authorized !== true) return null;
  const register = [];
  for (const { kind, locator, excerpt, confirmedOwner, confirmedDue } of entries) {
    if (!text(locator) || !text(excerpt)) continue;
    switch (kind) {
      case 'dissent':
      case 'proposal':
      case 'confirmed-decision':
        register.push({ kind, locator, excerpt });
        break;
      case 'open-question':
        register.push({ kind, locator, excerpt, status: 'open' });
        break;
      case 'action':
        register.push({ kind, locator, excerpt, owner: text(confirmedOwner) ? confirmedOwner : null,
          due: text(confirmedDue) ? confirmedDue : null });
        break;
      case 'tentative-file-request':
        register.push({ kind, locator, excerpt, owner: null, due: null, status: 'not-filed' });
        break;
    }
  }
  return { register, approval: null };
}

export function recordConsultation(affected) {
  const collaborators = affected.map(({ role, incentive, decisionCritical, reply }) => ({
    role, incentive, decisionCritical: decisionCritical === true,
    reply: text(reply?.locator) && text(reply?.excerpt)
      ? { locator: reply.locator, excerpt: reply.excerpt, contradicts: reply.contradicts === true }
      : null,
  }));
  const missingCritical = collaborators.filter(row => row.decisionCritical && !row.reply).map(row => row.role);
  const contradictions = collaborators.filter(row => row.reply?.contradicts).map(row => row.role);
  return { collaborators, missingCritical, contradictions,
    status: missingCritical.length ? 'incomplete' : 'ready-for-review', consent: null, authority: null };
}

export function recordFailedHandoff({ observations, hypothesis, verification }) {
  const timeline = observations.map(({ at, locator, excerpt }) => ({ at, locator, excerpt }));
  if (timeline.some(row => ![row.at, row.locator, row.excerpt].every(text) ||
      !Number.isFinite(Date.parse(row.at)))) return null;
  timeline.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const { id, criterion, owner, dueDate, description } = verification;
  if (![id, criterion, owner, dueDate, description].every(text) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate))) return null;
  return {
    timeline, cause: null, hypothesis: { text: hypothesis, status: 'unverified' },
    verification: { id, criterion, owner, dueDate, description, status: 'open' },
  };
}
