// Bounded synthetic fixtures, not a psychometric, causal, or operational decision engine.
function retentionFixture() {
  return {
    construct: 'synthetic card retention',
    facets: {
      retention: 'Record is present after reload; link reachability is not required.',
      persistence: 'Record is still stored after reload; link reachability is not required.',
      recovery: 'Record is reachable via its backup path when the primary path is absent.',
    },
    items: [
      { id: 'stored', facet: 'retention', reverse: false },
      { id: 'lost', facet: 'persistence', reverse: true },
      { id: 'backup', facet: 'recovery', reverse: false },
      { id: 'color', facet: null, reverse: false },
    ],
    // Axis memberships are separately coded from the ordinal item responses.
    rows: [
      { id: 'routine', axes: ['retention', 'persistence'], answers: { stored: 3, lost: 1, backup: 1, color: 2 } },
      { id: 'backup-only', axes: ['recovery'], answers: { stored: 1, backup: 3, color: 2 } },
      { id: 'both', axes: ['retention', 'persistence', 'recovery'], answers: { stored: 3, lost: 1, backup: 3 } },
    ],
    rareDecision: { caseId: 'backup-only', requiredAxis: 'recovery', competingCaseId: 'routine' },
  };
}

export function reviewRetention({ retention, persistence, recovery }) {
  const { construct, facets, items, rows, rareDecision } = retentionFixture();
  const axes = Object.keys(facets);
  const destinations = { retention, persistence, recovery };
  if (Object.values(destinations).some(axis => axis !== null && !axes.includes(axis))) {
    throw new RangeError('Unknown fixture axis');
  }
  const pairwise = axes.flatMap((left, i) => axes.slice(i + 1).map(right => {
    const both = [], leftOnly = [], rightOnly = [];
    for (const row of rows) {
      const a = row.axes.includes(left), b = row.axes.includes(right);
      if (a && b) both.push(row.id);
      else if (a) leftOnly.push(row.id);
      else if (b) rightOnly.push(row.id);
    }
    return { left, right, both, leftOnly, rightOnly, redundantInFixture: both.length > 0 && !leftOnly.length && !rightOnly.length };
  }));
  const assignments = rows.map(({ id, axes: before }) => ({
    id, before, after: [...new Set(before.map(axis => destinations[axis]).filter(axis => axis !== null))],
  }));
  const rare = assignments.find(row => row.id === rareDecision.caseId);
  const routine = assignments.find(row => row.id === rareDecision.competingCaseId);
  const rareDestination = destinations[rareDecision.requiredAxis];
  const rareRetained = rareDestination !== null && rare.after.includes(rareDestination) && !routine.after.includes(rareDestination);
  // Scope: only allow discarding a distinction if the observed pair has identical memberships.
  const redundant = (a, b) => pairwise.some(pair => pair.redundantInFixture &&
    ((pair.left === a && pair.right === b) || (pair.left === b && pair.right === a)));
  const supportedMapping = axes.every(axis => {
    const destination = destinations[axis];
    return destination !== null && destinations[destination] === destination &&
      (destination === axis || redundant(axis, destination));
  });
  const orphanIndicators = items.filter(item => item.facet === null).map(item => item.id);
  const scores = rows.map(({ id, answers }) => {
    const scored = items.filter(item => item.facet !== null).map(({ id, facet, reverse }) => {
      const raw = answers[id] ?? null;
      return { id, facet, raw, keyed: raw === null ? null : reverse ? 4 - raw : raw };
    });
    return { id, scored, missing: scored.filter(item => item.raw === null).map(item => item.id) };
  });
  return {
    construct, facets, items, scores, orphanIndicators, pairwise, assignments, rareDecision,
    merge: { permitted: rareRetained && supportedMapping, rareRetained, supportedMapping },
    scoringRule: 'Ordinal 1–3; reverse via 4 − raw; missing stays null; orphan items are not scored.',
    proxyLimit: 'Stored and lost describe the same reload check, not recovery via backup; color measures neither.',
    confoundCheck: 'Primary-path availability could mix retention and recovery; review cases separately by path availability.',
    validityCheck: 'Check definitions against backup-only and routine cases; real construct validity remains open.',
    aggregate: { permitted: false, reasons: [
      ...(scores.some(row => row.missing.length) ? ['missing applicable item'] : []),
      'no supported common scale across retention and recovery',
    ] },
  };
}

