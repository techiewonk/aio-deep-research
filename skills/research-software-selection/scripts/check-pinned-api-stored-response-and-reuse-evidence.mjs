import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

// All inputs are inert fixture records. A match is evidence within those records only.
export function checkPinnedApi(snapshots, { packageId, revision, kind, symbol, signature }) {
  const exact = snapshots.filter(row => row.packageId === packageId && row.revision === revision);
  if (exact.length !== 1) return { status: 'blocked', evidence: exact.length ? 'ambiguous-pin' : 'unknown-pin' };
  const entries = kind === 'import' ? 'exports' : kind === 'call' ? 'signatures' : null;
  if (!entries) throw new TypeError('Expected import or call');
  if (!Object.hasOwn(exact[0], entries)) return { status: 'blocked', evidence: 'unknown-extract' };
  const matches = row => Object.hasOwn(row, entries) && (kind === 'import'
    ? row.exports.includes(symbol)
    : signature !== undefined && Object.hasOwn(row.signatures, symbol) && row.signatures[symbol] === signature);
  if (matches(exact[0])) return { status: 'verified', evidence: 'pinned-extract', revision };
  if (kind === 'call' && Object.hasOwn(exact[0].signatures, symbol)) {
    return { status: 'blocked', evidence: 'signature-not-verified', revision };
  }
  const otherRevisions = [...new Set(snapshots.filter(row => row.packageId === packageId
    && row.revision !== revision && matches(row)).map(row => row.revision))].sort();
  return { status: 'blocked', evidence: otherRevisions.length ? 'other-revision-only' : 'absent-from-extract', revision, otherRevisions };
}

const count = value => Number.isSafeInteger(value) && value >= 0;
const check = (known, matches) => !known ? 'unknown' : matches ? 'verified' : 'failed';

export function projectMemory({ weightMiB, cacheMiBPerToken, headroomMiB, budgetMiB, contexts, observedPeakMiB }) {
  const observed = observedPeakMiB == null ? { status: 'unknown' }
    : count(observedPeakMiB) ? { status: 'verified', peakMiB: observedPeakMiB } : { status: 'failed' };
  const projected = contexts.map(tokens => {
    const inputs = [weightMiB, cacheMiBPerToken, headroomMiB, budgetMiB, tokens];
    if (inputs.some(value => value == null)) return { tokens, fit: 'unknown' };
    if (!inputs.every(count)) return { tokens, fit: 'failed' };
    const cacheMiB = cacheMiBPerToken * tokens;
    const totalMiB = weightMiB + cacheMiB + headroomMiB;
    if (![cacheMiB, totalMiB].every(count)) return { tokens, fit: 'failed' };
    return { tokens, weightMiB, cacheMiB, headroomMiB, totalMiB, budgetMiB, fit: totalMiB <= budgetMiB ? 'fits' : 'exceeds' };
  });
  return { projected, observed };
}

export function checkStoredResponse({ expected, artifact, response, memory }) {
  const digest = typeof artifact?.bytes === 'string' ? createHash('sha256').update(artifact.bytes, 'utf8').digest('hex') : null;
  const checks = {
    digest: check(digest !== null && typeof expected.digest === 'string', digest === expected.digest),
    quantization: check(typeof artifact?.quantization === 'string' && typeof expected.quantization === 'string',
      artifact?.quantization === expected.quantization),
    response: check(response != null, response?.status === 'ok' && Array.isArray(response.labels)
      && response.labels.length > 0 && response.labels.every(item => typeof item === 'string' && item.trim() !== '')),
  };
  const resources = projectMemory(memory);
  return { fixtureReady: Object.values(checks).every(status => status === 'verified')
    && resources.projected.length > 0 && resources.projected.every(row => row.fit === 'fits'),
  checks, digest, memory: resources };
}

export function auditLibrary({ baseline, proposed, rollback }) {
  const keyed = rows => {
    if (!Array.isArray(rows)) return null;
    const index = new Map();
    for (const row of rows) {
      if (typeof row?.key !== 'string' || !row.key || index.has(row.key)) return null;
      index.set(row.key, row);
    }
    return index;
  };
  const before = keyed(baseline.rows);
  const compare = rows => {
    const after = keyed(rows);
    if (!before || !after) return { status: rows == null ? 'unknown' : 'failed' };
    const removed = [...before.keys()].filter(key => !after.has(key)).sort();
    const added = [...after.keys()].filter(key => !before.has(key)).sort();
    const changed = [...before.keys()].filter(key => after.has(key) && !isDeepStrictEqual(before.get(key), after.get(key))).sort();
    return { status: removed.length || added.length || changed.length ? 'failed' : 'verified', removed, added, changed };
  };
  const proposedExport = compare(proposed.rows);
  const versions = proposed.supportedLibraryVersions;
  const compatible = versions == null || baseline.libraryVersion == null ? 'unknown'
    : Array.isArray(versions) && typeof baseline.libraryVersion === 'string' && versions.includes(baseline.libraryVersion)
      ? 'verified' : 'failed';
  const rollbackExport = compare(rollback?.rows);
  const rollbackAddon = check(typeof rollback?.addonVersion === 'string' && typeof baseline.addonVersion === 'string',
    rollback?.addonVersion === baseline.addonVersion);
  return { rollout: proposedExport.status === 'verified' && compatible === 'verified' ? 'fixture-pass' : 'hold',
    proposedExport, compatible, rollbackExport, rollbackAddon,
    rollback: rollbackExport.status === 'verified' && rollbackAddon === 'verified' ? 'fixture-match' : 'unverified' };
}

export function retentionDecisionNote(left, right, owner) {
  const pinned = clause => [clause?.spec, clause?.revision, clause?.clause, clause?.text, clause?.scope]
    .every(value => typeof value === 'string' && value.trim() !== '') && count(clause.days);
  if (!pinned(left) || !pinned(right) || left.scope !== right.scope
    || (left.spec === right.spec && left.revision === right.revision && left.clause === right.clause)) {
    return { status: 'unknown', decision: null };
  }
  if (left.days === right.days) return { status: 'no-conflict-in-fixture', decision: null };
  return { status: 'conflict', facts: [left, right].map(({ spec, revision, clause, text }) => ({ spec, revision, clause, text })),
    consequence: { status: 'inferred', text: 'One fixed retention duration cannot meet both exact-duration clauses for this scope.' },
    question: { status: 'unresolved', owner: owner ?? null, text: 'Which clause governs retention for this scope?' }, decision: null };
}

export function rankReuseCandidates(candidates, implementingFiles, technique) {
  const present = value => typeof value === 'string' && value.trim() !== '';
  return candidates.map(row => {
    const matches = present(row.paperRevision) && row.technique === technique ? implementingFiles.filter(file =>
      present(row.repository) && present(row.revision) && present(row.path) && present(file.locator)
      && file.repository === row.repository && file.revision === row.revision && file.path === row.path
      && file.technique === technique && file.paperRevision === row.paperRevision) : [];
    const pin = matches.length === 1 ? matches[0] : null;
    return { id: row.id, paperRevision: row.paperRevision, status: pin ? 'pinned-fixture-match' : 'unverified',
      pin: pin && { repository: pin.repository, revision: pin.revision, path: pin.path, locator: pin.locator } };
  }).sort((a, b) => Number(b.pin !== null) - Number(a.pin !== null));
}
