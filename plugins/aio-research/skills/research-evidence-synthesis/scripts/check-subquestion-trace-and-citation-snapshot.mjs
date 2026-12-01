// Offline projections of held records; no searching, appraisal, or synthesis decisions.
function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
const text = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 512;
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const list = value => Array.isArray(value) && value.length <= 512 && Array.from(value).every(row => row != null);
const unique = values => [...new Set(values)];

function indexed(rows, label, validate, key = row => row.id) {
  requireValue(list(rows), `Invalid ${label} list.`);
  const byId = new Map();
  for (const row of rows) {
    const value = key(row);
    requireValue(id(value) && !byId.has(value) && validate(row), `Invalid or duplicate ${label}.`);
    byId.set(value, row);
  }
  return byId;
}

export function traceSubquestions({ questions, searches, findings }) {
  const byQuestion = indexed(questions, 'subquestion', row => text(row.prompt) && text(row.conclusion) &&
    ['narrowed', 'unresolved'].includes(row.status));
  requireValue(byQuestion.size > 0, 'At least one subquestion is required.');
  const bySearch = indexed(searches, 'search', row => byQuestion.has(row.questionId) && text(row.query) &&
    Number.isSafeInteger(row.round) && row.round >= 1 && (row.trigger === null || id(row.trigger)));
  const byFinding = indexed(findings, 'finding', row => bySearch.has(row.searchId) && id(row.studyId) &&
    sha(row.sourceSha256) && text(row.locator) && text(row.result) && ['supports', 'contradicts', 'unclear'].includes(row.relationship));
  for (const search of bySearch.values()) {
    if (search.round === 1) requireValue(search.trigger === null, 'Initial search cannot have a trigger.');
    else {
      const trigger = byFinding.get(search.trigger);
      const prior = trigger && bySearch.get(trigger.searchId);
      requireValue(trigger?.relationship === 'contradicts' && prior.questionId === search.questionId && prior.round < search.round,
        'Follow-up must link to an earlier contradictory finding on the same subquestion.');
    }
  }
  const traces = [...byQuestion.values()].map(({ id, prompt, status, conclusion }) => {
    const rounds = searches.filter(row => row.questionId === id).sort((a, b) => a.round - b.round);
    requireValue(rounds[0]?.round === 1, 'Subquestion is missing an initial search.');
    const path = rounds.map(({ id, round, query, trigger }) => ({ id, round, query, trigger,
      findings: findings.filter(row => row.searchId === id).map(({ id, studyId, sourceSha256, locator, result, relationship }) =>
        ({ id, studyId, sourceSha256, locator, result, relationship })),
    }));
    return { id, prompt, status, conclusion, searches: path,
      studyIds: unique(path.flatMap(search => search.findings.map(row => row.studyId))) };
  });
  return { traces, distinctStudyIds: unique(traces.flatMap(row => row.studyIds)),
    limits: 'Counts distinct declared study IDs, not independent corroboration. Search and conclusion records are supplied, not generated or verified.' };
}

export function certaintyCrosswalk({ pico, outcomes, registryGaps }) {
  requireValue(['population', 'intervention', 'comparator'].every(key => text(pico?.[key])), 'Invalid PICO scope.');
  const byOutcome = indexed(outcomes, 'outcome', row => ['benefit', 'harm'].includes(row.kind) && text(row.measure));
  requireValue(byOutcome.size > 0, 'At least one outcome is required.');
  const gaps = indexed(registryGaps, 'registry gap', row => byOutcome.has(row.outcomeId) && id(row.studyId) &&
    text(row.registry) && text(row.locator) && row.status === 'results-unavailable');
  return { pico: { population: pico.population, intervention: pico.intervention, comparator: pico.comparator },
    outcomes: [...byOutcome.values()].map(outcome => {
      const { id: outcomeId, kind, measure, results, proposedDowngrades } = outcome;
      const byStudy = indexed(results, 'outcome result', row =>
        text(row.population) && ['direct', 'indirect'].includes(row.applicability) && text(row.applicabilityReason) &&
        ['positive', 'negative', 'null', 'unclear'].includes(row.direction) && text(row.result) && text(row.locator) && sha(row.sourceSha256),
      row => row.studyId);
      const outcomeGaps = [...gaps.values()].filter(row => row.outcomeId === outcomeId);
      requireValue(outcomeGaps.every(row => !byStudy.has(row.studyId)), 'Unavailable registry results cannot also be counted as observed results for that outcome.');
      requireValue(list(proposedDowngrades), 'Invalid proposed downgrade list.');
      for (const { domain, reason, refs } of proposedDowngrades) {
        requireValue(['indirectness', 'imprecision', 'missing-results'].includes(domain) && text(reason) && list(refs) &&
          refs.length > 0 && unique(refs).length === refs.length && refs.every(ref => domain === 'missing-results'
            ? gaps.get(ref)?.outcomeId === outcomeId
            : byStudy.has(ref) && (domain !== 'indirectness' || byStudy.get(ref).applicability === 'indirect')),
        'Proposed downgrade must cite matching evidence for this outcome.');
      }
      return { id: outcomeId, kind, measure,
        results: [...byStudy.values()].map(({ studyId, population, applicability, applicabilityReason, direction, result, locator, sourceSha256 }) =>
          ({ studyId, population, applicability, applicabilityReason, direction, result, locator, sourceSha256 })),
        registryGaps: outcomeGaps.map(({ id, studyId, registry, locator, status }) => ({ id, studyId, registry, locator, status })),
        proposedDowngrades: proposedDowngrades.map(({ domain, reason, refs }) => ({ domain, reason, refs: [...refs] })),
      };
    }), limits: 'Records supplied outcome-specific proposals; no certainty grade, study-wide score, or appraisal is performed.' };
}

