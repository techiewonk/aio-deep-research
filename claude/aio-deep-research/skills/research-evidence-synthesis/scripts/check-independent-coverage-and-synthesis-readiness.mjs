// Decision checks over held, reviewed declarations. No source discovery or verification.
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const text = value => typeof value === 'string' && value.trim().length > 0;
function index(rows, label) {
  const byId = new Map();
  for (const row of rows) {
    requireThat(text(row?.id) && !byId.has(row.id), `Missing or duplicate ${label} ID`);
    byId.set(row.id, row);
  }
  return byId;
}

// Accepts the existing dependency grouper's output. Group boundaries alone are not proof.
export function independentCoverage(grouping, reports, requirements) {
  const rows = index(reports, 'report');
  index(requirements, 'stratum');
  const unresolved = new Set(grouping.unresolvedPaths);
  const seen = new Set();
  const credited = new Map(requirements.map(({ id, minimum }) => {
    requireThat(Number.isSafeInteger(minimum) && minimum > 0, 'Invalid stratum minimum');
    return [id, []];
  }));
  const groups = grouping.groups.map(({ evidencePaths }) => {
    const members = evidencePaths.map(({ id, sourceSha256 }) => {
      const row = rows.get(id);
      requireThat(row && !seen.has(id) && row.sourceSha256 === sourceSha256, 'Grouping does not reconcile with reports');
      seen.add(id);
      requireThat(credited.has(row.stratum), 'Undeclared report stratum');
      return row;
    });
    requireThat(members.length > 0, 'Empty dependency group');
    const { collection, stratum } = members[0];
    const countable = members.every(row => !unresolved.has(row.id) && text(row.lineageBreakRef)
      && text(collection) && row.collection === collection && row.stratum === stratum);
    return { reportIds: members.map(row => row.id), collection, stratum, countable };
  });
  requireThat(seen.size === rows.size && [...unresolved].every(id => seen.has(id)), 'Grouping does not cover the report set');
  const counted = new Set();
  for (const group of groups) {
    if (!group.countable) continue;
    requireThat(!counted.has(group.collection), 'A collection is split across dependency groups');
    counted.add(group.collection);
    credited.get(group.stratum).push(group.collection);
  }
  const strata = requirements.map(({ id, minimum }) => ({ id, minimum, collections: credited.get(id),
    status: credited.get(id).length >= minimum ? 'met-on-held-records' : 'open' }));
  return { groups, independentCollections: counted.size, unresolvedPaths: [...unresolved], strata,
    stopping: strata.some(row => row.status === 'open') ? 'continue: unmet independent coverage' : 'declared coverage minima met' };
}

export function coverageAudit(nodes, cells, edges) {
  const universe = index(nodes, 'node');
  index(cells, 'cell');
  index(edges, 'edge');
  const states = cells.map(({ id, search, priority, links }) => {
    index(links, 'support');
    requireThat(['not-searched', 'searched'].includes(search) && Number.isFinite(priority)
      && links.every(link => ['verified', 'unverified'].includes(link.status)
        && (link.status !== 'verified' || (text(link.lineage) && text(link.ref)))), 'Invalid coverage cell');
    const verified = new Set(links.filter(link => link.status === 'verified').map(link => link.lineage)).size;
    const pending = links.filter(link => link.status === 'unverified').map(link => link.id);
    return { id, priority, search, verified, pending, state: verified > 1 ? 'multiple' : verified === 1 ? 'single' : pending.length ? 'unverified' : 'empty' };
  });
  const incident = new Set();
  for (const edge of edges) {
    requireThat(universe.has(edge.a) && universe.has(edge.b) && edge.a !== edge.b, 'Invalid edge endpoints');
    if (edge.verified === true) { incident.add(edge.a); incident.add(edge.b); }
  }
  // Priority is declared by the reviewer, not inferred from lack of search.
  const ranked = states.filter(row => row.state !== 'multiple' || row.pending.length || row.search === 'not-searched')
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  return { cells: states, ranked: ranked.map(row => row.id), isolated: [...universe.keys()].filter(id => !incident.has(id)) };
}

