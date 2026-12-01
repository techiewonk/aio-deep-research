// Pure reducers for bounded, synthetic decision-memory handoffs. No I/O or authority.
const text = value => typeof value === 'string' && value.trim() !== '';
const count = value => Number.isSafeInteger(value) && value >= 0;

export function compareMissingValues(rows) {
  if (!Array.isArray(rows) || rows.some(row => !row ||
      !(row.seconds === null || (Number.isFinite(row.seconds) && row.seconds >= 0)))) {
    throw new TypeError('Each cart needs nonnegative measured seconds or explicit null');
  }
  const observed = rows.filter(row => row.seconds !== null);
  const total = observed.reduce((sum, row) => sum + row.seconds, 0);
  if (!Number.isFinite(total)) throw new RangeError('Duration sum overflowed');
  const missing = rows.length - observed.length;
  return {
    estimand: 'mean sorting seconds among measured carts',
    trace: {
      rows: 'R1: retain one input row per sampled cart',
      'rows[].seconds': 'R2: measure duration in seconds; null is unmeasured, not zero',
      meanSeconds: 'R3: average only measured durations; return null if not estimable',
      denominator: 'R4: disclose how many carts contributed to the mean',
      missing: 'R5: disclose excluded or imputed missing measurements',
    },
    observedOnly: { meanSeconds: observed.length ? total / observed.length : null, denominator: observed.length, missing },
    fillZero: { meanSeconds: rows.length ? total / rows.length : null, denominator: rows.length, missing },
    selected: 'observedOnly',
    reason: 'Zero fill includes unmeasured carts in the denominator, outside the measured-cart estimand.',
  };
}

export function decisionPremortem({ trial, commitment, observation }) {
  const valid = (entry, reversibility) => entry?.reversibility === reversibility &&
    ['id', 'assumption', 'failure', 'dissent'].every(key => text(entry[key])) &&
    ['likelihood', 'impact'].every(key => count(entry[key]) && entry[key] >= 1 && entry[key] <= 3);
  if (!valid(trial, 'reversible') || !text(trial.reversal) || !valid(commitment, 'irreversible') ||
      trial.id === commitment.id || trial.failure === commitment.failure) {
    throw new TypeError('Require distinct failure scenarios, dissent and a reversible trial with a reversal path');
  }
  const watch = commitment.watch;
  const hasGate = text(watch?.metric) && count(watch?.atLeast) && text(watch?.reviewOwner) &&
    ['review', 'stop'].includes(watch?.action);
  const hasObservation = hasGate && observation?.metric === watch.metric && count(observation.value);
  const fired = hasObservation && observation.value >= watch.atLeast;
  const commitmentStatus = !hasGate ? 'blocked-missing-trigger' : !hasObservation ? 'blocked-missing-observation' :
    fired ? `${watch.action}-required` : 'proposed-awaiting-decision';
  return {
    trial: { ...trial, status: 'proposed-reversible-trial' },
    commitment: { ...commitment, status: commitmentStatus },
    rankedRisks: [commitment, trial].map(({ id, impact, likelihood }) => ({ id, risk: impact * likelihood, impact }))
      .sort((a, b) => b.risk - a.risk || b.impact - a.impact).map(({ id, risk }) => ({ id, risk })),
    watchFired: hasObservation ? fired : null,
    reviewHandoff: fired ? { action: watch.action, owner: watch.reviewOwner, metric: watch.metric, value: observation.value } : null,
    authorized: false,
  };
}

function compareScreening(baseline, followUp) {
  const valid = row => text(row?.basis) && count(row?.eligible) && row.eligible > 0 &&
    count(row.screened) && row.screened <= row.eligible && count(row.errors) && row.errors <= row.screened;
  if (!valid(baseline) || !valid(followUp)) return { status: 'open-missing-or-invalid-measurement' };
  if (baseline.basis !== followUp.basis || baseline.eligible !== followUp.eligible) {
    return { status: 'rejected-unmatched-denominator' };
  }
  const rates = row => ({ screeningRate: row.screened / row.eligible, errorRate: row.errors / row.eligible });
  return { status: 'comparable', denominator: { basis: baseline.basis, eligible: baseline.eligible },
    baseline: rates(baseline), followUp: rates(followUp) };
}