export function reviewRelationship(exposureHour) {
  const outcomeHour = 8;
  if (!Number.isInteger(exposureHour) || exposureHour < 0 || exposureHour > 24) {
    throw new RangeError('Use a whole fixture hour from 0 to 24');
  }
  return {
    exposure: { name: 'card-review time', unit: 'minutes', hour: exposureHour },
    outcome: { name: 'retained cards', unit: 'cards', hour: outcomeHour },
    clockUnit: 'hours since fixture start',
    model: 'retainedCards ~ reviewMinutes + queueType + reviewMinutes:queueType',
    moderator: { name: 'queue type', levels: ['standard', 'alternate'] },
    temporalOrder: exposureHour < outcomeHour ? 'exposure precedes outcome' : 'precedence not established',
    causalAssumptions: { exchangeability: 'not assessed', consistency: 'not assessed', positivity: 'not assessed' },
    causalConclusion: null,
  };
}

export function estimateCardStripArea(length, unit) {
  const assumptions = ['Rectangular strip', 'Fixed width of 0.5 m', 'No gaps or overlap'];
  const applicability = 'Length from 0 to 10 m inclusive';
  const notApplicable = reason => ({ status: 'not applicable', reason, estimate: null, applicability });
  if (unit !== 'm' && unit !== 'cm') return notApplicable('Length unit must be m or cm');
  if (!Number.isFinite(length)) return notApplicable('Length must be a finite number');
  const metres = unit === 'cm' ? length / 100 : length;
  if (length < 0 || metres > 10) return notApplicable('Length outside 0–10 m');
  return {
    status: 'estimated', normalizedLength: { value: metres, unit: 'm' },
    estimate: { value: metres * 0.5, unit: 'm²' }, assumptions, applicability,
  };
}

function assessmentTable() {
  return [
    { comparison: 'below', category: 'fewer than two checks', proposedAction: null, action: 'annotate failed checks', rationale: 'Locate which checks did not pass.' },
    { comparison: 'equal', category: 'exactly two checks', proposedAction: 'exclude card from review', action: 'annotate boundary case', rationale: 'Keep the exact tie visible for fixture review.' },
    { comparison: 'above', category: 'all three checks', proposedAction: 'exclude card from review', action: 'annotate all checks passed', rationale: 'Record that every fixture check passed.' },
  ];
}

export function reviewCardAssessment(checks, policy) {
  const cutoff = 2;
  const cutoffRationale = 'Two of three checks is a fixture-only boundary for testing the exact tie; no validation for consequential routing.';
  const actionTable = assessmentTable();
  const common = { policy, cutoff, cutoffRationale, actionTable };
  if (policy !== 'proposed-routing' && policy !== 'fixture-annotations') {
    throw new RangeError('Use one of the two fixture policies');
  }
  const complete = Array.isArray(checks) && checks.length === 3 &&
    [0, 1, 2].every(i => typeof checks[i] === 'boolean');
  if (!complete) {
    return { ...common, score: null, comparison: null, category: null, proposedAction: null, action: null, reason: 'incomplete or invalid checks' };
  }
  const score = checks.filter(Boolean).length;
  const comparison = score < cutoff ? 'below' : score === cutoff ? 'equal' : 'above';
  const row = actionTable.find(entry => entry.comparison === comparison);
  if (policy === 'proposed-routing') {
    return {
      ...common, score, comparison, category: row.category, proposedAction: row.proposedAction, action: null,
      reason: row.proposedAction === null ? 'no action proposed' : 'unsupported cutoff for consequential action',
    };
  }
  return { ...common, score, comparison, category: row.category, proposedAction: row.action, action: row.action, reason: row.rationale };
}