export function indirectFeasibility(nodes, edges, [a, b, c], modifiers) {
  const universe = index(nodes, 'node');
  requireThat(new Set([a, b, c]).size === 3 && [a, b, c].every(id => universe.has(id))
    && modifiers.length > 0 && new Set(modifiers).size === modifiers.length && modifiers.every(text), 'Invalid indirect comparison scope');
  const { isolated } = coverageAudit(nodes, [], edges);
  const verified = edges.filter(edge => edge.verified === true);
  requireThat(verified.every(edge => text(edge.studyId) && text(edge.ref)), 'Verified edge lacks a study anchor');
  const incident = new Map(nodes.map(({ id }) => [id, []]));
  for (const edge of verified) { incident.get(edge.a).push(edge.b); incident.get(edge.b).push(edge.a); }
  const visited = new Set();
  const components = [];
  for (const id of universe.keys()) {
    if (visited.has(id)) continue;
    const component = [id];
    visited.add(id);
    for (let i = 0; i < component.length; i++) for (const neighbor of incident.get(component[i])) {
      if (!visited.has(neighbor)) { visited.add(neighbor); component.push(neighbor); }
    }
    components.push(component);
  }
  const leg = (x, y) => verified.filter(edge => (edge.a === x && edge.b === y) || (edge.a === y && edge.b === x));
  const left = leg(a, b), right = leg(b, c);
  const mismatches = modifiers.flatMap(key => {
    const values = [...left, ...right].map(edge => edge.modifiers?.[key]);
    if (!left.length || !right.length || !values.every(text)) return [{ key, status: 'missing' }];
    return new Set(values).size > 1 ? [{ key, status: 'mismatch', values: [...new Set(values)] }] : [];
  });
  return { comparison: [a, c], bridge: b, legs: [left, right].map(rows => rows.map(({ id, studyId, ref }) => ({ id, studyId, ref }))),
    mismatches, components, disconnected: isolated, status: mismatches.length ? 'not-justified' : 'modifier-screen-only' };
}

export function synthesisHandoff(protocol, screened, extractions, appraisal, certainty) {
  const compatible = row => protocol.designs.includes(row.design) && ['estimand', 'measure', 'unit', 'window'].every(k => protocol[k] === row[k]);
  requireThat(text(protocol.revision) && protocol.designs.length > 0 && protocol.designs.every(text)
    && ['outcome', 'estimand', 'measure', 'unit', 'window'].every(k => text(protocol[k])), 'Missing locked protocol fields');
  const reports = index(screened, 'screened report');
  requireThat(screened.every(row => ['included', 'excluded'].includes(row.status) && text(row.reason)
    && (row.status !== 'included' || text(row.studyId))), 'Screening not resolved');
  const included = screened.filter(row => row.status === 'included');
  const studies = new Set(included.map(row => row.studyId));
  const used = new Set();
  index(extractions, 'extraction');
  requireThat(studies.size > 0, 'No included study');
  const evidence = extractions.map(row => {
    const report = reports.get(row.reportId);
    requireThat(!used.has(row.studyId) && report?.status === 'included' && report.studyId === row.studyId
      && row.outcome === protocol.outcome && text(row.ref), 'Duplicate or unlinked study extraction');
    used.add(row.studyId);
    return { ...row, aliases: included.filter(r => r.studyId === row.studyId).map(r => r.id), compatible: compatible(row) };
  });
  requireThat(used.size === studies.size, 'Extraction does not account for the locked included studies');
  const profiles = certaintyProfiles(evidence, appraisal, [certainty]);
  requireThat(certainty.id === protocol.outcome, 'Certainty scope differs from target outcome');
  const missingAppraisal = profiles[0].missingAppraisal;
  return { protocolRevision: protocol.revision, outcome: protocol.outcome, screening: screened, evidence, missingAppraisal,
    disposition: 'narrative-only', pooledEstimate: null,
    reason: evidence.some(row => !row.compatible) ? 'Incompatible designs or effect definitions in the locked set' : 'Compatibility screen does not authorize pooling',
    certainty: profiles[0] };
}

