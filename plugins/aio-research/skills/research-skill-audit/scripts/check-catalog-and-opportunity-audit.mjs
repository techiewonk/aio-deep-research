// Pure checks over curated local audit inputs. No repository discovery or writes.
export function checkReachability({ entry, resources, action }) {
  const occurrences = new Map();
  for (const [path, lines] of Object.entries(resources)) {
    for (const [index, { restriction }] of lines.entries()) {
      if (!restriction) continue;
      if (!occurrences.has(restriction)) occurrences.set(restriction, []);
      occurrences.get(restriction).push({ path, line: index + 1 });
    }
  }
  const actionIndex = entry.findIndex(row => row.action === action);
  if (actionIndex < 0 || entry.filter(row => row.action === action).length !== 1) {
    throw new Error('Expected exactly one guarded action');
  }
  return [...occurrences].map(([restriction, locations]) => {
    const paths = new Set(locations.map(location => location.path));
    const links = entry.flatMap((row, i) => paths.has(row.link) ? [i + 1] : []);
    return { restriction, locations, links, status: links.some(line => line <= actionIndex)
      ? 'before-action' : links.length ? 'late' : 'unreachable' };
  });
}

export function auditCatalog({ blocks, references, inventory, helpers, baseline }) {
  const findings = [];
  const firstByText = new Map();
  for (const { id, text } of blocks) {
    if (firstByText.has(text)) findings.push({ kind: 'duplicate', id, repeats: firstByText.get(text) });
    else firstByText.set(text, id);
  }
  const present = new Set(inventory);
  const referenced = new Set(references.map(row => row.target));
  for (const { id, target } of references) {
    if (!present.has(target)) findings.push({ kind: 'broken-reference', id, target });
  }
  for (const id of helpers) {
    if (present.has(id) && !referenced.has(id)) findings.push({ kind: 'suspected-unused', id });
  }
  return findings.map(finding => {
    const known = baseline.some(row => row.kind === finding.kind && row.id === finding.id
      && row.target === finding.target && row.repeats === finding.repeats);
    return { ...finding, disposition: known ? 'debt'
      : finding.kind === 'suspected-unused' ? 'review' : 'regression' };
  });
}

export function triageOpportunity({ revision, pattern, existing, proposed, cases }) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Expected a pinned revision');
  const recurring = cases.filter(row => row.pattern === pattern && row.outcome === 'failed'
    && row.cause !== 'transient-outage' && typeof row.fixture === 'string' && row.fixture.trim() === row.fixture && row.fixture !== '');
  const independent = new Set(recurring.map(row => row.fixture));
  const decision = independent.size < 2 ? 'defer'
    : existing.overlaps ? (existing.skills.length > 1 ? 'compose' : 'extend') : 'consider-new';
  return { revision, decision, existing: [...existing.skills], proposed,
    comparison: existing.overlaps ? 'existing route overlaps; do not create a competing skill' : 'no overlap recorded',
    evidence: recurring.map(row => row.id),
    fixtures: [...independent],
    deferred: cases.filter(row => !recurring.includes(row)).map(row => row.id) };
}

const retroRoutes = new Map([
  ['wrong-handoff', { disposition: 'review-route', owner: 'phase-routing' }],
  ['missing-verification', { disposition: 'review-check', owner: 'artifact-verification' }],
  ['transient-outage', { disposition: 'no-change', owner: null }],
]);

export function routeRetro(cases) {
  return cases.map(({ id, cause }) => ({ id, cause, ...(retroRoutes.get(cause)
    ?? { disposition: 'unclassified', owner: null }) }));
}

export function mergeApprovedNotes(notes) {
  const proposals = new Map();
  const rejected = [];
  const deferred = [];
  for (const { approvedForIntake, key, finding, id, source, reason } of notes) {
    if (approvedForIntake !== true) continue;
    const evidence = { id, source };
    if (finding === 'reject') rejected.push({ ...evidence, key, reason });
    else if (finding === 'defer') deferred.push({ ...evidence, key, reason });
    else if (finding === 'propose') {
      if (!proposals.has(key)) proposals.set(key, { key, evidence: [] });
      proposals.get(key).evidence.push(evidence);
    }
  }
  return { proposals: [...proposals.values()], rejected, deferred };
}
