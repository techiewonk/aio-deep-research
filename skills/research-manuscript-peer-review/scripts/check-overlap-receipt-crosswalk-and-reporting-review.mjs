import { createHash } from 'node:crypto';

const sha = text => createHash('sha256').update(text).digest('hex');
const text = value => typeof value === 'string' && value.trim() !== '';
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

export function at(records, record, line) {
  const body = Object.hasOwn(records, record) && records[record];
  requireThat(text(body) && Number.isSafeInteger(line) && line > 0, 'Missing record or invalid line');
  const quote = body.split(/\r?\n/u)[line - 1];
  requireThat(text(quote), 'No evidence at line');
  return { record, sha256: sha(body), line, quote };
}

function checkLocation(records, ref) {
  const actual = at(records, ref.record, ref.line);
  requireThat(actual.sha256 === ref.sha256 && actual.quote === ref.quote, 'Stale or incorrect evidence');
  return actual;
}

function tokenOverlap(left, right) {
  const words = s => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const a = words(left), b = words(right);
  return a.size + b.size ? 2 * [...a].filter(word => b.has(word)).length / (a.size + b.size) : null;
}

const overlapDispositions = new Map([
  ['boilerplate', 'dismissed-boilerplate'],
  ['attributed-quotation', 'dismissed-attributed'],
  ['disclosed-reuse', 'recorded-disclosure'],
  ['uncited-paraphrase', 'open-attribution'],
  ['unresolved-attribution', 'open-attribution'],
  ['unknown-permission', 'permission-unknown'],
]);

// Replay supplied classifications for exact passage pairs; do not infer a category from similarity.
export function reviewOverlap({ records, draft, corpusPins, matches }) {
  const ids = new Set();
  return matches.map(({ id, manuscript, source, kind, rationale, context }) => {
    requireThat(text(id) && !ids.has(id) && overlapDispositions.has(kind) && text(rationale), 'Invalid overlap decision');
    requireThat(manuscript.record === draft && source.record !== draft &&
      Object.hasOwn(corpusPins, source.record) && corpusPins[source.record] === source.sha256, 'Source outside supplied corpus');
    const a = checkLocation(records, manuscript), b = checkLocation(records, source);
    const note = context ? checkLocation(records, context) : null;
    if (['attributed-quotation', 'disclosed-reuse'].includes(kind)) {
      requireThat(note?.record === draft, 'Locate the attribution or disclosure in the draft');
    }
    ids.add(id);
    return { id, kind, manuscript: a, source: b, context: note, similarity: tokenOverlap(a.quote, b.quote),
      disposition: overlapDispositions.get(kind), rationale };
  });
}

const draftLocator = (records, draft) => ref => {
  requireThat(ref?.record === draft, 'Review must locate the current draft');
  return checkLocation(records, ref);
};

export function integratedReceipt({ records, draft, expected, methods, citations }) {
  const onDraft = draftLocator(records, draft);
  const distinct = (rows, key) => requireThat(new Set(rows.map(key)).size === rows.length, 'Duplicate review row');
  distinct(methods, row => row.id);
  distinct(citations, row => row.id);
  requireThat(expected.length > 0 && new Set(expected).size === expected.length && expected.every(text) &&
    citations.every(row => expected.includes(row.id)), 'Invalid citation coverage inventory');
  const citationRows = citations.map(({ id, claim, support, status }) => {
    requireThat(['complete', 'open'].includes(status) && (status !== 'complete' || support), 'Invalid citation row');
    return { id, claim: onDraft(claim), support: support ? checkLocation(records, support) : null, status };
  });
  const methodsRows = methods.map(({ id, evidence, status, finding, dissent }) => {
    requireThat(text(id) && text(finding) && ['recorded', 'disputed'].includes(status) &&
      (status !== 'disputed' || text(dissent)), 'Invalid methods row');
    return { id, evidence: onDraft(evidence), status, finding, dissent: dissent ?? null };
  });
  const pending = expected.filter(id => !citationRows.some(row => row.id === id && row.status === 'complete'));
  const closure = methodsRows.filter(row => row.status === 'disputed').map(({ id, evidence }) => ({
    findingId: id, evidence, adjudication: 'missing',
    required: 'Record a separate adjudication for this finding and draft revision, addressing both positions with located evidence and a reasoned disposition.',
  }));
  const blockers = [
    ...(!methodsRows.length ? ['methods-review-missing'] : []),
    ...(pending.length ? ['citation-coverage-incomplete'] : []),
    ...(closure.length ? ['methods-adjudication-missing'] : []),
  ];
  return { methods: methodsRows, citationReview: { inventory: [...expected], rows: citationRows, pending,
    status: pending.length ? 'incomplete' : 'complete' }, closure, blockers,
    status: blockers.length ? 'incomplete' : 'component-records-present' };
}

function indexRows(rows, validIds) {
  const byId = new Map();
  for (const row of rows) {
    requireThat(validIds.includes(row.id) && !byId.has(row.id), 'Unknown or duplicate criterion');
    byId.set(row.id, row);
  }
  return byId;
}

