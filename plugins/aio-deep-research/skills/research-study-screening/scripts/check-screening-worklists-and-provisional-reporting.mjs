import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const snapshotSha256 = value => sha(JSON.stringify(value));
const check = (condition, message) => { if (!condition) throw new Error(message); };
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 1024 && value.trim().length > 0;
const list = value => Array.isArray(value) && value.length <= 256;
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const clone = value => structuredClone(value);
function index(rows, key = 'id') {
  check(list(rows), 'Expected a bounded array.');
  const map = new Map();
  for (const row of rows) {
    check(id(row?.[key]) && !map.has(row[key]), 'Invalid or repeated identifier.');
    map.set(row[key], row);
  }
  return map;
}

// Ordering only. Neither scores nor a declared promotion become an eligibility decision.
export function priorityQueue(ledger, scoreRows, promotion = null) {
  const records = index(ledger?.records);
  const scores = index(scoreRows);
  check(id(ledger.protocolRevision) && [...records.values()].every(row => ['pending', 'include', 'exclude'].includes(row.decision)), 'Invalid eligibility ledger.');
  const pending = [...records.values()].filter(row => row.decision === 'pending');
  check(scores.size === pending.length && pending.every(row => scores.has(row.id)) &&
    [...scores.values()].every(row => Number.isFinite(row.score) && id(row.revision)), 'Scores must cover exactly the pending records.');
  const original = [...scores.values()].sort((a, b) => b.score - a.score || cmp(a.id, b.id))
    .map(({ id, score, revision }, i) => ({ id, score, scoreRevision: revision, originalRank: i + 1 }));
  const reordered = [...original];
  let rankChange = null;
  if (promotion !== null) {
    const from = original.findIndex(row => row.id === promotion.id);
    check(from > 0 && id(promotion.declaredBy) && text(promotion.reason), 'Expected a lower-ranked pending record and a declared promotion reason.');
    reordered.unshift(...reordered.splice(from, 1));
    rankChange = { id: promotion.id, previousRank: from + 1, newRank: 1, reason: promotion.reason, declaredBy: promotion.declaredBy };
  }
  return { orderRule: 'score-desc,id-asc', ledgerSha256: snapshotSha256(ledger), rankChange,
    queue: reordered.map((row, i) => ({ ...row, rank: i + 1, decision: 'pending' })) };
}

// The reviewer-facing order is built before the separate, exhaustive toy holdout is supplied.
export function validatePriorityPilot(queue, screenedCount, heldOut) {
  const worklist = index(queue);
  const labels = index(heldOut);
  check(Number.isInteger(screenedCount) && screenedCount >= 0 && screenedCount <= queue.length &&
    queue.every((row, i) => row.decision === 'pending' && row.rank === i + 1) && labels.size === worklist.size &&
    [...labels.values()].every(row => worklist.has(row.id) && typeof row.relevant === 'boolean'), 'Expected a ranked pending queue and a complete toy holdout.');
  const relevant = queue.filter(row => labels.get(row.id).relevant);
  const found = relevant.filter(row => row.rank <= screenedCount).length;
  return { workload: { screened: screenedCount, total: queue.length, fraction: queue.length ? screenedCount / queue.length : null },
    heldOutRecall: { found, total: relevant.length, fraction: relevant.length ? found / relevant.length : null },
    relevantTailIds: relevant.slice(found).map(row => row.id),
    earlyStop: found < relevant.length ? 'rejected-relevant-tail' : 'not-authorized-by-pilot' };
}

export function rankScreenedPool(rows, coreSize) {
  const byId = index(rows);
  check(Number.isInteger(coreSize) && coreSize >= 0 && coreSize <= byId.size, 'Invalid core size.');
  const groups = new Map();
  for (const row of [...byId.values()].sort((a, b) => cmp(a.id, b.id))) {
    check(id(row.exactKey) && ['include', 'exclude', 'pending'].includes(row.eligibility) && Number.isFinite(row.priority), 'Invalid screened record.');
    if (!groups.has(row.exactKey)) groups.set(row.exactKey, { ...clone(row), recordIds: [] });
    const retained = groups.get(row.exactKey);
    check(retained.eligibility === row.eligibility && retained.priority === row.priority, 'Conflicting metadata for an exact duplicate.');
    retained.recordIds.push(row.id);
  }
  const pool = [...groups.values()];
  const core = pool.filter(row => row.eligibility === 'include').sort((a, b) => b.priority - a.priority || cmp(a.id, b.id));
  return { rule: 'include-only,priority-desc,id-asc; retain lowest ID per exact key', pool, coreIds: core.slice(0, coreSize).map(row => row.id) };
}

