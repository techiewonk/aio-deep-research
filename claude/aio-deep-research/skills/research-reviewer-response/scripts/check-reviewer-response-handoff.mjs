import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const digest = value => typeof value === 'string' && value.length === 64 && !/[^0-9a-f]/u.test(value);
const commentId = value => typeof value === 'string' && value.length <= 96 && /^[a-z0-9]/u.test(value) && !/[^a-z0-9._:-]/u.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const line = value => text(value) && !/[\r\n]/u.test(value);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function readLocal(path, label, limit) {
  requireThat(!path.startsWith('-') && lstatSync(path).isFile(), `${label} must be an explicit regular file.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    requireThat(stat.isFile() && size <= limit, `${label} is not a bounded regular file.`);
    const bytes = Buffer.alloc(size + 1);
    let used = 0;
    while (used < bytes.length) {
      const count = readSync(fd, bytes, used, bytes.length - used, null);
      if (!count) break;
      used += count;
    }
    requireThat(used === size, `${label} changed size while being read.`);
    return bytes.subarray(0, used);
  } finally {
    closeSync(fd);
  }
}

function record(bytes, kind, fields) {
  let source;
  let result;
  try {
    source = utf8(bytes);
    result = JSON.parse(source);
  } catch {
    throw new Error(`Invalid UTF-8 JSON in ${kind}.`);
  }
  // JSON.parse establishes grammar; check decoded keys at every object depth before using the value.
  const scopes = [];
  for (const [token, quoted, colon] of source.matchAll(/("(?:\\.|[^"\\])*")([ \t\r\n]*:)?|[{}]/gsu)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (colon) {
      const key = JSON.parse(quoted);
      const scope = scopes.at(-1);
      requireThat(!scope.has(key), `Duplicate JSON object key in ${kind}.`);
      scope.add(key);
    }
  }
  requireThat(shape(result, ['schemaVersion', 'kind', ...fields]) && result.schemaVersion === 1 && result.kind === kind,
    `Invalid ${kind} record.`);
  return result;
}

function shape(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function countLines(bytes) {
  const lines = new Map();
  for (const value of utf8(bytes).split(/\r\n|[\r\n]/u)) lines.set(value, (lines.get(value) ?? 0) + 1);
  return lines;
}

function check([prior, candidate, ledgerBytes, responseBytes, verificationBytes]) {
  const priorSha256 = sha256(prior);
  const candidateSha256 = sha256(candidate);
  const ledgerSha256 = sha256(ledgerBytes);
  const responseSha256 = sha256(responseBytes);
  const ledger = record(ledgerBytes, 'reviewer-comment-ledger', ['priorSha256', 'comments']);
  const response = record(responseBytes, 'reviewer-response-matrix', ['ledgerSha256', 'candidateSha256', 'decisions']);
  const verification = record(verificationBytes, 'reviewer-response-verification', ['candidateSha256', 'responseSha256', 'result', 'evidenceSha256']);

  requireThat(digest(ledger.priorSha256) && Array.isArray(ledger.comments) && ledger.comments.length > 0 && ledger.comments.length <= 512,
    'Invalid comment ledger.');
  requireThat(digest(response.ledgerSha256) && digest(response.candidateSha256) && Array.isArray(response.decisions) && response.decisions.length <= 512,
    'Invalid response matrix.');
  requireThat(digest(verification.candidateSha256) && digest(verification.responseSha256) &&
    ['passed', 'failed', 'incomplete'].includes(verification.result) && (verification.evidenceSha256 === null || digest(verification.evidenceSha256)),
  'Invalid verification receipt.');

  const ids = new Set();
  for (const row of ledger.comments) {
    requireThat(shape(row, ['id', 'request']) && commentId(row.id) && !ids.has(row.id) && text(row.request), 'Invalid or duplicate comment.');
    ids.add(row.id);
  }
  const decisions = new Map();
  for (const row of response.decisions) {
    requireThat(ids.has(row?.id) && !decisions.has(row.id), 'Unknown or duplicate comment decision.');
    const shared = ['id', 'disposition', 'evidenceSha256'];
    const valid = row.disposition === 'accepted' ?
      shape(row, [...shared, 'before', 'after', 'reply']) && line(row.before) && line(row.after) && row.before !== row.after && text(row.reply) :
      row.disposition === 'declined' && shape(row, [...shared, 'reason']) && text(row.reason);
    requireThat(valid && (row.evidenceSha256 === null || digest(row.evidenceSha256)), 'Invalid comment decision.');
    decisions.set(row.id, row);
  }

  const issues = [];
  if (ledger.priorSha256 !== priorSha256) issues.push('ledger-prior-mismatch');
  if (priorSha256 === candidateSha256) issues.push('candidate-is-prior');
  if (response.ledgerSha256 !== ledgerSha256) issues.push('response-ledger-mismatch');
  if (response.candidateSha256 !== candidateSha256) issues.push('response-candidate-mismatch');
  if (verification.candidateSha256 !== candidateSha256) issues.push('verification-candidate-mismatch');
  if (verification.responseSha256 !== responseSha256) issues.push('verification-response-mismatch');
  if (verification.result !== 'passed') issues.push(`verification-${verification.result}`);
  if (!verification.evidenceSha256) issues.push('verification-evidence-not-recorded');

  const priorLines = countLines(prior);
  const candidateLines = countLines(candidate);
  const comments = [...ids].map(id => {
    const row = decisions.get(id);
    if (!row) return { id, disposition: null, issues: ['decision-missing'] };
    const problems = [];
    if (!row.evidenceSha256) problems.push('decision-evidence-not-recorded');
    if (row.disposition === 'accepted' && (priorLines.get(row.before) !== 1 || priorLines.has(row.after) ||
      candidateLines.has(row.before) || candidateLines.get(row.after) !== 1)) problems.push('accepted-edit-not-observed');
    return { id, disposition: row.disposition, issues: problems };
  });

  const current = issues.length === 0 && comments.every(row => row.issues.length === 0);
  return { schemaVersion: 1, kind: 'reviewer-response-handoff-check', status: current ? 'handoff-records-current' : 'not-ready',
    priorSha256, candidateSha256, ledgerSha256, responseSha256, verificationSha256: sha256(verificationBytes), issues, comments,
    evidence: 'declared-only', submissionPermission: 'not-assessed',
    limits: 'Checks exact supplied bytes, literal text edits, and declared records only. Does not inspect evidence, authenticate reviewers, verify package contents, or authorize or perform submission.' };
}

try {
  const args = process.argv.slice(2);
  const labels = ['PRIOR', 'CANDIDATE', 'COMMENT-LEDGER', 'RESPONSE-MATRIX', 'VERIFICATION'];
  requireThat(args.length === labels.length && args.every(Boolean), `Usage: check-reviewer-response-handoff.mjs ${labels.join(' ')}`);
  const report = check(args.map((path, i) => readLocal(path, labels[i], (i < 2 ? 8 : 1) * 1024 * 1024)));
  console.log(JSON.stringify(report, null, 2));
  if (report.status === 'not-ready') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read an explicit handoff file.' : error.message);
  process.exitCode = 1;
}
