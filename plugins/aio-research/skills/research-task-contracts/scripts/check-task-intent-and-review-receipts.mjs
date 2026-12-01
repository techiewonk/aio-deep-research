// Pure comparisons for the bounded synthetic task-contract example, not an authorization API.
import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sameList = (left, right) => left.length === right.length && left.every((v, i) => v === right[i]);

export function reviewIntent(contract, plan, receipt) {
  const { owner, note } = contract;
  const conforms = contract.planId === plan.id && receipt.planId === plan.id &&
    sameList(plan.inputs, contract.inputs) && sameList(receipt.inputs, plan.inputs) &&
    sameList(receipt.writePaths, plan.writePaths) && sameList(receipt.deliverables, plan.deliverables);
  const ownerNote = note?.author === owner && note.origin === 'owner-note' ? note : null;
  const excludedPaths = ownerNote ? plan.writePaths.filter(path => !ownerNote.writePaths.includes(path)) : [];
  const unavailableOwnerEvidence = plan.deliverables.filter(item => !ownerNote?.deliverables.includes(item));
  return { conforms, scope: excludedPaths.length ? 'outside-scope' :
    !ownerNote || unavailableOwnerEvidence.length ? 'owner-evidence-unavailable' : 'within-declared-scope',
  excludedPaths, unavailableOwnerEvidence, owner };
}

export function compareRestatements(contract, deliverable) {
  const observations = contract.restatements.filter(row => row.deliverable === deliverable);
  const independent = observations.length === 2 && observations[0].author !== observations[1].author &&
    observations[0].origin !== observations[1].origin && observations.every(row => row.origin !== 'plan');
  const discrepancy = independent && !sameList(...observations.map(row => [...new Set(row.population)].sort()));
  return { independent, observations: structuredClone(observations), discrepancy,
    confirmation: 'owner-only', owner: contract.owner };
}

export function preflight(expected, workspace) {
  const differences = [];
  for (const field of ['repo', 'base']) {
    if (expected[field] !== workspace[field]) {
      differences.push({ field, expected: expected[field], observed: workspace[field] });
    }
  }
  for (const field of ['isolated', 'clean']) {
    if (workspace[field] !== true) differences.push({ field, expected: true, observed: workspace[field] });
  }
  return { status: differences.length ? 'stop-before-changes' : 'review-only', differences,
    writeAuthority: false, landAuthority: false, releaseAuthority: false };
}

export function reviewReturn(expected, workspace, returnedPaths) {
  const checkout = preflight(expected, workspace);
  const outsideScope = returnedPaths.filter(path => !expected.writePaths.includes(path));
  return { checkout, outsideScope,
    status: outsideScope.length || checkout.differences.length ? 'handoff-withheld' : 'review-only' };
}

function bindUnit(templateId, { key, owner, scope, acceptance, artifact }) {
  const id = `${templateId}/${key}`;
  const artifactSha256 = sha256(artifact);
  const revision = sha256(JSON.stringify([id, owner, scope, acceptance, artifactSha256]));
  return { id, templateId, key, owner, scope, acceptance, artifact, artifactSha256, revision };
}

export function instantiate(template) {
  return template.units.map(unit => bindUnit(template.id, unit));
}

export function amend(units, { key, scope, artifact }) {
  return units.map(unit => unit.key === key ? bindUnit(unit.templateId, { ...unit, scope, artifact }) : unit);
}

export function reviewGates(units, receipts, observedBytesById) {
  const gates = units.map(({ id, owner, revision, artifactSha256 }) => {
    const receipt = receipts.get(id);
    const byteMatch = observedBytesById.has(id) && sha256(observedBytesById.get(id)) === artifactSha256;
    const receiptState = !receipt ? 'missing' : receipt.revision !== revision ||
      receipt.artifactSha256 !== artifactSha256 || receipt.owner !== owner ? 'stale' : 'current';
    const current = receiptState === 'current' && receipt.decision === 'approved' && byteMatch;
    return { id, owner, revision, artifactSha256, byteMatch, receiptState,
      state: current ? 'current' : 'owner-review-required' };
  });
  return { gates, nextBatch: gates.every(gate => gate.state === 'current') ? 'review-only' : 'blocked',
    releaseAuthority: false };
}