export function reviewGeneratedLeads(leads, sources, promotions) {
  const inputs = index(leads);
  const reviewed = index(sources);
  const decisions = index(promotions, 'exactKey');
  const groups = new Map();
  for (const row of inputs.values()) {
    check(id(row.exactKey), 'Expected an exact match key.');
    if (!groups.has(row.exactKey)) groups.set(row.exactKey, []);
    groups.get(row.exactKey).push(row.id);
  }
  for (const row of decisions.values()) {
    const source = reviewed.get(row.sourceId);
    check(groups.has(row.exactKey) && source?.state === 'reviewed' && source.exactKey === row.exactKey &&
      id(source.revision) && text(source.locator), 'Promotion requires a matching reviewed source locator and revision.');
  }
  return [...groups].sort(([a], [b]) => cmp(a, b)).map(([exactKey, leadIds]) => {
    const source = reviewed.get(decisions.get(exactKey)?.sourceId);
    return { exactKey, leadIds: leadIds.sort(cmp), status: source ? 'anchored-to-reviewed-source' : 'unverified',
      evidence: source ? { sourceId: source.id, revision: source.revision, locator: source.locator } : null };
  });
}

export function compareRubrics(reference, first, second, frozen) {
  const refs = index(reference);
  check(frozen?.reference === snapshotSha256(reference) && frozen.first === snapshotSha256(first) &&
    frozen.second === snapshotSha256(second), 'Calibration digests do not match frozen inputs.');
  check(reference.every(row => ['include', 'exclude', null].includes(row.label)) &&
    id(first.revision) && id(second.revision) && first.revision !== second.revision &&
    text(first.rule) && text(second.rule) && first.rule !== second.rule, 'Expected distinct frozen rubric rules and valid reference labels.');
  const resolvedIds = reference.filter(row => row.label !== null).map(row => row.id);
  const unmappedIds = reference.filter(row => row.label === null).map(row => row.id);
  const evaluate = rubric => {
    const predicted = index(rubric.predictions);
    check(predicted.size === refs.size && [...predicted.values()].every(row => refs.has(row.id) &&
      ['include', 'exclude', 'pending'].includes(row.label)), 'Rubric predictions must cover the same cases.');
    const errors = resolvedIds.filter(id => predicted.get(id).label !== refs.get(id).label);
    return { revision: rubric.revision, rule: rubric.rule, tested: resolvedIds.length, errors: errors.length, disagreementIds: errors };
  };
  return { frozen: clone(frozen), resolvedIds, unresolvedReferenceIds: unmappedIds, comparisons: [evaluate(first), evaluate(second)] };
}

const nct = value => typeof value === 'string' && /^NCT[0-9]{8}$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

