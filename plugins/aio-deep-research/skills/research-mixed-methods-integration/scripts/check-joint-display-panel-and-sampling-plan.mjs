const filled = value => typeof value === 'string' && value.trim().length > 0;
const step = value => Number.isSafeInteger(value) && value >= 0;
const finite = Number.isFinite;
const direction = value => value === 0 ? 'flat' : value > 0 ? 'up' : 'down';
const validFinding = entry => ['up', 'flat', 'down'].includes(entry?.direction) && filled(entry.finding);
const distinctIds = ids => Array.isArray(ids) && ids.length > 0 && ids.every(filled) && new Set(ids).size === ids.length;

function jointDisplay(pair, quantitative, qualitative) {
  return {
    questionPair: pair,
    quantitative,
    qualitative,
    relationship: quantitative.direction === qualitative.direction ? 'same-direction' : 'discordant',
    limit: 'Compare direction only; measures and units are not interchangeable.',
  };
}

export function reviewPanel({ question, treated, comparison, interview, seededClaim }) {
  if (treated?.adoption !== 2 || comparison?.adoption !== null ||
      ![treated, comparison].every(row => Array.isArray(row.scores) && row.scores.length === 3 && row.scores.every(finite)) ||
      !filled(question) || interview?.question !== question || !validFinding(interview) || !filled(seededClaim)) {
    throw new Error('Expected matching evidence for a three-period panel with an untreated comparator.');
  }
  const [t0, t1, t2] = treated.scores;
  const [c0, c1, c2] = comparison.scores;
  const preGap = (t1 - t0) - (c1 - c0);
  const contrast = (t2 - t1) - (c2 - c1);
  const locators = indices => ['treated', 'comparison'].flatMap(cohort =>
    indices.map(index => `/panel/${cohort}/scores/${index}`));
  return {
    display: jointDisplay([question, question], {
      direction: direction(contrast), contrast, locators: locators([1, 2]),
      pretrend: { gap: preGap, status: preGap === 0 ? 'no-planted-divergence' : 'failed', locators: locators([0, 1]) },
    }, { ...interview, locator: '/panel/interview' }),
    inference: {
      seededClaim, locator: '/panel/seededClaim', decision: 'withhold', claimCeiling: 'descriptive-only',
      blockers: preGap === 0 ? ['identification-not-established'] : ['pre-period-divergence'],
    },
  };
}

