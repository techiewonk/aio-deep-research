import { fixedHorizonRoc } from './fixed-horizon-roc.mjs';
import { prepareCohort, recordDigest } from './cohort-ledger.mjs';

// A design-time replay for fictional checkout records, not a training or evaluation service.
export function predictionDesign(cohort, outcomes, horizon, options) {
  const screened = prepareCohort(cohort);
  const byId = new Map(cohort.features.map(row => [row.id, row]));
  const cutoffs = new Map(cohort.encounters.map(row => [row.id, row.cutoff]));
  const rejected = screened.rejected.map(({ id, reason }) => {
    const { source, occurred, available, encounter } = byId.get(id);
    if (!source) throw new Error('Missing feature source');
    return { id, source, occurred, available, cutoff: cutoffs.get(encounter), reason };
  });
  const endpoint = fixedHorizonRoc(outcomes, horizon);
  // Options are plans, not results. Use the strongest attainable design with aligned eligibility.
  const tiers = [
    { tier: 'external', attainable: options.externalIndependent && options.externalEligibility === 'aligned',
      requires: 'independent cohort, harmonized eligibility and endpoints, frozen evaluation and calibration' },
    { tier: 'temporal', attainable: options.temporalDisjoint,
      requires: 'later disjoint cohort, enough follow-up and observed outcomes, frozen evaluation and calibration' },
    { tier: 'internal', attainable: options.internalPartition,
      requires: 'frozen disjoint internal partition; discrimination and calibration checked separately' },
  ];
  return {
    index: 'start of the fictional program', horizon, rejected,
    inputs: screened.rows.map(({ id, split, kept, inputsSha256 }) => ({ id, split, kept: kept.map(f => f.id), inputsSha256 })),
    evaluation: 'not run', tiers, selectedTier: tiers.find(t => t.attainable)?.tier ?? null,
    externalEligibility: options.externalEligibility,
    endpoint: { policy: 'For this binary endpoint a prior competing event is a known non-case, not censoring; early censoring leaves status unknown.', ...endpoint },
    claims: { horizon: endpoint.status === 'toy-rank-only' ? 'fictional rank check only' : 'withheld: insufficient endpoint evidence',
      discrimination: 'internal rank evidence is not transport', transport: 'withheld', clinicalReadiness: 'withheld',
      treatmentEffect: 'predictive accuracy does not identify treatment effects' },
  };
}

export function componentVariant({ parent, variant, operator, input, consumer }) {
  const output = variant.normalize(input);
  const accepted = output instanceof consumer.arrayType && output.length === consumer.width;
  return { parent: parent.id, variant: variant.id, operator, intendedChange: variant.intendedChange,
    consumer: consumer.id, expected: { dtype: consumer.arrayType.name, width: consumer.width },
    observed: { dtype: output.constructor.name, width: output.length },
    comparison: accepted ? 'eligible' : 'blocked',
    values: accepted ? { parent: Array.from(parent.normalize(input)), variant: Array.from(output) } : null };
}

export function cohortProtocol({ cohorts, samples, figure }) {
  const development = cohorts.filter(c => c.role === 'development');
  const definitions = new Set(development.map(c => c.definition));
  const intended = row => row.eligible && development.some(c => c.id === row.cohort);
  const filters = {
    'eligible-development/v2': intended,
    'all-development/v1': row => development.some(c => c.id === row.cohort),
  };
  const filter = Object.hasOwn(filters, figure.filterRevision) && filters[figure.filterRevision];
  if (!filter) throw new Error('Unknown figure filter revision');
  const sourceIds = samples.filter(filter).map(row => row.id);
  const matchesFilter = sourceIds.length === figure.sampleIds.length && sourceIds.every((id, i) => id === figure.sampleIds[i]);
  const eligible = samples.filter(intended);
  const batches = new Map();
  for (const { batch, group } of eligible) {
    if (!batches.has(batch)) batches.set(batch, new Set());
    batches.get(batch).add(group);
  }
  const reasons = [];
  if (definitions.size !== 1) reasons.push('case definitions differ');
  if (batches.size > 1 && new Set(eligible.map(r => r.group)).size > 1 && [...batches.values()].every(groups => groups.size === 1)) {
    reasons.push('batch determines group in the eligible development rows');
  }
  const allowed = new Set(eligible.map(r => r.id));
  const excluded = figure.sampleIds.filter(id => !allowed.has(id));
  const reserved = cohorts.filter(c => c.role === 'validation').map(c => c.id);
  return { pooledClaim: reasons.length ? 'blocked' : 'not assessed', reasons, reserved,
    developmentIds: [...allowed], validationUsed: samples.filter(r => reserved.includes(r.cohort) && figure.sampleIds.includes(r.id)).map(r => r.id),
    figureTrace: { id: figure.id, filterRevision: figure.filterRevision, sourceIds, matchesFilter, excluded,
      status: !matchesFilter ? 'unbound' : excluded.length ? 'invalid-filter' : 'no-excluded-samples' },
    plan: { minimum: 'exploratory association within a comparable cohort; keep the independent set sealed',
      expanded: 'harmonize definitions, address batch/group overlap, freeze checks, then evaluate once on independent data',
      stages: { discovery: 'exploratory association only', validation: 'pending independent evaluation', mechanism: 'unsupported by prediction alone' } },
  };
}

