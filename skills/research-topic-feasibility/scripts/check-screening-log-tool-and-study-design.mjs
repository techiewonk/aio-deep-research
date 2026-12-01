import { isDeepStrictEqual } from 'node:util';

// Pure transformations of the companion mock-screening record. No I/O or actions.
function toolBrief(review, evidence) {
  const { cap, tools, needs, protocol, observations, complaints, convenienceComments, adoptionClaim } = review;
  const toolIds = new Set(tools.map(tool => tool.id));
  const isComparable = row => row.task === protocol.task && row.protocol === protocol.id && toolIds.has(row.tool);
  const passesTransfer = row => row.retainedReasons === row.expectedReasons && row.expectedReasons === protocol.expectedReasons
    && Number.isFinite(row.seconds) && row.seconds >= 0 && row.seconds <= protocol.maxSeconds;
  const featureComparison = tools.map(({ id, verifiedFeatures, inspection, quote }) => {
    const amount = evidence[quote]?.amount ?? null;
    return { id, verifiedFeatures, inspection, quote, amount, costFit: amount === null ? 'unknown' : amount <= cap ? 'within-cap' : 'over-cap' };
  });
  const needsFit = needs.map(need => {
    const rows = observations.filter(row => row.task === need.task && toolIds.has(row.tool)
      && (need.task === protocol.task ? isComparable(row) : typeof row.passed === 'boolean'));
    const outcomes = rows.map(row => ({ id: row.id, tool: row.tool, protocol: row.protocol ?? null,
      passed: need.task === protocol.task ? passesTransfer(row) : row.passed }));
    const testedTools = new Set(outcomes.map(row => row.tool));
    const status = outcomes.some(row => row.passed) ? 'met-in-observed-task'
      : testedTools.size === toolIds.size && testedTools.size > 0 ? 'unmet' : 'unknown';
    return { ...need, status, outcomes };
  });
  const comparable = observations.filter(isComparable);
  const taskCompared = toolIds.size > 1 && new Set(comparable.map(row => row.tool)).size === toolIds.size;
  const complaintCoverage = needs.map(({ id }) => ({ need: id, tools: tools.map(tool => ({
    tool: tool.id, observations: complaints.filter(row => row.tool === tool.id && row.need === id).map(row => row.id),
  })) }));
  const allHaveComplaintEvidence = complaintCoverage.some(row => toolIds.size > 1 && row.tools.every(tool => tool.observations.length > 0));
  return {
    cap, featureComparison, needsFit, complaintCoverage,
    unmetNeedComparison: allHaveComplaintEvidence ? 'review-required' : 'withheld',
    positioningClaim: 'withheld',
    comparableTasks: taskCompared ? { protocol: protocol.id, observations: comparable.map(row => row.id) } : null,
    provisionalSpec: { ...protocol, status: 'provisional', basedOn: needsFit.filter(need => need.task === protocol.task)
      .flatMap(need => [need.interview, ...need.outcomes.map(row => row.id)]) },
    behavioralTest: { status: 'required-not-run', conditions: protocol, measure: 'retention of every required field and elapsed seconds without retyping' },
    pilotReadiness: 'not-ready',
    interestSignals: convenienceComments.map(comment => comment.id),
    purchasingIntent: 'unestablished', prevalence: 'unestablished',
    adoption: { source: adoptionClaim.source, status: 'unverified' },
  };
}

function scenarioMatrix({ drivers }, evidence) {
  function assess(id, axis, { rating, evidence: ref }) {
    const source = ref && evidence[ref];
    return ['high', 'low'].includes(rating) && source?.driver === id && source.axis === axis && source.rating === rating
      ? { rating, evidence: ref, basis: source.basis } : { rating: 'unknown', evidence: null };
  }
  return drivers.map(driver => ({ id: driver.id, impact: assess(driver.id, 'impact', driver.impact),
    uncertainty: assess(driver.id, 'uncertainty', driver.uncertainty) }));
}

function shortlist({ proposals, searchRefinement: refinement, checks }, evidence) {
  const versions = new Map();
  const latest = new Map();
  for (const { source, ...proposal } of proposals) {
    const key = JSON.stringify([proposal.idea, proposal.version]);
    if (versions.has(key)) {
      const merged = versions.get(key);
      if (!isDeepStrictEqual(merged.proposal, proposal)) {
        throw new Error('Conflicting proposals for the same idea and version');
      }
      merged.sources.add(source);
    } else {
      versions.set(key, { proposal, sources: new Set([source]) });
    }
    latest.set(proposal.idea, Math.max(proposal.version, latest.get(proposal.idea) ?? 0));
  }
  return Array.from(versions.values(), ({ proposal, sources }) => {
    const { idea, version, population, design, dependency } = proposal;
    const current = version === latest.get(idea);
    const check = checks.find(row => row.idea === idea && row.version === version && row.dependency === dependency);
    const trial = check && evidence[check.evidence];
    const matched = trial?.idea === idea && trial.version === version && trial.dependency === dependency
      && Number.isFinite(trial.value) && Number.isFinite(check.threshold);
    const blockers = [];
    if (!check?.owner) blockers.push('dependency-owner-missing');
    if (!matched) blockers.push('dependency-unchecked');
    else if (trial.value < check.threshold) blockers.push('dependency-test-failed');
    const search = refinement.idea === idea && [refinement.from, refinement.to].includes(version) ? refinement : null;
    return {
      ...proposal, sources: [...sources], search,
      experiment: design === 'paired tool crossover'
        ? `Have ${population} each screen the same synthetic items in both tools with counterbalanced order; measure agreement.`
        : `Blind the audit lead to the original decisions and verify field completeness on ${population}.`,
      dependencyCheck: { owner: check?.owner ?? null, evidence: matched ? check.evidence : null,
        metric: matched ? trial.metric : null, value: matched ? trial.value : null, threshold: check?.threshold ?? null },
      blockers,
      ready: current && blockers.length === 0,
      decision: !current ? 'superseded' : blockers.includes('dependency-test-failed') ? 'stop-current-design'
        : blockers.length ? 'not-ready' : 'proceed-to-proposed-pilot',
    };
  });
}

export function checkBundle({ revision, toolReview, scenarioReview, shortlistReview, evidence }) {
  return { revision, toolBrief: toolBrief(toolReview, evidence), scenarioMatrix: scenarioMatrix(scenarioReview, evidence),
    shortlist: shortlist(shortlistReview, evidence) };
}
