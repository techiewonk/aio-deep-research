// Handoffs over supplied educational and administrative records only.
const text = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
function requireValue(condition, message) {
  if (!condition) throw new TypeError(message);
}
function anchored(rows) {
  const ids = new Set();
  for (const row of rows) {
    requireValue(text(row.id) && text(row.locator) && text(row.revision) && !ids.has(row.id), 'Missing anchor or duplicate ID');
    ids.add(row.id);
  }
  return ids;
}
const anchor = ({ id, locator, revision }) => ({ id, locator, revision });

export function outcomeProfile(outcomes) {
  anchored(outcomes);
  return outcomes.map(row => {
    const { denominator, events, estimate, interval, reviewStatus } = row;
    requireValue(['reported', 'suppressed', 'missing'].includes(denominator?.status), 'Invalid denominator status');
    const reported = denominator.status === 'reported';
    if (reported) requireValue(count(denominator.value) && (events == null ||
      (count(events) && events <= denominator.value)), 'Invalid permitted aggregate');
    const flags = [];
    if (!text(row.certaintyRationale)) flags.push('missing certainty rationale');
    if (!reported) flags.push(`${denominator.status} denominator`);
    const hasEstimate = reported && denominator.value > 0 && row.releaseEstimate === true && Number.isFinite(estimate) &&
      Array.isArray(interval) && interval.length === 2 && interval.every(Number.isFinite) && interval[0] <= estimate && estimate <= interval[1] &&
      text(row.estimateLimitation);
    return {
      ...anchor(row), flags,
      denominator: reported ? { status: 'reported', value: denominator.value } : { status: denominator.status },
      events: reported ? events ?? null : null,
      estimate: hasEstimate ? { value: estimate, interval: [...interval], limitation: row.estimateLimitation }
        : { status: 'withheld', reason: !reported ? `${denominator.status} denominator` : 'No permitted qualified estimate supplied' },
      certainty: { grade: text(row.certaintyGrade) ? row.certaintyGrade : null, rationale: text(row.certaintyRationale) ? row.certaintyRationale : null },
      expertReview: text(reviewStatus) ? reviewStatus : 'not recorded',
    };
  });
}

export function translateConstruct({ theme, reviewerInference, excerpts }) {
  anchored(excerpts);
  requireValue(text(theme) && text(reviewerInference) && excerpts.some(row => row.relationship === 'supports') &&
    excerpts.some(row => row.relationship === 'challenges'), 'Missing interpretation or negative case');
  const translations = excerpts.map(row => {
    requireValue([row.studyId, row.account, row.authorDefinition, row.authorInterpretation, row.mappingReason].every(text) &&
      ['supports', 'challenges'].includes(row.relationship), 'Incomplete excerpt translation');
    return { ...anchor(row), studyId: row.studyId, account: row.account, authorDefinition: row.authorDefinition,
      authorInterpretation: row.authorInterpretation, mappingReason: row.mappingReason, relationship: row.relationship };
  });
  return { theme, interpretation: { attribution: 'reviewer inference', text: reviewerInference, status: 'contestable' }, translations,
    negativeCaseIds: translations.filter(row => row.relationship === 'challenges').map(row => row.id) };
}

export function annotateRoles(rows) {
  anchored(rows);
  return rows.map(row => {
    requireValue(text(row.reason) && ['rival', 'method analogue', 'contextual citation', 'provisional'].includes(row.role), 'Role or anchored reason missing');
    return { ...anchor(row), role: row.role, reason: row.reason };
  });
}

