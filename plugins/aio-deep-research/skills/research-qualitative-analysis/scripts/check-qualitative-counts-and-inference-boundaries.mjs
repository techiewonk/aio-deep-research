// Pure operations for the bundled fictional records. No tool or source discovery.
export function themeMatrix({ participants, excerpts, clusters, coding, inferredNeeds }) {
  const eligible = new Map(participants.filter(row => row.eligible).map(row => [row.id, row.segment]));
  const disagreements = new Set(coding.ratings.map(([, label]) => label)).size > 1;
  const ancestry = excerpts.map(({ id, participant, cluster, stance }) => {
    const resolution = id === coding.unit && disagreements ? coding.adjudication?.cluster : cluster;
    return { id, participant, cluster, stance, theme: clusters[cluster], resolvedTheme: resolution ? clusters[resolution] : null };
  });
  const segments = [...new Set(participants.map(row => row.segment))].map(segment => {
    const members = [...eligible].filter(([, value]) => value === segment).map(([id]) => id);
    const themes = [...new Set(Object.values(clusters))].map(theme => {
      const rows = ancestry.filter(row => members.includes(row.participant) && row.resolvedTheme === theme);
      const count = stance => new Set(rows.filter(row => row.stance === stance).map(row => row.participant)).size;
      const support = count('support');
      const contrary = count('contrary');
      return { theme, support, contrary, contraryExcerpts: rows.filter(row => row.stance === 'contrary').map(row => row.id),
        confidence: support > 1 ? 'corroborated-in-segment' : support === 1 ? 'single-support' : 'no-support' };
    });
    return { segment, eligible: members.length, themes };
  });
  const bySupport = predicate => [...new Set(Object.values(clusters))].filter(theme =>
    predicate(segments.reduce((n, segment) => n + segment.themes.find(row => row.theme === theme).support, 0)));
  const minEligible = Math.min(...segments.map(row => row.eligible));
  return { ancestry, segments, inferredNeeds, groupThemes: bySupport(n => n > 1), singleSignals: bySupport(n => n === 1),
    followUp: segments.filter(row => row.eligible === minEligible && segments.some(s => s.eligible > minEligible))
      .map(row => ({ segment: row.segment, action: 'seek another eligible interview', status: 'proposed' })),
    coding: { ...coding, disagreement: disagreements } };
}

export function transcriptReview({ revision, turns, proposal }) {
  const timed = turns.filter(turn => Number.isFinite(turn.start) && Number.isFinite(turn.end) && turn.end > turn.start);
  const named = turn => typeof turn.speaker === 'string' && turn.speaker.trim().length > 0;
  const overlaps = timed.flatMap((left, i) => timed.slice(i + 1).filter(right =>
    Math.max(left.start, right.start) < Math.min(left.end, right.end)).map(right => [left.id, right.id]));
  const joint = timed.filter(named).length;
  const duration = timed.reduce((n, turn) => n + turn.end - turn.start, 0);
  const speakers = [...new Set(turns.filter(named).map(turn => turn.speaker))];
  const shares = joint !== turns.length || overlaps.length || duration <= 0 ? null :
    Object.fromEntries(speakers.map(speaker => [speaker, timed.reduce((n, turn) =>
      n + (turn.speaker === speaker ? turn.end - turn.start : 0), 0) / duration]));
  const from = turns.findIndex(turn => turn.id === proposal.from);
  const to = turns.findIndex(turn => turn.id === proposal.to);
  const resolves = proposal.revision === revision && from > 0 && to >= from &&
    turns[from - 1].topic !== proposal.topic && turns.slice(from, to + 1).every(turn => turn.topic === proposal.topic) &&
    turns[to + 1]?.topic !== proposal.topic;
  return { coverage: { total: turns.length, timed: timed.length, named: turns.filter(named).length, joint }, overlaps, shares,
    proposedItems: resolves ? [{ revision, topic: proposal.topic, turns: turns.slice(from, to + 1).map(turn => turn.id),
      reason: 'distinct work topic', authority: 'unconfirmed' }] : [] };
}

