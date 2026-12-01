import { createHash, randomUUID } from 'node:crypto';
import { linkSync, lstatSync, opendirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const LIMIT = 64;
function bounded(rows) {
  if (!Array.isArray(rows) || rows.length > LIMIT) throw new TypeError('Expected at most 64 records');
  return rows;
}

// A caller supplies an exact allowlist and a reader over its declared synthetic notes.
export function inventory({ allowed, manifest, sources, references, merge }) {
  const scope = new Set(bounded(allowed));
  const names = new Set(bounded(manifest));
  const read = references.read;
  const missing = [], excluded = [], byDigest = new Map();
  const present = new Set();
  for (const path of names) {
    if (!scope.has(path)) { excluded.push(path); continue; }
    const bytes = read(path);
    if (bytes === undefined) { missing.push(path); continue; }
    if (!Buffer.isBuffer(bytes) || bytes.length > 65536) throw new TypeError('Expected bounded note bytes');
    present.add(path);
    const key = sha(bytes);
    if (!byDigest.has(key)) byDigest.set(key, []);
    byDigest.get(key).push(path);
  }
  const duplicates = [...byDigest].filter(([, paths]) => paths.length > 1)
    .map(([sha256, paths]) => ({ sha256, paths }));
  const plan = merge && present.has(merge.destination) && bounded(merge.findings).length &&
    merge.findings.every(row => row.path !== merge.destination && present.has(row.path) &&
      typeof row.locator === 'string' && row.locator.length > 0 && row.locator.length <= 128)
    ? { destination: merge.destination, findings: merge.findings.map(({ path, locator, finding }) => ({ path, locator, finding })),
        state: 'proposed', retainOriginals: true }
    : null;
  return { missing, excluded, duplicates,
    backlog: bounded(sources).filter(row => row.indexed === false).map(row => row.path),
    dangling: bounded(references.links).filter(row => present.has(row.from) && missing.includes(row.target)),
    merge: plan };
}

export function resumeQueries(queries, screening, exports) {
  return {
    queries: bounded(queries).map(({ id, state }) => ({ id, action: state === 'completed' ? 'skip' : 'keep-open' })),
    screening: bounded(screening).map(({ id, exportId, sha256 }) => ({ id,
      action: !digest(exports.get(exportId)) || !digest(sha256) || exports.get(exportId) !== sha256 ? 'reopen' : 'unchanged' })),
  };
}

// This checks binding of supplied records only; it does not authenticate a reviewer.
export function batchGate({ batch, inputSha256, review }) {
  const exact = digest(inputSha256) && review?.batch === batch && review?.inputSha256 === inputSha256;
  const next = exact && review.decision === 'continue' ? 'eligible-for-handoff' : 'unstarted';
  return { next, reason: !review ? 'missing-review' : !exact ? 'review-binding-mismatch' :
    next === 'unstarted' ? 'review-does-not-clear' : null };
}

export function attemptGate({ id, launched, terminalReceipt, disposition }) {
  const tied = record => record?.attemptId === id && digest(record.sha256);
  if (launched === true && !tied(terminalReceipt) && !tied(disposition)) {
    return { state: 'recovery-required', inspectAttempt: id, duplicateLaunch: 'blocked' };
  }
  return { state: 'review-records', inspectAttempt: id, duplicateLaunch: 'not-authorized' };
}

export function manuscript({ revision, bindings, current, priorDecisions, priorBuild, approvedMethods,
  resultsPresent, submissionAuthority, owner }) {
  const held = bounded(bindings).filter(({ input, sha256 }) => !digest(sha256) || current.get(input) !== sha256);
  const next = [];
  if (!approvedMethods) next.push({ action: 'review-methods', owner, scope: 'methods' });
  if (!resultsPresent) next.push({ action: 'supply-results', owner, scope: 'results' });
  for (const { input, review } of held) next.push({ action: review, owner, scope: input });
  return { revision, priorDecisions: bounded(priorDecisions).slice(),
    held: held.map(({ input, review }) => ({ input, review, state: 'reopened' })),
    priorBuild: priorBuild ? { receipt: priorBuild, state: 'historical' } : null,
    resultsDrafting: resultsPresent && approvedMethods && !held.length ? 'eligible-for-review' : 'blocked',
    submission: submissionAuthority?.revision === revision && revision && digest(submissionAuthority.sha256) && !held.length &&
      resultsPresent && approvedMethods ? 'eligible-for-handoff' : 'blocked', next };
}

export function cleanupPlan(files, references) {
  const used = new Set(bounded(references));
  return bounded(files).map(({ path, role }) => ({ path,
    action: role === 'scratch' && !used.has(path) ? 'review' : 'keep' }));
}

export function recoveryTriage({ checkpoint, artifacts }) {
  const facts = bounded(artifacts).filter(row => digest(row.sha256) && row.revision).map(row => ({ ...row }));
  let revision;
  if (Buffer.isBuffer(checkpoint) && checkpoint.length <= 65536) {
    try {
      const recorded = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(checkpoint));
      if (recorded?.state === 'complete' && typeof recorded.revision === 'string' && recorded.revision) revision = recorded.revision;
    } catch { /* Truncated or invalid bytes supply no checkpoint revision. */ }
  }
  const conflict = new Set([...facts.map(row => row.revision), ...(revision ? [revision] : [])]).size > 1;
  const unknowns = [...(!revision ? ['checkpoint-state'] : []), ...(conflict ? ['authoritative-revision'] : [])];
  return { facts, unknowns, replay: 'blocked', closure: 'blocked' };
}