export function compareStreams(rows) {
  anchored(rows);
  requireValue(rows.every(row => ['observation', 'simulation', 'decision'].includes(row.kind) &&
    ['reviewed', 'unreviewed'].includes(row.status) && text(row.scope)), 'Invalid stream classification');
  const observations = rows.filter(row => row.kind === 'observation' && row.status === 'reviewed');
  const simulations = rows.filter(row => row.kind === 'simulation' && row.status === 'reviewed');
  requireValue([...observations, ...simulations].every(row => Number.isFinite(row.value)), 'Missing reviewed value');
  return {
    streams: rows.map(row => ({ ...anchor(row), kind: row.kind, status: row.status, scope: row.scope })),
    reviewedObservationRecords: observations.length,
    discrepancies: observations.flatMap(observation => simulations.filter(simulation => simulation.scope === observation.scope &&
      simulation.value !== observation.value).map(simulation => ({ observation: observation.id, simulation: simulation.id,
      observationValue: observation.value, prediction: simulation.value }))),
  };
}

export function reportingBiasAudit({ studies, diagnostic }) {
  const ids = anchored(studies);
  const counts = { eligible: studies.length, assessed: 0, plausible: 0, unassessed: 0 };
  const ledger = studies.map(row => {
    requireValue(['available', 'unavailable'].includes(row.availability) && Object.hasOwn(counts, row.status) && row.status !== 'eligible' &&
      text(row.reason) && (row.availability !== 'unavailable' || row.status !== 'assessed'), 'Invalid audit disposition');
    counts[row.status]++;
    return { ...anchor(row), availability: row.availability, status: row.status, reason: row.reason };
  });
  requireValue(['withheld', 'supplied'].includes(diagnostic.status) && text(diagnostic.reason) &&
    new Set(diagnostic.pointIds).size === diagnostic.pointIds.length && diagnostic.pointIds.every(id => ids.has(id) &&
      ledger.some(row => row.id === id && row.availability === 'available')), 'Invalid diagnostic or point reference');
  const statement = `${diagnostic.status === 'withheld' ? 'Test withheld' : 'Diagnostic supplied'}: ${diagnostic.reason}. No cause or absence of bias established.`;
  return { ledger, counts, diagnosticViews: { caption: statement, table: statement, text: statement },
    points: diagnostic.pointIds.map(id => anchor(ledger.find(row => row.id === id))) };
}

export function synthesisMode({ channels, comparisons, populations, target, stopReason }) {
  anchored(channels);
  anchored(populations);
  requireValue(channels.length && text(target) && text(stopReason) &&
    channels.every(row => ['complete', 'incomplete'].includes(row.status)) && populations.length &&
    populations.every(row => text(row.scope) && ['direct', 'mismatch', 'unreviewed'].includes(row.fit) &&
      (row.fit === 'direct' ? row.scope === target : row.fit !== 'mismatch' || row.scope !== target)), 'Invalid coverage or applicability entry');
  const adjacency = new Map();
  for (const [a, b] of comparisons) {
    requireValue(text(a) && text(b) && a !== b, 'Invalid comparison');
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  }
  const components = [];
  const visited = new Set();
  for (const first of adjacency.keys()) {
    if (visited.has(first)) continue;
    const component = [first];
    visited.add(first);
    for (const node of component) for (const next of adjacency.get(node)) {
      if (!visited.has(next)) { visited.add(next); component.push(next); }
    }
    components.push(component);
  }
  return {
    searchGaps: channels.filter(row => row.status === 'incomplete').map(anchor),
    exhaustiveConclusion: 'not established', networkConclusion: components.length === 1 ? 'not evaluated' : 'blocked',
    networkReason: components.length > 1 ? 'Disconnected comparison network' : components.length === 0 ? 'No declared comparisons' : 'Connectivity alone does not permit pooling',
    components, mode: 'descriptive only', stopReason, target,
    rollup: populations.some(row => row.fit === 'unreviewed') || !populations.some(row => row.fit === 'direct') ? 'held' : 'direct evidence only',
    applicability: populations.filter(row => row.fit !== 'mismatch').map(row => ({ ...anchor(row), scope: row.scope, fit: row.fit })),
    mismatchWaypoint: populations.filter(row => row.fit === 'mismatch').map(row => ({ ...anchor(row), scope: row.scope })),
  };
}
