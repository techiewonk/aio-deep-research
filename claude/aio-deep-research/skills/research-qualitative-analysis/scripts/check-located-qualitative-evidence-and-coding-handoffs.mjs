// Pure record transforms for fictional qualitative handoffs. No acquisition, review or execution is performed.
function index(rows, key) {
  const byKey = new Map();
  for (const row of rows) {
    const value = row[key];
    if (typeof value !== 'string' || !value || byKey.has(value)) throw new Error(`Missing or duplicate ${key}`);
    byKey.set(value, row);
  }
  return byKey;
}

function locateRow(row, span, includeText = true) {
  const { id, revision, start, end } = span;
  if (!row || row.id !== id || !revision || row.revision !== revision || !Number.isInteger(start) || !Number.isInteger(end)
      || start < 0 || end <= start || end > row.text.length) throw new Error('Invalid or stale source span');
  return { id, revision, start, end, ...(includeText ? { excerpt: row.text.slice(start, end) } : {}) };
}

const locate = (rows, span) => locateRow(rows.get(span.id), span);

function cited(rows, spans) {
  if (!spans.length) throw new Error('Evidence required');
  return spans.map(span => locate(rows, span));
}

export function archetypeBrief(interviews, profiles) {
  const rows = index(interviews, 'id');
  return profiles.map(({ label, claims, goal, negating, demographics }) => {
    const linked = claims.map(({ summary, spans }) => ({ summary, evidence: cited(rows, spans) }));
    const linkedGoal = { summary: goal.summary, evidence: cited(rows, goal.spans) };
    const support = new Set([...linked.flatMap(claim => claim.evidence), ...linkedGoal.evidence].map(e => e.id));
    return { label, claims: linked, goal: linkedGoal, negating: negating.map(span => locate(rows, span)),
      evidenceStatus: support.size < 2 ? 'provisional' : 'supported-in-fixture',
      demographics: demographics ?? null };
  });
}

export function journeyHandoff(accounts, touchpoints) {
  const rows = index(accounts, 'id');
  const ids = index(touchpoints, 'stage');
  const evidence = spans => spans.map(span => ({ ...locate(rows, span), channel: rows.get(span.id).channel }));
  const stages = [...ids.values()].map(({ stage, spans, dissent = [], friction }) => {
    if (!spans.length) {
      if (friction || dissent.length) throw new Error('Cannot record friction or dissent for a missing stage');
      return { stage, status: 'missing-evidence', evidence: [] };
    }
    if (!friction) return { stage, status: 'reported', evidence: evidence(spans) };
    if (!friction.owner || !Number.isInteger(friction.priority) || friction.priority < 1) throw new Error('Friction needs an owner and priority');
    return { stage, status: 'reported', evidence: evidence(spans), dissent: evidence(dissent), friction: friction.summary,
      owner: friction.owner, priority: friction.priority,
      cause: friction.cause ? { summary: friction.cause, status: 'unconfirmed' } : null,
      remedy: { summary: friction.remedy, status: 'proposed', outcome: null } };
  });
  return { stages, priorities: stages.filter(stage => stage.priority).sort((a, b) => a.priority - b.priority).map(stage => stage.stage) };
}

export function sampledOcrCorrection(pages, placeName, correction) {
  const rows = index(pages, 'id');
  const original = locate(rows, correction.span);
  const page = rows.get(original.id);
  if (!page.sampled || !page.page || original.excerpt === placeName || correction.replacement !== placeName
      || !correction.editorialRevision || correction.editorialRevision === original.revision) throw new Error('Correction must be new and tied to a sampled page');
  const corrected = page.text.slice(0, original.start) + correction.replacement + page.text.slice(original.end);
  const count = text => text.split(/[^\p{L}\p{M}]+/u).filter(token => token === placeName).length;
  const sum = adjust => pages.filter(entry => entry.sampled).reduce((n, entry) => n + count(adjust && entry.id === page.id ? corrected : entry.text), 0);
  return { correction: { fixtureRole: correction.fixtureRole, page: page.page, before: original,
    after: { id: page.id, revision: correction.editorialRevision, start: original.start,
      end: original.start + correction.replacement.length, excerpt: correction.replacement } },
    coverage: { sampled: pages.filter(entry => entry.sampled).length, supplied: pages.length },
    sampledCount: { before: sum(false), after: sum(true) }, corpusEstimate: null,
    limitation: 'Only sampled pages contribute; no corpus extrapolation.' };
}