export function mergeToy(parents, coefficients, heldOut) {
  if (parents.length !== 2) throw new Error('Exactly two toy parents required');
  const [a, b] = parents;
  if (a.tokens.length !== b.tokens.length || a.tokens.some((token, index) => token !== b.tokens[index])) {
    return { status: 'blocked', reason: 'vocabulary-index-mismatch', regression: null };
  }
  const validModel = p => p.tokens.length > 0 && p.tokens.length <= 16 && new Set(p.tokens).size === p.tokens.length &&
    p.weights.length === p.tokens.length && [...p.weights].every(Number.isFinite);
  if (!parents.every(validModel) || coefficients.length !== 2 ||
      ![...coefficients].every(w => Number.isFinite(w) && w >= 0 && w <= 1) || coefficients[0] + coefficients[1] !== 1) {
    throw new Error('Invalid aligned toy models or convex coefficients');
  }
  if (!heldOut.length || heldOut.length > 16 || new Set(heldOut.map(r => r.id)).size !== heldOut.length ||
      !heldOut.every(r => a.tokens.includes(r.token) && Number.isFinite(r.expected))) throw new Error('Invalid held-out rows');
  const mergedWeights = a.weights.map((w, i) => w * coefficients[0] + b.weights[i] * coefficients[1]);
  const rows = heldOut.map(({ id, token, expected }) => {
    const index = a.tokens.indexOf(token);
    return { id, expected, left: a.weights[index], right: b.weights[index], merged: mergedWeights[index] };
  });
  const mae = key => rows.reduce((total, row) => total + Math.abs(row[key] - row.expected), 0) / rows.length;
  return { status: 'compared', parents: parents.map(p => ({ id: p.id, sha256: recordDigest([p.id, p.tokens, p.weights]) })),
    coefficients: [...coefficients], regression: { heldOutSha256: recordDigest(heldOut), rows,
      mae: { left: mae('left'), right: mae('right'), merged: mae('merged') } } };
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
export function architectureConformance({ attention, residual, sequences, prefixLength }) {
  const [first, second] = sequences;
  if (sequences.length !== 2 || first.length !== second.length || prefixLength < 1 || prefixLength >= first.length ||
      !same(first.slice(0, prefixLength), second.slice(0, prefixLength)) || same(first, second)) throw new Error('Invalid prefix control');
  const expected = sequences.map(seq => seq.map((_, i) => seq.slice(0, i + 1).reduce((sum, v) => sum + v, 0) / (i + 1)));
  const observed = sequences.map(seq => attention(seq));
  const prefixInvariant = same(observed[0].slice(0, prefixLength), observed[1].slice(0, prefixLength));
  const maskMatches = observed.every((seq, i) => same(seq, expected[i]));
  // Specification: center the residual branch [2,4] before adding skip [1,3].
  const skip = [1, 3], branch = [2, 4];
  const mean = (branch[0] + branch[1]) / 2;
  const required = skip.map((v, i) => v + (branch[i] - mean));
  const actual = residual(skip, branch);
  const missingNormalization = !same(required, actual) && same(actual, skip.map((v, i) => v + branch[i]));
  return { mask: { spec: 'attention/v1#prefix-mean', expected, observed, prefixInvariant, matches: maskMatches },
    normalization: { spec: 'residual/v1#center-branch-before-add', required, actual, matches: same(required, actual),
      deviation: missingNormalization ? 'output matches uncentered branch' : null } };
}
