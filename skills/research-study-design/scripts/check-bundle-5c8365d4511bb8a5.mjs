// Offline review of synthetic fixture records only. Never executes a search or fits a model.
const approaches = {
  'lived-experience': {
    tradition: 'phenomenology',
    rationale: 'Interpret the meaning of restarting as experienced by the solver.',
    checks: ['reflexive memo', 'source-linked readings'],
  },
  'theory-building': {
    tradition: 'grounded theory',
    rationale: 'Develop an explanation of how resumption routines form.',
    checks: ['constant comparison of incidents', 'negative-case review of emerging categories'],
  },
};
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function reviewQualitative({ questions, participatory, quotes, pilot }) {
  if (!quotes.every(q => [q.id, q.participant, q.locator, q.text].every(nonempty) &&
      ['supports', 'contrary'].includes(q.stance)) || new Set(quotes.map(q => q.id)).size !== quotes.length) {
    throw new Error('Expected unique, attributable quotations with known stances');
  }
  const participants = rows => [...new Set(rows.map(q => q.participant))];
  const supportingParticipants = participants(quotes.filter(q => q.stance === 'supports'));
  const contrary = quotes.filter(q => q.stance === 'contrary');
  const responses = (pilot?.responses ?? []).map(id => quotes.find(q => q.id === id));
  const trigger = responses.find(q => q && q.id === pilot.revision?.trigger && q.stance === 'contrary');
  const linked = trigger && responses.every(Boolean) && responses.some(q => q.stance === 'supports') &&
    questions.some(q => q.id === pilot.question && Object.hasOwn(approaches, q.aim)) &&
    ['id', 'revision', 'text'].every(key => nonempty(pilot.prompt?.[key]) && nonempty(pilot.revision[key])) &&
    pilot.prompt.id === pilot.revision.id && pilot.prompt.revision !== pilot.revision.revision &&
    pilot.prompt.text !== pilot.revision.text && pilot.codebook?.trigger === trigger.id &&
    nonempty(pilot.codebook.before) && nonempty(pilot.codebook.after) && pilot.codebook.before !== pilot.codebook.after;
  const missing = ['participantAccess', 'interpretationRole'].filter(key => participatory?.[key] !== true);
  return {
    approaches: questions.map(q => ({ ...q, ...(Object.hasOwn(approaches, q.aim) ? structuredClone(approaches[q.aim]) : { tradition: 'open' }) })),
    participation: { status: missing.length ? 'reject' : 'eligible-for-consideration', missing },
    evidence: { quotes, participantCount: participants(quotes).length, supportingParticipants, contrary,
      crossParticipantSupport: supportingParticipants.length >= 2 ? 'multiple-supporters-review-required' : 'not-observed' },
    pilot: { status: linked ? 'linked-synthetic-revision' : 'open', prompt: pilot?.prompt ?? null,
      responses: responses.filter(Boolean), revision: linked ? pilot.revision : null, codebook: linked ? pilot.codebook : null },
  };
}

export function reviewEmpirical(record) {
  const { hypothesis, intendedSource, pretreatmentCount, surrogate, review, unknowns } = record;
  const descriptive = nonempty(surrogate?.source) && (surrogate.rows?.length ?? 0) > 0 &&
    surrogate.rows.every(row => nonempty(row.desk) && Number.isFinite(row.minutes) && row.minutes >= 0);
  const confirmation = descriptive && review?.scope === 'descriptive-post-only' && review.source === surrogate.source &&
    nonempty(review.revision) && nonempty(review.deviation) ?
    { revision: review.revision, scope: review.scope, source: review.source, deviation: review.deviation } : null;
  return { hypothesis, intendedSource, pretreatmentCount, unknowns,
    identification: pretreatmentCount === 0 ? 'blocked-missing-pretreatment' : 'open-not-assessed',
    surrogate: descriptive ? surrogate : null, syntheticConfirmation: confirmation };
}

export function reviewDiscovery(record) {
  const specification = reviewEmpirical(record);
  const { questions = [], intents = [], review } = record.discovery ?? {};
  const availability = questions.map(q => ({ ...q,
    status: q.needs === 'surrogate' && specification.surrogate ? 'answerable-descriptively' : 'provisional',
    missing: q.needs === 'pretreatment' && record.pretreatmentCount === 0 ? 'pretreatment records' : null,
  }));
  const match = (entry, intent) => ['id', 'question', 'kind', 'query'].every(key => entry[key] === intent[key]);
  const handoff = specification.syntheticConfirmation && review?.revision === specification.syntheticConfirmation.revision ?
    intents.filter(intent => nonempty(intent.id) && nonempty(intent.query) && ['literature', 'dataset'].includes(intent.kind) &&
      availability.some(q => q.id === intent.question) && review.allowed?.some(entry => match(entry, intent))) : [];
  return { specification, availability, handoff, searches: 'not-performed' };
}

const baseEdges = ['C>X', 'C>Y', 'M>Y', 'U>Y', 'X>M'];
function graphProfile(graph) {
  if (!nonempty(graph?.revision) || !Array.isArray(graph.edges) ||
      !graph.edges.every(edge => Array.isArray(edge) && edge.length === 2 &&
        edge.every(node => typeof node === 'string' && /^[CXMYUR]$/.test(node)))) return null;
  const sorted = graph.edges.map(edge => edge.join('>')).sort().join(',');
  if (sorted === [...baseEdges, 'R>X', 'R>Y'].sort().join(',')) return 'baseline-setting';
  if (sorted === [...baseEdges, 'U>R', 'X>R'].sort().join(',')) return 'review-flag';
  return null;
}

export function reviewToyAdjustment({ estimand, previous, current, priorDecision }, planned = priorDecision?.controls ?? []) {
  const profile = graphProfile(current);
  const priorProfile = graphProfile(previous);
  const revision = current?.revision;
  const changed = priorProfile !== null && (priorProfile !== profile || previous.revision !== revision);
  const stale = Boolean(priorDecision && (priorDecision.graphRevision !== revision || changed));
  const known = profile && estimand === 'toy-desk total effect of X on Y';
  const validity = {
    status: stale ? 'reopen-stale-adjustment' : 'open-not-verified',
    totalEffectWording: 'blocked',
    timingAudit: { check: 'Compare the ordering of cue display, mediator and review flag to the recorded design.', observed: null },
  };
  if (!known) return { estimand, revision, validity, roles: null, candidate: null, plannedCheck: null };
  const collider = profile === 'review-flag';
  const candidate = collider ? ['C'] : ['C', 'R'];
  const roles = {
    C: { timing: 'pre-exposure', role: 'confounder', rationale: 'Blocks X <- C -> Y' },
    M: { timing: 'post-exposure', role: 'mediator', rationale: 'Would remove the X -> M -> Y route from the total effect' },
    R: collider ? { timing: 'post-exposure', role: 'collider', rationale: 'Would open X -> R <- U -> Y' } :
      { timing: 'pre-exposure', role: 'confounder', rationale: 'Blocks X <- R -> Y' },
  };
  const excluded = [...new Set(planned)].filter(node => !candidate.includes(node)).map(node => ({ node,
    reason: Object.hasOwn(roles, node) ? roles[node].rationale : 'Not reviewed in this toy adjustment set' }));
  const missing = candidate.filter(node => !planned.includes(node));
  const plannedCheck = { excluded, missing, status: excluded.length || missing.length ? 'reject' : 'valid-in-toy-graph-only' };
  return { estimand, revision, validity, roles, candidate, plannedCheck };
}
