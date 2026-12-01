import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isBytes = value => typeof value === 'string' || Buffer.isBuffer(value);
const isDigest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
function itemIds(values) {
  if (!Array.isArray(values) || !values.length) return null;
  const distinct = new Set();
  for (const value of values) {
    if (typeof value !== 'string' || !value || value !== value.trim() || distinct.has(value)) return null;
    distinct.add(value);
  }
  return distinct;
}

// These are already extracted instruction bytes and recorded evidence, not a build or an evaluator.
export function reviewPromotion({ candidate, evaluated, archives, replay, validation, priorDigest }) {
  const issues = [];
  const instructionsSha256 = isBytes(candidate?.instructions) ? sha256(candidate.instructions) : null;
  if (!isDigest(priorDigest)) issues.push({ code: 'prior-digest-missing' });
  if (!instructionsSha256 || instructionsSha256 !== evaluated?.instructionsSha256) {
    issues.push({ code: 'instructions-evidence-stale' });
  }
  if (!isDigest(candidate?.dependenciesSha256) || candidate.dependenciesSha256 !== evaluated?.dependenciesSha256) {
    issues.push({ code: 'dependency-evidence-stale' });
  }
  if (replay?.passed !== true) issues.push({ code: 'replay-not-passing' });
  if (validation?.passed !== true || validation?.frozen !== true) issues.push({ code: 'frozen-validation-not-passing' });
  const replayIds = itemIds(replay?.itemIds);
  const validationIds = itemIds(validation?.itemIds);
  if (!replayIds || !validationIds) issues.push({ code: 'split-evidence-missing-or-invalid' });
  else if ([...validationIds].some(id => replayIds.has(id))) issues.push({ code: 'validation-item-reused' });
  if (!Array.isArray(archives) || !archives.length) issues.push({ code: 'archive-evidence-missing' });
  else for (const [index, archive] of archives.entries()) {
    if (!isBytes(archive?.instructions)) issues.push({ code: 'archive-instructions-missing', index });
    else if (sha256(archive.instructions) !== evaluated?.instructionsSha256) {
      issues.push({ code: 'archive-instructions-mismatch', index });
    }
  }
  const missesDeclined = count(replay?.beforeMisses) && count(replay?.afterMisses) && replay.afterMisses < replay.beforeMisses;
  return {
    verdict: issues.length ? 'withheld' : 'eligible-for-review',
    maintenanceVerdict: !issues.length && missesDeclined ? 'eligible-for-review' : 'withheld',
    missesDeclined,
    retainedPriorDigest: isDigest(priorDigest) ? priorDigest : null,
    issues,
  };
}

const textRows = rows => Array.isArray(rows) && rows.length > 0 && Array.from(rows).every(row => typeof row === 'string');
const fixtureRevision = value => sha256(JSON.stringify(value));
const dummyMarker = /\bTOY_(?:SECRET|LAB)_[A-Z0-9_]+\b/u;

// Scope and positional locators are generated here; no caller-supplied labels or excerpts are returned.
export function reviewDisclosure({ tree, history, bundle, expectedBundleRevision }) {
  const findings = { tree: [], history: [], prose: [], metadata: [] };
  const issues = [];
  const scan = (scope, revision, rows, snapshotIndex) => {
    rows.forEach((row, entryIndex) => {
      if (dummyMarker.test(row)) findings[scope].push({ scope, revision, snapshotIndex, entryIndex, code: 'dummy-marker' });
    });
  };
  if (textRows(tree)) scan('tree', fixtureRevision(['tree', tree]), tree, 0);
  else issues.push('tree-evidence-missing');
  if (!Array.isArray(history) || !history.length) issues.push('history-evidence-missing');
  else for (const [index, rows] of history.entries()) {
    if (textRows(rows)) scan('history', fixtureRevision(['history', rows]), rows, index);
    else issues.push('historical-snapshot-invalid');
  }
  let bundleRevision = null;
  if (textRows(bundle?.prose) && textRows(bundle?.metadata)) {
    bundleRevision = fixtureRevision(['bundle', bundle.prose, bundle.metadata]);
    scan('prose', bundleRevision, bundle.prose, 0);
    scan('metadata', bundleRevision, bundle.metadata, 0);
  } else issues.push('bundle-evidence-missing');
  if (!isDigest(expectedBundleRevision) || expectedBundleRevision !== bundleRevision) issues.push('bundle-revision-unverified');
  if (Object.values(findings).some(rows => rows.length)) issues.push('dummy-markers-present');
  return { readiness: issues.length ? 'blocked' : 'fixture-clean', bundleRevision, findings, issues };
}

const bumpLevels = ['none', 'patch', 'minor', 'major'];
const changeLevels = new Map([['docs', 0], ['fix', 1], ['feature', 2], ['breaking', 3]]);

// This operates on a declared synthetic linear range, not a repository or a commit-message parser.
export function reviewReleaseNotes({ base, head, changes, proposedBump }) {
  const invalid = { status: 'range-unverified', recommendation: null, underreported: null, draft: [] };
  const proposedLevel = bumpLevels.indexOf(proposedBump);
  if (!isDigest(base) || !isDigest(head) || !Array.isArray(changes) || !changes.length || proposedLevel < 0) return invalid;
  let parent = base;
  let level = 0;
  const seen = new Set([base]);
  const draft = [];
  for (const change of changes) {
    const nextLevel = changeLevels.get(change?.kind);
    if (!isDigest(change?.revision) || seen.has(change.revision) || change.parent !== parent || nextLevel === undefined ||
        typeof change.summary !== 'string' || !change.summary.trim()) return invalid;
    parent = change.revision;
    seen.add(parent);
    level = Math.max(level, nextLevel);
    draft.push({ revision: parent, kind: change.kind, note: change.summary });
  }
  if (parent !== head) return invalid;
  return { status: 'draft-only', range: { base, head }, recommendation: bumpLevels[level], underreported: proposedLevel < level, draft };
}
