// Decision rules for already-coded, fictional appraisal records. No I/O or source verification.

export function prioritize(claim, rows) {
  const worklist = rows.filter(row => row.claim === claim).map(row => {
    const tier = row.eligibility !== 'include' || row.access !== 'available' ? null
      : row.direct && row.role === 'replication' && row.validation === 'verified-independent' ? 1
      : row.direct ? 2 : 3;
    return {
      ...row, tier,
      priority: row.access !== 'available' ? 'uncertain'
        : tier === null ? 'not-ranked' : ['high', 'medium', 'low'][tier - 1],
    };
  });
  const ranked = worklist.filter(row => row.tier !== null).sort((a, b) =>
    a.tier - b.tier || b.reproducibility - a.reproducibility || b.novelty - a.novelty);
  return { worklist, ranked: ranked.map(row => row.id) };
}

export function scoreRubric(drafts, track, weights, requiredGates) {
  const keys = Object.keys(weights);
  if (!keys.length || keys.some(key => !Number.isFinite(weights[key]) || weights[key] <= 0)) {
    throw new TypeError('Expected positive declared weights');
  }
  if (!requiredGates.length) throw new TypeError('Declare required gates');
  const records = drafts.map(draft => {
    const feedback = [];
    const blockedBy = requiredGates.filter(gate => draft.gates[gate]?.state !== 'pass'
      || !draft.gates[gate]?.locator);
    for (const gate of blockedBy) feedback.push({ kind: 'gate', key: gate });
    const reviewers = draft.reviewers.map(({ id, ratings }) => {
      let points = 0;
      let applicable = 0;
      let rated = 0;
      const rows = Object.fromEntries(keys.map(key => {
        const entry = ratings[key];
        if (entry?.state === 'na' && entry.reason && entry.locator) return [key, entry];
        const weight = weights[key];
        applicable += weight;
        if (entry?.state !== 'rated') return [key, { ...entry, state: 'unknown' }];
        if (![0, 1, 2].includes(entry.score) || !entry.locator) {
          throw new TypeError('Ratings require a rubric anchor and locator');
        }
        rated += weight;
        points += weight * entry.score;
        return [key, entry];
      }));
      return { id, rows, applicable, rated, score: rated ? points / rated : null };
    });
    const disagreement = [];
    for (const key of keys) {
      const values = reviewers.map(reviewer => reviewer.rows[key]);
      const scores = values.filter(entry => entry.state === 'rated').map(entry => entry.score);
      if (values.some(entry => entry.state === 'unknown')) feedback.push({ kind: 'missing', key });
      if (scores.length > 1 && Math.min(...scores) !== Math.max(...scores)) {
        disagreement.push({ key, min: Math.min(...scores), max: Math.max(...scores) });
        feedback.push({ kind: 'disagreement', key });
      }
      if (scores.includes(0)) feedback.push({ kind: 'weak', key });
    }
    const feedbackOrder = ['gate', 'missing', 'disagreement', 'weak'];
    feedback.sort((a, b) => feedbackOrder.indexOf(a.kind) - feedbackOrder.indexOf(b.kind));
    const complete = reviewers.length > 0 && reviewers.every(row => row.rated > 0 && row.rated === row.applicable);
    const score = complete ? reviewers.reduce((sum, row) => sum + row.score, 0) / reviewers.length : null;
    const disposition = draft.track !== track ? 'other-track' : blockedBy.length ? 'gate-blocked'
      : !complete ? 'incomplete' : 'rankable';
    return { ...draft, reviewers, score, disposition, blockedBy, disagreement, feedback };
  });
  return { records, ranked: records.filter(row => row.disposition === 'rankable')
    .sort((a, b) => b.score - a.score).map(row => row.id) };
}

export function classifyMethods(methods) {
  const { assignment, interviews } = methods;
  const randomized = assignment.kind === 'random' && !!assignment.locator;
  const routine = assignment.kind === 'routine' && !!assignment.locator;
  const primary = randomized ? 'randomized' : routine ? 'observational' : 'unresolved';
  const secondary = interviews?.coded && interviews.locator ? 'qualitative' : null;
  const open = !assignment.locator || primary === 'unresolved' || !assignment.detailsReported;
  return {
    primary, secondary, confidence: open ? 'provisional' : 'supported-by-coded-methods',
    rubrics: [primary === 'unresolved' ? null : `${primary}-methods`, secondary && 'qualitative-methods'].filter(Boolean),
    locators: [assignment.locator, secondary && interviews.locator].filter(Boolean),
    rejected: routine ? [{ design: 'randomized', reason: 'Routine allocation; no randomized assignment documented.' }] : [],
    review: open ? 'Confirm the allocation procedure from the assignment protocol.' : null,
  };
}

