// Offline helpers for the fictional worked examples; not a general call validator.
export function reviewDraft({ prior, call, draft, review }) {
  const oldRoles = new Map(prior.roles.map(role => [role.type, role]));
  const roles = draft.roles.flatMap(role => {
    const before = oldRoles.get(role.type);
    const after = call.roles.find(rule => rule.type === role.type);
    if (before?.allowed !== true || after?.allowed !== false) return [];
    return [{ role: role.id, status: 'reopen', costs: draft.costs.filter(cost => cost.role === role.id).map(cost => cost.id),
      before: `${prior.pin}#${before.clause}`, after: `${call.pin}#${after.clause}` }];
  });
  const costs = draft.costs.flatMap(cost => {
    const rule = call.expenses.find(rule => rule.kind === cost.kind);
    return rule?.allowed === false ? [{ cost: cost.id, code: 'ineligible-in-fixture', source: `${call.pin}#${rule.clause}` }] : [];
  });
  const sections = call.sections.filter(section => !draft.sections.includes(section.id))
    .map(section => ({ missing: section.id, source: `${call.pin}#${section.clause}` }));
  const criteria = call.criteria.map(criterion => ({
    id: criterion.id,
    source: `${call.pin}#${criterion.clause}`,
    evidence: draft.evidence.filter(item => item.criterion === criterion.id && item.revision === draft.pin &&
      item.refs.length > 0 && item.refs.every(ref => draft.aims.includes(ref) || draft.costs.some(cost => cost.id === ref)))
      .map(item => item.id),
  }));
  const comments = review.comments.map(comment => {
    const response = draft.responses.find(response => response.comment === comment.id);
    const criterion = criteria.find(criterion => criterion.id === comment.criterion);
    const supported = response?.evidence.some(id => criterion?.evidence.includes(id));
    return { id: comment.id, source: `${review.pin}#${comment.id}`, criterion: comment.criterion,
      status: !response ? 'unaddressed' : supported ? 'supported-in-fixture' : 'unsupported-claim' };
  });
  return { draft: draft.pin, status: draft.status, roles, costs, sections, criteria, comments };
}

export function traceJustification(packet, { cost, claim, criterion }) {
  const { draft } = packet;
  const line = draft.costs.find(row => row.id === cost);
  const method = draft.methods.find(row => row.id === line?.method);
  const scored = reviewDraft(packet).criteria.find(row => row.id === criterion);
  return {
    revision: draft.pin,
    trace: method && draft.aims.includes(method.aim) ? [line.id, method.id, method.aim] : null,
    claim, source: scored.source,
    status: scored.evidence.includes(claim) ? 'linked-in-fixture' : 'unsupported-claim',
  };
}

export function proposalFunnel({ ideas, priorWork }) {
  return ideas.map(({ id, question, contrary, dependencies }) => {
    if (contrary) {
      const source = priorWork.find(row => row.pin === contrary);
      if (!source) throw new Error(`Missing contrary prior work for ${id}`);
      return { id, question, status: 'rejected', contrary: source };
    }
    const open = ['data', 'identification'].map(kind => {
      if (!dependencies?.[kind]) throw new Error(`Missing ${kind} dependency for ${id}`);
      return { kind, check: dependencies[kind], status: 'open' };
    });
    return { id, question, status: 'provisional', open };
  });
}

export function reconcileAwards(exports) {
  const coverage = [];
  const awards = new Map();
  for (const { pin, exported, scope, rows } of exports) {
    coverage.push({ pin, exported, scope, rows: rows.length });
    for (const { id, period, program, funder, row } of rows) {
      if (awards.has(id)) {
        const previous = awards.get(id);
        if (previous.period !== period || previous.program !== program || previous.funder !== funder) {
          throw new Error(`Conflicting award records for ${id}`);
        }
      } else {
        awards.set(id, { id, period, program, funder, sources: [] });
      }
      awards.get(id).sources.push(`${pin}#${row}`);
    }
  }
  const distinct = [...awards.values()];
  const known = distinct.filter(row => row.program !== null);
  const periods = [...new Set(distinct.map(row => row.period))].sort().map(period => {
    const ids = distinct.filter(row => row.period === period).map(row => row.id);
    return { period, ids, count: ids.length };
  });
  const programs = [...new Set(known.map(row => row.program))].map(program => {
    const ids = known.filter(row => row.program === program).map(row => row.id);
    return { program, ids, count: ids.length, share: ids.length / known.length };
  });
  return { coverage, distinct, periods, programs, programDenominator: known.length,
    unknownProgram: distinct.filter(row => row.program === null) };
}

export function forecastLedger({ cap, months }) {
  let cumulative = 0;
  let firstBreach = null;
  const ledger = months.map(({ month, complete, planned, lines }) => {
    const actual = lines.reduce((sum, row) => sum + row.paid, 0);
    const committedUnpaid = lines.reduce((sum, row) => sum + row.committedUnpaid, 0);
    const uncommittedForecast = lines.reduce((sum, row) => sum + row.uncommittedForecast, 0);
    const forecast = actual + committedUnpaid + uncommittedForecast;
    cumulative += forecast;
    if (cumulative > cap) firstBreach ??= month;
    return { month, complete, lines, actual, committedUnpaid, uncommittedForecast, forecast, cumulative,
      observedVariance: complete ? actual - planned : null,
      comparison: complete ? 'closed-month' : 'incomplete-do-not-compare' };
  });
  return { cap, firstBreach, ledger };
}