const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const year = value => Number.isInteger(value) && value >= 1000 && value <= 9999;

export function frozenCorpusTables({ snapshotId, capturedOn, papers, yearWindow, yearCoverage }) {
  requireValue(id(snapshotId) && date(capturedOn) && list(papers), 'Expected a dated corpus and a bounded paper list.');
  requireValue(Array.isArray(yearWindow) && yearWindow.length === 2 && year(yearWindow[0]) && year(yearWindow[1]) &&
    yearWindow[0] <= yearWindow[1] && yearWindow[1] - yearWindow[0] < 200, 'Invalid year window.');
  const [first, last] = yearWindow;
  const coverage = new Map();
  requireValue(list(yearCoverage), 'Invalid year coverage list.');
  for (const row of yearCoverage) {
    requireValue(year(row.year) && row.year >= first && row.year <= last && !coverage.has(row.year) &&
      ['complete', 'unavailable', 'unqueried'].includes(row.status), 'Invalid or duplicate year coverage row.');
    coverage.set(row.year, row.status);
  }
  const byWork = new Map();
  const duplicateRows = [];
  for (const [index, paper] of papers.entries()) {
    requireValue(id(paper.id) && (paper.year === null || (year(paper.year) && paper.year >= first && paper.year <= last)) &&
      list(paper.journalCandidates) && paper.journalCandidates.every(text) &&
      unique(paper.journalCandidates).length === paper.journalCandidates.length, 'Invalid paper metadata.');
    const metadata = JSON.stringify([paper.year, [...paper.journalCandidates].sort()]);
    if (byWork.has(paper.id)) {
      const prior = byWork.get(paper.id);
      requireValue(prior.metadata === metadata, 'Duplicate work has conflicting metadata.');
      duplicateRows.push({ id: paper.id, firstIndex: prior.index, duplicateIndex: index });
    } else byWork.set(paper.id, { paper, index, metadata });
  }
  const years = new Map([[null, 0]]);
  const journals = new Map([[null, 0]]);
  let ambiguousJournals = 0;
  for (const { paper } of byWork.values()) {
    const { year, journalCandidates } = paper;
    if (journalCandidates.length > 1) ambiguousJournals++;
    const journal = journalCandidates.length === 1 ? journalCandidates[0] : null;
    years.set(year, (years.get(year) ?? 0) + 1);
    journals.set(journal, (journals.get(journal) ?? 0) + 1);
  }
  const yearBins = Array.from({ length: last - first + 1 }, (_, offset) => {
    const year = first + offset;
    return { year, heldCount: years.get(year) ?? 0, coverage: coverage.get(year) ?? 'unqueried' };
  });
  return { snapshotId, capturedOn, totalWorks: byWork.size, duplicateRows, ambiguousJournals,
    yearBins: [...yearBins, { year: null, heldCount: years.get(null), coverage: 'unknown-year' }],
    journalBins: [...journals].map(([journal, heldCount]) => ({ journal, heldCount })),
    limits: 'Bins reconcile only held works. A bin without complete declared coverage must not be read as a corpus-wide zero.' };
}

export function citationSnapshotReport(snapshots) {
  const bySnapshot = indexed(snapshots, 'citation snapshot', row => (row.capturedOn === null || date(row.capturedOn)) &&
    text(row.provider) && text(row.inclusionPolicy) && ['complete', 'partial'].includes(row.coverage) && list(row.counts) &&
    row.counts.every(count => Number.isSafeInteger(count) && count >= 0));
  requireValue(bySnapshot.size === 2, 'Expected two citation snapshots.');
  const metrics = [...bySnapshot.values()].map(({ id, capturedOn, provider, inclusionPolicy, coverage, counts }) => {
    const sorted = [...counts].sort((a, b) => b - a);
    const h = sorted.filter((count, index) => count >= index + 1).length;
    return { id, capturedOn, provider, inclusionPolicy, coverage, worksCount: counts.length, heldHIndex: h };
  });
  const [a, b] = metrics;
  const reasons = [];
  if (a.inclusionPolicy !== b.inclusionPolicy) reasons.push('different-inclusion-policies');
  if (a.provider !== b.provider) reasons.push('different-providers');
  if (!a.capturedOn || !b.capturedOn) reasons.push('undated-snapshot');
  else if (a.capturedOn !== b.capturedOn) reasons.push('different-capture-dates');
  if (a.coverage !== 'complete' || b.coverage !== 'complete') reasons.push('partial-coverage');
  return { metrics, comparison: { status: reasons.length ? 'withheld' : 'same-declared-scope', reasons },
    limits: 'h-indices describe the held counts only. This report does not rank authors or certify database coverage.' };
}
