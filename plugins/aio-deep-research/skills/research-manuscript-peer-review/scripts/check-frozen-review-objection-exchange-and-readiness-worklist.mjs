// Bounded review of structured local records, not free-text inference.
const need = (condition, message) => { if (!condition) throw new Error(message); };
const text = value => typeof value === 'string' && value.trim().length > 0;
const rows = value => Array.isArray(value) && value.length <= 16;
const locator = (lines, at) => Number.isSafeInteger(at) && at > 0 && at <= lines.length && text(lines[at - 1]);
const slice = (rows, id) => rows.find(row => row.id === id);

export function planChecks(grounds, budget) {
  need(rows(grounds) && Number.isSafeInteger(budget) && budget >= 0 && budget <= 16, 'invalid check plan');
  need(new Set(grounds.map(g => g.id)).size === grounds.length && grounds.every(g =>
    text(g.id) && text(g.comparison) && text(g.answerIf) && Number.isInteger(g.impact) &&
    g.impact >= 1 && g.impact <= 3 && typeof g.feasible === 'boolean'), 'invalid comparison or ranking');
  return [...grounds].sort((a, b) => b.impact - a.impact || Number(b.feasible) - Number(a.feasible)).map(g => {
    const selected = g.feasible && budget > 0;
    if (selected) budget--;
    return { ...g, action: selected ? 'propose-check' : 'defer', status: 'open' };
  });
}

export function replayExchange(grounds, events) {
  need(rows(grounds) && rows(events) && new Set(grounds.map(g => g.id)).size === grounds.length &&
    grounds.every(g => text(g.id) && text(g.cohort) && text(g.comparison)), 'invalid exchange');
  const seen = new Map();
  const answers = new Set();
  const pending = new Map();
  const trace = events.map(event => {
    const ground = slice(grounds, event.ground);
    need(ground && text(event.id) && !seen.has(event.id) && text(event.note), 'invalid event or ground');
    const prior = seen.get(event.parent);
    let status;
    if (event.kind === 'answer' || event.kind === 'correction') {
      need(text(event.cohort) && text(event.comparison) && text(event.evidence) &&
        (event.kind === 'answer' ? event.parent === ground.id : prior?.ground === ground.id && prior.kind === 'follow-up'),
      'answer must link to the ground or correct its follow-up');
      status = event.cohort !== ground.cohort ? 'wrong-cohort' :
        event.comparison !== ground.comparison ? 'wrong-comparison' : 'responsive';
      if (status === 'responsive') answers.add(ground.id);
      if (event.kind === 'correction' && event.cohort === ground.cohort && event.comparison === prior.comparison) {
        pending.delete(event.parent);
      }
    } else {
      need(event.kind === 'follow-up' && text(event.comparison) && prior?.ground === ground.id &&
        ['answer', 'correction'].includes(prior.kind), 'follow-up must link to an answer on this ground and specify a comparison');
      pending.set(event.id, { id: event.id, ground: ground.id, comparison: event.comparison, request: event.note });
      status = 'request-recorded';
    }
    seen.set(event.id, event);
    return { ...event, status };
  });
  const dispositions = grounds.map(g => ({ id: g.id, status: answers.has(g.id) ? 'responsive' : 'unanswered',
    missingComparison: answers.has(g.id) ? null : g.comparison }));
  return { trace, dispositions, openRequests: [...pending.values()],
    verdict: pending.size || dispositions.some(g => g.status === 'unanswered') ? 'conditional' : 'responses-recorded' };
}

export function compareInterpretations(draft, events, evidenceLimit) {
  need(rows(draft) && rows(events), 'invalid interpretation log');
  const initial = new Map();
  const current = new Map();
  let checked = false;
  const trace = events.map(event => {
    need(text(event.id) && text(event.reason), 'interpretation needs a role and reasoning');
    if (event.kind === 'initial') {
      need(!checked && !initial.has(event.id) && text(event.view), 'capture unique initial views before source checks');
      initial.set(event.id, event.view);
      current.set(event.id, event.view);
      return { ...event };
    }
    need(event.kind === 'source-check' && initial.size >= 2 && current.has(event.id) && text(event.view) &&
      locator(draft, event.at), 'source check must follow initial views and cite the draft');
    checked = true;
    const before = current.get(event.id);
    current.set(event.id, event.view);
    return { ...event, before, excerpt: draft[event.at - 1], changed: before !== event.view };
  });
  need(checked, 'no source check recorded');
  const dissent = new Set(current.values()).size > 1;
  const pause = dissent && text(evidenceLimit?.reason) && text(evidenceLimit?.resumeWith);
  const stop = !dissent ? { status: 'views-aligned-not-evidence-closure' } :
    pause ? { ...evidenceLimit, status: 'paused-with-dissent' } : { status: 'review-open' };
  return { trace, final: Object.fromEntries(current), dissent, stop };
}

