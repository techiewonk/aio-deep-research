import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = value => hash(JSON.stringify(value));
const text = (value, max = 160) => typeof value === 'string' && value.length > 0 && value.length <= max;
const id = value => text(value, 48) && /^[a-z][a-z0-9-]*$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const list = (value, max) => Array.isArray(value) && value.length <= max;
const unique = values => values.length === new Set(values).size;
function requireRecord(ok, label) {
  if (!ok) throw new TypeError(`Invalid local review record: ${label}`);
}

// Compare only held declarations. No locator is opened and no review is initiated.
export function auditRevisionDependencies({ index, prior, current, checks }) {
  requireRecord(list(index, 32) && index.length > 0 && list(prior, 32) && list(current, 32) &&
    list(checks, 64), 'dependency record size');
  function snapshot(rows) {
    requireRecord(rows.length === index.length, 'snapshot size');
    const byId = new Map();
    for (const row of rows) {
      requireRecord(id(row?.id) && !byId.has(row.id) && text(row.locator) && digest(row.sha256), 'snapshot pin');
      byId.set(row.id, row);
    }
    return byId;
  }
  const oldPins = snapshot(prior);
  const newPins = snapshot(current);
  const nodes = new Map();
  for (const row of index) {
    requireRecord(id(row?.id) && !nodes.has(row.id) && oldPins.has(row.id) && newPins.has(row.id) &&
      (row.owner === null || id(row.owner)) && list(row.dependencies, 8) && unique(row.dependencies) &&
      row.dependencies.every(dep => nodes.has(dep)) && (row.owner !== null || row.dependencies.length === 0), 'ordered dependency index');
    const old = oldPins.get(row.id);
    const now = newPins.get(row.id);
    const scope = (entry, field) => pin([row.id, row.owner, entry.locator, entry.sha256,
      row.dependencies.map(dep => nodes.get(dep)[field])]);
    const locatorChanges = new Map(row.dependencies.flatMap(dep => [...nodes.get(dep).locatorChanges]));
    if (old.locator !== now.locator) locatorChanges.set(row.id, { id: row.id, prior: old.locator, current: now.locator });
    nodes.set(row.id, { id: row.id, owner: row.owner, dependencies: [...row.dependencies],
      priorScope: scope(old, 'priorScope'), currentScope: scope(now, 'currentScope'), locatorChanges });
  }
  const byNode = new Map();
  for (const check of checks) {
    requireRecord(nodes.get(check?.id)?.owner && digest(check.scopeSha256) && digest(check.evidenceSha256) &&
      ['pass', 'findings'].includes(check.verdict), 'check declaration');
    const history = byNode.get(check.id) ?? new Map();
    requireRecord(!history.has(check.scopeSha256), 'duplicate check scope');
    history.set(check.scopeSha256, { scopeSha256: check.scopeSha256, evidenceSha256: check.evidenceSha256, verdict: check.verdict });
    byNode.set(check.id, history);
  }
  const results = new Map();
  for (const node of nodes.values()) {
    if (node.owner === null) continue;
    const history = [...(byNode.get(node.id)?.values() ?? [])].map(check => ({ ...check,
      freshness: check.scopeSha256 === node.currentScope ? 'current' : 'stale' }));
    const currentCheck = history.find(check => check.freshness === 'current');
    const pendingDependencies = node.dependencies.filter(dep =>
      results.has(dep) && results.get(dep).status !== 'verified-on-held-records');
    let status = 'verified-on-held-records';
    if (!currentCheck) status = history.length ? 'stale' : 'missing-check';
    else if (currentCheck.verdict !== 'pass') status = 'findings';
    else if (pendingDependencies.length) status = 'dependency-pending';
    results.set(node.id, { id: node.id, owner: node.owner, scopeSha256: node.currentScope,
      scopeChanged: node.currentScope !== node.priorScope, staleLocators: [...node.locatorChanges.values()], history,
      pendingDependencies, status, freshCheckRequired: !currentCheck || currentCheck.verdict !== 'pass' });
  }
  return [...results.values()];
}

// Choose the first preordered, single-factor check whose predictions differ.
// An observed result changes only the handoff for the explanation under test.
export function retestHandoff({ observation, hypotheses, candidates }) {
  requireRecord(text(observation) && list(hypotheses, 2) && hypotheses.length === 2 &&
    hypotheses.every(row => id(row?.id) && id(row.factor) && text(row.rationale)) &&
    unique(hypotheses.map(row => row.id)) && unique(hypotheses.map(row => row.factor)) && list(candidates, 8), 'retest handoff');
  const selected = candidates.find(row => hypotheses.some(hypothesis => row?.changes === hypothesis.factor) &&
    hypotheses.some(hypothesis => row.holds === hypothesis.factor) && row.changes !== row.holds &&
    list(row.predictions, 2) && row.predictions.length === 2 && row.predictions.every(outcome => text(outcome)) &&
    unique(row.predictions) && text(row.measure) && (row.observed === null || text(row.observed)));
  const check = selected ? { changes: selected.changes, holds: selected.holds, measure: selected.measure,
    predictions: hypotheses.map((row, i) => ({ id: row.id, outcome: selected.predictions[i] })), observed: selected.observed } : null;
  return { observation, check, hypotheses: hypotheses.map((row, i) => ({ ...row,
    status: row.factor !== check?.changes ? 'open-untested' : check.observed === null ? 'open-awaiting-result' :
      check.observed === selected.predictions[i] ? 'consistent-with-retest' : 'open-not-supported-by-retest' })) };
}

// Fixture-only classification. A matched observation is not a delivery assertion.
export function classifyRecipientEvidence({ bytes, expectedSha256, recipient, observation }) {
  requireRecord(Buffer.isBuffer(bytes) && bytes.length <= 1024 * 1024 && digest(expectedSha256) && id(recipient), 'local copy');
  requireRecord(observation === null || (['relay', 'direct-read'].includes(observation?.kind) &&
    id(observation.recipient) && digest(observation.sha256) && typeof observation.permitted === 'boolean' &&
    typeof observation.checked === 'boolean'), 'access observation');
  const sha256 = hash(bytes);
  const localCopy = sha256 === expectedSha256 ? 'verified' : 'digest-mismatch';
  let reason = null;
  if (localCopy !== 'verified') reason = 'local-digest-mismatch';
  else if (!observation) reason = 'missing-observation';
  else if (observation.kind === 'relay') reason = 'relay-only';
  else if (observation.recipient !== recipient) reason = 'recipient-mismatch';
  else if (observation.sha256 !== expectedSha256) reason = 'revision-mismatch';
  else if (!observation.permitted || !observation.checked) reason = 'observation-not-permitted-or-unchecked';
  return { sha256, localCopy, intendedRecipient: recipient, observation: observation && { ...observation },
    currentAccess: reason ? 'unverified' : 'matching-fixture-observation', delivery: 'unconfirmed', reason };
}
