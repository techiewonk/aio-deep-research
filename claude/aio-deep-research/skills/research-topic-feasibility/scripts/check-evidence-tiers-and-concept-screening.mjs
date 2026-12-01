// R03-only evaluation of bounded synthetic declarations. No I/O or authorization.
const fail = path => { throw new TypeError(`Invalid synthetic declaration: ${path}`); };
function shape(value, path, fields) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).length !== fields.length || !fields.every(key => Object.hasOwn(value, key))) fail(path);
}
function label(value, path) {
  if (typeof value !== 'string' || !/^syn-[a-z0-9-]{1,60}$/.test(value)) fail(path);
}
function choice(value, path, allowed) {
  if (!allowed.includes(value)) fail(path);
}
function labels(value, path) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) fail(path);
  for (const key of value) label(key, path);
}
function records(value, path, check) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) fail(path);
  const index = new Map();
  for (const row of value) {
    check(row);
    label(row.id, path);
    if (index.has(row.id)) fail(`${path}: duplicate ID`);
    index.set(row.id, row);
  }
  return index;
}
function reference(row, path) {
  shape(row, path, ['id', 'status']);
  label(row.id, path);
  choice(row.status, path, ['verified', 'unverified']);
}
const duplicateKeys = keys => [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))];

export function planEvidence(input) {
  shape(input, 'evidence', ['revision', 'discovery', 'comparison', 'cohorts', 'layers', 'secondary', 'observation', 'sharedFinding']);
  label(input.revision, 'revision');
  label(input.observation, 'observation');
  if (input.sharedFinding !== null) label(input.sharedFinding, 'sharedFinding');
  if (input.sharedFinding === input.observation) fail('sharedFinding: duplicates observation ID');
  const cohorts = records(input.cohorts, 'cohorts', row => {
    shape(row, 'cohort', ['id', 'source', 'access', 'compatibility', 'reference', 'keys']);
    label(row.source, 'cohort.source');
    choice(row.access, 'cohort.access', ['granted', 'denied', 'unknown']);
    choice(row.compatibility, 'cohort.compatibility', ['compatible', 'incompatible']);
    reference(row.reference, 'cohort.reference');
    if (row.access === 'granted') {
      labels(row.keys, 'cohort.keys');
      if (duplicateKeys(row.keys).length) fail('cohort.keys: repeated participant');
    } else if (row.keys !== null) fail('unavailable cohort must not supply participant keys');
  });
  reference(input.secondary, 'secondary');
  const discovery = cohorts.get(input.discovery);
  const comparison = cohorts.get(input.comparison);
  if (!discovery || !comparison || discovery === comparison) fail('discovery/comparison');

  const blockers = row => [
    ...(row.access === 'granted' ? [] : [`access-${row.access}`]),
    ...(row.compatibility === 'compatible' ? [] : ['incompatible']),
    ...(row.reference.status === 'verified' ? [] : ['unverified-reference']),
  ];
  const discoveryBlockers = blockers(discovery);
  const usableDiscovery = discoveryBlockers.length === 0;
  const comparisonBlockers = blockers(comparison);
  const validation = [...cohorts.values()].filter(row => row !== discovery).map(row => {
    const overlappingKeys = (row.keys ?? []).filter(key => discovery.keys?.includes(key));
    const reasons = [
      ...blockers(row),
      ...(row.source === discovery.source ? ['shared-source'] : []),
      ...(overlappingKeys.length ? ['participant-overlap'] : []),
      ...(usableDiscovery ? [] : ['discovery-blocked']),
    ];
    return {
      cohort: row.id, reasons, overlappingKeys,
      milestone: reasons.length ? (row.access !== 'denied' &&
        reasons.every(reason => ['access-unknown', 'unverified-reference'].includes(reason))
        ? 'pending' : 'blocked') : 'eligible-for-review',
      declaredReference: row.reference.id,
      confirmedReferences: row.reference.status === 'verified' ? [row.reference.id] : [],
    };
  });
  const layers = records(input.layers, 'layers', row => {
    shape(row, 'layer', ['id', 'keys']);
    labels(row.keys, 'layer.keys');
  });
  const integration = [...layers.values()].map(row => {
    if (!usableDiscovery) return { layer: row.id, status: 'dropped', reasons: ['discovery-blocked'] };
    const duplicates = duplicateKeys(row.keys);
    const missing = discovery.keys.filter(key => !row.keys.includes(key));
    const unmatched = [...new Set(row.keys.filter(key => !discovery.keys.includes(key)))];
    return {
      layer: row.id, duplicates, missing, unmatched,
      status: duplicates.length || missing.length || unmatched.length ? 'dropped' : 'eligible-for-review',
    };
  });
  const outputs = [];
  if (usableDiscovery) {
    outputs.push({ id: input.observation, kind: 'observational-association', cohorts: [discovery.id], label: 'hypothesis-generating' });
    if (input.sharedFinding !== null && !comparisonBlockers.length) {
      outputs.push({ id: input.sharedFinding, cohorts: [discovery.id, comparison.id], label: 'exploratory' });
    }
  }
  const secondary = {
    id: input.secondary.id,
    status: !usableDiscovery || input.secondary.status !== 'verified' ? 'dropped' : 'eligible-for-review',
    reasons: [...(usableDiscovery ? [] : ['discovery-blocked']),
      ...(input.secondary.status === 'verified' ? [] : ['unverified-reference'])],
  };
  return {
    revision: input.revision,
    scope: usableDiscovery ? 'exploratory' : 'hold', discoveryBlockers, comparisonBlockers,
    pivot: usableDiscovery && (validation.some(row => row.reasons.length) ||
      integration.some(row => row.status === 'dropped') || secondary.status === 'dropped')
      ? { to: 'minimum-exploratory', retainedOutputs: outputs.map(row => row.id) } : null,
    outputs, validation, integration, secondary,
  };
}

