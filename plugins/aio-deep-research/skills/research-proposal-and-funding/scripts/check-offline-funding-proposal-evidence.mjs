// Offline proposal exercises. Inputs are supplied snapshots, never fetched or authenticated here.
export function biosketchPreflight(rule, cv, template, { currentRuleRevision } = {}) {
  const sections = rule.sections.map(({ id, clause }) => ({
    id, clause, contributions: cv.contributions.filter(item => item.section === id).map(item => item.id),
  }));
  const publicationIds = new Set(cv.publicationEvidence.filter(row => row.locator?.trim()).map(row => row.id));
  const unsupportedPublications = [...new Set(cv.contributions.flatMap(item => item.publications)
    .filter(id => !publicationIds.has(id)))];
  const staleTemplate = template.ruleRevision !== rule.revision;
  return {
    ruleRevision: rule.revision, ruleDate: rule.date, templateRevision: template.revision, sections,
    unsupportedPublications, staleTemplate,
    currentRequirements: currentRuleRevision === rule.revision ? 'supplied-match' : 'unverified',
    submissionReadiness: 'not-assessed',
  };
}

const located = row => row?.status === 'recorded' && Boolean(row.locator?.trim());

export function mapAims(aims, rubric, evidence) {
  const rubricById = new Map(rubric.clauses.map(clause => [clause.id, clause]));
  const byId = new Map(evidence.map(row => [row.id, row]));
  return aims.map(aim => {
    const clause = rubricById.get(aim.clause);
    if (!clause) throw new Error(`Unknown rubric clause: ${aim.clause}`);
    const sources = aim.evidence.map(id => {
      const row = byId.get(id);
      return located(row) ? row : { id, status: 'unverified' };
    });
    const flags = [];
    if (sources.length && sources.every(row => row.kind === 'exploratory' && located(row))) flags.push('exploratory-only');
    if (!aim.criterion?.trim()) flags.push('missing-criterion');
    if (sources.some(row => !located(row))) flags.push('unverified-source');
    if (aim.risk === 'high' && !aim.fallback?.trim()) flags.push('missing-fallback');
    return { ...aim, rubricRevision: rubric.revision, reviewQuestion: clause.question, sources, flags };
  });
}

// Only new, located, criterion-meeting evidence explicitly scoped to this finding can close it.
export function reviewFinding(finding, aim, before, after) {
  if (finding.aimId !== aim.id || finding.clause !== aim.clause) throw new Error('Finding and aim scope differ');
  const previousLocators = new Set(before.filter(located).map(row => row.locator));
  const resolvingEvidence = aim.criterion?.trim() ? after.filter(row => located(row)
    && row.aimId === aim.id && row.findingId === finding.id && row.criterion === aim.criterion
    && row.outcome === 'met' && !previousLocators.has(row.locator)) : [];
  return {
    ...finding, status: resolvingEvidence.length ? 'resolved-in-exercise' : 'open',
    resolvingLocators: resolvingEvidence.map(row => row.locator),
  };
}

export function proposalTestPlan(tests, evidence, tableCells = []) {
  const byId = new Map(evidence.map(row => [row.id, row]));
  return {
    tests: tests.map(({ id, threat, kind, procedure, sources }) => ({
      id, threat, kind, procedure, status: 'proposed', concern: 'open',
      sources: sources.map(sourceId => {
        const row = byId.get(sourceId);
        return located(row)
          ? { id: sourceId, locator: row.locator, kind: row.kind, observation: row.observation }
          : { id: sourceId, status: 'unverified' };
      }),
    })),
    cells: tableCells.map(({ testId, column, example }) => ({ testId, column, example, status: 'unobserved' })),
  };
}

function groupRows(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  return groups;
}

export function reconcileAwards(awardRows, links) {
  const grouped = groupRows(awardRows, row => row.awardId);
  const awards = Array.from(grouped, ([awardId, rows]) => ({ awardId, locators: rows.map(row => row.locator) }));
  const accepted = [];
  const unresolved = [];
  for (const row of links) {
    const doi = row.doi.trim().toLowerCase().replace(/^https?:\/\/doi\.org\//, '');
    if (row.status !== 'confirmed' || !row.locator?.trim() || !grouped.has(row.awardId) || !/^10\.\d{4,9}\/\S+$/.test(doi)) {
      unresolved.push(row);
    } else {
      accepted.push({ ...row, doi });
    }
  }
  const publications = Array.from(groupRows(accepted, row => row.doi), ([doi, rows]) => ({
    doi,
    edges: Array.from(groupRows(rows, row => row.awardId), ([awardId, evidence]) => ({
      awardId, locators: evidence.map(row => row.locator),
    })),
  }));
  return { awardCount: awards.length, confirmedPublicationCount: publications.length, awards, publications, unresolved };
}

// One-step exercise: extrapolate mean annual change; benchmark against persistence.
export function backtestAwardTrend({ revision, topic, startYear, coverage, awardRows }) {
  if (!Number.isInteger(startYear)) throw new Error('Expected an integer start year');
  const coverageByYear = groupRows(coverage, row => row.year);
  const byYear = groupRows(awardRows.filter(row => row.topic === topic), row => row.year);
  const series = Array.from({ length: 5 }, (_, i) => {
    const year = startYear + i;
    const receipts = coverageByYear.get(year) ?? [];
    const complete = receipts.length === 1 && receipts[0].complete === true && Boolean(receipts[0].locator?.trim());
    const awards = byYear.get(year) ?? [];
    return {
      year, count: complete ? new Set(awards.map(row => row.awardId)).size : null,
      coverageLocators: receipts.map(row => row.locator), awardLocators: awards.map(row => row.locator),
    };
  });
  const holdoutYear = series.at(-1).year;
  const gaps = series.filter(row => row.count === null).map(row => row.year);
  if (gaps.length) return { revision, topic, series, holdoutYear, gaps, backtest: null };
  const training = series.slice(0, -1);
  const actual = series.at(-1).count;
  const naive = training.at(-1).count;
  const forecast = Math.max(0, naive + (naive - training[0].count) / (training.length - 1));
  return {
    revision, topic, series, holdoutYear, gaps,
    backtest: {
      trainingYears: training.map(row => row.year), forecast, naive, actual,
      forecastAbsoluteError: Math.abs(forecast - actual), naiveAbsoluteError: Math.abs(naive - actual),
    },
  };
}
