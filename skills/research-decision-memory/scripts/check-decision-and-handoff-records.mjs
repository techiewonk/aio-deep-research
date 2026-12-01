const text = value => typeof value === 'string' && value.trim() !== '';
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

const labels = new Map([
  ['Dissent', 'dissent'], ['Question', 'open-question'], ['Proposal', 'proposal'],
  ['Decision', 'confirmed-decision'], ['Action', 'action'],
]);

// Draft from explicitly marked lines only. The Decision label records a source claim, not authorization.
export function draftMinutes({ source, revision, lines }) {
  if (!text(source) || !text(revision) || !Array.isArray(lines) || !lines.every(line =>
    typeof line === 'string' && !/[\r\n]/.test(line))) throw new TypeError('Expected versioned source lines');
  const items = [];
  lines.forEach((line, index) => {
    const match = /^([A-Za-z]+)(?: \[([^|\]]*)\|([^\]]*)\])?: (.+)$/.exec(line);
    if (!match || !labels.has(match[1]) || !text(match[4])) return;
    const [, label, statedOwner, statedDate, body] = match;
    if (statedOwner !== undefined && label !== 'Action') throw new TypeError('Only actions carry owner and due date');
    if (text(statedDate) && !date(statedDate.trim())) throw new TypeError('Invalid stated action date');
    items.push({
      kind: labels.get(label), text: body, locator: { source, revision, line: index + 1 },
      owner: text(statedOwner) ? statedOwner.trim() : null,
      due: text(statedDate) ? statedDate.trim() : null, approval: null,
    });
  });
  return { status: 'draft', reviewRequiredBeforeMilestoneUpdate: true, items };
}

// Replay an ordered local exchange; review replies never approve or transfer ownership.
export function replayExchange(events) {
  const current = new Map();
  const revisions = new Map();
  const offers = new Map();
  const seen = new Set();
  const replies = [];
  const acknowledgments = [];
  const key = ({ output, revision }) => JSON.stringify([output, revision]);
  for (const entry of events) {
    const { id, kind, actor, output, revision } = entry;
    if (![id, actor].every(text) || seen.has(id)) throw new TypeError('Expected unique exchange event and actor');
    seen.add(id);
    if (kind === 'note') {
      if (!text(output) || !text(revision) || !text(entry.text) || revisions.has(key(entry))) {
        throw new TypeError('Expected a new output revision and contributor note');
      }
      revisions.set(key(entry), { id, output, revision, actor, text: entry.text });
      const owner = current.get(output)?.owner ?? actor;
      current.set(output, { output, revision, owner });
    } else if (kind === 'reply') {
      if (!revisions.has(key(entry)) || !text(entry.text)) throw new TypeError('Expected exact reply parent and text');
      replies.push({ id, output, revision, parentId: revisions.get(key(entry)).id, actor, text: entry.text, approval: null });
    } else if (kind === 'offer') {
      const state = current.get(output);
      if (state?.revision !== revision || state?.owner !== actor || !text(entry.to) || entry.to === actor) {
        throw new TypeError('Expected current revision and owner for handoff offer');
      }
      offers.set(id, { to: entry.to, state });
    } else if (kind === 'ack') {
      const { offerId } = entry;
      const offer = offers.get(offerId);
      if (!offer || offer.to !== actor) throw new TypeError('Expected the offered recipient and unused exact offer ID');
      offers.delete(offerId);
      const { output: offeredOutput } = offer.state;
      const state = current.get(offeredOutput);
      const matched = state === offer.state;
      const owner = matched ? actor : state.owner;
      if (matched) current.set(offeredOutput, { ...state, owner });
      acknowledgments.push({ id, offerId, status: matched ? 'recorded-match' : 'stale', owner });
    } else {
      throw new TypeError('Unknown exchange event kind');
    }
  }
  return { current: [...current.values()], notes: [...revisions.values()], replies, acknowledgments };
}

export function localStatusBrief({ decision, backfill }) {
  if (decision.status !== 'pending' || ![decision.method, decision.owner, decision.consequence, decision.evidence].every(text)
    || !date(decision.responseBy) || backfill.status !== 'complete' || ![backfill.summary, backfill.evidence].every(text)) {
    throw new TypeError('Expected a recorded pending method choice and completed backfill');
  }
  return {
    status: 'local-draft',
    text: `Pending: ${decision.method}\nOwner: ${decision.owner}\nRespond by: ${decision.responseBy}\nConsequence: ${decision.consequence}\nEvidence: ${decision.evidence}\nCompleted backfill: ${backfill.summary} (${backfill.evidence})`,
  };
}

// Audit declared records in one exact scope. Export only allowlisted classifications and counts.
export function followUpAudit({ scope, asOf, decisions, actions }) {
  if (!text(scope) || !date(asOf) || !Array.isArray(decisions) || !Array.isArray(actions)) {
    throw new TypeError('Expected an exact scope, audit date, decisions and actions');
  }
  const decisionRefs = new Set();
  const retainedDecisions = [];
  const liveChoices = new Map();
  for (const row of decisions) {
    if (row.scope !== scope) continue;
    const { id, revision, subject, choice, status, expiresOn } = row;
    const ref = JSON.stringify([id, revision]);
    if (![id, revision, subject, choice].every(text) || decisionRefs.has(ref)
      || !['approved', 'proposed'].includes(status) || !(expiresOn === null || date(expiresOn))) {
      throw new TypeError('Expected distinct decision revisions, declared choices and valid expiry');
    }
    decisionRefs.add(ref);
    const reviewState = status === 'proposed' ? 'proposal' : expiresOn !== null && expiresOn < asOf ? 'expired' : 'current';
    const decision = { id, revision, subject, choice, expiresOn, reviewState };
    retainedDecisions.push(decision);
    if (reviewState === 'current') {
      if (!liveChoices.has(subject)) liveChoices.set(subject, []);
      liveChoices.get(subject).push(decision);
    }
  }
  const conflicts = [...liveChoices.entries()]
    .filter(([, group]) => new Set(group.map(row => row.choice)).size > 1)
    .map(([subject, group]) => ({ subject, candidates: group.map(({ id, revision }) => ({ id, revision })), preferred: null }));
  const overdue = [];
  for (const row of actions) {
    if (row.scope !== scope) continue;
    const { id, due, status, visibility, locator } = row;
    if (![id, locator].every(text) || !['open', 'complete'].includes(status)
      || !['public', 'restricted'].includes(visibility) || !(due === null || date(due))) {
      throw new TypeError('Expected a located follow-up with declared status, visibility and due date');
    }
    if (status === 'open' && due !== null && due < asOf) overdue.push({ id, due, visibility, locator });
  }
  const expired = retainedDecisions.filter(row => row.reviewState === 'expired').length;
  const reuse = expired || conflicts.length ? 'blocked-pending-recorded-human-disposition' : 'not-evaluated';
  return {
    localReview: { retainedDecisions, conflicts, overdue, reuse, disposition: null, authorization: null },
    exportIndex: { conflictCount: conflicts.length, expiredCount: expired, overdueCount: overdue.length, reuse },
  };
}