const crosswalkVersion = 'library-review-crosswalk/1';
const kinds = ['observational', 'preregistration', 'completed-randomized', 'theoretical'];
const reportingKinds = kinds.slice(0, 3);
const observedKinds = ['observational', 'completed-randomized'];
const crosswalk = [
  ['claim-scope', kinds, 'All genres state the scope of their claims.'],
  ['empirical-methods', reportingKinds, 'A theoretical draft has no empirical procedures to assess.'],
  ['randomization', ['completed-randomized'], 'This criterion assesses implemented random assignment; the draft does not report such a design.'],
  ['observed-results', observedKinds, 'This genre does not report completed observations.'],
];

function countEntry(ref, prefix) {
  const match = /^(Abstract|Table \d+) — (.+): (\d+)\.$/u.exec(ref.quote);
  requireThat(match?.[1].startsWith(prefix) && Number.isSafeInteger(Number(match[3])), 'Expected an exact labeled count');
  return { metric: match[2], count: Number(match[3]) };
}

export function reviewCrosswalk({ records, draft, kind, assessments, causalConcern, countPair }) {
  requireThat(kinds.includes(kind), 'Unknown draft genre');
  const onDraft = draftLocator(records, draft);
  const byId = indexRows(assessments, crosswalk.map(([id]) => id));
  const criteria = crosswalk.map(([id, genres, reason]) => {
    const row = byId.get(id);
    if (!genres.includes(kind)) {
      requireThat(!row, 'Cannot assess an inapplicable criterion');
      return { id, status: 'inapplicable', reason };
    }
    requireThat(row, 'Missing applicable criterion');
    return { id, status: 'assessed', evidence: onDraft(row.evidence) };
  });
  const actions = [];
  if (causalConcern) {
    requireThat(['observational', 'theoretical'].includes(kind) && text(causalConcern.reason), 'Invalid causal concern');
    actions.push({ id: 'unsupported-causal-claim', criterion: 'claim-scope', status: 'open', severity: 'critical', owner: 'methods-review',
      reason: causalConcern.reason, evidence: [onDraft(causalConcern.evidence)],
      required: 'Narrow the claim to the supported scope or document and review the identification or derivation supporting it.' });
  }
  if (countPair) {
    requireThat(observedKinds.includes(kind), 'Count check needs completed observations');
    const abstract = onDraft(countPair.abstract), table = onDraft(countPair.table);
    const a = countEntry(abstract, 'Abstract'), b = countEntry(table, 'Table ');
    requireThat(a.metric === b.metric, 'Counts must describe the same labeled metric');
    if (a.count !== b.count) actions.push({ id: 'abstract-table-count-mismatch', criterion: 'observed-results', status: 'open',
      severity: 'major', owner: 'reporting-review', evidence: [abstract, table],
      reason: `The abstract reports ${a.count}; the table reports ${b.count} for the same metric.`,
      required: 'Reconcile both counts to the frozen tally and recheck both locations.' });
  }
  const ranked = actions.map((action, i) => ({ ...action, rank: i + 1 }));
  return { version: crosswalkVersion, kind, criteria, actions: ranked,
    recommendation: ranked.length ? 'revise-before-further-review' : 'no-blocker-in-scoped-checks',
    recommendationConstraints: ranked.map(action => action.id),
    readiness: ranked.length ? 'withheld' : 'not-assessed' };
}

const checklistRevision = 'fictional-library-reporting/1';
const checklistItems = [
  ['task-description', 'Describe the signage task.'],
  ['assignment', 'Report how display variants were assigned.'],
  ['recruitment', 'Identify how readers were recruited.'],
  ['denominator', 'Report the denominator for the displayed count.'],
  ['clinical-flow', 'Report clinical participant flow when a clinical study is in scope.'],
];
export const reportingPin = Object.freeze({ revision: checklistRevision, sha256: sha(JSON.stringify([checklistRevision, checklistItems])) });

export function auditReporting({ records, draft, checklist, assessments }) {
  requireThat(checklist?.revision === reportingPin.revision && checklist.sha256 === reportingPin.sha256, 'Checklist pin mismatch');
  const onDraft = draftLocator(records, draft);
  const byId = indexRows(assessments, checklistItems.map(([id]) => id));
  return { checklist: reportingPin, items: checklistItems.map(([id, criterion]) => {
    const row = byId.get(id);
    requireThat(row, 'Missing checklist criterion');
    const { status, severity, reason, evidence } = row;
    requireThat(text(reason), 'Checklist item requires rationale');
    const permitted = ['present', 'inapplicable'].includes(status) ? severity === 'none' :
      ['absent', 'ambiguous'].includes(status) && ['major', 'minor'].includes(severity);
    requireThat(permitted, 'Invalid checklist status or severity');
    requireThat(evidence || status === 'inapplicable', 'Checklist item requires exact evidence or searched-scope locator');
    return { id, criterion, status, severity, reason, evidence: evidence ? onDraft(evidence) : null };
  }) };
}