export function classificationCoverage(records) {
  const rows = index(records, 'id');
  const counts = new Map();
  const unknown = [], disputed = [];
  for (const { id, labels, boundary } of rows.values()) {
    if (new Set(labels).size !== labels.length) throw new Error('Duplicate record label');
    if (!labels.length && !boundary) unknown.push(id);
    if (boundary) disputed.push({ id, alternatives: [...boundary] });
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return { distinct: rows.size, labelTotal: [...counts.values()].reduce((a, b) => a + b, 0),
    byLabel: Object.fromEntries(counts), unknown, disputed };
}

export function refreshQuoteLedger(sources, prior, changes) {
  const sourceKey = ({ id, revision }) => JSON.stringify([id, revision]);
  const rows = index(sources.map(row => ({ ...row, sourceKey: sourceKey(row) })), 'sourceKey');
  const evidenceFor = (span, permitted) => span ? locateRow(rows.get(sourceKey(span)), span, permitted) : null;
  const entries = index(prior.map(entry => ({ id: entry.id,
    status: entry.supersededBy ? 'superseded' : 'active', supersededBy: entry.supersededBy ?? null,
    evidence: evidenceFor(entry.span ?? entry.locator, entry.wordingPermitted === true) })), 'id');
  const added = [], superseded = [];
  for (const { id, replaces, span, wordingPermitted } of changes) {
    if (typeof id !== 'string' || !id || entries.has(id) || (replaces && entries.get(replaces)?.status !== 'active')) throw new Error('Invalid quote refresh ID');
    const evidence = evidenceFor(span, wordingPermitted === true);
    entries.set(id, { id, status: 'active', supersededBy: null, evidence });
    added.push(id);
    if (replaces) {
      Object.assign(entries.get(replaces), { status: 'superseded', supersededBy: id });
      superseded.push(replaces);
    }
  }
  return { entries: [...entries.values()].map(({ id, status, supersededBy, evidence }) => ({ id, status, supersededBy,
    locator: evidence && { id: evidence.id, revision: evidence.revision, start: evidence.start, end: evidence.end },
    wordingPermitted: typeof evidence?.excerpt === 'string', wording: evidence?.excerpt ?? null })), diff: { added, superseded } };
}

// Deliberately narrow toy notation: bracketed case keys and a separately attributed quoted passage.
export function extractFictionalJudgment(document, references) {
  const known = index(references, 'key');
  const mentions = [], quotations = [];
  for (const match of document.text.matchAll(/\[case:([A-Z]+)\]/gu)) {
    const reference = known.get(match[1]);
    if (!reference) throw new Error('Unknown fictional case key');
    mentions.push({ start: match.index, end: match.index + match[0].length, reference: reference.id });
  }
  for (const match of document.text.matchAll(/From ([A-Z]+)'s opinion: "([^"\n]+)"/gu)) {
    const reference = known.get(match[1]);
    if (!reference || !reference.speaker) throw new Error('Unknown fictional speaker');
    const start = match.index + match[0].indexOf('"') + 1;
    quotations.push({ start, end: start + match[2].length, speaker: reference.speaker });
  }
  return { id: document.id, revision: document.revision, mentions, quotations };
}

export function samplingReceipt(queries, snapshots) {
  const byQuery = index(queries, 'id');
  const records = index(snapshots, 'id');
  const coverage = [...byQuery.values()].map(({ id, query, revision, requested, captured }) => {
    const capturedSet = new Set(captured);
    if (capturedSet.size !== captured.length || new Set(requested).size !== requested.length
        || captured.some(batch => !requested.includes(batch))) throw new Error('Invalid snapshot coverage');
    return { id, query, revision, requested: [...requested], captured: [...captured],
      missing: requested.filter(batch => !capturedSet.has(batch)) };
  });
  const annotations = [...records.values()].map(({ id, queryId, batch, span, label, contested }) => {
    if (id !== span.id || !byQuery.get(queryId)?.captured.includes(batch)) throw new Error('Annotation falls outside captured coverage');
    return { evidence: locate(records, span), queryId, batch, label, status: contested ? 'uncertain' : 'coded-in-fixture' };
  });
  return { coverage, annotations, populationSentiment: null };
}

export function reviseCodingHandoff(records, assignments, before, after, recodes) {
  if (!before.revision || !after.revision || before.revision === after.revision || !after.options.length) throw new Error('A new codebook revision and split options are required');
  const rows = index(records, 'id');
  const original = index(assignments, 'unit');
  const replacements = index(recodes, 'unit');
  const affected = [...original.values()].filter(item => item.code === before.splitLabel).map(item => item.unit);
  if (replacements.size !== affected.length || affected.some(unit => !after.options.includes(replacements.get(unit)?.code))) {
    throw new Error('Split recoding must cover exactly the affected units');
  }
  const current = [...original.values()].map(({ unit, span, code, contrary = false }) => ({ unit, evidence: locate(rows, span),
    code: replacements.get(unit)?.code ?? code, contrary }));
  return { previousRevision: before.revision, currentRevision: after.revision, affected, current,
    oldFindings: { id: before.findings, status: 'stale' }, saturation: 'unestablished' };
}

export function behavioralWorklist(capture, proposals) {
  const rows = index([capture], 'id');
  return [...index(proposals, 'id').values()].map(({ id, alternatives }) => {
    if (!alternatives.length || new Set(alternatives.map(item => item.label)).size !== alternatives.length) throw new Error('Distinct located alternatives required');
    return { id, status: alternatives.length === 1 ? 'reviewable' : 'unresolved',
      alternatives: alternatives.map(({ label, span }) => ({ label, evidence: locate(rows, span) })) };
  });
}