export function screenConcepts(input) {
  return [...records(input, 'concepts', row => {
    shape(row, 'concept', ['id', 'coherent', 'differentiation', 'closestWork', 'distinctionEvidence', 'access', 'resourceFit', 'scope', 'pilot']);
    choice(row.coherent, 'concept.coherent', [true, false]);
    choice(row.differentiation, 'concept.differentiation', ['duplicate', 'differentiated', 'unclear']);
    label(row.closestWork, 'concept.closestWork');
    if (row.distinctionEvidence !== null) label(row.distinctionEvidence, 'concept.distinctionEvidence');
    if (row.differentiation !== 'differentiated' && row.distinctionEvidence !== null) fail('concept distinction disagrees with comparison');
    choice(row.access, 'concept.access', ['granted', 'denied', 'unknown']);
    choice(row.resourceFit, 'concept.resourceFit', ['fits', 'exceeds', 'unknown']);
    choice(row.scope, 'concept.scope', ['full', 'narrower']);
    shape(row.pilot, 'pilot', ['check', 'couldChangeIf']);
    label(row.pilot.check, 'pilot.check');
    label(row.pilot.couldChangeIf, 'pilot.couldChangeIf');
  }).values()].map(row => {
    const substantiated = row.differentiation === 'differentiated' && row.distinctionEvidence !== null;
    const promising = row.coherent && row.differentiation !== 'duplicate';
    const verdict = !row.coherent ? 'not-ready' : promising ? 'promising' : 'not-distinct';
    const disposition = row.differentiation === 'duplicate' ? 'stop'
      : row.access !== 'granted' || row.resourceFit !== 'fits' || !row.coherent || !substantiated ? 'hold'
      : row.scope === 'narrower' ? 'narrow' : 'review';
    return {
      id: row.id, closestWork: row.closestWork, access: row.access, resourceFit: row.resourceFit, scope: row.scope,
      differentiation: row.differentiation, distinctionEvidence: row.distinctionEvidence,
      concept: { verdict, confidence: row.differentiation === 'duplicate' || substantiated ? 'supported' : 'low' },
      development: { ...row.pilot, status: 'not-run' }, disposition,
    };
  });
}
