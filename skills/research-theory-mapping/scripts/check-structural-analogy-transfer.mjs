// Exact, offline comparisons of declared toy inventories; not a theory validator.
const text = value => typeof value === 'string' && value.trim().length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = value => Array.isArray(value) && value.every(text);

function requireInput(condition, field) {
  if (!condition) throw new TypeError(`Invalid transfer record: ${field}`);
}

function inventory(space, side) {
  requireInput(record(space), side);
  const { roles, goals, constraints, dynamics, projectionCandidates, relations, omittedFeatures } = space;
  requireInput(strings(roles) && roles.length > 0 && new Set(roles).size === roles.length, `${side}.roles`);
  for (const [key, list] of Object.entries({ goals, dynamics, projectionCandidates, omittedFeatures })) {
    requireInput(strings(list), `${side}.${key}`);
  }
  requireInput(record(constraints) && Object.values(constraints).every(text), `${side}.constraints`);
  requireInput(Array.isArray(relations) && (side === 'target' || relations.length > 0) && relations.every(edge => record(edge) &&
    roles.includes(edge.from) && roles.includes(edge.to) && text(edge.kind) && text(edge.invariant)), `${side}.relations`);
  const result = { roles, goals, constraints, dynamics, projectionCandidates, relations, omittedFeatures };
  if (side === 'target' && Object.hasOwn(space, 'relationInventoryComplete')) {
    requireInput(typeof space.relationInventoryComplete === 'boolean', 'target.relationInventoryComplete');
    result.relationInventoryComplete = space.relationInventoryComplete;
  }
  if (side === 'target' && Object.hasOwn(space, 'draws')) {
    const { draws } = space;
    requireInput(Array.isArray(draws) && draws.every(draw => record(draw) && text(draw.id) && text(draw.origin)) &&
      new Set(draws.map(draw => draw.id)).size === draws.length, 'target.draws');
    result.draws = draws;
  }
  return result;
}

function reusedDrawOrigins(draws = []) {
  const byOrigin = new Map();
  for (const { id, origin } of draws) {
    if (!byOrigin.has(origin)) byOrigin.set(origin, []);
    byOrigin.get(origin).push(id);
  }
  return [...byOrigin].filter(([, ids]) => ids.length > 1).map(([origin, ids]) => ({ origin, ids }));
}

function compare(source, target, correspondence, reusedOrigins) {
  requireInput(record(correspondence) && Object.entries(correspondence).every(([from, to]) =>
    source.roles.includes(from) && target.roles.includes(to)) &&
    new Set(Object.values(correspondence)).size === Object.keys(correspondence).length, 'correspondence');
  const mapped = role => Object.hasOwn(correspondence, role) ? correspondence[role] : null;
  const unmappedRoles = source.roles.filter(role => mapped(role) === null);
  const relations = source.relations.map(required => {
    const from = mapped(required.from);
    const to = mapped(required.to);
    const expected = { ...required, from, to };
    const forward = target.relations.filter(edge => edge.from === from && edge.to === to && edge.kind === required.kind);
    const reverse = target.relations.filter(edge => edge.from === to && edge.to === from && edge.kind === required.kind);
    const status = from === null || to === null ? 'unmapped-role'
      : forward.some(edge => edge.invariant === required.invariant) ? 'preserved'
      : forward.length ? 'relation-invariant-mismatch'
      : reverse.length ? 'direction-invariant-mismatch'
      : target.relationInventoryComplete ? 'target-relation-missing' : 'target-relation-not-listed';
    return { required, expected, targetRelations: [...new Set([...forward, ...reverse])], status };
  });
  const constraints = Object.entries(source.constraints).map(([key, expected]) => {
    if (key === 'sampling' && expected === 'independent-draws' && reusedOrigins.length > 0) {
      return { key, expected, actual: 'shared-draw-origin', status: 'mismatch', reusedOrigins };
    }
    const actual = Object.hasOwn(target.constraints, key) ? target.constraints[key] : null;
    return { key, expected, actual, status: actual === null ? 'open' : actual === expected ? 'preserved' : 'mismatch' };
  });
  const blocked = relations.some(row => row.status.endsWith('mismatch') || row.status === 'target-relation-missing') ||
    constraints.some(row => row.status === 'mismatch');
  const incomplete = unmappedRoles.length > 0 || relations.some(row => row.status !== 'preserved') ||
    constraints.some(row => row.status === 'open');
  return { correspondence, unmappedRoles, relations, constraints, status: blocked ? 'blocked' : incomplete ? 'open' : 'compatible' };
}

export function assessTransfer(input) {
  requireInput(record(input) && input.version === 1 && text(input.regime), 'version or regime');
  const source = inventory(input.source, 'source');
  const target = inventory(input.target, 'target');
  const { alternatives = [] } = input;
  requireInput(Array.isArray(alternatives), 'alternatives');
  const reusedOrigins = reusedDrawOrigins(target.draws);
  const candidates = [input.correspondence, ...alternatives].map(mapping => compare(source, target, mapping, reusedOrigins));
  const keys = candidates.map(candidate => JSON.stringify(Object.entries(candidate.correspondence).sort()));
  requireInput(new Set(keys).size === keys.length, 'duplicate correspondence');
  const compatible = candidates.filter(candidate => candidate.status === 'compatible');
  const selected = compatible.length === 1 ? compatible[0] : null;
  const selection = selected ? 'selected' : compatible.length > 1 ? 'ambiguous' : 'no-compatible-candidate';
  const structure = selected ?? candidates[0];
  const requirements = input.requirements ?? [];
  const capabilities = input.capabilities ?? {};
  requireInput(strings(requirements) && new Set(requirements).size === requirements.length, 'requirements');
  requireInput(record(capabilities) && Object.values(capabilities).every(value => typeof value === 'boolean'), 'capabilities');
  const capabilityChecks = requirements.map(key => ({ key, status: !Object.hasOwn(capabilities, key) ? 'open'
    : capabilities[key] ? 'declared-available' : 'unavailable' }));
  const contrast = input.contrast ?? null;
  if (contrast !== null) {
    requireInput(record(contrast) && ['condition', 'observable', 'transferPrediction', 'rivalPrediction', 'invalidatingOutcome']
      .every(key => text(contrast[key])) && contrast.transferPrediction !== contrast.rivalPrediction &&
      contrast.invalidatingOutcome === contrast.rivalPrediction, 'contrast');
  }
  for (const key of ['mechanismLimits', 'competingAnalogue', 'nextFitTest']) {
    requireInput(input[key] === undefined || text(input[key]), key);
  }
  const blocked = candidates.every(candidate => candidate.status === 'blocked') ||
    capabilityChecks.some(row => row.status === 'unavailable');
  const incomplete = selected === null || capabilityChecks.some(row => row.status === 'open');
  return {
    regime: input.regime, source, target, structure, candidates, selection, capabilityChecks,
    functionalTransfer: blocked ? 'blocked' : incomplete ? 'open' : 'unverified',
    mechanismLimits: input.mechanismLimits ?? null,
    competingAnalogue: input.competingAnalogue ?? null,
    fitTest: input.nextFitTest === undefined ? null : { proposal: input.nextFitTest, status: 'unperformed' },
    contrast: contrast === null ? null : {
      condition: contrast.condition, observable: contrast.observable, transferPrediction: contrast.transferPrediction,
      rivalPrediction: contrast.rivalPrediction, invalidatingOutcome: contrast.invalidatingOutcome, status: 'unperformed',
    },
    observationStatus: 'open',
  };
}