export function letterAudit({ revision, texts, mentions }) {
  const seen = new Set();
  for (const { letter, start, end, text } of mentions) {
    const source = Object.hasOwn(texts, letter) ? texts[letter] : null;
    const key = JSON.stringify([letter, start, end]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start ||
        source === null || end > source.length || source.slice(start, end) !== text || seen.has(key)) {
      throw new Error('Mention must resolve to a unique exact source span');
    }
    seen.add(key);
  }
  const tally = rows => Object.fromEntries(['fern', 'reed'].map(entity =>
    [entity, rows.filter(row => row.entity === entity).length]));
  const inclusive = tally(mentions);
  const certainOnly = tally(mentions.filter(row => !row.uncertain));
  const rank = ({ fern, reed }) => Math.sign(fern - reed);
  return { revision, spans: mentions, inclusive, certainOnly, persists: rank(inclusive) === rank(certainOnly) };
}

export function frictionReceipt(interactions) {
  const eligible = interactions.filter(row => row.eligible);
  const coded = eligible.filter(({ events }) => events.filter(event => event === 'folder-request').length >= 2);
  return { code: 'repeated-folder-request', count: new Set(coded.map(row => row.id)).size,
    eligible: new Set(eligible.map(row => row.id)).size };
}

export function opportunityCheck(rows) {
  return { negatives: rows.filter(row => row.opportunity && row.observed === false).map(row => row.id),
    noOpportunity: rows.filter(row => !row.opportunity).map(row => row.id) };
}

export function interpretiveReview({ memos, claims, relationships, split, outsideScopeEvidence }, excerpts) {
  const byRevision = new Map(memos.map(memo => [memo.revision, memo]));
  const prior = byRevision.get(split.prior);
  const next = byRevision.get(split.next);
  const resolved = prior?.themes.includes(split.old) && next && prior.revision !== next.revision &&
    split.new.length > 1 && new Set(split.new).size === split.new.length &&
    split.new.every(theme => next.themes.includes(theme)) &&
    excerpts.some(row => row.id === split.contrary && row.stance === 'contrary');
  return {
    claims: claims.map(({ id, memo, theme }) => ({ id, status: byRevision.get(memo)?.themes.includes(theme) ?
      'traceable-for-scoped-review' : 'withheld-unresolved-memo-link' })),
    transferability: outsideScopeEvidence == null ? 'no evidence beyond sampled setting' : 'requires separate review',
    split: resolved ? { ...split, affectedClaims: claims.filter(row => row.memo === split.prior && row.theme === split.old).map(row => row.id),
      affectedRelationships: relationships.filter(row => row.ends.includes(split.old)).map(row => row.id) } : null,
  };
}

export function adoptionLedger(episodes) {
  return { incidents: episodes.filter(row => row.kind === 'incident'), requests: episodes.filter(row => row.kind === 'request'),
    modeledSwitches: episodes.filter(row => row.kind === 'incident' && row.switched === true).map(row => row.id),
    adoptionCriterion: null };
}

export function feedbackFollowup({ routes, causeHypothesis, change, baseline, observedFollowup, counterfactual }) {
  const validCounts = row => Number.isInteger(row?.eligible) && row.eligible > 0 &&
    Number.isInteger(row.failures) && row.failures >= 0 && row.failures <= row.eligible;
  const comparable = row => validCounts(row) && validCounts(baseline) && row.version !== baseline.version &&
    row.change === change && row.basis === baseline.basis;
  return { routes: routes.map(({ kind }) => kind === 'restricted-scope' ? 'scope-review' :
    kind === 'usability' ? 'product-triage' : 'hold'), cause: { hypothesis: causeHypothesis, established: false },
    status: comparable(observedFollowup) ? 'requires-evidence-review' : 'pending-comparable-followup',
    counterfactual: comparable(counterfactual) ? { before: baseline, after: counterfactual,
      branch: counterfactual.failures / counterfactual.eligible >= baseline.failures / baseline.eligible ?
        'reopen-triage' : 'review-improvement', observed: false } : null };
}