// The exact baseline is supplied before the exercise. Neither restoration nor approval is performed here.
export function recoveryExercise({ checkpointName, baseline, read, preventionOwner }) {
  if (read(checkpointName) === undefined) return { state: 'stop', reason: 'checkpoint-missing' };
  const issues = bounded(baseline).flatMap(({ name, sha256 }) => {
    const bytes = read(name);
    if (bytes === undefined) return [{ name, reason: 'missing' }];
    if (!Buffer.isBuffer(bytes) || bytes.length > 65536 || !digest(sha256) || sha(bytes) !== sha256) {
      return [{ name, reason: 'changed-or-unreadable' }];
    }
    return [];
  });
  return { state: issues.length ? 'stop' : 'baseline-matched', issues,
    preventionRetest: { owner: preventionOwner, state: 'open' } };
}

// Only for a caller-owned synthetic fixture directory with no concurrent external writers.
// Publish complete bytes for one operation via an exclusive link, never overwrite an existing receipt.
export function reconcileReceipt(root, operationId, bytes) {
  if (typeof operationId !== 'string' || !/^toy-[a-z0-9-]{1,40}$/.test(operationId) ||
      !Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 65536) throw new TypeError('Invalid synthetic receipt');
  const finalName = `${operationId}.receipt`;
  const final = join(root, finalName);
  const stat = path => lstatSync(path, { throwIfNoEntry: false });
  const abandoned = [];
  const directory = opendirSync(root);
  try {
    let entry, count = 0;
    while ((entry = directory.readSync()) !== null) {
      if (++count > LIMIT) throw new RangeError('Fixture contains more than 64 entries');
      const suffix = entry.name.slice(operationId.length + 1);
      if (entry.name.startsWith(`${operationId}-`) &&
          /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.stage$/.test(suffix)) abandoned.push(entry.name);
    }
  } finally { directory.closeSync(); }
  abandoned.sort();
  if (!stat(final)) {
    const staged = join(root, `${operationId}-${randomUUID()}.stage`);
    writeFileSync(staged, bytes, { flag: 'wx' });
    try { linkSync(staged, final); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    finally { unlinkSync(staged); }
  }
  const current = stat(final);
  if (!current?.isFile() || current.size !== bytes.length || !readFileSync(final).equals(bytes)) {
    return { state: 'conflict', abandoned };
  }
  return { state: 'matched', receipt: finalName, sha256: sha(bytes), abandoned };
}