export function reviewRollout({ teams, baseline, followUp, rollback }) {
  if (!Array.isArray(teams) || teams.length !== 2 || teams[0]?.name === teams[1]?.name ||
      teams.some(team => !team || !['name', 'owner', 'handoff', 'reviewDate'].every(key => text(team[key]))) ||
      !['owner', 'point', 'reviewDate'].every(key => text(rollback?.[key]))) {
    throw new TypeError('Require two named team handoffs and a rollback owner, point and review date');
  }
  return {
    teams: teams.map(({ name, owner, handoff, reviewDate, trainingComplete }) => ({
      name, owner, handoff, reviewDate, phase: trainingComplete === true ? 'proposed' : 'paused-training',
    })),
    comparison: compareScreening(baseline, followUp),
    rollback: { owner: rollback.owner, point: rollback.point, reviewDate: rollback.reviewDate },
    releaseAuthorized: false,
  };
}

export function observeAdoption({ items, handoffRevision, followUpOwner }) {
  if (!text(handoffRevision) || !text(followUpOwner) || !Array.isArray(items) ||
      items.some(item => !text(item?.id)) || new Set(items.map(item => item.id)).size !== items.length) {
    throw new TypeError('Require a handoff revision, follow-up owner and unique item IDs');
  }
  const eligible = items.filter(item => item.permitted === true && item.later === true && item.eligible === true);
  const verified = [];
  const followUps = [];
  for (const item of eligible) {
    const evidence = item.evidence;
    if (evidence?.kind === 'used' && evidence.revision === handoffRevision && text(evidence.ref)) {
      verified.push({ item: item.id, evidence: evidence.ref });
    } else {
      const bypass = evidence?.kind === 'bypassed' && text(evidence.ref);
      followUps.push({ item: item.id, status: 'open', owner: followUpOwner,
        reason: bypass ? 'observed-bypass' : 'unverified-use', evidence: bypass ? evidence.ref : null });
    }
  }
  return { handoffRevision, numerator: verified.length, denominator: eligible.length,
    rate: eligible.length ? verified.length / eligible.length : null, verified, followUps };
}

export function adviseSampling({ plans, crossCritiques, dissent, assumption, nextStep }) {
  const ids = Array.isArray(plans) ? plans.map(plan => plan?.id) : [];
  if (ids.length !== 2 || new Set(ids).size !== 2 || plans.some(plan =>
    !['id', 'dataAvailability', 'precision', 'rationale'].every(key => text(plan?.[key])))) {
    throw new TypeError('Require two distinctly labeled sampling plans with tradeoffs and rationales');
  }
  if (!Array.isArray(crossCritiques) || crossCritiques.length !== 2 || !ids.every(from =>
    crossCritiques.some(row => row?.from === from && row.against === ids.find(id => id !== from) && text(row.rationale)))) {
    throw new TypeError('Require separately labeled reciprocal critiques');
  }
  if (!ids.includes(dissent?.favors) || !text(dissent?.rationale) || !text(assumption?.id) ||
      !text(assumption?.question) || assumption.status !== 'unresolved' || !ids.includes(nextStep?.plan) ||
      !text(nextStep?.check) || nextStep.tests !== assumption.id) {
    throw new TypeError('Require dissent and a proposed feasibility check linked to the unresolved assumption');
  }
  return {
    status: 'advisory-only',
    plans: plans.map(({ id, dataAvailability, precision, rationale }) => ({ id, dataAvailability, precision, rationale })),
    crossCritiques: crossCritiques.map(({ from, against, rationale }) => ({ from, against, rationale })),
    dissent: { favors: dissent.favors, rationale: dissent.rationale },
    assumption: { id: assumption.id, question: assumption.question, status: 'unresolved' },
    nextStep: { plan: nextStep.plan, check: nextStep.check, tests: assumption.id, status: 'proposed' },
    approvalGranted: false,
  };
}