// Read local recorded pages only. Rows are observations, never an inferred merge of clinical facts.
export function registryWorklist(runs, exactId) {
  check(nct(exactId), 'Expected an exact NCT identifier.');
  const queries = index(runs);
  const coverage = [];
  const grouped = new Map();
  let observationCount = 0;
  for (const run of queries.values()) {
    const lookup = run.kind === 'exact';
    check(date(run.capturedOn) && id(run.firstPage) && (lookup ? run.queryId === exactId :
      run.kind === 'filtered' && text(run.rawFilter)), 'Invalid registry run descriptor.');
    const pages = index(run.pages, 'token');
    const visited = [];
    let token = run.firstPage;
    while (token !== null && pages.has(token)) {
      check(!visited.includes(token), 'Registry page chain contains a cycle.');
      visited.push(token);
      const page = pages.get(token);
      check((page.next === null || id(page.next)) && list(page.rows), 'Invalid registry page.');
      observationCount += page.rows.length;
      check(observationCount <= 4096, 'Too many registry observations.');
      page.rows.forEach((row, i) => {
        check(nct(row?.trialId) && (!lookup || row.trialId === exactId) && id(row.revision) && date(row.observedOn) &&
          row.observedOn <= run.capturedOn && [null, 'recruiting', 'completed', 'withdrawn', 'not-recruiting'].includes(row.recruitment) &&
          (row.phase == null || text(row.phase)) && text(row.eligibility) && text(row.protocolOutcome) &&
          (row.postedResults == null || typeof row.postedResults === 'boolean'), 'Invalid registry observation.');
        if (!grouped.has(row.trialId)) grouped.set(row.trialId, []);
        grouped.get(row.trialId).push({ revision: row.revision, observedOn: row.observedOn,
          capturedOn: run.capturedOn, locator: { runId: run.id, page: token, row: i + 1 },
          recruitment: row.recruitment ?? 'unknown', phase: row.phase ?? 'unknown', eligibility: row.eligibility,
          protocolOutcome: row.protocolOutcome, postedResults: row.postedResults ?? 'unknown' });
      });
      token = page.next;
    }
    check(visited.length === pages.size, 'Unreachable registry page.');
    coverage.push({ runId: run.id, kind: run.kind, capturedOn: run.capturedOn, rawFilter: lookup ? null : run.rawFilter,
      queryId: lookup ? run.queryId : null, pages: visited, missingPage: token, complete: token === null });
  }
  const trials = [...grouped].sort(([a], [b]) => cmp(a, b)).map(([trialId, observations]) => {
    observations.sort((a, b) => cmp(a.observedOn, b.observedOn) || cmp(a.revision, b.revision));
    const conflicts = [];
    for (const observedOn of new Set(observations.map(row => row.observedOn))) {
      const sameDate = observations.filter(row => row.observedOn === observedOn);
      for (const field of ['recruitment', 'phase', 'eligibility', 'protocolOutcome', 'postedResults']) {
        const values = [...new Set(sameDate.map(row => row[field]).filter(value => value !== 'unknown'))];
        if (values.length > 1) conflicts.push({ observedOn, field, values });
      }
    }
    const latest = observations.at(-1).observedOn;
    const statuses = [...new Set(observations.filter(row => row.observedOn === latest && row.recruitment !== 'unknown').map(row => row.recruitment))];
    const statusHistory = [...new Set(observations.map(row => row.recruitment).filter(value => value !== 'unknown'))];
    return { trialId, observations, conflicts, lastObservedStatus: statuses.length > 1 ? 'conflict' : statuses[0] ?? 'unknown',
      statusChanged: statusHistory.length > 1 && !conflicts.some(row => row.field === 'recruitment') };
  });
  const exactRuns = new Set(coverage.filter(row => row.kind === 'exact').map(row => row.runId));
  const match = trials.find(row => row.trialId === exactId);
  return { coverage, trials, exactLookup: { trialId: exactId, locators: (match?.observations ?? [])
    .map(row => row.locator).filter(row => exactRuns.has(row.runId)) } };
}

export function metadataPrefilter(records, policy) {
  const rows = index(records);
  const aliases = index(policy?.journalAliases, 'alias');
  check(id(policy.revision) && id(policy.canonicalJournal) && id(policy.language) &&
    Number.isInteger(policy.minYear) && Number.isInteger(policy.maxYear) && policy.minYear <= policy.maxYear &&
    [...aliases.values()].every(row => id(row.canonical)), 'Invalid metadata rules.');
  return { revision: policy.revision, policySha256: snapshotSha256(policy), records: [...rows.values()].map(row => {
    check(id(row.journal) && (row.language === null || id(row.language)) &&
      (row.year === null || Number.isInteger(row.year)), 'Invalid supplied metadata.');
    const canonical = aliases.get(row.journal)?.canonical ?? row.journal;
    const outOfRange = row.year !== null && (row.year < policy.minYear || row.year > policy.maxYear);
    return { id: row.id, disposition: outOfRange ? 'exclude-by-protocol-year' : 'review', rules: [
      { id: 'journal-alias', input: row.journal, normalized: canonical, outcome: canonical === policy.canonicalJournal ? 'match' : 'review' },
      { id: 'language-review', input: row.language, outcome: row.language === null ? 'unknown' : row.language === policy.language ? 'match' : 'review' },
      { id: 'year-range', input: row.year, min: policy.minYear, max: policy.maxYear,
        outcome: row.year === null ? 'unknown' : outOfRange ? 'outside' : 'inside' },
    ] };
  }) };
}

