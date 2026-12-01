const hasText = value => typeof value === 'string' && value.trim().length > 0;
const scopeKeys = ['construct', 'population', 'role', 'window', 'unit'];
const anchorKeys = ['id', 'locator', 'revision'];
const pick = (record, keys) => Object.fromEntries(keys.map(key => [key, record[key]]));

function requireRecord(condition, message) {
  if (!condition) throw new TypeError(message);
}

function inspectStrand(record) {
  if (record === null) return null;
  requireRecord([...anchorKeys, ...scopeKeys].every(key => hasText(record?.[key])), 'Incomplete strand scope or anchor');
  return pick(record, [...anchorKeys, ...scopeKeys]);
}

// A design recommendation, not a recruitment action or a substantive inference.
export function planIntegration({ question, objective, survey, interview, unresolvedOutliers = [] }) {
  requireRecord(hasText(question) && ['explain-survey-pattern', 'develop-survey-measure', 'compare-perspectives'].includes(objective),
    'Missing decision question or unsupported objective');
  requireRecord(Array.isArray(unresolvedOutliers) && unresolvedOutliers.every(hasText) &&
    new Set(unresolvedOutliers).size === unresolvedOutliers.length && (!unresolvedOutliers.length || survey !== null),
    'Outlier references must uniquely identify survey records');
  const strands = { survey: inspectStrand(survey), interview: inspectStrand(interview) };
  const both = strands.survey !== null && strands.interview !== null;
  const mismatches = both ? scopeKeys.filter(key => strands.survey[key] !== strands.interview[key]) : [];
  const concurrentInterviews = both && !mismatches.includes('window');
  const directComparisonEligible = both && mismatches.length === 0;
  const alternatives = [
    { order: 'survey-first', priority: 'quantitative', fit: 'explain-survey-pattern',
      rationale: 'An existing survey pattern determines what needs explanation and whom to invite for follow-up.',
      connection: { stage: 'after-survey-analysis', method: 'follow-up-recruitment', uses: 'unresolved survey cases' } },
    { order: 'interview-first', priority: 'qualitative', fit: 'develop-survey-measure',
      rationale: 'Interviews surface concepts that the future questionnaire should measure.',
      connection: { stage: 'after-interview-analysis', method: 'instrument-building', uses: 'interview themes' } },
  ];
  const matched = alternatives.find(alternative => alternative.fit === objective);
  const selected = matched ?? {
    order: 'no-sequential-priority', priority: 'neither', fit: objective,
    connection: { stage: 'interpretation', method: directComparisonEligible ? 'side-by-side-comparison' : 'contextual-juxtaposition',
      uses: 'separately labeled perspectives' },
  };
  const limitations = [
    ...mismatches.map(key => `Unresolved ${key} difference`),
    ...Object.keys(strands).filter(key => strands[key] === null).map(key => `No ${key} record supplied`),
    ...(!concurrentInterviews ? ['No concurrent interview sample shown'] : []),
  ];
  return {
    status: 'proposed-design', question, objective, strands,
    alignment: { mismatches, concurrentInterviews, directComparisonEligible },
    alternatives: alternatives.map(alternative => ({ ...alternative, status: alternative === matched ? 'selected' : 'not selected for this objective' })),
    selected, pooledInference: null, limitations,
    jointDisplay: {
      columns: ['case or proposition', 'survey finding and scope', 'interview finding and scope', 'link basis', 'interpretation and limits'],
      linkage: selected.connection.method,
      surveyFollowUpTargets: selected.order === 'survey-first' ? [...unresolvedOutliers] : [],
      interviewFollowUp: selected.order === 'survey-first' ? 'pending; do not substitute contextual interviews for linked follow-up' : null,
      combineRows: false,
    },
  };
}

function inspectAssessment(record) {
  requireRecord([...anchorKeys, 'definition', 'scope', 'explanation'].every(key => hasText(record?.[key])) &&
    ['supports', 'opposes'].includes(record.stance), 'A supplied assessment needs an anchor, definition, scope, stance, and explanation');
  return pick(record, [...anchorKeys, 'definition', 'scope', 'stance', 'explanation']);
}

// One row per proposition pair; missing or incompatible pairs are never votes.
export function disagreementRegister(propositions) {
  const ids = new Set();
  const entries = propositions.map(({ id, proposition, first, second }) => {
    requireRecord(hasText(id) && !ids.has(id) && hasText(proposition), 'Missing or duplicate proposition row');
    ids.add(id);
    const left = inspectAssessment(first);
    const right = second === null ? null : inspectAssessment(second);
    requireRecord(right === null || left.id !== right.id, 'A pair requires distinct sources');
    const state = right === null ? 'missing-second-source'
      : left.definition !== right.definition ? 'definition-mismatch'
      : left.scope !== right.scope ? 'scope-mismatch'
      : left.stance === right.stance ? 'agreement' : 'substantive-disagreement';
    const comparable = state === 'agreement' || state === 'substantive-disagreement';
    return { id, proposition, first: left, second: right, state, comparable };
  });
  const numerator = entries.filter(row => row.state === 'agreement').length;
  const denominator = entries.filter(row => row.comparable).length;
  return { entries, total: entries.length, numerator, denominator, agreement: denominator ? numerator / denominator : null };
}