export function compareProfiles(tools, targetPopulation) {
  const located = (row, need) => row?.locator ? row : { judgment: 'unknown', locator: null, need };
  const profiles = tools.map(tool => ({
    id: tool.id,
    bias: {
      selection: located(tool.selection, 'Locate selection methods.'),
      index: located(tool.index, 'Locate index methods and blinding.'),
      reference: located(tool.reference, 'Locate reference procedures.'),
      flowTiming: located(tool.flowTiming, 'Locate verification flow and timing.'),
    },
    applicability: {
      selection: !tool.populationLocator || !tool.population || !targetPopulation
        ? { finding: 'unknown', locator: tool.populationLocator ?? null, need: 'Locate the sampled and target populations.' }
        : { finding: tool.population === targetPopulation ? 'matches' : 'mismatch', locator: tool.populationLocator },
      index: located(tool.indexApplicability, 'Locate the index scope.'),
      reference: located(tool.referenceApplicability, 'Locate the reference scope.'),
    },
  }));
  const comparisons = [];
  for (let i = 0; i < tools.length; i++) {
    for (const b of tools.slice(i + 1)) {
      const a = tools[i];
      const known = a.verification.method && a.verification.locator && b.verification.method && b.verification.locator;
      if (!known || a.verification.method !== b.verification.method) comparisons.push({
        tools: [a.id, b.id], domain: 'verification', finding: known ? 'unequal' : 'unknown',
        locators: [a.verification.locator, b.verification.locator].filter(Boolean),
        rationale: known ? 'Different checks limit direct head-to-head interpretation.' : 'Obtain both verification passages.',
      });
    }
  }
  return { profiles, comparisons };
}

export function reliabilityRegister(rows) {
  return rows.map(row => {
    const limits = row.limits.map(limit => ({
      ...limit, direction: limit.locator && limit.directionLocator && ['up', 'down'].includes(limit.direction)
        ? limit.direction : 'unknown',
    }));
    const bias = limits.filter(limit => limit.kind === 'observed-bias' && limit.locator);
    const unclear = limits.filter(limit => limit.kind === 'missing-reporting' || !limit.locator);
    return { ...row, limits, disposition: bias.length ? 'observed-bias' : unclear.length ? 'unclear-methods' : 'no-listed-limitation',
      confidenceRationale: bias.length ? `Material concerns: ${bias.map(limit => limit.domain).join(', ')}; rerun status does not clear them.`
        : unclear.length ? `Insufficient reporting: ${unclear.map(limit => limit.domain).join(', ')}.` : 'No listed limitation; not a finding of validity.' };
  });
}

export function cohortMeasures({ incident, prevalence, followUpComplete, eligibleAtStart, crude, plannedStrata }) {
  return {
    incidence: { ...incident, value: 100 * incident.events / incident.participantYears, unit: 'events per 100 participant-years' },
    prevalence: { ...prevalence, value: 100 * prevalence.cases / prevalence.examined, unit: '% examined at snapshot' },
    cumulativeRisk: followUpComplete && eligibleAtStart > 0
      ? { state: 'reported', value: incident.events / eligibleAtStart } : { state: 'withheld', reason: 'Need complete follow-up and a baseline at-risk count.' },
    estimates: [{ ...crude, kind: 'crude' }, ...plannedStrata.map(row => ({ ...row, kind: 'prespecified-stratum' }))],
  };
}

export function applicabilityDossier({ target, usualPractice, frequency, trial, precedent }) {
  const known = target.population && target.locator && trial.population && trial.locator;
  const hasPrecedent = precedent.locator && precedent.scope === target.population;
  return {
    records: { target, usualPractice, frequency, trial, precedent },
    trialApplicability: !known ? 'unknown' : target.population === trial.population ? 'matches' : 'mismatch',
    precedentStatus: hasPrecedent ? 'located-for-review' : 'missing-scope-matched-precedent',
    approval: 'not-assessed',
    next: hasPrecedent ? 'Review scope, date and decision text.' : 'Request a dated scope-matched oversight determination.',
  };
}

export function maturityMatrix(records) {
  return records.map(row => ({ ...row,
    stage: !row.locator ? 'unknown' : row.independentReplication ? 'independent-replication'
      : row.internalValidation ? 'internal-validation' : 'discovery',
    establishedUse: row.establishedUseEvidence?.locator && row.establishedUseEvidence?.review === 'sufficient'
      ? 'supported-by-coded-review' : 'withheld',
  }));
}

export function journalClub({ context, methods, figure, limitation }) {
  return {
    sections: [['context', 3], ['methods', 5], ['figure', 5], ['discussion', 5], ['synthesis', 2]],
    context, methods, walkthrough: {
      axes: figure.axes, comparison: figure.comparison, locator: figure.locator,
      point: figure.point?.readable && figure.point.locator ? figure.point
        : { state: 'open', need: 'Readable revised plot or exact source table cell.' },
    },
    prompts: [
      { question: `How does ${limitation.issue} affect the comparison?`, locator: limitation.locator },
      { question: `What additional check would resolve ${limitation.issue}?`, locator: limitation.locator },
    ],
  };
}
