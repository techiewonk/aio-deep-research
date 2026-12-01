import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,79}$/.test(value) && !/\s/.test(value);
const count = value => Number.isSafeInteger(value) && value > 0;
const roles = ['template', 'section', 'bibliography', 'asset'];
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
function requireThat(ok, message) { if (!ok) throw new Error(message); }

// Inputs are local, quiescent files. Bound the read even if a file grows after stat.
function readBytes(path, limit) {
  requireThat(lstatSync(path).isFile(), 'Expected a regular file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.size > 0 && stat.size <= limit, 'Invalid file type or size.');
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) break;
      offset += n;
    }
    requireThat(offset === stat.size, 'File size changed during read.');
    return bytes.subarray(0, offset);
  } finally { closeSync(fd); }
}

function record(bytes, kind) {
  const text = utf8.decode(bytes);
  const value = JSON.parse(text);
  // Round-trip rejects duplicate object keys, including alternate escaped spellings.
  requireThat(text === `${JSON.stringify(value, null, 2)}\n`, `${kind}: expected generated JSON without duplicate keys.`);
  requireThat(value?.schemaVersion === 1 && value.kind === kind, `Invalid ${kind} record.`);
  return value;
}

function parseLog(bytes) {
  const lines = utf8.decode(bytes).split('\n');
  const manifest = /^manifest-sha256 ([a-f0-9]{64})$/.exec(lines[1]);
  const engine = lines[2]?.match(/^engine (\S+)$/)?.[1];
  const bibliography = lines[3]?.match(/^bibliography (\S+)$/)?.[1];
  const exit = lines.at(-3)?.match(/^exit (unavailable|0|[1-9][0-9]{0,2})$/)?.[1];
  const outputLine = lines.at(-2);
  const output = /^output ([a-f0-9]{64}) ([1-9][0-9]*)$/.exec(outputLine);
  requireThat(lines.length >= 7 && lines[0] === 'recorded-manuscript-log v1' && manifest &&
    token(engine) && token(bibliography) && exit && (exit === 'unavailable' || Number(exit) <= 255) &&
    (outputLine === 'output none' || (output && count(Number(output[2])))) && lines.at(-1) === '' &&
    lines.every(line => !/[\x00-\x1f\x7f]/.test(line) && !line.includes(String.fromCodePoint(0x2028)) &&
      !line.includes(String.fromCodePoint(0x2029))), 'Invalid recorded build log format.');
  const diagnostics = lines.slice(4, -3).map((line, index) => {
    const match = /^(citation|reference|error|warning): (\S.*)$/.exec(line);
    requireThat(match, `Unknown diagnostic at log line ${index + 5}.`);
    return { line: index + 5, kind: match[1], message: match[2] };
  });
  return { manifestSha256: manifest[1], engine, bibliography,
    exit: exit === 'unavailable' ? exit : Number(exit), outputSha256: output?.[1] ?? null,
    recordedPages: output ? Number(output[2]) : null, diagnostics };
}

