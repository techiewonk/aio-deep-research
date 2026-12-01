// Read-only auditors over explicit normalized records. No discovery, loading or execution.
const missing = value => typeof value !== 'string' || value.trim() === '';

export function auditDocumentation({ count, catalog, startup, observation }) {
  const comparable = !missing(catalog.revision) && count.revision === catalog.revision;
  const actual = catalog.ids.length;
  const sameObservation = observation?.isolated === true && !missing(startup.revision) && !missing(startup.id)
    && observation.revision === startup.revision && observation.claimId === startup.id
    && typeof observation.observed === 'boolean';
  return {
    count: { at: count.at, catalogAt: catalog.at, revision: catalog.revision,
      documented: count.value, actual, status: !comparable ? 'unverified' : count.value === actual ? 'matches' : 'stale' },
    startup: { at: startup.at, revision: startup.revision, observationAt: observation?.at ?? null,
      observationRevision: observation?.revision ?? null,
      status: !sameObservation ? 'unverified' : observation.observed === startup.expected ? 'matches-record' : 'discrepancy' },
  };
}

export function ruleConflicts(rules) {
  return rules.flatMap((left, i) => rules.slice(i + 1).flatMap(right => {
    if (left.setting !== right.setting || left.value === right.value) return [];
    const scopes = [...new Set(left.scopes.filter(scope => right.scopes.includes(scope)))];
    return scopes.length ? [{ setting: left.setting, scopes, at: [left.at, right.at] }] : [];
  }));
}

export function auditSkillCalls(skills) {
  const nodes = skills.map(skill => skill.id);
  const known = new Set(nodes);
  if (known.size !== nodes.length) throw new Error('Skill IDs must be unique');
  const connected = new Set();
  const edges = skills.flatMap(({ id, calls }) => calls.map(({ target, at }) => {
    const resolved = known.has(target);
    connected.add(id); // Even a broken declaration stops the caller from being standalone.
    if (resolved) connected.add(target);
    return { from: id, to: target, at, status: resolved ? 'declared' : 'unresolved' };
  }));
  return { nodes, edges, isolates: nodes.filter(id => !connected.has(id)) };
}

export function reconcileRevision({ upstream, adopted, installed, followUp }) {
  if (followUp.revision !== adopted.revision || !followUp.input?.trim() || !followUp.expected?.trim()) {
    throw new Error('Follow-up needs an input and observable expectation for the adopted revision');
  }
  return { upstream, adopted, installed, activation: 'unobserved', followUp: { ...followUp, status: 'proposed' } };
}

export function auditRunbook(steps) {
  return steps.flatMap(({ at, outcome, failure }) => {
    const findings = missing(outcome) ? [{ at, missing: ['observable-outcome'] }] : [];
    const fields = [['owner', failure?.owner], ['escalation-condition', failure?.escalateWhen]]
      .filter(([, value]) => missing(value)).map(([field]) => field);
    if (fields.length) findings.push({ at: failure?.at ?? at, missing: fields });
    return findings;
  });
}

export function auditInventory(roots, previous = []) {
  const groups = new Map();
  const unavailable = [];
  const sessionOnly = [];
  // The caller supplies highest-to-lowest precedence. Never infer host order.
  for (const { root, state, entries = [] } of roots) {
    if (state === 'unavailable') { unavailable.push(root); continue; }
    if (state !== 'local' && state !== 'session-only') throw new Error('Unknown root state');
    for (const { id, path, digest } of entries) {
      const record = { id, root, path, digest };
      if (state === 'session-only') { sessionOnly.push(record); continue; }
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(record);
    }
  }
  const conflicts = [];
  const winners = [];
  const changes = [];
  for (const [id, [winner, ...shadowed]] of groups) {
    winners.push(winner);
    if (shadowed.length) conflicts.push({ id, winner, shadowed });
    const old = previous.find(row => row.id === id && row.root === winner.root && row.path === winner.path);
    if (old && old.digest !== winner.digest) changes.push({ id, root: winner.root, path: winner.path,
      before: old.digest, after: winner.digest });
  }
  return { winners, conflicts, changes, unavailable, sessionOnly, runtimeEnablement: 'unknown', invocation: 'unobserved' };
}

export function reviewIntake({ revision, baseline, proposed, provenance, resources }) {
  if (missing(revision) || missing(baseline.revision)) throw new Error('Both revision identifiers are required');
  const addedScopes = [...new Set(proposed.scopes.filter(scope => !baseline.scopes.includes(scope)))];
  const findings = [];
  if (addedScopes.length) findings.push({ code: 'scope-expansion', path: proposed.path, count: addedScopes.length });
  if (provenance !== 'recorded') findings.push({ code: 'unresolved-provenance' });
  for (const { path, status } of resources) if (status !== 'readable') findings.push({ code: 'unreadable-resource', path });
  return { revision, baselineRevision: baseline.revision, findings,
    disposition: findings.length ? 'manual-review-required' : 'no-discrepancy-in-records',
    execution: 'not-performed', approval: 'not-granted', installation: 'not-performed' };
}

export function shortlistSkills({ artifact, availableAccess, candidates }) {
  return candidates.map(({ id, artifacts, requires }, position) => {
    const exactFit = artifacts.includes(artifact);
    const missingAccess = requires.filter(item => !availableAccess.includes(item));
    return { id, exactFit, missingAccess, position };
  }).sort((a, b) => Number(a.missingAccess.length > 0) - Number(b.missingAccess.length > 0)
    || Number(b.exactFit) - Number(a.exactFit) || a.position - b.position)
    .map(({ position, ...ranked }) => ranked);
}

export function procedureWorklist({ asOf, procedures, retiredNotes }) {
  // Owner, candidate, date and retirement status are supplied proposals, not inferred approvals.
  const candidates = procedures.filter(row => row.nominated === true);
  if (candidates.length !== 1 || missing(candidates[0].owner)) throw new Error('One nominated copy with owner required');
  const [nominee] = candidates;
  const evidence = [...procedures, ...retiredNotes].map(({ path, revision, retiredOn }) =>
    retiredOn === undefined ? { path, revision } : { path, revision, retiredOn });
  return { asOf, evidence, canonical: { path: nominee.path, owner: nominee.owner, status: 'proposed' },
    work: [...procedures.filter(row => row !== nominee).map(({ path }) => ({ path, priority: 1, action: 'reconcile-copy' })),
      ...retiredNotes.map(({ path }) => ({ path, priority: 2, action: 'review-retirement' }))], deletion: 'not-performed' };
}

export function auditDocReferences({ pages, references }) {
  // Local targets are pre-normalized { page, anchor } pairs; this is not a Markdown parser.
  const targetExists = ({ page, anchor }) => Object.hasOwn(pages, page)
    && (anchor == null || pages[page].includes(anchor));
  return references.map(({ at, kind, target, candidate }) => {
    if (kind === 'external') return { at, status: 'availability-unchecked' };
    if (kind !== 'local') throw new Error('Unknown reference kind');
    if (targetExists(target)) return { at, status: 'valid-local', target };
    return { at, status: 'broken-local', target, proposal: candidate && targetExists(candidate) ? candidate : null };
  });
}