export function computationalFindings(draft, record) {
  need(rows(draft) && [record.runsAt, record.ablationAt, record.computeAt, record.linkAt].every(at => locator(draft, at)) &&
    rows(record.expectedSeeds) && rows(record.reportedSeeds) && typeof record.reportedUncertainty === 'boolean' &&
    typeof record.blind === 'boolean' && typeof record.identifyingLink === 'boolean', 'invalid computational record');
  const missing = record.expectedSeeds.filter(seed => !record.reportedSeeds.includes(seed));
  return [
    missing.length && { id: 'omitted-seed', at: record.runsAt, missing },
    !record.reportedUncertainty && { id: 'missing-uncertainty', at: record.runsAt },
    record.ablation === 'missing' && { id: 'missing-ablation', at: record.ablationAt },
    record.compute === 'unknown' && { id: 'unknown-compute', at: record.computeAt },
    record.blind && record.identifyingLink && { id: 'identifying-link', at: record.linkAt },
  ].filter(Boolean);
}

export function reviewPagePlan({ cap, reserved, questions, trials }) {
  need(Number.isSafeInteger(cap) && cap > 0 && Number.isSafeInteger(reserved) && reserved >= 0 && reserved <= cap &&
    rows(questions) && rows(trials), 'invalid page plan');
  const remaining = cap - reserved;
  let available = remaining;
  const decisions = questions.map(q => {
    need(text(q.id) && text(q.comparison) && text(q.workload) && Number.isSafeInteger(q.pages) && q.pages > 0,
      'invalid evaluation question');
    const candidates = trials.filter(t => t.comparison === q.comparison);
    const match = candidates.find(t => t.workload === q.workload);
    const pages = match && available >= q.pages ? q.pages : 0;
    available -= pages;
    return { id: q.id, required: { comparison: q.comparison, workload: q.workload }, pages,
      rejectedWorkloads: candidates.filter(t => t.workload !== q.workload).map(t => t.workload),
      findings: match ? [] : candidates.length ? ['changed-workload', 'unsupported-comparison'] : ['unsupported-comparison'] };
  });
  return { cap, reserved, available, decisions };
}

// The reader phase only accepts a draft. The memo is read in a separate reveal step.
export function documentOnly(draft, { question, at, label }) {
  need(rows(draft) && locator(draft, at) && text(question) && text(label), 'invalid reader prompt');
  const answerAt = draft.findIndex(line => text(line) && line.startsWith(label) && text(line.slice(label.length)));
  return { phase: 'draft-only', question, at, excerpt: draft[at - 1],
    status: answerAt === -1 ? 'missing-answer' : 'answer-located', answerAt: answerAt === -1 ? null : answerAt + 1 };
}

export function revealMemo(read, memo) {
  need(read?.phase === 'draft-only' && text(memo?.id) && text(memo?.answer), 'reveal needs a prior draft-only observation');
  return { ...read, phase: 'memo-reveal', memo: memo.id, memoAnswer: memo.answer, draftStatus: read.status };
}

export function readinessWorklist({ revision, draft, sections, placeholderAt, claim }) {
  need(text(revision) && rows(draft) && rows(sections) && sections.every(s => text(s.id) && locator(draft, s.at)) &&
    locator(draft, placeholderAt) && locator(draft, claim?.at) && text(claim?.revision), 'invalid readiness record');
  const sectionIds = sections.map(s => s.id);
  const results = sections.find(s => s.id === 'results');
  need(results, 'a results anchor is required for this review');
  return [
    !sectionIds.includes('limitations') && { issue: 'missing-limitations', at: results.at, disposition: 'add-section' },
    draft[placeholderAt - 1].includes('[TODO]') && { issue: 'visible-placeholder', at: placeholderAt, disposition: 'resolve-text' },
    claim.revision !== revision && { issue: 'stale-judgment', at: claim.at, disposition: 'reassess-current-claim', assessed: claim.revision },
  ].filter(Boolean);
}