function verify(args) {
  const [root, manifestPath, requirementsPath, logPath, outputPath, reviewPath, reviewPin] = args;
  requireThat(args.length === 7 && digest(reviewPin),
    'Usage: check-manuscript-build.mjs INPUT_DIR MANIFEST REQUIREMENTS LOG OUTPUT REVIEW RETAINED_REVIEW_SHA256');
  const reviewBytes = readBytes(reviewPath, 65_536);
  requireThat(sha256(reviewBytes) === reviewPin, 'Retained review digest mismatch.');
  const review = record(reviewBytes, 'manuscript-build-review');
  requireThat([review.manifestSha256, review.requirementsSha256, review.logSha256].every(digest) &&
    (review.outputSha256 === null || digest(review.outputSha256)) && Array.isArray(review.warningDecisions),
  'Invalid review bindings or warning decisions.');

  const manifestBytes = readBytes(manifestPath, 65_536);
  const requirementsBytes = readBytes(requirementsPath, 65_536);
  const logBytes = readBytes(logPath, 65_536);
  const manifestSha256 = sha256(manifestBytes);
  const requirementsSha256 = sha256(requirementsBytes);
  const logSha256 = sha256(logBytes);
  const manifest = record(manifestBytes, 'manuscript-build-inputs');
  const requirements = record(requirementsBytes, 'manuscript-build-requirements');
  const log = parseLog(logBytes);
  const requirementKeys = ['schemaVersion', 'kind', 'venueId', 'engine', 'bibliography', 'maxPages'];
  requireThat(Object.keys(requirements).every(key => requirementKeys.includes(key)) && token(requirements.venueId) &&
    token(requirements.engine) && token(requirements.bibliography) && count(requirements.maxPages),
    'Invalid or unsupported venue requirements.');

  requireThat(Array.isArray(manifest.files) && manifest.files.length <= 64, 'Invalid manifest files.');
  const names = new Set();
  for (const row of manifest.files) {
    const { role, name, sha256: expected } = row ?? {};
    requireThat(roles.includes(role) && typeof name === 'string' &&
      /^[a-z0-9][a-z0-9_-]{0,62}\.[a-z0-9]{1,8}$/.test(name) && !/\s/.test(name) &&
      !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])\./.test(name) && !names.has(name) && digest(expected),
    'Invalid or duplicate manifest file.');
    names.add(name);
  }
  requireThat(lstatSync(root).isDirectory(), 'Input directory must be a real directory.');

  const blockers = [];
  const block = (code, details = {}) => blockers.push({ code, ...details });
  for (const role of roles) if (!manifest.files.some(row => row.role === role)) block('missing-input-role', { role });
  for (const { name, sha256: expected } of manifest.files) {
    try {
      if (sha256(readBytes(join(root, name), 8 * 1024 * 1024)) !== expected) block('changed-input', { name });
    } catch (error) { block(error.code === 'ENOENT' ? 'missing-input' : 'unreadable-input', { name }); }
  }
  if (review.manifestSha256 !== manifestSha256 || log.manifestSha256 !== manifestSha256) block('stale-build-input-binding');
  if (review.requirementsSha256 !== requirementsSha256) block('stale-requirements-review');
  if (review.logSha256 !== logSha256) block('changed-log');
  if (review.outputSha256 !== log.outputSha256) block('stale-output-review');
  if (log.engine !== requirements.engine || log.bibliography !== requirements.bibliography) block('backend-mismatch');
  if (log.exit === 'unavailable') block('toolchain-unavailable');
  else if (log.exit !== 0) block('build-failed');

  let outputSha256 = null;
  let outputStatus;
  try {
    outputSha256 = sha256(readBytes(outputPath, 32 * 1024 * 1024));
    if (outputSha256 !== log.outputSha256 || log.exit !== 0 || log.manifestSha256 !== manifestSha256 ||
        blockers.some(({ code }) => ['missing-input-role', 'missing-input', 'changed-input', 'unreadable-input', 'changed-log'].includes(code))) {
      outputStatus = 'stale-output';
    } else outputStatus = 'matches-recorded-build';
  } catch (error) { outputStatus = error.code === 'ENOENT' ? 'missing-output' : 'unreadable-output'; }
  if (outputStatus !== 'matches-recorded-build') block(outputStatus);
  if (log.recordedPages !== null && log.recordedPages > requirements.maxPages) block('recorded-page-limit-exceeded');

  const decisions = new Map();
  for (const row of review.warningDecisions) {
    requireThat(count(row?.line) && !decisions.has(row.line) && ['accepted', 'rejected'].includes(row.decision) &&
      typeof row.reason === 'string' && row.reason.trim(), 'Invalid or duplicate warning decision line.');
    decisions.set(row.line, row);
  }
  const reviewCurrent = review.logSha256 === logSha256 && review.manifestSha256 === manifestSha256 &&
    review.requirementsSha256 === requirementsSha256 && review.outputSha256 === log.outputSha256 &&
    outputStatus === 'matches-recorded-build';
  for (const diagnostic of log.diagnostics) {
    const { line, kind } = diagnostic;
    if (kind !== 'warning') {
      block({ citation: 'unresolved-citation', reference: 'unresolved-reference', error: 'logged-build-error' }[kind], { line });
      continue;
    }
    const decision = decisions.get(line);
    decisions.delete(line);
    diagnostic.review = reviewCurrent && decision ? decision.decision : 'unreviewed';
    if (diagnostic.review !== 'unreviewed') diagnostic.reason = decision.reason;
    if (diagnostic.review !== 'accepted') block(`${diagnostic.review}-warning`, { line });
  }
  for (const line of decisions.keys()) block('unmatched-warning-decision', { line });

  return { schemaVersion: 1, kind: 'manuscript-build-preflight',
    status: blockers.length ? 'blocked' : 'recorded-build-checks-current',
    manifestSha256, requirementsSha256, logSha256, reviewSha256: reviewPin,
    venueId: requirements.venueId, engine: log.engine, bibliography: log.bibliography, exit: log.exit,
    output: { sha256: outputSha256, recordedSha256: log.outputSha256, status: outputStatus,
      recordedPages: log.recordedPages, maxPages: requirements.maxPages },
    diagnostics: log.diagnostics, blockers };
}

try {
  const result = verify(process.argv.slice(2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status === 'blocked' ? 1 : 0;
} catch (error) {
  console.error(`Invalid manuscript build preflight evidence: ${error.message}`);
  process.exitCode = 2;
}