// Render a provisional branch ledger from the existing checker's exact-byte receipt.
// Cross-route duplicates are assigned for screening to the first declared export containing the report.
export function reportingBranches(handoffBytes, checked, checklist) {
  check(Buffer.isBuffer(handoffBytes) && handoffBytes.length <= 1024 * 1024 && checked?.schemaVersion === 1 &&
    checked.inputSha256 === sha(handoffBytes) && ['not-ready', 'declared-handoff-reconciled'].includes(checked.status) &&
    checked.includedStudies === null && ['unlinkedRecords', 'orphanReports', 'incompleteExports'].every(key =>
      Array.isArray(checked[key]) && checked[key].length === 0), 'Expected the covered handoff checker receipt for these exact bytes.');
  const handoff = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(handoffBytes));
  check(checked.protocolSha256 === handoff.protocolSha256 && checked.counts.titleAbstract.pending === 0 &&
    checked.counts.fullText.pending === 0, 'Screening judgments remain pending or do not match the protocol.');
  check(checklist?.handoffSha256 === checked.inputSha256 && ['sources', 'selection', 'includedStudies'].every(key => text(checklist[key])),
    'Expected checklist pointers bound to the exact handoff.');
  const retained = new Set();
  const byExport = new Map(handoff.exports.map(row => [row.id, []]));
  for (const link of handoff.links) byExport.get(link.exportId).push(link.reportId);
  const reports = new Map(handoff.reports.map(row => [row.id, row]));
  const studyIds = new Set();
  const routes = handoff.exports.map(row => {
    const route = { id: row.id, identified: row.recordIds.length, duplicates: 0, screened: 0,
      screenedOut: 0, sought: 0, notRetrieved: 0, assessed: 0, fullTextExcluded: 0, includedReports: 0 };
    for (const reportId of byExport.get(row.id)) {
      if (retained.has(reportId)) { route.duplicates++; continue; }
      retained.add(reportId);
      const report = reports.get(reportId);
      route.screened++;
      if (report.titleAbstract === 'exclude') { route.screenedOut++; continue; }
      route.sought++;
      if (report.fullText === 'unavailable') { route.notRetrieved++; continue; }
      route.assessed++;
      if (report.fullText === 'exclude') { route.fullTextExcluded++; continue; }
      route.includedReports++;
      studyIds.add(report.studyId);
    }
    return route;
  });
  const total = key => routes.reduce((sum, row) => sum + row[key], 0);
  const counts = checked.counts;
  check(routes.every(row => row.identified === row.duplicates + row.screened && row.screened === row.screenedOut + row.sought &&
    row.sought === row.notRetrieved + row.assessed && row.assessed === row.fullTextExcluded + row.includedReports) &&
    total('identified') === counts.sourceRecords && total('screened') === counts.distinctLinkedReports &&
    total('duplicates') === counts.duplicateRecordLinks && total('screenedOut') === counts.titleAbstract.exclude &&
    total('sought') === counts.titleAbstract.include && total('notRetrieved') === counts.fullText.unavailable &&
    total('fullTextExcluded') === counts.fullText.exclude && total('includedReports') === counts.fullText.include &&
    studyIds.size === checked.provisionalIncludedStudies, 'Rendered branch totals disagree with checked counts.');
  const lines = routes.map(r => `${r.id}: identified ${r.identified}; duplicate records ${r.duplicates}; screened ${r.screened}; ` +
    `title/abstract excluded ${r.screenedOut}; sought ${r.sought}; not retrieved ${r.notRetrieved}; assessed ${r.assessed}; ` +
    `full-text excluded ${r.fullTextExcluded}; included reports ${r.includedReports}.`);
  return { status: 'provisional-branch-report', routes, includedReports: total('includedReports'), provisionalStudyIds: [...studyIds].sort(cmp),
    rendered: [...lines, `Provisional unique studies: ${studyIds.size}.`].join('\n'), checklist: clone(checklist) };
}
