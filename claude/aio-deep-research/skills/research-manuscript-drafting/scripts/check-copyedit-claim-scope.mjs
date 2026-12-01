import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const copyeditTool = new URL('./verify-copyedit.mjs', import.meta.url);
const claimTool = new URL('../../research-claim-audit/scripts/claim-coverage.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const byteOffset = n => Number.isSafeInteger(n) && n >= 0;
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

function read(path) {
  if (!lstatSync(path).isFile()) throw new Error('Select regular local files.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    if (!stat.isFile() || size > 1024 * 1024) throw new Error('Select regular local files up to 1 MiB.');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    if (offset !== size) throw new Error('An input changed size while reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function readRecord(bytes, reviver) {
  const raw = decode(bytes);
  const result = JSON.parse(raw, reviver);
  const stack = [];
  // JSON.parse validates syntax first. Match escaped strings as whole tokens so
  // punctuation in wording cannot be mistaken for structure.
  for (const [token, key] of raw.matchAll(/("(?:\\.|[^"\\])*"\s*:)|"(?:\\.|[^"\\])*"|[{}\[\]]/gs)) {
    if (key) {
      const name = JSON.parse(key.slice(0, -1));
      if (stack.at(-1).has(name)) throw new Error('Duplicate JSON object key.');
      stack.at(-1).add(name);
    } else if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
  }
  return result;
}

function checkWith(tool, args, statuses) {
  const child = spawnSync(process.execPath, [fileURLToPath(tool), ...args], {
    encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  });
  if (child.error || ![0, 1].includes(child.status) || !child.stdout) {
    throw new Error(`${tool.pathname.split('/').at(-1)} could not verify its inputs.`);
  }
  const report = JSON.parse(child.stdout);
  if (report.schemaVersion !== 1 || report.status !== statuses[child.status]) throw new Error('Unexpected verifier report.');
  return report;
}

function check(sourcePath, candidatePath, editsPath, scopePath, claimsPath) {
  const source = read(sourcePath);
  const candidate = read(candidatePath);
  const editBytes = read(editsPath);
  const scopeBytes = read(scopePath);
  const scope = readRecord(scopeBytes, (key, value, context) => {
    if (['start', 'end', 'claimStart'].includes(key) && typeof value === 'number' && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error('Scope offsets require exact nonnegative integer tokens.');
    }
    return value;
  });
  const sourceSha256 = sha(source);
  const candidateSha256 = sha(candidate);
  const worklistSha256 = sha(editBytes);
  const span = scope?.resultsSpan;
  if (scope?.kind !== 'copyedit-claim-scope' || scope.schemaVersion !== 1 ||
      !byteOffset(span?.start) || !byteOffset(span.end) || span.end <= span.start || span.end > source.length ||
      !Array.isArray(scope.meaningDecisions) || scope.meaningDecisions.length > 256) {
    throw new Error('Expected a version 1 copyedit claim scope with a bounded Results span and meaning decisions.');
  }
  if (scope.sourceSha256 !== sourceSha256 || scope.worklistSha256 !== worklistSha256) {
    throw new Error('Scope decisions do not pin the exact source and copyedit worklist.');
  }

  const copyedit = checkWith(copyeditTool, [sourcePath, candidatePath, editsPath], ['declared-copyedits-match', 'not-ready']);
  if (copyedit.sourceSha256 !== sourceSha256 || copyedit.candidateSha256 !== candidateSha256 || copyedit.worklistSha256 !== worklistSha256) {
    throw new Error('Copyedit inputs changed during verification.');
  }
  const edits = readRecord(editBytes).edits;
  const changed = new Set(edits.filter(edit => edit.decision === 'approved' && edit.before !== edit.after).map(edit => edit.id));
  const decisions = new Map();
  const claimIds = new Set();
  for (const row of scope.meaningDecisions) {
    if (!changed.has(row?.editId) || decisions.has(row.editId) || !identifier(row.reviewerId) ||
        !['wording-only', 'substantive'].includes(row.meaning)) throw new Error('Invalid or duplicate meaning decision for a changed edit.');
    if (row.meaning === 'substantive') {
      if (!identifier(row.claimId) || claimIds.has(row.claimId) || !byteOffset(row.claimStart)) {
        throw new Error('Each substantive edit requires a distinct claim ID and a candidate byte offset.');
      }
      claimIds.add(row.claimId);
    }
    decisions.set(row.editId, row);
  }

  let claimCoverage = null;
  let claimRows = new Map();
  if (claimsPath) {
    const claimBytes = read(claimsPath);
    const work = readRecord(claimBytes);
    if (work?.manuscriptRevision !== candidateSha256) throw new Error('Claim worklist must pin the exact candidate SHA-256.');
    if (!Array.isArray(work.claims) || !Array.isArray(work.reviews) || work.claims.length > 256 || work.reviews.length > 1024) {
      throw new Error('Expected a claim worklist with at most 256 claims and 1024 reviews.');
    }
    const reviewKeys = new Set();
    for (const review of work.reviews) {
      const key = JSON.stringify([review?.claimId, review?.evidenceId, review?.reviewerId]);
      if (reviewKeys.has(key)) throw new Error('Duplicate claim/evidence/reviewer decision key.');
      reviewKeys.add(key);
    }
    claimCoverage = checkWith(claimTool, [claimsPath], ['coverage-recorded', 'not-ready']);
    if (claimCoverage.inputSha256 !== sha(claimBytes) || claimCoverage.manuscriptRevision !== candidateSha256) {
      throw new Error('Claim worklist changed during verification.');
    }
    claimRows = new Map(work.claims.map((row, i) => [row.id, { text: row.text, status: claimCoverage.claims[i].status }]));
    if (work.claims.some(row => !claimIds.has(row.id))) throw new Error('Claim worklist contains a claim not linked to a substantive edit.');
  }

  const findings = [];
  let delta = 0;
  for (const edit of edits) {
    if (!changed.has(edit.id)) continue;
    const location = { editId: edit.id, start: edit.start, end: edit.end };
    if (edit.start < span.start || edit.end > span.end) findings.push({ code: 'edit-outside-results-scope', ...location });
    const candidateStart = edit.start + delta;
    const candidateEnd = candidateStart + Buffer.byteLength(edit.after);
    delta += candidateEnd - candidateStart - (edit.end - edit.start);
    const decision = decisions.get(edit.id);
    if (!decision) findings.push({ code: 'meaning-decision-needed', ...location });
    if (decision?.meaning !== 'substantive') continue;
    const claim = claimRows.get(decision.claimId);
    if (claim && copyedit.status === 'declared-copyedits-match') {
      const text = Buffer.from(claim.text, 'utf8');
      const end = decision.claimStart + text.length;
      if (!claim.text.isWellFormed() || decision.claimStart < candidateStart || end > candidateEnd ||
          !candidate.subarray(decision.claimStart, end).equals(text)) {
        findings.push({ code: 'claim-span-mismatch', ...location, claimId: decision.claimId });
        continue;
      }
    }
    if (claim?.status !== 'recorded-support') findings.push({ code: 'current-claim-support-needed', ...location,
      claimId: decision.claimId, reviewStatus: claim?.status ?? 'not-recorded' });
  }
  const ready = copyedit.status === 'declared-copyedits-match' && !findings.length;
  return { schemaVersion: 1, sourceSha256, candidateSha256, worklistSha256, scopeSha256: sha(scopeBytes), status: ready ? 'checks-passed' : 'not-ready',
    findings, copyedit, claimCoverage,
    limits: 'Declared Results bytes and review records only. No section parsing, claim discovery, semantic judgment, or reviewer authentication.' };
}

try {
  const args = process.argv.slice(2);
  if (![4, 5].includes(args.length)) {
    throw new Error('Usage: check-copyedit-claim-scope.mjs SOURCE CANDIDATE WORKLIST SCOPE [CLAIM-WORKLIST]');
  }
  const result = check(...args);
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'not-ready') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read or verify local review inputs.' : error.message);
  process.exitCode = 1;
}