export function certaintyProfiles(results, appraisals, proposals) {
  index(proposals, 'outcome');
  index(appraisals, 'appraisal');
  const byAppraisal = new Map();
  const key = row => JSON.stringify([row.outcome, row.studyId]);
  for (const row of appraisals) {
    requireThat(!byAppraisal.has(key(row)) && text(row.version) && text(row.ref) && text(row.design)
      && text(row.reporting) && text(row.bias), 'Invalid or duplicate appraisal judgment');
    byAppraisal.set(key(row), row);
  }
  return proposals.map(proposal => {
    const rows = results.filter(row => row.outcome === proposal.id);
    const studyIds = new Set(rows.map(row => row.studyId));
    requireThat(rows.length > 0 && rows.length === studyIds.size && rows.every(row => text(row.studyId) && text(row.ref)), 'Missing or duplicate outcome result');
    const records = rows.map(row => {
      const review = byAppraisal.get(key(row));
      requireThat(!review || review.design === row.design, 'Appraisal design differs from extraction');
      return { studyId: row.studyId, resultRef: row.ref, reporting: review?.reporting ?? 'not-appraised',
        bias: review?.bias ?? 'not-appraised', appraisalVersion: review?.version ?? null, appraisalRef: review?.ref ?? null };
    });
    const missingAppraisal = records.filter(row => !row.appraisalRef).map(row => row.studyId);
    const suppressedDenominators = rows.filter(row => row.denominatorStatus === 'suppressed').map(row => row.studyId);
    const cited = Array.isArray(proposal.studyIds) ? proposal.studyIds : [];
    const missingRationale = !text(proposal.rationale) || !cited.length || !cited.every(id => studyIds.has(id));
    const missingUncertainty = rows.filter(row => !text(row.uncertaintyRef)).map(row => row.studyId);
    const lineage = new Set(rows.map(row => row.lineage).filter(text));
    const citedResults = rows.filter(row => cited.includes(row.studyId));
    const unsupportedReplication = proposal.upgradeForReplication === true &&
      (new Set(citedResults.map(row => row.lineage).filter(text)).size < 2 || citedResults.some(row => !text(row.lineage)));
    const assessed = text(proposal.judgment) && !missingRationale && !missingUncertainty.length
      && !missingAppraisal.length && !suppressedDenominators.length && !unsupportedReplication;
    return { outcome: proposal.id, records, missingAppraisal, suppressedDenominators, missingRationale, missingUncertainty,
      unsupportedReplication, independentLineagesDeclared: lineage.size, status: assessed ? 'reviewer-rationale-recorded' : 'unassessed',
      judgment: assessed ? proposal.judgment : null, rationale: missingRationale ? null : proposal.rationale };
  });
}

export function marketCoverage(scope, entries, marketTotal, growth) {
  index(entries, 'market row');
  const dimensions = ['definition', 'geography', 'period', 'unit'];
  requireThat(dimensions.every(k => text(scope[k])) && Number.isFinite(marketTotal) && marketTotal > 0, 'Invalid market scope or denominator');
  const compatible = [], substitutes = [], outsideScope = [], missing = [];
  for (const row of entries) {
    requireThat(['participant', 'substitute', 'trade'].includes(row.kind) && text(row.ref), 'Invalid market evidence row');
    if (row.kind === 'substitute') { substitutes.push(row.id); continue; }
    if (row.kind === 'trade' || dimensions.some(key => row[key] !== scope[key])) { outsideScope.push(row.id); continue; }
    if (row.amount === null) { missing.push(row.id); continue; }
    requireThat(Number.isFinite(row.amount) && row.amount >= 0, 'Invalid participant amount');
    compatible.push({ id: row.id, ref: row.ref, share: row.amount / marketTotal });
  }
  const knownShare = compatible.reduce((sum, row) => sum + row.share, 0);
  requireThat(knownShare <= 1 + Number.EPSILON, 'Known shares exceed the denominator');
  requireThat(text(growth.horizon) && Number.isFinite(growth.rate), 'Invalid growth assumption');
  return { scope: Object.fromEntries(dimensions.map(key => [key, scope[key]])), marketTotal, compatible, knownShare,
    uncoveredShare: Math.max(0, 1 - knownShare), missing, substitutes, outsideScope,
    fullMarketConcentration: null, growth: { horizon: growth.horizon, rate: growth.rate, kind: 'assumption' } };
}

export function scenarioComparison(observed, scenarios) {
  index(observed, 'observed row');
  index(scenarios, 'scenario');
  requireThat(observed.every(row => text(row.ref) && text(row.window) && Number.isFinite(row.hoursChange)
    && Number.isFinite(row.headcountChange)), 'Invalid observed record');
  const modeled = scenarios.map(({ id, horizon, assumption, exposureByGroup }) => {
    requireThat(text(horizon) && text(assumption) && Array.isArray(exposureByGroup) && exposureByGroup.length > 0
      && exposureByGroup.every(row => text(row.group) && Number.isFinite(row.share) && row.share >= 0 && row.share <= 1), 'Invalid exposure model');
    return { id, horizon, assumption, exposureByGroup, kind: 'projected-exposure' };
  });
  return { observed: observed.map(({ id, ref, window, hoursChange, headcountChange }) => ({ id, ref, window, hoursChange, headcountChange, kind: 'observed-in-held-record' })),
    modeled, displacementConclusion: null };
}

export function regularityRecord(observations) {
  index(observations, 'observation');
  requireThat(observations.length > 0 && observations.every(row => text(row.setting) && text(row.studyId) && text(row.ref)
    && ['supports', 'exception'].includes(row.role)), 'Invalid regularity evidence');
  const support = observations.filter(row => row.role === 'supports');
  const replicated = new Set(support.map(row => row.setting)).size > 1 && new Set(support.map(row => row.studyId)).size > 1;
  return { support, exceptions: observations.filter(row => row.role === 'exception'),
    status: replicated ? 'corroborated-in-held-settings' : 'unreplicated', generalization: null };
}
