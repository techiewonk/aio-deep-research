// Preview screening changes without writing to a ledger or applying decisions.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { parsePinnedRecord } from './check-revision-bound-slice-evidence.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const id = x => typeof x === 'string' && /^[a-zA-Z0-9][\w.-]{0,79}$/.test(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const copy = x => structuredClone(x);
function check(ok, message) { if (!ok) throw new TypeError(message); }
function index(rows, valid) {
  check(Array.isArray(rows), 'Expected a row list');
  const byId = new Map();
  for (const row of rows) {
    check(row && id(row.id) && !byId.has(row.id) && valid(row), 'Invalid or duplicate row');
    byId.set(row.id, row);
  }
  return byId;
}
const boundedId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/u.test(value) && !/\s/u.test(value);
function need(condition, message) { if (!condition) throw new TypeError(message); }

// Keep existing decisions and accept only the first incoming row for each new ID.
function mergeNewRows(existingIds, entries) {
  const seen = new Set(existingIds);
  const additions = [];
  let duplicates = 0;
  for (const entry of entries) {
    if (seen.has(entry.id)) duplicates++;
    else {
      seen.add(entry.id);
      additions.push(entry);
    }
  }
  return { additions, duplicates };
}

function* labelEntries(rows) {
  for (const { id, label } of rows) yield { id, label };
}

function* scoredEntries(rows) {
  for (const { id, score } of rows) yield { id, score, decision: 'pending' };
}

// Pure preview: validate the entire input before computing a deduplicated ledger proposal.
export function screenImportPreview(ledger, rows) {
  const valid = row => row && id(row.id) && text(row.label);
  const known = index(ledger, valid);
  if (!Array.isArray(rows) || !Array.from(rows).every(valid)) return { status: 'malformed', ledger: copy(ledger) };
  const proposed = copy(ledger);
  const { additions } = mergeNewRows(known.keys(), labelEntries(rows));
  for (const entry of additions) proposed.push(entry);
  return { status: 'preview-only', ledger: proposed };
}

function screeningRows(rows, existing = false) {
  // Imported rows may repeat IDs; an existing ledger may not.
  need(Array.isArray(rows) && rows.length <= 32, 'Invalid screening row count.');
  const fields = existing ? ['id', 'score', 'decision'] : ['id', 'score'];
  for (const row of rows) {
    need(row && Object.keys(row).length === fields.length && fields.every(key => Object.hasOwn(row, key)) &&
      boundedId(row.id) && Number.isSafeInteger(row.score) && (!existing || ['pending', 'include', 'exclude'].includes(row.decision)),
    'Invalid screening row.');
  }
  if (existing) need(new Set(rows.map(row => row.id)).size === rows.length, 'Duplicate ledger IDs.');
  return rows;
}

// Produces a fresh candidate in memory. It never commits or applies screening decisions.
export function parseScreeningLedger(bytes, sha256) {
  return screeningRows(parsePinnedRecord(bytes, sha256), true);
}

export function stageScreeningImport({ ledgerBytes, ledgerSha256, importBytes, importSha256, scope, signoff = null }) {
  need(boundedId(scope?.id) && boundedId(scope.owner) && boundedId(scope.revision), 'Invalid import scope.');
  const existing = parseScreeningLedger(ledgerBytes, ledgerSha256);
  const brief = {
    goal: { id: 'deduplicate-records', measure: 'one-row-per-id' },
    nonGoal: { id: 'automated-exclusion', allowed: false },
  };
  const invalidImport = () => ({ status: 'invalid-import', brief, candidateBytes: Buffer.from(ledgerBytes), scopeMatch: false });
  let rows;
  try { rows = screeningRows(parsePinnedRecord(importBytes, importSha256)); } catch { return invalidImport(); }
  const { additions, duplicates } = mergeNewRows(existing.map(row => row.id), scoredEntries(rows));
  if (existing.length + additions.length > 32) return invalidImport();
  const candidateBytes = json([...existing, ...additions]);
  const signoffRequired = { id: scope.id, owner: scope.owner, revision: scope.revision, ledgerSha256, importSha256,
    candidateSha256: sha(candidateBytes), decision: 'approve-screening-import' };
  return { status: 'held-for-scoped-owner-signoff', brief, candidateBytes, duplicates, added: additions.length,
    signoffRequired, scopeMatch: isDeepStrictEqual(signoff, signoffRequired) };
}

// Frozen reference: run the local fixture import, derive all top-scoring IDs, and check the pinned oracle.
export function reviewSliceParity({ fixtureBytes, fixtureSha256, productionFindingIds, owner, dependent }) {
  const fixture = parsePinnedRecord(fixtureBytes, fixtureSha256);
  need(boundedId(fixture?.id) && boundedId(fixture.revision) && boundedId(owner) && boundedId(dependent?.id) && boundedId(dependent.reviewer) &&
    typeof dependent.available === 'boolean', 'Invalid slice binding.');
  const imported = json(fixture.rows);
  const empty = json([]);
  const staged = stageScreeningImport({ ledgerBytes: empty, ledgerSha256: sha(empty), importBytes: imported,
    importSha256: sha(imported), scope: { id: fixture.id, revision: fixture.revision, owner } });
  need(staged.status === 'held-for-scoped-owner-signoff', 'Invalid fixture import.');
  const rows = JSON.parse(staged.candidateBytes.toString('utf8'));
  need(rows.length > 0, 'Empty fixture.');
  const max = Math.max(...rows.map(row => row.score));
  const fixtureResult = rows.filter(row => row.score === max).map(row => row.id).sort();
  const ids = values => {
    need(Array.isArray(values) && values.length <= 32 && values.every(boundedId), 'Invalid finding IDs.');
    return [...values].sort();
  };
  need(isDeepStrictEqual(ids(fixture.expectedFindingIds), fixtureResult), 'Frozen oracle disagrees with fixture result.');
  const observed = ids(productionFindingIds);
  const parity = isDeepStrictEqual(observed, fixtureResult);
  const missing = fixtureResult.filter(value => !observed.includes(value));
  const holds = [...(parity ? [] : ['parity-blocked']), ...(dependent.available ? [] : ['reviewer-unavailable'])];
  return { fixture: { id: fixture.id, revision: fixture.revision, sha256: fixtureSha256 }, fixtureResult, observed,
    parity: parity ? 'matches' : 'blocked',
    pickup: parity ? null : { owner, action: 'restore exact top-score tie set and rerun pinned fixture', missing },
    dependent: { id: dependent.id, reviewer: dependent.reviewer, status: holds.length ? 'deferred' : 'checks-match', holds } };
}
