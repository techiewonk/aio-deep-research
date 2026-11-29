// Pure replay helpers for the bounded synthetic worksheet; no I/O or approval decisions.
export function boundaryWorksheet(fixture) {
  const { scope, notes, records, roles, work, boundaryOptions, components, positions } = fixture;
  function cite(id) {
    if (!Object.hasOwn(notes, id)) throw new Error(`Unresolved synthetic evidence: ${id}`);
    return { id, text: notes[id] };
  }

  const inventory = records.map(({ id, entity, relation, access }) => ({
    id,
    status: entity !== scope.entity || relation !== scope.relation
      ? 'excluded'
      : access === 'available' ? 'eligible-accessible' : 'eligible-inaccessible',
  }));
  const eligibleAccessible = new Set(inventory.filter(row => row.status === 'eligible-accessible').map(row => row.id));
  const options = boundaryOptions.map(option => {
    const included = components.filter(component => option.includes.includes(component.id));
    const inside = new Set(included.map(component => component.role));
    const transferred = work.filter(row => !inside.has(row.role) && row.proposed > row.before).map(row => {
      const { needs, salience, evidence } = roles.find(role => role.id === row.role);
      return { ...row, added: row.proposed - row.before, needs, salience,
        workEvidence: cite(row.evidence), needsEvidence: cite(evidence) };
    });
    const overCapacity = roles.filter(role => inside.has(role.id) &&
      work.filter(row => row.role === role.id).reduce((total, row) => total + row.proposed, 0) > role.allocation
    ).map(role => role.id);
    const observations = records.filter(row => eligibleAccessible.has(row.id)).flatMap(row => {
      const start = row.clocks?.[option.from];
      const end = row.clocks?.[option.to];
      return Number.isFinite(start) && Number.isFinite(end) && end >= start
        ? [{ id: row.id, seconds: end - start }] : [];
    });
    return { ...option, decision: fixture.decision, questionFamily: fixture.questionFamily,
      mechanisms: included.map(component => component.mechanism), transferred, overCapacity,
      feasibility: overCapacity.length ? 'not feasible at recorded allocation'
        : transferred.length ? 'within boundary allocation; conditional on external handoff'
          : 'within boundary allocation',
      observations,
      inference: { unit: option.unit, observedOnly: observations.map(row => row.id),
        componentEvidenceCanSupportSystemInference: false },
    };
  });
  const disputes = components.filter(component => component.optional).flatMap(component => {
    const stances = positions.filter(position => position.component === component.id);
    return stances.some(row => row.include) && stances.some(row => !row.include)
      ? [{ component: component.id, upstreamOf: component.upstreamOf,
        positions: stances.map(row => ({ ...row, citation: cite(row.evidence) })) }]
      : [];
  });
  return { scope, inventory, options, disputes };
}

export function goalCoverage(goal) {
  const { id, dimensions, allOf, choice, leaves, resources, precedence } = goal;
  const required = allOf.filter(member => member !== choice.id);
  const active = new Set([...required, ...choice.anyOf]);
  const byId = new Map(leaves.map(leaf => [leaf.id, leaf]));
  if (byId.size !== leaves.length || !allOf.includes(choice.id) || !choice.anyOf.length ||
      ![...active].every(member => byId.get(member)?.parent === id)) {
    throw new Error('Invalid synthetic goal membership');
  }
  for (const { before, after, why } of precedence) {
    if (!active.has(before) || !active.has(after) || !why.trim()) throw new Error('Invalid precedence edge');
  }
  const answerOrder = [];
  const remaining = new Set(active);
  while (remaining.size) {
    const next = [...remaining].find(member => !precedence.some(edge => edge.after === member && remaining.has(edge.before)));
    if (!next) throw new Error('Cyclic precedence');
    remaining.delete(next);
    answerOrder.push(next);
  }
  const signatures = new Map();
  const redundant = [];
  // Required/alternative members come first so a spare duplicate cannot become canonical.
  for (const leaf of [...answerOrder.map(member => byId.get(member)), ...leaves.filter(leaf => !active.has(leaf.id))]) {
    if (leaf.parent !== id) continue;
    const key = JSON.stringify([leaf.dimension, leaf.kind, leaf.unit, leaf.outcome, leaf.method]);
    if (signatures.has(key)) redundant.push({ id: leaf.id, duplicates: signatures.get(key) });
    else signatures.set(key, leaf.id);
  }
  const missing = dimensions.filter(dimension => !answerOrder.some(member => byId.get(member).dimension === dimension));
  const provisional = answerOrder.flatMap(member => {
    const unresolved = (byId.get(member).requires ?? []).filter(resource => resources[resource] !== 'confirmed');
    return unresolved.length ? [{ id: member, unresolved }] : [];
  });
  const edges = [
    ...allOf.map(member => ({ from: id, to: member, kind: 'AND' })),
    ...choice.anyOf.map(member => ({ from: choice.id, to: member, kind: 'OR' })),
  ];
  return { edges, precedence, answerOrder, redundant, missing, provisional,
    coverageReview: missing.length || redundant.length ? 'revise' : 'mapped',
    // Structural requirement only. Does not establish completion, feasibility or design validity.
    satisfiesMembership(selected) {
      const set = new Set(selected);
      return required.every(member => set.has(member)) && choice.anyOf.some(member => set.has(member));
    },
  };
}