export function inspectPlan({ design, priority, questions, pilot, sampling, interviews, integration, fallback }) {
  const rejected = issues => ({ status: 'blocked', issues, display: null });
  const fields = ['id', 'source', 'instrument', 'measure', 'analysis'];
  if (!Array.isArray(questions) || !questions.length) return rejected([{ code: 'questions-missing' }]);
  const gaps = questions.flatMap((question, index) => fields.filter(field => !filled(question?.[field]))
    .map(field => ({ code: `missing-${field}`, question: question?.id ?? null, locator: `/plan/questions/${index}/${field}` })));
  if (gaps.length) return rejected(gaps);
  const questionIds = questions.map(row => row.id);
  if (!distinctIds(questionIds)) return rejected([{ code: 'ambiguous-questions' }]);
  const mapping = questions.map((question, index) => ({ ...question, locator: `/plan/questions/${index}` }));
  const sequential = design === 'explanatory-sequential';
  if (!(sequential && priority === 'quantitative') && !(design === 'concurrent' && priority === 'equal')) {
    return rejected([{ code: 'unsupported-design-priority' }]);
  }
  if (!questionIds.includes(pilot?.question) || !Array.isArray(pilot.results) ||
      !distinctIds(pilot.results.map(row => row?.id)) || !pilot.results.every(row => finite(row.change)) ||
      !validFinding(interviews?.finding) || !questionIds.includes(interviews.finding.question) ||
      ![pilot.readyAt, interviews.startAt, interviews.readyAt, integration?.at].every(step) ||
      interviews.readyAt < interviews.startAt || integration?.kind !== 'compare-strands' ||
      integration.quantitativeQuestion !== pilot.question || integration.qualitativeQuestion !== interviews.finding.question) {
    return rejected([{ code: 'invalid-strand-or-comparison-checkpoint' }]);
  }
  if (integration.at <= Math.max(pilot.readyAt, interviews.readyAt)) return rejected([{ code: 'comparison-before-both-ready' }]);

  const issues = [];
  const selection = { kind: sampling?.kind, selectedAt: sampling?.selectedAt, records: [] };
  if (!step(sampling?.selectedAt) || !distinctIds(sampling?.selected)) return rejected([{ code: 'invalid-sample' }]);
  if (sequential) {
    if (sampling.kind !== 'pilot-discrepancy' || !filled(sampling.ruleId) ||
        !step(sampling.boundAt) || !finite(sampling.minGap) || sampling.minGap <= 0 || !finite(pilot.referenceChange)) {
      return rejected([{ code: 'invalid-discrepancy-rule' }]);
    }
    if (interviews.startAt <= pilot.readyAt) issues.push({ code: 'interviews-before-selection-evidence', locators: ['/plan/interviews/startAt', '/plan/pilot/readyAt'] });
    if (sampling.boundAt >= Math.min(pilot.readyAt, sampling.selectedAt, interviews.startAt)) issues.push({ code: 'rule-not-bound-prospectively' });
    if (sampling.selectedAt < pilot.readyAt || sampling.selectedAt >= interviews.startAt) issues.push({ code: 'selection-not-between-results-and-interviews' });
    const eligible = pilot.results.flatMap((row, index) => {
      const gap = Math.abs(row.change - pilot.referenceChange);
      return gap >= sampling.minGap ? [{ id: row.id, gap, locator: `/plan/pilot/results/${index}` }] : [];
    });
    if (eligible.length !== sampling.selected.length || !eligible.every(row => sampling.selected.includes(row.id))) {
      return rejected([...issues, { code: 'sample-violates-discrepancy-rule' }]);
    }
    if (!issues.length) Object.assign(selection, {
      ruleId: sampling.ruleId, boundAt: sampling.boundAt, minGap: sampling.minGap,
      ruleLocator: '/plan/sampling', evidenceReadyAt: pilot.readyAt, records: eligible,
    });
  } else {
    if (sampling.kind !== 'independent-frame' || !distinctIds(sampling.frame) ||
        sampling.selectedAt >= interviews.startAt || !sampling.selected.every(id => sampling.frame.includes(id))) {
      return rejected([{ code: 'invalid-independent-sample' }]);
    }
    selection.records = sampling.selected.map(id => ({ id, locator: `/plan/sampling/frame/${sampling.frame.indexOf(id)}` }));
  }

  const deviated = issues.length > 0;
  if (deviated && (fallback?.kind !== 'contextual-only' || !step(fallback.at) || fallback.at <= integration.at)) {
    return rejected([...issues, { code: 'no-valid-revised-checkpoint' }]);
  }
  const meanChange = pilot.results.reduce((total, row) => total + row.change, 0) / pilot.results.length;
  return {
    design, priority, mapping, issues,
    status: deviated ? 'contextual-fallback' : 'ready-for-comparison',
    selection: deviated ? null : selection,
    checkpoint: deviated ? {
      kind: 'compare-strands', plannedAt: integration.at, at: fallback.at, treatment: 'contextual-only', pooling: false,
    } : { kind: 'compare-strands', at: integration.at },
    display: jointDisplay([pilot.question, interviews.finding.question],
      { direction: direction(meanChange), meanChange, locator: '/plan/pilot/results' },
      { ...interviews.finding, locator: '/plan/interviews/finding', sampleRole: deviated ? 'contextual-only' : sampling.kind }),
  };
}
