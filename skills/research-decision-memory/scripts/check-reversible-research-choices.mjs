// Pure helpers for the synthetic research-decision examples; no I/O or authority.
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

export function buildBrief({ change, options, evidence, inputs, questions, recommendation, nextChoice }) {
  const results = evidence.map(entry => {
    if (entry.status === 'not-measured') return { ...entry };
    const input = Object.hasOwn(inputs, entry.inputId) ? inputs[entry.inputId] : undefined;
    if (!input?.revision || !input.comparison?.length || !input.candidate?.length ||
        ![...input.comparison, ...input.candidate].every(Number.isFinite)) {
      throw new Error(`Missing numeric inputs for ${entry.id}`);
    }
    return {
      ...entry,
      inputRevision: input.revision,
      minutesSavedPerBatch: mean(input.comparison) - mean(input.candidate),
    };
  });
  const byId = new Map(results.map(entry => [entry.id, entry]));
  const resolve = id => {
    if (!byId.has(id)) throw new Error(`Unknown evidence: ${id}`);
    return byId.get(id);
  };
  return {
    change,
    options: options.map(({ evidenceIds, ...option }) => ({ ...option, evidence: evidenceIds.map(resolve) })),
    evidence: results,
    questions: questions.filter(question => question.recordedAnswer == null).map(question => question.text),
    recommendation,
    nextChoice,
    approval: 'pending',
    approvedDecision: null,
  };
}

export function reviewPilot({ options, choiceDate, prior, forecast, verification, rule, observation }) {
  const record = {
    options, choiceDate, prior, forecast, verification, rule,
    review: null, reversalProposal: null, supersedes: null, approval: 'pending',
  };
  if (!Number.isFinite(observation?.hoursSavedPerWeek) || !verification?.date ||
      observation.date !== verification.date || !verification.expectedRevision ||
      observation.revision !== verification.expectedRevision || !verification.owner || !verification.action) {
    return { ...record, status: 'awaiting-verification' };
  }
  if (!Number.isFinite(forecast?.hoursSavedPerWeek) || !Number.isFinite(rule?.minimumShortfallHoursPerWeek) || !rule.proposal) {
    return { ...record, status: 'incomplete-pilot-plan' };
  }
  if (rule.beforeIrreversibleCollectionOn &&
      !(rule.recordedOn < observation.date && observation.date <= choiceDate && choiceDate < rule.beforeIrreversibleCollectionOn)) {
    return { ...record, status: 'pre-collection-review-not-confirmed' };
  }
  const shortfall = forecast.hoursSavedPerWeek - observation.hoursSavedPerWeek;
  return {
    ...record,
    status: 'reviewed-synthetic-observation',
    review: { ...observation, shortfallHoursPerWeek: shortfall },
    reversalProposal: shortfall >= rule.minimumShortfallHoursPerWeek ? rule.proposal : null,
  };
}
